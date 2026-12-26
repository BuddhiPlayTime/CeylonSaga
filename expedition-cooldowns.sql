begin;
create table if not exists public.expedition_cooldowns (
  player uuid references auth.users(id) on delete cascade,
  route text check (route in ('forest','pass')),
  ready_at timestamptz not null,
  claim_id uuid,
  loot jsonb,
  primary key(player,route)
);
alter table public.expedition_cooldowns enable row level security;
revoke all on public.expedition_cooldowns from public,anon,authenticated;

-- Preserve outstanding legacy timers once, capped at one hour.
insert into public.expedition_cooldowns(player,route,ready_at)
select s.user_id,r,least(now()+interval '1 hour',to_timestamp((s.save_data->'expeditionReadyAt'->>r)::double precision/1000))
from public.player_saves s cross join unnest(array['forest','pass']) as routes(r)
where case when s.save_data->'expeditionReadyAt'->>r ~ '^[0-9]{13}$'
  then (s.save_data->'expeditionReadyAt'->>r)::bigint>extract(epoch from now())*1000 else false end
on conflict do nothing;

create or replace function public.expedition_status()
returns jsonb language sql security definer set search_path=''
as $status$
 select coalesce(jsonb_object_agg(route,greatest(0,ceil(extract(epoch from (ready_at-statement_timestamp()))))), '{}'::jsonb)
 from public.expedition_cooldowns where player=auth.uid()
$status$;

create or replace function public.claim_expedition(p_route text,p_claim uuid)
returns jsonb language plpgsql security definer set search_path=''
as $claim$
declare
  uid uuid := auth.uid();
  village jsonb;
  prior public.expedition_cooldowns%rowtype;
  rewards jsonb;
  item text;
  amount integer;
begin
  if uid is null or p_route is null or p_route not in ('forest','pass') or p_claim is null then
    raise exception 'Invalid expedition';
  end if;
  select save_data into village from public.player_saves where user_id=uid for update;
  if not found or jsonb_typeof(village->'resources') is distinct from 'object' or coalesce(jsonb_array_length(village->'soldiers'),0)<1
     or village->>'prologueCompleted' is distinct from 'true' then
    raise exception 'No eligible army';
  end if;
  if p_route='pass' and (village->'completedMissions' @> '["basiliskWrath"]'::jsonb) is not true then
    raise exception 'Complete Wrath of the Basilisk in Chapter 2 first';
  end if;
  select * into prior from public.expedition_cooldowns where player=uid and route=p_route;
  if prior.claim_id=p_claim then return prior.loot; end if;
  if prior.ready_at>clock_timestamp() then return null; end if;
  rewards:=jsonb_build_object('Gold',case when p_route='pass'
    then 30+floor(random()*31)::integer else 10+floor(random()*16)::integer end);
  for item in select k from unnest(array['Wood','Stone','Coal','Food']) as pool(k) order by random() limit (case when p_route='pass' then 3 else 2 end) loop
    rewards:=rewards||jsonb_build_object(item,case when p_route='pass'
      then 45+floor(random()*36)::integer else 10+floor(random()*31)::integer end);
  end loop;
  for item,amount in select key,value::integer from jsonb_each_text(rewards) loop
    village:=jsonb_set(village,array['resources',item],to_jsonb(coalesce((village->'resources'->>item)::numeric,0)+amount));
  end loop;
  update public.player_saves set save_data=village-'expeditionReadyAt',updated_at=clock_timestamp() where user_id=uid;
  insert into public.expedition_cooldowns(player,route,ready_at,claim_id,loot)
    values(uid,p_route,clock_timestamp()+interval '1 hour',p_claim,rewards)
    on conflict(player,route) do update set ready_at=excluded.ready_at,claim_id=excluded.claim_id,loot=excluded.loot;
  return rewards;
end;
$claim$;
revoke all on function public.expedition_status(),public.claim_expedition(text,uuid) from public,anon;
grant execute on function public.expedition_status(),public.claim_expedition(text,uuid) to authenticated;
commit;
