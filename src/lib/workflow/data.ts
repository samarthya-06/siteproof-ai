import type {ReportAI} from '@/lib/ai/schema'
import type {requireEmployee} from '@/lib/supabase/access'
import type {Attachment, Issue, IssueEvent, Report, ReportEvidence} from './domain'

export type Employee = Awaited<ReturnType<typeof requireEmployee>>
export const reportColumns = 'id,site_id,author_id,notes,finalised_at,confirmed_at'
export const issueColumns = 'id,report_id,title,description,location,site_id,category,status,priority,assignee_id,department_id,due_at,blocks_installation,version,work_cycle'

export class WorkflowError extends Error {
  constructor(readonly status: number) { super('Workflow request failed') }
}

export function result<T>(response: {data: T; error: {code?: string} | null}): T {
  if (response.error) {
    const code = response.error.code ?? ''
    const status = Number(code.slice(2))
    throw new WorkflowError(/^PT(400|403|404|409|429)$/.test(code) ? status : /^(22|23)/.test(code) ? 400 : 503)
  }
  return response.data
}

type Filters = {after?: string; siteId?: string; projectId?: string; status?: string; priority?: string}
const limit = 20

export async function listReports({client}: Employee, filters: Filters = {}) {
  let query = client.from('reports').select(reportColumns + (filters.projectId ? ',sites!inner(project_id)' : '')).order('id').limit(limit + 1)
  if (filters.after) query = query.gt('id', filters.after)
  if (filters.siteId) query = query.eq('site_id', filters.siteId)
  if (filters.projectId) query = query.eq('sites.project_id', filters.projectId)
  if (filters.status === 'reported') query = query.is('confirmed_at', null)
  else if (filters.status === 'reviewed') query = query.not('confirmed_at', 'is', null)
  else if (filters.status) throw new WorkflowError(400)
  const rows = result(await query.returns<Report[]>()) ?? []
  const page = rows.slice(0, limit)
  const states = page.length ? result(await client.from('report_ai').select('report_id,status')
    .in('report_id', page.map(report => report.id)).returns<{report_id: string; status: ReportAI['status']}[]>()) : []
  const statusByReport = new Map(states?.map(({report_id, status}) => [report_id, status]))
  return {
    reports: page.map(report => ({...report, aiStatus: statusByReport.get(report.id) ?? null})),
    nextCursor: rows.length > limit ? rows[limit - 1].id : null,
  }
}

export async function listIssues({client}: Employee, filters: Filters & {reportId?: string; assigneeId?: string} = {}) {
  let query = client.from('issues').select(issueColumns + (filters.projectId ? ',sites!inner(project_id)' : '')).order('id').limit(limit + 1)
  if (filters.after) query = query.gt('id', filters.after)
  if (filters.siteId) query = query.eq('site_id', filters.siteId)
  if (filters.projectId) query = query.eq('sites.project_id', filters.projectId)
  if (filters.status) query = query.eq('status', filters.status)
  if (filters.priority) query = query.eq('priority', filters.priority)
  if (filters.reportId) query = query.eq('report_id', filters.reportId)
  if (filters.assigneeId) query = query.eq('assignee_id', filters.assigneeId)
  const rows = result(await query.returns<Issue[]>()) ?? []
  return {issues: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].id : null}
}

export async function readReport(access: Employee, id: string) {
  const report = result(await access.client.from('reports').select(reportColumns).eq('id', id).maybeSingle().overrideTypes<Report | null, {merge: false}>())
  if (!report) throw new WorkflowError(404)
  const [{issues}, media, ai] = await Promise.all([
    listIssues(access, {reportId: id}),
    access.client.from('report_media').select('id,kind,mime,byte_size,sha256,duration_ms').eq('report_id', id).order('created_at').returns<ReportEvidence[]>(),
    access.client.from('report_ai').select('status,stage,transcription_attempts,extraction_attempts,lease_expires_at,retry_at,error_code,transcript,proposals,draft_revision,review_drafts,transcriptionModel:transcription_usage->>model,extractionModel:extraction_usage->>model')
      .eq('report_id', id).maybeSingle().overrideTypes<ReportAI | null, {merge: false}>(),
  ])
  return {report, issues, media: result(media) ?? [], ai: result(ai)}
}

export async function readIssue({client}: Employee, id: string) {
  const issue = result(await client.from('issues').select(issueColumns).eq('id', id).maybeSingle().overrideTypes<Issue | null, {merge: false}>())
  if (!issue) throw new WorkflowError(404)
  const [events, attachments] = await Promise.all([
    client.from('issue_events').select('version,from_status,to_status,reason,details,happened_at').eq('issue_id', id).order('version').returns<IssueEvent[]>(),
    client.from('issue_attachments').select('id,work_cycle,resolution_version').eq('issue_id', id).order('created_at').returns<Attachment[]>(),
  ])
  return {issue, events: result(events) ?? [], evidence: result(attachments) ?? []}
}
