-- Run once in Supabase SQL Editor as the project owner.
begin;
create table if not exists public.raid_reports (
  id uuid primary key,
  defender uuid not null references auth.users(id) on delete cascade,
  attacker uuid not null references auth.users(id) on delete cascade,
  attacker_name text not null,
  attacker_won boolean not null,
  created_at timestamptz not null default now(),
  seen boolean not null default false,
  check (attacker <> defender)
);
-- Match the full raid pool in pvp.js, excluding the protected Stupa (kind 11).
create or replace function public.scout_raid_value(sites jsonb)
returns double precision language sql immutable parallel safe set search_path=''
as $value$
  select 10 * sum(case when b->>'level' ~ '^[1-9][0-9]{0,5}$'
    then (b->>'level')::double precision else 1 end)
  from jsonb_array_elements(case when jsonb_typeof(sites)='array' then sites else '[]'::jsonb end) b
  where b->>'kind' is distinct from '11';
$value$;
revoke all on function public.scout_raid_value(jsonb) from public,anon,authenticated;

-- Only normal searches contribute to a player's current round.
create table if not exists public.scout_round (
  player uuid not null references auth.users(id) on delete cascade,
  token text not null,
  visited_at timestamptz not null default clock_timestamp(),
  primary key(player,token)
);
alter table public.scout_round enable row level security;
revoke all on public.scout_round from public,anon,authenticated;

create or replace function public.raid_view(after_base text, revenge_id uuid)
returns jsonb language sql volatile security definer set search_path = ''
as $scout$
  with home as materialized (
    select public.scout_raid_value(save_data->'sites') as worth
    from public.player_saves where user_id=auth.uid() and revenge_id is null
  ), candidates as (
    select md5(s.user_id::text) as token, s.save_data as village,
      encode(sha256(convert_to('TalesOfLanka/online/'||s.user_id::text,'UTF8')),'hex') as presence_key,
      left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''), nullif(btrim(s.save_data->>'ownerName'),'')),32) as owner_name
    from public.player_saves s
    join auth.users u on u.id = s.user_id
    where auth.uid() is not null and s.user_id <> auth.uid()
      and (revenge_id is null or exists (
        select 1 from public.raid_reports r where r.id=revenge_id
          and r.defender=auth.uid() and r.attacker=s.user_id and r.attacker_won
      ))
      and s.save_data->>'version' = '1'
      and s.save_data->'sites' @> '[{"kind":5}]'::jsonb
  ), chosen as (
    select c.* from candidates c
    left join public.scout_round r on revenge_id is null and r.player=auth.uid() and r.token=c.token
    -- Exhaust unseen villages first. Avoid repeating the last one across rounds.
    order by (r.token is not null), (c.token is not distinct from after_base),
    -- Exponential race with weight (lower value / higher value)^3.
    -- Missing home data gives every candidate equal odds.
    case when revenge_id is null then
      -ln(1-random()) * coalesce(exp(3 * abs(ln(public.scout_raid_value(village->'sites')
        / (select worth from home)))),1) end
    limit 1
  )
  select jsonb_build_object(
    'token',token,
    'presence_key',presence_key,
    'ownerName',owner_name,
    'raidVersion',1,
    'walls',(select jsonb_agg(jsonb_build_object('x',w->'x','z',w->'z','type',w->'type','dir',w->'dir','level',w->'level'))
      from jsonb_array_elements(case when jsonb_typeof(village->'walls')='array' then village->'walls' else '[]'::jsonb end) as tiles(w)
      where w->>'pending' is distinct from 'true'),
    'playerXP',village->'playerXP',
    'removed',village->'removed',
    'deposits',village->'deposits',
    'sites',(select jsonb_agg(jsonb_build_object(
      'kind',b->'kind','level',b->'level','x',b->'x','z',b->'z','angle',b->'angle','height',b->'height',
      'growth',(select jsonb_agg(case when f->>'visible'='true' then f->'growth' else null end order by n)
        from jsonb_array_elements(case when jsonb_typeof(b->'fields')='array' then b->'fields' else '[]'::jsonb end)
        with ordinality as fields(f,n))))
      from jsonb_array_elements(village->'sites') as buildings(b)),
    'units',(select jsonb_agg(jsonb_build_array(u->'x',u->'z',u->'angle'))
      from jsonb_array_elements(village->'units') as people(u)),
    'soldiers',(select jsonb_agg(jsonb_build_array(u->'x',u->'z',u->'angle',u->'archer',u->'horseman',u->'y',u->'valiant'))
      from jsonb_array_elements(village->'soldiers') as army(u))
  ) from chosen;
$scout$;
revoke all on function public.raid_view(text,uuid) from public,anon,authenticated;

