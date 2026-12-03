import {getTranslations} from 'next-intl/server'
import {ShieldAlert} from 'lucide-react'
import {readSites, requireEmployee} from '@/lib/supabase/access'
import {field} from '@/components/workflow/fields'
import {WorkflowForm} from '@/components/workflow/form'

export default async function CreateReport() {
  const access = await requireEmployee(true)
  const [t, sites] = await Promise.all([getTranslations(), readSites(access)])
  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-2xl font-semibold">{t('create.title')}</h1>
      <section className="flex gap-3 border-l-4 border-amber-600 bg-amber-50 p-4">
        <ShieldAlert className="shrink-0" size={22} aria-hidden />
        <div><h2 className="font-semibold">{t('create.safetyTitle')}</h2><p>{t('workflow.safety')}</p></div>
      </section>
      {sites.length ? (
        <WorkflowForm mode="report" label={t('create.submit')}>
          <label className="block font-semibold">{t('access.sites')}
            <select name="siteId" className={field}>
              {sites.map(site => <option key={site.id} value={site.id}>{site.project.name} · {site.label}</option>)}
            </select>
          </label>
          <label className="block font-semibold">{t('workflow.reportText')}
            <textarea name="notes" className={field} rows={5} maxLength={4000} required placeholder={t('create.notesHint')} />
          </label>
        </WorkflowForm>
      ) : <p>{t('access.noSites')}</p>}
    </div>
  )
}
