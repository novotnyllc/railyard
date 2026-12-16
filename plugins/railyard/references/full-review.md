# Full review

Apply the [shared gate](whole-candidate-review.md) including publication
authority and reviewer selection. Use this procedure only for `full`.

## Candidate and investigation

Resolve the target repository, branch, base and exact candidate commit/tree.
Stop publication on an unresolved target or base. Review the complete
cumulative change-set against the integration base, never only the latest
commit or last few changed lines. For stacks record each pushed head and
its base and check interactions across the stack. Include all intended files,
manifests, versions, generated artifacts, deletions, renames and mode changes.
Leave unrelated work alone.

A provisional index/worktree review counts only if the final published tree
matches it and the receipt binds final commit and base. Recheck identity
after metadata edits. Renew review after tree, base, requirement or dependency
changes.

Run both Thermos passes alongside an independent [read-only Codex reviewer](worker-surfaces.md#launch) with the resolved
model and required effort. Use their completed reports and do not add a third
review tree or watcher. Give every reviewer the candidate, requirements
and affected lifecycle. Trace unchanged dependencies and real entrypoints
through production, packaging, publication, installation, startup and
consumer contracts. Check host-owned state preservation and valid existing
inputs. Investigate failure paths, prerequisite ordering before writers,
partial application, recovery, idempotence and false success from stale
state or diagnostic streams.

Diff scope bounds reported defects, not investigation. Report issues introduced
or exposed by the change, including interactions with unchanged code.
Tests, byte matches and receipts cover only the behaviors and inputs examined.

Before each push revalidate the candidate and coverage map. Reuse prior
review/proof only for unchanged inputs and behaviors with matching hashes,
requirements, dependency and runtime identities, assumptions and interactions.
Recheck changed interactions and uncovered boundaries. Collect every
required final report.

## Hash-bound receipt and publication decision

Keep one compact receipt in a user-owned local location outside the candidate
payload. Link matching reports and logs and do not duplicate them or rerun
passed tests without invalidated proof. Hash pertinent dependencies or record
runtime identities where relevant. A deterministic manifest of every external
input is not required.

- Bind repository, branch, base SHA, candidate SHA/tree, cumulative diff SHA-256
  over the binary diff, completed review report and applicable test references,
  reviewer identities, observed model and effort (unknown when unavailable)
  and completion times.
- Map each requirement and affected lifecycle boundary to inspected inputs
  and behavioral evidence. Explain why reused proof remains valid.
- Known unverified boundaries need a reason, risk, disposition and owner.
  Required pre-push behavior missing evidence blocks publication.
  Future consumer verification dependent on publication belongs to the
  delivery tail. Mark release, installation or UI proof pending with a named owner, never passed.
  Use disposable failure fixtures and avoid unauthorized live mutations.
- Deduplicate findings. Record severity, evidence and whether each was
  fixed with proof, rejected with rationale or explicitly accepted by
  the authorized owner. A P2-or-lower follow-up under the [review feedback settlement policy](review-feedback-settlement.md)
  is accepted by that owner-set policy.

Block unresolved actionable findings and missing pre-push proof unless
the user explicitly accepts the stated risk. Stale candidate identity and
incomplete required broad reviews also block publication. Seek missing
receipt detail without treating paperwork as a code defect.

Immediately before the publishing command, the CE publisher verifies the
final commit/tree, base, pertinent inputs and receipt match and stops if they do not.
Record the successful remote head. Read back failed or uncertain pushes
before retrying and count only confirmed success. Hand off receipt references.
Git itself does not enforce it automatically.

## Compact delivery ledger

The delivery owner keeps one ledger per PR or change. Update after each
review, push, feedback batch and settlement. Record candidate IDs, UTC
timestamps and dispositions. Link receipts and source comments.

| Field | Measure |
| --- | --- |
| Initial review findings | Unique actionable findings in the first whole-candidate local review before repairs |
| Local catches | Unique actionable defects caught locally before publication across all candidates |
| Escaped actionable external findings | Unique valid defects first identified externally after publication, excluding duplicates, rejected comments and new scope |
| Pushes | Successful published head updates including first publication, tracking failures separately |
| External revision rounds | External feedback batches requiring a published repair, where multiple pushes for one batch remain one round |
| Settlement elapsed | First successful publication to CE settlement, pending while unsettled |

Deduplicate by defect. Retrospective unavailable values stay unknown, not zero.
Compare escaped findings and revision rounds across comparable completed
changes. Report sample size, scope and settlement elapsed. With both counts
known, local catch rate equals local catches divided by local catches plus
escaped findings. Measure whether rounds fall and do not promise a percentage
or claim improvement before outcome data.
