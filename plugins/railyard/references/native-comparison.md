# Comparing native assignments

Use [native selection](native-selection.md). Preserve the actual acceptance
owner and each independent review in the same batch, including checks that
depend on unfinished work. Use current owner settings and real dependencies.
Never add a dummy reviewer, worker or benchmark. A coordinator who can only
coordinate cannot count as an implementer.

## Capacity and quality

Reserve those checks and current owners once before considering additional
assignments. Keep the scope, effort and independence of each required pass.
A known hold excludes the affected setting. Never move a pin for capacity.
If an existing commitment leaves too little for a required check, report
`blocked/capacity` on that check even before its dependencies finish. Stop
new commitments against the short balance. Keep other allowances usable
and preserve current owners through release.

Use the optional `quota.associations` already known to the host. Bind each
exact `model` to its `ocxPool`, `provider` and `allowance`. No account lists
or inferred providers. Ignore extra metadata on a known association.
Reject contradictory provider evidence. Baseline A treats unknown pressure
as balanced for ranking only. Never assume any quantity is available.
Charge attributable demand separately to every
applicable window, sharing its remaining balance across aliases. Never add
overlapping windows or convert work to quota. Recompute after actual work.

An access grant without billing fields covers only included use. For
separately approved metered work, use `billing:"metered"`, `budget` and
`maximum` on the grant plus a matching `budgets` record with `id`,
`limit`, `reserved`, `committed` and `exclusive:true`. Use integer units,
include retries and reserve the maximum for each assignment. The budget
owner carries the same budget into later batches. To credit a retained
worker, include a `reservations` array on that budget. Give each entry the
exact `ids`, `worker`, `model`, `effort`, known `provider` and integer `amount`
already included in `reserved`. Only the matching assignment can use that
amount. Charge any uncovered maximum. Never transfer credit to a retry or
a replacement. Unknown usage cannot grant new spending authority.

### Guarded baseline A

Compare results for the exact workload, check standard, Codex harness,
observed model and effort. Preserve better demonstrated acceptance on
equivalent work. Within the same local job or attempt standard, exclude
a peer with no successes when another has succeeded, or with a lower
acceptance rate when their 95% Wilson intervals do not overlap. A rate
version affects only work comparisons. Compare elapsed seconds and
acceptance separately. Drop a dominated option only when comparable evidence
shows it loses on at least one dimension and wins on none. Compare
shared dimensions across the remaining options. Prefer lower subscription
pressure, less total work, less elapsed time and higher capability, in that
order. Honor a requested `priority` of `time`, `work` or `capability` or
a real `deadlineSeconds`. Never substitute zero for missing observations.

