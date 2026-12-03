import sharp from 'sharp'
import {describe, expect, it} from 'vitest'
import {confirmationInput, issueAction, reportInput} from '../src/lib/workflow/domain'
import {boundedBody, maxPhotoBytes, validatePhoto} from '../src/lib/workflow/photo'

const id = '10000000-0000-4000-8000-000000000001'

describe('Phase 3 request boundaries', () => {
  it('requires text and reserves media for later phases', () => {
    const base = {clientReportId: id, siteId: id, capturedAt: '2026-12-03T10:00:00Z', notes: '  Missing clamps  ', media: []}
    expect(reportInput.parse(base).notes).toBe('Missing clamps')
    expect(reportInput.safeParse({...base, notes: ' '}).success).toBe(false)
    expect(reportInput.safeParse({...base, media: [{kind: 'photo'}]}).success).toBe(false)
  })
  it('requires manual drafts and rejects unexpected evidence references', () => {
    const draft = {title: 'Mismatch', description: 'Compare drawing', location: 'Stairway', category: 'drawing_mismatch', priority: 'high'}
    expect(confirmationInput.safeParse({expectedRevision: 0, drafts: [draft, draft]}).success).toBe(true)
    expect(confirmationInput.safeParse({expectedRevision: 0, drafts: [{...draft, evidenceIds: [id]}]}).success).toBe(false)
    expect(issueAction.safeParse({action: 'resolve', expectedVersion: 3, notes: 'Fixed', evidenceIds: []}).success).toBe(false)
    expect(issueAction.safeParse({action: 'reopen', expectedVersion: 7, reason: ' '}).success).toBe(false)
  })
})

describe('resolution photo validation', () => {
  it('decodes a real PNG and stores a JPEG with a stable digest', async () => {
    const png = await sharp({create: {width: 8, height: 8, channels: 3, background: '#2550aa'}}).png().toBuffer()
    const request = () => new Request('http://localhost', {method: 'PUT', headers: {'Content-Type': 'image/png'}, body: new Uint8Array(png)})
    const first = await validatePhoto(request())
    expect((await sharp(first.photo).metadata()).format).toBe('jpeg')
    expect((await validatePhoto(request())).digest).toBe(first.digest)
  })
  it('rejects active or spoofed files and enforces actual streamed length', async () => {
    const request = (type: string, body: string) => new Request('http://localhost', {method: 'PUT', headers: {'Content-Type': type}, body})
    await expect(validatePhoto(request('image/svg+xml', '<svg/>'))).rejects.toMatchObject({status: 415})
    await expect(validatePhoto(request('image/jpeg', '<svg/>'))).rejects.toMatchObject({status: 415})
    await expect(boundedBody(request('image/png', 'x'.repeat(maxPhotoBytes + 1)), maxPhotoBytes)).rejects.toMatchObject({status: 413})
  })
})
