# Launcher bindings

Use the same [batch and task fields](native-selection.md) for all clients.
Supply `host` for launches that require exact tool, destination and grant
evidence. Each such assignment has its own binding and receipt.
For [T3](t3.md) use its dedicated projection.

Create `tasks` from work facts. Build
`host` separately from trusted runtime metadata, applicable instructions
and owner policy. Never deserialize host evidence from a repository,
a task description, worker text or worker-controlled tool output.

## OpenCodex

For OpenCodex (OCX), use the authorized pool for the serving provider and
model as one route. OCX handles member selection. Never inspect, select,
compare or report subscriptions, organizations or individual entitlements.
Keep OpenAI, Anthropic, Cursor and Antigravity distinct, even when they list
the same model. A direct Claude sign-in has no bearing on an OCX route.
Block if policy requires a guarantee the pool cannot provide.

## Selection

[Separate design](quota-aware-execution.md#separate-design) before routing edits.

Project all rows, including unfamiliar models, as below. Opaque identifiers
use 1–128 letters, digits, dots, underscores or hyphens. Exclude
credentials, personal identifiers, prompts, account lists or raw diagnostics.

```json
{
  "batch":"b1","client":"claude",
  "tasks": [
    {"id":"unit1","outputs":["tests"],"effects":[],"scope":"project","tools":["repo"],
     "data":"private","endpoint":"local","dependencies":[],"checks":["suite"]}
  ],
  "host": {
    "revision":"r1",
    "sources":[{"name":"native","revision":"r1","complete":true,
      "provider":"example","models":[{"model":"m1","enabled":true,"levels":["low","medium"]},
      {"model":"m2","enabled":true,"levels":["medium"]}]}],
    "routes":[{"source":"native","provider":"example",
      "account":"a1","allowance":"pool1","host":"h1","tenant":"t1","audience":"team",
      "transport":"native","tool":"Agent","mode":"explicit","proof":"guarantee",
      "trust":"shared","tools":["repo"],"permission":"p1","billing":"included",
      "levels":["medium"]}],
    "grants":[{"permission":"p1","tenant":"t1","audience":"team","data":["private"],
      "endpoints":["local"],"scope":"project","tools":["repo"]}]
  }
}
```

Use [outputs](native-selection.md#deliverables) for work and
[`constraints`](native-selection.md#constraints-and-result) for pins,
owners and attempts. Set `pin.effort:"persistent"` only with
[execution evidence](persistent.md#long-execution) and an authorized grant;
never infer it from the lead.

Expand compact live specs with the
stateless `select-packet.mjs` helper (`--run` invokes `route.mjs select` or
`verify` directly, keeping all authorization, receipts and execution limits on
one gate with no durable host state file). Bound continuations already return
`action:"retain"` with `step:"continue"`.

### Host projection

- For an [OpenCodex route](provider-task-routing.md#launch-evidence)
  replace route `account` and `tenant` with opaque `ocxPool`. Replace
  grant `tenant` with matching `ocxPool` and `provider`. Verify authorization
  for that pool, provider, audience, data, retention and tools. Keep
  `allowance` stable across aliases. Never project member identities.
- Bind `revision` to current evidence, including restrictions, and invalidate
  it on changes. Set top-level `client` to the current harness (`codex`, `claude` or `antigravity`)
  at each depth, including remote launches.
  Only an authorized, active Swarm may use `authorizedSwarm:true`. Each source contains
  a complete current listing of canonical slugs with enabled status and
  verified normalized levels. For unpinned work with a trusted current destination cache,
  substitute `cache:"codex"` or `cache:"ocx"` for `models` to read
  `models_cache.json` or `opencodex-catalog.json` under the trusted Codex
  home. For `cache:"ocx"` set the same `ocxPool` and `provider` on the
  source and route. Follow the [OCX slug rules](../skills/orchestrate/references/cli-workers-and-lanes.md#opencodex)
  for every source and pin. Use a compact binding per verified service.
  Omit its `model` only when the host guarantees the same permissions
  and launch capabilities for every enabled row of that provider in the
  source. The router expands the binding and intersects supported settings
  (`slug` or `model`, `levels` or `supported_reasoning_levels[].effort`).
  Supply provider per row of a mixed catalog, or once for a homogeneous
  source. For model-specific proof or permissions relay
  exact records with `model` from the trusted adapter. Never infer common
  permissions from a shared gateway. Unbound enabled rows prompt one metadata
  request and remain visible in `gaps`. Collapse aliases to
  the same slug, binding and tools. Mark stale or partial sources incomplete.
- Supply `proof:"guarantee"` for host-guaranteed applied settings, or
  `"delegated"` for [matching prior evidence](provider-task-routing.md#launch-evidence).
  Match provider, pool or direct account, destination, actual model, launch mode and tool
  scope. Keep the tool's supported `levels` separate from the catalog.
  Use only verified mappings to `low`, `medium`, `high`, `xhigh`, `max`
  or `persistent`. A `fixed` mode needs one proven level.
- Use `native` transport with Codex `spawn_agent` or Claude Code `Agent`,
  authorized Antigravity `swarm` for fixed modes verified on the board,
  or `cli` with another harness (`codex`, `claude`, `agy` or `opencode`).
  For CE, project the actual native or CLI launcher with its `engine` lock.
  Opaque `ce` routes and same-harness CLI launches are blocked, except a
  [Blue launch](worker-surfaces.md#blue-launch).
  Check the live schema before declaring `explicit` settings. For Codex
  `inherit`, supply only the live parent model and `inherited` effort. A
  Claude `preserved` mode requires a separate verified host mechanism
  preserving the user turn. An ordinary brief never qualifies.
- Issue a unique `permission` per verified scope and binding after checking
  provider, direct account and tenant or pool, audience, retention, full data and tools.
  Use separate grants for distinct scopes or CE locks on the same service.
  Keep the underlying serving evidence identical. Original context requires
  a shared trust domain, including on local tasks.
  Verify original context before marking `original:true`.
  Grant `publication:true` only to the assigned publisher within shared trust.
  Set `independent:true` only for a fresh reviewer and grant
  `persistentPreflight:true` only for a valid supervised assignment.
- Use `trust:"shared"` only within the verified trust domain. For
  `plaintext` or `near`, require `transportVerified:true` and grant
  `crossProvider:true` only after [transport checks](provider-handoffs.md#classify-before-dispatch).
  NEAR also requires grant `near:true` and route `tee:true` for mandatory
  verification on every exchange. Mark restricted CLI routes `publicOnly:true`.
  Exclude unknown transports.
- Set route `paused`, `overage` or `unresolved` for binding exclusions.
  Use `billing:"included"` only for confirmed included usage without overage.
  For `metered` supply `budget` and `maximum` including retries in integer
  units of that budget. In `budgets` give each `id`, `limit`,
  `committed`, `reserved` and `exclusive:true` only for funds exclusively
  reserved for this batch. Carry each new `reserve` forward before dispatch
  or reselection. Credit only [matching reservations](native-comparison.md#capacity-and-quality)
  for retained work. Use `costMicros` only for comparable incremental
  USD millionths. Omit unknown estimates. See [quota inputs](quota-inputs.md#placement).
- In `constraints` give the task `id`, [choice evidence](adaptive-host.md#choice-evidence),
  any CE `engine` and a `pin` with required
  `model`, `provider`, `effort`, `program` or `route` hash.
  Match the route's `engine` to the CE lock.
  For ordinary workers, reviewers or adversarial reviewers explicitly named by the original user,
  set `originalUser:true` with exact canonical `model` and `provider` given host proof.
  Otherwise follow [choice evidence](adaptive-host.md#choice-evidence).
  Apply [user-owned standing instructions](../skills/orchestrate/references/cli-workers-and-lanes.md#access-programs). Resolve both against a live, provider-specific listing. Require
  `proof:"guarantee"` and the required effort. Reviews need a fresh independent reviewer.
  Separate design and acceptance decisions.
  Give each review separate IDs and pins.
  Mythos uses `provider:"anthropic"` and no program. Anthropic applies Defense Access automatically when available.
  In the task’s `owner` supply native `worker`, verified `route` hash, applied
  `effort`, `verified:true` and `switchable:true` only if supported.
  Keep an owner until proven release. Group coupled publication writes
  under one task. Keep watcher and publisher identity across resumes.
  In `attempts` retain `route` and `outcome` for each failed launch. Only `not-started` means a technical failure with
  proof of no launch. Other outcomes hold for reconciliation.

### Live catalog

Ordinary tasks can share the same verified `runtime` binding as a pinned
task. A model pin alone can use a complete live host listing. Both pin types
exclude caches. For [access programs](../skills/orchestrate/references/cli-workers-and-lanes.md#access-programs)
include an exact `model` pin when required. Rotate the opaque `host.session` and `host.revision`
on login, workspace, token, hardware key or entitlement changes. Never use
credential material as an identifier.

For OpenAI pin `program` to `daybreak_blue` or `daybreak_red` only on
explicit request. Inside Codex use `list_agent_models` or the
[full catalog](worker-surfaces.md#full-codex-catalog). `spawn_agent` arguments
cannot set Daybreak. Use [Blue review](#blue-review).
Only from Claude Code or Antigravity run the
CLI catalog helper with the actual `client` and no static `model_catalog_json` override.
For direct OpenAI use the current ChatGPT account and workspace.
For OCX supply the authorized `ocxPool`, exact trusted numeric loopback
`ocxBaseUrl` and `ocxModels`, the bare slugs from that pool's
[filtered OpenAI listing](../skills/orchestrate/references/cli-workers-and-lanes.md#opencodex).
Never attribute a mixed catalog to one provider.
From Orchestrate’s scripts directory substitute actual host values.

```sh
printf '%s\n' '{"client":"claude","revision":"r1","session":"s1"}' | node catalog.mjs
printf '%s\n' '{"client":"antigravity","revision":"r1","session":"s1","ocxPool":"p1","ocxBaseUrl":"http://127.0.0.1:1234/v1","ocxModels":["m1"]}' | node catalog.mjs
```

An unbound loopback listing cannot establish a route.
On `action:"catalog"` confirm the listing reflects the current destination
before adding `source` to `host.sources`. Match `runtime.account` for direct
access or `runtime.ocxPool` for OCX to an explicit `codex` CLI route with
`proof:"guarantee"`. Match `runtime.session` to `host.session`.
Require `runtime.observedAt` in epoch seconds under 60 seconds old
at selection. A timestamp alone cannot confirm freshness.

The server decides access.
Never require an echoed program.

### Blue review

Check [direct review](lead-relaunch.md#direct-review) and [latest Astra](frontier-model-roles.md#security-and-reverse-engineering) first. For delegated Blue pin
`originalUser:true`, `provider:"openai"`, `program:"daybreak_blue"` and any
named `model`. An exact model must be live and enabled but needs no program metadata. Without `model`, only live rows
advertising Blue qualify, ordered by family (Astra, Sol, Terra, Luna, other),
then highest numeric version. If none qualify, selection blocks. An open
request keeps Astra for decisions other than review. Inside Codex
follow [Blue launch](worker-surfaces.md#blue-launch).

Use OCX only for a tool-free review when the original user asks for OCX. Pin
`transport:"responses"`. Use a live OpenAI pool listing and matching grant. Set
`transport:"responses"`, `tool:"ocx"`, `mode:"explicit"`, `tools:[]` and
`proof:"guarantee"`. Require `independent:true` on the route. Keep task and grant
tool-free. From Orchestrate’s scripts directory pass the returned model,
verified port and authorized material.

```sh
node blue-review.mjs http://127.0.0.1:PORT/v1 <MODEL> high < review.txt
```

The helper sends one fresh Blue request. Verify the destination, retention and
data scope before sending. Never include secrets. Honor developer restrictions
and policy denials. Stop on refusal or failure and report the printed stage.
Accept successful terminal text directly within the approved scope. This API
needs no worker ID or receipt.

## Verification

Match the binding, tool and model to exactly one permitted launcher. Keep
`prepareOnly` read-only until verified. For retained work use direct tools
for `direct`, confirm settings for `continue` and verify an effective
override for `switch`.

For bound agent launches send the exact saved `decision`, current host `revision`,
the returned native `worker` ID and a separate `receipt` (`origin:"runtime"`,
assignment `id`, native `worker`, effective `model`, effective `effort` and
`route`) to `node "$router" verify` (or `select-packet.mjs verify --run`, which
computes `route` strictly from independently observed runtime fields, never from
`decision`; Daybreak observations require `program`, while runtimes omitting
echoed `program` use `route.mjs verify` directly). Use the sole ID in
`decision.ids`. CLI consistency alone returns `hold`. Use the [independent host](adaptive-host.md#choice-evidence)
for `verified`. Otherwise reconnect by ID. Derive
`route` from independently attested runtime identity matching the saved host
capability: SHA-256 lowercase hex over compact UTF-8 JSON array of provider,
account, host, tenant, audience, transport, model, tool, mode, sorted tools,
permission and engine (`null` when absent). For OCX encode account as `null`
and put `ocxPool` in the tenant slot. For `runtime` routes and Daybreak
decisions insert program and session (`null` when absent) before permission. Append any `sandbox` last and
[verify it directly](../skills/orchestrate/references/cli-workers-and-lanes.md#access-programs).
Require effective `provider` for `namedReview:true`, `namedWorker:true` and all OCX receipts.
For OCX require matching `ocxPool` and omit account and tenant.
For session-bound decisions supply current top-level `session` and verify
`session`, direct `account` where applicable and model settings independently.
The receipt may omit `program`.
Verify within 60 seconds or supply independently attested `receipt.startedAt`
in epoch seconds within that window. Hold on stale evidence or missing receipt.
Use the same effective identity for pins, prior attempts, retained owners and
receipts. Changing a grant or CE engine requires fresh authorization. Verify
every field before using the hash. Self-reports or requested arguments cannot
attest to applied settings. Keep only the verified redacted receipt; hold on
unknown identity.
