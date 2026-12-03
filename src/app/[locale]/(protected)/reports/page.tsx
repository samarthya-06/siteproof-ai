import {getFormatter, getTranslations} from 'next-intl/server'
import {notFound} from 'next/navigation'
import {Button} from '@/components/ui/button'
import {Link} from '@/i18n/navigation'
import {requireEmployee} from '@/lib/supabase/access'
import {listReports} from '@/lib/workflow/data'
import {listInput} from '@/lib/workflow/domain'

export default async function Reports({searchParams}: {searchParams: Promise<Record<string, string | undefined>>}) {
  const access = await requireEmployee()
  if (access.profile.role === 'admin') notFound()
  const [t, format, query] = await Promise.all([getTranslations(), getFormatter(), searchParams])
  const filters = listInput.safeParse(query)
  if (!filters.success || (filters.data.status && !['reported','reviewed'].includes(filters.data.status))) notFound()
  const {reports, nextCursor} = await listReports(access, filters.data)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t(access.profile.role === 'worker' ? 'reports.title' : 'workflow.inbox')}</h1>
        {access.profile.role === 'worker' && <Button asChild><Link href="/reports/new">{t('home.report')}</Link></Button>}
      </div>
      {!reports.length && <p>{t('workflow.emptyReports')}</p>}
      <ul className="divide-y divide-line border-y border-line">
        {reports.map(report => <li key={report.id}><Link href={'/reports/' + report.id}
          className="block min-h-12 px-2 py-3 hover:bg-surface">
          <span className="block truncate font-semibold">{report.notes ?? t('media.mediaReport')}</span>
          <span>{t(report.confirmed_at ? 'status.reviewed' : 'status.reported')} · {format.dateTime(new Date(report.finalised_at))}</span>
        </Link></li>)}
      </ul>
      {nextCursor && <Link href={{pathname: '/reports', query: {...filters.data, after: nextCursor}}}>{t('workflow.next')}</Link>}
    </div>
  )
}
