-- לוחות חשמל, גרסה 3: הגדרת Supabase. להריץ ב-SQL Editor. בטוח להריץ שוב.
-- לפני ההרצה: ב-Authentication ליצור את משתמש המנהל, ולבטל הרשמה עצמית (Allow new users to sign up).
-- המנהל הראשון הוא showplansapp@gmail.com. אחר כך אפשר לשנות את השם, האימייל והסיסמה שלו מתוך האפליקציה.
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.members(user_id uuid primary key references auth.users on delete cascade, role text not null);
create table if not exists public.entities(id text primary key, data jsonb not null default '{}', updated_at bigint not null, deleted boolean not null default false);
-- הגרסה הישנה שמרה סיסמאות עובדים כטקסט גלוי. העמודה נמחקת. הכניסה של העובדים לא נפגעת.
drop function if exists public.team_list();
drop function if exists public.team_save(uuid,text,text,text);
alter table public.members drop column if exists pw;
alter table public.members add column if not exists name text not null default '';
alter table public.members add column if not exists notes boolean not null default true;
alter table public.members drop constraint if exists members_role_check;
update public.members set role=case role when 'editor' then 'edit' when 'viewer' then 'view' else role end;
insert into public.members(user_id,role,name) select id,'admin','' from auth.users where lower(email)='showplansapp@gmail.com' and not exists(select 1 from public.members where role='admin') on conflict (user_id) do update set role='admin';
alter table public.members add constraint members_role_check check (role in ('admin','edit','mark','view'));
create unique index if not exists members_one_admin on public.members((role)) where role='admin';

-- פריטים: עריכות, תוספות, סימונים ורשימות. rev עולה בכל שינוי, וכך כל מכשיר מוריד רק מה שחדש.
create sequence if not exists public.items_rev;
create table if not exists public.items(id text primary key, kind text not null check (kind in ('panel','note','file','mark','list')), owner uuid, by uuid, shared boolean not null default false, data jsonb not null default '{}', deleted boolean not null default false, rev bigint not null default 0, updated_at timestamptz not null default now());
create index if not exists items_rev_idx on public.items(rev);

create or replace function public.lvl() returns int language sql stable security definer set search_path=public as $$ select coalesce((select case role when 'admin' then 9 when 'edit' then 3 when 'mark' then 2 else 1 end from public.members where user_id=auth.uid()),0) $$;
create or replace function public.can_notes() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.members where user_id=auth.uid() and (notes or role='admin')) $$;
create or replace function public.items_touch() returns trigger language plpgsql security definer set search_path=public as $$
begin
 perform pg_advisory_xact_lock(722501);
 if tg_op='INSERT' then new.owner:=auth.uid(); else new.owner:=old.owner; new.kind:=old.kind; end if;
 new.by:=auth.uid(); new.rev:=nextval('public.items_rev'); new.updated_at:=now(); return new;
end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items for each row execute function public.items_touch();

alter table public.members enable row level security;
alter table public.entities enable row level security;
alter table public.items enable row level security;
drop policy if exists members_self on public.members;
create policy members_self on public.members for select using (user_id=auth.uid());
drop policy if exists ent_read on public.entities;
create policy ent_read on public.entities for select using ((select public.lvl())>=1 and (id<>'v2:notes' or (select public.can_notes())));
drop policy if exists ent_ins on public.entities;
create policy ent_ins on public.entities for insert with check ((select public.lvl())=9);
drop policy if exists ent_upd on public.entities;
create policy ent_upd on public.entities for update using ((select public.lvl())=9) with check ((select public.lvl())=9);
drop policy if exists items_read on public.items;
create policy items_read on public.items for select using ((select public.lvl())>=1 and case kind when 'mark' then owner=auth.uid() or shared or (select public.lvl())=9 when 'list' then owner=auth.uid() when 'note' then (select public.can_notes()) else true end);
drop policy if exists items_ins on public.items;
create policy items_ins on public.items for insert with check (case kind when 'mark' then (select public.lvl())>=2 when 'list' then (select public.lvl())>=1 when 'note' then (select public.lvl())>=3 and (select public.can_notes()) else (select public.lvl())>=3 end);
drop policy if exists items_upd on public.items;
create policy items_upd on public.items for update using (case kind when 'mark' then (owner=auth.uid() and (select public.lvl())>=2) or (select public.lvl())=9 when 'list' then owner=auth.uid() when 'note' then (select public.lvl())>=3 and (select public.can_notes()) else (select public.lvl())>=3 end);

