import {getFormatter, getTranslations} from 'next-intl/server'
import {Check, ChevronRight, ClipboardCheck, UserCheck} from 'lucide-react'
import {Link} from '@/i18n/navigation'
import type {Report} from '@/lib/demo'

const icons = {reviewed: ClipboardCheck, assigned: UserCheck, closed: Check}

export async function ReportList({reports}: {reports: readonly Report[]}) {
  const [t, format] = await Promise.all([getTranslations(), getFormatter()])
  if (!reports.length) return <p className="border border-line bg-surface p-4 text-muted">{t('reports.empty')}</p>

  return (
    <ul className="divide-y divide-line border-y border-line">
      {reports.map((report) => {
        const Icon = icons[report.status]
        return (
          <li key={report.id}>
            <Link href={'/reports/' + report.id} className="flex min-h-16 items-center justify-between gap-3 px-2 py-3 hover:bg-surface">
              <span className="min-w-0">
                <span className="block font-semibold">{t('kind.' + report.kind)}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  <span>{report.id} · {format.dateTime(new Date(report.date), {dateStyle: 'medium'})}</span>
                  <span className="inline-flex items-center gap-1"><Icon size={15} aria-hidden />{t('status.' + report.status)}</span>
                </span>
              </span>
              <ChevronRight className="shrink-0 text-muted" size={20} aria-hidden />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
