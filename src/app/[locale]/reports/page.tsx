import {getTranslations} from 'next-intl/server'
import {Plus} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {ReportList} from '@/components/worker/report-list'
import {Link} from '@/i18n/navigation'
import {demo} from '@/lib/demo'

export default async function Reports() {
  const t = await getTranslations()
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('reports.title')}</h1>
        <Button asChild><Link href="/reports/new"><Plus aria-hidden />{t('home.report')}</Link></Button>
      </div>
      <ReportList reports={demo.reports} />
    </div>
  )
}
