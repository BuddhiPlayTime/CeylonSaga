-- One community journey. Safe to reinstall without resetting progress.
begin;
create table if not exists public.convoy_world(
 id int primary key check(id=1), seed int not null default 27137,
 metres numeric not null default 0,
 march int not null default 0, checkpoint int not null default 0, wave int not null default 0,
 next_wave numeric not null default 0, cleared int[] not null default '{}',
 tick timestamptz not null default clock_timestamp(), reason text default 'Waiting for escorts',
 total bigint not null default 0, finished timestamptz
);
alter table public.convoy_world drop column if exists hp;
update public.convoy_world set reason='Waiting for escorts' where reason='Repairing';
insert into public.convoy_world(id) values(1) on conflict do nothing;
create table if not exists public.convoy_guards(
 seat serial primary key, player uuid unique not null references auth.users(id) on delete cascade,
 label text not null, cycle timestamptz, spent int[] not null default array[0,0,0,0], deployed int not null default 0,
 lease timestamptz, session_key uuid, seen numeric not null default 0,
 score bigint not null default 0, focus_id bigint,
 reward int default 0, paid timestamptz
);
create index if not exists convoy_online on public.convoy_guards(lease);
create table if not exists public.convoy_units(
 id bigserial primary key, owner int references public.convoy_guards(seat) on delete cascade,
 kind int not null, hp int not null, max_hp int not null, pos float8 not null, lane float8 not null,
 damage int not null, reach float8 not null, target bigint
);
alter table public.convoy_units add column if not exists destination float8;
alter table public.convoy_units add column if not exists dest_lane float8;
alter table public.convoy_units add column if not exists enemy_id bigint;
alter table public.convoy_units add column if not exists swing bigint;
alter table public.convoy_units add column if not exists impact jsonb;
alter table public.convoy_units add column if not exists last_hit bigint;
alter table public.convoy_world add column if not exists substep int not null default 0;
create index if not exists convoy_owner on public.convoy_units(owner);
alter table public.convoy_world enable row level security;
alter table public.convoy_guards enable row level security;
alter table public.convoy_units enable row level security;
revoke all on public.convoy_world,public.convoy_guards,public.convoy_units from public,anon,authenticated;

-- A kill creates at most one private drop. Collected drops remain durable until banked.
create table if not exists public.convoy_loot(
 enemy bigint primary key, owner int not null references public.convoy_guards(seat) on delete cascade,
 pos float8 not null, lane float8 not null, resource text not null check(resource in ('Gold','Coal')),
 amount int not null check(amount between 1 and 2), collected boolean not null default false
);
create index if not exists convoy_loot_owner on public.convoy_loot(owner,collected);
alter table public.convoy_loot enable row level security;
revoke all on public.convoy_loot from public,anon,authenticated;

-- Called only under the shared world lock. Five steps per second, with separate damage and scoring clocks.
create or replace function public.convoy_step(t timestamptz) returns void
language plpgsql set search_path=public,pg_temp as $$
declare
 w convoy_world%rowtype; a record; b convoy_units%rowtype;
 seats int[]; n int; escorts int; k int; life int; hit int; points int;
 side_goal float8; gap float8; rate float8; goal float8; stride float8; wave_type int; old_m numeric;
