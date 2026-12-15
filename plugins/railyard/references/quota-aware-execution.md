# Quota-aware execution

Keep effort, context and checkpoint controls active even at full quota.
Never infer capacity from a subscription or anticipated reset.
The coordinator sets pace once per dispatch group. Keep one PR owner
through build, test, repairs and CE settlement. Reuse that worker while
its context helps. Preserve independent review and all verification,
authority, route and delivery gates at every pace. Add workers only for
separable parallel work, significant context isolation or specialist tools.

## Read the shared allowance

Use current trusted evidence for the actual destination and account.
For a new group spending Codex quota through OCX, use the following
pipeline when that evidence is missing and quota reads are authorized.
Resolve the script relative to this reference. Run from a trusted shell
with the destination's normal OCX setup. Keep the roster and diagnostics
out of transcripts. In PowerShell replace `2>/dev/null` with `2>$null`.
Never persist or forward the input.

```sh
ocx account list openai --quota --json 2>/dev/null | node ../skills/orchestrate/scripts/quota.mjs routine
```

Use OCX's shared runtime cache across threads. A cache miss can contact
the provider. Do not force refresh, make inference probes, change account
settings or run this at startup or per turn. Pass only the result to
workers on the same allowance. Reuse it for up to five minutes or reset,
whichever comes first. Recheck before expensive extensions or new fan-out
after expiry, account changes or conflicting evidence.

The helper subtracts weekly usage from 100 for the active OpenAI account.
OCX notes, including a pool pin in direct mode, make the allowance unknown.
Do not sum pool percentages or assume that another account is available.
Reset is Unix seconds. Tighten by one row when the weekly share left is
below the share of the week until reset. With 20% remaining, six days
calls for finish and two hours for reserve.

