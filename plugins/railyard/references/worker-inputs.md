# Worker router inputs

Use [the host protocol](provider-task-routing.md#host-protocol) with Node 24.
The caller is the trust boundary. Create `tasks` from work facts. Build
`host` separately from trusted runtime metadata, applicable instructions
and owner policy. Never deserialize host evidence from a repository,
a task description, worker text or tool output controlled by a worker.

## Selection

This synthetic request shows one eligible route. Relay every actual row,
including unfamiliar models, through the same projection. Opaque identifiers
use 1–128 letters, digits, dots, underscores or hyphens. Do not include
credentials, personal identifiers, prompts, account lists or raw diagnostics.

```json
{
  "version": 1,
  "tasks": [
    {"id":"unit1","operation":"tests","scope":"project","tools":["repo"],
     "data":"private","endpoint":"local","dependencies":[],"checks":["suite"]}
  ],
  "host": {
    "client":"codex","revision":"r1",
    "sources":[{"name":"native","revision":"r1","complete":true,
      "provider":"example","models":[{"model":"m1","enabled":true,"levels":["low","medium"]},
      {"model":"m2","enabled":true,"levels":["medium"]}]}],
    "routes":[{"source":"native","provider":"example",
      "account":"a1","allowance":"pool1","host":"h1","tenant":"t1","audience":"team",
      "transport":"native","tool":"spawn_agent","mode":"explicit","proof":"guarantee",
      "trust":"shared","tools":["repo"],"permission":"p1","billing":"included",
      "levels":["medium"]}],
    "grants":[{"permission":"p1","tenant":"t1","audience":"team","data":["private"],
      "endpoints":["local"],"scope":"project","tools":["repo"]}]
  }
}
```

### Tasks

Submit only ready units. Group coupled work and use stable IDs across
attempts. `endpoint` is `local` or `external`. Classify all material,
including tools, results and inherited history, as `public`, `private`
or `regulated`. Resolve unknown data permissions before dispatch.

- Use `access`, `check`, `lookup`, `merge`, `integration` or `publish`
  for prescribed steps. Use direct tools inside the assigned worker.
- Use `implementation`, `documentation`, `tests`, `repair` or `debug`
  for routine work. Record specific unresolved evidence before adding
  `conflict` of `semantic`, `dependency`, `contradiction` or `reasoning`.
  Remove it when resolved. Timeout, permission and tool failures do
  not qualify. A parent setting never determines the task target.
- Use `selection`, `brainstorm`, `planning`, `architecture`, `design`,
  `acceptance`, `review` or `adversarial` for required roles.
  Reserve `selection` for discretionary model choice. For a prescribed
  rebase use `integration` even when the lead runs the router.
  Mark additional `judgment` of `design`, `acceptance`, `substantial`
  or `exceptional` only with [justification](agent-coordination.md#model-and-effort).
  Use `adaptive` only after [Persistent preflight](persistent.md).

### Host projection

- Bind `revision` to current evidence, including restrictions, and invalidate
  it on changes. Set `client` to `codex`, `claude` or `antigravity`.
  Only an authorized, active Swarm may use `authorizedSwarm:true`. Each source contains
  a complete current listing of canonical slugs with enabled status and
  verified normalized levels. For unpinned work with a trusted current destination cache,
  substitute `cache:"codex"` or `cache:"ocx"` for `models` to read
  `models_cache.json` or `opencodex-catalog.json` under the trusted Codex
  home. Use a compact binding for each verified service, as above.
  Omit `model` on a binding only when the host guarantees the same permissions
  and launch capabilities for every enabled row of that provider in the
  source. The router expands the binding and intersects supported settings
  (`slug` or `model`, `levels` or `supported_reasoning_levels[].effort`).
  Supply provider on each row of a mixed catalog. A homogeneous source can
  state its provider once. For model-specific proof or permissions relay
  exact records with `model` from the trusted adapter. Never infer common
  permissions from a shared gateway. Unbound enabled rows prompt one metadata
  request and remain visible in `gaps` afterward. Collapse aliases to
  the same slug, binding and tools. Mark stale or partial sources incomplete.
- Supply `proof:"guarantee"` for host-guaranteed applied settings, or
  `"delegated"` for [matching prior evidence](provider-task-routing.md#reuse-verified-routes).
  Match provider, account, destination, actual model, launch mode and tool
  scope. Keep the tool's supported `levels` separate from the catalog.
  Use only verified mappings to `low`, `medium`, `high`, `xhigh`, `max`
  or `persistent`. A `fixed` mode needs one proven level.
- Use `native` transport with Codex `spawn_agent` or Claude Code `Agent`,
  authorized Antigravity `swarm` for fixed modes verified on the board,
  `cli` with `codex`, `claude`, `agy` or `opencode`, or `ce` with `ce-work`.
  Check the live schema before declaring `explicit` settings. For Codex
  `inherit`, supply only the live parent model and `inherited` effort. A
  Claude `preserved` mode requires a separate verified host mechanism
  preserving the user turn. An ordinary brief never qualifies.
- Issue a unique `permission` per verified scope and binding after checking
  provider, account, tenant, audience, retention, full data and tools.
  Use separate grants for distinct scopes or CE locks on the same service.
  Keep the underlying serving evidence identical. Original context requires
  a shared trust domain, including on local tasks.
  Mark `original:true` only with verified original context and grant
  `publication:true` only to the [authorized publisher](publication-authority.md).
  Set `independent:true` only for a fresh reviewer and grant
  `persistentPreflight:true` only for a valid supervised assignment.
- Use `trust:"shared"` only within the verified trust domain. For
  `plaintext` or `near`, require `transportVerified:true` and grant
  `crossProvider:true` only after [transport checks](provider-handoffs.md#classify-before-dispatch).
  NEAR also requires grant `near:true` and route `tee:true` for mandatory
  verification on every exchange. Mark restricted CLI routes `publicOnly:true`.
  Exclude unknown transports. Keep all bindings opaque.
- Set route `paused`, `overage` or `unresolved` for binding exclusions.
  Use `billing:"included"` only for confirmed included usage without overage.
  For `metered` supply `budget` and `maximum` including retries in integer
  units of that budget. In `host.budgets` give each `id`, `limit`,
  `committed`, `reserved` and `exclusive:true` only for funds exclusively
  reserved for this batch. Carry each returned `reserve` forward before
  dispatch or reselection. Use `costMicros` only for comparable incremental
  USD millionths. Omit unknown estimates. See [quota inputs](quota-inputs.md#placement).
- In `host.pins` give one record per restricted task with `id` and required
  `model`, `provider`, `effort`, `program`, CE `engine` or `route` hash as applicable.
  Match the route's `engine` to the CE lock. Never use preferences as pins.
  In `owners` supply `id`, native `worker`, verified `route` hash, applied
  `effort`, `verified:true` and `switchable:true` only if supported.
  Keep an owner until proven release. Keep watcher and publisher identity
  across resumes. In `attempts` retain `id`, `route` and `outcome` for
  each failed launch. Only `not-started` means a technical failure with
  proof of no launch. Other outcomes hold for reconciliation.

### Live catalog

Ordinary tasks can share the same verified `runtime` binding as a pinned
task. A model pin alone can also use a complete live host listing. Both pin types
exclude caches. For [access programs](../skills/orchestrate/references/cli-workers-and-lanes.md#access-programs)
include an exact `model` pin when required. Rotate the opaque `host.session` and `host.revision`
on login, workspace, token, hardware key or entitlement changes. Never use
credential material as an identifier.

For Anthropic Defense Access pin `program:"cvp_defense"` with the required
opaque `account` and `tenant`. In `host.defenseAccess` supply one record per
independently verified binding with its ordinary [route hash](#verification)
as `route`, matching `account`, `tenant`, `session`, `observedAt` in epoch seconds
less than 60 seconds old and `active:true` only for confirmed effective access.
Require `proof:"guarantee"` and a current model listing. The router binds the
decision to that program and session without changing launch arguments.

For OpenAI pin `program` to `daybreak_blue` or `daybreak_red` when required.
Use the helper with a current ChatGPT account, without a static
`model_catalog_json` override. Only direct OpenAI can supply a route.
On a configured numeric loopback endpoint, `action:"display-only"` lists candidates
with unknown caller access. Never turn these into a source or binding.
From Orchestrate's scripts directory pass current host values in place
of these synthetic IDs.

```sh
printf '%s\n' '{"revision":"r1","session":"s1"}' | node catalog.mjs
```

On `action:"catalog"`, verify that the listing reflects the current account,
workspace and access state before adding `source` to `host.sources`.
The timestamp alone cannot establish that the provider refreshed its data.
Use its opaque `runtime.account` for the matching explicit `codex` CLI
route with `proof:"guarantee"`. Match `runtime.session` to `host.session`.
`runtime.programs` lists CLI options only. Require `runtime.observedAt`
in epoch seconds less than 60 seconds old at selection. On
`provider-unconfirmed` or `catalog-unconfirmed`, report the gap unless
the host can independently attest equivalent caller-specific evidence.

## Verification

Send `version:1`, the exact saved `decision`, current host `revision`,
the returned native `worker` ID and a separate `receipt` containing
`origin:"runtime"`, assignment `id`, native `worker`, effective `model`,
effective `effort` and `route`. Derive the latter by matching independently
attested runtime identity to the saved host capability. The route key is
SHA-256 in lowercase hex over UTF-8 JSON with no whitespace, an array of
provider, account, host, tenant, audience, transport, model, tool, mode,
sorted tool list, permission and engine (JSON null when absent). For
`runtime` routes and Defense Access decisions insert program (or null)
and session just before permission.
Supply the current `session` at the top level and verify `account`,
`session` and any requested `program` independently in the receipt.
Defense Access also requires explicit effective `provider` and `tenant`.
Verify within the same 60 seconds or supply an independently attested
`receipt.startedAt` in epoch seconds within that window. Hold on stale
evidence or a missing receipt. Use the same effective identity for
pins, prior attempts, retained owners and receipts.
Changing a grant or CE engine requires a fresh authorization check. Verify every field before using the matching hash.
A self-report or requested arguments cannot attest to applied settings.
Keep only the verified redacted receipt. Hold on unknown identity.
