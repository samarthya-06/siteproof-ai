import {z} from 'zod'

export const priorities = ['low', 'normal', 'high', 'urgent'] as const
export const categories = ['quality_defect', 'material_shortage', 'incorrect_material', 'drawing_mismatch', 'installation_issue', 'site_readiness', 'logistics', 'safety_concern', 'customer_request', 'other'] as const
export const statuses = ['reviewed', 'assigned', 'in_progress', 'resolved', 'verified', 'closed'] as const

const id = z.uuid()
const text = (max: number) => z.string().trim().min(1).max(max)
export const maxReportMediaBytes = 3 * 1024 * 1024
const mediaFields = {clientMediaId: id, size: z.number().int().positive().max(maxReportMediaBytes), sha256: z.string().regex(/^[0-9a-f]{64}$/)}
export const reportMediaInput = z.discriminatedUnion('kind', [
  z.object({...mediaFields, kind: z.literal('photo'), mime: z.enum(['image/jpeg', 'image/png'])}).strict(),
  z.object({...mediaFields, kind: z.literal('voice'), mime: z.literal('audio/wav')}).strict(),
])
export type ReportMediaInput = z.infer<typeof reportMediaInput>
export const reportInput = z.object({
  clientReportId: id, siteId: id, capturedAt: z.iso.datetime({offset: true}),
  notes: z.string().trim().max(4000).optional(), media: z.array(reportMediaInput).max(3),
}).strict().refine(({notes, media}) =>
  Boolean(notes || media.length)
  && new Set(media.map(item => item.clientMediaId.toLowerCase())).size === media.length
  && media.filter(item => item.kind === 'photo').length <= 2
  && media.filter(item => item.kind === 'voice').length <= 1)
export const reviewDraft = z.object({
  title: text(160), description: text(4000), location: text(160).nullable(),
  category: z.enum(categories), priority: z.enum(priorities),
}).strict()
export const confirmationInput = z.object({expectedRevision: z.number().int().min(0).max(2_147_483_647), drafts: z.array(reviewDraft).min(1).max(20)}).strict()
export type ReviewDraft = z.infer<typeof reviewDraft>
const version = z.number().int().min(2).max(2_147_483_647)
export const issueAction = z.discriminatedUnion('action', [
  z.object({action: z.literal('assign'), expectedVersion: version, assigneeId: id, departmentId: id, dueAt: z.iso.datetime({offset: true}),
    priority: z.enum(priorities), blocksInstallation: z.boolean(), reason: text(1000).optional()}).strict(),
  z.object({action: z.enum(['start', 'verify', 'close']), expectedVersion: version}).strict(),
  z.object({action: z.literal('resolve'), expectedVersion: version, notes: text(4000), evidenceIds: z.array(id).min(1).max(5)}).strict(),
  z.object({action: z.literal('reopen'), expectedVersion: version, reason: text(1000)}).strict(),
])
export const listInput = z.object({after: id.optional(), siteId: id.optional(), projectId: id.optional(), status: z.string().optional()}).strict()

export type Report = {
  id: string; site_id: string; author_id: string; notes: string | null; finalised_at: string; confirmed_at: string | null
}
export type Issue = {
  id: string; report_id: string; title: string; description: string; location: string | null; site_id: string
  category: typeof categories[number]; status: typeof statuses[number]; priority: typeof priorities[number]
  assignee_id: string | null; department_id: string | null; due_at: string | null
  blocks_installation: boolean; version: number; work_cycle: number
}
export type IssueEvent = {
  version: number; from_status: string | null; to_status: string; reason: string | null
  details: {notes?: string}; happened_at: string
}
export type Attachment = {id: string; work_cycle: number; resolution_version: number | null}


export function groupResolutionPhotos(evidence: Attachment[], workCycle: number) {
  return {
    current: evidence.filter(photo => photo.resolution_version !== null && photo.work_cycle === workCycle),
    historical: evidence.filter(photo => photo.resolution_version !== null && photo.work_cycle !== workCycle),
    unlinked: evidence.filter(photo => photo.resolution_version === null),
  }
}

export function deadlineInputValue(dueAt: string | null) {
  if (!dueAt) return ''
  const deadline = new Date(dueAt)
  return new Date(deadline.getTime() - deadline.getTimezoneOffset() * 60_000).toISOString().slice(0, -1)
}

export type ReportEvidence = {
  id: string; kind: 'photo' | 'voice'; mime: string; byte_size: number; sha256: string; duration_ms: number | null
}
