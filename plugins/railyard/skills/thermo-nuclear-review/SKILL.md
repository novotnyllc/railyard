---
name: thermo-nuclear-review
description: "Assigned branch audit for security, correctness, breaking changes and feature-gate leaks. Start new requests through Orchestrate."
---

# Thermo Nuclear Review

Audit the exact candidate independently, read-only. For publication apply
the [review gate](../../references/whole-candidate-review.md) across the
cumulative change including fixes. Label narrower standalone scope
insufficient for publication.

Trace entrypoints, unchanged dependencies, contracts, host state and failure
paths through delivery. Inspect both sides of each boundary for defects the
change introduces or exposes.

- Follow data, permissions and side effects through callers and packages.
  Check existing behavior, feature flags and internal access on every path.
- Flag required local build or run changes to secrets, environment, ports,
  networking, scripts or manual installs. Exclude optional alternatives
  and ordinary dependency installation.
- Apply [failure memory](references/failure-memory.md) to every affected
  catch, fallback and default.
- Exclude clearly intended, bounded effects unless consequences seem
  overlooked, underestimated or malicious. Record authorized rationale
  or explicit risk acceptance in publication receipts. Silence grants none.

Finish independently before reading PR/MR discussion. For remaining medium
or high findings on an existing PR/MR check comments via `gh` or `glab`.
Verify additions, merge corroboration and credit BugBot or other reviewers.

Return a verdict, prioritized findings with locations, evidence, demonstrated
impact and disposition, coverage, limitations and evidence hashes. Separate
unverified boundaries from confirmed defects.
