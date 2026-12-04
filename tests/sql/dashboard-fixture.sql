-- Load only into an isolated test database after the synthetic accounts exist.
insert into public.projects(id,organisation_id,name) values
  ('20000000-0000-4000-8000-000000000060','10000000-0000-4000-8000-000000000001','Dashboard fixtures'),
  ('20000000-0000-4000-8000-000000000061','10000000-0000-4000-8000-000000000001','Empty project fixture')
on conflict (id) do nothing;
insert into public.sites(id,organisation_id,project_id,label) values
  ('30000000-0000-4000-8000-000000000060','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000060','Synthetic Block A'),
  ('30000000-0000-4000-8000-000000000061','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000060','Synthetic Block B')
on conflict (id) do nothing;
insert into public.reports(id,organisation_id,site_id,author_id,client_report_id,captured_at,notes,finalised_at)
select source.id,p.organisation_id,source.site,p.id,source.id,source.at,'Synthetic dashboard fixture',source.at
from (values
  ('50000000-0000-4000-8000-000000000060'::uuid,'30000000-0000-4000-8000-000000000060'::uuid,'2026-12-02T16:30:00Z'::timestamptz),
  ('50000000-0000-4000-8000-000000000061'::uuid,'30000000-0000-4000-8000-000000000061'::uuid,'2026-12-03T14:29:00Z'::timestamptz)
) source(id,site,at)
join public.profiles p on p.organisation_id='10000000-0000-4000-8000-000000000001'
join auth.users u on u.id=p.id and u.email='worker@siteproof.example'
on conflict (id) do nothing;

insert into public.issues(id,organisation_id,site_id,report_id,ordinal,title,description,category,priority,status,department_id,due_at,blocks_installation,reported_at)
select f.id,r.organisation_id,r.site_id,r.id,f.ordinal,'Synthetic issue','Metric fixture','other',f.priority,f.status,d.id,f.deadline,true,r.finalised_at
from (values
  ('60000000-0000-4000-8000-000000000060'::uuid,'50000000-0000-4000-8000-000000000060'::uuid,1,'urgent','reviewed',null,'2000-01-01T00:00:00Z'::timestamptz),
  ('60000000-0000-4000-8000-000000000061'::uuid,'50000000-0000-4000-8000-000000000060'::uuid,2,'urgent','in_progress','Installation',null),
  ('60000000-0000-4000-8000-000000000062'::uuid,'50000000-0000-4000-8000-000000000061'::uuid,1,'urgent','closed','Quality','2000-01-01T00:00:00Z'),
  ('60000000-0000-4000-8000-000000000063'::uuid,'50000000-0000-4000-8000-000000000061'::uuid,2,'high','verified','Quality','2099-01-01T00:00:00Z')
) f(id,report,ordinal,priority,status,department,deadline)
join public.reports r on r.id=f.report
left join public.departments d on d.organisation_id=r.organisation_id and d.name=f.department
on conflict (id) do nothing;

insert into public.issue_events(organisation_id,issue_id,version,actor_id,happened_at,from_status,to_status,work_cycle)
select i.organisation_id,i.id,f.version,r.author_id,f.at,'in_progress','resolved',f.cycle
from (values
  ('60000000-0000-4000-8000-000000000061'::uuid,4,'2026-12-02T18:30:00Z'::timestamptz,1),
  ('60000000-0000-4000-8000-000000000061'::uuid,9,'2026-12-02T18:29:00Z'::timestamptz,2),
  ('60000000-0000-4000-8000-000000000062'::uuid,4,'2026-12-03T18:29:00Z'::timestamptz,1),
  ('60000000-0000-4000-8000-000000000063'::uuid,4,'2026-12-03T18:30:00Z'::timestamptz,1)
) f(id,version,at,cycle)
join public.issues i on i.id=f.id join public.reports r on r.id=i.report_id
on conflict (issue_id,version) do nothing;
