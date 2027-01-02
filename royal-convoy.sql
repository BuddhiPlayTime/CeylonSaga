-- One community journey. First upgrade moves the old route to the new start. Reinstalls preserve progress.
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
alter table public.convoy_guards add column if not exists picked_gold int not null default 0;
alter table public.convoy_guards add column if not exists picked_coal int not null default 0;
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
-- NULL = open road, 0 = waiting for help, 1 = camp guarded, 2..81 = return, 82..101 = chop.
alter table public.convoy_world add column if not exists rescue int;
-- Rockfall: 0 awaiting dialogue, 1..8 collected bit mask + 1, 9 walk, 25 place, 36 retreat, 49 blast, 67 clear.
alter table public.convoy_world add column if not exists rockfall int;
alter table public.convoy_world add column if not exists tree_first boolean;
alter table public.convoy_world add column if not exists events_started int not null default 0;
alter table public.convoy_guards add column if not exists reinforce_at timestamptz;
alter table public.convoy_guards add column if not exists completed_day date;
-- NULL means the player has not joined this journey. Earlier distances are unknown.
alter table public.convoy_guards add column if not exists distance_xp int not null default 0;
alter table public.convoy_guards add column if not exists finish_xp int not null default 0;
alter table public.convoy_guards add column if not exists pushed numeric;
update public.convoy_guards set pushed=0 where cycle is not null and pushed is null
  and exists(select from public.convoy_world where finished is null);
create index if not exists convoy_owner on public.convoy_units(owner);
alter table public.convoy_world enable row level security;
alter table public.convoy_guards enable row level security;
alter table public.convoy_units enable row level security;
revoke all on public.convoy_world,public.convoy_guards,public.convoy_units from public,anon,authenticated;

-- One ground drop per kill, then one durable payout per active escort.
-- Existing collected loot remains payable only to its original recipient.
create table if not exists public.convoy_loot(
 enemy bigint not null, owner int not null references public.convoy_guards(seat) on delete cascade,
 pos float8 not null, lane float8 not null, resource text not null check(resource in ('Gold','Coal')),
 amount int not null check(amount between 1 and 2), collected boolean not null default false,
 primary key(enemy,owner)
);
do $upgrade$
begin
 if exists(select from pg_constraint where conrelid='public.convoy_loot'::regclass
           and conname='convoy_loot_pkey' and cardinality(conkey)=1) then
   alter table public.convoy_loot drop constraint convoy_loot_pkey, add primary key(enemy,owner);
 end if;
end;
$upgrade$;
create unique index if not exists convoy_ground_drop on public.convoy_loot(enemy) where not collected;
create index if not exists convoy_loot_owner on public.convoy_loot(owner,collected);
alter table public.convoy_loot enable row level security;
revoke all on public.convoy_loot from public,anon,authenticated;

-- Rebase a legacy journey once, keeping troop positions relative to the cart,
-- the current encounter, earned loot and contribution scores.
do $course$
declare w convoy_world%rowtype;
begin
 select * into w from convoy_world where id=1 for update;
 if w.tree_first is null then
   update convoy_units set pos=pos-w.metres,destination=destination-w.metres where w.metres<>0;
   update convoy_loot set pos=pos-w.metres where not collected;
   update convoy_guards set seen=0 where seen<>0;
   update convoy_world set tree_first=case when rescue is not null then true when rockfall is not null then false else random()<.5 end,
     events_started=case when rescue is not null or rockfall is not null then 1 else 0 end,
     metres=case when finished is null then 0 else 750 end,wave=0,next_wave=20,checkpoint=0,cleared='{}' where id=1;
 end if;
end;
$course$;

-- Bring unfinished journeys onto the new final approach without moving the cart back.
update public.convoy_world set next_wave=greatest(metres,case wave when 35 then 710 else 720 end)
 where id=1 and finished is null and wave in (35,36);

-- Apply the same balance to enemies already on the road.
update public.convoy_units set damage=case kind when 8 then 5 when 9 then 8 when 12 then 7 when 13 then 20 when 14 then 10 end
 where owner is null and kind in (8,9,12,13,14);

