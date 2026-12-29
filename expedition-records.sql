-- Run after expedition-cooldowns.sql. Existing rewards and cooldowns stay intact.
begin;
create table if not exists public.expedition_runs (
  player uuid references auth.users on delete cascade,
  route text check(route in ('forest','pass')),
  token uuid not null,
  started timestamptz not null,
  best_ms bigint,
  achieved timestamptz,
  primary key(player,route)
);
alter table public.expedition_runs enable row level security;
revoke all on public.expedition_runs from public,anon,authenticated;
create index if not exists expedition_fastest on public.expedition_runs(route,best_ms,achieved) where best_ms is not null;

create or replace function public.start_expedition_timer(p_route text,p_token uuid)
returns void language plpgsql security definer set search_path='' as $start$
declare uid uuid:=auth.uid();
begin
  if uid is null or exists(select 1 from public.expedition_cooldowns where player=uid and route=p_route and ready_at>clock_timestamp()) then return; end if;
  insert into public.expedition_runs(player,route,token,started)
    values(uid,p_route,p_token,clock_timestamp())
    on conflict(player,route) do update set token=excluded.token,started=excluded.started
    where expedition_runs.token<>excluded.token;
end;
$start$;

-- Only a new successful treasure claim carrying the full-clear token qualifies.
create or replace function public.finish_expedition_timer()
returns trigger language plpgsql security definer set search_path='' as $finish$
declare
  finished timestamptz:=statement_timestamp();
  elapsed bigint;
begin
  select floor(extract(epoch from (finished-started))*1000) into elapsed
    from public.expedition_runs where player=new.player and route=new.route and token=new.claim_id for update;
  if elapsed>0 then
    update public.expedition_runs set best_ms=elapsed,achieved=finished
      where player=new.player and route=new.route and (best_ms is null or elapsed<best_ms);
  end if;
  return new;
end;
$finish$;
drop trigger if exists expedition_best on public.expedition_cooldowns;
create trigger expedition_best after insert or update of claim_id on public.expedition_cooldowns
  for each row when (new.claim_id is not null) execute function public.finish_expedition_timer();

create or replace function public.expedition_status()
returns jsonb language sql security definer set search_path='' as $status$
 select coalesce((select jsonb_object_agg(route,greatest(0,ceil(extract(epoch from (ready_at-statement_timestamp())))))
   from public.expedition_cooldowns where player=auth.uid()),'{}'::jsonb)
 || jsonb_build_object('records',coalesce((
   select jsonb_object_agg(r.route,jsonb_build_object('ms',r.best_ms,'name',
     left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),
       nullif(btrim(s.save_data->>'ownerName'),''),'Unknown player'),32)))
   from (select distinct on (route) route,player,best_ms from public.expedition_runs
     where best_ms is not null order by route,best_ms,achieved,player) r
   join auth.users u on u.id=r.player left join public.player_saves s on s.user_id=r.player
 ),'{}'::jsonb))
$status$;
revoke all on function public.start_expedition_timer(text,uuid),public.finish_expedition_timer(),public.expedition_status() from public,anon,authenticated;
grant execute on function public.start_expedition_timer(text,uuid),public.expedition_status() to authenticated;
commit;
