---
name: thermo-nuclear-review
description: "Assigned branch audit for security, correctness, breaking changes and feature-gate leaks. Start new requests through Orchestrate."
---

# Thermo Nuclear Review

Audit the exact candidate independently, without editing the tree. For
publication follow the [review gate](../../references/whole-candidate-review.md)
across the complete cumulative change, including focused fixes. Honor
a narrower standalone request and label it insufficient for publication.

## Trace the change

Follow affected entrypoints, unchanged dependencies, contracts, preserved
host state and failure paths through the delivery lifecycle. Check both
sides of each boundary you can inspect. Report defects introduced or
exposed by the change, including interactions with unchanged code.

- **Security and correctness.** Trace data, permissions and side effects
  across packages and callers. Check existing functionality and enforce
  feature flags and internal-only access along every path.
- **Local development.** Check whether existing build or run workflows now
  require changes to secret sources, environment variables, ports, networking,
  scripts or manual installs. Optional alternatives and ordinary dependency
  installation alone do not break existing workflows.
- **Failure handling.** For any catch, fallback or default, apply the
  [failure memory checks](references/failure-memory.md) to every affected
  branch. Trace durable beliefs through the next call and recovery.
- **Intentional breakage.** Omit clearly intended, tightly scoped effects
  from actionable findings unless consequences appear overlooked,
  underestimated or malicious. For publication record the authorized
  rationale or explicit risk acceptance in the receipt. Never infer acceptance
  from silence.

## Report

Finish the independent audit before reading PR or MR discussion. If medium
or high findings remain and a PR or MR exists, use `gh` or `glab` to check
comments. Verify additional findings, merge corroborating evidence and
attribute contributions from BugBot or other reviewers.

Give a verdict and prioritized findings with file references, evidence,
impact and disposition. Calibrate severity to demonstrated harm. Separate
unverified boundaries from confirmed defects. Return coverage, limitations
and evidence hashes to the publication owner.
