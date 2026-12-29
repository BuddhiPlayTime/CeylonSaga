-- Run once in the Supabase SQL Editor. Requires player_saves.
begin;
create table if not exists public.village_gifts (
  sender uuid not null references auth.users on delete cascade,
  request_id uuid not null,
  recipient uuid not null references auth.users on delete cascade,
  sender_name text not null,
  goods jsonb not null,
  message text not null check(char_length(message)<=160),
  sent_at timestamptz not null default clock_timestamp(),
  credited boolean not null default false,
  seen boolean not null default false,
  primary key(sender,request_id),
  check(sender<>recipient)
);
create index if not exists gift_inbox on public.village_gifts(recipient,sent_at) where not seen;
alter table public.village_gifts enable row level security;
revoke all on public.village_gifts from public,anon,authenticated;

create or replace function public.send_village_gift(target_token text,items jsonb,note text,request_key uuid,expected_time timestamptz)
returns timestamptz language plpgsql security definer set search_path=''
as $send$
declare
  me uuid:=auth.uid(); dest uuid; doc jsonb; stamp timestamptz;
  item text; qty numeric; balance numeric; display_name text;
begin
  if me is null or request_key is null or jsonb_typeof(items) is distinct from 'object'
     or items='{}'::jsonb or char_length(note)>160 then raise exception 'Invalid gift'; end if;
  select user_id into dest from public.player_saves
    where md5(user_id::text)=target_token and user_id<>me
    and save_data->>'version'='1' and save_data->'sites' @> '[{"kind":5}]'::jsonb;
  if dest is null then raise exception 'Village unavailable'; end if;
  select save_data,updated_at into doc,stamp from public.player_saves where user_id=me for update;
  if not found or stamp is distinct from expected_time then raise exception 'Reload your village'; end if;
  for item in select jsonb_object_keys(items) loop
    if item not in ('Food','Stone','Wood','Coal') or jsonb_typeof(items->item)<>'number'
       or items->>item !~ '^[1-9][0-9]{0,14}$' then raise exception 'Invalid gift'; end if;
    qty:=(items->>item)::numeric;
    balance:=(doc->'resources'->>item)::numeric;
    if balance is null or balance<qty then raise exception 'Insufficient resources'; end if;
    doc:=jsonb_set(doc,array['resources',item],to_jsonb(balance-qty));
  end loop;
  select left(coalesce(nullif(btrim(raw_user_meta_data->>'in_game_name'),''),nullif(doc->>'ownerName',''),'A visitor'),32)
    into display_name from auth.users where id=me;
  insert into public.village_gifts(sender,request_id,recipient,sender_name,goods,message)
    values(me,request_key,dest,display_name,items,btrim(coalesce(note,'')));
  update public.player_saves set save_data=jsonb_set(doc,'{writeId}',to_jsonb(gen_random_uuid())),
    updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
    where user_id=me returning updated_at into stamp;
  return stamp;
end;
$send$;

create or replace function public.receive_village_gifts(expected_time timestamptz)
returns jsonb language plpgsql security definer set search_path=''
as $receive$
declare
  me uuid:=auth.uid(); doc jsonb; stamp timestamptz; g public.village_gifts;
  item text; balance numeric; gifts jsonb:='[]'; changed boolean:=false;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists(select 1 from public.village_gifts where recipient=me and not seen) then return null; end if;
  select save_data,updated_at into doc,stamp from public.player_saves where user_id=me for update;
  if not found or stamp is distinct from expected_time then raise exception 'Reload your village'; end if;
  for g in select * from public.village_gifts where recipient=me and not seen order by sent_at for update loop
    if not g.credited then
      for item in select jsonb_object_keys(g.goods) loop
        balance:=coalesce(doc->'resources'->>item,doc->'resources'->>lower(item))::numeric;
        if balance is null then raise exception 'Missing resource'; end if;
        doc:=jsonb_set(doc,array['resources',item],to_jsonb(balance+(g.goods->>item)::numeric));
      end loop;
      update public.village_gifts set credited=true where sender=g.sender and request_id=g.request_id;
      changed:=true;
    end if;
    gifts:=gifts||jsonb_build_object('id',g.request_id,'name',g.sender_name,'goods',g.goods,'message',g.message);
  end loop;
  if changed then
    update public.player_saves set save_data=jsonb_set(doc,'{writeId}',to_jsonb(gen_random_uuid())),
      updated_at=greatest(clock_timestamp(),stamp+interval '1 millisecond')
      where user_id=me returning updated_at,save_data into stamp,doc;
  end if;
  return jsonb_build_object('gifts',gifts,'save_data',doc,'updated_at',stamp);
end;
$receive$;
create or replace function public.dismiss_village_gift(gift_id uuid)
returns void language sql security definer set search_path=''
as $dismiss$
  update public.village_gifts set seen=true,message='' where recipient=auth.uid() and request_id=gift_id and credited;
$dismiss$;
revoke all on function public.send_village_gift(text,jsonb,text,uuid,timestamptz),public.receive_village_gifts(timestamptz),public.dismiss_village_gift(uuid) from public,anon;
grant execute on function public.send_village_gift(text,jsonb,text,uuid,timestamptz),public.receive_village_gifts(timestamptz),public.dismiss_village_gift(uuid) to authenticated;
commit;
