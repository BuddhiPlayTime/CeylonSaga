-- Run after scout-base.sql. No public bucket or client write policy.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('raid-replays','raid-replays',false,2000000,array['application/octet-stream'])
on conflict(id) do update set public=false,file_size_limit=2000000,
  allowed_mime_types=excluded.allowed_mime_types;

-- Account for simultaneous uploads before Storage has published their objects.
create table if not exists public.raid_uploads(
  report uuid primary key, bytes integer not null, reserved timestamptz not null default now()
);
alter table public.raid_uploads enable row level security;
revoke all on public.raid_uploads from public,anon,authenticated;

create or replace function public.my_raid_replays()
returns table(report_id uuid) language sql stable security definer set search_path='' as $list$
  select r.id from public.raid_reports r
  join storage.objects o on o.bucket_id='raid-replays' and o.name=r.id::text||'.bin'
  where auth.uid() in (r.attacker,r.defender) and r.created_at>now()-interval '7 days'
  order by r.created_at desc,r.id desc limit 5
$list$;
revoke all on function public.my_raid_replays() from public,anon;
grant execute on function public.my_raid_replays() to authenticated;
drop policy if exists read_own_replay on storage.objects;
create policy read_own_replay on storage.objects for select to authenticated
using (bucket_id='raid-replays' and name in
  (select report_id::text||'.bin' from public.my_raid_replays()));

-- Invoked only by the Edge Function after verifying the caller's access token.
create or replace function public.plan_raid_upload(player_id uuid,battle_id uuid,file_bytes integer)
returns jsonb language plpgsql security definer set search_path='' as $plan$
declare
  pending bigint;
  victims text[];
begin
  if file_bytes is null or file_bytes not between 20 and 2000000 then raise exception 'Invalid replay size'; end if;
  perform pg_advisory_xact_lock(681725433);
  if not exists(select from public.raid_reports where id=battle_id and attacker=player_id
      and created_at>now()-interval '10 minutes') then raise exception 'Invalid report'; end if;
  if exists(select from storage.objects where bucket_id='raid-replays' and name=battle_id::text||'.bin')
    then return jsonb_build_object('stored',true); end if;
  delete from public.raid_uploads u where reserved<now()-interval '15 minutes' or exists(
    select from storage.objects where bucket_id='raid-replays' and name=u.report::text||'.bin');
  insert into public.raid_uploads(report,bytes) values(battle_id,file_bytes);
  select sum(bytes) into pending from public.raid_uploads;
  if pending>210000000 then raise exception 'Upload queue full'; end if;

  -- A file can survive on behalf of either participant. Count each object once.
  with files as (
    select o.name,coalesce((o.metadata->>'size')::bigint,2000000) bytes,
           r.id,r.created_at,r.attacker,r.defender
    from storage.objects o left join public.raid_reports r on o.name=r.id::text||'.bin'
    where o.bucket_id='raid-replays'
  ), candidates as (
    select id,created_at,attacker,defender from files where created_at>now()-interval '7 days'
    union all select id,created_at,attacker,defender from public.raid_reports where id=battle_id
  ), ranked as (
    select id,row_number() over(partition by participant order by created_at desc,id desc) rn
    from candidates cross join lateral (values(attacker),(defender)) people(participant)
  ), retained as (
    select name,sum(bytes) over(order by created_at desc,id desc) running
    from files where id in (select id from ranked where rn<=5)
  )
  select array_agg(name) into victims from files
  where name not in (select name from retained where running<=210000000-pending);
  return jsonb_build_object('remove',coalesce(victims,'{}'));
end;
$plan$;
revoke all on function public.plan_raid_upload(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.plan_raid_upload(uuid,uuid,integer) to service_role;

commit;
