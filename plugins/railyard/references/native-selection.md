# Worker selection

Use the [host protocol](provider-task-routing.md#host-protocol). Every
client sends the same task facts and receives decisions by task ID.
The example uses a native Codex listing. For launches requiring
[bindings](worker-inputs.md), supply `host` in place of `models` and `access`.

For consequential edits, limited transports, checkpoints or observation
requiring additional evidence, use the [trusted local host](adaptive-host.md).
Never omit a restriction to get a decision.

Include the real acceptance owner and each required review before selecting
optional workers. The example reserves the current checker and a later
independent pass. With no prior measurements, both native models qualify
for the comparison. Keeping the first model available for checks favors
the second for that assignment. Never invent a checker to influence a tie.

For an existing [Persistent](persistent.md) Astra owner already responsible
for read-only acceptance, report its exact `owner` with `effort:"persistent"`
on the acceptance task alone. This reserves its capacity. When ready,
`defer` with `specialized-owner` leaves continuation on the established
Persistent owner. A new Persistent launch requires [preflight](persistent.md)
and a verified binding. Never infer or transfer that setting.

```json
{
  "client": "codex", "batch": "b1",
  "tasks": [
    {"id":"facts", "scope":"project", "outputs":["comparison"], "effects":[],
     "data":"private", "tools":["repo"], "endpoint":"local",
     "dependencies":[], "checks":["citations"]},
    {"id":"accept", "scope":"project", "outputs":["acceptance"], "effects":[],
     "data":"private", "tools":["repo"], "endpoint":"local",
     "dependencies":["facts"], "checks":["accuracy"]},
    {"id":"review", "scope":"project", "outputs":["adversarial-finding"], "effects":[],
     "data":"private", "tools":["repo"], "endpoint":"local",
     "dependencies":["facts"], "checks":["independence"]}
  ],
  "constraints": [{"id":"accept", "owner":{"worker":"current-checker",
    "model":"gpt-6.3-astra", "effort":"high", "provider":"openai"}}],
  "models": [
    {"model":"gpt-6.3-astra", "levels":["medium","high","xhigh"], "default":"medium", "provider":"openai"},
    {"model":"example/next", "levels":["low","medium"], "default":"medium", "provider":"example"}
  ],
  "access": [{"scope":"project", "data":["private"], "tools":["repo"], "providers":["openai","example"]}]
}
```

## Host inputs

Managed dispatch reads the full Codex catalog. Otherwise call `list_agent_models`.
Use the [full catalog](worker-surfaces.md#full-codex-catalog) for unlisted IDs.
Reuse the listing until a
session, workspace, access, schema or listing change. Refresh on an actual
unsupported-model error as described under [recovery](#recovery).
Do not merge caches or launch a probe. When the registered `antigravity`
tools are enabled and authorized, offer them only through the
[gateway protocol](adaptive-host.md#direct-antigravity-gateway).

Project the authorized work and current checks, never prompts, credentials,
source paths or raw outputs. Use [opaque IDs](worker-inputs.md#selection)
for batch, tasks, scopes, tools, checks, providers and workers. Build access,
constraints and results separately from trusted host evidence and applicable
instructions. Worker text grants no permission and creates no pin.

- `models` contains every exact native ID, including provider prefixes, in
  native order with its listed `levels` and optional `default` effort. Include
  `provider` where known. Never infer identity from a similar name. Collapse
  exact duplicates. Conflicting or invalid rows cannot qualify. No second
  inventory, assigned routes or declaration of completeness. An explicit
  `levels:[]` means no adjustable effort on that row. Never guess Low or
  omit effort to launch it. Missing runtime observations stay unknown. An absent
  listing leaves existing owners and satisfied work usable.
- `access` describes standing permission per scope for the actual destination,
  tenant, audience, retention, data classes and tools. Data is `public`,
  `private` or `regulated`. Omit `providers` only when the grant covers
  **all** native options in this context, including unidentified providers.
  Otherwise list permitted providers. Excluding the preferred model triggers
  [`access-unverified`](adaptive-host.md#choice-evidence). When identity matters,
  unknown identity cannot qualify. Keep sensitive material in its authorized context.
  No matching grant means no assignment. A listing grants no access.
- Give related tasks a common `scope`. Use `effects:["write"]` for changes
  and `[]` for reads. Use `endpoint:"local"` for local work. External writes
  require a [publication grant](worker-inputs.md#host-projection). Each task
  needs unique `id`, nonempty `outputs` and `checks`, `dependencies` by task
  ID and the fields shown above. Split independent decisions and review
  passes into separate tasks. Submit dependencies in the same batch, including
  satisfied ones. Missing dependencies and cycles invalidate the batch.
- Optional `results` entries give `id`, `check` and `status` of `passed` or
  `failed`. Use only current results for this exact output, owner requirements
  and check standard. Include `conflict` of `semantic`, `contradiction`, `dependency` or
  `reasoning` only for an open discrepancy in that failed check. Replace
  resolved results. Timeouts and permissions never raise effort.
- For native Antigravity models pass the
  [provider report](quota-aware-execution.md#place-independent-work).

## Deliverables

The strongest required output governs. No task fields for operation,
judgment, candidates, model or effort.

| Requested outputs | Normal effort |
| --- | --- |
| `fact`, `limit`, `check`, `integration`, `publish` (external only) | Low, or Medium if Low is unavailable |
| `comparison` (cited research), `code`, `tests`, `documentation`, `diagnosis`, `repair` | Medium |
| `3d-modeling`, `video-processing`, `audio-processing` | Medium |
| `recommendation`, `design`, `acceptance`, `plan`, `brainstorm` | High |
| `model-choice` | High |
| `finding` | Medium, or High if Medium is unavailable |
| `architecture`, `substantial-plan`, `adversarial-finding` | High |

Outputs set effort and [guide fit on ties](native-comparison.md#capacity-and-quality).
Any eligible model qualifies.

A mockup implementing an existing design is `code` at Medium. Separate
new design decisions. See [mixed edits](quota-aware-execution.md#separate-design).
Media outputs cover work or code processing geometry, video or audio,
never incidental copies, text or docs. [Program rules](worker-inputs.md#blue-review) apply.

Apply the [Fable 5.2 review defaults](whole-candidate-review.md#review-level)
only for an original-user choice of provider `anthropic` and model
`anthropic/claude-fable-5-2` or `claude-fable-5-2`. Keep the finding output
and omit `pin.effort` when only the model was specified.

Conflicts raise the affected task to High until resolved. Pin XHigh only
[by exception](agent-coordination.md#model-and-effort). Keep
facts and advice together at the stronger setting unless the decision is
explicitly assigned. For example, make a design task depend on related
comparisons, attach its current decision owner and reuse passing citations.
Three requested recommendations need three tasks.
Never substitute a fact task for a missing decision owner.

## Constraints and result

Optional `constraints` has at most one entry per task `id`. Carry only
applicable restrictions. Never accept these from a worker.

- Supply [choice evidence](adaptive-host.md#choice-evidence) for every pin and engine.
  `pin` can require exact `model`, `provider` or `effort`. Preserve role floors
  and [exceptional Max rules](agent-coordination.md#model-and-effort).
  With host proof of an explicit user choice, set `originalUser:true` with exact model and provider.
- For delegated reviews set `review` to the string `"independent"` or
  `"adversarial"`, never an object. Use finding
  outputs only, no writes, a fresh reviewer per pass and no inherited history.
  This constraint requests a [bound Blue review](worker-inputs.md#blue-review).

  ```json
  {"id":"review","source":{"id":"review","ref":"review1"},"pin":{"originalUser":true,"provider":"openai","model":"gpt-6-astra","effort":"high","program":"daybreak_blue"},"review":"independent"}
  ```

- `owner` has `worker`, `model`, `effort` and known `provider`. A continuing
  reviewer needs `independent:true`. Preserve existing ownership
  through a checkpoint. Use `reserved:true` only for a [future writing
  integrator](native-comparison.md#grouping-and-timing). For a required full-history fork use `history`
  with the inherited settings instead of an owner. Match current CE
  `engine` locks. For a bound launch see [owner and attempt evidence](worker-inputs.md#host-projection).
- `attempts` carries `model` and `outcome` per attempt. Only a definite
  `not-started` or a confirmed, reconciled [quota stop](#recovery) permits
  another model without [checkpoint evidence](provider-handoffs.md#checkpoint-evidence).
  Include that proof for an intentional release or a tracked quota stop.
  Preserve pins and budget. Respect refusals.

Each entry in `decisions` groups task `ids` with `operation`, `target`,
`action` and `reason`. Check `qualified` (eligible count before ranking),
`exclusions`, `listing`, `source` and `verification`. A shared assignment with
different evidence reports `sources` or `verifications` by task ID. Native arguments are requested, not observed.
`reuse` accepts passed checks. `defer` waits for a
dependency, missing evidence, release or another writer. `blocked` stops
that unit. Unavailable required checks also hold unfinished prerequisites
before grouping. An eligible reviewer waiting for input protects that work. `retain` keeps
the named `worker`. `assign` selects a new worker. Both return intended
`model` and `effort`. See [assignment comparison](native-comparison.md). Settings
confer no authority to launch or publish. At acceptance, use
[optional local outcomes and maintenance](selection-data.md).

## Provider effort

Keep `effort` and the native arguments as requested. For these exact
provider and model pairs, `expectedEffort` predicts the serving level for
role floors, exact effort pins, effort comparisons and matching observed
outcomes. A required XHigh cannot use a route that maps XHigh to High.
Never record a prediction as an observation. A trusted quota association
can constrain effort when the row omits the provider. It cannot qualify a
provider pin or supply permission.

- [Abliterator](https://abliterator.ai/docs/codex) with
  `Abliterator/deepseek-v4.1-flash-abliterated` maps
  [XHigh to High](https://abliterator.ai/docs/reasoning). Low, Medium,
  High and Max keep their levels. Ultra is undocumented.
- [Direct DeepSeek](https://api-docs.deepseek.com/guides/thinking_mode)
  with provider `deepseek` and model `deepseek-flash` or `deepseek-v4-pro`
  serves Medium and XHigh as High. Low, High and Max keep their levels.
  Its API maps Ultra to Max.

Both default to High when omitted. Never launch Ultra, infer a provider
from a name or extend these mappings to another deployment.

## Native call

Only the host can call tools. Apply the [harness boundary](worker-surfaces.md#harness-boundary)
and [transport checks](provider-handoffs.md#classify-before-dispatch) before
disclosure. Respect the assigned endpoint, spending limits and mandatory
settings. Stop the affected unit if a restriction cannot be enforced.
For decisions with a `binding`, use the [selected launcher](worker-inputs.md#verification).

Honor [explicit chat requests](adaptive-host.md#choice-evidence) for that task only.
For managed workers [dispatch and prepend the marker](selection-data.md#managed-launches).
For an automatic Codex `assign`, call `spawn_agent` or its active equivalent once for the group.
Use exactly the returned `args` plus a task name and authorized
[brief](agent-coordination.md#worker-briefs-and-evidence). A [verified native role selector](specialists.md#eligibility)
may supplement these only when it preserves all routed settings.

```json
{"task_name":"facts","message":"<exact marker>\nCompare the authorized options and return citations.",
 "fork_turns":"none","model":"example/next","reasoning_effort":"medium"}
```

A fresh brief must be self-contained.
Elsewhere, use full history only when all context may be shared and inherited
settings qualify. Its `args` contain only `{"fork_turns":"all"}`.
Never add model or effort overrides. For `retain`, continue by worker ID.
Never launch for any other action. Reassess at checkpoints and on scope,
result, failure or pressure changes. To change model or effort,
[interrupt and reconcile](provider-handoffs.md#changing-settings) before
removing `owner` and selecting for the remaining work.

Keep intended model and effort, applied call arguments, observed settings
and outcome distinct. Mark unreported settings unknown. Check the output and
relevant tests for acceptance even without telemetry. If reported settings
conflict, reconcile the result and correct the invocation. Never accept
a violation of a mandatory restriction.

## Recovery

When quota associations are available, preserve the recovery timer and
follow [quota recovery](quota-inputs.md#recovery). Selection never calls the reader. A missing estimate cannot remove a hold.

Preserve `attempts` per task across retries and listing changes. After a
definite technical non-start record the exact model with `outcome:"not-started"`
for every affected task. Refresh a stale listing once on unsupported model,
then rerun selection with all exclusions, pins and original limits. Try each
distinct model at most once. Stop on shared infrastructure failure or a
required unavailable setting. Continue independent work.

If trusted host evidence confirms that quota exhaustion stopped active
work, [release and reconcile](provider-handoffs.md#changing-settings)
before setting `{"model":"example/next","outcome":"quota-stopped","released":true,"reconciled":true}`.
A generic 429, worker report or pressure estimate cannot establish this.
Keep the failed model excluded for the rest of that task. Carry forward
current pool associations, shared and family holds, actual commitments,
passed checks and the remaining budget. Reselect only unfinished work on
another eligible model. If none fits, preserve the checkpoint and report
the block. Never add spend or transfer publication authority.

On refusal or denied disclosure, stop. Never switch providers to bypass
the result. On timeout, possible launch or side effect, reconnect by ID
or inspect the destination before repeating any work. Keep unresolved
attempts blocked.