begin
 select * into w from convoy_world where id=1 for update;
 select array_agg(seat) into seats from convoy_guards where lease>t;
 n:=cardinality(seats);
 if n is null or w.finished is not null then return; end if;
 old_m:=w.metres;
 if w.metres>=w.next_wave and not exists(select from convoy_units where owner is null) then
   w.wave:=w.wave+1;
   -- A guardian before each 10 km boundary, other camps vary with the seed.
   wave_type:=case when w.wave%100=0 then 13 else 8+mod(w.seed+w.wave*17,5) end;
   -- Two ranks of fighters. Keep a single landmark or guardian in the lead.
   for i in 1..(2*(n+1)-case when wave_type=10 then 1 when wave_type=11 then 2 else 0 end) loop
     k:=case when i=1 then wave_type when i=n+2 and wave_type=9 then 9 when i=2 and wave_type=11 then 12 else 8 end;
     life:=(case k when 13 then 480 when 12 then 200 when 11 then 180 when 10 then 210 else 85 end)*(1+.2*(n-1));
     insert into convoy_units(owner,kind,hp,max_hp,pos,lane,damage,reach)
       values(null,k,life,life,w.metres+case when wave_type=9 then 5 else 14 end+1+3*((i-1)/(n+1)),
         (mod(i-1,n+1)-n*.5)*1.9,
         case k when 13 then 17 when 12 then 10 when 10 then 0 when 11 then 0 else 6 end,
         case k when 12 then 13 when 9 then 8 else 2 end);
   end loop;
   w.next_wave:=w.wave*100+case when w.wave%100=99 then -3 else mod(w.seed+w.wave*37,35) end;
 end if;
 -- Patrols reinforce quiet stretches, measured in active time only.
 w.substep:=(w.substep+1)%5;
 if w.substep=0 then w.march:=w.march+1;end if;
 if w.substep=0 and w.march%45=0 and w.next_wave-w.metres>15 and
   not exists(select from convoy_units where owner is null) then
   for i in 1..(2*n) loop
     insert into convoy_units(kind,hp,max_hp,pos,lane,damage,reach)
     values(8,80,80,w.metres+11+3*((i-1)/n),(mod(i-1,n)-(n-1)*.5)*2,5,2);
   end loop;
 end if;

 -- Roster kinds 0..3, elites 4..7. Enemies 8..13.
 for a in select u.* from convoy_units u
   where u.owner is null or u.owner=any(seats) order by u.id loop
   if not exists(select from convoy_units where id=a.id) then continue; end if;
   if a.owner is not null then
     -- Idle and moving troops never acquire a target on their own.
     select * into b from convoy_units where id=a.enemy_id and owner is null and a.destination is null;
     goal:=coalesce(a.destination,b.pos,a.pos);
     side_goal:=coalesce(a.dest_lane,b.lane,a.lane);
     stride:=case when a.kind%4>=2 then 9 else 7 end;
   else
     select * into b from convoy_units where owner=any(seats) order by (pos-a.pos)^2+(lane-a.lane)^2,id limit 1;
     goal:=coalesce(b.pos,a.pos);side_goal:=coalesce(b.lane,a.lane);
     stride:=case when a.kind in (10,11,12) then 0 else 5 end;
     if a.kind=11 and w.substep=0 and w.march%12=0 and
       (select count(*) from convoy_units where owner is null)<=18 then
       insert into convoy_units(kind,hp,max_hp,pos,lane,damage,reach) values(8,75,75,a.pos,-1,6,2),(8,75,75,a.pos,1,6,2);
     end if;
   end if;
   gap:=sqrt((goal-a.pos)^2+(side_goal-a.lane)^2);
   if b.id is not null and gap<=a.reach and a.damage>0 then
     -- Movement stops at reach. Only a client impact can change HP.
     if a.target is distinct from b.id then
       update convoy_units set target=b.id,swing=null where id=a.id;
     end if;
   else
     if (stride>0 and gap>0) or a.destination is not null or a.target is not null or a.enemy_id is not null then
       rate:=case when gap=0 then 1
         when b.id is not null then least(stride*.2,greatest(0,gap-a.reach+.12))/gap
         else least(1,stride*.2/gap) end;
       update convoy_units set pos=a.pos+(goal-a.pos)*rate,lane=a.lane+(side_goal-a.lane)*rate,
         destination=case when rate<1 then a.destination end,dest_lane=case when rate<1 then a.dest_lane end,
         enemy_id=case when a.owner is null and stride>0 then b.id when b.id is not null then a.enemy_id end,target=null,swing=null where id=a.id;
     end if;
   end if;
 end loop;
 update convoy_guards g set lease=null where seat=any(seats) and not exists(select from convoy_units where owner=g.seat);
 update convoy_loot l set collected=true where not collected and l.owner=any(seats)
   and exists(select from convoy_units u where u.owner=l.owner and u.hp>0
     and (u.pos-l.pos)^2+(u.lane-l.lane)^2<=6.25);
 delete from convoy_loot where not collected and pos<w.metres-24;
 select count(*) into escorts from convoy_units where owner=any(seats) and (pos-w.metres)^2+lane^2<=25;
 -- Match the shared 23 m visibility range regardless of screen size.
 if exists(select from convoy_units where owner is null and abs(pos-w.metres)<=23) then
   w.reason:='Road blocked';
 elsif escorts=0 then w.reason:='Waiting for troops';
 else
   w.metres:=least(50000,w.metres+.2*least(.65,.18+.035*escorts));
   w.reason:='On the move';
   if w.substep=0 then
   for k in select distinct owner from convoy_units where owner=any(seats) and (pos-old_m)^2+lane^2<=25 loop
     update convoy_guards set score=score+1 where seat=k;
     w.total:=w.total+1;
   end loop;
   end if;
 end if;
 w.checkpoint:=floor(w.metres/1000);
 if w.metres>=50000 then
   w.finished:=t; w.reason:='Dockyard reached';
   update convoy_guards set reward=1000+floor(10000.0*score/greatest(1,w.total))::int,lease=null where score>0;
 end if;
 update convoy_world set substep=w.substep,march=w.march,metres=w.metres,wave=w.wave,next_wave=w.next_wave,cleared=w.cleared,
   checkpoint=w.checkpoint,reason=w.reason,total=w.total,finished=w.finished,tick=greatest(w.tick+interval '200 milliseconds',t-interval '1 second') where id=1;
