-- Run as the database operator after creating the marked synthetic Auth users.
do $$
begin
  if (select count(*) from auth.users
    where raw_app_meta_data->>'siteproof_fixture' = 'phase2'
    and email in ('worker@siteproof.example', 'supervisor@siteproof.example',
      'operations@siteproof.example', 'admin@siteproof.example',
      'revoked@siteproof.example', 'inactive@siteproof.example', 'isolated@siteproof.example')) <> 7 then
    raise exception 'Phase 2 synthetic Auth users are missing';
  end if;
end;
$$;

insert into public.organisations (id, name) values
  ('10000000-0000-4000-8000-000000000001', 'SiteProof Cedar Demo'),
  ('10000000-0000-4000-8000-000000000002', 'SiteProof Isolated Demo')
on conflict (id) do nothing;

insert into public.departments (organisation_id, name)
select organisations.id, department.name from public.organisations cross join
  unnest(array['Installation','Procurement','Engineering','Quality']) as department(name)
where organisations.id in ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002')
on conflict (organisation_id, name) do nothing;

insert into public.projects (id, organisation_id, name) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Cedar Court'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Isolated Demo')
on conflict (id) do nothing;

insert into public.sites (id, organisation_id, project_id, label) values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Tower B'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Tower C'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Tower A')
on conflict (id) do nothing;

insert into public.profiles (id, organisation_id, display_name, role, active)
select u.id, (case when fixture.account = 'isolated' then '10000000-0000-4000-8000-000000000002'
  else '10000000-0000-4000-8000-000000000001' end)::uuid, fixture.display_name, fixture.role, fixture.active
from (values ('worker', 'Meera Demo', 'worker', true), ('supervisor', 'Ravi Demo', 'supervisor', true),
  ('operations', 'Operations Demo', 'operations', true), ('admin', 'Admin Demo', 'admin', true),
  ('inactive', 'Inactive Demo', 'worker', false), ('revoked', 'Revoked Demo', 'worker', true),
  ('isolated', 'Isolated Demo', 'worker', true)) as fixture(account, display_name, role, active)
join auth.users u on u.email = fixture.account || '@siteproof.example' and u.raw_app_meta_data->>'siteproof_fixture' = 'phase2'
on conflict (id) do nothing;

insert into public.site_members (organisation_id, site_id, profile_id, active)
select p.organisation_id, fixture.site_id::uuid, p.id, fixture.active
from (values
  ('worker', '30000000-0000-4000-8000-000000000001', true),
  ('supervisor', '30000000-0000-4000-8000-000000000001', true),
  ('revoked', '30000000-0000-4000-8000-000000000001', false),
  ('inactive', '30000000-0000-4000-8000-000000000001', true),
  ('isolated', '30000000-0000-4000-8000-000000000003', true)) as fixture(account, site_id, active)
join auth.users u on u.email = fixture.account || '@siteproof.example' and u.raw_app_meta_data->>'siteproof_fixture' = 'phase2'
join public.profiles p on p.id = u.id
on conflict (site_id, profile_id) do nothing;

insert into siteproof_private.external_identifiers (organisation_id, provider, entity_kind, external_id, project_id)
select organisation_id, 'siteproof-mock', 'project', fixture.external_id, p.id
from (values ('20000000-0000-4000-8000-000000000001', 'cedar-court'),
             ('20000000-0000-4000-8000-000000000002', 'isolated-demo')) as fixture(id, external_id)
join public.projects p on p.id = fixture.id::uuid
on conflict do nothing;

insert into siteproof_private.external_identifiers (organisation_id, provider, entity_kind, external_id, site_id)
select organisation_id, 'siteproof-mock', 'site', fixture.external_id, s.id
from (values ('30000000-0000-4000-8000-000000000001', 'cedar-b'),
             ('30000000-0000-4000-8000-000000000002', 'cedar-c'),
             ('30000000-0000-4000-8000-000000000003', 'isolated-a')) as fixture(id, external_id)
join public.sites s on s.id = fixture.id::uuid
on conflict do nothing;

insert into siteproof_private.external_identifiers (organisation_id, provider, entity_kind, external_id, profile_id)
select organisation_id, 'siteproof-mock', 'employee', p.id::text, p.id
from public.profiles p join auth.users u on u.id = p.id
where u.raw_app_meta_data->>'siteproof_fixture' = 'phase2' and u.email in
  ('worker@siteproof.example', 'supervisor@siteproof.example', 'operations@siteproof.example',
   'admin@siteproof.example', 'revoked@siteproof.example', 'inactive@siteproof.example', 'isolated@siteproof.example')
on conflict do nothing;
