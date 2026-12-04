import {getLocale, getTranslations} from 'next-intl/server'
import {notFound} from 'next/navigation'
import {ArrowUpRight, BarChart3, Building2, CalendarClock, CircleAlert, Clock3, HardHat, ListChecks} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {MetricChart} from '@/components/dashboard/metric-chart'
import {field} from '@/components/workflow/fields'
import {Link} from '@/i18n/navigation'
import {analyticsFilters, openStatuses, readAnalytics} from '@/lib/analytics/snapshot'
import {requireEmployee} from '@/lib/supabase/access'
import {WorkflowError} from '@/lib/workflow/data'

function Breakdown({title, rows, locale, empty}: {
  title: string; rows: {name: string; count: number}[]; locale: string; empty: string
}) {
  const number = new Intl.NumberFormat(locale)
  const hasData = rows.some(row => row.count > 0)
  return (
    <section className="min-w-0 border border-line bg-white p-4 md:p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hasData ? <>
        <MetricChart rows={rows} locale={locale} />
        <dl className="divide-y divide-line border-t border-line text-sm">
          {rows.map(row => (
            <div className="flex justify-between gap-4 py-2" key={row.name}>
              <dt className="min-w-0 break-words">{row.name}</dt>
              <dd className="font-semibold tabular-nums">{number.format(row.count)}</dd>
            </div>
          ))}
        </dl>
      </> : <p className="mt-3 text-sm text-muted">{empty}</p>}
    </section>
  )
}

export default async function Dashboard({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const access = await requireEmployee()
  if (!['admin', 'operations'].includes(access.profile.role)) notFound()
  const [query, locale, t, status] = await Promise.all([
    searchParams, getLocale(), getTranslations('dashboard'), getTranslations('status'),
  ])
  const parsed = analyticsFilters.safeParse(Object.fromEntries(Object.entries(query).filter(([, value]) => value !== '')))
  const filters = parsed.success ? parsed.data : {}
  const data = await readAnalytics(access, filters).catch(error => {
    if (error instanceof WorkflowError && error.status === 404) notFound()
    throw error
  })
  const {current, completion, from, to, projects, workload, breakdown} = data
  const number = new Intl.NumberFormat(locale)
  const time = new Intl.DateTimeFormat(locale, {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'})
  const project = projects.find(item => item.id === filters.projectId)
  const cards = current && [
    {key: 'activeProjects', icon: Building2, count: current.activeProjects},
    {key: 'open', icon: ListChecks, count: current.open},
    {key: 'urgent', icon: CircleAlert, count: current.urgent},
    {key: 'overdue', icon: CalendarClock, count: current.overdue},
    {key: 'blocked', icon: HardHat, count: current.blocked},
  ]
  return (
    <article className="min-w-0 space-y-6">
      <header className="border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <BarChart3 className="shrink-0 text-primary" aria-hidden />
          <h1 className="text-2xl font-semibold">{t(current ? 'title' : 'operationsTitle')}</h1>
        </div>
        <p className="mt-1 text-sm text-muted">{t('snapshot', {time: time.format(new Date(data.asOf))})}</p>
      </header>

      <form key={[filters.projectId, from, to].join("/")} method="get" className="grid gap-3 border border-line bg-surface p-4 md:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] md:items-end">
        <label className="min-w-0 text-sm font-semibold">{t('project')}
          <select name="projectId" defaultValue={filters.projectId ?? ''} className={field}>
            <option value="">{t('allProjects')}</option>
            {projects.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        {current && <>
          <label className="min-w-0 text-sm font-semibold">{t('from')}<input type="date" name="from" required defaultValue={from} className={field} /></label>
          <label className="min-w-0 text-sm font-semibold">{t('to')}<input type="date" name="to" required defaultValue={to} className={field} /></label>
        </>}
        <Button type="submit">{t('apply')}</Button>
        {!parsed.success && <p role="alert" className="text-sm text-red-800 md:col-span-full">{t('invalid')}</p>}
      </form>

      {cards && <section aria-labelledby="current-metrics" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="current-metrics" className="text-lg font-semibold">{t('current')}</h2>
          <p className="text-sm text-muted">{project?.name ?? t('allProjects')}</p>
        </div>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {cards.map(({key, icon: Icon, count}) => (
            <div key={key} className="flex min-w-0 flex-col gap-1 border border-line bg-white p-3 md:p-4">
              <Icon className="text-primary" size={18} aria-hidden />
              <dt className="flex-1 break-words text-sm font-semibold text-muted">{t(key)}</dt>
              <dd className="text-3xl font-semibold tabular-nums">{number.format(count)}</dd>
            </div>
          ))}
        </dl>
      </section>}

      {completion && <section aria-labelledby="completion-metrics" className="border border-line bg-surface p-4 md:p-5">
        <div className="flex items-center gap-2"><Clock3 size={18} className="text-primary" aria-hidden />
          <h2 id="completion-metrics" className="text-lg font-semibold">{t('completion')}</h2>
        </div>
        <p className="text-sm text-muted">{t('dateHint')}</p>
        <dl className="mt-3 grid grid-cols-2 gap-4">
          <div><dt className="text-sm text-muted">{t('resolved')}</dt><dd className="text-2xl font-semibold">{number.format(completion.resolved)}</dd></div>
          <div><dt className="text-sm text-muted">{t('mean')}</dt>
            <dd className={completion.meanHours === null ? 'text-sm text-muted' : 'text-2xl font-semibold'}>
              {completion.meanHours === null ? t('noCompletion') : t('hours', {value: new Intl.NumberFormat(locale, {maximumFractionDigits: 1}).format(completion.meanHours)})}
            </dd>
          </div>
        </dl>
      </section>}

      <div className={breakdown ? 'grid gap-4 md:grid-cols-2 md:items-start' : 'max-w-xl'}>
        {breakdown && <Breakdown title={t('byStatus')} locale={locale} empty={t('noOpen')}
          rows={openStatuses.map(key => ({name: status(key), count: breakdown.reduce((sum, row) => sum + row[key], 0)}))} />}
        <Breakdown title={t('workload')} locale={locale} empty={t('noOpen')}
          rows={workload.map(row => ({name: row.department ?? t('unassigned'), count: row.count}))} />
      </div>

      {breakdown && <section aria-labelledby="projects" className="space-y-3">
        <h2 id="projects" className="text-lg font-semibold">{t('projectBreakdown')}</h2>
        {breakdown.length === 0 ? <p className="text-sm text-muted">{t('noProjects')}</p> :
          <ul className="divide-y divide-line border-y border-line">
            {breakdown.map(row => (
              <li key={row.id} className="py-2">
                <Link href={{pathname: '/dashboard', query: {projectId: row.id, from, to}}}
                  className="flex min-h-12 items-center justify-between gap-3 px-2 font-semibold text-primary hover:bg-surface">
                  <span className="min-w-0 break-words">{row.name}</span>
                  <span className="flex shrink-0 items-center gap-1 text-sm">{t('projectOpen', {count: row.open})}<ArrowUpRight size={16} aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>}
      </section>}
    </article>
  )
}
