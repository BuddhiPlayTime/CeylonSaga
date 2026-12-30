begin;
create table if not exists public.player_activity (
  player_id uuid primary key references auth.users(id) on delete cascade,
  presence_key text unique not null,
  seen_at timestamptz not null
);
alter table public.player_activity enable row level security;
revoke all on public.player_activity from public,anon,authenticated;

-- A heartbeat can update only the caller. Scouts receive elapsed minutes.
create or replace function public.village_activity(p_key text default null)
returns integer language plpgsql security definer set search_path=''
as $activity$
declare
  caller uuid := auth.uid();
begin
  if caller is null then return null; end if;
  if p_key is null then
    insert into public.player_activity as a (player_id,presence_key,seen_at)
    values(caller,encode(sha256(convert_to('TalesOfLanka/online/'||caller::text,'UTF8')),'hex'),now())
    on conflict(player_id) do update set seen_at=excluded.seen_at
      where a.seen_at < now()-interval '30 seconds';
    return 0;
  end if;
  return (select floor(extract(epoch from now()-seen_at)/60)::integer
          from public.player_activity where presence_key=p_key);
end;
$activity$;
revoke all on function public.village_activity(text) from public,anon;
grant execute on function public.village_activity(text) to authenticated;
commit;
