# Quota helper inputs

Use [execution policy](quota-aware-execution.md) for pace, placement and
checkpoints. Resolve the Node helper relative to this reference.

## Placement

Use fresh host readings or [optional readers](#optional-readers). Replace
example values with verified evidence, including timestamps in Unix seconds.

```json
{
  "task": "tests",
  "independent": true,
  "checkable": true,
  "observedAt": 1700000000,
  "eligible": ["anthropic", "flash"],
  "capacity": [
    {"provider": "anthropic", "weekly": {"remaining": 80, "reset": 1700003600}, "incrementalCostUsd": 0.1},
    {"provider": "flash", "weekly": {"remaining": 75, "reset": 1700003600}, "incrementalCostUsd": 0.01}
  ]
}
```

- Use `implementation`, `tests` or `mechanical` for optional work. Require
  disjoint scope for `independent` and a concrete acceptance test for
  `checkable`. Mark small edits `small:true` and complex
  work `complex:true`. Use `review`, `adversarial` or `integration` for required roles.
- List eligible providers once in fit order (`openai`, `gemini`, `anthropic`,
  `flash`). Give one capacity record each with the oldest observation time
  at the top level. Set `unavailable:true` for pauses or unrepresented limits.
  Omit extra fields.
- Each window has percent `remaining` and Unix `reset` seconds. Include
  `weekly`, applicable `5h` (both required for Gemini subscriptions) and
  any other `short` window with duration `seconds`. The tightest band governs.
- For any account without windows, `budgetFits:true` means verified available
  funds cover the unit including retries within existing authority. It cannot
  override windows. Optional `incrementalCostUsd` estimates the extra charge
  for identical work. Omit unknown prices. Use zero only for verified included
  usage without overage. Never substitute list prices.

## Codex pace

Run only authorized readers in a trusted shell with the destination's
normal setup. OCX shares a runtime cache across threads. A miss may contact
the provider. Never force refresh, probe inference, change account settings
or read at startup or per turn. Keep rosters and diagnostics out of transcripts.
Never persist or forward input. In PowerShell replace `2>/dev/null` with `2>$null`.

```sh
ocx account list openai --quota --json 2>/dev/null | node ../skills/orchestrate/scripts/quota.mjs routine
```

The helper uses 100 minus active OpenAI weekly usage. OCX notes including
a direct-mode pool pin make pace unknown. Choose `inquiry`, `mechanical`,
`routine`, `complex` or `review`. Append a request count for `reassess`.

## Optional readers

No provider CLI is required. Apply the
[reader safeguards](#codex-pace). Use OCX for its own active accounts and
Antigravity for its Gemini Models pool only when they serve the assignment.
Some inputs lack timestamps. Normalize fresh readings individually.

```sh
helper=../skills/orchestrate/scripts/quota.mjs
ocx account list openai --quota --json 2>/dev/null | node "$helper" capacity openai
ocx account list anthropic --quota --json 2>/dev/null | node "$helper" capacity anthropic
agy usage --json 2>/dev/null | node "$helper" capacity gemini
```

## Measure per accepted change

Compare like tasks by type, complexity and scope. Record routing decisions,
outcomes, corrections, usage and requests by provider. Count each verified
outcome once. Sum attributable Codex usage across coordination, children,
failures, rejected work, independent review, integration, repairs and
downstream rework. Deduplicate overlapping totals. Report alternate spend
and elapsed time alongside. Prefer one metered unit. Label fixed-rate token
estimates separately as proxies. Shared quota deltas cannot isolate concurrent work.

Pipe a local aggregate to `node ../skills/orchestrate/scripts/quota.mjs compare`.

```json
{"baseline":{"consumption":200,"accepted":2},"current":{"consumption":90,"accepted":3},"qualityPreserved":true}
```

Savings equal one minus the ratio of consumption per accepted change.
The minimum goal is 50%, target 70%. Set `qualityPreserved` only for
comparable coverage, unchanged review and verification gates and no worse
acceptance, rework, regressions or escaped defects over the same follow-up
window. Report sample sizes and gaps. Incomplete usage or unknown quality
cannot establish savings.
