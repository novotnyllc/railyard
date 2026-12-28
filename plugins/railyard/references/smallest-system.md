# Smallest system

Implement the smallest system that satisfies the user's actual requirements.
Distinguish explicit requirements from inferred design decisions. Prefer
existing platform capabilities. Challenge every additional layer, subsystem
and user interaction. Remove anything without a demonstrated need. Surface
consequential departures from the simplest viable design before committing
to them.

Use this guidance at every model effort, including Persistent. Include it
once in a fresh worker brief.

> Use Ponytail Ultra for planning, design and scope review. Challenge additions the original request doesn't justify. Use Full for agreed work. If missing, read the trusted enabled skill once.

Revisit new design decisions with Ultra, then resume Full for implementation,
tests and shipping. Honor explicit levels and opt-outs. Relay changes to
active workers. Skip loading when off or already active. Leave shared settings
alone. If unavailable, keep the principle above and report the
[setup gap](../skills/doctor/references/plugins.md#ponytail) once.

## Verification

Minimize total wall time, including queues, setup and cold builds. Run required
gates and the fewest checks that prove the changed behavior, at the cheapest
layer that can expose the failure. Use UI tests for genuine UI risks. Trace
changes through callers and shared contracts. Select tests by what they cover,
with affected selectors or groups where available. Never guess from test titles
or run a full suite because a wrapper defaults to it. Add a regression test for
a specific risk only when existing coverage leaves a gap. For prose, check
affected links, examples and claims. Treat shipped instructions as behavior.

Run a required full suite on the finished combined candidate. After repairs
rerun only affected checks unless the gate requires more. Batch related tests
to share setup. Overlap selected independent checks only when faster and safe
on the host. Honor required isolated timing runs.

Keep explicit user and repository requirements. Distinguish mandatory local
checks from available commands and CI jobs. Check current code and CI before
copying old test matrices. Broaden only for required gates, concrete risks or
uncertain impact. Name the risk each extra check covers. Prefer completion
events over repeated status probes.

Reuse passing evidence across edits and workers unless
relevant inputs changed, evidence conflicts or an independent run is required.
Stop when the agreed outcome is demonstrated and required checks pass.

Aim for a few minutes. Five minutes or more for a single job or the cumulative
verification pass, including retries across workers, is a code smell. Before a
known slow run, explain why a smaller check cannot answer the question. At
that threshold diagnose unexpected delays and cut redundant work. A slow suite
alone does not justify rewriting unrelated tests. Preserve required coverage
and report unavoidable costs. Never cancel a required
check solely for elapsed time.
