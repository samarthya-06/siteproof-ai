import {getTranslations} from 'next-intl/server'
import {notFound} from 'next/navigation'
import {z} from 'zod'
import {Link} from '@/i18n/navigation'
import {Button} from '@/components/ui/button'
import {field} from '@/components/workflow/fields'
import {readSites, requireEmployee} from '@/lib/supabase/access'
import {listIssues} from '@/lib/workflow/data'
import {listInput, priorities, statuses} from '@/lib/workflow/domain'

export default async function Work({searchParams}: {searchParams: Promise<Record<string, string | undefined>>}) {
  const access = await requireEmployee()
  if (access.profile.role === 'admin') notFound()
  const raw = Object.fromEntries(Object.entries(await searchParams).filter(([, value]) => value))
  const filters = listInput.extend({status: z.enum(statuses).optional(), priority: z.enum(priorities).optional()}).safeParse(raw)
  if (!filters.success) notFound()
  const [t, sites, {issues, nextCursor}] = await Promise.all([
    getTranslations(), readSites(access), listIssues(access, {...filters.data, assigneeId: access.profile.role === 'worker' ? access.profile.id : undefined}),
  ])
  const projects = new Map(sites.map(site => [site.project.id, site.project.name]))
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">{t(access.profile.role === 'worker' ? 'work.title' : 'workflow.issues')}</h1>
      <form className="grid items-end gap-2 sm:grid-cols-3">
        <label>{t('workflow.project')}<select name="projectId" className={field} defaultValue={filters.data.projectId ?? ''}>
          <option value="">{t('workflow.all')}</option>
          {[...projects].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>{t('access.sites')}<select name="siteId" className={field} defaultValue={filters.data.siteId ?? ''}>
          <option value="">{t('workflow.all')}</option>
          {sites.map(site => <option key={site.id} value={site.id}>{site.label}</option>)}
        </select></label>
        <label>{t('workflow.status')}<select name="status" className={field} defaultValue={filters.data.status ?? ''}>
          <option value="">{t('workflow.all')}</option>
          {statuses.map(status => <option key={status} value={status}>{t('status.' + status)}</option>)}
        </select></label>
        <label>{t('workflow.priority')}<select name="priority" className={field} defaultValue={filters.data.priority ?? ''}>
          <option value="">{t('workflow.all')}</option>
          {priorities.map(priority => <option key={priority} value={priority}>{t('priority.' + priority)}</option>)}
        </select></label>
        <Button type="submit" variant="outline">{t('workflow.filter')}</Button>
      </form>
      {!issues.length && <p>{t('workflow.emptyIssues')}</p>}
      <ul className="divide-y divide-line border-y border-line">
        {issues.map(issue => <li key={issue.id}><Link className="block min-h-12 px-2 py-3 hover:bg-surface" href={'/work/' + issue.id}>
          <span className="block font-semibold">{issue.title}</span>{t('status.' + issue.status)} · {t('priority.' + issue.priority)}
        </Link></li>)}
      </ul>
      {nextCursor && <Link href={{pathname: '/work', query: {...filters.data, after: nextCursor}}}>{t('workflow.next')}</Link>}
    </section>
  )
}
