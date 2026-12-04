import {NextResponse} from 'next/server'
import {z} from 'zod'
import {analyticsFilters, readAnalytics} from '@/lib/analytics/snapshot'
import {getAccess} from '@/lib/supabase/access'
import {evidenceClient} from '@/lib/supabase/evidence'
import {processReport} from '@/lib/ai/process'
import {confirmationInput, issueAction, listInput, reportInput, statuses, priorities} from '@/lib/workflow/domain'
import {listIssues, listReports, readIssue, readReport, result, WorkflowError} from '@/lib/workflow/data'
import {validateReportUpload} from '@/lib/media/report-upload'
import {boundedBody, validatePhoto} from '@/lib/workflow/photo'

export const maxDuration = 40

type Context = {params: Promise<{workflow: string[]}>}
const headers = {'Cache-Control': 'private, no-store'}
const json = (data: unknown) => NextResponse.json(data, {headers})
function storage(bucket = 'resolution-evidence') {
  return evidenceClient().storage.from(bucket)
}
async function body(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new WorkflowError(415)
  return JSON.parse((await boundedBody(request, 512 * 1024)).toString('utf8'))
}

async function handle(request: Request, context: Context) {
  try {
    const segments = (await context.params).workflow
    const [kind, rawId, operation, rawAttachment] = segments
    const method = request.method
    // Next can normalise the internal request hostname to localhost. Use the incoming authority.
    const origin = request.headers.get('origin')
    const authority = request.headers.get('host')
    if (method !== 'GET' && (!authority || origin !== new URL(request.url).protocol + '//' + authority)) throw new WorkflowError(403)
    const access = await getAccess()
    if (access.status !== 'active') throw new WorkflowError(access.status === 'unauthenticated' ? 401 : access.status === 'inactive' ? 403 : 503)
    const {client, profile} = access
    if (kind === 'analytics' && method === 'GET' && segments.length === 1) {
      return json(await readAnalytics(access, analyticsFilters.parse(Object.fromEntries(new URL(request.url).searchParams))))
    }
    if (profile.role === 'admin') throw new WorkflowError(404)
    const id = rawId === undefined ? undefined : z.uuid().parse(rawId).toLowerCase()
    if (kind === 'reports') {
      if (method === 'GET' && segments.length === 1) return json(await listReports(access, listInput.parse(Object.fromEntries(new URL(request.url).searchParams))))
      if (method === 'GET' && id && segments.length === 2) return json(await readReport(access, id))
      if (method === 'POST' && segments.length === 1) {
        const input = reportInput.parse(await body(request))
        return json(result(await client.rpc('reserve_report', {client_id: input.clientReportId, site: input.siteId, captured: input.capturedAt, body: input.notes ?? null, manifest: input.media})))
      }
      if (method === 'PUT' && id && segments.length === 4 && operation === 'media') {
        const mediaId = z.uuid().parse(rawAttachment).toLowerCase()
        const slot = result(await client.rpc('report_upload_slot', {target: id, media_id: mediaId}))
        const {raw, metadata} = await validateReportUpload(request, slot)
        if (slot.ready) return json({id: slot.id, ready: true})
        const upload = await storage('report-evidence').upload(id + '/' + slot.id, raw, {
          contentType: slot.mime, cacheControl: '0', upsert: false, metadata,
        })
        const completion = await client.rpc('finish_report_media', {target: id, media_id: mediaId})
        if (upload.error && completion.error?.code === 'PT409') throw new WorkflowError(503)
        return json(result(completion))
      }
      if (method === 'POST' && id && segments.length === 3 && operation === 'finalise') {
        return json(result(await client.rpc('finalise_text_report', {target: id})))
      }
      if (method === 'POST' && id && segments.length === 3 && operation === 'ai') {
        return json(await processReport(access, id))
      }
      if (method === 'PATCH' && id && segments.length === 3 && operation === 'drafts') {
        const input = confirmationInput.parse(await body(request))
        return json(result(await client.rpc('save_report_drafts', {target: id, expected_revision: input.expectedRevision, drafts: input.drafts})))
      }
      if (method === 'POST' && id && segments.length === 3 && operation === 'confirm') {
        const input = confirmationInput.parse(await body(request))
        return json({issues: result(await client.rpc('confirm_manual_report', {target: id, expected_revision: input.expectedRevision, drafts: input.drafts}))})
      }
    }
    if (kind === 'issues') {
      if (method === 'GET' && segments.length === 1) {
        const filters = listInput.extend({status: z.enum(statuses).optional(), priority: z.enum(priorities).optional()}).parse(Object.fromEntries(new URL(request.url).searchParams))
        return json(await listIssues(access, filters))
      }
      if (method === 'GET' && id && segments.length === 2) return json(await readIssue(access, id))
      if (method === 'POST' && id && segments.length === 3 && operation === 'actions') {
        const {expectedVersion, ...change} = issueAction.parse(await body(request))
        return json(result(await client.rpc('change_issue', {target: id, expected_version: expectedVersion, change})))
      }
      if (method === 'PUT' && id && segments.length === 4 && operation === 'attachments') {
        const attachment = z.uuid().parse(rawAttachment).toLowerCase()
        const visible = result(await client.from('issues').select('assignee_id').eq('id', id).maybeSingle())
        if (!visible) throw new WorkflowError(404)
        if (visible.assignee_id !== profile.id) throw new WorkflowError(403)
        const bucket = storage()
        const {photo, digest} = await validatePhoto(request)
        const slot = result(await client.rpc('reserve_resolution_photo', {target: id, attachment, digest, bytes: photo.length}))
        if (slot.ready) return json(slot)
        const upload = await bucket.upload(id + '/' + attachment, photo, {contentType: 'image/jpeg', cacheControl: '0', upsert: false})
        const completion = await client.rpc('finish_resolution_photo', {target: id, attachment})
        if (upload.error && completion.error?.code === 'PT409') throw new WorkflowError(503)
        return json(result(completion))
      }
    }
    if (kind === 'media' && id && segments.length === 3 && operation === 'access' && method === 'GET') {
      const source = new URL(request.url).searchParams.get('source')
      const media = source === 'report' ? null : result(await client.from('issue_attachments').select('issue_id').eq('id', id).eq('ready', true).maybeSingle())
      const reportMedia = media ? null : result(await client.from('report_media').select('report_id').eq('id', id).maybeSingle())
      const parent = media?.issue_id ?? reportMedia?.report_id
      if (!parent) throw new WorkflowError(404)
      const signed = await storage(media ? 'resolution-evidence' : 'report-evidence').createSignedUrl(parent + '/' + id, 60)
      if (signed.error || !signed.data) throw new WorkflowError(503)
      return json({url: signed.data.signedUrl, expiresIn: 60})
    }
    throw new WorkflowError(404)
  } catch (error) {
    const status = error instanceof WorkflowError ? error.status : error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 503
    const code: Record<number, string> = {400: 'invalid', 401: 'authentication', 403: 'forbidden', 404: 'missing', 409: 'conflict', 413: 'tooLarge', 415: 'badPhoto', 429: 'tryLater', 503: 'unavailable'}
    return NextResponse.json({code: code[status], requestId: crypto.randomUUID()}, {status, headers})
  }
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