-- Called only under the shared world lock. Five steps per second, with separate damage and scoring clocks.
create or replace function public.convoy_step(t timestamptz) returns void
language plpgsql set search_path=public,pg_temp as $$
declare
 w convoy_world%rowtype; a record; b convoy_units%rowtype;
 seats int[]; n int; escorts int; k int; life int; hit int; points int;
 side_goal float8; gap float8; rate float8; goal float8; stride float8; wave_size int; wave_lead int; old_m numeric;
begin
 select * into w from convoy_world where id=1 for update;
 select array_agg(seat) into seats from convoy_guards where lease>t;
 n:=cardinality(seats);
 if n is null or w.finished is not null then return; end if;
 old_m:=w.metres;
 -- Forest towers harass passing escorts but never block a melee-only party.
 delete from convoy_units where owner is null and kind=12 and pos<w.metres-14;
 if w.rescue is null and w.rockfall is null and not exists(select from convoy_units where owner is null) then
   if (w.events_started=0 and w.metres>=230) or (w.events_started=1 and w.metres>=490) then
     if w.tree_first=(w.events_started=0) then w.rescue:=0;else w.rockfall:=0;end if;
     w.events_started:=w.events_started+1;
   elsif w.wave<37 and w.metres>=w.next_wave then
     w.wave:=w.wave+1;
     w.next_wave:=case w.wave when 35 then 710 when 36 then 720 else (w.wave+1)*20 end;
     -- Grow the formation every five waves. The final rank brings the commander.
     if w.wave in (4,10,16,22,28,34) then
       life:=200+40*(n-1);
       insert into convoy_units(kind,hp,max_hp,pos,lane,damage,reach)
         values(12,life,life,w.metres+4,case when random()<.5 then -8.5 else 8.5 end,7,12);
     end if;
     wave_size:=2+(w.wave-1)/5+n-1;
     -- Roll once per wave. Allow room for three ranks and the first pursuit steps.
     wave_lead:=14+floor(random()*3)::int;
     -- Roll once for the first melee slot. Keep the final wave reserved for the boss.
     for i in 1..wave_size loop
       k:=case when w.wave=37 and i=1 then 13 when i=1 and random()<.25 then 14 when i%4=0 then 9 else 8 end;
       life:=case k when 13 then 1200+160*(n-1) when 14 then 300 when 9 then 110 else 120 end;
       insert into convoy_units(kind,hp,max_hp,pos,lane,damage,reach)
         values(k,life,life,least(749,w.metres+wave_lead+2*((i-1)/5)),
           (mod(i-1,5)-(least(5,wave_size-5*((i-1)/5))-1)*.5)*1.9,
           case k when 13 then 20 when 14 then 10 when 9 then 8 else 5 end,case when k=9 then 8 else 2 end);
     end loop;
   end if;
 end if;
 w.substep:=(w.substep+1)%5;
 if w.substep=0 then w.march:=w.march+1;end if;

 if w.rockfall=0 and exists(select from convoy_units where owner=any(seats)
     and (pos-w.metres-5)^2+(lane-3)^2<=9) then
   w.rockfall:=1;
 elsif w.rockfall between 1 and 7 then
   for k in select bit_value from (values (1,4,-12),(2,10,-23),(4,3,-35)) pieces(bit_value,dx,dz)
     where exists(select from convoy_units where owner=any(seats)
       and (pos-w.metres-dx)^2+(lane-dz)^2<=6.25) loop
     w.rockfall:=1+((w.rockfall-1)|k);
   end loop;
 elsif w.rockfall=8 and exists(select from convoy_units where owner=any(seats)
     and destination is not null and (pos-w.metres-5)^2+(lane-3)^2<=9
     and (destination-w.metres-5)^2+(dest_lane-3)^2<=9) then
   w.rockfall:=9;
   update convoy_units set destination=w.metres,dest_lane=mod(id,5)-2 where owner is not null;
 elsif w.rockfall>=9 then
   if w.rockfall<67 then w.rockfall:=w.rockfall+1;
   elsif not exists(select from convoy_units where owner=any(seats) and lane< -5.5) then
     w.rockfall:=null;
     update convoy_units set pos=w.metres,lane=mod(id,5)-2,destination=null,dest_lane=null
       where owner is not null and lane< -5.5;
   end if;
 end if;
 if w.rescue=0 and exists(select from convoy_units where owner=any(seats)
     and (pos-w.metres-5)^2+(lane-3)^2<=9) then
   w.rescue:=1;
   for i in 0..n+1 loop
     life:=case when i=0 then 110 else 120 end;
     insert into convoy_units(kind,hp,max_hp,pos,lane,damage,reach)
     values(case when i=0 then 9 else 8 end,life,life,w.metres+6+i%3,-40+i/3*1.4,case when i=0 then 8 else 5 end,case when i=0 then 6 else 2 end);
   end loop;
 elsif w.rescue=1 and not exists(select from convoy_units where owner is null) then
   w.rescue:=2;
   update convoy_units set destination=w.metres,dest_lane=mod(id,5)-2,enemy_id=null,target=null
     where owner is not null and (lane< -5.5 or dest_lane< -5.5);
 elsif w.rescue>=2 then
   w.rescue:=case when w.rescue<101 then w.rescue+1 end;
   if w.rescue is null then
     update convoy_units set pos=w.metres,lane=mod(id,5)-2,destination=null,dest_lane=null
       where owner is not null and lane< -5.5;
     delete from convoy_loot where not collected and lane< -5.5;
   end if;
 end if;

 -- Roster kinds 0..3, elites 4..7. Enemies 8..14 (13 boss, 14 elite giant).
 for a in select u.* from convoy_units u
   where u.owner is null or u.owner=any(seats) order by u.id loop
   if not exists(select from convoy_units where id=a.id) then continue; end if;
   if a.owner is not null then
     -- Idle and moving troops never acquire a target on their own.
     select * into b from convoy_units where id=a.enemy_id and owner is null and a.destination is null
       and (kind<>12 or a.reach>5);
     goal:=coalesce(a.destination,b.pos,a.pos);
     side_goal:=coalesce(a.dest_lane,b.lane,a.lane);
     stride:=case when a.kind%4>=2 then 9 else 7 end;
     if w.rockfall>=9 and a.lane< -5.5 then
       a.destination:=w.metres;a.dest_lane:=mod(a.id,5)-2;
     end if;
     if w.rockfall>=8 and a.lane< -5.5 and a.dest_lane>=-5.5 then
       goal:=w.metres+7+(mod(a.id,5)-2)*.85;side_goal:=-4;
     end if;
     -- Reacquire the trail after reconnects. Keep the cart as the final destination.
     if w.rescue>=2 and a.lane< -5.5 then
       goal:=least(750,w.metres+7+(mod(a.id,5)-2)*.85);
       side_goal:=-4;
       stride:=2.8;
       a.destination:=w.metres;
       a.dest_lane:=mod(a.id,5)-2;
     end if;
   else
     select * into b from convoy_units where owner=any(seats) order by (pos-a.pos)^2+(lane-a.lane)^2,id limit 1;
     -- Camp guards hold their ground until approached or attacked.
     if w.rescue=1 and a.enemy_id is null and a.hp=a.max_hp and
        (a.pos-b.pos)^2+(a.lane-b.lane)^2>36 then continue;end if;
     goal:=coalesce(b.pos,a.pos);side_goal:=coalesce(b.lane,a.lane);
     stride:=case when a.kind in (10,11,12) then 0 else 5 end;
     if a.kind=11 and w.substep=0 and w.march%12=0 and
       (select count(*) from convoy_units where owner is null)<=18 then
       insert into convoy_units(kind,hp,max_hp,pos,lane,damage,reach) values(8,120,120,a.pos,-1,5,2),(8,120,120,a.pos,1,5,2);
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
 update convoy_guards g set lease=null,reinforce_at=t+interval '15 minutes' where seat=any(seats) and not exists(select from convoy_units where owner=g.seat);
 -- The world lock serializes pickups. Consume the ground row once even when
 -- multiple troops reach it together, then award the same roll to each live seat.
 with picked as (
   delete from convoy_loot l where not l.collected
     and exists(select from convoy_units u where u.owner=any(seats) and u.hp>0
       and (u.pos-l.pos)^2+(u.lane-l.lane)^2<=6.25)
   returning l.enemy,l.pos,l.lane,l.resource,l.amount
 ), awarded as (
   insert into convoy_loot(enemy,owner,pos,lane,resource,amount,collected)
   select p.enemy,g.seat,p.pos,p.lane,p.resource,p.amount,true
   from picked p cross join convoy_guards g where g.lease>t
   returning owner,resource,amount
 )
 update convoy_guards g set picked_gold=g.picked_gold+awards.gold,picked_coal=g.picked_coal+awards.coal
 from (select owner,sum(case when resource='Gold' then amount else 0 end) gold,
              sum(case when resource='Coal' then amount else 0 end) coal
       from awarded group by owner) awards where g.seat=awards.owner;
 delete from convoy_loot where not collected and pos<w.metres-24;
 select count(*) into escorts from convoy_units where owner=any(seats) and (pos-w.metres)^2+lane^2<=25;
 -- Match the shared 23 m visibility range regardless of screen size.
 if w.rockfall is not null then
   w.reason:=case when w.rockfall=0 then 'Rock blockade' when w.rockfall<8 then 'Missing kit'
     when w.rockfall=8 then 'Return the kit' else 'Clearing the rocks' end;
 elsif w.rescue is not null then
   w.reason:=case when w.rescue=0 then 'Fallen tree' when w.rescue=1 then 'Bandit camp'
     when w.rescue<82 then 'Villager rescued' else 'Clearing the road' end;
 elsif exists(select from convoy_units where owner is null and kind<>12) then
   w.reason:=case when w.wave=37 then 'Final boss' else 'Wave '||w.wave||' / 37' end;
 elsif escorts=0 then w.reason:='Waiting for troops';
 else
   -- Boost player scaling by 50% before capping at 350%: 285%, 330%, 350%, 350%.
   w.metres:=least(750,w.next_wave,w.metres+.2*least(.65,.18+.035*escorts)*least(3.5,1.5*(1.9+.3*(n-1))));
   w.reason:='On the move';
   -- Credit each escort once per movement tick, regardless of squad size.
   update convoy_guards set pushed=coalesce(pushed,0)+(w.metres-old_m),
     distance_xp=distance_xp+50*(floor((coalesce(pushed,0)+(w.metres-old_m))/100)-floor(coalesce(pushed,0)/100))::int,
     score=score+case when w.substep=0 then 1 else 0 end
     where seat in (select owner from convoy_units where owner=any(seats) and (pos-old_m)^2+lane^2<=25);
   get diagnostics k = row_count;
   if w.substep=0 then w.total:=w.total+k;end if;
 end if;
 w.checkpoint:=floor(w.metres/150);
 if w.metres>=750 and w.wave=37 and not exists(select from convoy_units where owner is null) then
   w.finished:=t; w.reason:='Dockyard reached';
   update convoy_guards set pushed=null where pushed is not null;
   -- Keep outstanding rewards from earlier days. Score does not affect the prize.
   update convoy_guards set finish_xp=250+case when paid is null then finish_xp else 0 end, reward=5000+case when paid is null then coalesce(reward,0) else 0 end,
       paid=null,completed_day=(t at time zone 'Asia/Colombo')::date
     where lease>t and completed_day is distinct from (t at time zone 'Asia/Colombo')::date;
   update convoy_guards set lease=null where lease>t;
 end if;
 update convoy_world set events_started=w.events_started,rockfall=w.rockfall,rescue=w.rescue,substep=w.substep,march=w.march,metres=w.metres,wave=w.wave,next_wave=w.next_wave,cleared=w.cleared,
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
 roster jsonb; label_text text; seats int[]; k int; count_in int; elite int;
 qty int; life int; typ int; attacker convoy_units%rowtype; victim convoy_units%rowtype; damage_done int; hit_tick bigint; cmd jsonb; slot int:=0; away numeric; active boolean; online jsonb;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 -- Village HUD reads only active escort leases without locking the shared simulation.
 if p_action='presence' then
   return jsonb_build_object('count',(select count(*) from convoy_guards where lease>statement_timestamp()));
 end if;
 select * into strict w from convoy_world where id=1 for update;
 t:=clock_timestamp();

 -- Roll the shared journey once under the world lock. Keep unclaimed credits
 -- and daily completion dates independent of the next convoy.
 if w.finished<=t-interval '60 seconds' and p_action in ('view','join') then
   -- All units belong to the single locked world. Only clear the expired run.
   delete from convoy_units where exists (
     select 1 from convoy_world cw where cw.id=w.id and cw.finished=w.finished
       and cw.finished<=t-interval '60 seconds'
   );
   delete from convoy_loot where not collected;
   update convoy_guards set score=0,seen=0,pushed=null,lease=null,session_key=null,cycle=null,
     spent=array[0,0,0,0],deployed=0,picked_gold=0,picked_coal=0,focus_id=null
   where cycle is not null or session_key is not null or lease is not null or pushed is not null
      or score<>0 or seen<>0 or deployed<>0 or spent<>array[0,0,0,0]
      or picked_gold<>0 or picked_coal<>0 or focus_id is not null;
   update convoy_world set seed=floor(random()*1000000)::int,metres=0,march=0,substep=0,checkpoint=0,
     wave=0,next_wave=20,cleared='{}',tree_first=random()<.5,events_started=0,rescue=null,rockfall=null,
     total=0,finished=null,tick=t,reason='Waiting for escorts' where id=1 returning * into w;
 end if;
 select * into g from convoy_guards where player=uid;
 -- Refresh a defeated squad only after its personal cooldown. Old saves
 -- without a recorded defeat time can redeploy if they have no survivors.
 if g.reinforce_at<=t or (g.reinforce_at is null and g.deployed>0 and w.finished is null
     and not exists(select from convoy_units where owner=g.seat)) then
   update convoy_guards set reinforce_at=null,cycle=null,spent=array[0,0,0,0],deployed=0,
     picked_gold=0,picked_coal=0,focus_id=null where seat=g.seat returning * into g;
 end if;
 if p_action='leave' and g.session_key=p_session then
   update convoy_guards set lease=null,session_key=null where seat=g.seat;
   return '{}';
 end if;
 if p_action='join' and w.finished is null then
   if g.completed_day=(t at time zone 'Asia/Colombo')::date then
     raise exception 'Convoy completed today. Return after midnight in Sri Lanka.';
   end if;
   if g.reinforce_at>t then raise exception 'Reinforcements are still on cooldown'; end if;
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
   -- The hour refreshes the next deployment, never the live squad's connection.
   update convoy_guards set cycle=coalesce(cycle,t),pushed=coalesce(pushed,0),session_key=p_session,lease=t+interval '6 seconds' where seat=g.seat;
 elsif p_action='sync' and g.session_key=p_session and g.lease>t and w.finished is null then
   update convoy_guards set lease=t+interval '6 seconds' where seat=g.seat;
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
           if attacker.owner=g.seat and victim.owner is null and victim.kind in (8,9,13,14) and random()<.30 then
             insert into convoy_loot(enemy,owner,pos,lane,resource,amount)
             values(victim.id,g.seat,victim.pos,victim.lane,case when random()<.5 then 'Gold' else 'Coal' end,
               case when random()<.5 then 1 else 2 end);
           end if;
           delete from convoy_units where id=victim.id;
           if victim.kind between 10 and 13 then w.cleared:=array_append(w.cleared,w.wave);end if;
         else
           update convoy_units set hp=hp-damage_done where id=victim.id;
         end if;
         if attacker.owner is not null then
           update convoy_guards set score=score+damage_done where seat=g.seat;
           w.total:=w.total+damage_done;
           update convoy_world set total=w.total,cleared=w.cleared where id=1;
         elsif not exists(select from convoy_units where owner=g.seat) then
           update convoy_guards set lease=null,reinforce_at=t+interval '15 minutes' where seat=g.seat;
         end if;
         update convoy_units set last_hit=hit_tick,
           impact=jsonb_build_array(hit_tick,victim.id,victim.pos,victim.lane)
           where id=attacker.id;
       elsif cmd->>'type'='move' and (cmd->>'x')::float8 between 0 and 750
          and abs((cmd->>'x')::float8-w.metres)<=24 and
          (abs((cmd->>'z')::float8)<=5.5 or ((w.rescue=1 or w.rockfall between 1 and 7) and (cmd->>'z')::float8 between -46 and -5.5
            and abs((cmd->>'x')::float8-w.metres-7)<=10)) then
         update convoy_units set destination=(cmd->>'x')::float8,dest_lane=(cmd->>'z')::float8,
           enemy_id=null,target=null,swing=null where owner=g.seat and id=(cmd->>'id')::bigint;
       elsif cmd->>'type'='attack' and exists(select from convoy_units where id=(cmd->>'enemy')::bigint
           and owner is null and abs(pos-w.metres)<=23) then
         update convoy_units set destination=null,dest_lane=null,enemy_id=(cmd->>'enemy')::bigint,
           target=null,swing=null where owner=g.seat and id=(cmd->>'id')::bigint;
       end if;
     end loop;
   elsif p_order='move' and p_target between 0 and 75000 and abs(p_target/100.0-w.metres)<=24 then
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
 'course',750,'wave',w.wave,'nextWave',w.next_wave,'elapsed',w.march,
 'participants',case when not active then coalesce((select jsonb_agg(
   jsonb_build_object('id',seat,'name',label,'metres',round(pushed,2)) order by pushed desc,seat)
   from convoy_guards where pushed is not null),'[]'::jsonb) end,
 'completed',coalesce(g.completed_day=(t at time zone 'Asia/Colombo')::date,false),
 'restart',ceil(extract(epoch from w.finished+interval '60 seconds'-t)),
 'reason',w.reason,'rescue',w.rescue,'rockfall',w.rockfall,'total',w.total,'finished',w.finished,'score',coalesce(g.score,0),'finishXP',g.finish_xp,'reward',coalesce(g.reward,0),
 'paid',g.paid,'seat',g.seat,'active',active,'online',coalesce(online,'[]'),'away',floor(away),
 'picked',jsonb_build_object('Gold',case when g.reinforce_at is null then coalesce(g.picked_gold,0) else 0 end,
                              'Coal',case when g.reinforce_at is null then coalesce(g.picked_coal,0) else 0 end),
 'lootReady',coalesce(g.distance_xp,0)>0 or exists(select from convoy_loot where owner=g.seat and collected),
 'drops',coalesce((select jsonb_agg(jsonb_build_object('id',enemy,'x',pos,'lane',lane,'item',resource,'amount',amount))
   from convoy_loot where active and not collected),'[]'::jsonb),
 'cooldown',coalesce(g.reinforce_at>t,false),
 'reset',greatest(0,ceil(extract(epoch from g.reinforce_at-t))),
 'spent',coalesce(g.spent,array[0,0,0,0]),
 'units',coalesce((select jsonb_agg(jsonb_build_object('id',id,'owner',owner,'kind',kind,'hp',hp,
 'max',max_hp,'x',round(pos::numeric,2),'lane',round(lane::numeric,2),'target',target,'tx',destination,'tz',dest_lane,'enemy',enemy_id,'hit',last_hit,'damage',damage,'impact',impact,'reach',reach) order by id) from convoy_units
 where owner is null or owner=any(seats) or owner=g.seat),'[]'));
