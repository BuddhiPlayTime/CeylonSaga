-- Run once in Supabase SQL Editor as the project owner.
begin;
create or replace function public.scout_base(after_base text default null)
returns jsonb language sql stable security definer set search_path = ''
as $scout$
  with candidates as (
    select md5(s.user_id::text) as token, s.save_data as village,
      left(coalesce(nullif(btrim(u.raw_user_meta_data->>'in_game_name'),''), nullif(btrim(s.save_data->>'ownerName'),'')),32) as owner_name
    from public.player_saves s
    join auth.users u on u.id = s.user_id
    where auth.uid() is not null and s.user_id <> auth.uid()
      and s.save_data->>'version' = '1'
      and s.save_data->'sites' @> '[{"kind":5}]'::jsonb
  ), chosen as (
    select * from candidates
    where token is distinct from after_base
    order by (token > coalesce(after_base, md5(auth.uid()::text))) desc, token
    limit 1
  )
  select jsonb_build_object(
    'token',token,
    'ownerName',owner_name,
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
    'soldiers',(select jsonb_agg(jsonb_build_array(u->'x',u->'z',u->'angle',u->'archer',u->'horseman'))
      from jsonb_array_elements(village->'soldiers') as army(u))
  ) from chosen;
$scout$;
-- Backfill public display names for existing village saves from trusted auth metadata.
update public.player_saves as saves
set save_data=jsonb_set(saves.save_data,'{ownerName}',to_jsonb(left(btrim(users.raw_user_meta_data->>'in_game_name'),32)),true)
from auth.users as users
where saves.user_id=users.id
  and nullif(btrim(users.raw_user_meta_data->>'in_game_name'),'') is not null
  and saves.save_data->>'ownerName' is distinct from left(btrim(users.raw_user_meta_data->>'in_game_name'),32);
revoke all on function public.scout_base(text) from public, anon;
grant execute on function public.scout_base(text) to authenticated;
commit;
