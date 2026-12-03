import sharp from 'sharp'
import {describe, expect, it, vi} from 'vitest'
import {encodeVoice} from '../src/lib/media/wav'
import {extract, providerConfig, runBounded, transcribe} from '../src/lib/ai/providers'
import {validatePhoto} from '../src/lib/workflow/photo'
import {validateExtraction, type ExtractionContext} from '../src/lib/ai/schema'

vi.mock('server-only', () => ({}))

const notesId = '10000000-0000-4000-8000-000000000001'
const photoId = '10000000-0000-4000-8000-000000000002'
const context: ExtractionContext = {
  notes: {id: notesId, text: 'Missing 12 clamps at Landing A. The gap is 18 mm.'},
  transcript: null, photos: [{id: photoId, jpeg: Buffer.alloc(0)}], departments: ['Installation'],
}
const grounded = {
  title: 'Missing clamps', description: 'Inspect the missing clamps.', category: 'other', priority: 'normal',
  suggestedDepartment: 'Installation', humanReviewRequired: true, missingInformation: [],
  location: {value: 'Landing A', sourceValue: 'Landing A', referenceIndex: 0},
  measurements: [{value: '12', unit: 'clamps', referenceIndex: 0}, {value: '18', unit: 'mm', referenceIndex: 0}],
  references: [{kind: 'notes', evidenceId: notesId, quote: context.notes?.text, observation: null}],
}
const validate = (proposal: Record<string, unknown>) => validateExtraction({proposals: [proposal]}, context)

describe('AI evidence validation', () => {
  it('accepts exact evidence-backed claims and preserves unknowns', () => {
    expect(validate(grounded)).toHaveLength(1)
    expect(validate({...grounded, location: null, measurements: []})[0].location).toBeNull()
    expect(validateExtraction({proposals: []}, context)).toEqual([])
  })

  it.each([
    {...grounded, extra: 'unrecognised'},
    {...grounded, humanReviewRequired: false},
    {...grounded, priority: 'critical'},
    {...grounded, suggestedDepartment: 'Other tenant'},
    {...grounded, references: [{...grounded.references[0], quote: 'Missing 20 clamps'}]},
    {...grounded, references: [{...grounded.references[0], evidenceId: photoId}]},
    {...grounded, references: [{kind: 'photo', evidenceId: photoId, quote: null, observation: 'Clamp visible'}]},
    {...grounded, measurements: [{value: '2', unit: 'clamps', referenceIndex: 0}]},
    {...grounded, location: {value: 'Landing B', referenceIndex: 1}},
  ])('rejects malformed or fabricated proposals %#', proposal => {
    expect(() => validate(proposal)).toThrow()
  })

  it('keeps a translated location distinct from its verbatim source span', () => {
    const quote = 'दुसऱ्या मजल्यावर क्लॅम्प नाहीत.'
    const translated = {...grounded, measurements: [], references: [{...grounded.references[0], quote}],
      location: {value: 'Second floor', sourceValue: 'दुसऱ्या मजल्यावर', referenceIndex: 0}}
    const original = {...context, notes: {id: notesId, text: quote}}
    expect(validateExtraction({proposals: [translated]}, original)[0].location?.value).toBe('Second floor')
    expect(() => validateExtraction({proposals: [{...translated, location: {...translated.location,
      value: translated.location.sourceValue}}]}, original)).toThrow()
    expect(() => validateExtraction({proposals: [{...translated, title: 'क्लॅम्प नाहीत'}]}, original)).toThrow()
    expect(() => validateExtraction({proposals: [{...translated, location: {...translated.location, sourceValue: 'Third floor'}}]}, original)).toThrow()
  })

  it('bounds the proposal count', () => {
    expect(() => validateExtraction({proposals: Array(6).fill(grounded)}, context)).toThrow()
  })
})

