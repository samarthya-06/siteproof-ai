import {GoogleGenAI} from '@google/genai'

try {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey?.trim()) throw new Error()
  delete process.env.GOOGLE_API_KEY
  const sdk = new GoogleGenAI({
    apiKey, vertexai: false, httpOptions: {baseUrl: 'https://generativelanguage.googleapis.com', timeout: 10_000},
  })
  const models = []
  for await (const model of await sdk.models.list()) {
    if (/^models\/gemini-[a-z0-9.-]+$/.test(model.name ?? '') && model.supportedActions?.includes('generateContent')) {
      models.push(model.name.slice('models/'.length))
    }
  }
  if (!models.length) throw new Error()
  console.log(models.sort().join('\n'))
} catch {
  console.error('Gemini model listing failed. Check the configured key and network access.')
  process.exitCode = 1
}
