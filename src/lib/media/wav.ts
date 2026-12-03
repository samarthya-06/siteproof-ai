export const voiceRate = 16_000
export const voiceSeconds = 30
const wavHeaderBytes = 44

export function encodeVoice(samples: Int16Array) {
  const bytes = new Uint8Array(wavHeaderBytes + samples.length * 2)
  const header = new DataView(bytes.buffer)
  const tag = (offset: number, text: string) => bytes.set(new TextEncoder().encode(text), offset)
  tag(0, 'RIFF')
  header.setUint32(4, bytes.length - 8, true)
  tag(8, 'WAVEfmt ')
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, voiceRate, true)
  header.setUint32(28, voiceRate * 2, true)
  header.setUint16(32, 2, true)
  header.setUint16(34, 16, true)
  tag(36, 'data')
  header.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, index) => header.setInt16(wavHeaderBytes + index * 2, sample, true))
  return bytes
}

export function voiceDuration(bytes: Uint8Array) {
  const payload = bytes.length - wavHeaderBytes
  if (payload <= 0 || payload % 2 || payload > voiceRate * 2 * voiceSeconds) return null
  // Validate the exact mono PCM container emitted by this app, including both declared sizes.
  const expected = encodeVoice(new Int16Array(0)).slice(0, wavHeaderBytes)
  const fields = new DataView(expected.buffer)
  fields.setUint32(4, bytes.length - 8, true)
  fields.setUint32(40, payload, true)
  if (!expected.every((byte, offset) => bytes[offset] === byte)) return null
  return Math.ceil(payload * 1000 / (voiceRate * 2))
}
