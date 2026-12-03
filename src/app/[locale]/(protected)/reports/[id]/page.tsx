import {getTranslations} from 'next-intl/server'
import {notFound} from 'next/navigation'
import {z} from 'zod'
import {ReportMediaPreview} from '@/components/media/preview'
import {AIReview} from '@/components/workflow/ai-review'
import {Drafts} from '@/components/workflow/drafts'
import {Link} from '@/i18n/navigation'
import {requireEmployee} from '@/lib/supabase/access'
import {readReport, WorkflowError} from '@/lib/workflow/data'

export default async function ReportDetail({params}: {params: Promise<{id: string}>}) {
  const access = await requireEmployee()
  const {id} = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const {report, issues, media, ai} = await readReport(access, id).catch(error => {
    if (error instanceof WorkflowError && error.status === 404) notFound()
    throw error
  })
  const t = await getTranslations()
  return (
    <article className="max-w-xl space-y-5">
      <h1 className="text-2xl font-semibold">{t('reports.original')}</h1>
      {report.notes && <p className="whitespace-pre-wrap break-words border border-line bg-surface p-4">{report.notes}</p>}
      {media.length > 0 && <section className="space-y-2">
        <h2 className="font-semibold">{t('media.evidence')}</h2>
        {media.map(item => <ReportMediaPreview key={item.id} id={item.id} kind={item.kind} />)}
      </section>}
      <p>{t(report.confirmed_at ? 'status.reviewed' : 'status.reported')}</p>
      {issues.map(issue => <Link className="block min-h-12 py-2 font-semibold text-primary" key={issue.id} href={'/work/' + issue.id}>
        {issue.title} · {t('status.' + issue.status)}
      </Link>)}
      {(ai || access.profile.role === 'supervisor' && !report.confirmed_at) && <AIReview id={id} ai={ai}
        hasVoice={media.some(item => item.kind === 'voice')} canProcess={access.profile.role === 'supervisor' && !report.confirmed_at} />}
      {access.profile.role === 'supervisor' && !report.confirmed_at && <>
        <p className="border-l-4 border-amber-600 bg-amber-50 p-3">{t('workflow.safety')}</p>
        <Drafts id={id} revision={ai?.draft_revision ?? 0} initial={ai?.review_drafts ?? []}
          suggested={ai?.proposals?.map(({title, description, category, priority, location}) =>
            ({title, description, category, priority, location: location?.value ?? null})) ?? []} />
      </>}
    </article>
  )
}
