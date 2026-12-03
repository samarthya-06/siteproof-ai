set role authenticated;
set request.jwt.claim.sub='40000000-0000-4000-8000-000000000002';
select public.confirm_manual_report((select id from public.reports),0,
 '[{"title":"Clamps","description":"Two missing","location":"Level 3","category":"material_shortage","priority":"normal"},
 {"title":"Drawing","description":"Wrong drawing","location":"Level 3","category":"drawing_mismatch","priority":"high"}]');
