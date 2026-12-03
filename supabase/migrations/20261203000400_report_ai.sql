begin;

create table public.report_ai (
  report_id uuid primary key,
  organisation_id uuid not null,
  site_id uuid not null,
  foreign key (organisation_id, site_id, report_id) references public.reports(organisation_id, site_id, id),
  status text not null default 'pending' check (status in ('pending','transcribing','extracting','failed','ready','skipped')),
  stage text not null check (stage in ('transcribe','extract')),
  transcription_attempts integer not null default 0 check (transcription_attempts between 0 and 3),
  extraction_attempts integer not null default 0 check (extraction_attempts between 0 and 3),
  lease_token uuid,
  lease_actor uuid,
  lease_expires_at timestamptz,
  retry_at timestamptz,
  error_code text check (error_code in ('timeout','malformed','configuration','unavailable','evidence')),
  transcript text check (length(transcript) between 1 and 8000),
  transcription_usage jsonb,
  extraction_usage jsonb,
  proposals jsonb,
  draft_revision integer not null default 0 check (draft_revision >= 0),
  review_drafts jsonb,
  check ((lease_token is null) = (lease_expires_at is null) and (lease_token is null) = (lease_actor is null))
);
alter table public.report_ai enable row level security;
revoke all on public.report_ai from public, anon, authenticated, service_role;
grant select (report_id,status,stage,transcription_attempts,extraction_attempts,lease_expires_at,retry_at,error_code,
  transcript,transcription_usage,extraction_usage,proposals,draft_revision,review_drafts) on public.report_ai to authenticated;
create policy report_ai_read on public.report_ai for select to authenticated using (siteproof_private.report_visible(report_id));

create function siteproof_private.init_report_ai(r public.reports) returns void
language sql set search_path = '' as $$
  insert into public.report_ai(report_id,organisation_id,site_id,stage)
  values (r.id,r.organisation_id,r.site_id,case when exists (
    select 1 from public.report_media m where m.report_id=r.id and m.kind='voice' and m.ready
  ) then 'transcribe' else 'extract' end) on conflict (report_id) do nothing;
$$;

