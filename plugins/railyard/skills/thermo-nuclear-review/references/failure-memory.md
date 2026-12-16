# Failure memory

Trace each failure branch into the next call. Check recorded state, evidence,
expiry and revalidation even when the current response looks correct.

| Trigger | Check |
| --- | --- |
| Broad catch, empty handler, swallowed cancellation | Propagate cancellation and unexpected errors. A canceled probe must not release a pending mutation. |
| Default or assignment inside a catch | Keep assumptions local. A transient server failure cannot establish a permanent capability or protocol choice. |
| Cache hit during an outage | Mark stale data so clients cannot treat a fallback as a fresh discovery result. |
| Interrupted or capped pagination | Keep the last known complete snapshot. Never infer removals from an incomplete walk. |

Reproduce failure and recovery deterministically, even for short-lived
entries. Assert retained state and response.
Require a test that would fail with the fix removed. A skipped setup or a
fallback that accidentally recreates the expected output proves nothing.
