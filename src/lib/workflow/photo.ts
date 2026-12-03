import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {WorkflowError} from './data'

export const maxPhotoBytes = 3 * 1024 * 1024

export async function boundedBody(request: Pick<Request, 'headers' | 'body'>, max: number) {
  if (Number(request.headers.get('content-length')) > max) throw new WorkflowError(413)
  const reader = request.body?.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (reader) {
      const {done, value} = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > max) {
        await reader.cancel()
        throw new WorkflowError(413)
      }
      chunks.push(value)
    }
  } finally {
    reader?.releaseLock()
  }
  return Buffer.concat(chunks, size)
}

export async function validatePhoto(request: Request) {
  const declared = request.headers.get('content-type')?.split(';')[0]
  if (declared !== 'image/jpeg' && declared !== 'image/png') throw new WorkflowError(415)
  const raw = await boundedBody(request, maxPhotoBytes)
  let photo: Buffer
  try {
    const image = sharp(raw, {limitInputPixels: 12_000_000, failOn: 'warning'})
    const {format, pages} = await image.metadata()
    if ('image/' + format !== declared || (pages ?? 1) !== 1) throw new WorkflowError(415)
    photo = await image.rotate().resize({width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true}).jpeg({quality: 82}).toBuffer()
  } catch {
    throw new WorkflowError(415)
  }
  if (photo.length > maxPhotoBytes) throw new WorkflowError(413)
  return {photo, original: raw, digest: createHash('sha256').update(raw).digest('hex')}
}
