begin;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  site_id uuid not null,
  author_id uuid not null,
  client_report_id uuid not null,
  captured_at timestamptz not null,
  notes text not null check (notes ~ '[^[:space:]]' and length(btrim(notes)) between 1 and 4000),
  finalised_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid,
  confirmation jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, author_id, client_report_id),
  unique (organisation_id, site_id, id),
  foreign key (organisation_id, site_id) references public.sites(organisation_id,id),
  foreign key (organisation_id, author_id) references public.profiles(organisation_id,id),
  foreign key (organisation_id, confirmed_by) references public.profiles(organisation_id,id)
);
create table public.issues (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  site_id uuid not null,
  report_id uuid not null,
  ordinal integer not null,
  title text not null check (title ~ '[^[:space:]]' and length(btrim(title)) between 1 and 160),
  description text not null check (description ~ '[^[:space:]]' and length(btrim(description)) between 1 and 4000),
  location text not null check (location ~ '[^[:space:]]' and length(btrim(location)) between 1 and 160),
  category text not null check (category in ('quality_defect','material_shortage','incorrect_material','drawing_mismatch','installation_issue','site_readiness','logistics','safety_concern','customer_request','other')),
  priority text not null check (priority in ('low','normal','high','urgent')),
  department_id uuid,
  assignee_id uuid,
  due_at timestamptz,
  blocks_installation boolean not null default false,
  status text not null check (status in ('reviewed','assigned','in_progress','resolved','verified','closed')),
  version integer not null default 2,
  work_cycle integer not null default 1,
  reported_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_id,ordinal), unique (organisation_id,id),
  foreign key (organisation_id,site_id) references public.sites(organisation_id,id),
  foreign key (organisation_id,site_id,report_id) references public.reports(organisation_id,site_id,id),
  foreign key (organisation_id,department_id) references public.departments(organisation_id,id),
  foreign key (organisation_id,assignee_id) references public.profiles(organisation_id,id)
);
create table public.issue_events (
  organisation_id uuid not null,
  issue_id uuid not null,
  version integer not null,
  actor_id uuid not null,
  happened_at timestamptz not null default now(),
  from_status text,
  to_status text not null,
  reason text,
  details jsonb not null default '{}',
  work_cycle integer not null,
  primary key (issue_id,version),
  foreign key (organisation_id,issue_id) references public.issues(organisation_id,id),
  foreign key (organisation_id,actor_id) references public.profiles(organisation_id,id)
);
create table public.issue_attachments (
  id uuid primary key,
  organisation_id uuid not null,
  issue_id uuid not null,
  uploader_id uuid not null,
  work_cycle integer not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size integer not null check (byte_size between 1 and 3145728),
  ready boolean not null default false,
  resolution_version integer,
  created_at timestamptz not null default now(),
  foreign key (organisation_id,issue_id) references public.issues(organisation_id,id),
  foreign key (organisation_id,uploader_id) references public.profiles(organisation_id,id),
  foreign key (issue_id,resolution_version) references public.issue_events(issue_id,version)
);
create index reports_inbox on public.reports(organisation_id,site_id,finalised_at);
create index issues_scope on public.issues(organisation_id,site_id,status);
create index issues_assignee on public.issues(assignee_id,status);
create index attachments_issue on public.issue_attachments(issue_id,work_cycle);
create trigger reports_touch before update on public.reports for each row execute function siteproof_private.touch_updated_at();
create trigger issues_touch before update on public.issues for each row execute function siteproof_private.touch_updated_at();

create function siteproof_private.report_visible(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.reports r join siteproof_private.actor() a using (organisation_id)
    where r.id=target and r.finalised_at is not null
    and (a.role in ('supervisor','operations') or a.role='worker' and a.id=r.author_id)
    and siteproof_private.can_read_site(r.organisation_id,r.site_id));
$$;
create function siteproof_private.issue_visible(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.issues i join siteproof_private.actor() a using (organisation_id)
    where i.id=target and a.role<>'admin' and siteproof_private.can_read_site(i.organisation_id,i.site_id)
    and (a.id=i.assignee_id or siteproof_private.report_visible(i.report_id)));
