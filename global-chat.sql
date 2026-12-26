begin;

-- Only the server maps chat aliases to accounts.
create table if not exists public.chat_members (
  player uuid primary key references auth.users(id) on delete cascade,
  alias_id uuid unique not null default gen_random_uuid(),
  last_sent timestamptz,
  muted_until timestamptz
);
create table if not exists public.global_chat (
  id bigint generated always as identity primary key,
  sender uuid not null references public.chat_members(alias_id) on delete cascade,
  player_name text not null,
  body text not null check (char_length(body) between 1 and 240),
  sent_at timestamptz not null default clock_timestamp()
);
alter table public.chat_members enable row level security;
alter table public.global_chat enable row level security;
revoke all on public.chat_members,public.global_chat from public,anon,authenticated;
grant select on public.global_chat to authenticated;
drop policy if exists chat_read on public.global_chat;
create policy chat_read on public.global_chat for select to authenticated using (true);

-- Keep a level snapshot on each message, without exposing account IDs or saves.
alter table public.global_chat add column if not exists player_level integer;
create or replace function public.chat_player_level(village jsonb)
returns integer language sql immutable set search_path=''
as $level$
  select 1+floor((sqrt(9+xp/6.25)-3)/2)::integer from (
    select case when village->>'playerXP' ~ '^[0-9]{1,15}$'
      then (village->>'playerXP')::bigint
      when jsonb_typeof(village->'completedMissions')='array'
      then jsonb_array_length(village->'completedMissions')::bigint*75
      else 0 end as xp
  ) levels;
$level$;
revoke all on function public.chat_player_level(jsonb) from public,anon,authenticated;
update public.global_chat c set player_level=public.chat_player_level(s.save_data)
  from public.chat_members m left join public.player_saves s on s.user_id=m.player
  where m.alias_id=c.sender and c.player_level is null;
alter table public.global_chat alter column player_level set not null;

create or replace function public.send_global_chat(p_body text)
returns public.global_chat language plpgsql security definer set search_path=''
as $chat$
declare
  uid uuid:=auth.uid();
  member public.chat_members%rowtype;
  msg public.global_chat%rowtype;
  nickname text;
  content text:=btrim(regexp_replace(p_body,'[[:space:][:cntrl:]]+',' ','g'));
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if content is null or char_length(content) not between 1 and 240 then
    raise exception 'Invalid message';
  end if;
  select left(btrim(regexp_replace(raw_user_meta_data->>'in_game_name','[[:space:][:cntrl:]]+',' ','g')),32)
    into nickname from auth.users where id=uid;
  if coalesce(nickname,'')='' then raise exception 'Missing player name'; end if;
  insert into public.chat_members(player) values(uid) on conflict do nothing;
  select * into member from public.chat_members where player=uid for update;
  if member.muted_until>clock_timestamp() then raise exception 'Chat muted'; end if;
  if member.last_sent>clock_timestamp()-interval '3 seconds' then raise exception 'Slow down'; end if;
  insert into public.global_chat(sender,player_name,body,player_level)
    values(member.alias_id,nickname,content,public.chat_player_level(
      (select save_data from public.player_saves where user_id=uid)))
    returning * into msg;
  update public.chat_members set last_sent=msg.sent_at where player=uid;
  -- Keep a rolling history, including after rows are removed by moderators.
  if msg.id%25=0 then
    delete from public.global_chat where id <= (select id from public.global_chat order by id desc offset 500 limit 1);
  end if;
  return msg;
end;
$chat$;
revoke all on function public.send_global_chat(text) from public,anon;
grant execute on function public.send_global_chat(text) to authenticated;

do $publish$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime'
                 and schemaname='public' and tablename='global_chat') then
    alter publication supabase_realtime add table public.global_chat;
  end if;
end;
$publish$;
commit;
