import sharp from 'sharp'
import {describe, expect, it} from 'vitest'
import {confirmationInput, deadlineInputValue, groupResolutionPhotos, issueAction, reportInput} from '../src/lib/workflow/domain'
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


describe('issue detail presentation', () => {
  it('separates current, historical and unlinked evidence', () => {
    const current = {id: 'current', work_cycle: 2, resolution_version: 9}
    const historical = {id: 'historical', work_cycle: 1, resolution_version: 5}
    const unlinked = {id: 'unlinked', work_cycle: 2, resolution_version: null}
    const photos = [historical, current, unlinked]
    expect(groupResolutionPhotos(photos, 2)).toEqual({current: [current], historical: [historical], unlinked: [unlinked]})
    expect(groupResolutionPhotos(photos, 3)).toEqual({current: [], historical: [historical, current], unlinked: [unlinked]})
  })

  it('prefills the same instant in the browser timezone without losing precision', () => {
    const saved = '2027-01-30T04:30:12.345Z'
    expect(new Date(deadlineInputValue(saved)).toISOString()).toBe(saved)
    expect(deadlineInputValue(null)).toBe('')
  })
})
