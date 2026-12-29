begin;
create table if not exists public.village_likes (
  village_owner uuid not null references auth.users(id) on delete cascade,
  visitor uuid not null references auth.users(id) on delete cascade,
  primary key (village_owner,visitor),
  check (visitor <> village_owner)
);
alter table public.village_likes enable row level security;
revoke all on public.village_likes from public,anon,authenticated;

-- Null reads the count. Explicit true/false makes repeated requests safe.
create or replace function public.village_like_status(target_token text, desired boolean default null)
returns jsonb language plpgsql security definer set search_path=''
as $likes$
declare
  me uuid:=auth.uid();
  target_id uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select user_id into target_id from public.player_saves
    where md5(user_id::text)=target_token and user_id<>me
      and save_data->>'version'='1' and save_data->'sites' @> '[{"kind":5}]'::jsonb;
  if target_id is null then raise exception 'Village unavailable'; end if;
  if desired is true then
    insert into public.village_likes(village_owner,visitor) values(target_id,me)
      on conflict do nothing;
  elsif desired is false then
    delete from public.village_likes where village_owner=target_id and visitor=me;
  end if;
  return (select jsonb_build_object('count',count(*),'liked',coalesce(bool_or(visitor=me),false))
          from public.village_likes where village_owner=target_id);
end;
$likes$;
revoke all on function public.village_like_status(text,boolean) from public,anon;
grant execute on function public.village_like_status(text,boolean) to authenticated;
commit;