$$;

alter table public.reports enable row level security;
alter table public.issues enable row level security;
alter table public.issue_events enable row level security;
alter table public.issue_attachments enable row level security;
revoke all on public.reports,public.issues,public.issue_events,public.issue_attachments from public,anon,authenticated;
grant select (id,organisation_id,site_id,author_id,captured_at,notes,finalised_at,confirmed_at) on public.reports to authenticated;
grant select on public.issues,public.issue_events to authenticated;
grant select (id,issue_id,work_cycle,ready,resolution_version,created_at) on public.issue_attachments to authenticated;
revoke all on function siteproof_private.report_visible(uuid),siteproof_private.issue_visible(uuid) from public,anon,authenticated;
grant execute on function siteproof_private.report_visible(uuid),siteproof_private.issue_visible(uuid) to authenticated;
create policy reports_read on public.reports for select to authenticated using (siteproof_private.report_visible(id));
create policy issues_read on public.issues for select to authenticated using (siteproof_private.issue_visible(id));
create policy events_read on public.issue_events for select to authenticated using (siteproof_private.issue_visible(issue_id));
create policy attachments_read on public.issue_attachments for select to authenticated using (ready and siteproof_private.issue_visible(issue_id));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('resolution-evidence','resolution-evidence',false,3145728,array['image/jpeg']);
-- Restrictive policies keep this bucket private even if another feature later adds a broad policy.
create policy resolution_objects_private on storage.objects as restrictive for all
  to anon,authenticated using (bucket_id <> 'resolution-evidence') with check (bucket_id <> 'resolution-evidence');

insert into public.departments (organisation_id,name)
select organisations.id, department.name from public.organisations cross join
  unnest(array['Installation','Procurement','Engineering','Quality']) as department(name)
where id in ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002')
on conflict (organisation_id,name) do nothing;

create function public.reserve_text_report(client_id uuid, site uuid, captured timestamptz, body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record; r public.reports;
begin
  select * into a from siteproof_private.actor();
  if a.id is null or a.role <> 'worker' then raise sqlstate 'PT403'; end if;
  if not siteproof_private.can_read_site(a.organisation_id,site) then raise sqlstate 'PT404'; end if;
  if client_id is null or captured is null or not isfinite(captured) or body is null or length(btrim(body)) not between 1 and 4000 then raise sqlstate 'PT400'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a.id::text,0));
  select * into r from public.reports where organisation_id=a.organisation_id and author_id=a.id and client_report_id=client_id;
  if found then
    if (r.site_id,r.captured_at,r.notes) is distinct from (site,captured,btrim(body)) then raise sqlstate 'PT409'; end if;
  else
    if (select count(*) from public.reports where organisation_id=a.organisation_id and author_id=a.id and created_at>now()-interval '1 hour') >= 60 then raise sqlstate 'PT429'; end if;
    insert into public.reports(organisation_id,site_id,author_id,client_report_id,captured_at,notes)
      values(a.organisation_id,site,a.id,client_id,captured,btrim(body)) returning * into r;
  end if;
  return jsonb_build_object('reportId',r.id,'receiptState',case when r.finalised_at is null then 'pending' else 'finalised' end,'uploadedMediaIds','[]'::jsonb);
end;
$$;

