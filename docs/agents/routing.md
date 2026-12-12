# Delivery routing

[Orchestrate](../../plugins/railyard/skills/orchestrate/SKILL.md#where-to-start)
is the entry point for all Railyard work. The coordinator classifies requests,
assigns a worker even for one local task, and synthesizes returned evidence.
A worker executes the requested stage without re-entering Orchestrate.
Report a missing authorized delegation route as a blocker.

- Use the [pre-push review policy](../../plugins/railyard/references/whole-candidate-review.md).
  Default `light` runs one independent cumulative review before first
  publication and focused review for later repairs, with broad review again
  when design or risk changes materially or prior coverage is uncertain.
- For opt-in full review, run `railyard:thermos` and a read-only Codex
  review with `codex exec -s read-only` and the
  [required model and effort](../../plugins/railyard/references/agent-coordination.md#model-and-effort). Give
  both reports to the CE owner. The [historical review bakeoff](../../site/src/content/pages/delivery/review-bakeoff.md)
  records the original comparison.
- Use `compound-engineering:ce-commit-push-pr` whenever creating a PR or
  pushing user-requested commits to an existing PR, and `gh-stack` for related
  dependent PRs.
- CE alone owns review settlement and CI/PR monitoring, settling each thread
  by the [review feedback settlement policy](../../plugins/railyard/references/review-feedback-settlement.md).
  Batch feedback and keep the active CE watcher. After one shared automated repair batch, newly raised minor findings default to follow-up
  issues. Real blockers still need resolution.
- Assign Deliver to a worker for authorized implementation, fixes, and open-PR intent. For authorized
  repository work, follow the normal PR process through confirmed merge and
  any required release or deployment and consumer verification. Honor explicit
  narrower requests, including PR-only or no merge, and repository protections.
- Apply the [model and effort policy](../../plugins/railyard/references/agent-coordination.md#model-and-effort)
  to every assignment and CE handoff. Use distinct `ce-work` invocations for
  distinct scopes and engines when useful.
- Native subagents are the default for delegation. A coordinator may create
  a user-visible task when it serves the work and an owner-controlled policy
  permits the destination; see
  [user-visible tasks](../../plugins/railyard/references/agent-coordination.md#user-visible-tasks).
  Fleet inventory or account configuration alone does not permit a
  destination.
- Assign planning to a worker using `ce-brainstorm` or `ce-plan` when useful.
  In Codex, offer `$railyard:orchestrate <plan-path>` for later execution. Use
  `/swarm /orchestrate Execute <plan-path>` for an authorized Antigravity wave.
  Planning and reviews stop at the requested result until execution is authorized.
- Orchestrate arranges authorized placement when it helps. Keep routine and
  local-only work with local workers. One worker can use the named CLI or
  approved SSH for a bounded operation.

Repository and user title instructions take precedence over the default
[task-title guidance](../../plugins/railyard/references/task-titles.md).
