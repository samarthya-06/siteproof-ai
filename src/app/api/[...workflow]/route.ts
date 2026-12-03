import {createClient} from '@supabase/supabase-js'
import {NextResponse} from 'next/server'
import {z} from 'zod'
import {getAccess} from '@/lib/supabase/access'
import {supabaseConfig} from '@/lib/supabase/config'
import {confirmationInput, issueAction, listInput, reportInput, statuses, priorities} from '@/lib/workflow/domain'
import {listIssues, listReports, readIssue, readReport, result, WorkflowError} from '@/lib/workflow/data'
import {boundedBody, validatePhoto} from '@/lib/workflow/photo'

type Context = {params: Promise<{workflow: string[]}>}
const headers = {'Cache-Control': 'private, no-store'}
const json = (data: unknown) => NextResponse.json(data, {headers})
function storage() {
  const config = supabaseConfig()
  const secret = process.env.SITEPROOF_EVIDENCE_STORAGE_KEY
  if (!config || !secret) throw new WorkflowError(503)
  return createClient(config.url, secret, {auth: {persistSession: false, autoRefreshToken: false}}).storage.from('resolution-evidence')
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
    if (profile.role === 'admin') throw new WorkflowError(404)
    const id = rawId === undefined ? undefined : z.uuid().parse(rawId)
    if (kind === 'reports') {
      if (method === 'GET' && segments.length === 1) return json(await listReports(access, listInput.parse(Object.fromEntries(new URL(request.url).searchParams))))
      if (method === 'GET' && id && segments.length === 2) return json(await readReport(access, id))
      if (method === 'POST' && segments.length === 1) {
        const input = reportInput.parse(await body(request))
        return json(result(await client.rpc('reserve_text_report', {client_id: input.clientReportId, site: input.siteId, captured: input.capturedAt, body: input.notes})))
      }
      if (method === 'POST' && id && segments.length === 3 && operation === 'finalise') {
        return json(result(await client.rpc('finalise_text_report', {target: id})))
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
        const attachment = z.uuid().parse(rawAttachment)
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
      const media = result(await client.from('issue_attachments').select('issue_id').eq('id', id).eq('ready', true).maybeSingle())
      if (!media) throw new WorkflowError(404)
      const signed = await storage().createSignedUrl(media.issue_id + '/' + id, 60)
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