-- קבצים: v2 נקיים, n עם הערות ליועץ
insert into storage.buckets (id,name,public,file_size_limit) values ('plans','plans',false,52428800) on conflict (id) do nothing;
drop policy if exists plans_read on storage.objects;
create policy plans_read on storage.objects for select using (bucket_id='plans' and (select public.lvl())>=1 and (name not like 'n/%' or (select public.can_notes())));
drop policy if exists plans_ins on storage.objects;
create policy plans_ins on storage.objects for insert with check (bucket_id='plans' and (select public.lvl())>=3);
drop policy if exists plans_upd on storage.objects;
create policy plans_upd on storage.objects for update using (bucket_id='plans' and (select public.lvl())=9);
drop policy if exists plans_del on storage.objects;
create policy plans_del on storage.objects for delete using (bucket_id='plans' and (select public.lvl())=9);
drop function if exists public.is_editor();
drop function if exists public.is_member();
drop function if exists public.is_admin();

-- ניהול עובדים מתוך האפליקציה, למנהל בלבד
create or replace function public.team_list() returns table(user_id uuid,email text,name text,role text,notes boolean,last_in timestamptz) language plpgsql security definer set search_path=public,auth as $$
begin
 if public.lvl()<>9 then raise exception 'not allowed'; end if;
 return query select m.user_id,u.email::text,m.name,m.role,m.notes,u.last_sign_in_at from public.members m join auth.users u on u.id=m.user_id order by (m.role<>'admin'),m.name,u.email;
end $$;
create or replace function public.people() returns table(user_id uuid,name text,role text) language sql stable security definer set search_path=public as $$ select m.user_id,m.name,m.role from public.members m where public.lvl()>=1 $$;
create or replace function public.team_save(p_user uuid,p_email text,p_password text,p_role text,p_name text,p_notes boolean) returns uuid language plpgsql security definer set search_path=public,auth,extensions as $$
declare uid uuid:=p_user; em text:=lower(trim(p_email)); old_role text;
begin
 if public.lvl()<>9 then raise exception 'not allowed'; end if;
 if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad email'; end if;
 if coalesce(p_password,'')<>'' and length(p_password)<8 then raise exception 'password too short'; end if;
 if uid is null then select id into uid from auth.users where lower(email)=em; if exists(select 1 from public.members where user_id=uid) then raise exception 'email exists'; end if;
 elsif exists(select 1 from auth.users where lower(email)=em and id<>uid) then raise exception 'email exists'; end if;
 select role into old_role from public.members where user_id=uid;
 if old_role='admin' then p_role:='admin'; p_notes:=true; elsif p_role not in ('edit','mark','view') then raise exception 'bad role'; end if;
 if uid is null then
  if coalesce(p_password,'')='' then raise exception 'password too short'; end if;
  uid:=gen_random_uuid();
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current,phone_change,phone_change_token,reauthentication_token) values('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',em,crypt(p_password,gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','','','','');
  insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at) values(gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',em),'email',now(),now(),now());
 else
  update auth.users set email=em,updated_at=now() where id=uid and email is distinct from em;
  update auth.identities set identity_data=identity_data||jsonb_build_object('email',em),updated_at=now() where user_id=uid and provider='email';
  if coalesce(p_password,'')<>'' then
   update auth.users set encrypted_password=crypt(p_password,gen_salt('bf')),updated_at=now() where id=uid;
   if uid<>auth.uid() then delete from auth.sessions where user_id=uid; end if;
  end if;
 end if;
 insert into public.members(user_id,role,name,notes) values(uid,p_role,trim(coalesce(p_name,'')),coalesce(p_notes,true)) on conflict (user_id) do update set role=excluded.role,name=excluded.name,notes=excluded.notes;
 return uid;
end $$;
create or replace function public.team_remove(p_user uuid) returns void language plpgsql security definer set search_path=public,auth as $$
begin
 if public.lvl()<>9 then raise exception 'not allowed'; end if;
 if p_user=auth.uid() then raise exception 'cannot delete yourself'; end if;
 delete from auth.users where id=p_user;
end $$;
create or replace function public.my_name(p_name text) returns void language sql security definer set search_path=public as $$ update public.members set name=trim(p_name) where user_id=auth.uid() $$;

revoke all on public.members,public.entities,public.items from anon;
grant select on public.members to authenticated;
grant select,insert,update on public.entities,public.items to authenticated;
revoke all on function public.lvl(),public.can_notes(),public.items_touch(),public.team_list(),public.people(),public.team_save(uuid,text,text,text,text,boolean),public.team_remove(uuid),public.my_name(text) from public,anon;
grant execute on function public.lvl(),public.can_notes(),public.team_list(),public.people(),public.team_save(uuid,text,text,text,text,boolean),public.team_remove(uuid),public.my_name(text) to authenticated;
