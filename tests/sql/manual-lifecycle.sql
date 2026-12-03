select set_config('workflow.issue',(select id::text from public.issues where ordinal=1),false);
select set_config('workflow.report',(select id::text from public.reports),false);
select set_config('workflow.department',(select id::text from public.departments where name='Installation' and organisation_id='10000000-0000-4000-8000-000000000001'),false);

-- Force an actual audit-write failure; the preceding issue update must roll back.
create function public.fail_test_audit() returns trigger language plpgsql as $$
begin raise sqlstate 'PT500'; end;
$$;
create trigger fail_test_audit before insert on public.issue_events for each row execute function public.fail_test_audit();

set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000003';
do $$
declare target uuid:=current_setting('workflow.issue')::uuid;
  assignment jsonb:=jsonb_build_object('action','assign','assigneeId','40000000-0000-4000-8000-000000000001',
    'departmentId',current_setting('workflow.department'),'dueAt','2027-01-01T10:00:00Z','priority','high','blocksInstallation',true);
begin
  if (select count(*) from public.issues)<>2 or (select count(*) from public.issue_events)<>4 then raise exception 'Concurrent confirmation duplicated rows'; end if;
  begin
    perform public.change_issue(target,2,assignment);
    raise exception 'Audit failure was ignored';
  exception when sqlstate 'PT500' then null; end;
  if (select version from public.issues where id=target)<>2 then raise exception 'Issue version changed despite audit failure'; end if;
end $$;
reset role;
drop trigger fail_test_audit on public.issue_events;
drop function public.fail_test_audit();

set role authenticated;
do $$
declare target uuid:=current_setting('workflow.issue')::uuid;
  assignment jsonb:=jsonb_build_object('action','assign','assigneeId','40000000-0000-4000-8000-000000000002',
    'departmentId',current_setting('workflow.department'),'dueAt','2027-01-01T10:00:00Z','priority','high','blocksInstallation',true);
begin
  begin
    perform public.change_issue(target,2,jsonb_set(assignment,'{assigneeId}','"40000000-0000-4000-8000-000000000007"'));
    raise exception 'Cross-tenant assignee accepted';
  exception when sqlstate 'PT400' then null; end;
  perform public.change_issue(target,2,assignment);
  begin
    perform public.change_issue(target,2,assignment);
    raise exception 'Stale assignment accepted';
  exception when sqlstate 'PT409' then null; end;
end $$;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
do $$
declare target uuid:=current_setting('workflow.issue')::uuid;
begin
  begin
    perform public.change_issue(target,3,'{"action":"close"}');
    raise exception 'Invalid transition accepted';
  exception when sqlstate 'PT409' then null; end;
  perform public.change_issue(target,3,'{"action":"start"}');
  perform public.reserve_resolution_photo(target,'60000000-0000-4000-8000-000000000001',repeat('a',64),120);
  begin
    perform public.finish_resolution_photo(target,'60000000-0000-4000-8000-000000000001');
    raise exception 'Missing storage object accepted';
  exception when sqlstate 'PT409' then null; end;
  begin
    insert into storage.objects values ('resolution-evidence',target::text||'/forged','{}');
    raise exception 'Direct storage write accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into storage.objects values ('resolution-evidence',current_setting('workflow.issue')||'/60000000-0000-4000-8000-000000000001',
  '{"mimetype":"image/jpeg","size":120}');

set role authenticated;
do $$
declare target uuid:=current_setting('workflow.issue')::uuid;
begin
  if exists(select 1 from storage.objects) then raise exception 'Direct storage read accepted'; end if;
  perform public.finish_resolution_photo(target,'60000000-0000-4000-8000-000000000001');
  perform public.change_issue(target,4,'{"action":"resolve","notes":"Installed clamps","evidenceIds":["60000000-0000-4000-8000-000000000001"]}');
  begin
    perform public.change_issue(target,5,'{"action":"verify"}');
    raise exception 'Resolver verified own resolution';
  exception when sqlstate 'PT403' then null; end;
end $$;
reset role;

insert into auth.users values ('40000000-0000-4000-8000-000000000008','verifier@siteproof.example','{}');
insert into public.profiles (id,organisation_id,display_name,role) values
 ('40000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000001','Verifier','supervisor');
insert into public.site_members values
 ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000008',true,now(),now());

set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000008';
do $$
declare target uuid:=current_setting('workflow.issue')::uuid;
begin
  perform public.change_issue(target,5,'{"action":"verify"}');
  perform public.change_issue(target,6,'{"action":"close"}');
  begin perform public.change_issue(target,7,'{"action":"reopen","reason":" "}');
    raise exception 'Empty reopen reason accepted';
  exception when sqlstate 'PT400' then null; end;
  perform public.change_issue(target,7,'{"action":"reopen","reason":"Needs a second inspection"}');
  if not exists(select 1 from public.issues where id=target and version=8 and work_cycle=2 and assignee_id is null and department_id is null and due_at is null and not blocks_installation)
    or (select count(*) from public.issue_events where issue_id=target)<>8
    or not exists(select id from public.issue_attachments where issue_id=target and resolution_version=5 and work_cycle=1)
    then raise exception 'Reopen did not preserve audit or clear assignment'; end if;
end $$;

do $$
declare actor text;
begin
  foreach actor in array array['40000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000007','40000000-0000-4000-8000-000000000006'] loop
    perform set_config('request.jwt.claim.sub',actor,true);
    if exists(select id from public.reports) or exists(select id from public.issues)
      or exists(select id from public.issue_attachments) or exists(select version from public.issue_events)
      then raise exception 'Unauthorised tenant, revoked worker or management read'; end if;
  end loop;
end $$;

reset role;
insert into auth.users values ('40000000-0000-4000-8000-000000000009','assignee@siteproof.example','{}');
insert into public.profiles (id,organisation_id,display_name,role) values
 ('40000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000001','Assignee','worker');
insert into public.site_members values
 ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000009',true,now(),now());
set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000003';
select public.change_issue(current_setting('workflow.issue')::uuid,8,
  jsonb_build_object('action','assign','assigneeId','40000000-0000-4000-8000-000000000002',
    'departmentId',current_setting('workflow.department'),'dueAt','2027-01-01T10:00:00Z','priority','high','blocksInstallation',false));
select public.change_issue((select id from public.issues where ordinal=2),2,
  jsonb_build_object('action','assign','assigneeId','40000000-0000-4000-8000-000000000009',
    'departmentId',current_setting('workflow.department'),'dueAt','2027-01-01T10:00:00Z','priority','normal','blocksInstallation',false));
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000009';
do $$
begin
  if (select count(*) from public.issues)<>1 or exists(select id from public.reports)
    or exists(select id from public.issue_attachments) then raise exception 'Assignee information escaped issue scope'; end if;
end $$;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
do $$
declare target uuid:=current_setting('workflow.issue')::uuid;
begin
  perform public.change_issue(target,9,'{"action":"start"}');
  begin
    perform public.change_issue(target,10,'{"action":"resolve","notes":"Again","evidenceIds":["60000000-0000-4000-8000-000000000001"]}');
    raise exception 'Photo from an earlier work cycle accepted';
  exception when sqlstate 'PT400' then null; end;
end $$;
