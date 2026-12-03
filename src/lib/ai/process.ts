import 'server-only'
import {createHash} from 'node:crypto'
import {evidenceClient} from '@/lib/supabase/evidence'
import {readReport, result, type Employee} from '@/lib/workflow/data'
import {maxReportMediaBytes, type ReportEvidence} from '@/lib/workflow/domain'
import {boundedBody, validatePhoto} from '@/lib/workflow/photo'
import {AIError, extract, providerConfig, runBounded, transcribe} from './providers'
import {validateExtraction} from './schema'

type Privileged = ReturnType<typeof evidenceClient>

async function evidence(client: Privileged, reportId: string, item: ReportEvidence, signal: AbortSignal) {
  const {data, error} = await client.storage.from('report-evidence')
    .download(reportId + '/' + item.id, {}, {signal, cache: 'no-store'}).asStream()
  if (error || !data || item.byte_size > maxReportMediaBytes) throw new AIError('evidence')
  const bytes = await boundedBody({body: data, headers: new Headers()}, item.byte_size).catch(() => { throw new AIError('evidence') })
  if (bytes.length !== item.byte_size || createHash('sha256').update(bytes).digest('hex') !== item.sha256) throw new AIError('evidence')
  return bytes
}

export async function processReport(access: Employee, id: string) {
  const privileged = evidenceClient()
  const claim = result(await access.client.rpc('claim_report_ai', {target: id})) as {
    status: string; stage?: 'transcribe' | 'extract'; revision: number; token?: string; retryAt?: string
  }
  const {stage, token} = claim
  if (!stage || !token) return claim

  const started = Date.now()
  let output: unknown = null
  let failure: AIError['code'] | null = null
  let requests = 0
  let usage: Record<string, string | number | undefined> = {}
  try {
    const config = providerConfig(stage)
    usage = {model: config.model}
    const finished = await runBounded(stage === 'transcribe' ? 15_000 : 25_000, async signal => {
      const {report, media, ai} = await readReport(access, id)
      if (report.confirmed_at) throw new AIError('evidence')
      const voice = media.find(item => item.kind === 'voice')
      if (stage === 'transcribe') {
        if (!voice?.duration_ms || voice.mime !== 'audio/wav') throw new AIError('evidence')
        const audio = await evidence(privileged, id, voice, signal)
        signal.throwIfAborted()
        requests = Number(config.mode === 'live')
        return transcribe(config, audio, voice.duration_ms, signal)
      }
      const [photos, departments] = await Promise.all([
        Promise.all(media.filter(item => item.kind === 'photo').map(async item => {
          if (config.mode === 'mock') return {id: item.id, jpeg: Buffer.alloc(0)}
          const bytes = await evidence(privileged, id, item, signal)
          const {photo} = await validatePhoto(new Request('http://localhost', {
            method: 'POST', headers: {'content-type': item.mime}, body: new Uint8Array(bytes),
          })).catch(() => { throw new AIError('evidence') })
          return {id: item.id, jpeg: photo}
        })),
        access.client.from('departments').select('name').eq('active', true).limit(50).abortSignal(signal),
      ])
      const context = {
        notes: report.notes ? {id, text: report.notes} : null,
        transcript: ai?.transcript && voice ? {id: voice.id, text: ai.transcript} : null,
        photos, departments: (result(departments) ?? []).map(row => row.name),
      }
      signal.throwIfAborted()
      requests = Number(config.mode === 'live')
      const proposed = await extract(config, context, signal)
      usage = proposed.usage
      return {...proposed, output: validateExtraction(proposed.output, context)}
    })
    output = finished.output
    usage = finished.usage
  } catch (error) {
    failure = error instanceof AIError ? error.code : 'unavailable'
    if (error instanceof AIError) {
      usage = {...usage, ...error.usage}
      if (error.providerStatus) usage.providerStatus = error.providerStatus
    }
    if (stage === 'transcribe' && failure === 'evidence') requests = 0
  }

  return result(await privileged.rpc('finish_report_ai', {
    target: id, token, stage_name: stage, failure, output, usage: {...usage, elapsedMs: Date.now() - started, requests},
  }))
}
