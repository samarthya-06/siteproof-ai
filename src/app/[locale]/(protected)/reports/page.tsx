import {getTranslations} from 'next-intl/server'
import {Plus} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Link} from '@/i18n/navigation'
import {requireEmployee} from '@/lib/supabase/access'

export default async function Reports() {
  await requireEmployee(true)
  const t = await getTranslations()
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">{t('reports.title')}</h1>
      <p className="text-muted">{t('access.reportsUnavailable')}</p>
      <Button asChild><Link href="/reports/new"><Plus aria-hidden />{t('home.report')}</Link></Button>
    </div>
  )
}
