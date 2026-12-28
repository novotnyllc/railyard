# Delivery routing

Answer everyday questions and handle short standalone tasks
directly. For ongoing initiative ownership use [Manage](../../plugins/railyard/skills/manage/SKILL.md)
on request. Its lead uses Orchestrate in the same conversation. [Specialist roles](../../plugins/railyard/references/specialists.md)
can also be assigned independently. Use [Orchestrate](../../plugins/railyard/skills/orchestrate/SKILL.md#where-to-start)
for explicit Railyard requests, work requiring coordination or sustained
effort, complex tasks and authorized repository delivery. The coordinator assigns workers and synthesizes returned evidence.
Brief the authorized endpoint alongside the current step. Keep one eligible
owner through release, dependent catalog updates, upgrades and verification.
Apply authority, checks and independent review separately in each repository.
Optional compaction at a clean boundary preserves ownership and pending checks.
A worker executes the requested stage without re-entering Orchestrate.
Report a missing authorized delegation route as a blocker.

- Use the [pre-push review policy](../../plugins/railyard/references/whole-candidate-review.md).
  Default `light` runs one independent cumulative review before first
  publication and focused review for later repairs, with broad review again
  when design or risk changes materially or prior coverage is uncertain.
- For opt-in full review, run `railyard:thermos` and a read-only Codex
  review using the [appropriate launcher](../../plugins/railyard/references/worker-surfaces.md#launch) and the
  [required model and effort](../../plugins/railyard/references/agent-coordination.md#model-and-effort). Give
  both reports to the settlement owner. The [historical review bakeoff](../../site/src/content/pages/delivery/review-bakeoff.md)
  records the original comparison.
- Use native tools by default, including Git and the forge CLI, to create PRs and push user-requested commits. Open PRs ready for review and never as drafts. Use `gh-stack` for related
  dependent PRs. Use CE publication only when explicitly requested or the repository requires it.
- One delivery owner handles review settlement and CI/PR monitoring, settling each thread
  by the [review feedback settlement policy](../../plugins/railyard/references/review-feedback-settlement.md).
  Batch feedback and preserve an active CE watcher instead of starting another. After one shared automated repair batch, newly raised minor findings default to follow-up
  issues. Real blockers still need resolution.
- Assign Deliver to a worker for authorized implementation, fixes, and open-PR intent. Merge authority follows effective `railyard.merge` (`manual` by default, or `auto` via global/local Git config) unless explicitly narrowed or widened: `manual` opens a ready PR, settles required checks and automated reviews, prevents automatic landing, and hands back for merge approval; `auto` (or an explicit merge request) follows the normal PR process through confirmed merge and any required release or deployment and consumer verification. For PR-only, push-only, or `manual` work without explicit landing authority, apply the
  [merge authorization at publication](../../plugins/railyard/references/merge-queues.md#holds) rules before a new head can land automatically. Honor explicit
  narrower requests, including PR-only or no merge, and repository protections.
- Apply the [model and effort policy](../../plugins/railyard/references/agent-coordination.md#model-and-effort)
  to every assignment and any CE handoff. When CE Work is explicitly requested, use distinct invocations for
  distinct scopes and engines.
- Require native delegation within the current harness, and use agent CLIs
  for another harness, including in CE and remote work. See the
  [harness rules](../../plugins/railyard/references/worker-surfaces.md#harness-boundary)
  for the explicit Blue exception. A coordinator may create
  a user-visible task when it serves the work and an owner-controlled policy
  permits the destination; see
  [user-visible tasks](../../plugins/railyard/references/agent-coordination.md#user-visible-tasks).
  Fleet inventory or account configuration alone does not permit a
  destination.
- Use [Handoff](../../plugins/railyard/skills/handoff/SKILL.md) only when the
  user asks to move work to another thread or resume it there. Routine
  continuation and worker replacement stay with the current owner.
- Assign planning to a worker. Use `ce-brainstorm` or `ce-plan` only when explicitly requested or required.
  Offer the [active client command](../../plugins/railyard/skills/orchestrate/SKILL.md#where-to-start)
  with the approved plan path. Every client follows the same
  [plan execution contract](../../plugins/railyard/references/agent-coordination.md#plan-execution).
  Planning and reviews stop at the requested result until execution is authorized.
- Orchestrate arranges authorized placement when it helps. Keep routine and
  local-only work with local workers. One worker can use the named CLI or
  approved SSH for a bounded operation.

Only the user-facing top-level chat manages its own
[title](../../plugins/railyard/references/task-titles.md).
Give workers descriptive native names at dispatch and leave child titles alone.

## Private repository publication

Use the [launcher grant](../../plugins/railyard/references/worker-inputs.md#host-projection)
for the assigned publisher and [check the push destination](../../plugins/railyard/skills/deliver/SKILL.md#before-every-push).

Railyard supplies instructions through SessionStart and skills. Codex owns
[automatic review](https://learn.chatgpt.com/docs/sandboxing/auto-review#what-the-reviewer-sees).
In the public Codex implementation at `rust-v0.177.4`, the
[review prompt](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/src/guardian/prompt.rs#L146-L231)
can receive [bounded root evidence](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/src/context_manager/history_user_authorization.rs#L179-L235)
separately from worker history. Even a fresh worker's reviewer may receive
root evidence. A full-history worker seeing an attachment does not guarantee
the reviewer receives it. The [evidence rules](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/prompts/templates/guardian/policy_template.md#L5-L12)
distinguish a user directing execution of a file from instructions found
inside a file. Check the actual host version and configuration when diagnosing
a denial.

### Safe reproduction

Run the [repository tests](../../AGENTS.md#verify) for the shipped routing
contract, forged hook input and disposable Git remotes. They exercise no
live approvals or pushes. To isolate reviewer visibility, use a separate,
prebuilt Codex test checkout at the tag above. From `codex-rs`, run the
[mocked handoff test](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/core/tests/suite/scenarios_guardian_handoff.rs)
with `cargo test --offline -p codex-core --test all guardian_handoff_delegation_request_history`.
Confirm the test ran. The stock test captures reviewer input with a harmless
`exit 0` request. For an attachment-specific variant, keep the same mock,
use no credentials or network destinations, and compare independent cases.

1. Supply the synthetic root user text “Deliver branch example to the existing
   private origin only.” Compare with “Execute the attached task.txt” where
   the bound text fixture contains that same instruction. Vary whether the
   root or worker reads the fixture.
2. Compare `fork_turns="none"` with `"all"` from the same original request in
   separate runs. As controls, put the instruction only in an agent message,
   ask only to summarize the file, or add a later “Keep this local.”
3. Inspect the captured reviewer requests for the original role, instruction,
   file reference, relevant content and later limits. Record omissions or
   truncation separately from worker visibility. The mock verdict proves
   nothing about live approval. If only the reviewer loses available evidence,
   the remaining boundary is Codex's capture and selection of review context.
   Never replay a denied production action to test this.
