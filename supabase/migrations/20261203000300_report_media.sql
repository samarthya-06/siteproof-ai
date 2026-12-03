begin;

alter table public.reports alter column notes drop not null;
alter table public.reports add column media_manifest jsonb not null default '[]';
alter table public.reports add constraint report_has_content check (notes is not null or media_manifest <> '[]');

create table public.report_media (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  site_id uuid not null,
  report_id uuid not null,
  client_media_id uuid not null,
  kind text not null check (kind in ('photo','voice')),
  mime text not null,
  byte_size integer not null check (byte_size between 1 and 3145728),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  duration_ms integer check (duration_ms between 1 and 30000),
  ready boolean not null default false,
  created_at timestamptz not null default now(),
  unique (report_id,client_media_id),
  foreign key (organisation_id,site_id,report_id) references public.reports(organisation_id,site_id,id),
  check ((kind='photo' and mime in ('image/jpeg','image/png') and duration_ms is null)
      or (kind='voice' and mime='audio/wav' and (not ready or duration_ms is not null)))
);
create unique index one_report_voice on public.report_media(report_id) where kind='voice';
alter table public.report_media enable row level security;
revoke all on public.report_media from public,anon,authenticated;
grant select (id,report_id,kind,mime,byte_size,sha256,duration_ms,ready,created_at) on public.report_media to authenticated;
create policy report_media_read on public.report_media for select to authenticated
  using (ready and siteproof_private.report_visible(report_id));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('report-evidence','report-evidence',false,3145728,array['image/jpeg','image/png','audio/wav']);
create policy report_objects_private on storage.objects as restrictive for all
  to anon,authenticated using (bucket_id <> 'report-evidence') with check (bucket_id <> 'report-evidence');

create function public.reserve_report(client_id uuid, site uuid, captured timestamptz, body text, manifest jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; r public.reports; frozen jsonb; note text:=nullif(btrim(body),'');
begin
  select * into a from siteproof_private.actor();
  if a.id is null or a.role<>'worker' then raise sqlstate 'PT403'; end if;
  if not siteproof_private.can_read_site(a.organisation_id,site) then raise sqlstate 'PT404'; end if;
  if client_id is null or captured is null or not isfinite(captured) or length(note)>4000
    or jsonb_typeof(manifest) is distinct from 'array' then raise sqlstate 'PT400'; end if;
  if jsonb_array_length(manifest)>3 or (note is null and manifest='[]')
    or (note is not null and note !~ '[^[:space:]]') then raise sqlstate 'PT400'; end if;
  if (select count(*) from jsonb_array_elements(manifest) m where m->>'kind'='photo')>2
    or (select count(*) from jsonb_array_elements(manifest) m where m->>'kind'='voice')>1
    or (select count(distinct (m->>'clientMediaId')::uuid) from jsonb_array_elements(manifest) m)<>jsonb_array_length(manifest)
    then raise sqlstate 'PT400'; end if;
  select coalesce(jsonb_agg(to_jsonb(m) order by m."clientMediaId"),'[]') into frozen
    from jsonb_to_recordset(manifest) as m("clientMediaId" uuid,kind text,mime text,size integer,sha256 text);

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a.id::text,0));
  select * into r from public.reports where organisation_id=a.organisation_id and author_id=a.id and client_report_id=client_id;
  if found then
    if (r.site_id,r.captured_at,r.notes,r.media_manifest) is distinct from (site,captured,note,frozen) then raise sqlstate 'PT409'; end if;
  else
    if (select count(*) from public.reports where organisation_id=a.organisation_id and author_id=a.id and created_at>now()-interval '1 hour')>=60 then raise sqlstate 'PT429'; end if;
    insert into public.reports(organisation_id,site_id,author_id,client_report_id,captured_at,notes,media_manifest)
      values(a.organisation_id,site,a.id,client_id,captured,note,frozen) returning * into r;
    insert into public.report_media(organisation_id,site_id,report_id,client_media_id,kind,mime,byte_size,sha256)
      select r.organisation_id,r.site_id,r.id,m."clientMediaId",m.kind,m.mime,m.size,m.sha256
      from jsonb_to_recordset(frozen) as m("clientMediaId" uuid,kind text,mime text,size integer,sha256 text);
  end if;
  return jsonb_build_object('reportId',r.id,'receiptState',case when r.finalised_at is null then 'pending' else 'finalised' end,
    'uploadedMediaIds',coalesce((select jsonb_agg(client_media_id order by client_media_id) from public.report_media where report_id=r.id and ready),'[]'));