end;
$$;
revoke all on function public.royal_convoy(text,uuid,int[],text,bigint,jsonb) from public,anon;
grant execute on function public.royal_convoy(text,uuid,int[],text,bigint,jsonb) to authenticated;

create or replace function public.receive_convoy_reward(expected_time timestamptz)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); prize int; bonus int; village jsonb; stamp timestamptz; gold numeric;
begin
 update convoy_guards set paid=clock_timestamp() where player=uid and reward>0 and paid is null returning reward,finish_xp into prize,bonus;
 if not found then return null;end if;
 select save_data,updated_at into strict village,stamp from player_saves where user_id=uid for update;
 if stamp is distinct from expected_time then raise exception 'Reload village before receiving rewards';end if;
 gold:=(village#>>'{resources,Gold}')::numeric;
 if gold is null then raise exception 'Missing balance';end if;
 if bonus>0 then
   village:=jsonb_set(village,'{playerXP}',to_jsonb(coalesce((village->>'playerXP')::bigint,jsonb_array_length(village->'completedMissions')*75,0)+bonus));
 end if;
 village:=jsonb_set(jsonb_set(village,'{resources,Gold}',to_jsonb(gold+prize)),'{writeId}',to_jsonb(gen_random_uuid()));
 update player_saves set save_data=village,updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
   where user_id=uid returning updated_at into stamp;
 return jsonb_build_object('save_data',village,'updated_at',stamp,'totals',
 jsonb_build_object('Gold',prize,'Wood',0,'Stone',0,'Coal',0,'Food',0,'XP',bonus));
end;
$$;
revoke all on function public.receive_convoy_reward(timestamptz) from public,anon;
grant execute on function public.receive_convoy_reward(timestamptz) to authenticated;
-- Bank only server-confirmed pickups. A stale village write rolls back the deletion too.
create or replace function public.receive_convoy_loot(expected_time timestamptz)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); village jsonb; stamp timestamptz; coins int; coal int; bonus int;
begin
 select distance_xp into bonus from convoy_guards where player=uid for update;
 if not found then return null;end if;
 if bonus>0 then update convoy_guards set distance_xp=0 where player=uid;end if;
 with picked as (
   delete from convoy_loot where owner=(select seat from convoy_guards where player=uid)
     and collected returning resource,amount
 )
 select coalesce(sum(amount) filter(where resource='Gold'),0),coalesce(sum(amount) filter(where resource='Coal'),0)
 into coins,coal from picked;
 if coins+coal+bonus=0 then return null; end if;
 select save_data,updated_at into strict village,stamp from player_saves where user_id=uid for update;
 if stamp is distinct from expected_time then raise exception 'Reload village before receiving loot'; end if;
 if village#>>'{resources,Gold}' is null then raise exception 'Missing balance'; end if;
 if bonus>0 then
   village:=jsonb_set(village,'{playerXP}',to_jsonb(coalesce((village->>'playerXP')::bigint,jsonb_array_length(village->'completedMissions')*75,0)+bonus));
 end if;
 village:=jsonb_set(village,'{resources,Gold}',to_jsonb((village#>>'{resources,Gold}')::numeric+coins));
 village:=jsonb_set(village,'{resources,Coal}',to_jsonb(coalesce((village#>>'{resources,Coal}')::numeric,0)+coal));
 village:=jsonb_set(village,'{writeId}',to_jsonb(gen_random_uuid()));
 update player_saves set save_data=village,updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
   where user_id=uid returning updated_at into stamp;
 return jsonb_build_object('save_data',village,'updated_at',stamp,'totals',
   jsonb_build_object('Gold',coins,'Coal',coal,'Wood',0,'Stone',0,'Food',0,'XP',bonus));
end;
$$;
revoke all on function public.receive_convoy_loot(timestamptz) from public,anon;
grant execute on function public.receive_convoy_loot(timestamptz) to authenticated;
commit;
