# Delivery routing

Use native tools for ordinary local work and select Compound Engineering
stages when they help: `ce-debug` for difficult diagnosis, `ce-plan` for
substantial planning, and `lfg` for a coordinated full workflow.
`railyard:deliver` coordinates these stages for implementation and shipping
requests.

- Use the [pre-push review policy](../../plugins/railyard/references/whole-candidate-review.md).
  Default `light` runs one independent cumulative review before first
  publication and focused review for later repairs, with broad review again
  when design or risk changes materially or prior coverage is uncertain.
- For opt-in full review, run `railyard:thermos` and a read-only Codex
  review with `codex exec -s read-only`, the resolved model, and the
  configured effort, never the `codex review` subcommand. Give
  both reports to the CE owner. The [historical review bakeoff](../../site/src/content/pages/delivery/review-bakeoff.md)
  records the original comparison.
- Use `compound-engineering:ce-commit-push-pr` whenever creating a PR or
  pushing user-requested commits to an existing PR, and `gh-stack` for related
  dependent PRs.
- CE alone owns review settlement and CI/PR monitoring, settling each thread
  by the [review feedback settlement policy](../../plugins/railyard/references/review-feedback-settlement.md).
  Batch feedback and keep the active CE watcher. After one shared automated repair batch, newly raised minor findings default to follow-up
  issues. Real blockers still need resolution.
- Load Deliver for implementation, fixes, and open-PR intent. For authorized
  repository work, follow the normal PR process through confirmed merge and
  any required release or deployment and consumer verification. Honor explicit
  narrower requests, including PR-only or no merge, and repository protections.
- The reported threefold increase in Astra 6.3 usage allowance over 6.2
  supports a broader [Astra preference](../../plugins/railyard/references/agent-coordination.md#model-and-effort)
  for substantive assignments. Measure actual headroom before scaling a wave.
  Native work respects harness defaults and explicit user settings. For
  external implementation, let CE resolve the engine and model. The owning
  chat can run separate `ce-work` invocations for distinct scopes and engines.
  [Work across harnesses](../../site/src/content/pages/what-it-does/work-across-harnesses.md)
- Native subagents are the default for delegation. A coordinator may create
  a user-visible task when it serves the work and an owner-controlled policy
  permits the destination; see
  [user-visible tasks](../../plugins/railyard/references/agent-coordination.md#user-visible-tasks).
  Fleet inventory or account configuration alone does not permit a
  destination.
- Plan with `ce-brainstorm` or `ce-plan`. In Codex, offer
  `$railyard:orchestrate <plan-path>` in chat. A request to execute a
  multi-unit plan also routes through Orchestrate for a single PR.
  Use a plain request or `/deliver` for a single change and
  `/swarm /orchestrate Execute <plan-path>` for Antigravity waves. See the
  [entry guide](../../plugins/railyard/skills/orchestrate/SKILL.md#where-to-start).
- Deliver invokes `railyard:orchestrate` when a stage could benefit from
  authorized fleet placement. Routine and local-only work stay local. A
  bounded one-host admin operation uses its named CLI or
  `roundhouse:remote-mac` over SSH directly.
- Keep startup focused on delivery and review guidance.

Repository and user title instructions take precedence over the default
[task-title guidance](../../plugins/railyard/references/task-titles.md).
