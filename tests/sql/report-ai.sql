select set_config('workflow.ai_report',:'target',false);
select set_config('workflow.ai_token',lease_token::text,false) from public.report_ai where report_id=:'target';
select set_config('workflow.ai_drafts','[{"title":"Clamps","description":"Check clamps","location":null,"category":"other","priority":"normal"}]',false);
set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000007';
do $$
declare target uuid:=current_setting('workflow.ai_report')::uuid;
begin
  if exists(select status from public.report_ai where report_id=target) then raise exception 'Cross-org AI disclosure'; end if;
  begin perform public.claim_report_ai(target); raise exception 'Cross-org claim';
    exception when sqlstate 'PT404' then null; end;
end $$;

set request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
do $$
declare target uuid:=current_setting('workflow.ai_report')::uuid;
begin
  begin perform public.claim_report_ai(target); raise exception 'Worker processed AI';
    exception when sqlstate 'PT403' then null; end;
  begin perform public.finish_report_ai(target,current_setting('workflow.ai_token')::uuid,'extract',null,'[]','{}');
    raise exception 'Worker forged provider output'; exception when insufficient_privilege then null; end;
  begin perform lease_token from public.report_ai where report_id=target;
    raise exception 'Lease token exposed'; exception when insufficient_privilege then null; end;
  if public.save_report_drafts(target,0,current_setting('workflow.ai_drafts')::jsonb)->>'revision'<>'1'
    then raise exception 'Human revision did not advance'; end if;
end $$;
reset role;

update public.report_ai set lease_expires_at=clock_timestamp()-interval '1 second' where report_id=:'target';
set role service_role;
do $$
begin
  begin perform public.finish_report_ai(current_setting('workflow.ai_report')::uuid,
    current_setting('workflow.ai_token')::uuid,'extract',null,'[]','{}');
    raise exception 'Expired AI result committed'; exception when sqlstate 'PT409' then null; end;
end $$;
reset role;

set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
select set_config('workflow.new_token',public.claim_report_ai(:'target')->>'token',false);
reset role;
set role service_role;
do $$
declare target uuid:=current_setting('workflow.ai_report')::uuid;
begin
  begin perform public.finish_report_ai(target,current_setting('workflow.ai_token')::uuid,'extract',null,'[]','{}');
    raise exception 'Previous lease result committed'; exception when sqlstate 'PT409' then null; end;
  begin perform public.finish_report_ai(target,current_setting('workflow.new_token')::uuid,'transcribe',null,'"Wrong stage"','{}');
    raise exception 'Cross-stage lease accepted'; exception when sqlstate 'PT409' then null; end;
  perform public.finish_report_ai(target,current_setting('workflow.new_token')::uuid,'extract','malformed',null,'{"requests":1}');
end $$;
reset role;

set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
do $$
declare target uuid:=current_setting('workflow.ai_report')::uuid;
begin
  if public.claim_report_ai(target)->>'retryAt' is null then raise exception 'Retry ignored backoff'; end if;
  if not exists(select status from public.report_ai where report_id=target and draft_revision=1 and status='failed'
    and error_code='malformed' and review_drafts=current_setting('workflow.ai_drafts')::jsonb)
    then raise exception 'Failure lost manual draft'; end if;
  begin perform public.confirm_manual_report(target,0,current_setting('workflow.ai_drafts')::jsonb);
    raise exception 'Stale confirmation accepted'; exception when sqlstate 'PT409' then null; end;
end $$;
reset role;
update public.report_ai set retry_at=null where report_id=:'target';

set role authenticated;
select set_config('workflow.final_token',public.claim_report_ai(:'target')->>'token',false);
reset role;
update public.site_members set active=false
  where profile_id='40000000-0000-4000-8000-000000000002' and site_id='30000000-0000-4000-8000-000000000001';
set role authenticated;
do $$
declare target uuid:=current_setting('workflow.ai_report')::uuid;
begin
  if exists(select status from public.report_ai where report_id=target) then raise exception 'Revoked AI read'; end if;
  begin perform public.claim_report_ai(target); raise exception 'Revoked AI claim';
    exception when sqlstate 'PT404' then null; end;
end $$;
reset role;
set role service_role;
do $$
begin
  begin perform public.finish_report_ai(current_setting('workflow.ai_report')::uuid,
    current_setting('workflow.final_token')::uuid,'extract',null,'[]','{}');
    raise exception 'Revoked supervisor result committed'; exception when sqlstate 'PT404' then null; end;
end $$;
reset role;
update public.site_members set active=true
  where profile_id='40000000-0000-4000-8000-000000000002' and site_id='30000000-0000-4000-8000-000000000001';
set role authenticated;
select public.confirm_manual_report(:'target',1,current_setting('workflow.ai_drafts')::jsonb);
do $$
declare target uuid:=current_setting('workflow.ai_report')::uuid;
begin
  if not exists(select status from public.report_ai where report_id=target and status='skipped' and lease_expires_at is null)
    then raise exception 'Confirmation left stale AI lease'; end if;
  begin perform public.save_report_drafts(target,1,current_setting('workflow.ai_drafts')::jsonb);
    raise exception 'Confirmed draft was edited'; exception when sqlstate 'PT409' then null; end;
end $$;
reset role;
set role service_role;
do $$
begin
  begin perform public.finish_report_ai(current_setting('workflow.ai_report')::uuid,
    current_setting('workflow.final_token')::uuid,'extract',null,'[]','{}');
    raise exception 'AI overwrote confirmed review'; exception when sqlstate 'PT409' then null; end;
end $$;
