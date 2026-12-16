# Failure memory

For every failure branch, trace what the caller records, how long it lasts,
what evidence supports it and when it will be checked again. Follow the
state into the next call even when the current return value looks correct.

| Trigger | Check |
| --- | --- |
| Broad catch, empty handler, swallowed cancellation | Propagate cancellation and unexpected errors. A canceled probe must not release a pending mutation. |
| Default or assignment inside a catch | Keep assumptions local. A transient server failure cannot establish a permanent capability or protocol choice. |
| Cache hit during an outage | Mark stale data so clients cannot treat a fallback as a fresh discovery result. |
| Interrupted or capped pagination | Keep the last known complete snapshot. Never infer removals from an incomplete walk. |

Check expiry and recovery even for short-lived entries. Construct the failure
deterministically and assert on retained state as well as the response.
Require a test that would fail with the fix removed. A skipped setup or a
fallback that accidentally recreates the expected output proves nothing.
