import {getTranslations} from 'next-intl/server'
import {BriefcaseBusiness} from 'lucide-react'
import {ReportList} from '@/components/worker/report-list'
import {demo} from '@/lib/demo'

export default async function Work() {
  const t = await getTranslations('work')
  const assignments = demo.reports.filter((report) => demo.work.some((item) => item.reportId === report.id))
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      {assignments.length > 0 ? <ReportList reports={assignments} /> : (
        <section className="border border-line bg-surface p-5">
          <BriefcaseBusiness size={24} className="mb-3 text-primary" aria-hidden />
          <h2 className="text-lg font-semibold">{t('emptyTitle')}</h2>
          <p className="text-muted">{t('empty')}</p>
        </section>
      )}
    </div>
  )
}