On ties honor preferences and sufficient effort, then favor available Astra
6.3, Opus 5.6 and regular Neon for judgment and managed engineering. GLM
comes last. Balance commitments before drawing by pool or provider.
Managed draws use host assignment IDs. Astra gets an edge unless matching
`standards` favor Astra/Opus for `creative`, or Neon for `performance`,
`optimization`, `physics`, `gameplay` or `coordination`. Never relabel checks.
Keep [Claude job fit](provider-task-routing.md#claude-job-fit) for routine edits.

### Adaptive comparison B and C

Both use the same comparison after the host qualifies the candidates.
A change to the assessment can require a decision or a detecting check
first. Keep the owner for a focused local correction. A worker assignment
requires settled behavior and applicable permission. See
[native selection](native-selection.md) for the host controls.

Use [job history](selection-data.md) for the same workload, versioned
check, consequence, harness, route, provider, model and effective effort.
Compare complete paths from the initial observed setting through acceptance.
Include waiting, local corrections, failed starts, oversight, fallback and
abandoned work. Keep a whole total or its nonoverlapping components.
A refusal can consume resources but supplies no quality observation.
Directions for later disclosure and refusal still apply. With no path
history the selector can use existing native measurements. Never fill a
missing path window with an estimate for another deployment.

For example, ten accepted jobs each need one unit of oversight on the
constrained allowance. Three rescues cost twelve additional units each.
That path averages (10 + 36) / 10 = 4.6 units per acceptance. Eight rescues
raise it to 10.6. Against a direct path costing ten, the winner changes
if quality, other allowances and the deadline permit. These numbers are
illustrative. They establish no live savings.

- Apply the same 95% Wilson separation test on comparable quality samples.
  One ordinary miss alone does not establish a weak peer. Explore uncertain
  alternatives only on reversible work with visible failures and a detecting,
  independent check. A serious escaped defect suspends the specific use
  case across policies and groupings until independent disposition. Rotation
  of the recent sample cannot clear it.
- Preserve current floors and exact pins. Compare supported stronger
  settings when difficulty or a matching result on that model's lowest
  eligible effort justifies them. Collapse
  duplicate predicted settings on that [deployment](native-selection.md#provider-effort).
  A prediction never confirms execution. Reassess from the original floor
  after resolution. Max still needs an explicit qualifying request.
- A Pareto frontier can include costly upgrades with small gains. For the
  same implementation, route, provider, model and [coding index](selection-data.md),
  skip higher effort for a gain under 0.5 points out of 100 when **both**
  average API cost and elapsed time rise at least 50%, even under capability
  priority. This policy threshold applies only to comparable coding proxies.
  Keep exact pins. Never infer review quality or subscription savings from
  [coding scores](https://artificialanalysis.ai/agents/coding-agents) or
  [general model rankings](https://artificialanalysis.ai/leaderboards/models).
- Honor the deadline and explicit priority. Include dependent checks in
  timing when comparing separate steps. A complete elapsed path already
  includes review. A known late optional path cannot displace a timely one.
- Minimize additional projected shortfall across the applicable
  [quota windows](quota-inputs.md). Respect pressure and favor lower
  measured demand on a constrained shared balance. Otherwise identical
  native Low or Medium peers with complete windows below finish share draws
  by `1 + pressure` within the best tier. A lone pressed pool or a tier in
  reserve can use the next healthier verified tier. Different efforts
  retain actual pressure. Missing measurements grant no quota advantage.
  Compare commensurate work, then elapsed time.
  Prefer otherwise expiring headroom, lower sufficient effort and the
  authorized native OpenCodex route on ties. Within a shared allowance
  use measured demand, then current commitments and the last 32 comparable
  starts. Break a true tie with the same per-batch draw, then stable
  identity, and report `insufficient-evidence` when no stronger reason applies.

Clearly better acceptance on the same check excludes a peer before pressure
or the draw. A generic benchmark does not prove fit for weak or unchecked
work. List the provider on every native row. Supply every known authorized
quota association and fresh aggregate readings for every compatible pool,
including resets and actual commitments such as pending acceptance checks.
An unreadable pool stays neutral and never counts as spare capacity.

After reserving owners and checks, place optional groups with fewer
feasible resource choices first. If a group stops fitting, try moving one
earlier group to another qualifying pair. Preserve all required reservations,
quality and deadlines. Recheck admission against the updated balance.
This bounded search can miss a schedule that requires several moves.
Never claim it guarantees maximum throughput.

### Remaining work

For a voluntary checkpoint, compare only unfinished work. The host supplies
`owner` and `replacement` estimates with `capability` between zero and one,
`work` in comparable units, `elapsed` in seconds and `demand` on the same
constrained window. The separate `handoff` adds work, elapsed time and
demand for transfer, cold reconstruction and missed reuse. Supply
`reuse: "measured"` only with applicable evidence. Separate cached input,
retained session state and reasoning continuity. Preserve the reusable
prefix where supported. A changed model or effort alone proves no cache
outcome. See [context management](quota-aware-execution.md#manage-context).

Missing evidence, lower quality or no net gain keeps the owner. A benefit
after all overhead can justify a checkpoint request. The host still has
to [release and reconcile](provider-handoffs.md#changing-settings),
recheck permission and reselect before launching a successor.

## Grouping and timing

Common scope groups compatible work. Independent required lanes can run
concurrently even without history. For disjoint writes, list opaque
`resources` per task inside the scope. Unknown or overlapping writes stay
together or serialize. Preserve worktree isolation for concurrent writers.
Return the same verified owner on each compatible ID to retain a grouped
assignment. If only some IDs are ready, continue those IDs and defer
the others under the same reservation. A passed check does not release
a writer. Keep overlapping
writes on hold until release and reconciliation, including after a timeout
with no worker ID.

An optional `standards` array can identify comparable observations for the
exact `ids` in a group or an individual piece. Each entry has `ids`,
`workload` and `check`. Use a versioned check identifier. For a single task
with one check, the defaults are its derived operation and that check ID.
Use the grouped standard for the whole unsplit assignment, including
coordination and repair. For the split, use each piece plus the acceptance
owner's `integration` observation under the group check for the extra handoff,
repeated context, scheduling, tests and integration. Count required
acceptance and independent passes separately, once each. Never count the
same observation as both whole and part. Without a whole observation,
use compatible member estimates and sum known demand per window.

Require a current acceptance owner whose dependencies cover every piece
directly or transitively. Verify scope, data and tools. Every piece and
the extra integration step must meet the unsplit quality floor. Never
assign additional integration work to a specialized checker.

For parallel writes, give the future acceptance owner the `integration`
output, write permission, dependencies and `owner.reserved:true` before
any integration attempt or result. This reserves capacity while allowing
its prerequisites to write. When `confirm-integration-owner` appears,
verify the prerequisite writers have released their resources, confirm
actual ownership and remove the flag before continuing. A reservation
alone cannot launch or resume a worker.

By default an owner holds an active write claim even while deferred.
For `active-integration-owner`, reconcile the current writer before
release. Never relabel an active or uncertain writer as a reservation.
`reconcile-owner` means the reservation conflicts with the task or
execution evidence.

Supply `slots` only for known parallel capacity. Consider one split along
independent task boundaries. Compare total work to acceptance and the
longest path through the available slots, integration and checks. Preserve
quality and protect required checks. Split only when work and time are
no worse and at least one improves. Keep optional pieces together if
demand, overhead or quality is unclear, or if adding them would consume
a constrained reserve. For B and C, keep warm or uncertain context
together. Only consider a split for a sole optional group with cold
context and separate, comparable step measurements. Keep comparison
values private.
