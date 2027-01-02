---
layout: default
title: Gates
parent: Delivery
nav_order: 3
---

# Delivery gates

Use verification that can reveal a meaningful failure in the change. Repository requirements remain authoritative. A docs edit may need links and a build; a behavior change needs checks for that behavior; a UI change may need browser verification. Repeat checks for relevant changes, failures, or unresolved concerns.

## One review and CI owner

One delivery owner handles review settlement, feedback resolution, CI, and the watch loop with native tools. Keep any active watcher. Start a CE watcher only for requested or required CE settlement on an unwatched PR. Git and the forge CLI are the defaults for publication. In [T3 Code](/teams/t3/), the delivery thread handles the PR watch directly. Railyard preserves the requested completion boundary and checks the returned evidence without adding a second watcher.

Unresolved feedback and stale checks must be handled before an authorized merge. A local check passing does not settle a PR, and a green PR does not establish post-merge or deployment success.

### Settling review feedback

Deliver passes the delivery owner the [review feedback settlement policy](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/references/review-feedback-settlement.md) as a settlement requirement. Batch comments into one repair push when practical. Reply to each thread with the fix, a brief reason to decline, or a link to an issue for actionable work that can ship separately, then resolve it. Verify the reply is visible before resolving. Keep the thread open if the issue or reply cannot be verified.

One routine repair batch covers substantive automated feedback across bots. CI-only and human-only repairs do not spend it. After that batch, link safe, independently useful P2 bot findings to follow-up issues even when small. Fix blockers on every revision. Assess human feedback on its own merits throughout. A finding that needs a decision beyond the agent’s authority stays open until the user answers.

### Investigate a disputed finding locally

A reviewer thinks a retry can create two orders. If you haven’t authorized a response, keep the investigation local. Supply the finding and relevant code in the checkout.

```text
Check the claim that a 503 after saving creates a second order.
Use only local evidence and a synthetic test. Trace the ID and
draft a reply here with the result and any uncertainty. No edits,
remote calls, posted replies, thread resolution, push or merge.
```

If the test covers only failures before saving, the claim remains open. [Check both cases](/delivery/lifecycle/#the-second-failure) before proposing a disposition.

## Local review before publication

The default `light` level runs repository checks and one independent review of the complete cumulative change before the first push. Reuse a completed independent review, including a CE review, when it covers the same candidate and scope. Include Ponytail’s simplicity and load questions in that round when installed. Fix serious and medium defects and verify those fixes once. Optional PR reviewers can skip or exhaust quota without delaying an eligible merge. For later repair pushes, review the repair and its affected behavior. Repeat broad review when design or risk changes materially or the original coverage is uncertain. Routine review needs neither a formal receipt nor a ledger. [Pre-push review policy](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/references/whole-candidate-review.md)

## Specialist review

Ask [Orchestrate](/skills/orchestrate/) to assign a Config worker to set the review level. Choose `full` for whole-candidate review and a formal receipt on every push or `checks` for repository checks alone where project policy allows.

Thermos runs two lenses against that same complete candidate:

- `thermo-nuclear-review`: correctness, security, breakage, developer experience, and feature-leak risk.
- `thermo-nuclear-code-quality-review`: structure, duplication, maintainability, and complexity.

At the `full` level, run both lenses alongside an independent read-only Codex review with the resolved model and configured effort before publication. Inside Codex, use a native reviewer. Only another harness may run `codex exec -s read-only`. If the required settings or permissions are unavailable, report the gap and hold publication.

Reuse their completed evidence at settlement only while candidate identity, inputs and coverage still match. Standalone reviews can use a narrower pair or single lens, but they do not satisfy the publication gate. Findings return to the implementation owner and existing review loop. When full review is selected, apply the whole-candidate gate before each push.

This sequence shows the optional `full` level. The delivery owner uses the completed whole-candidate receipt before each push and checks current evidence before merging.

![Thermos and independent Codex review the same candidate. Resolve findings before publication. One owner follows the PR through CI, merge and verification.](/diagrams/m6-review-gates.svg)

[Open the full-size diagram](/diagrams/m6-review-gates.svg)

### Sequence

1. **Ready.** Freeze the complete cumulative candidate and its relevant lifecycle evidence.
2. **Gates.** Keep required and relevant checks tied to the current implementation.
3. **Thermos.** Run both correctness/security and quality lenses alongside Codex review against the same complete candidate.
4. **Return.** Send findings to the implementation owner. After repairs return to step 1 and repeat the full review on the updated change.
5. **Settle.** Bind the review receipt before publishing; let one delivery owner handle feedback resolution, review settlement and CI. Revalidate the complete candidate before each repair push.
6. **Review.** Confirm the current evidence satisfies the repository's requirements.
7. **Merge.** Follow the repository's merge process and confirm the PR lands when merge is in scope.
8. **Prove.** Verify the merged state and the applicable post-merge result.

## UI checks

Wherever a product, website, documentation site, or app supports color schemes, support both light and dark modes following the system default (`prefers-color-scheme` or native OS theme), with any manual override layered on top. Apply 3-tier proportional accessibility:

- **Tier 1 (throwaway demos, quick experiments, internal scripts):** basic semantic hygiene and readable contrast only, with zero ceremony and no Accessibility Specialist.
- **Tier 2 (public products, websites, docs, desktop/mobile apps):** built-in baseline across design, implementation, docs, quality, and first-push review — keyboard navigation, visible focus, semantic labels/headings, WCAG contrast in both light and dark modes, text scaling, reduced motion, and accessible alt text and links.
- **Tier 3 (complex public UIs, custom widgets, assistive-tech workflows, games):** conditionally recruit `railyard-accessibility-specialist` for deep assistive-tech, platform-semantics, or game verification.

Use the project's existing browser and accessibility checks for the changed surface. React Doctor remains available when its analysis is useful for React work. Resolve its current invocation when selecting it; installing or running an additional scanner is not a universal docs, backend, or UI prerequisite.

<span id="merge-settlement"></span>

## Merge after review and CI

Once the delivery owner settles the current PR, check effective `railyard.merge` (`manual` by default, or `auto` via global/local Git config) and the repository's merge requirements. Under `manual` without explicit merge authorization, hand back for merge approval and keep non-draft hold protection in place. Under `auto` or explicit landing authority, confirm the head still matches the reviewed commit. Follow the configured
queue where present. For a direct GitHub merge, use the repository's merge
strategy and pin the reviewed SHA with the GitHub CLI's
`--match-head-commit` option. Verify that the PR merged. New PRs open ready for review and never as drafts.
Preserve existing drafts and external holds. For PR-only, push-only, or `manual` work without explicit merge authorization, apply the [merge authorization at publication](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/references/merge-queues.md#holds) rules and verify
protection against automatic merge before publication or stop. When
landing is authorized, let the queue enforce its required checks without
adding a routine hold.

Configure requirements such as approvals, status checks, review-thread
resolution, and default-branch push restrictions in the repository host.
Railyard's startup hook provides delivery guidance.

## Post-merge proof

When merge is authorized, verify the reported merge commit is reachable from the fetched base branch and run or verify the focused check for the merged result. If delivery requires a release or deployment, verify the version in use and the behavior requested. State exactly what remains unverified when access or evidence is missing.

```plaintext
merge=<reported-merge-commit> ancestry=verified
post_merge_check=<repository-check> exit=0
```

This is an illustrative receipt shape, not evidence of a live run.
