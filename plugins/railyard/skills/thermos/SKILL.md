---
name: thermos
description: "Assigned paired correctness, security and maintainability reviews for publication or standalone use. Start new requests through Orchestrate."
---

# Thermos

Coordinate independent, read-only reviews. Apply [model and effort](../../references/agent-coordination.md#model-and-effort)
to reviewers and synthesis. Orchestrate can assign one specialist directly.

For publication apply the [review gate](../../references/whole-candidate-review.md).
In full mode run both passes alongside the caller's [read-only Codex reviewer](../../references/worker-surfaces.md#launch)
before every push. Revalidate cumulative changes and lifecycle after fixes.
Keep the required receipt. Larger frozen packets are optional.

Label narrower standalone scope and publication limits. Reuse only reports
matching concern, inputs, hashes, assumptions and independence. Check new
interactions and coverage gaps.

## Assign the passes

Give each reviewer the same self-contained brief with candidate identity,
requirements, cumulative diff, entrypoints, unchanged dependencies, contracts,
host state, failure paths, proof and gaps. For runtime artifacts trace
production, packaging, installation and consumer behavior. Limit findings
to defects introduced or exposed by the change.

Attach each uncovered rubric or include its full instructions in the brief.
Use registered reviewer types only after confirming availability.

- [Correctness and security](../thermo-nuclear-review/SKILL.md). Supply
  [failure memory](../thermo-nuclear-review/references/failure-memory.md)
  when the change involves failure branches.
- [Maintainability and design](../thermo-nuclear-code-quality-review/SKILL.md).

Apply the [harness boundary](../../references/worker-surfaces.md#harness-boundary) to every pass.
Launch outstanding passes together. Use foreground Claude Code `Agent`
calls in one message or Codex read-only `explorer` agents where available.
Collect final reports via direct return, `wait_agent` or native completion.

## Synthesize

Require verdicts and prioritized findings with locations and evidence.
Lead with deduplicated findings, weight corroboration and resolve conflicts
independently. Add reviewers only for specific unresolved questions.

Report once with a verdict, coverage, evidence hashes, dispositions and
remaining risks. Missing proof blocks publication without implying a defect.
For delivery propose dispositions under
the [settlement policy](../../references/review-feedback-settlement.md).
Leave settlement and CI with the current owner. Start no separate watcher, review loop or merge gate.