create function public.claim_report_ai(target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record; r public.reports; job public.report_ai; stamp timestamptz;
begin
  select * into a from siteproof_private.actor();
  select * into r from public.reports where id=target and organisation_id=a.organisation_id for update;
  if not found or not siteproof_private.report_visible(target) then raise sqlstate 'PT404'; end if;
  if a.role <> 'supervisor' and not (a.role='worker' and a.id=r.author_id) then raise sqlstate 'PT403'; end if;
  if r.confirmed_at is not null then raise sqlstate 'PT409'; end if;
  perform siteproof_private.init_report_ai(r);
  select * into job from public.report_ai where report_id=target;
  if a.role='worker' and (case when job.stage='transcribe' then job.transcription_attempts else job.extraction_attempts end)>0
    then raise sqlstate 'PT403'; end if;
  stamp := clock_timestamp();
  if job.status in ('ready','skipped') then raise sqlstate 'PT409'; end if;
  if job.lease_expires_at > stamp then
    return jsonb_build_object('status','running','revision',job.draft_revision,'retryAt',job.lease_expires_at);
  end if;
  if (case when job.stage='transcribe' then job.transcription_attempts else job.extraction_attempts end) >= 3 then
    update public.report_ai set status='failed', error_code=coalesce(error_code,'timeout'),
      lease_token=null,lease_actor=null,lease_expires_at=null,retry_at=null where report_id=target;
    return jsonb_build_object('status','failed','revision',job.draft_revision);
  end if;
  if job.retry_at > stamp then
    return jsonb_build_object('status','failed','revision',job.draft_revision,'retryAt',job.retry_at);
  end if;
  update public.report_ai set
    status=case when stage='transcribe' then 'transcribing' else 'extracting' end,
    transcription_attempts=transcription_attempts + (stage='transcribe')::integer,
    extraction_attempts=extraction_attempts + (stage='extract')::integer,
    lease_token=gen_random_uuid(), lease_actor=a.id, lease_expires_at=stamp+interval '40 seconds',
    retry_at=null,error_code=null
    where report_id=target returning * into job;
  return jsonb_build_object('status',job.status,'stage',job.stage,'token',job.lease_token,'revision',job.draft_revision);
end;
$$;

create function public.finish_report_ai(target uuid, token uuid, stage_name text, failure text, output jsonb, usage jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.reports; job public.report_ai; attempts integer;
begin
  select * into r from public.reports where id=target for update;
  if not found or r.confirmed_at is not null then raise sqlstate 'PT409'; end if;
  select * into job from public.report_ai where report_id=target;
  if not found or job.lease_token is null or job.lease_token is distinct from token
    or job.lease_expires_at <= clock_timestamp() or job.stage is distinct from stage_name then raise sqlstate 'PT409'; end if;
  if not exists (
    select 1 from public.profiles p
    join public.organisations o on o.id=p.organisation_id and o.active
    join public.sites s on s.organisation_id=o.id and s.id=r.site_id and s.active
    join public.projects j on j.organisation_id=o.id and j.id=s.project_id and j.status='active'
    where p.id=job.lease_actor and p.organisation_id=r.organisation_id and (p.role='supervisor' or p.role='worker' and p.id=r.author_id)
      and siteproof_private.eligible(o.id,s.id,p.id)
  ) then raise sqlstate 'PT404'; end if;
  if jsonb_typeof(usage) is distinct from 'object' or pg_column_size(usage)>4096 then raise sqlstate 'PT400'; end if;
  attempts := case when job.stage='transcribe' then job.transcription_attempts else job.extraction_attempts end;
  if failure is not null then
    update public.report_ai set status='failed', error_code=failure,
      retry_at=case when attempts<3 then clock_timestamp() + make_interval(secs => (2 ^ attempts) + random()) end
      where report_id=target;
  elsif job.stage='transcribe' then
    if jsonb_typeof(output) is distinct from 'string' or output #>> '{}' !~ '[^[:space:]]' then raise sqlstate 'PT400'; end if;
    update public.report_ai set stage='extract', status='extracting', transcript=output #>> '{}'
      where report_id=target;
  else
    if jsonb_typeof(output) is distinct from 'array' then raise sqlstate 'PT400'; end if;
    if jsonb_array_length(output)>5 or pg_column_size(output)>131072 then raise sqlstate 'PT400'; end if;
    update public.report_ai set status='ready', proposals=output where report_id=target;
  end if;
  update public.report_ai set lease_token=null,lease_actor=null,lease_expires_at=null,
    transcription_usage=case when stage_name='transcribe' then usage else transcription_usage end,
    extraction_usage=case when stage_name='extract' then usage else extraction_usage end
    where report_id=target returning * into job;
  return jsonb_build_object('status',job.status,'stage',job.stage,'revision',job.draft_revision,'retryAt',job.retry_at);
end;
$$;

alter table public.issues alter column location drop not null;

create function siteproof_private.validate_review_drafts(drafts jsonb) returns void
language plpgsql set search_path = '' as $$
declare draft jsonb;
begin
  if jsonb_typeof(drafts) is distinct from 'array' then raise sqlstate 'PT400'; end if;
  if jsonb_array_length(drafts) not between 1 and 20 then raise sqlstate 'PT400'; end if;
  for draft in select value from jsonb_array_elements(drafts) loop
    if jsonb_typeof(draft) is distinct from 'object' then raise sqlstate 'PT400'; end if;
    if (draft - array['title','description','location','category','priority']) <> '{}'::jsonb
      or jsonb_typeof(draft->'title') is distinct from 'string'
      or jsonb_typeof(draft->'description') is distinct from 'string'
      or coalesce(jsonb_typeof(draft->'location'),'missing') not in ('string','null')
      or coalesce(draft->>'title','') !~ '[^[:space:]]' or length(btrim(draft->>'title'))>160
      or coalesce(draft->>'description','') !~ '[^[:space:]]' or length(btrim(draft->>'description'))>4000
      or (draft->>'location' is not null and (draft->>'location' !~ '[^[:space:]]' or length(btrim(draft->>'location'))>160))
      or coalesce(draft->>'category','') not in ('quality_defect','material_shortage','incorrect_material','drawing_mismatch',
        'installation_issue','site_readiness','logistics','safety_concern','customer_request','other')
      or coalesce(draft->>'priority','') not in ('low','normal','high','urgent')
      then raise sqlstate 'PT400'; end if;
  end loop;
end;
$$;

create function public.save_report_drafts(target uuid, expected_revision integer, drafts jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record; r public.reports; job public.report_ai;
begin
  select * into a from siteproof_private.actor();
  select * into r from public.reports where id=target and organisation_id=a.organisation_id for update;
  if not found or not siteproof_private.report_visible(target) then raise sqlstate 'PT404'; end if;
  if a.role <> 'supervisor' and r.author_id <> a.id then raise sqlstate 'PT403'; end if;
  if r.confirmed_at is not null then raise sqlstate 'PT409'; end if;
  perform siteproof_private.validate_review_drafts(drafts);
  perform siteproof_private.init_report_ai(r);
  select * into job from public.report_ai where report_id=target;
  if expected_revision is distinct from job.draft_revision then raise sqlstate 'PT409'; end if;
  if job.review_drafts is distinct from drafts then
    update public.report_ai set draft_revision=draft_revision+1, review_drafts=drafts where report_id=target returning * into job;
  end if;
  return jsonb_build_object('revision',job.draft_revision);
end;
$$;

create or replace function public.confirm_manual_report(target uuid, expected_revision integer, drafts jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record; r public.reports; i public.issues; draft jsonb; pos integer:=0;
begin
  select * into a from siteproof_private.actor();
  select * into r from public.reports where id=target and organisation_id=a.organisation_id for update;
  if not found or not siteproof_private.report_visible(target) then raise sqlstate 'PT404'; end if;
  if a.role <> 'supervisor' then raise sqlstate 'PT403'; end if;
  if r.confirmation is not null then
    if r.confirmation <> drafts then raise sqlstate 'PT409'; end if;
  else
    if expected_revision is distinct from coalesce((select draft_revision from public.report_ai where report_id=target),0)
      then raise sqlstate 'PT409'; end if;
    perform siteproof_private.validate_review_drafts(drafts);
    for draft in select value from jsonb_array_elements(drafts) loop
      pos:=pos+1;
      insert into public.issues(organisation_id,site_id,report_id,ordinal,title,description,location,category,priority,status,reported_at)
      values(r.organisation_id,r.site_id,r.id,pos,btrim(draft->>'title'),btrim(draft->>'description'),
        btrim(draft->>'location'),draft->>'category',draft->>'priority','reviewed',r.finalised_at) returning * into i;
      insert into public.issue_events(organisation_id,issue_id,version,actor_id,happened_at,from_status,to_status,work_cycle)
      values(i.organisation_id,i.id,1,r.author_id,r.finalised_at,null,'reported',1),
            (i.organisation_id,i.id,2,a.id,now(),'reported','reviewed',1);
    end loop;
    perform siteproof_private.init_report_ai(r);
    update public.report_ai set status='skipped', lease_token=null,lease_actor=null,lease_expires_at=null,retry_at=null
      where report_id=target and status not in ('ready','skipped');
    update public.reports set confirmed_at=now(),confirmed_by=a.id,confirmation=drafts where id=r.id;
  end if;
  return (select jsonb_agg(jsonb_build_object('id',id,'status',status) order by ordinal) from public.issues where report_id=target);
end;
$$;

revoke all on function siteproof_private.init_report_ai(public.reports),siteproof_private.validate_review_drafts(jsonb)
  from public,anon,authenticated,service_role;
revoke all on function public.claim_report_ai(uuid),public.save_report_drafts(uuid,integer,jsonb),
  public.finish_report_ai(uuid,uuid,text,text,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.claim_report_ai(uuid),public.save_report_drafts(uuid,integer,jsonb) to authenticated;
grant execute on function public.finish_report_ai(uuid,uuid,text,text,jsonb,jsonb) to service_role;

commit;