| Remaining | Mode | Dispatch decision |
| --- | --- | --- |
| Above 50% | balanced | Use normal [bounded routing](provider-task-routing.md#bounded-workers) |
| 25–50% | prefer-alternates | Place eligible bounded work on verified alternatives first |
| 10% to below 25% | reserve | Also reserve Astra for required roles, judgment, integration and difficult repairs. Serialize optional Astra work |
| Below 10% | finish | Also finish active work first. Defer optional expensive fan-out |

Treat unknown readings per candidate. Exclude that candidate from optional
placement if its account binding is uncertain or evidence is stale, missing
or contradictory. Keep one owner and required review. A blocked required route stays blocked.
Never lower required effort or substitute a provider to fit the pace.

## Place independent work

Use the same offline decision in every harness. Before splitting an
assignment, keep the owner for small, coupled or uncheckable work.
For an independent unit, filter [eligible routes](provider-task-routing.md#bounded-workers)
first. Exclude denied, unproven, paused, unsupported and wrong-account
routes. Confirm permission, destination, model, effort, tools, data class
and subscription billing without overage. Keep required roles, explicit
model choices, engine locks and active assignments outside optional placement.

Pass one JSON object to `node ../skills/orchestrate/scripts/quota.mjs place`
on stdin. This offline example exercises a test assignment
with two already qualified workers and simulated readings.

```sh
helper=../skills/orchestrate/scripts/quota.mjs
now=$(date +%s)
echo "{\"task\":\"tests\",\"independent\":true,\"checkable\":true,\"observedAt\":$now,
\"eligible\":[\"openai\",\"anthropic\"],\"capacity\":[
{\"provider\":\"openai\",\"weekly\":{\"remaining\":12,\"reset\":$((now+3600))}},
{\"provider\":\"anthropic\",\"weekly\":{\"remaining\":85,\"reset\":$((now+3600))}}]}" | node "$helper" place
```

Use `implementation`, `tests` or `mechanical`. Mark a small edit with
`small:true`. Mark `independent:true` only for disjoint scope with no
shared decisions or required context rebuild, and `checkable:true` only
with a concrete acceptance test. Set `complex:true` for high effort.
For required role checks use `review` (complex for xhigh), `adversarial`
or `integration`. Keep stronger requirements in force.

Supply current host readings directly. Each `weekly` or `5h` window has
percent remaining and Unix reset seconds. Pass the oldest observation in
Unix seconds as `observedAt`. Reuse sanitized windows within the same
dispatch group for up to five minutes or reset. Recheck on account or
route changes. Never invent missing values. Include every applicable
short window. Gemini requires both. For a different duration use
`short` with `remaining`, `reset` and duration in `seconds`. Reject a candidate if another
unrepresented limit might prevent its use.

Apply the pacing table independently to each window using its own duration.
The tightest band governs. Prefer balanced then prefer-alternates. Exclude
reserve and finish from optional placement. Within a band prefer Neon,
Opus, then Astra for implementation and tests, or Astra low, Opus, then
Neon for mechanical work. Percentages across providers do not measure
equivalent work. Add `flash` and `paidFlash:true` only for an approved,
verified mechanical route with a confirmed budget. Use it only when
every eligible subscription has confirmed pressure or exhaustion.

- `assign` selects a family and effort. Resolve the current model on the
  qualified route, confirm its settings and tell the user which will run.
- `retain` keeps the assignment with one qualified owner. This includes
  missing telemetry or an unavailable helper. Suppress only optional
  additional handoffs. Still assign the initial owner and mandatory review.
- `blocked` stops that dispatch. Required roles still need a verified
  Astra route. Missing quota alone does not block required work.

### Optional readers

No provider CLI is required for placement. When authorized and serving the
same account, these commands normalize individual readings for `capacity`.
Use OCX only for its own active accounts. Use Antigravity for its Gemini
Models pool. Some readers lack timestamps, so use fresh inputs only.

```sh
helper=../skills/orchestrate/scripts/quota.mjs
ocx account list openai --quota --json 2>/dev/null | node "$helper" capacity openai
ocx account list anthropic --quota --json 2>/dev/null | node "$helper" capacity anthropic
agy usage --json 2>/dev/null | node "$helper" capacity gemini
```

Record the decision with accepted outcomes, corrections and attributable
usage by provider for [comparable tasks](#measure-per-accepted-change).

## Check progress

Name the selected model and effort, reason for unusually high effort,
acceptance check and initial request checkpoint in the brief. The helper
accepts inquiry (20), mechanical (40), routine (75), complex (150) or
review (40). For Persistent apply the [prompt preflight](persistent.md)
before selection and after each step or experiment. Reuse the same owner, evidence
and limits. No separate monitoring worker is needed.

Count model requests since assignment or last reassessment from available
telemetry, including retries. An optional count after the role sets
`reassess` at the checkpoint. Without counters, use a named milestone and
mark counts unknown. These are planning intervals. At each checkpoint
compare verified progress to remaining work and cost. Continue with a
fresh interval when productive, narrow the next check, compact when it
pays, or escalate a specific gap. Never abandon work at a checkpoint.

## Manage context

Batch independent inspections. Default to excerpts around 800 tokens per
tool result. Keep full logs privately outside context for targeted follow-up.
Read only needed references, keep stable prefixes and return decisions,
evidence and blockers.

For large contexts (roughly 120k+), preserve a warm prefix near completion.
Estimate future requests times removable tokens times observed blended
input price (cache hit fraction × cached rate plus miss fraction × fresh
rate). Compact only when that exceeds summary input and output plus fresh
rebuild of retained context, including a cold summary if cache reuse is
uncertain. Preserve authority, decisions, constraints and verification
evidence. Stay warm if estimates or handoff fidelity are uncertain.

## Measure per accepted change

Use comparable cohorts by task type, complexity and scope. Count each
verified outcome once. Sum all attributable Codex consumption including
coordinator, children, failed attempts, independent review, integration,
repairs and downstream rework. Include rejected work in totals. Return
available usage and request counts with the outcome. Deduplicate overlapping
parent totals and child records. Report alternate spend and elapsed time
alongside. Use one consistent unit, preferring attributable metered usage.
Label fixed-rate token-cost estimates separately as proxies. Shared quota
deltas alone cannot attribute concurrent work.

Pipe a local aggregate like this to the same helper with `compare`:

```json
{"baseline":{"consumption":200,"accepted":2},"current":{"consumption":90,"accepted":3},"qualityPreserved":true}
```

Savings equal one minus the ratio of consumption per accepted change.
Minimum 50%, target 70%. Set `qualityPreserved` only with comparable
coverage and evidence of unchanged review and verification gates, no
worse acceptance rate, rework, regressions or escaped defects over the
same follow-up window. Report sample sizes and missing evidence. Unknown
quality or incomplete usage cannot establish success. These are goals,
not measured savings.
