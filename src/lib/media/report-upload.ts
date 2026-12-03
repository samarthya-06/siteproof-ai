import {createHash} from 'node:crypto'
import {boundedBody, validatePhoto} from '../workflow/photo'
import {WorkflowError} from '../workflow/data'
import {maxReportMediaBytes} from '../workflow/domain'
import {voiceDuration} from './wav'

export async function validateReportUpload(request: Request, slot: {mime: string; kind: 'photo' | 'voice'; size: number; sha256: string}) {
  if (request.headers.get('content-type') !== slot.mime) throw new WorkflowError(415)
  let raw: Buffer
  let digest: string
  let durationMs: number | null = null
  if (slot.kind === 'photo') {
    const validated = await validatePhoto(request)
    raw = validated.original
    digest = validated.digest
  } else {
    raw = await boundedBody(request, maxReportMediaBytes)
    durationMs = voiceDuration(raw)
    if (durationMs === null) throw new WorkflowError(415)
    digest = createHash('sha256').update(raw).digest('hex')
  }
  if (raw.length !== slot.size || digest !== slot.sha256) throw new WorkflowError(409)
  return {raw, metadata: {sha256: digest, durationMs}}
}
