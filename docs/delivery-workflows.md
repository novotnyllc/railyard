# Intake, worker assignment, and delivery

Handle short standalone requests and questions directly. For advice alone,
[Recommend](https://railyard.express/skills/recommend/) suggests a model,
effort and a prompt. For ongoing product work,
[Manage](https://railyard.express/teams/) keeps the PM, checkpoints and
decisions across assignments. A user can request one specialist without
starting an initiative.
Use Orchestrate for coordinated, long or complex work, authorized repository
delivery, or explicit Railyard requests. Within that workflow, assign
substantive work to workers and report any delegation blocker.

Use documented behavior, do the authorized work and verify the result.
Before unattended work, [group questions only the user can resolve](../plugins/railyard/skills/orchestrate/references/readiness.md).
Reuse existing decisions and grants. Keep checks for sensitive transfers,
spending and publication at the action they govern.

## Choose the smallest useful assignment

| Situation | Assigned stage | Completion boundary |
| --- | --- | --- |
| Everyday question | Current conversation | Answer |
| Assigned investigation | Worker using the relevant tools | Answer and evidence |
| Planning, debugging, or review | Native worker, or the matching CE or specialist skill when requested | Requested artifact or findings |
| Implementation or fix | Deliver worker using native tools (CE when requested or required) | Authorized endpoint and verification |
| Create a PR or push user-requested commits to an existing PR | Git and the forge CLI by default. Open PRs ready for review, never as drafts | Deliver continues to the authorized endpoint |
| Address PR feedback or watch CI | The delivery owner or an active CE watcher. The [T3 PM](https://railyard.express/teams/t3/#know-who-launches-a-worker) owns host-only actions such as PR watches. | One owner for review settlement, CI, and the watch loop |
| Authorized fleet placement | Worker on a verified route | Acceptance evidence from the assigned host and carrier |

Assign `deliver` for implementation, fixes, and open-PR intent. The worker
uses native tools and selects a CE workflow only when explicitly requested or required by the repository. Merge authority follows effective `railyard.merge` (`manual` by default, overridable via global or repository Git config): under `manual`, ordinary requests open a ready PR, settle required checks and automated reviews, resolve valid findings, prevent automatic landing, and hand back for merge approval; under `auto` or an explicit merge request, they run through confirmed merge and any required release
or deployment and consumer verification. Plan-only, diagnosis-only,
review-only, local-only, PR-only, and no-merge requests stop at their stated
endpoint. Required approvals and repository holds take precedence.
For PR-only, push-only, or `manual` work without explicit landing authority, apply the [merge authorization at publication](../plugins/railyard/references/merge-queues.md#holds) rules before publishing. Follow the repository's merge queue
where configured. For a direct merge, verify the reviewed head, required
checks and approvals, and review-thread resolution before merging. Confirm
that the PR landed.

```mermaid
flowchart TD
    request["Requested outcome"] --> orchestration["Orchestrate assigns an authorized worker"]
    orchestration --> placement{"Would authorized fleet placement help?"}
    placement -- No --> worker["Assigned worker"]
    placement -- Yes --> readiness["Verify required host and project readiness"]
    readiness --> worker
    worker --> workflow{"CE requested or required?"}
    workflow -- Yes --> ce["One CE workflow"]
    workflow -- No --> check["Proportional verification"]
    ce --> check
    check --> publish{"PR publication in scope?"}
    publish -- Yes --> review["Independent local review before publication"]
    review --> pr["Native commit/push/PR"]
    publish -- No --> result["Requested artifact and evidence"]
    pr --> settlement["One delivery owner settles review and CI"]
    settlement --> terminal{"Merge in scope?"}
    terminal -- No --> result
    terminal -- Yes --> merged["Repository merge process and confirmation"]
    merged --> tail{"Further delivery required by selected endpoint?"}
    tail -- No --> result
    tail -- Yes --> proof["Release/deployment, then consumer proof, as required by endpoint"]
    proof --> result
```

## Coordinate external implementation

When a user or repository explicitly requires a different engine for a bounded code change, assign it to `ce-work`.
Each run binds one engine. A coordinating chat can assign disjoint changes to
different engines using separate runs. Use `mode:return-to-caller` to hand
verified changes to the worker responsible for the combined delivery. Report
the actual route. [Work across harnesses](../site/src/content/pages/what-it-does/work-across-harnesses.md)

## Keep one workflow owner

One delivery owner follows review feedback, CI, and the watch loop with native tools. Keep any active watcher. Start a CE watcher only for requested or required CE settlement on an unwatched PR. Railyard carries the user's
requested endpoint and verifies the returned evidence.

With the default light level, run repository checks and one independent local
review of the cumulative change before first publication. When feedback requires a repair push, review
the repair and its affected behavior. Repeat the broad review when the design
or risk changes materially or the original coverage is uncertain. Batch fixes
and push once per batch. After one substantive bot repair batch shared across reviewers,
link safe independent P2 bot findings to issues. Human feedback follows
the usual dispositions. CI-only and human-only repairs leave the batch available. Resolve real blockers
in the PR. Thermos and deeper review remain available for higher-risk work.

Use `gh-stack` for related dependent PRs when useful; keep independent PRs
independent. Resolve missing tooling at the stage that needs it through its
supported manager.

## Native children and visible tasks

Use native subagents within the current harness. In [T3 Code](https://railyard.express/teams/t3/),
use the native catalog for native launches. Host-directed T3 delegation
uses the current capability snapshot and checks the exact permission,
provider instance, base and workspace. Return to the original parent to
reconcile reservations before retrying. An authorized PM handoff never
transfers that T3 binding.

Apply the
[harness rules](../plugins/railyard/references/worker-surfaces.md#harness-boundary)
at every depth, including CE scripts, retries and remote work. Each assigned
worker returns evidence to Orchestrate without re-entering intake. Give each
mutable scope one writer and a clear validation boundary. Serialize
shared-file integration and dependent changes.

[Worker selection](../plugins/railyard/references/native-selection.md)
uses the current client's capabilities and the required outputs.
Keep the acceptance owner and independent reviewers in the batch. Reuse
current facts. Assign checks, evidence and decisions according to their
outputs. When effort or model must change, [stop and reconcile the previous owner](../plugins/railyard/references/provider-handoffs.md#changing-settings)
before assigning the remaining work. Preserve any CE engine, watcher and
publisher across handoffs. A blocked task keeps its restrictions.

Visible tasks are user-owned. A coordinator may create one when it serves the
authorized work and an owner-controlled policy permits the destination's
provider, tenant, audience, and data class, under the
[user-visible task rules](../plugins/railyard/references/agent-coordination.md#user-visible-tasks).
Fleet or remote work must use a supported, authorized placement surface; a
saved project or fleet catalog alone does not permit a destination. If the necessary placement
surface is unavailable, report that limitation without silently changing
provider, model, account, or host. SSH command execution alone is not a remote
agent.

Only the user-facing top-level chat updates its own
[title](../plugins/railyard/references/task-titles.md) for meaningful changes
or explicit requests. Leave child titles alone. Follow the
[worktree ownership policy](../plugins/railyard/references/agent-coordination.md#worktree-ownership)
for cleanup. Task archival and process cleanup require separate authorization.
For macOS Codex recovery, use
[Agent Utilities](https://github.com/novotnyllc/agent-utilities/tree/main/plugins/agent-utilities/skills/cleanup-codex).

## Fleet and account work

Orchestrate arranges authorized fleet placement when it helps a stage. It
uses Roundhouse for candidate readiness and checks current load when capacity
matters. An assigned worker runs bounded remote commands over approved SSH.
Routine and local-only work use local workers.

Roundhouse owns fleet inventory and reconciliation. Missing required readiness
becomes a prerequisite; it does not authorize silent installation or unrelated
machine changes. Cross-project work names an integration owner for each project
and keeps branch and working-tree ownership explicit.

## Source skills

- [`deliver`](../plugins/railyard/skills/deliver/SKILL.md)
- [`orchestrate`](../plugins/railyard/skills/orchestrate/SKILL.md)