end;
$$;
revoke all on function public.convoy_step(timestamptz) from public,anon,authenticated;

drop function if exists public.royal_convoy(text,uuid,int[],text,bigint);
create or replace function public.royal_convoy(p_action text default 'view',p_session uuid default null,
 p_counts int[] default null,p_order text default null,p_target bigint default null,p_commands jsonb default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 uid uuid:=auth.uid(); w convoy_world%rowtype; g convoy_guards%rowtype; t timestamptz;
 h timestamptz; roster jsonb; label_text text; seats int[]; k int; count_in int; elite int;
 qty int; life int; typ int; attacker convoy_units%rowtype; victim convoy_units%rowtype; damage_done int; hit_tick bigint; cmd jsonb; slot int:=0; away numeric; active boolean; online jsonb;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 -- Village HUD reads only active escort leases without locking the shared simulation.
 if p_action='presence' then
   return jsonb_build_object('count',(select count(*) from convoy_guards where lease>statement_timestamp()));
 end if;
 select * into strict w from convoy_world where id=1 for update;
 t:=clock_timestamp();
 h:=date_trunc('hour',t at time zone 'Asia/Colombo') at time zone 'Asia/Colombo';
 select * into g from convoy_guards where player=uid;
 if p_action='leave' and g.session_key=p_session then
   update convoy_guards set lease=null,session_key=null where seat=g.seat;
   return '{}';
 end if;
 if p_action='join' and w.finished is null then
   if p_session is null then raise exception 'Missing session'; end if;
   if (select count(*) from convoy_guards where lease>t and player<>uid)>=4 then raise exception 'Convoy full';end if;
   if not exists(select from convoy_guards where lease>t) then
     update convoy_world set tick=t where id=1;
   end if;
   select s.save_data->'soldiers',left(coalesce(nullif(trim(u.raw_user_meta_data->>'in_game_name'),''),
     nullif(trim(s.save_data->>'ownerName'),''),'Escort'),28) into strict roster,label_text
     from player_saves s join auth.users u on s.user_id=u.id where s.user_id=uid;
   insert into convoy_guards(player,label,seen) values(uid,label_text,w.metres)
     on conflict(player) do update set label=excluded.label returning * into g;
   if g.cycle is distinct from h then
     delete from convoy_units where owner=g.seat;
     update convoy_guards set cycle=h,spent=array[0,0,0,0],deployed=0,focus_id=null where seat=g.seat;
     g.deployed:=0;g.spent:=array[0,0,0,0];
   end if;
   if p_counts is not null then
     if array_ndims(p_counts) is distinct from 1 or array_lower(p_counts,1)<>1 or cardinality(p_counts)<>4 or
       exists(select from unnest(p_counts) x where x is null or x<0 or x>5) then raise exception 'Invalid squad';end if;
     select sum(x) into qty from unnest(p_counts) x;
     if qty+g.deployed>5 then raise exception 'Reinforcement limit reached';end if;
     -- Track spent slots by type, including casualties.
     for i in 0..3 loop
       select count(*),count(*) filter(where u->'valiant'='true'::jsonb) into count_in,elite
         from jsonb_array_elements(roster) u where coalesce((u->>'hp')::numeric,1)>0 and
         coalesce(u->'archer'='true'::jsonb,false)=(i%2=1) and coalesce(u->'horseman'='true'::jsonb,false)=(i>=2);
       if p_counts[i+1]>0 and p_counts[i+1]+g.spent[i+1]>count_in then raise exception 'Troops unavailable'; end if;
       for j in 1..p_counts[i+1] loop
         typ:=i+case when j+g.spent[i+1]<=elite then 4 else 0 end;
         life:=case when typ<4 then 120 when i%2=0 then 180 else 160 end;
         insert into convoy_units(owner,kind,hp,max_hp,pos,lane,damage,reach) values
           (g.seat,typ,life,life,w.metres,(slot+g.deployed-2)*1.95,case when typ<4 then 20 when i%2=0 then 30 else 35 end,
            case when i%2=0 then 2 else 10 end);
         slot:=slot+1;
       end loop;
       g.spent[i+1]:=g.spent[i+1]+p_counts[i+1];
     end loop;
     update convoy_guards set deployed=deployed+qty,spent=g.spent where seat=g.seat;
   end if;
   if not exists(select from convoy_units where owner=g.seat) then raise exception 'No surviving troops';end if;
   update convoy_units set destination=null,dest_lane=null,enemy_id=null,target=null,swing=null,
     pos=case when pos<w.metres-23 then w.metres else pos end where owner=g.seat;
   update convoy_guards set session_key=p_session,lease=least(h+interval '1 hour',t+interval '6 seconds') where seat=g.seat;
 elsif p_action='sync' and g.session_key=p_session and g.lease>t and w.finished is null then
   update convoy_guards set lease=least(h+interval '1 hour',t+interval '6 seconds') where seat=g.seat;
   if p_commands is not null then
     if jsonb_array_length(p_commands)>32 then raise exception 'Too many commands';end if;
     for cmd in select value from jsonb_array_elements(p_commands) loop
       if cmd->>'type'='impact' then
         -- Only the attacking player's device (or the defender for NPCs)
         -- reports contact. Serialize and deduplicate under the world lock.
         select * into attacker from convoy_units where id=(cmd->>'id')::bigint;
         if not found or attacker.damage<=0 or attacker.target is distinct from (cmd->>'enemy')::bigint
           or attacker.last_hit is distinct from (cmd->>'previous')::bigint then continue;end if;
         select * into victim from convoy_units where id=attacker.target;
         if not found then continue;end if;
         if attacker.owner is null then
           if victim.owner is distinct from g.seat then continue;end if;
         elsif attacker.owner<>g.seat or victim.owner is not null or attacker.enemy_id is distinct from victim.id then
           continue;
         end if;
         hit_tick:=w.march*5+w.substep;
         if (attacker.pos-victim.pos)^2+(attacker.lane-victim.lane)^2>attacker.reach^2
           or hit_tick-attacker.last_hit<6 or (cmd->>'damage')::int is distinct from attacker.damage then continue;end if;
         damage_done:=least(victim.hp,attacker.damage);
         if damage_done=victim.hp then
           if attacker.owner=g.seat and victim.owner is null and victim.kind in (8,9,13) and random()<.30 then
             insert into convoy_loot(enemy,owner,pos,lane,resource,amount)
             values(victim.id,g.seat,victim.pos,victim.lane,case when random()<.5 then 'Gold' else 'Coal' end,
               case when random()<.5 then 1 else 2 end);
           end if;
           delete from convoy_units where id=victim.id;
           if victim.kind>=10 then w.cleared:=array_append(w.cleared,w.wave);end if;
         else
           update convoy_units set hp=hp-damage_done where id=victim.id;
         end if;
         if attacker.owner is not null then
           update convoy_guards set score=score+damage_done where seat=g.seat;
           w.total:=w.total+damage_done;
           update convoy_world set total=w.total,cleared=w.cleared where id=1;
         elsif not exists(select from convoy_units where owner=g.seat) then
           update convoy_guards set lease=null where seat=g.seat;
         end if;
         update convoy_units set last_hit=hit_tick,
           impact=jsonb_build_array(hit_tick,victim.id,victim.pos,victim.lane)
           where id=attacker.id;
       elsif cmd->>'type'='move' and (cmd->>'x')::float8 between 0 and 50000
          and abs((cmd->>'x')::float8-w.metres)<=24 and abs((cmd->>'z')::float8)<=5.5 then
         update convoy_units set destination=(cmd->>'x')::float8,dest_lane=(cmd->>'z')::float8,
           enemy_id=null,target=null,swing=null where owner=g.seat and id=(cmd->>'id')::bigint;
       elsif cmd->>'type'='attack' and exists(select from convoy_units where id=(cmd->>'enemy')::bigint
           and owner is null and abs(pos-w.metres)<=23) then
         update convoy_units set destination=null,dest_lane=null,enemy_id=(cmd->>'enemy')::bigint,
           target=null,swing=null where owner=g.seat and id=(cmd->>'id')::bigint;
       end if;
     end loop;
   elsif p_order='move' and p_target between 0 and 5000000 and abs(p_target/100.0-w.metres)<=24 then
     update convoy_units set destination=p_target/100.0,dest_lane=null,enemy_id=null,target=null,swing=null where owner=g.seat;
   elsif p_order='attack' and exists(select from convoy_units where id=p_target and owner is null and abs(pos-w.metres)<=23) then
     update convoy_units set destination=null,dest_lane=null,enemy_id=p_target where owner=g.seat;
   end if;
   for i in 1..5 loop
     exit when w.tick>t-interval '200 milliseconds' or w.finished is not null;
     perform convoy_step(t);
     select * into w from convoy_world where id=1;
   end loop;
 end if;
 select * into g from convoy_guards where player=uid;
 active:=coalesce(g.session_key=p_session and g.lease>t and w.finished is null,false);
 away:=greatest(0,w.metres-coalesce(g.seen,w.metres));
 if active then update convoy_guards set seen=w.metres where seat=g.seat;end if;
 select array_agg(seat),jsonb_agg(jsonb_build_object('id',seat,'name',label,'score',score) order by seat)
 into seats,online from convoy_guards where lease>t;
 return jsonb_build_object('seed',w.seed,'m',w.metres,'checkpoint',w.checkpoint,
 'reason',w.reason,'total',w.total,'finished',w.finished,'score',coalesce(g.score,0),'reward',coalesce(g.reward,0),
 'paid',g.paid,'seat',g.seat,'active',active,'online',coalesce(online,'[]'),'away',floor(away),
 'lootReady',exists(select from convoy_loot where owner=g.seat and collected),
 'drops',coalesce((select jsonb_agg(jsonb_build_object('id',enemy,'x',pos,'lane',lane,'item',resource,'amount',amount))
   from convoy_loot where owner=g.seat and not collected),'[]'::jsonb),
 'reset',ceil(extract(epoch from h+interval '1 hour'-t)),
 'spent',case when g.cycle=h then g.spent else array[0,0,0,0] end,
 'units',coalesce((select jsonb_agg(jsonb_build_object('id',id,'owner',owner,'kind',kind,'hp',hp,
 'max',max_hp,'x',round(pos::numeric,2),'lane',round(lane::numeric,2),'target',target,'tx',destination,'tz',dest_lane,'enemy',enemy_id,'hit',last_hit,'damage',damage,'impact',impact,'reach',reach) order by id) from convoy_units
 where owner is null or owner=any(seats) or (owner=g.seat and g.cycle=h)),'[]'));
end;
$$;
revoke all on function public.royal_convoy(text,uuid,int[],text,bigint,jsonb) from public,anon;
grant execute on function public.royal_convoy(text,uuid,int[],text,bigint,jsonb) to authenticated;

create or replace function public.receive_convoy_reward(expected_time timestamptz)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); prize int; village jsonb; stamp timestamptz; gold numeric;
begin
 update convoy_guards set paid=clock_timestamp() where player=uid and reward>0 and paid is null returning reward into prize;
 if not found then return null;end if;
 select save_data,updated_at into strict village,stamp from player_saves where user_id=uid for update;
 if stamp is distinct from expected_time then raise exception 'Reload village before receiving rewards';end if;
 gold:=(village#>>'{resources,Gold}')::numeric;
 if gold is null then raise exception 'Missing balance';end if;
 village:=jsonb_set(jsonb_set(village,'{resources,Gold}',to_jsonb(gold+prize)),'{writeId}',to_jsonb(gen_random_uuid()));
 update player_saves set save_data=village,updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
   where user_id=uid returning updated_at into stamp;
 return jsonb_build_object('save_data',village,'updated_at',stamp,'totals',
 jsonb_build_object('Gold',prize,'Wood',0,'Stone',0,'Coal',0,'Food',0,'XP',0));
end;
$$;
revoke all on function public.receive_convoy_reward(timestamptz) from public,anon;
grant execute on function public.receive_convoy_reward(timestamptz) to authenticated;
-- Bank only server-confirmed pickups. A stale village write rolls back the deletion too.
create or replace function public.receive_convoy_loot(expected_time timestamptz)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); village jsonb; stamp timestamptz; coins int; coal int;
begin
 with picked as (
   delete from convoy_loot where owner=(select seat from convoy_guards where player=uid)
     and collected returning resource,amount
 )
 select coalesce(sum(amount) filter(where resource='Gold'),0),coalesce(sum(amount) filter(where resource='Coal'),0)
 into coins,coal from picked;
 if coins+coal=0 then return null; end if;
 select save_data,updated_at into strict village,stamp from player_saves where user_id=uid for update;
 if stamp is distinct from expected_time then raise exception 'Reload village before receiving loot'; end if;
 if village#>>'{resources,Gold}' is null then raise exception 'Missing balance'; end if;
 village:=jsonb_set(village,'{resources,Gold}',to_jsonb((village#>>'{resources,Gold}')::numeric+coins));
 village:=jsonb_set(village,'{resources,Coal}',to_jsonb(coalesce((village#>>'{resources,Coal}')::numeric,0)+coal));
 village:=jsonb_set(village,'{writeId}',to_jsonb(gen_random_uuid()));
 update player_saves set save_data=village,updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
   where user_id=uid returning updated_at into stamp;
 return jsonb_build_object('save_data',village,'updated_at',stamp,'totals',
   jsonb_build_object('Gold',coins,'Coal',coal,'Wood',0,'Stone',0,'Food',0,'XP',0));
end;
$$;
revoke all on function public.receive_convoy_loot(timestamptz) from public,anon;
grant execute on function public.receive_convoy_loot(timestamptz) to authenticated;
commit;
