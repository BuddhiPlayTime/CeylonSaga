-- Run after alliances.sql. No Realtime publication or changes to village saves required.
begin;
create table if not exists public.fortress_lobbies (
  id uuid primary key default gen_random_uuid(),
  aid uuid not null references public.alliances(id) on delete cascade,
  host uuid not null unique references public.alliance_people(id) on delete cascade,
  guest uuid unique references public.alliance_people(id) on delete cascade,
  joined boolean not null default false,
  host_army integer[] not null default '{0,0,0,0}',
  guest_army integer[] not null default '{0,0,0,0}',
  host_ready boolean not null default false,
  guest_ready boolean not null default false,
  expires_at timestamptz not null default now()+interval '30 minutes',
  check(host<>guest)
);
alter table public.fortress_lobbies add column if not exists battle uuid;
create index if not exists fortress_alliance on public.fortress_lobbies(aid);
alter table public.fortress_lobbies enable row level security;
revoke all on public.fortress_lobbies from public,anon,authenticated;

create or replace function public.fortress_lobby(
  operation text default 'view', room_id uuid default null,
  invitee uuid default null, troops integer[] default null
) returns jsonb language plpgsql security definer set search_path='' as $lobby$
declare
  me uuid;
  clan uuid;
  room public.fortress_lobbies%rowtype;
  stock integer[];
  leader boolean;
begin
  select id,aid into me,clan from public.alliance_people
    where player=auth.uid() and rank<>'pending';
  if me is null then
    if operation='view' then return '{}'::jsonb; end if;
    raise exception 'Join an alliance first.';
  end if;

  -- Serialize seat changes across both roles, including simultaneous invitations.
  if operation is distinct from 'view' then
    perform 1 from public.alliances where id=clan for update;
    delete from public.fortress_lobbies where aid=clan and expires_at<=now();
  end if;
  select * into room from public.fortress_lobbies
    where aid=clan and me in (host,guest) and expires_at>now();
  leader:=me=room.host;
  if operation='create' then
    if room.id is not null then raise exception 'You already have a lobby or invitation.'; end if;
    insert into public.fortress_lobbies(aid,host) values(clan,me) returning * into room;
  elsif operation is distinct from 'view' then
    if room.id is null or room_id is distinct from room.id then
      raise exception 'Lobby expired or changed. Refresh to continue.';
    end if;
    if room.battle is not null then
      if (operation='close' and leader) or (operation='leave' and not leader) then
        delete from public.fortress_lobbies where id=room.id;
        return '{}'::jsonb;
      end if;
      raise exception 'Battle already started.';
    elsif operation='start' and leader and room.joined and room.host_ready and room.guest_ready then
      -- Check both current saves, including changes since the players readied up.
      if exists(
        select from (values(room.host,room.host_army),(room.guest,room.guest_army)) v(member_id,army)
        cross join generate_series(1,4) i
        where v.army[i] > (
          select count(*) from public.alliance_people p join public.player_saves s on s.user_id=p.player
          cross join lateral jsonb_array_elements(s.save_data->'soldiers') u
          where p.id=v.member_id and p.aid=clan and p.rank<>'pending' and u->>'hp' is distinct from '0'
            and 1+case when u->'archer'='true'::jsonb then 1 else 0 end
                 +case when u->'horseman'='true'::jsonb then 2 else 0 end=i
        )
      ) then raise exception 'Army changed. Check both troop selections.'; end if;
      room.battle:=gen_random_uuid();
    elsif operation='invite' and leader and room.guest is null then
      if invitee=me or not exists(select from public.alliance_people
        where id=invitee and aid=clan and rank<>'pending') then
        raise exception 'Choose another member of your alliance.';
      end if;
      if exists(select from public.fortress_lobbies where invitee in (host,guest)) then
        raise exception 'That member already has a lobby or invitation.';
      end if;
      room.guest:=invitee;
    elsif operation='accept' and not leader and not room.joined then
      room.joined:=true;
    elsif operation='close' and leader then
      delete from public.fortress_lobbies where id=room.id;
      return '{}'::jsonb;
    elsif (operation='cancel' and leader and not room.joined and room.guest=invitee)
       or (operation='leave' and not leader) then
      room.guest:=null;
      room.joined:=false;
      room.guest_army:='{0,0,0,0}';
      room.guest_ready:=false;
      room.host_ready:=false;
    elsif operation in ('ready','edit') and (leader or room.joined) then
      if operation='ready' then
        if array_ndims(troops) is distinct from 1 or array_lower(troops,1)<>1
          or cardinality(troops)<>4 or exists(select from unnest(troops) n where n is null or n not between 0 and 30)
          or (select sum(n) from unnest(troops) n) not between 1 and 30 then
          raise exception 'Choose between 1 and 30 troops.';
        end if;
        -- Same order as troopIndex in saves.js. Only the caller's saved army can be selected.
        select array[count(*) filter(where not mounted and not ranged),
                     count(*) filter(where not mounted and ranged),
                     count(*) filter(where mounted and not ranged),
                     count(*) filter(where mounted and ranged)]::integer[] into stock
        from (select (u->'horseman'='true'::jsonb) is true mounted,
                     (u->'archer'='true'::jsonb) is true ranged
              from public.player_saves s cross join lateral jsonb_array_elements(s.save_data->'soldiers') u
              where s.user_id=auth.uid() and (u->>'hp') is distinct from '0') army;
        if exists(select from generate_series(1,4) i where troops[i]>stock[i]) then
          raise exception 'Not enough saved troops. Let your village sync, then try again.';
        end if;
        if leader then room.host_army:=troops; else room.guest_army:=troops; end if;
      end if;
      if leader then room.host_ready:=(operation='ready'); else room.guest_ready:=(operation='ready'); end if;
    else raise exception 'That lobby action is unavailable.';
    end if;
    update public.fortress_lobbies set battle=room.battle,guest=room.guest,joined=room.joined,
      host_ready=room.host_ready,guest_ready=room.guest_ready,
      host_army=room.host_army,guest_army=room.guest_army,expires_at=now()+case when room.battle is null then interval '30 minutes' else interval '2 hours' end
      where id=room.id returning * into room;
    if operation='leave' then return '{}'::jsonb; end if;
  end if;
  if room.id is null then return '{}'::jsonb; end if;
  return jsonb_build_object('id',room.id,'host',room.host,'guest',room.guest,
    'joined',room.joined,'leader',room.host=me,'hostReady',room.host_ready,
    'guestReady',room.guest_ready,'hostArmy',room.host_army,'guestArmy',room.guest_army,
    'battle',room.battle,'expires',room.expires_at);
