# Whole-candidate review before publication

The delivery owner applies this gate before every push, including CE/LFG,
repairs, rebases, releases and stack updates. Verify [publication authority](publication-authority.md)
at every level. A review grants no new authority. A narrow assignment
cannot reduce the integration owner's scope. CE remains the only watcher.

## Review level

Use the user's explicit choice for this push or the repository's
`railyard.review` setting (`railyard:config`). `light` is the default.
`checks` runs the repository's checks only.

Require a fresh, independent reviewer even for Astra builds. Default to
Astra 6.3 unless the original user explicitly names a model for that pass.
Apply [model and effort](agent-coordination.md#model-and-effort) to CE,
Thermos and read-only reviewers. Enforce the [harness boundary](worker-surfaces.md#harness-boundary)
for all passes, including cross-model reviews. Override incompatible defaults and
prohibit automatic cross-model peers in the CE brief. Preserve CE provider disclosure
and [machine routing](../skills/deliver/references/ce-call-adapter.md#machine-local-stage-routing).

For an explicitly named Anthropic Fable 5.2 review, default to Medium
for a bounded pass or High for an adversarial pass. Honor explicit Medium
on either pass and preserve stronger requests. Keep escalation for unresolved
conflicts and justified substantial or exceptional judgments. Report any
conflict with a pin before dispatch.

## Light review

Before every push identify the target repository, branch, integration base
and candidate. Run the repository's checks on that candidate.

- **First publication.** Run one coordinated local review round of the
  complete cumulative change-set against the integration base. Reuse a completed
  independent CE review covering that candidate and scope. Otherwise run
  independent CE code review with CE selecting depth and specialists.
  If available, include Ponytail Review questions about load, coverage
  and complexity in the same review brief. Reserve paired Thermos passes
  for requested specialist or full review.
- **Before first push.** Deduplicate findings, fix serious and medium
  defects and verify fixes and affected behavior in one focused pass.
  Rework failed checks on ship blockers, including security and data-loss
  risks, until resolved. Record safe, separable residuals in the PR.
- **Routine feedback repairs.** Review the repair batch against the previously
  reviewed published head, including changed interactions, failure paths
  and tests relevant to the affected behavior. Follow [settlement](review-feedback-settlement.md)
  and push the verified batch once.
- **Repeat whole-change review** when a repair materially changes the design
  or risk, new features expand scope, or the review baseline cannot be
  established. Recheck assumptions and interactions after a rebase.

Keep the reviewed head and check results in the handoff. Light review
requires no hash-bound receipt or delivery ledger.

## Full review

Only for `full`, follow the [full review procedure](full-review.md) before
every push. Run the repository's checks, Thermos and an independent [read-only Codex reviewer](worker-surfaces.md#launch).
Require the complete candidate, receipt and delivery ledger.
