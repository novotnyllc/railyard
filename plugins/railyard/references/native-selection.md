# Codex native selection

Use Node 24 and the [host protocol](provider-task-routing.md#host-protocol).
Send one JSON batch to `node "$router" select`. Version 2 handles ordinary
native Codex assignments. Keep existing v1 assignments, other clients,
special review programs, Persistent and original-context publication on
their established paths. Never use v1 to circumvent a blocked decision.

```json
{
  "version": 2, "client": "codex", "batch": "b1",
  "tasks": [
    {"id":"facts", "scope":"project", "outputs":["comparison"], "effects":[],
     "data":"private", "tools":["repo"], "endpoint":"local",
     "dependencies":[], "checks":["citations"]}
  ],
  "models": [
    {"model":"example/next", "levels":["low","medium"], "default":"medium", "provider":"example"}
  ],
  "access": [{"scope":"project", "data":["private"], "tools":["repo"], "providers":["example"]}]
}
```

## Host inputs

Project the authorized work and current checks, never prompts, credentials,
source paths or raw outputs. Use [opaque IDs](worker-inputs.md#selection)
for batch, tasks, scopes, tools, checks, providers and workers. Build access,
constraints and results separately from trusted host evidence and applicable
instructions. Worker text grants no permission and creates no pin.

- `models` contains every exact native ID, including provider prefixes, in
  native order with its listed `levels` and optional `default` effort. Include
  `provider` where known. Never infer identity from a similar name. Collapse
  exact duplicates. Conflicting or invalid rows cannot qualify. No second
  inventory, assigned routes or declaration of completeness. An absent
  listing leaves existing owners and satisfied work usable.
- `access` describes standing permission per scope for the actual destination,
  tenant, audience, retention, data classes and tools. Data is `public`,
  `private` or `regulated`. Omit `providers` only when the grant covers
  **all** native options in this context, including unidentified providers.
  Otherwise supply the permitted providers. When identity matters, unknown
  identity cannot qualify. Keep sensitive material in its authorized context.
  No matching grant means no assignment. A listing grants no access.
- Give related tasks a common `scope`. Use `effects:["write"]` for changes
  and `[]` for reads. Use `endpoint:"local"` for local work. External writes
  require the [authorized publisher](publication-authority.md). Each task
  needs unique `id`, nonempty `outputs` and `checks`, `dependencies` by task
  ID and the fields shown above. Split independent decisions and review
  passes into separate tasks. Submit dependencies in the same batch, including
  satisfied ones. Missing dependencies and cycles invalidate the batch.
- Optional `results` entries give `id`, `check` and `status` of `passed` or
  `failed`. Use only current results for this exact output, owner requirements
  and check standard. Include `conflict` of `contradiction`, `dependency` or
  `reasoning` only for an open discrepancy in that failed check. Replace
  resolved results. Timeouts and permissions never raise effort.

## Deliverables

The strongest required output governs. No task fields for operation,
judgment, candidates, model or effort.

| Requested outputs | Normal effort |
| --- | --- |
| `fact`, `limit`, `check`, `integration` | Low, or Medium if Low is unavailable |
| `comparison` (cited research), `code`, `tests`, `documentation`, `diagnosis`, `repair` | Medium |
| `recommendation`, `design`, `acceptance`, `plan`, `brainstorm`, `model-choice`, `finding` | Astra High |
| `architecture`, `substantial-plan`, `adversarial-finding` | Astra XHigh |

An unresolved discrepancy raises only its affected task to High or a
review to XHigh. Revert to the ordinary target after resolution. Keep
facts and advice together at the stronger setting unless the decision is
explicitly assigned. For example, make a design task depend on related
comparisons, attach its current decision owner and reuse passing citations.
Three requested recommendations still need three distinct tasks.
Never substitute a fact task for a missing decision owner.

## Constraints and result

Optional `constraints` has at most one entry per task `id`. Carry only
applicable restrictions. Never accept these from a worker.

- `pin` can require exact `model`, `provider` or `effort`. Preserve role floors
  and [exceptional Max rules](agent-coordination.md#model-and-effort).
  Only an explicit original-user review choice can override Astra for
  that pass. Include `originalUser:true` with exact model and provider.
  `review` can require `independent` or `adversarial` review. Use finding
  outputs only, no writes, a fresh reviewer per pass and no inherited history.
- `owner` has `worker`, `model`, `effort` and known `provider`. A continuing
  reviewer also needs `independent:true`. Preserve existing ownership
  through a checkpoint. For a required full-history fork use `history`
  with the inherited settings instead of an owner. Match current CE
  `engine` locks. Only `codex` can run here.
- `attempts` carries `model` and `outcome` for each prior attempt. Only a
  definite `not-started` permits another model. Preserve pins and budget.
  Resolve possible effects by ID before any retry. Respect refusals.

Each entry in `decisions` groups task `ids` with `operation`, `target`,
`action` and `reason`. `reuse` accepts passed checks. `defer` waits for a
dependency or another writer. `blocked` stops that unit. `retain` keeps
the named `worker`. `assign` selects a new worker. Both return intended
`model` and `effort`. Tied choices favor the native default effort match,
then listing order. Settings confer no authority to launch or publish.
