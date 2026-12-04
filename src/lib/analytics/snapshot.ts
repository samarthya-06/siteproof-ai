import {z} from 'zod'
import {result, type Employee, WorkflowError} from '@/lib/workflow/data'

export const analyticsFilters = z.object({
  projectId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).strict().refine(({from, to}) => (from === undefined && to === undefined) ||
  (from !== undefined && to !== undefined && from <= to &&
    Date.parse(to) - Date.parse(from) <= 365 * 86_400_000), {message: 'Invalid date range'})

const count = z.number().int().nonnegative()
const project = z.object({id: z.uuid(), name: z.string()})
export const openStatuses = ['reviewed', 'assigned', 'in_progress', 'resolved', 'verified'] as const
const snapshot = z.object({
  asOf: z.iso.datetime({offset: true}), from: z.iso.date(), to: z.iso.date(),
  projects: z.array(project),
  workload: z.array(z.object({department: z.string().nullable(), count})),
  current: z.object({activeProjects: count, open: count, urgent: count, overdue: count, blocked: count}).optional(),
  completion: z.object({resolved: count, meanHours: z.number().nullable()}).optional(),
  breakdown: z.array(project.extend({open: count, reviewed: count, assigned: count, in_progress: count, resolved: count, verified: count})).optional(),
}).strict()

export async function readAnalytics({client}: Employee, filters: z.infer<typeof analyticsFilters>) {
  const payload = snapshot.safeParse(result(await client.rpc('dashboard_metrics', {
    project_filter: filters.projectId, date_from: filters.from, date_to: filters.to,
  })))
  if (!payload.success) throw new WorkflowError(503)
  return payload.data
}
