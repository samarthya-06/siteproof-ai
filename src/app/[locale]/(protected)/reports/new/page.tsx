import {getTranslations} from 'next-intl/server'
import {Camera, Mic, ShieldAlert} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {readSites, requireEmployee} from '@/lib/supabase/access'

const field = 'mt-2 block min-h-12 w-full rounded-sm border border-edge bg-white px-3 py-2 placeholder:text-muted'

export default async function CreateReport() {
  const access = await requireEmployee(true)
  const [t, sites] = await Promise.all([getTranslations(), readSites(access)])

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{t('create.title')}</h1>
        <p className="mt-2 text-muted">{t('create.intro')}</p>
      </div>
      <section aria-labelledby="safety" className="flex gap-3 border-l-4 border-amber-600 bg-amber-50 p-4">
        <ShieldAlert className="shrink-0" size={22} aria-hidden />
        <div><h2 id="safety" className="font-semibold">{t('create.safetyTitle')}</h2><p>{t('create.safety')}</p></div>
      </section>
      <div className="border border-line bg-surface p-3">
        {sites.length ? (
          <>
            <label htmlFor="site" className="font-semibold">{t('access.sites')}</label>
            <select id="site" className={field}>
              {sites.map(site => <option key={site.id} value={site.id}>{site.project.name} · {site.label}</option>)}
            </select>
          </>
        ) : <p className="text-muted">{t('access.noSites')}</p>}
      </div>
      <div>
        <label htmlFor="location" className="font-semibold">{t('create.location')}</label>
        <input id="location" className={field} placeholder={t('create.locationHint')} autoComplete="off" />
      </div>
      <section aria-labelledby="evidence">
        <h2 id="evidence" className="font-semibold">{t('create.evidence')}</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled aria-describedby="media-unavailable"><Camera aria-hidden />{t('create.photo')}</Button>
          <Button type="button" variant="outline" disabled aria-describedby="media-unavailable"><Mic aria-hidden />{t('create.voice')}</Button>
        </div>
        <p id="media-unavailable" className="mt-2 text-sm text-muted">{t('create.mediaUnavailable')}</p>
      </section>
      <div>
        <label htmlFor="notes" className="font-semibold">{t('create.notes')}</label>
        <textarea id="notes" className={field} rows={3} placeholder={t('create.notesHint')} autoComplete="off" />
      </div>
      <div>
        <Button type="button" disabled aria-describedby="submit-unavailable" className="w-full md:w-auto">{t('create.submit')}</Button>
        <p id="submit-unavailable" className="mt-2 text-sm text-muted">{t('create.submitUnavailable')}</p>
      </div>
    </div>
  )
}
