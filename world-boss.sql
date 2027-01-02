begin;
create table if not exists public.world_boss_entries (
  event_day date not null,
  player_id uuid not null references auth.users(id) on delete cascade,
  troops integer[] not null check (array_ndims(troops)=1 and array_lower(troops,1)=1
    and cardinality(troops)=4 and array_position(troops,null) is null and 0<=all(troops)
    and troops[1]+troops[2]+troops[3]+troops[4] between 1 and 3),
  registered_at timestamptz not null default now(),
  primary key(event_day, player_id)
);
alter table public.world_boss_entries enable row level security;
revoke all on public.world_boss_entries from public,anon,authenticated;


alter table public.world_boss_entries add column if not exists seat integer generated always as identity;
alter table public.world_boss_entries add column if not exists deployed boolean not null default false;

-- One row per Sri Lankan evening. Only the RPCs can read or modify this state.
create table if not exists public.world_boss_battles(
  event_day date primary key, tick integer not null, hp integer not null, capacity integer not null,
  bx float8 not null default 18, bz float8 not null default -42,
  engaged boolean not null default false, next_cast integer not null default 0,
  cycle integer not null default 0, warning jsonb, impact jsonb,
  players jsonb not null default '{}', army float8[][] not null default '{}'
);
-- Keep the flight record after landing so reconnects cannot trigger it again.
alter table public.world_boss_battles add column if not exists flight jsonb;
alter table public.world_boss_battles add column if not exists next_swipe integer not null default 0;
alter table public.world_boss_battles add column if not exists swipe_side integer not null default 0;
alter table public.world_boss_battles enable row level security;
revoke all on public.world_boss_battles from public,anon,authenticated;

-- One recording per event. No client can upload or directly query frames.
create table if not exists public.world_boss_frames(
  event_day date not null references public.world_boss_battles(event_day) on delete cascade,
  tick integer not null,
  frame jsonb not null,
  primary key(event_day,tick)
);
alter table public.world_boss_frames enable row level security;
revoke all on public.world_boss_frames from public,anon,authenticated;

