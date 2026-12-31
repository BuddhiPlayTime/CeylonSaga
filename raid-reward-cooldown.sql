-- Run once in Supabase SQL Editor. One shared reward window per attacker.
create table if not exists public.raid_reward_windows (
  player uuid primary key references auth.users(id) on delete cascade,
  full_raid uuid not null,
  expires_at timestamptz not null
);
alter table public.raid_reward_windows enable row level security;
revoke all on public.raid_reward_windows from public, anon, authenticated;

-- A null deployment only previews the current rate. Serialize concurrent devices.
create or replace function public.raid_reward_rate(deployment uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $rate$
declare
  actor uuid := auth.uid();
  current_window public.raid_reward_windows%rowtype;
  stamp timestamptz;
  full_rate boolean;
begin
  if actor is null then raise exception 'Sign in required'; end if;
  if deployment is not null then
    perform pg_advisory_xact_lock(hashtextextended('raid_reward:'||actor::text,0));
  end if;
  select * into current_window from public.raid_reward_windows where player=actor;
  stamp:=clock_timestamp();
  full_rate:=current_window.expires_at is null or current_window.expires_at<=stamp;
  if full_rate and deployment is not null then
    insert into public.raid_reward_windows(player,full_raid,expires_at)
      values(actor,deployment,stamp+interval '10 minutes')
      on conflict(player) do update set full_raid=excluded.full_raid,expires_at=excluded.expires_at
      returning * into current_window;
  end if;
  return jsonb_build_object(
    'percent',case when full_rate or current_window.full_raid=deployment then 100 else 10 end,
    'remaining',greatest(0,ceil(extract(epoch from current_window.expires_at-stamp)*1000))
  );
end;
$rate$;
revoke all on function public.raid_reward_rate(uuid) from public, anon;
grant execute on function public.raid_reward_rate(uuid) to authenticated;
