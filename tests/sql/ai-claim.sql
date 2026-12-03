set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
select public.claim_report_ai(:'target')->>'status';