create or replace function public.world_boss_replay(p_day date,p_after integer default -1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  stamp timestamptz:=clock_timestamp();
  starts timestamptz:=(p_day+time '21:00') at time zone 'Asia/Colombo';
  expires timestamptz:=starts+interval '23 hours 55 minutes';
  battle public.world_boss_battles%rowtype;
  frames jsonb;
begin
  if auth.uid() is null or starts is null or stamp<starts or stamp>=expires then
    raise exception 'Replay unavailable';
  end if;
  select * into battle from public.world_boss_battles where event_day=p_day;
  if not found or (battle.hp>0 and stamp<starts+interval '10 minutes') then
    raise exception 'Replay unavailable';
  end if;
  select jsonb_agg(f.frame order by f.tick) into frames from (
    select tick,frame from public.world_boss_frames
    where event_day=p_day and tick>p_after order by tick limit 80
  ) f;
  return jsonb_build_object('frames',coalesce(frames,'[]'::jsonb),'players',battle.players,
    'damageBySeat',case when p_after=-1 then (
      select jsonb_object_agg(t.seat,t.damage) from (
        select battle.army[i][1]::int as seat,sum(battle.army[i][12])::int as damage
        from generate_subscripts(battle.army,1) i group by 1
      ) t
    ) end,
    'max',battle.capacity,'untilMs',floor(extract(epoch from expires-stamp)*1000),
    'lastTick',(select max(tick) from public.world_boss_frames where event_day=p_day));
end;
$$;
revoke all on function public.world_boss_replay(date,integer) from public,anon;
grant execute on function public.world_boss_replay(date,integer) to authenticated;

-- One durable entitlement per registered player who entered the live battle.
-- Store the amounts at victory
-- so changing future prizes never changes an offline player's payout.
create table if not exists public.world_boss_rewards (
  player_id uuid not null references auth.users(id) on delete cascade,
  event_day date not null,
  prize jsonb not null,
  paid_at timestamptz,
  primary key(player_id,event_day)
);
alter table public.world_boss_rewards enable row level security;
revoke all on public.world_boss_rewards from public,anon,authenticated;

create or replace function public.world_boss_event(p_day date default null,p_troops integer[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  stamp timestamptz := clock_timestamp();
  d date := (stamp at time zone 'Asia/Colombo')::date;
  starts timestamptz := (d + time '21:00') at time zone 'Asia/Colombo';
  roster jsonb;
  replay_day date;
  i integer;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  -- Expiry is enforced on every page read, even with no players online.
  replay_day:=case when stamp>=starts then d else d-1 end;
  delete from public.world_boss_frames where event_day<case when stamp>=starts-interval '5 minutes' then d else d-1 end;
  if stamp>=starts+interval '10 minutes' then
    d:=d+1;
    starts:=starts+interval '24 hours';
  end if;
  if p_troops is not null then
    if p_day is distinct from d or stamp<starts-interval '5 minutes' then
      raise exception 'Registration closed';
    end if;
    if cardinality(p_troops)<>4 or array_ndims(p_troops)<>1 or array_lower(p_troops,1)<>1
      or array_position(p_troops,null) is not null or 0>any(p_troops) or 3<any(p_troops)
      or p_troops[1]+p_troops[2]+p_troops[3]+p_troops[4] not between 1 and 3 then
      raise exception 'Choose one to three troops';
    end if;
    select save_data->'soldiers' into roster from public.player_saves where user_id=uid;
    for i in 0..3 loop
      if p_troops[i+1]>(select count(*) from jsonb_array_elements(roster) u
        where coalesce((u->>'hp')::numeric,1)>0
        and (case when u->'archer'='true'::jsonb then 1 else 0 end
            +case when u->'horseman'='true'::jsonb then 2 else 0 end)=i) then
        raise exception 'Troops unavailable';
      end if;
    end loop;
    insert into public.world_boss_entries(event_day,player_id,troops)
      values(d,uid,p_troops) on conflict(event_day,player_id) do update set troops=excluded.troops
      where not public.world_boss_entries.deployed;
    if not found then raise exception 'Squad already deployed'; end if;
    -- Match sync's entry-then-battle lock order. A simultaneous killing blow
    -- either sees this registration or closes the event before it commits.
    perform 1 from public.world_boss_battles where event_day=d for share;
    if exists(select from public.world_boss_battles where event_day=d and hp=0) then
      raise exception 'Gurulu Raksha already defeated';
    end if;
    if clock_timestamp()>=starts+interval '10 minutes' then raise exception 'Registration closed';end if;
  end if;
  return jsonb_build_object('day',d,'nowMs',floor(extract(epoch from stamp)*1000),
    'startMs',floor(extract(epoch from starts)*1000),
    'replay',(select jsonb_build_object('day',b.event_day,'victory',b.hp=0,
      'expiresMs',floor(extract(epoch from ((b.event_day+1+time '20:55') at time zone 'Asia/Colombo'))*1000))
      from public.world_boss_battles b where b.event_day=replay_day
      and stamp<((b.event_day+1+time '20:55') at time zone 'Asia/Colombo')
      and (b.hp=0 or stamp>=((b.event_day+time '21:10') at time zone 'Asia/Colombo'))
      and exists(select from public.world_boss_frames where event_day=b.event_day)),
    'pendingReward',exists(select from public.world_boss_rewards where player_id=uid and paid_at is null),
    'deployed',coalesce((select deployed from public.world_boss_entries where event_day=d and player_id=uid),false),
    'victory',exists(select from public.world_boss_battles where event_day=d and hp=0),
    'troops',(select troops from public.world_boss_entries where event_day=d and player_id=uid));
end;
$$;
revoke all on function public.world_boss_event(date,integer[]) from public,anon;
grant execute on function public.world_boss_event(date,integer[]) to authenticated;

-- Command slots are local to auth.uid(). No player supplies hit points or damage.
-- Army columns (1-based): seat, slot, kind, x, z, hp, next strike, order,
-- destination x/z, strike count, damage dealt, last active tick.
create or replace function public.world_boss_sync(p_day date, p_orders jsonb default '[]')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  starts timestamptz:=(p_day+time '21:00') at time zone 'Asia/Colombo';
  stamp timestamptz:=clock_timestamp();
  entry public.world_boss_entries%rowtype;
  game public.world_boss_battles%rowtype;
  a float8[][]; unit float8[]; cmd jsonb; zones jsonb; area jsonb;
  i int; j int; k int; n int; t int; current_tick int; initial int; slot int:=0;
  distance float8; nearest float8; target int; x float8; z float8; dx float8; dz float8;
  ratio float8; reach float8; ranged boolean; strike int; rage boolean; wind int; action int;
  airborne boolean;
  prize jsonb;
  valiant_count int; roster jsonb; display_name text; changed boolean:=false; spawn_x float8; spawn_z float8;
begin
  if who is null or starts is null or stamp<starts or stamp>=starts+interval '11 minutes' then
    raise exception 'World boss event is not active';
  end if;
  if p_orders is null or jsonb_typeof(p_orders)<>'array' or jsonb_array_length(p_orders)>3
     or pg_column_size(p_orders)>1024 then raise exception 'Invalid orders'; end if;
  select * into entry from public.world_boss_entries where event_day=p_day and player_id=who for update;
  if not found then raise exception 'Register a squad first'; end if;
  if stamp>=starts+interval '10 minutes' and not entry.deployed then raise exception 'Event closed'; end if;
  select * into game from public.world_boss_battles where event_day=p_day for update;
  if not found then
    select 3600 + 900 * greatest(count(*) - 1, 0) into initial from public.world_boss_entries where event_day=p_day;
    delete from public.world_boss_frames where event_day<p_day;
    insert into public.world_boss_battles(event_day,tick,hp,capacity)
      values(p_day,floor(extract(epoch from stamp-starts)*5)::int,initial,initial)
      on conflict do nothing;
    select * into game from public.world_boss_battles where event_day=p_day for update;
  end if;
  stamp:=clock_timestamp();
  current_tick:=least(3000,floor(extract(epoch from stamp-starts)*5)::int);
  a:=game.army;
  n:=coalesce(array_length(a,1),0);
  -- The first poll after each 200 ms boundary advances everyone exactly once.
  -- No offline farming if all clients disappear.
  if current_tick>game.tick and game.hp>0 then
    changed:=true;
    for t in greatest(game.tick+1,current_tick-49)..least(current_tick,2999) loop
      airborne:=false;
      if game.flight is not null and t<=(game.flight->>'at')::int+30 then
        ratio:=least(1,(t-(game.flight->>'at')::int)/30.0);
        airborne:=ratio<1;
        ratio:=ratio*ratio*(3-2*ratio);
        game.bx:=(game.flight->>'x')::float8*(1-ratio);
        game.bz:=(game.flight->>'z')::float8*(1-ratio)+(game.flight->>'toZ')::float8*ratio;
      end if;
      rage:=game.hp*5<=game.capacity*2;
      target:=0;nearest:=1e6;
      for i in 1..n loop
        if a[i][6]<=0 then continue; end if;
        x:=a[i][4];z:=a[i][5];
        if t-a[i][13]<=45 then
          ranged:=a[i][3]::int%2=1;
          reach:=case when ranged then 13.6 else 6.3 end;
          dx:=game.bx-x; dz:=game.bz-z;
          if not airborne and a[i][8]<>1 and dx*dx+dz*dz<=reach*reach then
            if t>=a[i][7] then
              strike:=least(game.hp,case when a[i][3] in (5,7) then 35 when ranged then 17 when a[i][3] in (4,6) then 30 else 20 end);
              game.hp:=game.hp-strike;
              a[i][7]:=t+6;a[i][11]:=a[i][11]+1;a[i][12]:=a[i][12]+strike;
              exit when game.hp=0;
              if game.flight is null and game.hp*2<=game.capacity and (game.hp+strike)*2>game.capacity then
                game.flight:=jsonb_build_object('at',t,'x',game.bx,'z',game.bz,'toZ',case when game.bz> -65 then -129 else 15 end);
                airborne:=true;
                game.warning:=null;
                game.next_cast:=t+40;
                game.next_swipe:=t+32;
              end if;
            end if;
            -- Fan out instead of stacking every attacker at the nearest edge.
            if a[i][8]=2 then
              ratio:=a[i][1]*2.39996+a[i][2]*.84;
              dx:=dx+sin(ratio)*(reach-1);dz:=dz+cos(ratio)*(reach-1);
              distance:=sqrt(dx*dx+dz*dz);
              if distance>.4 then
                ratio:=least(1,1.2/distance);
                x:=greatest(-220,least(220,x+dx*ratio));z:=greatest(-200,least(200,z+dz*ratio));
                a[i][4]:=round(x*100)/100;a[i][5]:=round(z*100)/100;
              end if;
            end if;
          elsif a[i][8]<>0 then
            if a[i][8]=1 then dx:=a[i][9]-x;dz:=a[i][10]-z;
            else
              -- Spread melee and ranged formations around the boss.
              ratio:=(a[i][1]*2.39996+a[i][2]*.84);
              dx:=dx+sin(ratio)*(reach-1); dz:=dz+cos(ratio)*(reach-1);
            end if;
            distance:=sqrt(dx*dx+dz*dz);
            ratio:=least(1,(case when a[i][3] in (2,3,6,7) then 1.8 else 1.4 end)/greatest(distance,.001));
            x:=greatest(-220,least(220,x+dx*ratio));z:=greatest(-200,least(200,z+dz*ratio));
            a[i][4]:=round(x*100)/100;a[i][5]:=round(z*100)/100;
            if ratio=1 and a[i][8]=1 then a[i][8]:=0;end if;
          end if;
          if (x+72)^2+(z-51)^2<100 or (x-98)^2+(z+75)^2<100 or (x+138)^2+(z+105)^2<100 then
            a[i][6]:=least(case when a[i][3] in (4,6) then 180 when a[i][3] in (5,7) then 160 else 120 end,round(a[i][6]*10+24)/10);
          end if;
          distance:=(game.bx-x)^2+(game.bz-z)^2;
          if distance<nearest then nearest:=distance;target:=i;end if;
        end if;
      end loop;
      exit when game.hp=0;
      if airborne or t=(game.flight->>'at')::int+30 then continue;end if;
      if game.warning is not null then
        if t>=(game.warning->>'at')::int then
          for i in 1..n loop
            if a[i][6]<=0 then continue;end if;
            for area in select value from jsonb_array_elements(game.warning->'areas') loop
              if (a[i][4]-(area->>'x')::float8)^2+(a[i][5]-(area->>'z')::float8)^2<=(area->>'r')::float8^2 then
                a[i][6]:=greatest(0,a[i][6]-case when (game.warning->>'type')::int>=3 then 16 when rage then 48 else 34 end);
                exit;
              end if;
            end loop;
          end loop;
          game.impact:=game.warning;game.warning:=null;
          game.next_swipe:=t+4;
          if (game.impact->>'type')::int<3 then
            game.next_cast:=t+case when rage then 10 else 16 end;
          end if;
        end if;
      elsif target>0 then
        nearest:=sqrt(nearest);
        if nearest<40 and not game.engaged then game.engaged:=true;game.next_cast:=t+10;end if;
        if game.engaged and nearest>6.3 then
          ratio:=(case when rage then .94 else .7 end)/nearest;
          game.bx:=game.bx+(a[target][4]-game.bx)*ratio;
          game.bz:=game.bz+(a[target][5]-game.bz)*ratio;
        end if;
        if game.engaged and t>=game.next_cast and nearest<19 then
          action:=game.cycle%3;game.cycle:=game.cycle+1;
          if action=0 and nearest>10 then action:=2;end if;
          wind:=case when rage then 9 else 12 end;
          if action=0 then
            zones:=jsonb_build_array(jsonb_build_object('x',game.bx,'z',game.bz,'r',10));
          elsif action=1 then
            zones:='[]';
            for j in 0..n-1 loop
              i:=1+(j+game.cycle*7)%n;
              if a[i][6]>0 and t-a[i][13]<=45 and (a[i][4]-game.bx)^2+(a[i][5]-game.bz)^2<1600 then
                zones:=zones||jsonb_build_object('x',a[i][4],'z',a[i][5],'r',5.2);
                exit when jsonb_array_length(zones)>=12;
              end if;
            end loop;
          else
            zones:=jsonb_build_array(jsonb_build_object('x',a[target][4],'z',a[target][5],'r',8));
          end if;
          game.warning:=jsonb_build_object('type',action,'areas',zones,'at',t+wind,'wind',wind);
        elsif game.engaged and nearest<=6.5 and t>=game.next_swipe and game.next_cast>=t+5 then
          zones:=jsonb_build_array(jsonb_build_object('x',a[target][4],'z',a[target][5],'r',3));
          game.warning:=jsonb_build_object('type',3+game.swipe_side,'areas',zones,'at',t+5,'wind',5);
          game.swipe_side:=1-game.swipe_side;
        end if;
      end if;
    end loop;
    game.tick:=current_tick;
    if game.hp=0 then
      prize:=jsonb_build_object('Gold',5000,'Wood',1000,'Stone',1000,'Food',1000,'Coal',500,'XP',500);
      insert into public.world_boss_rewards(player_id,event_day,prize)
        select e.player_id,p_day,prize from public.world_boss_entries e
        where e.event_day=p_day and e.deployed
        on conflict(player_id,event_day) do nothing;
    end if;
  end if;
  if game.hp>0 and current_tick<3000 then
    if not entry.deployed then
      select save_data->'soldiers',left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),
            nullif(btrim(save_data->>'ownerName'),''),'Player '||entry.seat),32)
        into roster,display_name from public.player_saves s join auth.users u on u.id=s.user_id where s.user_id=who;
      if roster is null then raise exception 'Village unavailable';end if;
      -- Type 4 is a veteran within the existing swordsman selection.
      select count(*) into valiant_count from jsonb_array_elements(roster) u
        where u->'valiant'='true'::jsonb and coalesce((u->>'hp')::numeric,1)>0
          and u->'archer' is distinct from 'true'::jsonb and u->'horseman' is distinct from 'true'::jsonb;
      -- Keep parties in separate files through the southern gate.
      j:=(select count(*) from jsonb_object_keys(game.players));
      spawn_x:=((j%5)-2)*9+floor(j/45.0)*.7;
      spawn_z:=164+((j/5)%9)*4;
      for k in 0..3 loop
        if entry.troops[k+1]>(select count(*) from jsonb_array_elements(roster) u
          where coalesce((u->>'hp')::numeric,1)>0 and
           (case when u->'archer'='true'::jsonb then 1 else 0 end+
            case when u->'horseman'='true'::jsonb then 2 else 0 end)=k) then
          raise exception 'Troops unavailable';
        end if;
        if k in (1,2,3) then
          select count(*) into valiant_count from jsonb_array_elements(roster) u
            where u->'valiant'='true'::jsonb and coalesce(u->'archer'='true'::jsonb,false)=(k<>2)
              and coalesce((u->>'hp')::numeric,1)>0
              and coalesce(u->'horseman'='true'::jsonb,false)=(k>=2);
        end if;
        for j in 1..entry.troops[k+1] loop
          unit:=array[entry.seat,slot,case when j<=valiant_count then k+4 else k end,spawn_x+(slot-1)*3,spawn_z,case when k in (0,2) and j<=valiant_count then 180 when k in (1,3) and j<=valiant_count then 160 else 120 end,0,0,0,0,0,0,current_tick]::float8[];
          a:=array_cat(a,array[unit]);slot:=slot+1;n:=n+1;
        end loop;
      end loop;
      game.players:=game.players||jsonb_build_object(entry.seat::text,display_name);
      update public.world_boss_entries set deployed=true where event_day=p_day and player_id=who;
      changed:=true;
    end if;
    for i in 1..n loop
      if a[i][1]<>entry.seat or a[i][6]<=0 then continue; end if;
      if current_tick-a[i][13]>=10 then a[i][13]:=current_tick;changed:=true; end if;
      for cmd in select value from jsonb_array_elements(p_orders) loop
        if (cmd->>0)::int is distinct from a[i][2]::int then continue;end if;
        if cmd->>1='attack' then a[i][8]:=2;
        elsif cmd->>1='move' and (cmd->>2)::float8 between -220 and 220 and (cmd->>3)::float8 between -200 and 200 then
          a[i][8]:=1;a[i][9]:=(cmd->>2)::float8;a[i][10]:=(cmd->>3)::float8;
        else raise exception 'Invalid destination';end if;
        changed:=true;
      end loop;
    end loop;
  end if;
  if changed then
    -- The locked battle row serializes writers. Sample the authoritative simulation
    -- every two ticks, including late arrivals, impacts and the final outcome.
    if n>0 and (game.hp=0 or current_tick=3000 or not entry.deployed
       or game.impact->>'at'=current_tick::text
       or not exists(select from public.world_boss_frames where event_day=p_day and tick>=current_tick-1)) then
      insert into public.world_boss_frames(event_day,tick,frame)
      values(p_day,current_tick,jsonb_build_object('tick',current_tick,'bx',game.bx,'bz',game.bz,
        'hp',game.hp,'engaged',game.engaged,'warning',game.warning,'impact',game.impact,'flight',game.flight,
        'units',(select jsonb_agg(jsonb_build_array(a[q][1],a[q][2],a[q][3],a[q][4],a[q][5],a[q][6],a[q][11]) order by q)
          from generate_series(1,n) as q where current_tick-a[q][13]<=45 and a[q][6]>0)))
      on conflict(event_day,tick) do update set frame=excluded.frame;
    end if;
    update public.world_boss_battles set tick=game.tick,hp=game.hp,bx=game.bx,bz=game.bz,
      flight=game.flight,next_swipe=game.next_swipe,swipe_side=game.swipe_side,
      engaged=game.engaged,next_cast=game.next_cast,cycle=game.cycle,warning=game.warning,
      impact=game.impact,players=game.players,army=a where event_day=p_day;
  end if;
  if game.hp=0 and entry.deployed then
    select r.prize into prize from public.world_boss_rewards r where r.player_id=who and r.event_day=p_day;
  else
    prize:=null;
  end if;
  return jsonb_build_object('reward',prize,'seat',entry.seat,'tick',game.tick,'hp',game.hp,'max',game.capacity,
    'bx',game.bx,'bz',game.bz,'engaged',game.engaged,'players',game.players,
    'flight',game.flight,'warning',game.warning,'impact',game.impact,'units',a,
    'remaining',greatest(0,600000-floor(extract(epoch from stamp-starts)*1000)));
