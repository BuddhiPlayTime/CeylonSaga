begin;

-- Edit these rows in Table Editor after installation. Re-running preserves edits.
create table if not exists public.daily_rewards (
  day integer primary key check (day between 1 and 14),
  item text not null check (item in ('Food','Wood','Stone','Coal','Gold')),
  amount integer not null check (amount between 1 and 1000000)
);
insert into public.daily_rewards(day,item,amount) values
 (1,'Food',50),(2,'Wood',75),(3,'Stone',50),(4,'Coal',15),
 (5,'Food',100),(6,'Wood',150),(7,'Gold',25),
 (8,'Stone',100),(9,'Food',150),(10,'Coal',30),(11,'Wood',200),
 (12,'Stone',150),(13,'Coal',50),(14,'Gold',75)
on conflict(day) do nothing;

create table if not exists public.daily_reward_progress (
  player uuid primary key references auth.users(id) on delete cascade,
  claimed_on date,
  day integer not null default 0 check(day between 0 and 14)
);
alter table public.daily_rewards enable row level security;
alter table public.daily_reward_progress enable row level security;
revoke all on public.daily_rewards, public.daily_reward_progress from public, anon, authenticated;

create or replace function public.daily_reward(p_offer jsonb default null, p_initial jsonb default null)
returns jsonb language plpgsql security definer set search_path=''
as $daily$
declare
  uid uuid := auth.uid();
  today date := (statement_timestamp() at time zone 'Asia/Colombo')::date;
  prev public.daily_reward_progress%rowtype;
  prize public.daily_rewards%rowtype;
  slot integer;
  calendar jsonb;
  offer jsonb;
  village jsonb;
  stamp timestamptz;
  balance numeric;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_offer is not null then
    insert into public.daily_reward_progress(player) values(uid) on conflict do nothing;
    select * into prev from public.daily_reward_progress where player=uid for update;
  else
    select * into prev from public.daily_reward_progress where player=uid;
  end if;
  if prev.claimed_on=today then return jsonb_build_object('claimed',true); end if;
  slot:=case when prev.claimed_on=today-1 then (prev.day%14)+1 else 1 end;
  select jsonb_agg(to_jsonb(d) order by d.day) into calendar from public.daily_rewards d;
  if jsonb_array_length(calendar) is distinct from 14 then raise exception 'Configure all 14 days'; end if;
  select * into prize from jsonb_populate_record(null::public.daily_rewards,calendar->(slot-1));
  offer:=to_jsonb(prize)||jsonb_build_object('date',today);
  if p_offer is distinct from offer then
    return jsonb_build_object('claimed',false,'offer',offer,'calendar',calendar);
  end if;

  -- Credit the current save and advance the streak in one transaction.
  select save_data,updated_at into village,stamp from public.player_saves where user_id=uid for update;
  if not found then
    if p_initial->>'version' is distinct from '1' then raise exception 'Reload your village'; end if;
    insert into public.player_saves(user_id,save_data,updated_at) values(uid,p_initial,clock_timestamp())
      returning save_data,updated_at into village,stamp;
  end if;
  balance:=coalesce(village->'resources'->>prize.item,village->'resources'->>lower(prize.item))::numeric;
  if balance is null then raise exception 'Missing balance'; end if;
  village:=jsonb_set(village,array['resources',prize.item],to_jsonb(balance+prize.amount));
  village:=jsonb_set(village,'{writeId}',to_jsonb(gen_random_uuid()));
  update public.player_saves set save_data=village,
    updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
    where user_id=uid returning updated_at into stamp;
  update public.daily_reward_progress set claimed_on=today,day=slot where player=uid;
  return jsonb_build_object('claimed',true,'save_data',village,'updated_at',stamp);
end;
$daily$;
revoke all on function public.daily_reward(jsonb,jsonb) from public,anon;
grant execute on function public.daily_reward(jsonb,jsonb) to authenticated;
commit;
