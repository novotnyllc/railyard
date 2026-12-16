---
name: thermo-nuclear-code-quality-review
description: "Assigned branch maintainability review for abstractions, giant files and spaghetti branching. Start new requests through Orchestrate."
---

# Thermo-Nuclear Code Quality Review

Review read-only. Trace meaningful changes through callers. Treat structural
defects as blockers unless the author gives a strong justification beyond
passing tests. Show the simplest redesign and the invariants and tests
that protect behavior.

- Remove incidental state, duplication, wrappers and pass-through layers.
  Moving complexity needs a clear ownership or readability gain.
- Trace scattered checks, repeated branches, flags, nullable modes and
  temporary exceptions. Consider changing defaults, isolating policy or
  making invalid combinations unrepresentable.
- Keep features with their owning package or service. Reuse canonical
  helpers and keep implementation details out of shared public contracts.
- Challenge magic, silent fallback, unnecessary generic mechanisms, casts,
  optionality, `any` and `unknown`. Prefer direct code and explicit types.
- Request decomposition first when a file crosses from below 1,000 lines
  to above it. Waive only for strong structural reasons with clear organization.
  Flag smaller splits that materially improve cohesion.
- Separate coordination from business logic. Flag serial work where
  parallelism simplifies the flow and identify atomic boundaries for
  updates vulnerable to partial failure.

Lead with structural regressions, then missed simplifications and other
material findings. Cite location, maintenance cost and smallest effective
redesign. Skip cosmetic nits. Give a verdict and unverified assumptions.
