---
name: thermos
description: "Assigned paired correctness, security and maintainability reviews for publication or standalone findings. Start new requests through Orchestrate."
---

# Thermos

Coordinate two independent, read-only passes. Apply [model and effort](../../references/agent-coordination.md#model-and-effort)
to both reviewers and synthesis. Orchestrate can assign a single concern
directly to its specialist.

## Establish scope

For publication follow the [review gate](../../references/whole-candidate-review.md).
In full mode run both passes before every push alongside the caller's
read-only `codex exec` review. Revalidate the entire cumulative change and
affected lifecycle even after a focused fix. Preserve the required receipt.
A larger frozen packet is optional.

For standalone work, label any narrower scope and explain its limits for
publication. Reuse prior reports only for the same concern, matching inputs,
hashes, assumptions and required independence. Check changed interactions
and uncovered boundaries.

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

Launch uncovered passes together. In Claude Code issue foreground `Agent`
calls in one message so nested results return directly. In Codex spawn
read-only `explorer` agents where available and collect each final report
through `wait_agent` or native completion. A launch or progress update
cannot substitute for a report.

## Synthesize

Require each verdict, prioritized findings, locations and evidence. Lead
with deduplicated findings, give corroborated issues extra weight and
resolve disagreements independently. Add a reviewer only for a specific
unresolved question. Summarize visible reports once.

Return one verdict, coverage, evidence hashes, dispositions and unresolved
risks to the owner. Missing required proof blocks publication without
itself constituting a code defect. For delivery propose dispositions under
the [settlement policy](../../references/review-feedback-settlement.md).
CE owns settlement and CI. Start no separate watcher, review loop or merge gate.
