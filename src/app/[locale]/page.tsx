import {getTranslations} from 'next-intl/server'
import {ArrowRight, BriefcaseBusiness, ClipboardList, MapPin, Plus} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {ReportList} from '@/components/worker/report-list'
import {Link} from '@/i18n/navigation'
import {demo} from '@/lib/demo'

export default async function Home() {
  const t = await getTranslations()

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t('home.greeting', {name: demo.worker.name})}</h1>
      <section aria-label={t('home.site')} className="border border-line border-l-4 border-l-primary bg-surface p-4 md:p-6">
        <div className="flex items-start gap-3">
          <MapPin size={24} className="mt-1 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-muted">{t('home.site')}</p>
            <p className="text-xl font-semibold">{demo.site.name}</p>
            <p className="text-muted">{t('home.tower', {tower: demo.site.tower})}</p>
          </div>
        </div>
        <Button asChild className="mt-4 w-full md:w-auto">
          <Link href="/reports/new"><Plus aria-hidden />{t('home.report')}</Link>
        </Button>
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          {link: '/reports', title: 'reports', detail: t('home.reportCount', {count: demo.reports.length}), icon: ClipboardList},
          {link: '/work', title: 'work', detail: t('home.workCount', {count: demo.work.length}), icon: BriefcaseBusiness},
        ] as const).map(({link, title, detail, icon: Icon}) => (
          <Link key={link} href={link} className="flex min-h-16 items-center gap-3 rounded-sm border border-line p-3 hover:border-edge hover:bg-surface">
            <Icon size={22} className="shrink-0 text-primary" aria-hidden />
            <span className="grow">
              <span className="block font-semibold">{t('nav.' + title)}</span>
              <span className="block text-sm text-muted">{detail}</span>
            </span>
            <ArrowRight size={18} className="shrink-0" aria-hidden />
          </Link>
        ))}
      </div>
      <section aria-labelledby="recent">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
          <h2 id="recent" className="text-xl font-semibold">{t('home.recent')}</h2>
          <Link href="/reports" className="inline-flex min-h-12 items-center font-semibold text-primary underline underline-offset-4">{t('home.all')}</Link>
        </div>
        <ReportList reports={demo.reports.slice(0, 3)} />
      </section>
    </div>
  )
}
