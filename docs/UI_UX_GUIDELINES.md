# UI and UX guidelines

Use the palette, flat surfaces and 4px grid defined here. The ignored local `DESIGN.md` is optional. Fresh clones and CI use these committed guidelines. This is an original field interface. Take issue ownership and history cues from Linear and short, single-task mobile flows from Uber. Use SiteProof's own product identity. [Carbon-inspired reference](https://getdesign.md/ibm/design-md)

| Token | Field UI rule |
| --- | --- |
| Colour | Light theme. Blue #0f62fe for primary actions and focus, #161616 text, #ffffff canvas, #f4f4f4 secondary surfaces, #525252 secondary text. |
| Geometry | 0–4px radius and restrained 1px borders. Use #e0e0e0 for decorative separators and stronger outlines when a boundary conveys function. |
| Type | IBM Plex Sans, then Noto Sans Devanagari and system sans-serif. 16px/1.5 body, 14px supporting labels, 24px page heading. Permit multiline Hindi and Marathi labels. |
| Spacing | 4px grid, 16px mobile gutters, 8–16px control gaps, at least 48×48px primary targets. |
| Accessibility | Target WCAG AA contrast. Use visible offset focus outlines, semantic labels, keyboard flow, status icons with text, and accessible live messages for status changes. |

Start at 360px with a single-column worker screen and bottom navigation for Home, Reports and Work. Keep a visible Report Issue action and persistent connectivity plus queue indicator. Respect the safe area and leave room for the keyboard. Office users get a filterable list and issue detail with timeline and evidence. Reflow lists and metrics on narrow screens. Use responsive charts with corresponding textual counts. Keep controls tied to working actions. Avoid gradients, glass effects, decorative motion and marketing hero layouts.

The worker flow selects an assigned site, opens camera/gallery or voice capture, and accepts text if useful. One content source is sufficient. Offer audio countdown, playback, delete/re-record and a text fallback on device permission failure. Submit first, then show review status and allow draft correction. In the safety flow, show clear instructions to contact qualified personnel immediately.

Use next-intl messages for labels, validation, empty states and statuses in `en-IN`, `hi-IN`, and `mr-IN`. Keep language selection accessible offline. Use locale-aware dates and numbers while preserving original transcript wording and transliterated technical terms where needed.

| State | Visible treatment |
| --- | --- |
| First load / empty | Indicate site loading. If there are no assigned sites, explain who to contact. |
| Offline | Keep capture available after initial setup. Say “Saved on this phone” only after durable storage. |
| Uploading / synced / failed | Show progress, “Submitted” after finalisation, and retry or sign-in guidance on failure. |
| AI processing or unavailable | Show first-class delay and manual draft actions, with original evidence visible. |
| Access or media error | Explain what can be corrected without exposing other records. Preserve recoverable input. |
