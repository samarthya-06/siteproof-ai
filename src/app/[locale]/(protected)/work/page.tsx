import {getTranslations} from 'next-intl/server'
import {BriefcaseBusiness} from 'lucide-react'
import {requireEmployee} from '@/lib/supabase/access'

export default async function Work() {
  await requireEmployee(true)
  const t = await getTranslations()
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">{t('work.title')}</h1>
      <section className="border border-line bg-surface p-5">
        <BriefcaseBusiness size={24} className="mb-3 text-primary" aria-hidden />
        <p className="text-muted">{t('access.workUnavailable')}</p>
      </section>
    </div>
  )
}
