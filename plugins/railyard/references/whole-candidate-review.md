# Whole-candidate review before publication

The delivery owner applies this gate before every push, including CE/LFG,
repairs, rebases, releases and stack updates. Verify the [push destination](../skills/deliver/SKILL.md#before-every-push)
at every level. A review grants no new authority. A narrow assignment
cannot reduce the integration owner's scope. Keep one [settlement owner](review-feedback-settlement.md).

## Review level

Use the user's explicit choice for this push or the repository's
`railyard.review` setting (`railyard:config`). `light` is the default.
`checks` runs the repository's checks only (when project policy allows,
`railyard.review=checks` takes precedence and skips local review passes,
including adversarial review).

At every level [scope verification](smallest-system.md#verification) to required
checks and affected behavior. Reviewing the whole diff does not require running
every suite. Reuse valid results on the candidate, including on repair pushes.

For light and full first check each proposed component against the original
request using [smallest system](smallest-system.md).
Require an independent reviewer whichever model built the change. Any eligible
model can review. Honor a model the original user names for that pass.
Apply [model and effort](agent-coordination.md#model-and-effort) to CE,
Thermos and read-only reviewers. Enforce the [harness boundary](worker-surfaces.md#harness-boundary)
for all passes, including cross-model reviews. For a requested or required CE stage, override incompatible defaults and
prohibit automatic cross-model peers in the CE brief. Preserve CE provider disclosure
and [machine routing](../skills/deliver/references/ce-call-adapter.md#machine-local-stage-routing).

Use Medium for routine independent review, or High if Medium is unavailable.
Keep specialized program requirements. For requested Daybreak Blue reviews
follow the [Blue selection rule](worker-inputs.md#blue-review).
For requested Mythos reviews, use `anthropic/claude-mythos-5-2` (with automatic
Defense Access and no CVP preflight) and fall back to
`anthropic/claude-fable-5-2` only when Mythos is unavailable and the original
user or user-owned standing instruction authorized Fable for that pass. For an explicitly named Anthropic Fable 5.2 review, default to Medium
for a bounded pass or High for an adversarial pass. Honor explicit Medium
on either pass and preserve stronger requests. Keep escalation for unresolved
conflicts and justified substantial or exceptional judgments. Report any
conflict with a pin before dispatch.

Keep reviewers off the writable candidate. Restrict tools to read-only access
or give the reviewer an isolated copy without publishing credentials.
Discard reviewer edits. If the reviewed tree changed, repeat affected checks
and review against the preserved candidate before accepting the result.

## Light review

Before every push identify the target repository, branch, integration base
and candidate. Run the repository's checks that apply to that candidate.

- **First publication.** Run one coordinated local review round of the
  complete cumulative change-set against the integration base. Reuse a completed
  independent review covering that candidate and scope. Otherwise use one
  independent reviewer who also reports, native within the same harness or an
  authorized [cross-harness launch](worker-surfaces.md#launch). Give it the base, head,
  changed behavior and check results with independent access to the diff.
  Include expected and observed results. Omit the author's assignment.
  Fix known blocking check failures before requesting review.
  Start with the complete diff. Read only the additional ranges needed to
  verify behavior and coverage. Reuse unchanged evidence on repairs.
  Trace each changed behavior through its callers to the final output.
  Challenge the result with conflicting sources, missing data or boundary
  conditions. Act as an independent adversarial challenger (zero shared
  authorship, non-bypassable when `light` or `full` applies): challenge both
  the solution and the Product Owner with [smallest system](smallest-system.md)
  (Ponytail Ultra) rigor — ask the hard “why?” questions, question scope,
  assumptions and complexity, and flag both missing required leads/SMEs and
  ceremonial or unnecessary ones. Require an observed result or a reproducible
  counterexample. Report concrete defects and missing behavior coverage. Add a
  role only for a distinct risk no other role covers, and skip duplicate
  signoff. For user-facing UI or documentation changes, verify
  [system-default light/dark mode and proportional accessibility](visual-ui.md#light-dark-and-accessible-ui)
  (Tier 2 baseline on public surfaces, Tier 3 Accessibility Specialist coverage
  when complex UIs warrant it) and flag ceremonial over-auditing on quick demos
  or internal tools.
  For shared resource selection, check both identity and eligibility through
  final dispatch, including grouped work and time limits. If those interactions
  lack executable evidence, require focused specialist coverage before approval.
  Ask about load, coverage and complexity. When enabled and available,
  use Ponytail Review for these questions in the same review brief.
  Reserve paired Thermos passes
  for requested specialist or full review.
- **Before first push.** Deduplicate findings, fix serious and medium
  defects and verify fixes and affected behavior in one focused pass.
  Rework failed checks on ship blockers, including security and data-loss
  risks, until resolved. Record safe, separable residuals in the PR.
- **Routine feedback repairs.** Group routine repairs into one batch (two
  rounds default per change; workers always stop at round 2 and report back
  without self-extending; only the Product Owner/captain/lead may authorize at
  most one targeted final round for a remaining critical/blocking issue when
  prior rounds clearly converged on a concrete, bounded, in-scope root cause —
  hard ceiling: 3 total, never a 4th without explicit human approval; otherwise
  stop and escalate). Review
  the repair batch against the previously
  reviewed published head, including changed interactions, failure paths
  and tests relevant to the affected behavior. Follow [settlement](review-feedback-settlement.md)
  and push the verified batch once.
- **Repeat whole-change review** when a repair materially changes the design
  or risk, new features expand scope, or the review baseline cannot be
  established. Recheck assumptions and interactions after a rebase.

Keep the reviewed head and check results in the handoff. Light review
requires no hash-bound receipt or delivery ledger.

## Reusing review work

- Reuse an exact complete review with the same base, head, scope and
  coverage. Reuse a matching plan review the same way when the reviewing tool allows it.
- After a rate-limit (429) interruption, resume only the verified missing
  stage when the reviewer supports resume and the base, head, scope, coverage and
  artifacts still match. Otherwise rerun that review. Never mark
  incomplete evidence complete or discard it.
- Give reviewers the same common evidence in the same tool order. Cite
  diff and log ranges once and append later changes. Each reviewer keeps
  independent read access to the candidate.

## Full review

Only for `full`, follow the [full review procedure](full-review.md) before
every push. Run the repository's checks, Thermos and an independent [read-only Codex reviewer](worker-surfaces.md#launch).
Require the complete candidate, receipt and delivery ledger.
