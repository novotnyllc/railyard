# Quota helper inputs

Use [execution policy](quota-aware-execution.md) for pace, placement and
checkpoints. Resolve the Node helper relative to this reference.

## Placement

Pass available snapshots in `host.readings` to the [router](worker-inputs.md).
Each row contains `allowance`, `source`, `observedAt` (UTC Unix seconds)
and `windows` from an authorized host or reader. Use an opaque `account`
scoped to the provider and tenant for direct routes. For OCX use opaque
`ocxPool` and `provider` instead. Match the [route](worker-inputs.md#host-projection)
and share one observation across aliases. Never reuse a key after a
binding change. Omit missing observations. Preserve original timestamps.

Use percent `remaining` and Unix `reset` seconds for `weekly`, applicable
`5h` (both for direct Gemini) and `short` with duration `seconds`. Pass confirmed
zero even without reset. For OCX `availability` use `remaining` 0 for
confirmed pool exhaustion or 1 for confirmed recovery. This signal
controls a hold only. Never interpret it as a percentage.
Report pauses and unrepresented limits as
`paused:true` and `unavailable:true`. Clear both explicitly with false only
after independent confirmation. Ordinary pressure expires at reset, conflict
or five minutes. Stale pressure cannot revoke a verified hold.

Metered routes need an exclusive budget envelope including retries.
A budget cannot override windows. Include committed and reserved funds.
If concurrent spend cannot be bounded, exclude the route.

## Recovery

Use one background `node "$router" watch` per active host through the
Codex background shell or Claude Code background Bash tool, or an authorized Swarm background shell. Pass the same
host projection with `readings` removed and `readers` listing only authorized
`{account, allowance}` or `{ocxPool, provider, allowance}` bindings. Start when `next` is non-null. Cancel and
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
  Pipe the normalized windows through `due` with `host.readings` to save
  them and handle any newly due bindings. Check `missing` and `overdue`.
- The private SQLite snapshot lives under `~/.railyard/routing` or a trusted
  absolute `RAILYARD_ROUTING_HOME`. Use a private owner-only directory.
  If `cached:false`, retain hard limits and schedules in trusted host
  state and report unavailable shared recovery. With `retryReadings:true`
  another writer prevented a save. Carry the exact pending observations
  into every selection, including all holds, and retry persistence outside
  dispatch at the next active checkpoint until saved. Preserve original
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
as the route. Strip uppercase and lowercase HTTP and HTTPS proxy variables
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
For a direct Antigravity Gemini Models assignment
only, use `agy usage --json 2>/dev/null | node ../skills/orchestrate/scripts/quota.mjs reading gemini`.
In PowerShell invoke the reader with `& $env:RAILYARD_OCX_READER` and
replace `2>/dev/null` with `2>$null`. Preserve confirmed
zeros without reset. Keep diagnostics private.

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
