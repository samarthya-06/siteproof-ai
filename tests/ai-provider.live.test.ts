import {execFileSync} from 'node:child_process'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import sharp from 'sharp'
import {expect, it, vi} from 'vitest'
import {encodeVoice, voiceDuration} from '../src/lib/media/wav'
import {extract, providerConfig, runBounded, transcribe} from '../src/lib/ai/providers'
import {validateExtraction} from '../src/lib/ai/schema'

vi.mock('server-only', () => ({}))

it.skipIf(process.env.SITEPROOF_RUN_PAID_AI_SMOKE !== '1')('runs both real providers on fixed synthetic evidence', async () => {
  const env = {...process.env, SITEPROOF_AI_PROVIDER: 'live'}
  const speech = providerConfig('transcribe', env)
  const vision = providerConfig('extract', env)
  const folder = mkdtempSync(join(tmpdir(), 'siteproof-ai-smoke-'))
  try {
    const clip = join(folder, 'synthetic.aiff')
    execFileSync('say', ['-o', clip, 'Two railing clamps are missing at the sample landing.'], {stdio: 'ignore', timeout: 10_000})
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', clip, '-t', '15', '-ar', '16000', '-ac', '1', '-f', 's16le', '-'], {timeout: 10_000})
    const wav = Buffer.from(encodeVoice(Int16Array.from({length: pcm.length / 2}, (_, i) => pcm.readInt16LE(i * 2))))
    const duration = voiceDuration(wav)
    if (!duration) throw new Error('Invalid synthetic WAV')
    const {output} = await runBounded(15_000, signal => transcribe(speech, wav, duration, signal))
    expect(output.length).toBeGreaterThan(0)
    const jpeg = await sharp({create: {width: 32, height: 32, channels: 3, background: '#808080'}}).jpeg().toBuffer()
    const context = {
      notes: {id: '10000000-0000-4000-8000-000000000001', text: 'Two railing clamps are missing at the sample landing.'},
      transcript: {id: '10000000-0000-4000-8000-000000000002', text: output},
      photos: [{id: '10000000-0000-4000-8000-000000000003', jpeg}],
      departments: ['Installation'],
    }
    const response = await runBounded(25_000, signal => extract(vision, context, signal))
    expect(validateExtraction(response.output, context).length).toBeGreaterThan(0)
  } finally {
    rmSync(folder, {recursive: true, force: true})
  }
}, 65_000)