create function public.finalise_text_report(target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record; r public.reports;
begin
  select * into a from siteproof_private.actor();
  select * into r from public.reports where id=target and organisation_id=a.organisation_id and author_id=a.id for update;
  if not found or not siteproof_private.can_read_site(r.organisation_id,r.site_id) then raise sqlstate 'PT404'; end if;
  if a.role <> 'worker' then raise sqlstate 'PT403'; end if;
  if r.finalised_at is null then
    update public.reports set finalised_at=now() where id=r.id returning * into r;
  end if;
  return jsonb_build_object('reportId',r.id,'finalisedAt',r.finalised_at);
end;
$$;

create function public.confirm_manual_report(target uuid, expected_revision integer, drafts jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record; r public.reports; i public.issues; draft jsonb; pos integer:=0;
begin
  select * into a from siteproof_private.actor();
  select * into r from public.reports where id=target and organisation_id=a.organisation_id for update;
  if not found or not siteproof_private.report_visible(target) then raise sqlstate 'PT404'; end if;
  if a.role <> 'supervisor' then raise sqlstate 'PT403'; end if;
  if expected_revision is distinct from 0 then raise sqlstate 'PT409'; end if;
  if jsonb_typeof(drafts) is distinct from 'array' then raise sqlstate 'PT400'; end if;
  if jsonb_array_length(drafts) not between 1 and 20 then raise sqlstate 'PT400'; end if;
  if r.confirmation is not null then
    if r.confirmation <> drafts then raise sqlstate 'PT409'; end if;
  else
    for draft in select value from jsonb_array_elements(drafts) loop
      if jsonb_typeof(draft) is distinct from 'object' then raise sqlstate 'PT400'; end if;
      if (draft - array['title','description','location','category','priority']) <> '{}'::jsonb
        or jsonb_typeof(draft->'title') is distinct from 'string'
        or jsonb_typeof(draft->'description') is distinct from 'string'
        or jsonb_typeof(draft->'location') is distinct from 'string' then raise sqlstate 'PT400'; end if;
      pos:=pos+1;
      insert into public.issues(organisation_id,site_id,report_id,ordinal,title,description,location,category,priority,status,reported_at)
      values(r.organisation_id,r.site_id,r.id,pos,btrim(draft->>'title'),btrim(draft->>'description'),
        btrim(draft->>'location'),draft->>'category',draft->>'priority','reviewed',r.finalised_at) returning * into i;
      insert into public.issue_events(organisation_id,issue_id,version,actor_id,happened_at,from_status,to_status,work_cycle)
      values(i.organisation_id,i.id,1,r.author_id,r.finalised_at,null,'reported',1),
            (i.organisation_id,i.id,2,a.id,now(),'reported','reviewed',1);
    end loop;
    update public.reports set confirmed_at=now(),confirmed_by=a.id,confirmation=drafts where id=r.id;
  end if;
  return (select jsonb_agg(jsonb_build_object('id',id,'status',status) order by ordinal) from public.issues where report_id=target);
end;
$$;

create function siteproof_private.eligible(org uuid, site uuid, employee uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p
    where p.organisation_id=org and p.id=employee and p.active and (
      p.role='operations' or p.role in ('worker','supervisor') and exists (
        select 1 from public.site_members m where m.organisation_id=org and m.site_id=site and m.profile_id=employee and m.active
      )));
$$;
revoke all on function siteproof_private.eligible(uuid,uuid,uuid) from public,anon,authenticated;

create function public.issue_assignment_options(target uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a record; i public.issues;
begin
  select * into a from siteproof_private.actor();
  select * into i from public.issues where id=target and organisation_id=a.organisation_id;
  if not found or not siteproof_private.issue_visible(target) then raise sqlstate 'PT404'; end if;
  if a.role <> 'operations' then raise sqlstate 'PT403'; end if;
  return jsonb_build_object(
    'employees',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name) order by p.display_name,p.id)
      from public.profiles p where p.organisation_id=i.organisation_id and siteproof_private.eligible(i.organisation_id,i.site_id,p.id)), '[]'::jsonb),
    'departments',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name) order by d.name)
      from public.departments d where d.organisation_id=i.organisation_id and d.active), '[]'::jsonb));
end;
$$;

