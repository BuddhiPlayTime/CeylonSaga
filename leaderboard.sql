begin;
create or replace function public.global_leaderboard(page_number integer default 1)
returns jsonb language sql stable security definer set search_path = ''
as $ranking$
  with players as (
    select s.user_id,
      left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''),
        nullif(btrim(s.save_data->>'ownerName'),''),'Unnamed village'),32) as player_name,
      case when s.save_data->>'playerXP' ~ '^[0-9]{1,15}$'
        then (s.save_data->>'playerXP')::bigint
        when jsonb_typeof(s.save_data->'completedMissions')='array'
        then jsonb_array_length(s.save_data->'completedMissions')::bigint * 75
        else 0 end as xp
    from public.player_saves s join auth.users u on u.id=s.user_id
    where auth.uid() is not null and s.save_data->>'version'='1'
  ), ranked as (
    select row_number() over(order by xp desc,player_name,user_id) as position,
      player_name,xp,user_id=auth.uid() as mine from players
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
commit;
