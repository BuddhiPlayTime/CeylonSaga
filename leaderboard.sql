begin;
create or replace function public.global_leaderboard(page_number integer default 1)
returns jsonb language sql stable security definer set search_path = ''
as $ranking$
  with players as (
    select s.user_id, a.name as guild,
      case when s.user_id<>auth.uid() and s.save_data->'sites' @> '[{"kind":5}]'::jsonb
        then md5(s.user_id::text) end as village_token,
      left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),
        nullif(btrim(s.save_data->>'ownerName'),''),'Unnamed village'),32) as player_name,
      case when s.save_data->>'playerXP' ~ '^[0-9]{1,15}$'
        then (s.save_data->>'playerXP')::bigint
        when jsonb_typeof(s.save_data->'completedMissions')='array'
        then jsonb_array_length(s.save_data->'completedMissions')::bigint * 75
        else 0 end as xp
    from public.player_saves s join auth.users u on u.id=s.user_id
    left join public.alliance_people ap on ap.player=s.user_id and ap.rank<>'pending'
    left join public.alliances a on a.id=ap.aid
    where auth.uid() is not null and s.save_data->>'version'='1'
  ), ranked as (
    select row_number() over(order by xp desc,player_name,user_id) as position,
      player_name,xp,guild,village_token,user_id=auth.uid() as mine,
      encode(sha256(convert_to('TalesOfLanka/online/'||user_id::text,'UTF8')),'hex') as presence_key from players
  ), entries as (
    select * from ranked order by position
    limit 25 offset (greatest(1,page_number)::bigint-1)*25
  )
  select jsonb_build_object(
    'total',(select count(*) from ranked),
    'myRank',(select position from ranked where mine),
    'players',coalesce((select jsonb_agg(to_jsonb(e) order by e.position) from entries e),'[]'::jsonb)
  );
$ranking$;
revoke all on function public.global_leaderboard(integer) from public,anon;
grant execute on function public.global_leaderboard(integer) to authenticated;
-- Return only the public scouting layout, excluding inventory and account details.
create or replace function public.visit_ranked_village(village_token text)
returns jsonb language sql stable security definer set search_path = ''
as $scout$
  with candidates as (
    select md5(s.user_id::text) as token, s.save_data as village,
      encode(sha256(convert_to('TalesOfLanka/online/'||s.user_id::text,'UTF8')),'hex') as presence_key,
      left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''), nullif(btrim(s.save_data->>'ownerName'),'')),32) as owner_name
    from public.player_saves s
    join auth.users u on u.id = s.user_id
    where auth.uid() is not null and s.user_id <> auth.uid()
      and md5(s.user_id::text)=village_token
      and s.save_data->>'version' = '1'
      and s.save_data->'sites' @> '[{"kind":5}]'::jsonb
  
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
  ) from candidates;
$scout$;

revoke all on function public.visit_ranked_village(text) from public,anon;
grant execute on function public.visit_ranked_village(text) to authenticated;
commit;
