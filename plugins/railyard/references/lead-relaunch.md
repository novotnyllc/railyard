# Lead selection and relaunch

For Recommend and direct Orchestrate, check the [live lead settings](persistent.md#human-selected-effort),
user restrictions and [role requirements](agent-coordination.md#model-and-effort).
Assess what the lead must decide. Repository count and ordered steps alone
do not raise effort. A routine change followed by a prescribed marketplace
repin stays Medium. Resolving conflicting requirements across components
or choosing a migration sequence with rollback tradeoffs warrants High.
A worker needing different effort does not require a lead change. Check
workers [separately](provider-handoffs.md#changing-settings).
Reassess on a follow-up or resume without relaunching for ordinary steering.

- Honor pins and role requirements. A non-Astra lead cannot select models.
  Apply the fixed Astra 6.3 High handoff for that decision when permitted
  and available. Return the original request for reassessment without dispatch.
- Compare both directions. Choose the lowest supported effort preserving
  quality. For complex coordination recommend Astra 6.3 High from Low or
  from unnecessary Max or Persistent. Drop High to Medium for routine
  assignments or Low for mechanical dispatch. Keep a close fit to avoid churn.
- For adaptive work [check Persistent](persistent.md#select-the-execution-owner)
  including verified support and a team cutoff. Use a Persistent lead when
  worker results determine successive assignments. Use a Persistent worker
  when one owner iterates and keep coordination bounded. If unavailable, keep the
  same goal and offer a bounded alternative only where permitted.
- If settings cannot be verified or a required change conflicts with a fixed
  choice, explain what is missing and stop. Avoid relaunch loops.

For Recommend or a suggested relaunch, give the exact model and effort
and one short reason outside **one code block**.
Inside it put the ready-to-run request with the original objective, progress,
checks, limits and endpoint. Preserve brainstorming, investigation,
plan-only or review-only intent. If the goal leaves the stage open,
ask only when the answer changes the proposed work.
For Persistent include the next checkpoint, remaining budget, deadline,
stopping conditions and handoff. No placeholders or invented authority.

For ordinary questions and short standalone tasks, give a direct prompt
unless orchestration was requested. For coordinated, long or complex work
and repository delivery, use `$railyard:orchestrate` in Codex, `/railyard:orchestrate` in Claude Code
and the verified skill command elsewhere. Only for authorized Antigravity
Swarm use `/swarm /orchestrate Execute <plan-path>` with the real path.
If context pressure warrants compaction and the client supports it,
put `/compact` first on its own line. Tell the user to submit it separately
before the request where required. Avoid repeated compaction. Stop after
the recommendation and verify the live choice on the next invocation.
