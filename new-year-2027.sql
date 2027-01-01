begin;
create table if not exists public.new_year_2027_claims (
  player uuid primary key references auth.users(id) on delete cascade,
  claimed_at timestamptz not null default clock_timestamp()
);
alter table public.new_year_2027_claims enable row level security;
revoke all on public.new_year_2027_claims from public,anon,authenticated;

create or replace function public.new_year_2027(p_claim boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  village jsonb;
  stamp timestamptz;
  balance numeric;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if (clock_timestamp() at time zone 'Asia/Colombo')::date <> date '2027-01-01' then
    return '{"status":"expired"}';
  end if;
  if not coalesce(p_claim,false) then
    if exists(select from public.new_year_2027_claims where player=uid) then
      return '{"status":"claimed"}';
    end if;
    return '{"status":"available"}';
  end if;
  select save_data,updated_at into strict village,stamp from public.player_saves where user_id=uid for update;
  if (clock_timestamp() at time zone 'Asia/Colombo')::date <> date '2027-01-01' then
    return '{"status":"expired"}';
  end if;
  insert into public.new_year_2027_claims(player) values(uid) on conflict do nothing;
  if found then
    balance:=coalesce(village#>>'{resources,Gold}',village#>>'{resources,gold}')::numeric;
    if balance is null then raise exception 'Missing gold balance'; end if;
    village:=jsonb_set(village,'{resources,Gold}',to_jsonb(balance+5000));
    village:=jsonb_set(village,'{writeId}',to_jsonb(gen_random_uuid()));
    update public.player_saves set save_data=village,
      updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
      where user_id=uid returning updated_at into stamp;
  end if;
  return jsonb_build_object('status','claimed','save_data',village,'updated_at',stamp);
end;
$$;
revoke all on function public.new_year_2027(boolean) from public,anon;
grant execute on function public.new_year_2027(boolean) to authenticated;
commit;
