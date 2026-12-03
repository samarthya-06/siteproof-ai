set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
select set_config('workflow.media_manifest',jsonb_build_array(
  jsonb_build_object('clientMediaId','70000000-0000-4000-8000-000000000001','kind','voice','mime','audio/wav','size',32044,'sha256',repeat('a',64))
)::text,false);
select set_config('workflow.media_report',public.reserve_report(
 '50000000-0000-4000-8000-000000000010','30000000-0000-4000-8000-000000000001','2026-12-03T10:00:00Z',
 null,current_setting('workflow.media_manifest')::jsonb)->>'reportId',false);
select set_config('workflow.media_id',public.report_upload_slot(
 current_setting('workflow.media_report')::uuid,'70000000-0000-4000-8000-000000000001')->>'id',false);

do $$
declare target uuid:=current_setting('workflow.media_report')::uuid;
begin
  begin perform public.finalise_text_report(target); raise exception 'Premature finalisation succeeded';
    exception when sqlstate 'PT409' then null; end;
  begin perform public.finish_report_media(target,'70000000-0000-4000-8000-000000000001'); raise exception 'Missing object accepted';
    exception when sqlstate 'PT409' then null; end;
  begin
    perform public.reserve_report('50000000-0000-4000-8000-000000000010','30000000-0000-4000-8000-000000000001',
    '2026-12-03T10:00:00Z','changed',current_setting('workflow.media_manifest')::jsonb);
    raise exception 'Frozen manifest changed';
    exception when sqlstate 'PT409' then null; end;
  begin insert into storage.objects(bucket_id,name,metadata) values ('report-evidence','forged','{}');
    raise exception 'Direct object insert succeeded';
    exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Simulate an interrupted upload whose object was stored but whose completion call never arrived.
insert into storage.objects(bucket_id,name,metadata,user_metadata) values (
  'report-evidence',current_setting('workflow.media_report')||'/'||current_setting('workflow.media_id'),
  '{"mimetype":"audio/wav","size":32044}',jsonb_build_object('sha256',repeat('a',64),'durationMs',1000)
);

set role authenticated;
do $$
declare target uuid:=current_setting('workflow.media_report')::uuid; confirmed jsonb; retry jsonb; reserved jsonb;
begin
  if exists(select id from public.report_media) or exists(select 1 from storage.objects where bucket_id='report-evidence') then
    raise exception 'Pending or direct evidence access succeeded'; end if;
  confirmed:=public.finish_report_media(target,'70000000-0000-4000-8000-000000000001');
  retry:=public.finish_report_media(target,'70000000-0000-4000-8000-000000000001');
  if confirmed is distinct from retry then raise exception 'Duplicate upload changed evidence receipt'; end if;
  reserved:=public.reserve_report('50000000-0000-4000-8000-000000000010','30000000-0000-4000-8000-000000000001',
    '2026-12-03T10:00:00Z',null,current_setting('workflow.media_manifest')::jsonb);
  if reserved->>'reportId'<>target::text or reserved->'uploadedMediaIds'<>'["70000000-0000-4000-8000-000000000001"]'::jsonb then
    raise exception 'Retry lost uploaded slot'; end if;
  if exists(select id from public.report_media) then raise exception 'Ready evidence leaked before finalisation'; end if;
  confirmed:=public.finalise_text_report(target);
  retry:=public.finalise_text_report(target);
  if confirmed is distinct from retry then raise exception 'Final receipt changed'; end if;
end $$;

set request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
do $$
begin
  if not exists(select id from public.report_media where id=current_setting('workflow.media_id')::uuid and duration_ms=1000) then
    raise exception 'Supervisor could not read validated metadata'; end if;
  begin
    perform public.report_upload_slot(current_setting('workflow.media_report')::uuid,'70000000-0000-4000-8000-000000000001');
    raise exception 'Supervisor could upload evidence';
    exception when sqlstate 'PT403' then null; end;
end $$;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000007';
do $$
begin
  if exists(select id from public.report_media) then raise exception 'Cross-org evidence read succeeded'; end if;
  begin
    perform public.report_upload_slot(current_setting('workflow.media_report')::uuid,'70000000-0000-4000-8000-000000000001');
    raise exception 'Cross-org slot read succeeded';
    exception when sqlstate 'PT404' then null; end;
end $$;
reset role;
update public.site_members set active=false where profile_id='40000000-0000-4000-8000-000000000001';
set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
do $$
begin
  if exists(select id from public.report_media) then raise exception 'Revoked employee could read evidence'; end if;
  begin
    perform public.finish_report_media(current_setting('workflow.media_report')::uuid,'70000000-0000-4000-8000-000000000001');
    raise exception 'Revoked employee could complete upload';
    exception when sqlstate 'PT404' then null; end;
end $$;
