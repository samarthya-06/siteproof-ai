begin;
create schema siteproof_private;
revoke all on schema siteproof_private from public, anon, authenticated;

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id),
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, id),
  unique (organisation_id, name)
);
create table public.profiles (
  id uuid primary key references auth.users(id),
  organisation_id uuid not null references public.organisations(id),
  display_name text not null,
  role text not null check (role in ('worker', 'supervisor', 'operations', 'admin')),
  department_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, id),
  foreign key (organisation_id, department_id) references public.departments(organisation_id, id)
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id),
  name text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, id)
);
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  project_id uuid not null,
  label text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, id),
  foreign key (organisation_id, project_id) references public.projects(organisation_id, id)
);
create table public.site_members (
  organisation_id uuid not null,
  site_id uuid not null,
  profile_id uuid not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (site_id, profile_id),
  foreign key (organisation_id, site_id) references public.sites(organisation_id, id),
  foreign key (organisation_id, profile_id) references public.profiles(organisation_id, id)
);
create table siteproof_private.external_identifiers (
  organisation_id uuid not null references public.organisations(id),
  provider text not null,
  entity_kind text not null check (entity_kind in ('employee', 'project', 'site')),
  external_id text not null,
  profile_id uuid,
  project_id uuid,
  site_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organisation_id, provider, entity_kind, external_id),
  check (num_nonnulls(profile_id, project_id, site_id) = 1 and
    case entity_kind when 'employee' then profile_id is not null
      when 'project' then project_id is not null when 'site' then site_id is not null end),
  foreign key (organisation_id, profile_id) references public.profiles(organisation_id, id),
  foreign key (organisation_id, project_id) references public.projects(organisation_id, id),
  foreign key (organisation_id, site_id) references public.sites(organisation_id, id),
  unique (organisation_id, provider, profile_id),
  unique (organisation_id, provider, project_id),
  unique (organisation_id, provider, site_id)
);
create table siteproof_private.integration_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id),
  provider text not null,
  operation text not null,
  outcome text not null check (outcome in ('success', 'failure')),
  correlation_id uuid not null,
  created_at timestamptz not null default now()
);

create index profiles_department on public.profiles (organisation_id, department_id);
create index sites_project on public.sites (organisation_id, project_id);
create index site_members_profile on public.site_members (organisation_id, profile_id, site_id);
create index integration_events_organisation_time on siteproof_private.integration_events (organisation_id, created_at);

create function siteproof_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare relation regclass;
begin
  foreach relation in array array[
    'public.organisations'::regclass, 'public.departments'::regclass, 'public.profiles'::regclass,
    'public.projects'::regclass, 'public.sites'::regclass, 'public.site_members'::regclass,
    'siteproof_private.external_identifiers'::regclass
  ] loop
    execute format('create trigger touch_updated_at before update on %s for each row execute function siteproof_private.touch_updated_at()', relation);
  end loop;
end;
$$;

-- Use verified JWT identity and avoid policy recursion.
create function siteproof_private.actor()
returns table (id uuid, organisation_id uuid, role text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.organisation_id, p.role
  from public.profiles p join public.organisations o on o.id = p.organisation_id
  where p.id = (select auth.uid()) and p.active and o.active;
$$;

create function siteproof_private.can_read_site(org uuid, target_site uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from siteproof_private.actor() a
    join public.sites s on s.organisation_id = a.organisation_id and s.id = target_site
    join public.projects p on p.organisation_id = s.organisation_id and p.id = s.project_id
    where a.organisation_id = org and s.active and p.status = 'active'
    and (a.role in ('operations', 'admin') or exists (
      select 1 from public.site_members m
      where m.organisation_id = org and m.site_id = s.id and m.profile_id = a.id and m.active
    ))
  );
$$;

revoke all on all functions in schema siteproof_private from public, anon, authenticated;
grant execute on function siteproof_private.actor(), siteproof_private.can_read_site(uuid, uuid) to authenticated;

alter table public.organisations enable row level security;
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.sites enable row level security;
alter table public.site_members enable row level security;
alter table siteproof_private.external_identifiers enable row level security;
alter table siteproof_private.integration_events enable row level security;

revoke all on public.organisations, public.departments, public.profiles, public.projects, public.sites, public.site_members
  from public, anon, authenticated;
grant select on public.organisations, public.departments, public.profiles, public.projects, public.sites, public.site_members
  to authenticated;
revoke all on all tables in schema siteproof_private from public, anon, authenticated;

create policy organisations_read on public.organisations for select to authenticated
  using (id in (select a.organisation_id from siteproof_private.actor() a));
create policy departments_read on public.departments for select to authenticated
  using (organisation_id in (select a.organisation_id from siteproof_private.actor() a));
create policy profiles_read on public.profiles for select to authenticated using (exists (
  select 1 from siteproof_private.actor() a
  where a.organisation_id = profiles.organisation_id and (a.id = profiles.id or a.role = 'admin')
));
create policy sites_read on public.sites for select to authenticated
  using (siteproof_private.can_read_site(organisation_id, id));
create policy projects_read on public.projects for select to authenticated using (exists (
  select 1 from siteproof_private.actor() a where a.organisation_id = projects.organisation_id
  and (a.role in ('operations', 'admin') or exists (
    select 1 from public.sites s where s.organisation_id = a.organisation_id and s.project_id = projects.id
  ))
));
create policy site_members_read on public.site_members for select to authenticated using (exists (
  select 1 from siteproof_private.actor() a where a.organisation_id = site_members.organisation_id
  and (a.role = 'admin' or (site_members.active and site_members.profile_id = a.id))
));

commit;
