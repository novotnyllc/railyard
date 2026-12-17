# Optional native selection data

[Native selection](native-selection.md) reads local snapshots only. Neither
history nor a benchmark is required. Keep the absolute `RAILYARD_ROUTING_HOME`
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