end;
$lobby$;
revoke all on function public.fortress_lobby(text,uuid,uuid,integer[]) from public,anon;
grant execute on function public.fortress_lobby(text,uuid,uuid,integer[]) to authenticated;
-- Only participants can subscribe. Each role publishes on its own channel.
create or replace function public.fortress_channel(topic_name text, sending boolean)
returns boolean language sql stable security definer set search_path='' as $channel$
  select exists (
    select from public.fortress_lobbies l join public.alliance_people p on p.id in (l.host,l.guest)
    where p.player=auth.uid() and p.aid=l.aid and p.rank<>'pending'
      and l.battle is not null and l.expires_at>now()
      and topic_name in ('fortress:'||l.battle||':host','fortress:'||l.battle||':ally')
      and (not sending or topic_name='fortress:'||l.battle||case when p.id=l.host then ':host' else ':ally' end)
  );
$channel$;
revoke all on function public.fortress_channel(text,boolean) from public,anon;
grant execute on function public.fortress_channel(text,boolean) to authenticated;
drop policy if exists fortress_receive on realtime.messages;
drop policy if exists fortress_send on realtime.messages;
create policy fortress_receive on realtime.messages for select to authenticated
 using (extension='broadcast' and public.fortress_channel((select realtime.topic()),false));
create policy fortress_send on realtime.messages for insert to authenticated
 with check (extension='broadcast' and public.fortress_channel((select realtime.topic()),true));
-- Wake only the affected players. No army or account data in the event.
drop policy if exists fortress_lobby_receive on realtime.messages;
create policy fortress_lobby_receive on realtime.messages for select to authenticated
 using (extension='broadcast' and (select realtime.topic())='fortress-lobby:'||(select auth.uid())::text);

create or replace function public.notify_fortress_lobby()
returns trigger language plpgsql security definer set search_path='' as $notify$
declare
  seats uuid[] := '{}';
  recipient uuid;
begin
  if tg_op <> 'INSERT' then seats:=array[old.host,old.guest]; end if;
  if tg_op <> 'DELETE' then seats:=seats||array[new.host,new.guest]; end if;
  for recipient in select distinct player from public.alliance_people
      where id=any(seats) and player is distinct from auth.uid() loop
    perform realtime.send('{}'::jsonb,'changed','fortress-lobby:'||recipient::text,true);
  end loop;
  return null;
end;
$notify$;
revoke all on function public.notify_fortress_lobby() from public,anon,authenticated;
drop trigger if exists fortress_lobby_changed on public.fortress_lobbies;
create trigger fortress_lobby_changed after insert or update or delete on public.fortress_lobbies
 for each row execute function public.notify_fortress_lobby();
commit;