end;
$$;
revoke all on function public.world_boss_sync(date,jsonb) from public,anon;
grant execute on function public.world_boss_sync(date,jsonb) to authenticated;

-- Credit all outstanding wins and mark them paid in the same transaction.
create or replace function public.receive_world_boss_rewards(expected_time timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  village jsonb;
  stamp timestamptz;
  item text;
  amount bigint;
  balance numeric;
  xp bigint;
  totals jsonb:='{}';
  days date[];
begin
  if who is null then raise exception 'Sign in required'; end if;
  if not exists(select from public.world_boss_rewards where player_id=who and paid_at is null)
    then return null; end if;
  select save_data,updated_at into village,stamp from public.player_saves where user_id=who for update;
  if not found or village->>'version' is distinct from '1' or jsonb_typeof(village->'resources') is distinct from 'object'
    then raise exception 'Village unavailable';end if;
  if stamp is distinct from expected_time then raise exception 'Reload village before receiving rewards';end if;
  -- Freeze the exact set, even if a different event completes during delivery.
  select array_agg(event_day order by event_day) into days from public.world_boss_rewards
    where player_id=who and paid_at is null;
  if days is null then return null;end if;
  foreach item in array array['Gold','Wood','Stone','Food','Coal','XP'] loop
    select sum((prize->>item)::integer) into amount from public.world_boss_rewards
      where player_id=who and event_day=any(days);
    totals:=totals||jsonb_build_object(item,amount);
    if item='XP' then
      if amount=0 then continue;end if;
      xp:=coalesce((village->>'playerXP')::bigint,jsonb_array_length(village->'completedMissions')*75,0);
      village:=jsonb_set(village,'{playerXP}',to_jsonb(xp+amount));
    else
      balance:=coalesce(village->'resources'->>item,village->'resources'->>lower(item),'0')::numeric;
      village:=jsonb_set(village,array['resources',item],to_jsonb(balance+amount));
    end if;
  end loop;
  village:=jsonb_set(village,'{writeId}',to_jsonb(gen_random_uuid()));
  update public.player_saves set save_data=village,updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
    where user_id=who returning updated_at into stamp;
  update public.world_boss_rewards set paid_at=stamp where player_id=who and event_day=any(days);
  return jsonb_build_object('save_data',village,'updated_at',stamp,'days',days,'totals',totals);
end;
$$;
revoke all on function public.receive_world_boss_rewards(timestamptz) from public,anon;
grant execute on function public.receive_world_boss_rewards(timestamptz) to authenticated;
commit;
