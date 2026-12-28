# Visual UI verification

For visual UI checks in T3, include the worker instructions in each relevant brief. Relay evidence through intermediate leads.

Before each visual report or cleanup, match the UI claim to a verified
inline screenshot of the actual state. A chart, `view_image` or another
state’s receipt cannot cover the claim. Reuse a confirmed match. Otherwise
deliver it now or explicitly report the gap. Skip this for nonvisual work.

- Workers return representative screenshots of the states checked, including relevant failures, with short captions and lead-readable private paths or attachments. Transfer across hosts only through approved channels. Inspect, crop or redact before sharing. Exclude secrets, unrelated data and hidden metadata. If unsafe or prohibited, omit the image and explain the gap. Stage selected files outside disposable worktrees until the lead confirms delivery and owns cleanup. Remove other scratch immediately.
- Only the lead in the user-facing thread presents the selection, including for solo checks. Recheck privacy and relevance. Batch once per result. Use self-contained HTML with embedded PNG data, accessible labels and escaped captions. Inspect the `html_preview` pixels. Proceed only if every selected image is visible and readable and contentHeight is 80–2000 px. Otherwise fix the layout or embedding and preview again, or report failed delivery below. Call `html_render` with the same HTML and preview height. Require success and a nonempty `htmlRender.attachmentId` or equivalent verified durable inline attachment. `view_image`, previews, worker posts and temporary links do not deliver evidence.
- Record the receipt with the result before removing task-owned copies. On resume or uncertain delivery, reconcile existing receipts and thread attachments before retrying. Never repost confirmed evidence or message the thread to wake yourself. If unsupported, failed or unconfirmed, report the delivery gap separately from the UI result. Retain only permitted, undelivered evidence privately for retry and identify its location to the owner. Never cite deleted paths.