create function public.change_issue(target uuid, expected_version integer, change jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  a record; i public.issues; previous text; action text:=change->>'action';
  reason text:=btrim(change->>'reason'); notes text:=btrim(change->>'notes');
  employee uuid; department uuid; deadline timestamptz; evidence uuid[]; details jsonb:='{}';
begin
  select * into a from siteproof_private.actor();
  select * into i from public.issues where id=target and organisation_id=a.organisation_id for update;
  if not found or not siteproof_private.issue_visible(target) then raise sqlstate 'PT404'; end if;
  if jsonb_typeof(change) is distinct from 'object' or action is null then raise sqlstate 'PT400'; end if;
  if (action='assign' and a.role<>'operations')
    or (action in ('start','resolve') and a.id is distinct from i.assignee_id)
    or (action in ('verify','close','reopen') and a.role<>'supervisor') then raise sqlstate 'PT403'; end if;
  if i.version is distinct from expected_version then raise sqlstate 'PT409'; end if;
  previous:=i.status;

  case action
    when 'assign' then
      if i.status not in ('reviewed','assigned','in_progress') then raise sqlstate 'PT409'; end if;
      employee:=(change->>'assigneeId')::uuid;
      department:=(change->>'departmentId')::uuid;
      deadline:=(change->>'dueAt')::timestamptz;
      if not siteproof_private.eligible(i.organisation_id,i.site_id,employee)
        or not exists(select 1 from public.departments where id=department and organisation_id=i.organisation_id and active)
        or deadline is null or not isfinite(deadline)
        or coalesce(change->>'priority','') not in ('low','normal','high','urgent')
        or jsonb_typeof(change->'blocksInstallation') is distinct from 'boolean' then raise sqlstate 'PT400'; end if;
      if i.assignee_id is distinct from employee and previous in ('assigned','in_progress') then
        i.work_cycle:=i.work_cycle+1;
        if previous='in_progress' and coalesce(reason,'') !~ '[^[:space:]]' then raise sqlstate 'PT400'; end if;
      end if;
      if previous<>'in_progress' or i.assignee_id is distinct from employee then i.status:='assigned'; end if;
      i.assignee_id:=employee; i.department_id:=department; i.due_at:=deadline;
      i.priority:=change->>'priority'; i.blocks_installation:=(change->>'blocksInstallation')::boolean;
      details:=jsonb_build_object('assigneeId',employee,'departmentId',department,'dueAt',deadline,
        'priority',i.priority,'blocksInstallation',i.blocks_installation);
    when 'start' then
      if i.status<>'assigned' then raise sqlstate 'PT409'; end if;
      i.status:='in_progress';
    when 'resolve' then
      if i.status<>'in_progress' then raise sqlstate 'PT409'; end if;
      if jsonb_typeof(change->'evidenceIds') is distinct from 'array' or (coalesce(notes,'') !~ '[^[:space:]]' or length(notes)>4000) then raise sqlstate 'PT400'; end if;
      if jsonb_array_length(change->'evidenceIds') not between 1 and 5 then raise sqlstate 'PT400'; end if;
      select array_agg(distinct value::uuid) into evidence from jsonb_array_elements_text(change->'evidenceIds');
      if (select count(*) from public.issue_attachments m where m.id=any(evidence)
        and m.organisation_id=i.organisation_id and m.issue_id=i.id and m.ready
        and m.work_cycle=i.work_cycle and m.uploader_id=a.id and m.resolution_version is null) <> cardinality(evidence)
        or array_position(evidence,null::uuid) is not null then raise sqlstate 'PT400'; end if;
      details:=jsonb_build_object('notes',notes,'evidenceIds',evidence);
      i.status:='resolved';
    when 'verify' then
      if i.status<>'resolved' then raise sqlstate 'PT409'; end if;
      if exists(select 1 from public.issue_events where issue_id=i.id and version=i.version and actor_id=a.id) then raise sqlstate 'PT403'; end if;
      i.status:='verified';
    when 'close' then
      if i.status<>'verified' then raise sqlstate 'PT409'; end if;
      i.status:='closed';
    when 'reopen' then
      if i.status not in ('resolved','verified','closed') then raise sqlstate 'PT409'; end if;
      if coalesce(reason,'') !~ '[^[:space:]]' then raise sqlstate 'PT400'; end if;
      i.status:='reviewed'; i.assignee_id:=null; i.department_id:=null; i.due_at:=null; i.blocks_installation:=false;
      i.work_cycle:=i.work_cycle+1;
    else raise sqlstate 'PT400';
  end case;

  if length(reason)>1000 then raise sqlstate 'PT400'; end if;
  i.version:=i.version+1;
  update public.issues set status=i.status, version=i.version, work_cycle=i.work_cycle, priority=i.priority,
    assignee_id=i.assignee_id, department_id=i.department_id, due_at=i.due_at, blocks_installation=i.blocks_installation
    where id=i.id;
  insert into public.issue_events(organisation_id,issue_id,version,actor_id,from_status,to_status,reason,details,work_cycle)
    values(i.organisation_id,i.id,i.version,a.id,previous,i.status,nullif(reason,''),details,i.work_cycle);
  if action='resolve' then
    update public.issue_attachments set resolution_version=i.version where id=any(evidence);
  end if;
  return jsonb_build_object('id',i.id,'status',i.status,'version',i.version);
end;
$$;

create function public.reserve_resolution_photo(target uuid, attachment uuid, digest text, bytes integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; i public.issues; m public.issue_attachments;
begin
  select * into a from siteproof_private.actor();
  select * into i from public.issues where id=target and organisation_id=a.organisation_id for update;
  if not found or not siteproof_private.issue_visible(target) then raise sqlstate 'PT404'; end if;
  if a.id is distinct from i.assignee_id then raise sqlstate 'PT403'; end if;
  select * into m from public.issue_attachments where id=attachment;
  if found then
    if (m.issue_id,m.uploader_id,m.work_cycle,m.sha256,m.byte_size) is distinct from (i.id,a.id,i.work_cycle,digest,bytes)
      then raise sqlstate 'PT409'; end if;
    if m.ready then return jsonb_build_object('id',attachment,'ready',true); end if;
  end if;
  if i.status<>'in_progress' then raise sqlstate 'PT409'; end if;
  if m.id is null then
    if (select count(*) from public.issue_attachments where issue_id=i.id and work_cycle=i.work_cycle)>=5 then raise sqlstate 'PT429'; end if;
    insert into public.issue_attachments(id,organisation_id,issue_id,uploader_id,work_cycle,sha256,byte_size)
      values(attachment,i.organisation_id,i.id,a.id,i.work_cycle,digest,bytes) on conflict(id) do nothing;
    if not found then raise sqlstate 'PT409'; end if;
  end if;
  return jsonb_build_object('id',attachment,'ready',false);
end;
$$;

create function public.finish_resolution_photo(target uuid, attachment uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; i public.issues; m public.issue_attachments;
begin
  select * into a from siteproof_private.actor();
  select * into i from public.issues where id=target and organisation_id=a.organisation_id for update;
  if not found or not siteproof_private.issue_visible(target) then raise sqlstate 'PT404'; end if;
  if a.id is distinct from i.assignee_id then raise sqlstate 'PT403'; end if;
  select * into m from public.issue_attachments where id=attachment and issue_id=i.id and uploader_id=a.id and work_cycle=i.work_cycle;
  if not found then raise sqlstate 'PT404'; end if;
  if not m.ready then
    if i.status<>'in_progress' then raise sqlstate 'PT409'; end if;
    if not exists(select 1 from storage.objects o
      where o.bucket_id='resolution-evidence' and o.name=i.id::text||'/'||m.id::text
      and o.metadata->>'mimetype'='image/jpeg' and o.metadata->>'size'=m.byte_size::text)
      then raise sqlstate 'PT409'; end if;
    update public.issue_attachments set ready=true where id=m.id;
  end if;
  return jsonb_build_object('id',m.id,'ready',true);
end;
$$;

revoke all on function public.reserve_text_report(uuid,uuid,timestamptz,text), public.finalise_text_report(uuid),
 public.confirm_manual_report(uuid,integer,jsonb), public.change_issue(uuid,integer,jsonb), public.issue_assignment_options(uuid),
 public.reserve_resolution_photo(uuid,uuid,text,integer), public.finish_resolution_photo(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_text_report(uuid,uuid,timestamptz,text), public.finalise_text_report(uuid),
 public.confirm_manual_report(uuid,integer,jsonb), public.change_issue(uuid,integer,jsonb), public.issue_assignment_options(uuid),
 public.reserve_resolution_photo(uuid,uuid,text,integer), public.finish_resolution_photo(uuid,uuid) to authenticated;

commit;
