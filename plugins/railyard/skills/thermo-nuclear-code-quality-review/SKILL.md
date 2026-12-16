---
name: thermo-nuclear-code-quality-review
description: "Assigned deep branch maintainability review of abstractions, giant files and spaghetti branching. Start new requests through Orchestrate."
---

# Thermo-Nuclear Code Quality Review

Review the assigned branch without editing it. Trace each meaningful change
through its callers. Look for a simpler design that preserves behavior and
removes whole branches, modes, wrappers or layers. Show which existing
invariants and tests would keep the replacement correct.

## Approval criteria

Treat these structural defects as blockers unless the author provides a
compelling justification. Passing tests alone cannot justify them.

- **Avoidable complexity.** Identify a concrete redesign that deletes
  incidental state, indirection or duplication. Moving the same complexity to
  more files needs a clear gain in ownership or readability.
- **Branching.** Trace scattered feature checks, repeated conditionals, flags,
  nullable modes and temporary exceptions. Consider changing the default path,
  isolating policy or replacing invalid state combinations with a typed model.
- **Boundary leaks.** Keep feature logic out of unrelated shared flows. Use the
  package or service that owns the behavior, reuse canonical helpers and
  keep implementation details out of public contracts.
- **Obscured invariants.** Challenge brittle magic, silent fallback, generic
  mechanisms hiding a simple data shape, unnecessary casts, optionality,
  `any` and `unknown`. Prefer direct code or explicit shared types. Delete
  pass-through abstractions that add no clarity.
- **File growth.** If the change takes a file from below 1,000 lines to above
  it, explicitly ask for decomposition first. Waive only for a strong
  structural reason when the file remains clearly organized. Flag smaller
  changes too when splitting responsibilities would materially improve cohesion.
- **Orchestration.** Flag avoidable serial work when parallel execution would
  simplify the flow. Where failure could leave related updates half-applied,
  identify the atomic boundary. Separate coordination from business logic.

## Findings

Lead with structural regressions, then missed simplifications, branching,
type and ownership problems, file growth, modularity and readability. For
each material finding cite the location, explain the maintenance cost and
propose the smallest effective redesign. Be direct and respectful. Omit
cosmetic nits when larger issues remain. Give an explicit verdict and
identify any unverified assumptions.
