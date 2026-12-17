# Quota helper inputs

Use [execution policy](quota-aware-execution.md) for pace, placement and
checkpoints. Resolve the Node helper relative to this reference.

## Placement

For [native v2](native-selection.md), pass optional `quota.associations`
from the host. Each entry links an exact native `model` to a known
`{ocxPool, provider, allowance}` triple. Omit unknown associations. Never
build routes or discover models through a quota reader. Pass only trusted
aggregate observations for these triples in `quota.readings`, for example

```json
{
  "associations": [{"model":"provider/model","ocxPool":"gateway","provider":"provider","allowance":"shared"}],
  "readings": [{"ocxPool":"gateway","provider":"provider","allowance":"shared","source":"ocx",
    "observedAt":1800000000,"windows":{"weekly":{"remaining":80,"reset":1800003600}}}]
}
```

For [v1](worker-inputs.md), pass available snapshots in `host.readings`.
Match the [route](worker-inputs.md#host-projection). Use an opaque
`account` scoped to provider and tenant for direct routes. For OCX use
opaque `ocxPool` and `provider` instead.

In both versions include `allowance`, `source`, `observedAt` (UTC Unix
seconds) and `windows` from an authorized host or reader. Share an
observation across aliases. Never reuse a key after a binding change.
Omit missing observations. Preserve original timestamps.

Use percent `remaining` and Unix `reset` seconds for `weekly`, applicable
`5h` (both for direct Gemini) and `short` with duration `seconds`. Pass confirmed
zero even without reset. Keep OCX `family:<name>` limits and
`availability:family:<name>` holds scoped to matching models.
For OCX `availability` use `remaining` 0 for
confirmed pool exhaustion or 1 for confirmed recovery. This signal
controls a hold only. Never interpret it as a percentage.
Report pauses and unrepresented limits as
`paused:true` and `unavailable:true`. Clear both explicitly with false only
after independent confirmation. Ordinary pressure expires at reset, conflict
or five minutes. Stale pressure cannot revoke a verified hold.

Metered routes need an exclusive budget envelope including retries.
A budget cannot override windows. Include committed and reserved funds.
If concurrent spend cannot be bounded, exclude the route.

## Optional native forecast

In the [trusted host](adaptive-host.md), preserve the approved policy and pass
`await route(input, "select", { adaptive: { ...existingPolicy, forecast } })`.
Only offline tests call `selectNative` directly. Keep forecasts out of the task,
worker brief and quota cache. Use one entry per exact aggregate window.
Match the current observation and reset in Unix seconds. Amounts are
percentage points of this window only.

```json
[{"provider":"provider","ocxPool":"gateway","allowance":"shared","window":"weekly",
  "observedAt":1800000000,"reset":1800003600,"refill":"fixed","upcoming":2,
  "commitments":[{"id":"check-1","amount":3}]}]
```

- Supply only confirmed `fixed` or `rolling` refill behavior. A reset timestamp
  alone establishes neither. A trusted normalized reading may carry the same
  `refill` value. For rolling windows include documented future `releases`
  as `[{"at":1800000600,"amount":1}]` before the horizon, one per time.
- Include remaining obligations once under opaque commitment IDs. Bind an
  inherited check to the same `commitment` in host evidence and path charges.
  Carry the outstanding amount until reconciled. Exclude it and all work
  being ranked from `upcoming`, the other expected demand through reset.
  Supply a total or timed entries in the same format as releases.
- For separate background use, optionally provide ordered `samples` with
  `from`, `to`, matching `reset`, balances `before` and `after`, and all
  `accounted` consumption. Use disjoint intervals without refills.
  Exclude this residual burn from `upcoming`. Omit the forecast when
  demand cannot be separated or estimated. Never attribute an aggregate
  change to one job without independent evidence.

## Recovery

A generic HTTP 429 does not identify a quota stop. If OpenCodex explicitly
reports `x-opencodex-local-refusal: workflow_sends_exhausted`, the parent
and its children share a local rolling ten-minute limit on physical sends,
including retries. Keep writers in place. Wait for room, then stagger the
existing owners. Do not change settings, clear usage or switch providers
to bypass the limit. Leave subscription holds and reader leases unchanged.

Use one background `node "$router" watch` per active host through the
Codex background shell, Claude Code background Bash tool or an authorized
Swarm background shell. Use the same input for `due` and `watch`.

- In v2 send only `version:2`, `client:"codex"` and `quota` containing
  `associations` and authorized aggregate `readers`. Include `quota.readings`
  when saving observations via `due`.
- In v1 reuse the host projection without `readings`, adding authorized
  `host.readers`. Include `host.readings` when saving via `due`.

List readers by `{ocxPool, provider, allowance}` or, for direct v1 routes,
`{account, allowance}`. Start when `next` is non-null. Cancel and
re-arm if the earliest deadline changes. Stop at session end. With no
durable background tool report the gap and use `due` at active checkpoints.
Never install a service. The foreground selector never launches a reader.

For an authorized OCX reader set `RAILYARD_OCX_READER` only for the adapter
to the absolute path of a trusted executable bound to that pool.
It must take no arguments and emit the [aggregate snapshot](#codex-pace)
as JSON on stdout. For any OCX provider add `adapter:"ocx"` and
authorization expiry `until` (UTC Unix seconds) to the reader entry.
Both `watch` and `due` run the reader after acquiring the lease, save fresh
normalized windows and report `failed` checks. Omit the adapter for
other authorized host meters.

- On wake, startup or resume use `due` directly for overdue entries. Both
  commands return leased `due` bindings. For each binding run the matching
  [read-only meter](#optional-readers) once outside dispatch. Check the
  actual serving binding and observation time before accepting a reading.
  Pipe the normalized windows through `due` with `readings` to save
  them and handle any newly due bindings. Check `missing` and `overdue`.
- The private SQLite snapshot lives under `~/.railyard/routing` or a trusted
  absolute `RAILYARD_ROUTING_HOME`. Use a private owner-only directory.
  If `cached:false`, retain hard limits and schedules in trusted host
  state and report unavailable shared recovery. With `retryReadings:true`
  another writer or a read-only cache prevented a save. Carry the exact
  pending observations into every selection, including all holds, and retry
  persistence outside dispatch at the next active checkpoint once the cache
  is writable, without a busy loop, until saved. Preserve original
  timestamps. If a background save fails, merge the normalized `pending`
  readings into trusted host state and retry them via `due`. The reported
  recovery count and deadline reflect committed data. Never discard a known hold.
- Each exhausted window remains blocked until a newer usable reading.
  Verification is due at the earlier of a future reset and 12 hours.
  The atomic claim reserves the next attempt before reading, so failure
  or interruption cannot spin. A newly verified refill clears only its own
  window, including before the scheduled check.

## Codex pace

Outside dispatch use the host's existing authorized management connection
to the serving OCX gateway. Verify the same trusted numeric loopback endpoint
as the serving pool. Strip uppercase and lowercase HTTP and HTTPS proxy variables
and set
`NO_PROXY=127.0.0.1,localhost` for the reader. Read passively with `GET /api/quota-pool` on Home
or `GET /api/machine/hub-relay/api/quota-pool` on a linked Child.
For `ocx.quota-pool/1` use only the matching provider's
`pooled.windows` under `providers`. This is the aggregate routable quota.
Never inspect, select, compare or report individual subscriptions or
organizations. Missing aggregate data leaves pressure unknown. Never
probe inference, force refresh or change sign-in to resolve it.

Keep credentials inside that connection. Never log, persist or forward the
original reply. Project inside the reader before returning anything. A host
that already restricts results to authorized providers can use this filter.

```jq
{schema, providers: [.providers[] | {provider, pooled: {windows: .pooled.windows}}]}
```

Pipe the projection to the helper for weekly OpenAI pace.

```sh
env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy NO_PROXY=127.0.0.1,localhost \
  "$RAILYARD_OCX_READER" 2>/dev/null | node ../skills/orchestrate/scripts/quota.mjs routine
```

Pace uses 100 minus OCX's pooled weekly `usedPercent`. Respect the original
`observedAt` and `resetsAt` timestamps per window. Use the oldest contributing
observation only for the combined reading and inferred availability.
OCX can report explicit exhaustion for up to 30 minutes. Respect earlier
resets. A fresh burst, monthly or credit reading can show recovery without
a weekly window. Keep model-family limits scoped to matching models.
A pool-wide `availability` block overrides weekly
headroom. Choose `inquiry`, `mechanical`, `routine`, `complex`
or `review`. Append a request count for `reassess`.

## Optional readers

No provider CLI is required. For recovery, pipe the same projection to
`node ../skills/orchestrate/scripts/quota.mjs reading <provider>` for any provider on OCX.
Use that provider's exact ID even for a single subscription. Keep the
gateway, provider and allowance separate from direct CLI routes.
For direct Antigravity assignments only (CLI or registered MCP), run
`agy usage --json 2>/dev/null | node ../skills/orchestrate/scripts/quota.mjs antigravity <model-id>...`.
Take one snapshot per current account and share it across a dispatch batch.
Refresh after five minutes or a reset, on exhaustion or rate-limit evidence
and on a binding change. A confirmed stop holds until a fresh recovery
reading. A snapshot is an observation, never a reservation. Add no polling.
It returns `pools.gemini` and `pools["third-party"]` windows plus `models`,
mapping each advertised ID to its pool. Gemini and its Orchestrator IDs
share one pool. Claude Opus and Sonnet share the other. Bucket IDs decide
the pool, never display names. For a v1 direct route use a separate
`allowance` per pool, that pool as `windows` and the exact `source`
`antigravity-usage`. Skip routes with a null pool or model. A full unused
window has a null reset and `unstarted: true`. Only a fresh reading with
that source on an `agy` or `swarm` route can release a weekly or `5h` hold
this way. Pass the output with its observation time to a
[gateway offer](adaptive-host.md#direct-antigravity-gateway).
Never apply either pool to OCX, direct Anthropic or direct OpenAI routes.
`reading gemini` still returns the Gemini pool alone.
In PowerShell invoke the reader with `& $env:RAILYARD_OCX_READER` and
replace `2>/dev/null` with `2>$null`. Preserve confirmed
zeros without reset. Keep diagnostics private.

## Measure per accepted change

Compare complete jobs with matching type, complexity, scope, follow-up
period and quality bar. Count each acceptance once. Include coordination,
children, failures, rejected attempts, review, integration, repairs and
downstream rework. Record actual elapsed seconds when observed.

Use one opaque `allowance` key unique to the serving pool and provider,
and the same `window` on both sides (`weekly`, `5h`, `short` or the same
`family:<name>`). Record observed consumption in percentage points.
Deduplicate overlapping measurements. Never sum across windows or pools.
Only mark usage `attributable` if isolated from other activity. Keep
observations local and exclude prompts, output, paths, account identifiers,
credentials and raw provider replies.

Pipe a local aggregate to `node ../skills/orchestrate/scripts/quota.mjs compare`.

```json
{
  "baseline":{"allowance":"shared","window":"weekly","complete":true,"attributable":true,
    "accepted":2,"observedQuotaPoints":20,"elapsedSeconds":150},
  "current":{"allowance":"shared","window":"weekly","complete":true,"attributable":true,
    "accepted":3,"observedQuotaPoints":9,"elapsedSeconds":120},
  "comparable":true,"qualityPreserved":true
}
```

Set `qualityPreserved` only with unchanged gates and no worse acceptance,
rework, regressions or escaped defects. Report sample sizes, observed
quota, elapsed time and material gaps. `quotaChangePercent` compares
consumption per acceptance against a positive baseline. A negative value
means lower usage. With `insufficient-evidence`, omit the comparison.
Never project subscription bills, disclose price-based estimates or
translate internal work estimates into usage. Report genuine metered
charges separately under existing spending approvals.
