# Lead selection and relaunch

## Direct review

At intake and resume, check standalone reviews before relaunch, delegation,
catalog lookup, `route.mjs` or CLI use. Keep the current lead.

- Preserve separate or fresh reviewer requirements, non-author checks,
  paired passes and [pre-push gates](whole-candidate-review.md). Route required
  separate passes normally. Independence from other opinions alone means
  consult no other reviewers or prior reports, including security reports.
  If already exposed, disclose the conflict.
- Compare the exact model and provider, required reasoning effort and any
  requested access program against authoritative current thread or turn
  metadata. Honor explicit settings. Apply [role defaults](agent-coordination.md#model-and-effort)
  only for unspecified settings. [Program defaults](frontier-model-roles.md#model-roles)
  take precedence. Without a model pin, keep a qualifying active OpenAI Blue
  model, including `gpt-6-astra`. Worker rankings and the Astra 6.3 default
  do not displace it. Without an explicit effort a Blue review matches High,
  while Medium is a mismatch even for routine work.
  Use [live lead settings](persistent.md#human-selected-effort).
  In Codex Desktop use `read_thread` on this thread with `includeTurns: false`
  for `thread.model` and `thread.reasoningEffort`. It may omit the program.
  Before asking or routing when program metadata is missing, run
  [active-turn.mjs](../skills/orchestrate/scripts/active-turn.mjs) from the
  trusted installation with Node 24 (`node skills/orchestrate/scripts/active-turn.mjs`
  from the plugin root). Use only the host's current `CODEX_THREAD_ID` and
  Codex home. Never substitute another thread or inspect transcripts manually.
  Compare the returned `provider`, `model`, `effort` and `program` with live
  host evidence. `daybreak_blue` confirms Blue for this turn. `standard`
  contradicts Blue. On exit 2 or conflicting sources, report the conflict and
  stop without asking for confirmation. On exit 0 retry `{}` once for an
  in-progress write. Settings grant no access or permissions.
  Only explicit active-turn program evidence qualifies. Availability,
  a catalog, the spawn schema, child inheritance and the user's request
  cannot prove what is active.
  Never launch a CLI or reviewer to discover settings.
- **Matching settings** allow direct review if scope, read-only access and
  independence are satisfied. Review the authorized material directly in
  this thread, even a whole repository.
  Return findings only and stop. No confirmation, child or second reviewer.
- **Unknown settings** require reporting missing, stale or conflicting evidence.
  Only if the program is still missing, ask which program the host shows as active
  for this turn. Accept explicit user confirmation of that selection only
  absent contrary host evidence. A request to use Blue alone cannot confirm it.
  Recheck on resume. While unknown, stop without assuming a mismatch or
  launching a replacement.
- **Mismatch or excluded context** requires explaining the conflict. Only if delegation
  is authorized, route a separate reviewer with all pins intact. Otherwise
  stop. Never silently substitute settings.

## Lead fit

For Recommend and direct Orchestrate, check the [live lead settings](persistent.md#human-selected-effort),
user restrictions and [role requirements](agent-coordination.md#model-and-effort).
Assess what the lead must decide. Repository count and ordered steps alone
do not raise effort. A routine change followed by a prescribed marketplace
repin stays Medium. Resolving conflicting requirements across components
or choosing a migration sequence with rollback tradeoffs warrants High.
A worker needing different effort does not require a lead change. Check
workers [separately](provider-handoffs.md#changing-settings).
Reassess on a follow-up or resume without relaunching for ordinary steering.

- Honor pins. Compare both directions using evidence about the lead's work. A different
  model family or effort label alone establishes no quality or cost advantage.
  For complex coordination recommend Astra 6.3 High from Low or from
  unnecessary Max or Persistent. Consider High to Medium for routine
  assignments or Low for mechanical dispatch only with verified savings
  at equal quality. Keep a close fit to avoid churn.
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
Budget in minutes from the necessary work and checks. Honor a shorter user limit across the whole team. Justify hours
only with concrete work or waits. Use no fixed default and no quota padding.
Without a user cap give an estimate, never an invented deadline. Anchor a
relative cap such as "one hour tops" once at the original start, then split
what remains across work, checks and handoff. For example a focused fix with
its targeted tests might take 10–15 minutes. Use the simplest sufficient
scope, concise success criteria and stop when done.

```text
Fix the failing date parser test in src/date.ts. Done when that test and the
parser suite pass. Estimate 15 minutes. Stop early once both pass, or report
the blocker if the cause is outside the parser. Return the diff and test output.
```

For Persistent put the stopping rule **in the copyable request**. Name
what must work, what stays out, and the evidence that finishes the job.
Apply [smallest system](smallest-system.md) before turning a plan into scope.
Preserve all required checks. For
open-ended goals choose a finite, representative evaluation before work.
Keep its workload and success criteria fixed across attempts. For each
extension require a specific unmet criterion, a material new failure, or
explicit user direction. Defer optional improvements. Include the next
checkpoint, remaining budget, any deadline, stopping conditions and handoff.
Reserve time for final verification and delivery. No placeholders or invented authority.

For example, when authorized to ship a migration, include a concrete limit
like “Verify both readers on the agreed fixtures, then ship and confirm a
live read. Leave the writer unchanged. Reopen a check only if the inputs
change or new evidence contradicts it. At the first passing build, move to
release verification. Stop after the live read or report the exact blocker.”

For ordinary questions and short standalone tasks, give a direct prompt
unless orchestration was requested. For coordinated, long or complex work
and repository delivery, use `$railyard:orchestrate` in Codex, `/railyard:orchestrate` in Claude Code
and the verified skill command elsewhere. Only for authorized Antigravity
Swarm use `/swarm /orchestrate Execute <plan-path>` with the real path.
If context pressure warrants compaction and the client supports it,
put `/compact` first on its own line. Tell the user to submit it separately
before the request where required. Avoid repeated compaction. Stop after
the recommendation and verify the live choice on the next invocation.
