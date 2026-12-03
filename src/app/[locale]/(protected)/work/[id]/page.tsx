import {getFormatter, getTranslations} from 'next-intl/server'
import {notFound} from 'next/navigation'
import {z} from 'zod'
import {AssignmentDeadline, EvidenceButton, WorkflowForm} from '@/components/workflow/form'
import {field} from '@/components/workflow/fields'
import {requireEmployee} from '@/lib/supabase/access'
import {readIssue, result, WorkflowError} from '@/lib/workflow/data'
import {groupResolutionPhotos, priorities} from '@/lib/workflow/domain'

const optionsSchema = z.object({
  employees: z.array(z.object({id: z.uuid(), name: z.string()})),
  departments: z.array(z.object({id: z.uuid(), name: z.string()})),
})

export default async function IssueDetail({params}: {params: Promise<{id: string}>}) {
  const access = await requireEmployee()
  const {id} = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const {issue, events, evidence} = await readIssue(access, id).catch(error => {
    if (error instanceof WorkflowError && error.status === 404) notFound()
    throw error
  })
  const [t, format] = await Promise.all([getTranslations(), getFormatter()])
  const assignee = issue.assignee_id === access.profile.id
  const photos = groupResolutionPhotos(evidence, issue.work_cycle)
  const supervisor = access.profile.role === 'supervisor'
  const options = access.profile.role === 'operations' && ['reviewed','assigned','in_progress'].includes(issue.status)
    ? optionsSchema.parse(result(await access.client.rpc('issue_assignment_options', {target: id}))) : null

  return (
    <article className="max-w-xl space-y-5">
      <h1 className="break-words text-2xl font-semibold">{issue.title}</h1>
      <p>{t('status.' + issue.status)} · {t('priority.' + issue.priority)} · {t('category.' + issue.category)}</p>
      <p>{t('workflow.location')} · {issue.location ?? t('ai.unknown')}</p>
      {issue.due_at && <p>{t('workflow.deadline')} · {format.dateTime(new Date(issue.due_at), {dateStyle: 'medium', timeStyle: 'short'})}</p>}
      <p className="whitespace-pre-wrap break-words border border-line bg-surface p-4">{issue.description}</p>
      {issue.category === 'safety_concern' && <p className="border-l-4 border-amber-600 bg-amber-50 p-3">{t('workflow.safety')}</p>}
      {options && <WorkflowForm mode="assign" id={id} version={issue.version} label={t('workflow.assign')}>
        <label className="block">{t('workflow.assignee')}<select className={field} name="assigneeId" required defaultValue={issue.assignee_id ?? ''}>
          <option value="" disabled>{t('workflow.choose')}</option>
          {options.employees.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select></label>
        <label className="block">{t('workflow.department')}<select className={field} name="departmentId" required defaultValue={issue.department_id ?? ''}>
          <option value="" disabled>{t('workflow.choose')}</option>
          {options.departments.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select></label>
        <label className="block">{t('workflow.deadline')}<AssignmentDeadline dueAt={issue.due_at} /></label>
        <label className="block">{t('workflow.priority')}<select name="priority" className={field} defaultValue={issue.priority}>
          {priorities.map(priority => <option key={priority} value={priority}>{t('priority.' + priority)}</option>)}
        </select></label>
        <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="blocksInstallation" defaultChecked={issue.blocks_installation} />{t('workflow.blocking')}</label>
        {issue.status === 'in_progress' && <label className="block">{t('workflow.reassignmentReason')}<input name="reason" className={field} maxLength={1000} /></label>}
      </WorkflowForm>}
      {assignee && issue.status === 'assigned' && <WorkflowForm mode="start" id={id} version={issue.version} label={t('workflow.start')} />}
      {assignee && issue.status === 'in_progress' && <WorkflowForm mode="resolve" id={id} version={issue.version} label={t('workflow.resolve')}>
        <label className="block">{t('workflow.resolutionNotes')}<textarea required name="notes" maxLength={4000} className={field} /></label>
        <label className="block">{t('workflow.resolutionPhoto')}<input required type="file" name="photo" accept="image/jpeg,image/png" className={field} /></label>
      </WorkflowForm>}
      {supervisor && issue.status === 'resolved' && <WorkflowForm mode="verify" id={id} version={issue.version} label={t('workflow.verify')} />}
      {supervisor && issue.status === 'verified' && <WorkflowForm mode="close" id={id} version={issue.version} label={t('workflow.close')} />}
      {supervisor && ['resolved','verified','closed'].includes(issue.status) &&
        <WorkflowForm mode="reopen" id={id} version={issue.version} label={t('workflow.reopen')}>
          <label className="block">{t('workflow.reason')}<textarea required name="reason" maxLength={1000} className={field} /></label>
        </WorkflowForm>}
      {evidence.length > 0 && <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('workflow.evidence')}</h2>
        {(['current', 'historical', 'unlinked'] as const).map(group => photos[group].length > 0 && (
          <section key={group} aria-labelledby={'photos-' + group} className="space-y-2">
            <h3 id={'photos-' + group} className="font-semibold">{t('workflow.photos.' + group)}</h3>
            {photos[group].map(photo => <EvidenceButton key={photo.id} id={photo.id} />)}
          </section>
        ))}
      </section>}
      <section>
        <h2 className="text-lg font-semibold">{t('workflow.history')}</h2>
        <ol className="divide-y divide-line">{events.map(event => <li className="py-2" key={event.version}>
          <span className="font-semibold">{t('status.' + event.to_status)}</span> · {format.dateTime(new Date(event.happened_at), {dateStyle: 'medium', timeStyle: 'short'})}
          {event.reason && <p className="whitespace-pre-wrap break-words">{event.reason}</p>}
          {event.details.notes && <p className="whitespace-pre-wrap break-words">{event.details.notes}</p>}
        </li>)}</ol>
      </section>
    </article>
  )
}
