begin;

create index issue_events_first_resolution
  on public.issue_events (organisation_id, issue_id, version) include (happened_at) where to_status='resolved';

create function public.dashboard_metrics(project_filter uuid default null, date_from date default null, date_to date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  actor record;
  snapshot timestamptz := statement_timestamp();
  local_today date := (snapshot at time zone 'Asia/Kolkata')::date;
  first_day date := coalesce(date_from, local_today - 29);
  last_day date := coalesce(date_to, local_today);
  range_start timestamptz;
  range_end timestamptz;
  payload jsonb;
begin
  select * into actor from siteproof_private.actor();
  if not found or actor.role not in ('admin','operations') then raise sqlstate 'PT403'; end if;
  if project_filter is not null and not exists (
    select 1 from public.projects p where p.organisation_id=actor.organisation_id and p.id=project_filter
  ) then raise sqlstate 'PT404'; end if;
  if not isfinite(first_day) or not isfinite(last_day) then raise sqlstate 'PT400'; end if;
  if first_day < date '0001-01-01' or last_day > date '9999-12-31' or last_day < first_day
    or last_day - first_day > 365 or (date_from is null) <> (date_to is null)
    then raise sqlstate 'PT400'; end if;
  range_start := first_day::timestamp at time zone 'Asia/Kolkata';
  range_end := (last_day + 1)::timestamp at time zone 'Asia/Kolkata';

  with projects as (
    select id,name,status from public.projects where organisation_id=actor.organisation_id
  ), selected_projects as (
    select * from projects where project_filter is null or id=project_filter
  ), scoped_issues as (
    select i.id,i.site_id,i.status,i.priority,i.due_at,i.blocks_installation,i.department_id,i.reported_at,s.project_id
    from public.issues i
    join public.sites s on s.organisation_id=i.organisation_id and s.id=i.site_id
    join selected_projects p on p.id=s.project_id
    where i.organisation_id=actor.organisation_id
  ), open_issues as (
    select * from scoped_issues where status<>'closed'
  ), workload as (
    select d.name as department,count(*) as count
    from open_issues i left join public.departments d on d.organisation_id=actor.organisation_id and d.id=i.department_id
    group by d.id,d.name
  ), project_counts as (
    select p.id,p.name,count(i.id) as open,
      count(*) filter (where i.status='reviewed') as reviewed,
      count(*) filter (where i.status='assigned') as assigned,
      count(*) filter (where i.status='in_progress') as in_progress,
      count(*) filter (where i.status='resolved') as resolved,
      count(*) filter (where i.status='verified') as verified
    from selected_projects p left join open_issues i on i.project_id=p.id group by p.id,p.name
  ), completions as (
    select i.reported_at,first_resolution.happened_at
    from scoped_issues i
    join lateral (
      select e.happened_at from public.issue_events e
      where e.organisation_id=actor.organisation_id and e.issue_id=i.id and e.to_status='resolved'
      order by e.version limit 1
    ) first_resolution on true
    where first_resolution.happened_at >= range_start and first_resolution.happened_at < range_end
      and first_resolution.happened_at <= snapshot
  )
  select jsonb_build_object(
    'asOf',snapshot,'from',first_day,'to',last_day,
    'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name,id),'[]') from projects),
    'workload',(select coalesce(jsonb_agg(to_jsonb(w) order by w.count desc,w.department nulls last),'[]') from workload w)
  ) || case when actor.role='admin' then jsonb_build_object(
    'current',(select jsonb_build_object(
      'activeProjects',(select count(*) from selected_projects where status='active'),
      'open',count(*),'urgent',count(*) filter (where priority='urgent'),
      'overdue',count(*) filter (where due_at<snapshot),
      'blocked',count(distinct site_id) filter (where blocks_installation)
    ) from open_issues),
    'completion',(select jsonb_build_object('resolved',count(*),
      'meanHours',avg(extract(epoch from (happened_at-reported_at))/3600)) from completions),
    'breakdown',(select coalesce(jsonb_agg(to_jsonb(p) order by p.name,p.id),'[]') from project_counts p)
  ) else '{}'::jsonb end into payload;
  return payload;
end;
$$;

revoke all on function public.dashboard_metrics(uuid,date,date) from public,anon,authenticated,service_role;
grant execute on function public.dashboard_metrics(uuid,date,date) to authenticated;

create table siteproof_private.ai_daily_claims (
  organisation_id uuid not null references public.organisations(id),
  day date not null,
  account text not null,
  claims integer not null check (claims between 1 and 100),
  primary key (organisation_id, day, account)
);
revoke all on siteproof_private.ai_daily_claims from public,anon,authenticated,service_role;

create function siteproof_private.limit_ai_claim() returns trigger
language plpgsql set search_path='' as $$
declare local_day date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  -- All claims lock the organisation counter before the account counter.
  insert into siteproof_private.ai_daily_claims as counters values (new.organisation_id,local_day,'',1)
  on conflict (organisation_id, day, account) do update set claims=counters.claims+1 where counters.claims<100;
  if not found then raise sqlstate 'PT429'; end if;
  insert into siteproof_private.ai_daily_claims as counters values (new.organisation_id,local_day,new.lease_actor::text,1)
  on conflict (organisation_id, day, account) do update set claims=counters.claims+1 where counters.claims<20;
  if not found then raise sqlstate 'PT429'; end if;
  return new;
end;
$$;
revoke all on function siteproof_private.limit_ai_claim() from public,anon,authenticated,service_role;
create trigger report_ai_claim_quota before update of lease_token on public.report_ai
  for each row when (new.lease_token is not null and new.lease_token is distinct from old.lease_token)
  execute function siteproof_private.limit_ai_claim();

commit;
