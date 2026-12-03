import {notFound} from 'next/navigation'
import {getFormatter, getTranslations} from 'next-intl/server'
import {ArrowLeft} from 'lucide-react'
import {Link} from '@/i18n/navigation'
import {demo} from '@/lib/demo'

export default async function ReportDetail({params}: {params: Promise<{id: string}>}) {
  const {id} = await params
  const report = demo.reports.find((record) => record.id === id)
  if (!report) notFound()
  const [t, format] = await Promise.all([getTranslations(), getFormatter()])

  return (
    <article className="max-w-xl space-y-4">
      <Link href="/reports" className="inline-flex min-h-12 items-center gap-2 font-semibold text-primary"><ArrowLeft size={20} aria-hidden />{t('reports.back')}</Link>
      <div>
        <p className="text-sm font-semibold text-muted">{report.id}</p>
        <h1 className="text-2xl font-semibold">{t('kind.' + report.kind)}</h1>
      </div>
      <dl className="grid grid-cols-2 gap-4 border-y border-line py-4">
        <div><dt className="text-muted">{t('reports.status')}</dt><dd className="font-semibold">{t('status.' + report.status)}</dd></div>
        <div><dt className="text-muted">{t('reports.date')}</dt><dd className="font-semibold"><time dateTime={report.date}>{format.dateTime(new Date(report.date), {dateStyle: 'medium'})}</time></dd></div>
      </dl>
      <section className="bg-surface p-4">
        <h2 className="mb-2 font-semibold">{t('reports.original')}</h2>
        <p lang={report.noteLocale}>{report.note}</p>
      </section>
    </article>
  )
}
