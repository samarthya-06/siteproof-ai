set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000001';
select public.finalise_text_report((public.reserve_text_report(
  '50000000-0000-4000-8000-000000000050','30000000-0000-4000-8000-000000000001',now(),'Synthetic missing clamps'
)->>'reportId')::uuid)->>'reportId';
