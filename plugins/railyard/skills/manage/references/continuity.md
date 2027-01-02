# One initiative, one PM

Work from the project. In Git only, check
`node "$plugin/skills/config/scripts/config.mjs" show` using the active
plugin root. Stand down if off. Skip this check for known non-Git projects.
If Git or permissions fail, resolve access before proceeding. A failed
check cannot establish non-Git status or justify a second store.

Identify the initiative and agreed authoritative location before acting, including on another clone
or host. Prefer an existing tracker with an exclusive conditional PM claim
and revision-checked updates. Otherwise use the [local fallback](#local-fallback)
for coordination. Keep product facts in their existing sources and link
to them. A private checkpoint is no authority to send data elsewhere.

## Start or take over

Read the brief, current decisions, open assignments, limits and the most
recent integrated evidence. Resolve discrepancies against original sources
and Director corrections. Retain superseded decisions with reasons. Identify
active producers, worktrees, watchers, approvals and pending effects before
claiming responsibility. Adopt existing work once. If another PM is active,
send changes through that owner under existing communication grants or wait
for handoff. Never initialize around a missing, inaccessible or stale record.

Adapt this short Markdown body to the initiative.

```md
# Outcome and approved scope
Vision, requirements and non-goals → sources
# Milestone and status
Active / held / paused / stopped / accepted, checks, evidence, next trigger
# Roadmap
Prioritized backlog, dependencies, deferred work and blockers
# Decisions
Director grants, limits and holds, supersessions, architecture and contracts
# Team preferences (only if requested)
Initiative overrides, continuing responsibilities and unverified capabilities
# Assignments and effects
Task + attempt, accountable owner, workspace, route, run ID, phase, evidence
# Remaining resources
Shared spend, capacity, deadline, active wakes, next action and escalation
```

Brief new owners once with scope, authority, constraints, dependencies,
interfaces, checks and stop conditions. Then send only relevant changes
and evidence pointers. Retrieve details on demand. Update at meaningful
transitions, keeping the current summary small. Exclude credentials and
unnecessary private content.

## Act once

- On every event reconcile PM identity, revision, holds, current attempt
  and real owner against native runs, workspaces, tracker, destinations
  and evidence. After compaction restore the original claim from trusted
  session context. If identity or ownership is uncertain, stop mutations.
  Do not infer failure from silence, age or a lost tool response.
- Before dispatch or another external effect, conditionally save a unique
  task and attempt with reserved owner, exclusive writing scope, action,
  limits and expected next event. Only the successful reserving turn may
  act, once, after checking the claim and authority remain current. Save
  the returned ID and actual state. A reservation without a result means
  **unknown**. Locate and adopt the effect or prove absence and end the
  attempt before retrying. No blind replay, even after a crash.
- Match incoming evidence to task, attempt, owner, run and target revision.
  Ignore duplicates. Record late results separately without closing a newer
  attempt, lifting holds or launching successors. Recheck changed evidence
  before accepting. Confirm the old writer stopped and released its scope
  before reassignment. Reconcile if a conditional update loses.
- On a Director correction, pause, reprioritization or stop, immediately
  propagate affected holds, persist them, reconcile acknowledgements,
  in-flight effects and remaining limits. Retire obsolete wakes. Update
  dependencies and checks. Preserve unrelated approved work. Resume only
  on valid authority and keep a stopped record to reject delayed events.
- On a stall compare the agreed checkpoint with native progress. Unblock,
  narrow or hand back to the same owner first. On exhaustion, denial or
  unresolved ambiguity record the blocker and next eligible event, notify
  the Director when reachable and stop affected retries. Report surprises
  promptly. Answer status from current evidence without waiting on workers.

## Handoff and wakes

To move this thread's live work use [Handoff](../../handoff/SKILL.md).
For a new conversation or harness, pass the authorized location, initiative
ID, last revision, holds and next trigger. Quiesce old management actions
and wakes, save pending effects, release and have one successor claim.
Confirm the successor before treating the handoff as complete. After loss
or restart first verify the previous PM and its wakes cannot still act,
that takeover is authorized and the record is current. Recover explicitly
if release was impossible. Reconcile all live work before new effects.
Preserve budgets and active worker ownership across changes of PM.

Prefer [native events and bounded waits](../../../references/worker-surfaces.md#tool-behavior)
for completion, failure, review, decisions and unblocked work. While active,
advance independent work. At idle wait economically for a real trigger.
For unattended work apply [readiness](../../orchestrate/references/readiness.md).
Use a scheduled check only if supported and authorized, with one verified
target, reason, sparse cadence, cutoff and cancellation path. Reuse an
existing check. Reconcile missed events on wake. Stop when no work remains.

- Codex can use a same-chat heartbeat where separately enabled and approved.
- Claude Code can use completion notices and supported `SendMessage`
  follow-ups. Session `/loop` checks expire.
- Antigravity Swarm waits and timers depend on the active session. App
  Automation is a separate capability requiring its own verified context.
- OpenCode idle reports concern the live session. Verify any resume route.

Check the actual host before relying on these. A checkpoint survives
compaction but cannot start a turn or guarantee notification after shutdown.
Without a verified wake, state the pending trigger and exact manual resume
prompt, e.g. `$railyard:manage Resume catalog from this checkout`.

## Local fallback

Use Node 24 with POSIX `process.getuid()`, an owned private directory
(0700) and a trusted local filesystem supporting exclusive creation, hard
links and atomic same-directory rename. Where unavailable, coordinate via
a tracker with conditional claims and revisions. Reconcile existing state
before any authorized move. This helper provides cooperative coordination,
without authentication or distributed locking.

Run from the project using the installed skill. The default file is
`railyard/manage/<slug>.md` inside the Git common directory, shared across
linked worktrees only. For non-Git projects or a prearranged private store,
use the agreed existing directory outside tracked content and append
`--dir /absolute/private/directory` to **every** invocation. Do not switch
stores on error.

```sh
cp_script="$plugin/skills/manage/scripts/checkpoint.mjs"
node "$cp_script" init catalog pm-1 < "$private_body"
node "$cp_script" read catalog
node "$cp_script" write catalog "$revision" "$my_claim" < "$private_body"
node "$cp_script" release catalog "$revision" "$my_claim"
node "$cp_script" claim catalog "$revision" pm-2
# Only for verified loss of an unreleased PM
node "$cp_script" recover catalog "$revision" pm-3
```

Use a lowercase alphanumeric slug with optional internal hyphens and a
distinct PM ID starting with a letter or digit. Supply only the complete
Markdown body via private stdin on init/write. Each successful mutation
returns a fresh Revision and Owner. Retain your own `PM_ID@generation`
from init, claim or recovery in the owning session. Never adopt a claim
from a read. Use the revision of the snapshot you actually reconciled.
Transfer preserves the entire body. Read returns both headers and body.

On conflict or interruption stop, read and reconcile before editing. A
sibling `.md.lock` blocks mutations. Verify no live writer, preserve any
staged content privately and compare with the committed file and actual
effects before moving an abandoned lock aside. If uncertain leave it and
escalate. Never edit the checkpoint directly or recreate lost state from
an old summary.
