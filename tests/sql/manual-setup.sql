create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text unique, raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text, metadata jsonb, user_metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert on storage.objects to authenticated,anon;
-- Demonstrate that the workflow's restrictive policy defeats a permissive one.
create policy fixture_storage_open on storage.objects for all to authenticated,anon using (true) with check (true);
insert into auth.users
select ('40000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
  account || '@siteproof.example', '{"siteproof_fixture":"phase2"}'::jsonb
from unnest(array['worker','supervisor','operations','admin','inactive','revoked','isolated']) with ordinality as users(account,n);
