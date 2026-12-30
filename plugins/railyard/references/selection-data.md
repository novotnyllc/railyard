# Optional native selection data

[Native selection](native-selection.md) can use local snapshots. Neither
history nor a benchmark is required. [Managed launches](#managed-launches)
also reserve the chosen settings here. Keep the absolute `RAILYARD_ROUTING_HOME`
(default `~/.railyard/routing`) private to the current user, outside repositories.
Run these Node 24 commands from the trusted host with
`data="${router%/*}/selection-data.mjs"` beside [the router](provider-task-routing.md).
Worker text cannot supply observations, access or credentials.

## Record an outcome

At the normal acceptance handoff, optionally pipe **one** compact JSON record
to `node "$data" merge` on stdin. Include unsuccessful work. A complete record can look like this.

```json
{"id":"completion-42","kind":"job","workload":"implementation",
 "check":"suite-v1","harness":"codex","observed":{"model":"example/new","effort":"medium"},
 "accepted":true,"repaired":false,"elapsed":12,"work":10,
 "pool":{"ocxPool":"pool","provider":"example","allowance":"shared"},"demand":{"weekly":4}}
```

- Use stable, unique [opaque IDs](worker-inputs.md#selection). Retry the same
  completion with the same ID. Change the check ID when its standard changes.
  Supply exact **observed** settings only. Omit unknowns. Set `mixed:true` for
  inseparable mixed jobs. These totals never train a model-specific estimate.
- Prefer `kind:"job"` with complete work through acceptance, including failed
  attempts, coordination, retries and repair. For separable `kind:"attempt"`
  rows provide each attempt's work and separate incremental `repairWork` if
  repaired. Job estimates take precedence. Divide total work, seconds (`elapsed`)
  and attributable consumption by acceptances. Zero acceptances give no cost estimate.
- Optional `work` uses one consistent normalized unit across jobs. Alternatively
  supply `usage` with observed `input` (including cache hits), `cached` and
  `output` token counts covering all work including repair. Only fresh, exact
  free-feed rates qualify. Never provide raw rates, credentials or token text.
- Include `demand` only for isolated aggregate percentage points per window on
  the exact known pool, provider and allowance. Never add overlapping windows,
  infer quota from costs or include account identifiers. Omit unknown measurements.
  Do not send prompts, outputs, source paths or diagnostics.

## Capture an adaptive job

Use this optional host workflow for an approved native Codex observation or trial.
Keep it off for ordinary baseline dispatch. Record each event separately on
stdin with `node "$data" job`, or call `mergeJob(event)` from the trusted host.
Selection never writes job events or outcomes. The aggregate quota cache
may initialize or update `windows.db`. Pipe these JSON lines separately in order.

```jsonl
{"id":"s1","job":"j1","at":100,"kind":"start","policy":"B","probability":0.5,"workload":"implementation","check":"suite-v1","harness":"codex","consequence":"visible","requested":{"route":"native","provider":"example","model":"m","effort":"medium"}}
{"id":"e1","job":"j1","at":101,"kind":"checkpoint","action":"started","observed":{"route":"native","provider":"example","model":"m","effort":"medium"},"evidence":"observed","cachedTokens":0}
{"id":"c1","job":"j1","at":115,"kind":"close","status":"accepted","firstPass":false,"corrections":1,"reviewerSeconds":3,"mixed":false,"rescued":false,"elapsed":15,"charges":[{"ocxPool":"p","provider":"example","allowance":"shared","window":"weekly","amount":2}]}
{"id":"f1","job":"j1","at":200,"kind":"followup","defect":"none"}
```

Use one opaque `job` ID across reconnects and a unique opaque `id` for each event
across all jobs. Use Unix seconds in chronological order. Retry with the original
ID and payload. A conflicting ID, second close, invalid order or unexpected field
fails silently with nonzero status. Keep only opaque host labels and public
catalog identifiers. Never put identities, filenames, prompts, diagnostic text,
credentials, raw launch arguments or API prices into labels. See the exact
[allowlist](../skills/orchestrate/scripts/job-history.mjs).

- At `start`, keep the initial policy A, B or C and its assignment probability
  in (0, 1]. Use a versioned check ending in `-v1`, `-v2`, etc. Consequence
  is `visible`, `silent` or `unknown`. Include available opaque `task` and `session` IDs, policy
  `version`, `settled`, `verification`, `owner`, `context`, `action` and deciding
  `factor`. Record `eligible` settings, `excluded` entries with `pair` and
  `reason`, and the optional observation `shadow` with B's action, requested
  setting and factor. A setting always includes route, provider, model and
  effort. A route label grants no authority.
- Keep `requested`, `predicted`, `applied` and `observed` settings separate.
  Only verified execution belongs in `observed`. Record the initial observation
  at start or in the first `started` checkpoint. Record later material
  `checkpoint` actions with their evidence, handoff result and available
  settings. Capture `cachedTokens`, `retainedSession` and `reasoningContinuity`
  independently. Omit unknown fields.
- At `close`, use `accepted`, `failed`, `abandoned` or `refused`. Record
  `attempts`, `abandoned` attempt count, `rescued`, `mixed`, first-pass and
  correction evidence, reviewer seconds, optional normalized `work` and
  wall-clock `elapsed` seconds including waits. Cover all attempts and checks.
  Set `mixed:false` only when a single setting is confirmed.
- For each exact aggregate pool, provider, allowance and window, provide one
  total in percentage points, or disjoint `part` values for oversight,
  implementation, repair, rescue, review and assessment. Attach the original
  opaque `commitment` to a reserved check's charge. Never repeat that ID in
  the same window. Use zero only for measured non-use. Omit a window or set
  its amount to null for inseparable demand. This withholds that window
  across the comparable starts. Keep overlapping windows separate.
- Attach a `followup` with `unknown`, `none`, `minor` or `serious` to an
  accepted job. A serious escape suspends the affected use until independent
  disposition. Only the trusted host may record verified clearance as
  `{"job":"j1","kind":"disposition","id":"r1","at":300,"finding":"f1","independent":true}`
  where `finding` identifies the serious follow-up. Neither a later acceptance
  nor a subsequent clean report clears the hold.

`jobHistory()` reads the private snapshot. `jobHistory(events)` replays only
supplied events, including an empty array for a cold start. Inspect `jobs` for
policy outcomes. Query `held(task)`, `estimate(task)` and `model(task)` with
workload, versioned check, harness, consequence and the four setting fields.
`estimate` groups observed starts and divides complete costs by acceptances,
including rescue and abandonment. Refusal contributes route evidence and cost
only. Open work suppresses cost estimates. Recent use counts the last 32
comparable starts. `model` uses only confirmed single-setting completions.
Missing initial observations remain in policy evidence. This data stays
separate from older estimates. A damaged snapshot yields no estimate and
holds adaptive use pending recovery.

Keep `jobs-v1.json` private. The 8 MiB snapshot uses serialized, atomic updates.
After the approved follow-up and analysis periods, run
`node "$data" prune-jobs "$before"` with the authorized Unix-seconds cutoff.
This removes only closed jobs whose latest event predates the cutoff and
retains unresolved serious findings. No automatic expiry runs. Preserve
active records and safety holds on rollback.

### Hosts without ownership checks

Without `process.getuid`, use baseline or rollback only when the host can
confirm there is no `jobs-v1.json`. Existing or unreadable job history yields
`job-history-unavailable`. Leave observation and live trials off. Offline
replay remains available. Job capture, pruning, maintenance and persistent
quota leases require verified owner-only storage. Honor current host holds
and withhold affected work if an existing quota cache cannot be verified.

## Refresh benchmarks

After work, optionally invoke `node "$data" refresh` independently of dispatch.
Supply `RAILYARD_AA_KEY` from the approved credential source only for this
command. Set `RAILYARD_AA_FEED` to one [Artificial Analysis feed](https://artificialanalysis.ai/api/v2/openapi).

- `free` uses the language models feed. Its general index lacks effort and
  task timing. Only matching usage can use the private unit rates.
- `coding` requires existing authorized Pro+ access. Use the Coding Agent
  Index only for comparable Codex `implementation` work with the corresponding
  check (e.g. `aa-coding-2.1`), exact slug and effort. Never relabel a project
  check to force a match. Comparable local results take precedence.

Unset the feed to disable refresh. No key or feed skips quietly. Refresh sends
only the key and page requests, with a ten-second deadline and sixteen-page
limit. Sessions share a daily attempt stamp and back off up to seven days.
Failure preserves the previous snapshot. Entries expire after seven days.
Both commands are silent and exit nonzero on failure. Continue ordinary work.

Keep `outcomes-v1.json`, `benchmarks-v1.json` and `maintenance-v1.db` local.
Never export private estimates or use them to claim subscription savings.

## Managed launches

For every fresh automatic native worker, including a single assignment, run
`route.mjs dispatch`, `select-packet.mjs dispatch --run` or Manage's `team.mjs dispatch`
from the session working directory. Changing into a worker checkout separates
the assignment from its launch hooks. Use Node 24.
Codex reads its own catalog. Claude needs complete current Agent bindings.
Keep explicit access grants. Only `dispatch` issues managed launch markers.
Never launch managed workers from `select` or a preview, even in the same session.

For each fresh managed `assign`, put its exact `marker` alone on the first
line of Codex `message` or Claude `prompt`, immediately followed by the brief.
Use the exact returned arguments. If the marker or the trusted launch hooks
are missing, stop that launch. Never mark ordinary calls, explicit one-off
choices, or continuations. Use the separate verified paths for special
programs, T3, CLI and authorized Swarm. Antigravity's native subagent tool
cannot apply a managed model and rejects a marked call.

On `pending-launch` reconcile the outstanding batch in that directory.
Never switch directories or inherit the lead model to get past a hold.
The host reserves each ready worker before returning the batch. Send the
remaining assignments before starting a new batch. After a partial launch,
retry just the unclaimed work or include the verified owners. A retry in the same
session and directory keeps the reserved model across reordering and renaming.
Effort can change before launch. Only an explicit withdrawal in the live Codex
catalog releases an unused selection. Omission or a reported failure cannot.
A hold suspends launch permission. A retry keeps the earlier deadline.
Once all unused markers expire, a fresh bounded dispatch can replace them
without changing the chosen models. Always reconcile claimed starts first.
The pre-tool hook checks settings and claims the assignment once. A matching post-tool worker ID or returned Codex task path
establishes a start. For named tasks use the short task name as `owner.worker`.
Reconcile an uncertain start with the client. Never assert an owner or
failure to get a replacement. The private routing store keeps only assignment
IDs, requested settings, group positions, route keys and hashed identities.
It requires owner-only storage with a verifiable UID. Inactive sessions
expire after a day. Continue to verify runtime settings and outcomes separately.
