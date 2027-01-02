# Teams in Manage

For T3 Code captains, use [T3 Code captains](../../../references/t3.md#captains)
instead. This guide covers standalone Manage initiatives in Codex and Claude Code.

A team is a set of [specialist responsibilities](../../../references/specialists.md)
recruited on demand. Start lean — one Software Engineer, or Principal Architect /
Product Researcher first if the path is ambiguous — and bring in additional
roles only as the work hits their domain. Never provision a standing fleet.
Follow [continuity](continuity.md) for opt-out (`railyard.off`), current owners,
claims, spend, and recovery.

## Roles and default model fit

Pick models from the active client's [live catalog](../../../references/worker-surfaces.md#model-discovery)
while honoring chat requests, `~/.config/railyard/routing-override.md`, and
[current recommendations](../../../references/frontier-model-roles.md).

| Role | Specialist | Default model fit |
| --- | --- | --- |
| Product management | `railyard-product-manager` | Invoking PM conversation |
| Implementation & repairs | `railyard-engineer` | Opus Medium (raise effort on harder work) |
| Bounded research | `railyard-product-researcher` / `railyard-engineer` | Helium Medium |
| Broad investigation & REA | `railyard-reverse-engineer` / `railyard-product-researcher` | Regular Neon High |
| Architecture, lead & design | `railyard-architect`, `railyard-engineering-lead`, `railyard-product-designer` | Astra High |
| Security & independent quality | `railyard-security-engineer`, `railyard-quality-lead` | Astra High (fresh reviewer for assessments/reviews) |

These are starting preferences — any eligible model can fill a role, and harder
work raises effort on the same model. Never silently substitute a pinned model,
and skip bundled `gemini-pro-orchestrator-neon` (use regular `gemini-4-neon` or
`antigravity-acp/gemini-4-neon`).

## Dispatch and isolation

Use [Orchestrate](../../orchestrate/SKILL.md) and its native selector
([compact packet](../../../references/native-selection.md), `route.mjs dispatch`
or `select-packet.mjs dispatch --run`) for automatic native Codex and Claude
workers. Keep one PM claim and shared limits across descendants.

- **Writers:** Give each writer an isolated Git worktree and branch, with one
  integration owner merging parallel branches and running combined checks.
- **Security & review:** Use `railyard-security-engineer` for defensive
  requirements or read-only findings-only assessments. For independent reviews
  and security assessments, always spawn a fresh contributor-free reviewer with
  read-only or isolated access and pass the exact committed candidate.
- **Decision framing:** Leads decide routine matters. For consequential
  reversible choices, gather one independent objection before deciding. Whenever
  asking the user for a decision, provide standalone context (what is asked and
  why it matters), concrete options with the pros, cons, and impact of each
  choice, and your recommendation with reasoning.
