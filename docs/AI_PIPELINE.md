# AI pipeline

Call providers from server-only modules after report finalisation and authorisation. Provider output is advisory. The original report and evidence remain available during processing and failures.

```ts
interface SpeechToTextProvider {
  transcribe(input: ValidatedAudio, signal: AbortSignal): Promise<Transcript>
}

interface IssueExtractionProvider {
  extract(input: AuthorisedReportContext, signal: AbortSignal): Promise<unknown>
}
```

`ValidatedAudio` carries bytes, verified container and duration. `Transcript` carries original-language text, detected language if returned, and minimal provider metadata. `AuthorisedReportContext` contains only approved evidence, optional transcript and notes, allowed reference IDs and minimal site/project context. Parse the extraction result immediately at the boundary.

## Transcription

Sarvam's synchronous multipart REST endpoint is `POST https://api.sarvam.ai/speech-to-text`, authenticated with `api-subscription-key`. Start by testing configured `SARVAM_STT_MODEL=saaras:v4` in original-language transcribe mode with automatic language detection. Test Marathi, Hindi, English, Gujarati and code-mixed clips. Compare codemix mode on bilingual fixtures before considering it for a specific input. Preserve the original audio and original transcript even if a human edits a review copy.

Use v4 keyterms when available: glass, aluminium, railing, balustrade, base channel, clamps, anchor bolts, handrail, spigot, gasket, fabrication, installation, millimetres, site measurement and drawing mismatch. The current REST guide documents v4 and keyterms; the linked agent skill still describes v3. Recheck both and test the exact multipart parameters against the approved account before implementing. [REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api) · [Meta-prompt guide](https://docs.sarvam.ai/api-reference/metaprompt) · [Official speech-to-text skill](https://github.com/sarvamai/skills/blob/main/speech-to-text/SKILL.md)

Use `MediaRecorder.isTypeSupported` and inspect the actual emitted MIME. Test WebM/Opus on Android Chrome and MP4/AAC on Safari; probe Ogg/Opus if emitted. Browser and provider lists alone do not prove a codec/container pair works. Stop at 30 seconds, show permission or unsupported-device fallback, and enforce size, MIME, container and duration server-side before calling Sarvam. Record request ID if available, model, language, mode, duration, elapsed time and sanitised failure metadata.

## Extraction and evidence

Use the official `@google/genai` SDK and a configured `GEMINI_FLASH_MODEL`. Review stable Flash options for image input and structured output, then test the account's model list and an authorised text/photo request. Keep model settings and `SARVAM_API_KEY` / `GEMINI_API_KEY` server-only. [Models](https://ai.google.dev/gemini-api/docs/models) · [Structured output](https://ai.google.dev/gemini-api/docs/structured-output)

Return a bounded array of proposals with title, description, reported location or null, category, suggested priority, suggested department or null, quantities/measurements with value and unit if given, evidence references, missing-information list, and `humanReviewRequired: true`. Each factual claim has a source kind (worker text, transcript or photo observation) and evidence reference. Keep regional-language translation separate from original wording. A photo observation can describe what is visible. Measurements, quantities and location require explicit worker-source evidence. Unknowns stay null or appear under missing information.

Validate with strict server-side Zod checks, then resolve references against the report's supplied evidence set. Check source kind, report ownership, reference IDs and any quoted transcript/text segment. Reject unknown enums, refs and invalid shapes. Human review checks factual meaning, translation and inferred observations because schema validity cannot establish factual accuracy. Treat all uploaded content as data, with no access to execution, external tools or assignment permissions.

## States, retries and cost

| State | Allowed next state and trigger |
| --- | --- |
| Pending | Transcribing when audio is present, Extracting when there is no audio, or Skipped for manual-only handling. An authorised request acquires the lease. |
| Transcribing | Extracting after a valid transcript, or Failed on a stage error/expired lease. Extracting can await the next foreground request. |
| Extracting | Ready after schema and evidence checks, or Failed on error/expired lease. |
| Failed | Resume failed stage if eligible, or Skipped for manual review. A successful transcript stays available for extraction retries. |
| Ready / Skipped | Terminal for the current processing generation. Manual review and confirmation remain independent. |

Only the current lease may write a result. Supervisor confirmation moves unfinished processing to Skipped in the confirmation transaction and invalidates outstanding leases. Confirmation leaves Ready or Skipped terminal. Reject requests for unfinalised or confirmed reports, premature retries, duplicate active claims and illegal stage jumps. Limit each stage to three attempts by default with backoff and jitter for network/429/5xx, bounded by remaining runtime and quota. Proposed timeouts are 15 seconds for Sarvam and 25 for Gemini, to be measured in Phase 5. Handle malformed output, auth failure, exhausted credits and timeout with a visible manual draft option. Log aggregate duration, request counts, token usage where available and estimated cost without transcript or image contents.

Use available trial credits/free quotas, check terms, cap spend and request volume, and exercise real providers only with approved demo inputs. Account access, model entitlements, credits and actual API behaviour remain unverified in Phase 0. [Sarvam pricing](https://www.sarvam.ai/api-pricing) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
