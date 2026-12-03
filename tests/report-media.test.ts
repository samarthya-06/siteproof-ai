import {createHash} from 'node:crypto'
import {expect, it} from 'vitest'
import {encodeVoice, voiceDuration, voiceRate} from '../src/lib/media/wav'
import {validateReportUpload} from '../src/lib/media/report-upload'
import {reportInput} from '../src/lib/workflow/domain'

const id = '10000000-0000-4000-8000-000000000001'
const voice = {clientMediaId: id, kind: 'voice', size: 100, mime: 'audio/wav', sha256: 'a'.repeat(64)}

it('accepts media-only reports and rejects invalid or duplicate manifest slots', () => {
  const base = {clientReportId: id, siteId: id, capturedAt: '2026-12-03T10:00:00Z'}
  expect(reportInput.safeParse({...base, media: [voice]}).success).toBe(true)
  expect(reportInput.safeParse({...base, media: []}).success).toBe(false)
  expect(reportInput.safeParse({...base, media: [voice, voice]}).success).toBe(false)
  expect(reportInput.safeParse({...base, media: [{...voice, size: 4_500_000}]}).success).toBe(false)
  expect(reportInput.safeParse({...base, media: [{...voice, mime: 'audio/webm'}]}).success).toBe(false)
})

it('verifies actual PCM duration, rejects malformed containers and caps at 30 seconds', () => {
  expect(voiceDuration(encodeVoice(new Int16Array(voiceRate * 30)))).toBe(30_000)
  expect(voiceDuration(encodeVoice(new Int16Array(voiceRate * 30 + 1)))).toBeNull()
  const bogusSize = encodeVoice(new Int16Array(voiceRate))
  bogusSize[40] = 1
  expect(voiceDuration(bogusSize)).toBeNull()
  const wrongCodec = encodeVoice(new Int16Array(voiceRate))
  wrongCodec[20] = 3
  expect(voiceDuration(wrongCodec)).toBeNull()
  expect(voiceDuration(new Uint8Array())).toBeNull()
})

it('checks frozen bytes, type and hash even when uploading again', async () => {
  const bytes = encodeVoice(new Int16Array(voiceRate))
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const slot = {kind: 'voice' as const, mime: 'audio/wav', size: bytes.length, sha256}
  const upload = (mime = slot.mime) => new Request('http://localhost', {method: 'PUT', headers: {'content-type': mime}, body: bytes})
  await expect(validateReportUpload(upload(), slot)).resolves.toMatchObject({metadata: {sha256, durationMs: 1000}})
  await expect(validateReportUpload(upload(), {...slot, sha256: '0'.repeat(64)})).rejects.toMatchObject({status: 409})
  await expect(validateReportUpload(upload('audio/webm'), slot)).rejects.toMatchObject({status: 415})
  const fakePhoto = new Request('http://localhost', {method: 'PUT', headers: {'content-type':'image/jpeg'}, body: bytes})
  await expect(validateReportUpload(fakePhoto, {...slot, kind: 'photo', mime: 'image/jpeg'})).rejects.toMatchObject({status: 415})
})
