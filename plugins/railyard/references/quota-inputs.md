# Quota helper inputs

Use [execution policy](quota-aware-execution.md) for pace, placement and
checkpoints. Resolve the Node helper relative to this reference.

## Placement

Pass available snapshots in `host.readings` to the [router](worker-inputs.md).
Each row contains opaque `account`, shared `allowance`, `source`, `observedAt`
(UTC Unix seconds) and `windows` from an authorized host or optional reader.
Namespace account keys across providers and tenants. Never reuse a key after
a binding change. One snapshot serves every alias. Omit missing observations.
Never relabel an old measurement with the current time.

Use percent `remaining` and Unix `reset` seconds for `weekly`, applicable
`5h` (both for Gemini) and `short` with duration `seconds`. Pass confirmed
zero even without reset. Report pauses and unrepresented limits as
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
`{account, allowance}` bindings. Start when `next` is non-null. Cancel and
re-arm if the earliest deadline changes. Stop at session end. With no
durable background tool report the gap and use `due` at active checkpoints.
Never install a service. The foreground selector never launches a reader.

For an authorized OCX reader supply the absolute executable path from
the trusted host environment as `RAILYARD_OCX_READER` only to the adapter.
Add `adapter:"ocx"`, `provider` (`openai` or `anthropic`) and authorization
expiry `until` (UTC Unix seconds) to its reader entry. Use OCX's opaque
`upstreamAccountKey` when present or verified stable opaque `id` as the
account binding. Omit the reader if stable identity cannot be confirmed.
Both `watch` and `due` run the bounded account listing after the lease.
OpenAI listings without timestamps require matching cached account history.
The adapter saves fresh normalized windows and reports `failed` checks.
Other authorized meters use the host relay below.

- On wake, startup or resume use `due` directly for overdue entries. Both
  commands return leased `due` pairs. For each pair run the matching
  [read-only meter](#optional-readers) once outside dispatch. Check the
  actual serving binding and observation time before accepting a reading.
  Pipe the normalized windows through `due` with `host.readings` to save
  them and handle any newly due pairs. Check `missing` and `overdue`.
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
Some inputs lack timestamps. Normalize fresh readings individually. Use `reading` for recovery to retain zero without a reset.

```sh
helper=../skills/orchestrate/scripts/quota.mjs
ocx account list openai --quota --json 2>/dev/null | node "$helper" reading openai
ocx account list anthropic --quota --json 2>/dev/null | node "$helper" reading anthropic
agy usage --json 2>/dev/null | node "$helper" reading gemini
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