create or replace function public.revenge_base(report_id uuid)
returns jsonb language sql volatile strict security definer set search_path=''
as $revenge$ select public.raid_view(null,report_id); $revenge$;
revoke all on function public.revenge_base(uuid) from public,anon;
grant execute on function public.revenge_base(uuid) to authenticated;

create or replace function public.scout_base(after_base text default null)
returns jsonb language plpgsql volatile security definer set search_path=''
as $normal$
declare
  uid uuid := auth.uid();
  previous_token text;
  result jsonb;
begin
  if uid is null then return null; end if;
  -- Serialize searches from the same account, including simultaneous tabs.
  perform pg_advisory_xact_lock(hashtext('scout_round'),hashtext(uid::text));
  select token into previous_token from public.scout_round
    where player=uid order by visited_at desc limit 1;
  result := public.raid_view(coalesce(after_base,previous_token),null);
  if result is null then return null; end if;
  -- A seen target can only win when every currently eligible village was seen.
  if exists(select from public.scout_round where player=uid and token=result->>'token') then
    delete from public.scout_round where player=uid;
  end if;
  insert into public.scout_round(player,token) values(uid,result->>'token');
  return result;
end;
$normal$;
revoke all on function public.scout_base(text) from public, anon;
grant execute on function public.scout_base(text) to authenticated;

create index if not exists raid_reports_inbox on public.raid_reports(defender,created_at desc);
alter table public.raid_reports add column if not exists defender_name text;
create index if not exists raid_reports_outbox on public.raid_reports(attacker,created_at desc);
alter table public.raid_reports enable row level security;
revoke all on public.raid_reports from public,anon,authenticated;
grant select(id,defender,attacker_name,attacker_won,created_at,seen),update(seen) on public.raid_reports to authenticated;
drop policy if exists own_reports on public.raid_reports;
create policy own_reports on public.raid_reports for select to authenticated using (defender=auth.uid());
drop policy if exists read_reports on public.raid_reports;
create policy read_reports on public.raid_reports for update to authenticated
  using (defender=auth.uid()) with check (defender=auth.uid() and seen);

-- Informational result only. This function never updates a village or awards loot.
create or replace function public.report_raid(report_id uuid,base_token text,won boolean)
returns void language plpgsql security definer set search_path='' as $raid$
declare
  sender uuid:=auth.uid();
  recipient uuid;
  village_name text;
  display_name text;
begin
  select s.user_id,left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),
    nullif(btrim(s.save_data->>'ownerName'),''),'Unknown village'),32)
    into recipient,village_name from public.player_saves s join auth.users u on u.id=s.user_id
    where md5(s.user_id::text)=base_token and s.user_id<>sender
      and s.save_data->'sites' @> '[{"kind":5}]'::jsonb;
  select left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),
    nullif(btrim(s.save_data->>'ownerName'),''),'Unknown commander'),32)
    into display_name from auth.users u join public.player_saves s on u.id=s.user_id
    where u.id=sender and jsonb_array_length(s.save_data->'soldiers')>0;
  if recipient is null or display_name is null then raise exception 'Invalid raid'; end if;
  perform pg_advisory_xact_lock(hashtext(sender::text),hashtext(recipient::text));
  if exists(select 1 from public.raid_reports where id=report_id and attacker=sender) then return; end if;
  if exists(select 1 from public.raid_reports where attacker=sender and defender=recipient
    and created_at>now()-interval '15 seconds') then raise exception 'Please retry in 15 seconds'; end if;
  insert into public.raid_reports(id,defender,attacker,attacker_name,attacker_won,defender_name)
    values(report_id,recipient,sender,display_name,won,village_name);
end;
$raid$;
revoke all on function public.report_raid(uuid,text,boolean) from public,anon;
grant execute on function public.report_raid(uuid,text,boolean) to authenticated;

-- Show each participant their own result, without exposing the other account ID.
create or replace function public.raid_history()
returns table(id uuid, attacking boolean, opponent text, won boolean, created_at timestamptz, seen boolean)
language sql stable security definer set search_path='' as $history$
  (select r.id,false,r.attacker_name,not r.attacker_won,r.created_at,r.seen
   from public.raid_reports r where r.defender=auth.uid()
   order by r.created_at desc limit 20)
  union all
  (select r.id,true,coalesce(r.defender_name,
      left(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),32),'Unknown village'),
      r.attacker_won,r.created_at,true
   from public.raid_reports r join auth.users u on u.id=r.defender
   where r.attacker=auth.uid() order by r.created_at desc limit 20)
  order by created_at desc;
$history$;
revoke all on function public.raid_history() from public,anon;
grant execute on function public.raid_history() to authenticated;
commit;
