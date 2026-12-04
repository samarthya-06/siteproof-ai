begin;
\ir dashboard-fixture.sql

set local role authenticated;
set local request.jwt.claim.sub='40000000-0000-4000-8000-000000000004';
do $$
declare
  metrics jsonb := public.dashboard_metrics('20000000-0000-4000-8000-000000000060','2026-12-03','2026-12-03');
  empty jsonb := public.dashboard_metrics('20000000-0000-4000-8000-000000000061','2026-12-03','2026-12-03');
  all_projects jsonb := public.dashboard_metrics();
begin
  if metrics->'current' <> '{"activeProjects":1,"open":3,"urgent":2,"overdue":1,"blocked":2}' then
    raise exception 'Unexpected current metrics %', metrics->'current'; end if;
  if metrics->'completion' <> '{"resolved":2,"meanHours":3}' then
    raise exception 'Unexpected completion cohort %', metrics->'completion'; end if;
  if not metrics->'breakdown' @> '[{"open":3,"reviewed":1,"assigned":0,"in_progress":1,"resolved":0,"verified":1}]'
    or not metrics->'workload' @> '[{"department":null,"count":1},{"department":"Installation","count":1},{"department":"Quality","count":1}]'
    or not all_projects->'breakdown' @> '[{"name":"Empty project fixture","open":0}]'
    then raise exception 'Unexpected breakdown or workload'; end if;
  if empty->'completion' <> '{"resolved":0,"meanHours":null}' or empty->'workload' <> '[]'
    or empty->'current'->>'activeProjects'<>'1' then raise exception 'Unexpected empty metrics'; end if;
  if public.dashboard_metrics('20000000-0000-4000-8000-000000000060','2026-12-04','2026-12-04')->'completion'->>'resolved'<>'1' then
    raise exception 'Range end should be exclusive'; end if;
  if exists(select id from public.issues) or exists(select issue_id from public.issue_events)
    or exists(select id from public.reports) or exists(select id from public.report_media) then
    raise exception 'Management read underlying records'; end if;
  begin
    perform public.dashboard_metrics('20000000-0000-4000-8000-000000000002'); raise exception 'Cross-org aggregate exposed';
    exception when sqlstate 'PT404' then null;
  end;
  begin
    perform public.dashboard_metrics(null,'2026-12-04','2026-12-03'); raise exception 'Inverted range accepted';
    exception when sqlstate 'PT400' then null;
  end;
end $$;

set local request.jwt.claim.sub='40000000-0000-4000-8000-000000000003';
do $$
declare metrics jsonb := public.dashboard_metrics('20000000-0000-4000-8000-000000000060');
begin
  if metrics ?| array['current','completion','breakdown'] or jsonb_array_length(metrics->'workload')<>3
    then raise exception 'Operations received incorrect scope'; end if;
end $$;
set local request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
do $$ begin
  perform public.dashboard_metrics(); raise exception 'Worker received aggregates';
  exception when sqlstate 'PT403' then null;
end $$;
set local role anon;
do $$ begin
  perform public.dashboard_metrics(); raise exception 'Anonymous aggregate access';
  exception when insufficient_privilege then null;
end $$;
reset role;

insert into public.site_members(organisation_id,site_id,profile_id) values
  ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000060','40000000-0000-4000-8000-000000000002');
insert into siteproof_private.ai_daily_claims values
  ('10000000-0000-4000-8000-000000000001',(statement_timestamp() at time zone 'Asia/Kolkata')::date,'',5),
  ('10000000-0000-4000-8000-000000000001',(statement_timestamp() at time zone 'Asia/Kolkata')::date,'40000000-0000-4000-8000-000000000002',20);
set local role authenticated;
set local request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
do $$ begin
  perform public.claim_report_ai('50000000-0000-4000-8000-000000000060'); raise exception 'Account quota bypassed';
  exception when sqlstate 'PT429' then null;
end $$;
reset role;
do $$ begin
  if (select claims from siteproof_private.ai_daily_claims where account='')<>5 then
    raise exception 'Rejected account claim consumed organisation quota'; end if;
end $$;
update siteproof_private.ai_daily_claims set claims=100 where account='';
update siteproof_private.ai_daily_claims set claims=1 where account<>'';
set local role authenticated;
do $$ begin
  perform public.claim_report_ai('50000000-0000-4000-8000-000000000060'); raise exception 'Organisation quota bypassed';
  exception when sqlstate 'PT429' then null;
end $$;
rollback;