end;
$$;

create or replace function public.reserve_text_report(client_id uuid, site uuid, captured timestamptz, body text) returns jsonb
language sql security definer set search_path='' as $$
  select public.reserve_report(client_id,site,captured,body,'[]'::jsonb);
$$;

create function public.report_upload_slot(target uuid, media_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; m public.report_media;
begin
  select * into a from siteproof_private.actor();
  if a.id is null or a.role<>'worker' then raise sqlstate 'PT403'; end if;
  select slot.* into m from public.report_media slot join public.reports r
    on (r.organisation_id,r.site_id,r.id)=(slot.organisation_id,slot.site_id,slot.report_id)
    where slot.report_id=target and slot.client_media_id=media_id and r.organisation_id=a.organisation_id and r.author_id=a.id;
  if not found or not siteproof_private.can_read_site(m.organisation_id,m.site_id) then raise sqlstate 'PT404'; end if;
  return jsonb_build_object('id',m.id,'mime',m.mime,'kind',m.kind,'size',m.byte_size,'sha256',m.sha256,'ready',m.ready);
end;
$$;

create function public.finish_report_media(target uuid, media_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare slot jsonb; m public.report_media; duration integer; proof jsonb;
begin
  perform 1 from public.reports r join siteproof_private.actor() a
    on a.organisation_id=r.organisation_id and a.id=r.author_id where r.id=target for update of r;
  slot:=public.report_upload_slot(target,media_id);
  select * into m from public.report_media where id=(slot->>'id')::uuid;
  if not m.ready then
    select o.user_metadata into proof from storage.objects o where o.bucket_id='report-evidence'
      and o.name=target::text||'/'||m.id::text and o.metadata->>'mimetype'=m.mime
      and o.metadata->>'size'=m.byte_size::text and o.user_metadata->>'sha256'=m.sha256;
    if not found then raise sqlstate 'PT409'; end if;
    if m.kind='voice' then
      duration:=(proof->>'durationMs')::integer;
      if duration is null or duration not between 1 and 30000 then raise sqlstate 'PT409'; end if;
    end if;
    update public.report_media set ready=true,duration_ms=duration where id=m.id;
  end if;
  return jsonb_build_object('id',m.id,'ready',true);
end;
$$;

create or replace function public.finalise_text_report(target uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a record; r public.reports;
begin
  select * into a from siteproof_private.actor();
  select * into r from public.reports where id=target and organisation_id=a.organisation_id and author_id=a.id for update;
  if not found or not siteproof_private.can_read_site(r.organisation_id,r.site_id) then raise sqlstate 'PT404'; end if;
  if a.role<>'worker' then raise sqlstate 'PT403'; end if;
  if r.finalised_at is null then
    if exists(select 1 from public.report_media where report_id=r.id and not ready) then raise sqlstate 'PT409'; end if;
    update public.reports set finalised_at=now() where id=r.id returning * into r;
  end if;
  return jsonb_build_object('reportId',r.id,'finalisedAt',r.finalised_at);
end;
$$;

revoke all on function public.reserve_report(uuid,uuid,timestamptz,text,jsonb), public.report_upload_slot(uuid,uuid),
  public.finish_report_media(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_report(uuid,uuid,timestamptz,text,jsonb), public.report_upload_slot(uuid,uuid),
  public.finish_report_media(uuid,uuid) to authenticated;
commit;
