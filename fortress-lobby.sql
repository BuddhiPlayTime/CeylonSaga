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

-- A player has one seat, whether invited, joined or hosting.
drop trigger if exists fortress_lobby_changed on public.fortress_lobbies;
create table if not exists public.fortress_seats (
  lobby uuid not null references public.fortress_lobbies(id) on delete cascade,
  member uuid primary key references public.alliance_people(id) on delete cascade,
  slot smallint not null check(slot between 0 and 3),
  joined boolean not null default false,
  ready boolean not null default false,
  army integer[] not null default '{0,0,0,0}',
  unique(lobby,slot)
);
alter table public.fortress_seats enable row level security;
revoke all on public.fortress_seats from public,anon,authenticated;

-- Import existing pairs once. Keep the original host foreign key for cascades.
insert into public.fortress_seats(lobby,member,slot,joined,ready,army)
select id,host,0,true,host_ready,host_army from public.fortress_lobbies on conflict do nothing;
insert into public.fortress_seats(lobby,member,slot,joined,ready,army)
select id,guest,1,joined,guest_ready,guest_army from public.fortress_lobbies
where guest is not null on conflict do nothing;
update public.fortress_lobbies set guest=null where guest is not null;

create or replace function public.fortress_lobby(
  operation text default 'view', room_id uuid default null,
  invitee uuid default null, troops integer[] default null
) returns jsonb language plpgsql security definer set search_path='' as $lobby$
declare
  me uuid;
  clan uuid;
  room public.fortress_lobbies%rowtype;
  seat public.fortress_seats%rowtype;
  stock integer[];
  leader boolean;
  free_slot integer;
begin
  select id,aid into me,clan from public.alliance_people
    where player=auth.uid() and rank<>'pending';
  if me is null then
    if operation='view' then return '{}'::jsonb; end if;
    raise exception 'Join an alliance first.';
  end if;

  if operation is distinct from 'view' then
    perform 1 from public.alliances where id=clan for update;
    delete from public.fortress_lobbies where aid=clan and expires_at<=now();
  end if;
  select l.* into room from public.fortress_lobbies l join public.fortress_seats s on l.id=s.lobby
    where l.aid=clan and s.member=me and l.expires_at>now();
  select * into seat from public.fortress_seats where member=me and lobby=room.id;
  leader:=me=room.host;
  if operation='create' then
    if room.id is not null then raise exception 'You already have a lobby or invitation.'; end if;
    insert into public.fortress_lobbies(aid,host) values(clan,me) returning * into room;
    insert into public.fortress_seats(lobby,member,slot,joined) values(room.id,me,0,true);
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
    elsif operation='start' and leader then
      if (select count(*) from public.fortress_seats where lobby=room.id and joined)<2
        or exists(select from public.fortress_seats where lobby=room.id and joined and not ready)
      then raise exception 'At least two players must join and every participant must be ready.'; end if;
      delete from public.fortress_seats where lobby=room.id and not joined;
      if exists(
        select from (select member member_id,army from public.fortress_seats where lobby=room.id) v
        cross join generate_series(1,4) i
        where v.army[i] > (
          select count(*) from public.alliance_people p join public.player_saves s on s.user_id=p.player
          cross join lateral jsonb_array_elements(s.save_data->'soldiers') u
          where p.id=v.member_id and p.aid=clan and p.rank<>'pending' and u->>'hp' is distinct from '0'
            and 1+case when u->'archer'='true'::jsonb then 1 else 0 end
                 +case when u->'horseman'='true'::jsonb then 2 else 0 end=i
        )
      ) then raise exception 'Army changed. Check all troop selections.'; end if;
      room.battle:=gen_random_uuid();
    elsif operation='invite' and leader then
      if invitee=me or not exists(select from public.alliance_people
        where id=invitee and aid=clan and rank<>'pending') then
        raise exception 'Choose another member of your alliance.';
      end if;
      if exists(select from public.fortress_seats where invitee=member) then
        raise exception 'That member already has a lobby or invitation.';
      end if;
      select min(n) into free_slot from generate_series(1,3) n where not exists(
        select from public.fortress_seats where lobby=room.id and slot=n);
      if free_slot is null then raise exception 'All four slots are occupied.'; end if;
      insert into public.fortress_seats(lobby,member,slot) values(room.id,invitee,free_slot);
    elsif operation='accept' and not leader and not seat.joined then
      update public.fortress_seats set joined=true where member=me;
    elsif operation='close' and leader then
      delete from public.fortress_lobbies where id=room.id;
      return '{}'::jsonb;
    elsif (operation='cancel' and leader) or (operation='leave' and not leader) then
      delete from public.fortress_seats where lobby=room.id and slot<>0
        and member=case when leader then invitee else me end;
      if not found then raise exception 'Member no longer in lobby.'; end if;
    elsif operation in ('ready','edit') and seat.joined then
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
        seat.army:=troops;
      end if;
      update public.fortress_seats set army=seat.army,ready=(operation='ready') where member=me;
    else raise exception 'That lobby action is unavailable.';
    end if;
    update public.fortress_lobbies set battle=room.battle,
      expires_at=now()+case when room.battle is null then interval '30 minutes' else interval '2 hours' end
      where id=room.id returning * into room;
    if operation='leave' then return '{}'::jsonb; end if;
  end if;
  if room.id is null then return '{}'::jsonb; end if;
  return jsonb_build_object('id',room.id,'host',room.host,'me',me,'leader',room.host=me,
    'joined',coalesce(seat.joined,false) or room.host=me or operation='accept',
    'seats',(select jsonb_agg(jsonb_build_object('id',member,'joined',joined,'army',army,
      'eliteBow',(select count(*) from jsonb_array_elements(s.save_data->'soldiers') unit where unit->'valiant'='true'::jsonb and coalesce((unit->>'hp')::numeric,1)>0 and unit->'archer'='true'::jsonb and coalesce(unit->'horseman'='true'::jsonb,false)=false),
      'eliteHorse',(select count(*) from jsonb_array_elements(s.save_data->'soldiers') unit where unit->'valiant'='true'::jsonb and coalesce((unit->>'hp')::numeric,1)>0 and unit->'archer' is distinct from 'true'::jsonb and unit->'horseman'='true'::jsonb),
      'eliteRider',(select count(*) from jsonb_array_elements(s.save_data->'soldiers') unit where unit->'valiant'='true'::jsonb and coalesce((unit->>'hp')::numeric,1)>0 and unit->'archer'='true'::jsonb and coalesce(unit->'horseman'='true'::jsonb,false)=true),
      'valiant',least(fs.army[1],(select count(*) from jsonb_array_elements(s.save_data->'soldiers') unit where unit->'valiant'='true'::jsonb and coalesce((unit->>'hp')::numeric,1)>0 and unit->'archer' is distinct from 'true'::jsonb and unit->'horseman' is distinct from 'true'::jsonb)),
      'ready',ready,'name',left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),
       nullif(btrim(s.save_data->>'ownerName'),''),'Ally'),32)) order by slot)
      from public.fortress_seats fs join public.alliance_people ap on ap.id=fs.member
      left join auth.users u on u.id=ap.player left join public.player_saves s on s.user_id=ap.player
      where fs.lobby=room.id),
    'battle',room.battle,'expires',room.expires_at);
