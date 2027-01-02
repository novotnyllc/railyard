# Visual UI verification

For visual UI checks in T3, include the worker instructions in each relevant brief. Relay evidence through intermediate leads.

Before each visual report or cleanup, match the UI claim to a verified
inline screenshot of the actual state. A chart, `view_image` or another
state’s receipt cannot cover the claim. Reuse a confirmed match. Otherwise
deliver it now or explicitly report the gap. Skip this for nonvisual work.

- Workers return representative screenshots of the states checked, including relevant failures, with short captions and lead-readable private paths or attachments. Transfer across hosts only through approved channels. Inspect, crop or redact before sharing. Exclude secrets, unrelated data and hidden metadata. If unsafe or prohibited, omit the image and explain the gap. Stage selected files outside disposable worktrees until the lead confirms delivery and owns cleanup. Remove other scratch immediately.
- Only the lead in the user-facing thread presents the selection, including for solo checks. Recheck privacy and relevance. Batch once per result. Use self-contained HTML with embedded PNG data, accessible labels and escaped captions. Inspect the `html_preview` pixels. Proceed only if every selected image is visible and readable and contentHeight is 80–2000 px. Otherwise fix the layout or embedding and preview again, or report failed delivery below. Call `html_render` with the same HTML and preview height. Require success and a nonempty `htmlRender.attachmentId` or equivalent verified durable inline attachment. `view_image`, previews, worker posts and temporary links do not deliver evidence.
- Record the receipt with the result before removing task-owned copies. On resume or uncertain delivery, reconcile existing receipts and thread attachments before retrying. Never repost confirmed evidence or message the thread to wake yourself. If unsupported, failed or unconfirmed, report the delivery gap separately from the UI result. Retain only permitted, undelivered evidence privately for retry and identify its location to the owner. Never cite deleted paths.

## Light, dark, and accessible UI

- **System-default light and dark mode:** Wherever a product, website, documentation site, or app supports color schemes, support both light and dark modes and follow the system default (`prefers-color-scheme` or native OS theme) by default. An optional manual override may layer on top, never replace the system default as the initial state. Verify contrast, readability, and diagrams or media in both modes.
- **3-tier proportional accessibility:**
  - *Tier 1 (throwaway demos, quick experiments, internal scripts):* Basic hygiene only (semantic elements, readable contrast); zero ceremony; never spawn `railyard-accessibility-specialist`.
  - *Tier 2 (public/shipping products, websites, docs, desktop/mobile apps):* Built-in baseline required across Product Designer, Software Engineer, Technical Writer, Independent Quality Lead, and first-push review (keyboard navigation, visible focus, semantic labels and headings, WCAG contrast in light and dark modes, text scaling, reduced motion, and accessible alt text and link text).
  - *Tier 3 (complex public UIs, custom widgets, assistive-tech workflows, games, high-stakes public tools):* Conditionally recruit `railyard-accessibility-specialist` (and domain SMEs if needed) for deep assistive-technology, platform-semantics, or game verification.