describe('AI provider boundary', () => {
  it('defaults to mock and rejects incomplete live settings', () => {
    expect(providerConfig('transcribe', {}).mode).toBe('mock')
    expect(() => providerConfig('transcribe', {NODE_ENV: 'production'})).toThrow('configuration')
    expect(() => providerConfig('extract', {NODE_ENV: 'production', SITEPROOF_AI_PROVIDER: ''})).toThrow('configuration')
    expect(providerConfig('extract', {NODE_ENV: 'production', SITEPROOF_AI_PROVIDER: 'mock'}).mode).toBe('mock')
    expect(() => providerConfig('transcribe', {SITEPROOF_AI_PROVIDER: 'live'})).toThrow('configuration')
    expect(() => providerConfig('extract', {SITEPROOF_AI_PROVIDER: 'live', GEMINI_API_KEY: 'not-a-token'})).toThrow('configuration')
  })

  it('aborts stalled provider work and sanitises exceptions', async () => {
    let signal: AbortSignal | undefined
    await expect(runBounded(5, value => {
      signal = value
      return new Promise(() => {})
    })).rejects.toThrow('timeout')
    expect(signal?.aborted).toBe(true)
    await expect(runBounded(100, async () => { throw new Error('private provider detail') })).rejects.toThrow('unavailable')
  })

  it('requests structured Gemini output with stripped photos and no tools', async () => {
    const jpeg = await sharp({create: {width: 4, height: 4, channels: 3, background: '#6699bb'}})
      .withExif({IFD0: {Artist: 'Synthetic metadata'}}).jpeg().toBuffer()
    expect((await sharp(jpeg).metadata()).exif).toBeDefined()
    const {photo} = await validatePhoto(new Request('http://localhost', {
      method: 'POST', headers: {'content-type': 'image/jpeg'}, body: new Uint8Array(jpeg),
    }))
    expect((await sharp(photo).metadata()).exif).toBeUndefined()
    const call = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      candidates: [{finishReason: 'STOP', content: {role: 'model', parts: [{text: JSON.stringify({proposals: [grounded]})}]}}],
      usageMetadata: {promptTokenCount: 10, totalTokenCount: 20},
    }), {headers: {'content-type': 'application/json'}}))
    try {
      const config = providerConfig('extract', {SITEPROOF_AI_PROVIDER: 'live', GEMINI_API_KEY: 'test-key',
        GEMINI_FLASH_MODEL: 'gemini-2.5-flash'})
      const report = {...context, photos: [{id: photoId, jpeg: photo}]}
      const response = await extract(config, report, new AbortController().signal)
      expect(validateExtraction(response.output, report)).toHaveLength(1)
      expect(response.usage).toMatchObject({promptTokens: 10, totalTokens: 20, finishReason: 'STOP'})
      expect(call).toHaveBeenCalledTimes(1)
      const [url, init] = call.mock.calls[0]
      const wire = new Request(url, init)
      expect(wire.url).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\/.*gemini-2\.5-flash:generateContent$/)
      const payload = await wire.json()
      expect(payload.tools).toBeUndefined()
      expect(payload.generationConfig).toMatchObject({responseMimeType: 'application/json',
        responseJsonSchema: {properties: {proposals: {type: 'array'}}}})
      const schema = JSON.stringify(payload.generationConfig.responseJsonSchema)
      expect(schema).not.toMatch(/"(minItems|maxItems|minimum|maximum)":/)
      expect(schema).toContain('English translation or Latin-script transliteration')
      expect(schema).toContain('Exact original-language location phrase')
      const aborted = new Response(JSON.stringify({
        candidates: [{finishReason: 'MAX_TOKENS', content: {role: 'model', parts: [{text: '{"proposals":[]}'}]}}],
        usageMetadata: {totalTokenCount: 4096},
      }), {headers: {'content-type': 'application/json'}})
      call.mockResolvedValueOnce(aborted)
      await expect(extract(config, report, new AbortController().signal)).rejects.toMatchObject({
        code: 'malformed', usage: {finishReason: 'MAX_TOKENS', totalTokens: 4096},
      })
      expect(payload.contents[0].parts).toContainEqual({inlineData: {mimeType: 'image/jpeg', data: photo.toString('base64')}})
    } finally {
      call.mockRestore()
    }
  })

  it('sends the validated Sarvam multipart contract and rejects malformed output', async () => {
    const request = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({
      transcript: 'Two clamps missing.', language_code: 'en-IN', request_id: 'test-request',
    }))).mockResolvedValueOnce(new Response('{}'))
    try {
      const config = providerConfig('transcribe', {SITEPROOF_AI_PROVIDER: 'live', SARVAM_API_KEY: 'test-key'})
      const wav = Buffer.from(encodeVoice(Int16Array.from({length: 1600}, (_, i) => Math.round(750 * Math.sin(i / 8)))))
      const signal = new AbortController().signal
      await expect(transcribe(config, wav, 100, signal)).resolves.toMatchObject({output: 'Two clamps missing.'})
      const [url, init] = request.mock.calls[0]
      expect(url).toBe('https://api.sarvam.ai/speech-to-text')
      const body = init?.body as FormData
      expect(body.get('model')).toBe('saaras:v4')
      expect(body.get('mode')).toBe('transcribe')
      expect(body.get('language_code')).toBe('unknown')
      expect(JSON.parse(String(body.get('keyterms')))).toContain('railing')
      expect(body.get('file')).toMatchObject({type: 'audio/wav', size: wav.length})
      await expect(transcribe(config, wav, 100, signal)).rejects.toThrow('malformed')
      await expect(transcribe(config, wav, 200, signal)).rejects.toThrow('evidence')
      await expect(transcribe(config, Buffer.from(encodeVoice(new Int16Array(1600))), 100, signal)).rejects.toThrow('evidence')
      await expect(transcribe(config, Buffer.from(encodeVoice(new Int16Array(1600).fill(500))), 100, signal)).rejects.toThrow('evidence')
      expect(request).toHaveBeenCalledTimes(2)
    } finally {
      request.mockRestore()
    }
  })
})
