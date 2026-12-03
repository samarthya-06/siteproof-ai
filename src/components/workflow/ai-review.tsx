'use client'

import {useState} from 'react'
import {useRouter} from 'next/navigation'
import {useTranslations} from 'next-intl'
import {Button} from '@/components/ui/button'
import type {ReportAI} from '@/lib/ai/schema'

export function AIReview({id, ai, hasVoice, canProcess}: {
  id: string; ai: ReportAI | null; hasVoice: boolean; canProcess: boolean
}) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const t = useTranslations('ai')
  const attempts = ai?.stage === 'transcribe' ? ai.transcription_attempts : ai?.extraction_attempts
  const eligible = canProcess && ai?.status !== 'ready' && ai?.status !== 'skipped' && !(ai?.status === 'failed' && attempts === 3)
  const action = ai?.status === 'failed' ? 'retry' : (ai?.stage ?? (hasVoice ? 'transcribe' : 'extract'))
  async function process() {
    setError('')
    setWorking(true)
    try {
      const response = await fetch('/api/reports/' + id + '/ai', {method: 'POST'})
      if (!response.ok) throw new Error('request')
      const outcome = await response.json()
      if (outcome.status === 'running' || outcome.retryAt) setError('wait')
    } catch {
      setError('requestError')
    } finally {
      router.refresh()
      setWorking(false)
    }
  }
  return <section className="space-y-3 rounded border border-line p-3">
    <h2 className="font-semibold">{t('heading')}</h2>
    <p role="status">{t(working ? 'working' : ai?.status ?? 'pending')}</p>
    {ai?.error_code && <p>{t('errors.' + ai.error_code)}</p>}
    {ai?.status === 'failed' && attempts === 3 && <p>{t('exhausted')}</p>}
    {error && <p role="alert">{t(error)}</p>}
    {eligible && <Button type="button" variant="outline" onClick={process} disabled={working}>{t(action)}</Button>}
    {ai?.transcript && <div>
      <h3 className="font-semibold">{t(ai.transcriptionModel === 'mock' ? 'mockTranscript' : 'transcript')}</h3>
      <p className="whitespace-pre-wrap break-words" dir="auto">{ai.transcript}</p>
    </div>}
    {ai?.proposals && ai.extractionModel === 'mock' && <p className="font-semibold">{t('mockDrafts')}</p>}
    {ai?.proposals?.map((proposal, index) => <details key={index} className="space-y-2 border-t border-line pt-2">
      <summary className="min-h-12 cursor-pointer py-2 font-semibold" dir="auto">{proposal.title}</summary>
      <p className="whitespace-pre-wrap break-words" dir="auto">{proposal.description}</p>
      <p>{t('location')} · {proposal.location?.value ?? t('unknown')}</p>
      {proposal.suggestedDepartment && <p>{t('department')} · {proposal.suggestedDepartment}</p>}
      {proposal.measurements.length > 0 && <p>{t('measurements')} · {proposal.measurements.map(({value, unit}) => unit ? value + ' ' + unit : value).join(', ')}</p>}
      {proposal.missingInformation.length > 0 && <p>{t('missingInformation')} · {proposal.missingInformation.join(', ')}</p>}
      <h4 className="font-semibold">{t('references')}</h4>
      <ul className="space-y-1">{proposal.references.map((reference, n) => <li key={n}>
        <p className="break-words" dir="auto">{t('sources.' + reference.kind)} · {reference.quote ?? reference.observation}</p>
        <p className="break-all text-sm">{reference.evidenceId}</p>
      </li>)}</ul>
    </details>)}
    {ai?.proposals?.length === 0 && <p>{t('empty')}</p>}
  </section>
}
