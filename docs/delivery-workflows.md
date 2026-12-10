# Native work, selected workflows, and fleet orchestration

Routine work uses the harness's native tools and bounded subagents. Compound
Engineering (CE) provides focused workflows and external implementation
engines. Use Railyard for the delivery endpoint and authorized fleet placement.

## Choose the smallest useful path

| Situation | Path | Completion boundary |
| --- | --- | --- |
| Known edit, bounded implementation, or routine investigation | Native tools; delegate independent subtasks when useful | The requested result and proportional checks |
| Planning, debugging, review, or UI work that benefits from a focused workflow | Invoke the matching CE or specialist skill | The requested artifact or verified behavior |
| One chat coordinating code changes across different engines | Separate `ce-work` runs with a named engine and bounded scope for each | The owning chat integrates and verifies the combined result |
| Create a PR or push user-requested commits to an existing PR | `compound-engineering:ce-commit-push-pr` | Deliver continues to the authorized endpoint |
| Address PR feedback or watch CI | Applicable CE feedback or babysitting workflow | One owner for review settlement, CI, and the watch loop |
| Implementation or fix | Native or selected CE implementation, local review, and CE settlement | Confirmed merge, with further release and consumer verification when required |
| Authorized fleet placement that could help a stage | Deliver invokes `railyard:orchestrate` | Acceptance evidence from the selected host and carrier |
| Fleet setup or reconciliation | `roundhouse:fleet-readiness` | Required host, project, tool, and authentication readiness |

Load `deliver` for implementation, fixes, and open-PR intent. Deliver may
execute directly or select a focused CE workflow. For authorized repository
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
    request["Requested outcome"] --> placement{"Would authorized fleet placement help?"}
    placement -- No --> local["Native execution and bounded subagents"]
    placement -- Yes --> orchestration["Orchestrate: allocate, monitor, combine evidence"]
    orchestration --> readiness["Verify required host and project readiness"]
    readiness --> local
    local --> workflow{"Useful selected workflow?"}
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
different engines using separate runs and keep the combined review and
publication with `mode:return-to-caller`. Check prerequisites and report the
actual route. [Work across harnesses](../site/src/content/pages/what-it-does/work-across-harnesses.md)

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

Native subagents are the default for independent bounded work inside the
current task. Give each mutable scope one writer and a clear validation
boundary; serialize shared-file integration and dependent changes. A task can
use several subagents without creating an orchestration framework.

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

Deliver invokes `orchestrate` when a stage could benefit from authorized fleet
placement. It uses Roundhouse for candidate readiness and checks current load
when spare capacity matters. The coordinator runs bounded remote commands over
approved SSH. A separate worker can provide independent reasoning or a needed
account. Routine and local-only work use local tools.

Roundhouse owns fleet inventory and reconciliation. Missing required readiness
becomes a prerequisite; it does not authorize silent installation or unrelated
machine changes. Cross-project work names an integration owner for each project
and keeps branch and working-tree ownership explicit.

## Source skills

- [`deliver`](../plugins/railyard/skills/deliver/SKILL.md)
- [`orchestrate`](../plugins/railyard/skills/orchestrate/SKILL.md)
