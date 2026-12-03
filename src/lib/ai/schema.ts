import {z} from 'zod'
import {reviewDraft, type ReviewDraft} from '../workflow/domain'

const literal = (max: number) => z.string().min(1).max(max)
const sourceId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
const reference = z.strictObject({
  kind: z.enum(['notes', 'transcript', 'photo']),
  evidenceId: sourceId,
  quote: literal(500).nullable(),
  observation: literal(500).nullable(),
})
const reported = z.strictObject({value: literal(160), referenceIndex: z.number().int().min(0).max(7)})
export const extractionSchema = z.strictObject({
  proposals: z.array(reviewDraft.omit({location: true}).extend({
    location: reported.extend({
      value: literal(160).describe('English translation or Latin-script transliteration of the reported location'),
      sourceValue: literal(160).describe('Exact original-language location phrase from the cited quote'),
    }).nullable(),
    suggestedDepartment: literal(120).nullable(),
    measurements: z.array(reported.extend({unit: literal(32).nullable()})).max(8),
    references: z.array(reference).min(1).max(8),
    missingInformation: z.array(literal(160)).max(8),
    humanReviewRequired: z.literal(true),
  })).max(5),
})
export type Proposal = z.infer<typeof extractionSchema>['proposals'][number]
export type ExtractionContext = {
  notes: {id: string; text: string} | null
  transcript: {id: string; text: string} | null
  photos: {id: string; jpeg: Buffer}[]
  departments: string[]
}

export function validateExtraction(input: unknown, context: ExtractionContext): Proposal[] {
  return extractionSchema.refine(({proposals}) => proposals.every(proposal => {
    const {references, location, measurements, suggestedDepartment, missingInformation} = proposal
    if ([proposal.title, proposal.description, location?.value ?? ''].some(text => /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text))) return false
    if (suggestedDepartment !== null && !context.departments.includes(suggestedDepartment)) return false
    if (missingInformation.some(item => !item.trim())) return false
    if (!references.every(({kind, evidenceId, quote, observation}) => {
      if (kind === 'photo') return quote === null && Boolean(observation?.trim()) && context.photos.some(photo => photo.id === evidenceId)
      const source = context[kind]
      return observation === null && quote !== null && Boolean(quote.trim()) && source?.id === evidenceId && source.text.includes(quote)
    })) return false
    return [...(location ? [{...location, value: location.sourceValue, unit: null}] : []), ...measurements].every(claim => {
      const quote = references[claim.referenceIndex]?.quote
      const {unit} = claim
      if (!quote || !claim.value.trim() || (unit !== null && !unit.trim())) return false
      const word = '[\\p{L}\\p{M}\\p{N}]'
      const value = RegExp.escape(claim.value)
      const suffix = unit === null ? '' : '\\s*' + RegExp.escape(unit)
      // Decimal and fraction separators cannot turn a substring into a reported quantity.
      return new RegExp('(?<!' + word + '|\\p{N}[.,/])' + value + suffix +
        '(?!' + word + '|[.,/]\\p{N})', 'u').test(quote)
    })
  })).parse(input).proposals
}

export type ReportAI = {
  status: 'pending' | 'transcribing' | 'extracting' | 'failed' | 'ready' | 'skipped'
  stage: 'transcribe' | 'extract'
  transcription_attempts: number
  extraction_attempts: number
  lease_expires_at: string | null
  retry_at: string | null
  error_code: 'timeout' | 'malformed' | 'configuration' | 'unavailable' | 'evidence' | null
  transcript: string | null
  transcriptionModel: string | null
  extractionModel: string | null
  proposals: Proposal[] | null
  draft_revision: number
  review_drafts: ReviewDraft[] | null
}
