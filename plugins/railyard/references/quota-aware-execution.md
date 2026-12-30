# Quota-aware execution

## Read the shared allowance

Set pace per dispatch group, even at full quota. Reassess on observed
mid-conversation changes. Batch estimates are local, never fleet-wide
reservations. Keep an eligible PR owner through build, test, repair and settlement. On a confirmed [quota stop](native-selection.md#recovery)
preserve the checkpoint and reselect unfinished work. Add workers only for separable parallel work, significant
context isolation or specialist tools.
Preserve effort, independent review, verification, authority and delivery gates.

Use trusted readings for the serving pool or direct account and destination.
For OCX use only its aggregate routable quota for the authorized provider pool.
Reuse across threads until reset, route change, conflicting evidence or
five minutes after observation, whichever comes first. After expiry, treat ordinary pressure as unknown.
For missing Codex evidence through OCX, [read pace](quota-inputs.md#codex-pace)
only when authorized and outside dispatch. If the aggregate is missing,
proceed with unknown pressure. Share only the result with workers on that
allowance. A verified pool-wide block overrides remaining weekly headroom.

| Weekly share left | Mode | Decision |
| --- | --- | --- |
| Above 50% | balanced | Apply [bounded routing](provider-task-routing.md#bounded-workers) |
| 25–50% | prefer-alternates | Prefer verified alternatives for eligible work |
| 10% to below 25% | reserve | Protect required roles and existing owners. Skip optional fan-out |
| Below 10% | finish | Finish active work first. Skip optional fan-out |

Tighten one row when the remaining share falls below the time fraction
until reset. Never combine separate allowances. A reset date triggers verification.

## Place independent work

Use [cached inputs](quota-inputs.md#placement) with the
[worker router](provider-task-routing.md#host-protocol). Never wait for
telemetry. Exclude pauses, exhausted windows, unresolved binding limits
and unauthorized spend. Unknown pressure ranks with balanced, ahead of
prefer-alternates. Use the tightest known applicable window.

Treat providers equally. Never prefer or penalize a provider by name.
Where the selector leaves a choice open, compare eligible workers by task
fitness, time to acceptance, available capacity and total cost including
coordination, context reuse, retries and review. Prefer one over another
when no worse on all and strictly better on one. Use benchmarks for the
specific task as estimates. Effort labels are provider-specific.
Count a shared allowance once. Among comparable qualified workers, use aggregate spare capacity that
would otherwise expire at reset, after required obligations and within
existing gates. Unknown readings are not spare capacity. Keep provider
locks where required. Count a verified promotion through its current
allowance or effective price once. Never infer extra quota from an offer.

Compare [whole assignments](native-selection.md) at equal
quality. Reserve the acceptance owner and each required independent check
first. For each applicable window deduct attributable demand once for
reserved checks, committed workers and proposed additions. Recompute
after actual work. Skip optional fan-out on a constrained allowance in
reserve or finish mode. Respect exact pins under pressure. Unknown usage
creates no budget or verified headroom.

For native Antigravity models with a confirmed association, prefer reusing
a fresh report already collected from the same gateway. Pass its exact
`ocxPool` and parsed report to
`route(input, "select", { providerQuota: { ocxPool, report } })`.

For the CLI, start one read during preparation in the same trusted shell
(Bash 4.1+ or zsh). Selection waits at most half a second for the pipe,
then proceeds without the report. Do not sleep or write a report file.

```sh
exec {quota_fd}< <(env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy NO_PROXY=127.0.0.1,localhost ocx provider quota --json 2>/dev/null)
# Prepare the request and other inputs in parallel. Do not wait or pass the descriptor to a worker.
node "$router" select --ocx-pool "$OCX_POOL" < request.json 3<&"$quota_fd"
exec {quota_fd}<&-
```

The report stays outside the request and is never stored. Only the
`antigravity-acp` report from `agy-acp:usage`, read under five minutes
ago, applies. `Gem` covers `gemini-*`. `Cla` covers `claude-opus-*` and
`claude-sonnet-*`. Both require the exact `antigravity-acp/` model prefix,
provider and `ocxPool`. The reading only orders comparable choices.
Against unknown capacity, a fresh balanced reading from any provider gets
the same bounded edge in a tie when a compared choice has a reported window.
It never holds, clears or authorizes. A missing, stale or malformed report
leaves selection unchanged.

With a [trusted forecast](quota-inputs.md#optional-native-forecast), assess
each window through reset. Count inherited commitments and batch reservations
once. Check demand before each rolling release. Forecast shortfalls favor
alternatives. Only the current balance can fund an assignment. Prefer
otherwise equivalent work on a fixed window with projected surplus ahead
of its remaining time fraction. Recompute after a queue change, observed
use, confirmed stop or verified refill. Missing evidence earns no surplus
preference. Without forecasts keep ordinary pressure and all holds.

For a confirmed OpenCodex local send limit, follow
[recovery guidance](quota-inputs.md#recovery) and retain existing owners.

Prefer exact effort fit for fixed launchers. At equal fit and pressure
prefer the lowest incremental cost when known for every peer. Balance
ties by shared allowance. Never compare raw percentages across allowances.

## Separate design

Give an open decision its own task and reuse a verified one as a passed
dependency. Route settled implementation as code and tests at its own role
and effort. Split the batch this way on `separate-design`. Never carry the
decision's model or effort into the implementation. Only when a decision is
inseparable from the edit include a `design` output and a `designCheck`
naming its open check in `checks`.

Bind owners to stable task IDs. A new independent task reuses prior proof
and gets a fresh selection. Keep the same writer through fixes.
Use [verified release](provider-handoffs.md#checkpoint-evidence) before
transferring unfinished work.

## Check progress

Include model, effort, acceptance check and first checkpoint in the brief.
Default ordinary coding to Medium. For High or higher add a short concrete
reason naming the judgment, risk or reasoning gap beyond the next lower
effort. Keep routine verification, support, rebases and settled edits
separate from planning and independent review. Compare High with Medium and
XHigh with High on matched acceptance, elapsed time and work, never public
prices. For Persistent run the [prompt
preflight](persistent.md) before selection and after each step or experiment.
Reuse the owner, evidence and limits without adding a monitor.

Reassess after 20 model requests for inquiry, 40 for mechanical or review,
75 for routine work and 150 for complex work. Count retries since assignment
or last reassessment. Without telemetry mark counts unknown and use a
milestone. At these checkpoints include [available team usage](persistent.md#team-usage)
and evaluate advisory [context and compaction signals](#compaction) when
per-worker usage is observed. Compare the remaining checks with cumulative work. If none advanced,
cut optional work and target the actual gap. Renew
the interval, narrow the next check, compact or escalate a specific gap.
A checkpoint never ends the assignment.
For cost measurement or efficiency comparisons, account once at completion
from turn or team counters already available. Count each distinct request
once across the lead and overlapping workers, deduplicate repeated counters
and count wall time once. Include review, repairs, failed attempts and
retries, even when rejected. Divide by the accepted change count. With none
accepted report no per-acceptance result. Report missing counters as unknown
without adding always-on tracking.

Batch inspections. Read only relevant sections and roughly 800 tokens per
result. Keep logs private outside context. Return decisions, evidence,
blockers and available usage per [accepted change](quota-inputs.md#measure-per-accepted-change).
For subscriptions report only observed quota and elapsed time, relative
efficiency on comparable complete work, sample sizes and limitations.
Keep internal estimates private. Account for approved metered charges separately.

## Manage context

Throughout the assignment, keep stable prefixes, instructions and tool
order. Append deltas. Prefer the same eligible worker when observed reuse
and remaining work justify it. Compare a cold rebuild and handoff against
continuation before switching. Check cache reuse from reported reads and never assume it across model or effort changes. Never promise a cache hit. Cached input and
reasoning reuse are distinct. A [model change](https://developers.openai.com/api/docs/guides/prompt-caching/diagnostics#fix-a-cache-miss)
can miss the cache.

Prefer an in-place effort change only when the actual host supports it
and restrictions still hold. Codex native continuation cannot set effort.
Use the [replacement procedure](provider-handoffs.md#changing-settings)
when settings must change there. API capabilities alone grant no access.

- On supported GPT-6+ single-agent [Responses](https://developers.openai.com/api/docs/guides/reasoning#change-reasoning-mid-conversation)
  with the same model, append `configuration_update` and leave request-level
  effort unchanged. Reported effort can remain the original value.
- Check [Claude per-message effort](https://platform.claude.com/docs/en/build-with-claude/effort-per-message)
  support on the active surface.
- Changing [Gemini 4](https://ai.google.dev/gemini-api/docs/caching#cache-invalidators)
  `thinking_level` invalidates the full prefix.
- Direct [DeepSeek caching](https://api-docs.deepseek.com/guides/kv_cache)
  is best effort. Match entire persisted prefixes at input/output boundaries,
  learned common prefixes or fixed token intervals. Check `usage.prompt_cache_hit_tokens`
  and `usage.prompt_cache_miss_tokens`. With tools, [thinking mode](https://api-docs.deepseek.com/guides/thinking_mode)
  requires host-native replay of prior `reasoning_content` from every turn,
  even those without a tool call. Without tools the API ignores it.
  Never export reasoning to handoffs. Distinguish [requested and effective
  effort](native-selection.md#provider-effort).
- [Abliterator](https://abliterator.ai/docs/prompt-caching) reuses exact
  token prefixes. Keep the same conversation for stable endpoint affinity.
- [NEAR AI Cloud](https://docs.near.ai/cloud/guides/prompt-caching) needs
  byte-identical prefixes per deployment. Check Responses
  `usage.input_tokens_details.cached_tokens`.

Do not assume reuse across efforts, models, deployments or providers.

### Compaction

At a settled milestone in a substantial thread (roughly 120k+ tokens),
briefly suggest `/compact` in the final reply only if supported and safe.
Skip near completion, after recent compaction, for short or uncertain follow-up,
or if continuity or savings are uncertain. Stay warm in these cases.
Preserve owner IDs, authority, scope, stops, decisions, constraints, proof
and pending checks. Use existing evidence without extra calls or probes.
Compact or suggest it only if expected savings across future reads of
removable context, accounting for cache reuse, exceed summary work plus
the fresh rebuild of retained context. Include a cold summary when cache
reuse is uncertain.

Keep context and compaction thresholds advisory at existing checkpoints; missing
per-worker telemetry stays `unknown`. When observed on a worker:

- **High context (~180k+ tokens on large-window models):** Apply the cache-aware
  milestone compaction rule above or plan a clean milestone handoff rather than
  coasting to 400k–740k tokens per turn.
- **Repeated compactions (~3+ compactions on the same worker):** Treat as a
  degradation signal; stop feeding incremental follow-ups and perform a
  [verified release](provider-handoffs.md#checkpoint-evidence) (confirmed
  termination, settled writes and effects, preserved reservations and exclusive
  lane transfer) before calling `route.mjs select` for a fresh owner with a
  file-backed summary.

Preserve cache-reuse skips near completion or trivial remaining work, and
respect Persistent and bound-launch handoff exclusions.
