# Trusted local host for Codex

Use the exported `route` in [route.mjs](../skills/orchestrate/scripts/route.mjs)
from the trusted Node 24 host in the target workspace. It checks repository
off before selection. The JSON CLI handles
ordinary guarded baseline work without additional evidence. **Never drop
known restrictions to use that CLI.** When a decision is consequential,
a transport is restricted, a worker reaches a checkpoint or an observation
is requested, use the module interface below even during rollback. If the
host cannot supply that evidence, hold the affected work.

Keep [the request](native-selection.md#host-inputs) unchanged. Construct
`options.adaptive` in the host, outside request JSON, tasks, worker replies
and repository configuration. The selector cannot discover the host's
permissions, stop a worker, call a provider or prove a launch. Use the native Codex
listing for adaptive trials. Keep launcher bindings and their mandatory
checks for other clients, special reviews, Persistent launches and publication.
Use `selectBatch` directly only in offline tests
with injected time, history, lookup and quota.

For matching specialties carry [current versions and standards](recommendations.md#apply-offline)
in both packet forms. Local tie advice is separate from classifier advice.
Offline replay never consults this file.

## Choice evidence

For a fresh managed native launch use [dispatch](native-selection.md#native-call).
The Codex host reads the catalog. For offline comparisons the compact form
also accepts all rows from [catalog.mjs codex](worker-surfaces.md#full-codex-catalog).

```json
{
  "batch":"b1","client":"codex",
  "models":[{"slug":"gpt-6.3-astra","provider":"openai","enabled":true,"levels":["medium","high"]},
    {"slug":"example/next","provider":"example","enabled":true,"levels":["medium"]}],
  "defaults":{"scope":"project","data":"public","endpoint":"local","tools":[],"effects":[],"checks":["suite"]},
  "tasks":[{"id":"edit","outputs":["code"]},{"id":"judge","outputs":["finding"]}],
  "constraints":[{"id":"edit","source":{"id":"edit","ref":"rule1"},"pin":{"provider":"example"}}],
  "access":[{"scope":"project","tools":[],"data":["public"]}]
}
```

Each `pin` or `engine` needs a task-scoped `source` with opaque `ref`.
Without `options.resolveChoice`, automatic selection ignores ordinary
model, provider and effort claims. Other restrictions still apply.

When the user explicitly names a worker model in chat, check eligibility via
[team dispatch](../skills/manage/references/team.md#dispatch-and-isolation)
(`route.mjs` / `select-packet.mjs`). Honor that choice once without asking
again. A reference alone grants nothing; keep access, isolation, binding, and
approval checks. Never set `originalUser` for this.

For independent verification use `route` or `runPacket` with a synchronous
`options.resolveChoice({batch,revision,id,scope,outputs,review})` controlled
by the host. Consult authenticated instructions or policy outside the
coordinator's control for every task, including retries and resumes.
Return `null` for no requirement. Otherwise return those matching identity
fields, `ref`, exact required `pin` and/or `engine`, `origin` (`user` or
`policy`), Unix-second `expiresAt` and `revoked:false`. An `originalUser`
exception requires user origin and explicit `allowRoleOverride:true`.
Unavailable evidence or any mismatch holds the task. No such authority
ships here. Caller-generated callbacks, turn settings, prose overrides and
T3 message roles alone cannot authenticate worker choices.

A [team assignment](../skills/manage/references/team.md#dispatch-and-isolation)
that changes the standing role default also requires `proof.assignment` with its
exact `{source,choice}`, including any ordered backup. For a changed
initiative role, `choice` is the full resulting setting. Keep top-level
`ref` for a separate packet pin or engine only. Verify both against the
same current task. Omit `assignment` for an unchanged setting.

Return `proof.providers` when policy limits providers. It must match the
task's `access.providers`, in any order. It clears an `access-unverified`
hold and never widens access. A mismatch or missing limit holds the task.
A bound Persistent owner needs a current scoped Persistent pin and preflight even if switching is supported.

For bound verification supply synchronous `options.observeLaunch(worker)`
from independent runtime telemetry. Return current `revision`, assignment
`id`, `worker`, effective settings and observed [route fields](worker-inputs.md#verification).
The CLI may report `consistent:true` but holds without it.
Keep the saved decision outside caller control. Recheck restrictions before
any effect.

## Control and assessment

Call `await route(input, "select", options)`. Omit the mode or set
`adaptive.mode` to `baseline` for guarded A. `rollback` resumes A for
new assignments while preserving ownership and safety holds. `observe`
returns A and sends B without launch arguments to the host's private
`options.observe` callback. Supply that callback to capture the comparison.
An approved trial uses `mode: "trial"`, `policy: "A"`, `"B"` or `"C"`
and an assigned `probability` greater than zero and at most one. No trial
is enabled by default. Reuse the session's allocation on reconnect. Record
the same opaque job and task IDs at every checkpoint. A conflicting recorded
task, policy or probability blocks reassignment. Use a fresh job ID for
unrelated work.

`adaptive.evidence`, `routes` and `handoffs` are optional arrays keyed by
unique task `id`. Duplicate or foreign IDs invalidate the projection.
Use one `job` and optional [commitment](quota-inputs.md) per tracked task.
For each evidence row describe what is known. Omitted judgments are unknown.

| Field | Values |
| --- | --- |
| `settled` | `owner` for an authorized decision, `open`, `unknown` |
| `check` | `detecting`, `weak`, `unknown` |
| `independent`, `reversible` | true, false, `unknown` |
| `change` | `local`, `conflict`, `harder`, `resolved`, `unknown` |
| `consequence` | `silent`, `visible`, `unknown` |
| `context` | `warm`, `cold`, `unknown` |

An open decision or explicit `change: "conflict"` holds dependent edits.
A contradiction reported only by a failed check holds consequential edits
and raises the effort floor for visible, reversible edits to High.
Silent errors and irreversible effects require both a settled decision
and a detecting check, even with a green suite. A lost acknowledgment after
a write requires a decision on idempotency and a check that observes
exactly one committed effect. Reproject only current results after
[checkpoint release](provider-handoffs.md#checkpoint-evidence).

Optional `adaptive.advice` for C uses task IDs and assessment fields only.
It can tighten judgment and evidence requirements. A refusal
(`{id, refused: true}`) stops that task. Invalid or missing advice leaves B's
assessment in place. Use only approved offline evidence. No call to a
classifier or additional spend is implied. Supply trusted aggregate
[quota projections](quota-inputs.md) as `adaptive.forecast` where available.

## Transport

For restricted tasks supply `adaptive.routes` rows with the task `id`.
Set `refused: true` to block all alternatives after refusal. An optional
`native` array restricts the session listing to exact verified entries,
one per model. Use an empty list when none qualify. Each entry has
`{model, provider, operations, verified, unattended}` with allowed derived
operations and two booleans. Missing proof, conflicting identity or
interactive-only access excludes that entry. Recheck all
[provider requirements](provider-handoffs.md) before disclosure. The host
owns verification and the current grants. An omitted list means the host
has already qualified its native transport for that task.

Model retirement stops new assignments only. Never apply it by filtering
discovery. Keep each active owner's route, association and commitments until
confirmed reconciliation. Without authoritative owner identity hold the
task and [reconcile](provider-handoffs.md#changing-settings).

When an MCP route is required set `requireMcp: true`. Neither native nor
CLI substitution qualifies. Only a [gateway offer](#direct-antigravity-gateway)
can serve that task. For a separately
approved standalone public comparison with no tools, dependencies, history
or writes, the host may project a first-party `cli` entry. Include exact
`model`, `provider`, `effort`, `tool` (`agy` or `claude`) and attest
`authorized`, `verified`, `unattended`, `included`, `independent`,
`publicBrief` and `toolsRestricted` as true. An offer returns `defer`
with `reason: "host-cli"` and no native arguments. Only the existing
[authorized host tool](provider-handoffs.md#cli-limits) can handle that
offer. Recheck its identity, allowance and permission first.

### Direct Antigravity gateway

Optional. With the registered `antigravity` MCP tools verified and explicitly
authorized, the host may add `gateway` to the same kind of task as a `cli` entry.

```js
{ id, requireMcp: true, gateway: { tool: "antigravity",
  offers: [{ model: "gemini-4-neon", effort: "medium" }, { model: "claude-opus-5-6", effort: "medium" }],
  usage: { observedAt, ...helperOutput },
  authorized: true, verified: true, unattended: true, included: true,
  independent: true, publicBrief: true, toolsRestricted: true } }
```

The host owns every tool call. The selector never starts the tool or
reserves capacity.

1. Call `list_models()` once. It returns `models` as `[{id, name}]` and
   `defaultModel`, plus `model`, `effort` and `efforts` for the selected model.
   For each candidate call `list_models({model: id})` and offer only that
   reply's `efforts`, one offer per exact ID and effort. Omit fixed IDs that
   list no efforts. Never add these IDs to `models`, `native` or quota
   associations.
2. Run [`quota.mjs antigravity`](quota-inputs.md#optional-readers) once with
   every candidate ID. Its `models` entry must name the pool for each offer. Pass its JSON as `usage` with `observedAt`, the UTC Unix
   second the host ran it. Each offer uses only its own pool. A reading older
   than five minutes, a missing or flagged pool, an unknown model or an empty
   weekly or `5h` window excludes that offer.
3. Select. Usable offers rank by pressure with any other eligible choice.
   Pins still apply. A chosen offer returns `defer` with
   `reason: "host-gateway"`, `route: "gateway"`, the model and effort, and no
   native arguments.
4. Call `research({public: true, model, prompt, effort})` with exactly that
   pair and the approved public brief. It closes its session by default.
   Verify the returned `model` and `effort` match and `closed` is true. Call
   `close_session({sessionId})` only for a session that was kept open.
5. Never resend a prompt that was sent or whose delivery is unknown. After a
   refusal never substitute another model, route or worker.

Record the job under route `gateway` and provider `antigravity`, never
Google, Anthropic or an OCX pool.

## Private observation example

This host module beside the router takes one authorized implementation task
`edit` with check `suite-v1`, known providers and stable opaque job and event
IDs. It records intended settings locally and never starts a worker.

The optional host callback `options.trace` receives one row per decision,
keyed by `ids`, `policy` and a boolean `shadow`. It reports eligible and
excluded requested settings with known identities, plus the deciding
factor. A `tie` means the leading choices matched on all ranking criteria.
An unavailable comparison can yield `unknown`. The router keeps these rows
out of launch arguments and CLI results. Only the host saves them.

```js
import { route } from "./route.mjs";
import { mergeJob } from "./selection-data.mjs";

export async function observeEdit(input, job, eventId, at) {
  const evidence = [{ id: "edit", job, settled: "owner", check: "detecting",
    independent: true, reversible: true, consequence: "visible", context: "cold" }];
  const traces = {};
  let shadow;
  const choice = await route(input, "select", {
    adaptive: { mode: "observe", evidence },
    trace: row => { traces[row.policy] = row; },
    observe: result => { shadow = result.decisions[0]; }
  });
  const live = choice.decisions?.[0];
  if (live?.action !== "assign") return choice;
  const { eligible, excluded, factor } = traces.A;
  const pair = (row, d) => row.eligible.find(p => p.model === d.model &&
    p.effort === d.effort && p.route === (d.route ?? "native"));
  const requested = pair(traces.A, live);
  if (!requested) throw Error("Missing requested setting");
  mergeJob({ id: eventId, kind: "start", at, job, task: "edit", policy: "A",
    probability: 1, workload: "implementation", harness: "codex", check: "suite-v1",
    consequence: "visible", requested, eligible, excluded, factor,
    shadow: { action: shadow.action, factor: traces.B.factor,
      ...(shadow.action === "assign" && { requested: pair(traces.B, shadow) }) } });
  return choice;
}
```

On reconnect call `route` with the same IDs and current constraints,
[handoff evidence](provider-handoffs.md#checkpoint-evidence) and results.
The host reads private history automatically. `job-history-unavailable`
means the host cannot rule out a safety hold. Check the owner-only
`RAILYARD_ROUTING_HOME` and snapshot integrity before retrying. Leave the
variable unset for its default location or use an absolute private path.
An empty string is invalid. Never clear an existing hold to retry.
Record actual settings,
attempts, close and follow-up separately using [job events](selection-data.md).
A shadow decision never receives credit for work performed by A.
