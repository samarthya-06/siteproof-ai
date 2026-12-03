set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
select public.reserve_text_report('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','2026-12-03T10:00:00Z','Missing clamps and a drawing mismatch')->>'reportId' as report \gset
do $$
begin
  if exists(select id from public.reports) then raise exception 'Pending report is visible'; end if;
  begin
    perform public.reserve_text_report('50000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',now(),'Wrong site');
    raise exception 'Cross-site report accepted';
  exception when sqlstate 'PT404' then null; end;
  begin
    perform public.reserve_text_report('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','2026-12-03T10:00:00Z','Changed report');
    raise exception 'Changed manifest accepted';
  exception when sqlstate 'PT409' then null; end;
end $$;
select public.finalise_text_report(:'report');
select public.finalise_text_report(:'report');
select set_config('workflow.report',:'report',false);
do $$
declare reply jsonb;
begin
  reply:=public.reserve_text_report('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','2026-12-03T10:00:00Z','Missing clamps and a drawing mismatch');
  if reply->>'reportId'<>current_setting('workflow.report') or reply->>'receiptState'<>'finalised'
    or (select count(id) from public.reports)<>1 then raise exception 'Report replay failed'; end if;
  begin
    perform public.confirm_manual_report(current_setting('workflow.report')::uuid,0,'[]');
    raise exception 'Worker confirmed report';
  exception when sqlstate 'PT403' then null; end;
end $$;
