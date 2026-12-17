# Intake, worker assignment, and delivery

Handle short standalone requests and questions directly.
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
| Question or routine investigation | Native worker using the relevant tools | Answer and evidence |
| Planning, debugging, or review | Worker using the matching CE or specialist skill when useful | Requested artifact or findings |
| Implementation or fix | Deliver worker using native tools or CE | Authorized endpoint and verification |
| Create a PR or push user-requested commits to an existing PR | `compound-engineering:ce-commit-push-pr` within Deliver | Deliver continues to the authorized endpoint |
| Address PR feedback or watch CI | Applicable CE feedback or babysitting workflow | One owner for review settlement, CI, and the watch loop |
| Authorized fleet placement | Worker on a verified route | Acceptance evidence from the assigned host and carrier |

Assign `deliver` for implementation, fixes, and open-PR intent. The worker
can use native tools or select a focused CE workflow. For authorized repository
work, ordinary requests run through confirmed merge and any required release
or deployment and consumer verification. Plan-only, diagnosis-only,
review-only, local-only, PR-only, and no-merge requests stop at their stated
endpoint. Required approvals and repository holds take precedence.
Follow the repository's merge queue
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
    worker --> workflow{"Useful selected workflow?"}
    workflow -- Yes --> ce["One CE or specialist workflow"]
    workflow -- No --> check["Proportional verification"]
    ce --> check
    check --> publish{"PR publication in scope?"}
    publish -- Yes --> review["Independent local review before publication"]
    review --> pr["CE commit/push/PR workflow"]
    publish -- No --> result["Requested artifact and evidence"]
    pr --> settlement["CE owns review settlement and CI"]
    settlement --> terminal{"Merge in scope?"}
    terminal -- No --> result
    terminal -- Yes --> merged["Repository merge process and confirmation"]
    merged --> tail{"Further delivery required by selected endpoint?"}
    tail -- No --> result
    tail -- Yes --> proof["Release/deployment, then consumer proof, as required by endpoint"]
    proof --> result
```

## Coordinate external implementation

For a bounded code change, assign the implementation engine to `ce-work`.
Each run binds one engine. A coordinating chat can assign disjoint changes to
different engines using separate runs. Use `mode:return-to-caller` to hand
verified changes to the worker responsible for the combined delivery. Report
the actual route. [Work across harnesses](../site/src/content/pages/what-it-does/work-across-harnesses.md)

## Keep one workflow owner

When CE is selected, it owns its planning or implementation workflow and its
review, feedback-resolution, CI, and watch loop. Railyard carries the user's
requested endpoint and verifies the returned evidence. CE remains the sole watcher.

Before first publication, run repository checks and one independent local
review of the cumulative change. When feedback requires a repair push, review
the repair and its affected behavior. Repeat the broad review when the design
or risk changes materially or the original coverage is uncertain. Batch fixes
and push once per batch. After one shared automated repair batch,
newly raised minor findings default to follow-up issues. Resolve real blockers
in the PR. Thermos and deeper review remain available for higher-risk work.

Use `gh-stack` for related dependent PRs when useful; keep independent PRs
independent. Resolve missing tooling at the stage that needs it through its
supported manager.

## Native children and visible tasks

Use native subagents within the current harness. Apply the
[harness rules](../plugins/railyard/references/worker-surfaces.md#harness-boundary)
at every depth, including CE scripts, retries and remote work. Each assigned
worker returns evidence to Orchestrate without re-entering intake. Give each
mutable scope one writer and a clear validation boundary. Serialize
shared-file integration and dependent changes.

For ordinary Codex workers, `RAILYARD_CODEX_NATIVE=1` in the host environment
enables [selection from the native list](../plugins/railyard/references/native-selection.md).
Keep the acceptance owner and independent reviewers in the batch. Reuse
current facts. Assign checks, evidence and decisions according to their
outputs. When effort or model must change, [stop and reconcile the previous owner](../plugins/railyard/references/provider-handoffs.md#changing-settings)
before assigning the remaining work. Preserve the CE engine, watcher and
publisher across handoffs. Unset the flag to use the existing route protocol
for new assignments. A blocked task keeps its restrictions on either path.

Visible tasks are user-owned. A coordinator may create one when it serves the
authorized work and an owner-controlled policy permits the destination's
provider, tenant, audience, and data class, under the
[user-visible task rules](../plugins/railyard/references/agent-coordination.md#user-visible-tasks).
Fleet or remote work must use a supported, authorized placement surface; a
saved project or fleet catalog alone does not permit a destination. If the necessary placement
surface is unavailable, report that limitation without silently changing
provider, model, account, or host. SSH command execution alone is not a remote
agent.

Use clear task titles that follow the user's and repository's conventions.
Rename only when the material focus or resume state changes. Follow the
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