end;
$lobby$;
revoke all on function public.fortress_lobby(text,uuid,uuid,integer[]) from public,anon;
grant execute on function public.fortress_lobby(text,uuid,uuid,integer[]) to authenticated;
-- Only participants can subscribe. Each role publishes on its own channel.
create or replace function public.fortress_channel(topic_name text, sending boolean)
returns boolean language sql stable security definer set search_path='' as $channel$
  select exists (
    select from public.fortress_lobbies l
    join public.fortress_seats mine on mine.lobby=l.id and mine.joined
    join public.alliance_people p on p.id=mine.member
    join public.fortress_seats dest on dest.lobby=l.id and dest.joined
    where p.player=auth.uid() and p.aid=l.aid and p.rank<>'pending'
      and l.battle is not null and l.expires_at>now()
      and topic_name='fortress:'||l.battle||':'||dest.member
      and (mine.member=dest.member or (not sending and (mine.slot=0 or dest.slot=0)))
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
  if tg_table_name='fortress_seats' then
    seats:=array[old.member];
  else
    seats:=array(select member from public.fortress_seats where lobby=new.id);
  end if;
  for recipient in select distinct player from public.alliance_people
      where id=any(seats) and player is distinct from auth.uid() loop
    perform realtime.send('{}'::jsonb,'changed','fortress-lobby:'||recipient::text,true);
  end loop;
  return null;
end;
$notify$;
revoke all on function public.notify_fortress_lobby() from public,anon,authenticated;
drop trigger if exists fortress_lobby_changed on public.fortress_lobbies;
create trigger fortress_lobby_changed after update on public.fortress_lobbies
 for each row execute function public.notify_fortress_lobby();
drop trigger if exists fortress_seat_removed on public.fortress_seats;
create trigger fortress_seat_removed after delete on public.fortress_seats
 for each row execute function public.notify_fortress_lobby();
commit;
