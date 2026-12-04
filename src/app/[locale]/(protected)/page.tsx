import {getTranslations} from 'next-intl/server'
import {MapPin, Plus} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Link} from '@/i18n/navigation'
import {readSites, requireEmployee} from '@/lib/supabase/access'

export default async function Home() {
  const access = await requireEmployee()
  const [t, sites] = await Promise.all([getTranslations(), readSites(access)])
  const {profile} = access

  return (
    <div className="space-y-6">
      <header className="space-y-2 border-b border-line pb-6">
        <p className="text-sm font-semibold text-muted">{t('roles.' + profile.role)}</p>
        <h1 className="text-2xl font-semibold">{t('home.greeting', {name: profile.display_name})}</h1>
        {profile.role === 'worker' &&
          <Button asChild className="mt-3 w-full sm:w-auto"><Link href="/reports/new"><Plus aria-hidden />{t('home.report')}</Link></Button>}
      </header>
      <section aria-labelledby="sites" className="max-w-3xl border border-line bg-white p-4 md:p-6">
        <h2 id="sites" className="text-lg font-semibold">{t('access.sites')}</h2>
        {sites.length ? (
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {sites.map(site => (
              <li key={site.id} className="flex items-start gap-3 py-3">
                <MapPin size={20} className="mt-1 shrink-0 text-primary" aria-hidden />
                <span><strong>{site.project.name}</strong><br />{site.label}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-muted">{t('access.noSites')}</p>}
      </section>
    </div>
  )
}
