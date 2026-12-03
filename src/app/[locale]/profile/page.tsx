import {getTranslations} from 'next-intl/server'
import {LanguageLinks} from '@/components/worker/navigation'
import {demo} from '@/lib/demo'

export default async function Profile() {
  const t = await getTranslations('profile')
  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <div className="border border-line bg-surface p-4">
        <p className="text-xl font-semibold">{demo.worker.name}</p>
        <p className="text-muted">{t('employee')} · {demo.worker.id}</p>
      </div>
      <section className="border-y border-line py-4">
        <h2 className="mb-1 font-semibold">{t('preferences')}</h2>
        <LanguageLinks />
      </section>
    </div>
  )
}
