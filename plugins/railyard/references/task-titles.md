# Workflow task titles

T3-designated [captains](t3.md#captains) leave titles and settlement to
T3. Skip this guide, including the local check. Assigned workers never
settle their own or their parent's thread.

Use `<status> <area> <focus>` unless user, repository or harness rules
override it. Keep an explicit user-provided title and update only its status prefix.

| Status | Meaning |
| --- | --- |
| `⏳` | Executing |
| `⚙️` | Regular work in progress |
| `❓` | Awaiting clarification, decision or approval |
| `🚀` | Executable plan awaiting launch |
| `⚠️` | Blocked or failed |
| `✅` | Complete or planning handed off |

Only a user-facing top-level chat manages its own concise title. Set it once
where supported. Change it only for a meaningful status or focus change or
an explicit user request. Skip routine follow-ups, waits and resumes.
Use the returned ID and title when available. Skip readbacks and retries.

Orchestrator and Swarm chats keep `🐝` after every status. Brainstorming or
refinement stays active or `❓`. At handoff planning ends `✅` and separate
execution starts `⏳🐝`.

Give workers descriptive native task names at dispatch. Neither parents nor
workers look up, verify or rename child titles. This includes visible tasks,
delegated forks, reviews, resumed workers and Swarm members. No fallback
for generic or inherited titles.

Never create a task just to title it. In one clear repository use `#123`
or `PR #456`, otherwise include `owner/repo`.

## Thread settlement

At pivots and completion, account for every request in the conversation,
open commitments, decisions, follow-ups, user corrections and deferred ideas.
Preserve them across compaction and handoff, along with whether Manage has
already been offered. Proposals are never approvals. Give workers only their
assignment and the decisions relevant to it.

When ongoing related outcomes or pivots span milestones or decisions, suggest
Manage once per initiative at a natural pause with a complete copyable command
for the current client (`$railyard:manage` in Codex or `/railyard:manage` in
Claude Code) and the actual scope:

```text
$railyard:manage Use this chat as the standing PM for imports. Reconcile decisions, open commitments and deferred ideas. Recommend a team. Do not start new assignments yet.
```

Keep the thread open when making the suggestion and continue any authorized
work. Respect the user's choice, never auto-adopt or launch Manage, and keep a
preview separate from adoption. Never pitch Manage on an existing PM thread, a
competing owner, unrelated topics, routine tasks or a single complex delivery,
and never repeat the suggestion after it is ignored or declined. An existing PM
thread stays open even when idle until explicit retirement or confirmed
transfer.

In T3 Codex and Claude sessions where Railyard is enabled and `UserPromptSubmit`
is supported, a hook repeats this completion checklist as plain developer context
without inspecting the prompt. Antigravity receives the startup guide without this reminder.

Never suggest or prompt to settle a thread at task end. A user-facing
top-level T3 thread auto-settles by default only for a clearly bounded, fully
verified task whose result finishes the whole purpose, with nothing needing user
attention and all checks below passing. A self-contained objective check (even
phrased as a question), implementation or delivery can qualify without
confirmation. For example, checking whether two supplied totals match can
finish a standalone task. Finishing a draft during a project walkthrough leaves
the continuing walkthrough open.

Before any guard check, distinguish local completion from continuing purpose.
Ordinary conversational Q&A, advice, coaching/preparation, exploring choices,
working through something difficult and collaborative iteration stay open after
a useful answer, draft or completed edit, even with no explicit next step or
pending tool/approval. Preserve an established continuing purpose across pivots
and compaction until the user signals it is finished or transferred. Never prompt
for closure. Already concluded discussion need not veto later standalone work.
Verified routine completion reports require no user acknowledgement only when
they finish the whole purpose.

Read fresh metadata for the current thread only
(pins, snooze, waiting input, tasks, watches and PR state) and skip unrelated
threads. Keep it open for active PM ownership, unresolved
commitments (distinct from mere ideas, deferred suggestions, or concluded
notes), pending suggestions, ongoing discussion, pending decisions or approvals,
blockers, results needing attention, running or unsettled children, background
work, queued requests, open PRs or watches, active holds, pins, snooze,
keep-open requests or `Auto-settle behavior` → `Never`.

T3's thread tools can omit the `Never` preference. The local check performs
a read-only single-row lookup for `T3CODE_THREAD_ID` in
`${T3CODE_HOME:-~/.t3}/userdata/statev2.sqlite`. It checks top-level ownership,
active captain or linked worker status, `Never`, pins, snoozes and manual
overrides. If it prints `hold`, fails, or is
unavailable, or anything is uncertain, leave the thread open silently.

After all other checks, immediately before each settlement request, run this
from the trusted installed Railyard plugin root (never a workspace path).
Never reuse a result from a pivot, earlier turn or previous check.

```sh
node --disable-warning=ExperimentalWarning scripts/t3-settle-check.mjs
```

A fresh `clear` means only no local veto. Only a fresh `clear` after all purpose
and safeguard checks allows the current top-level T3 thread to call
`t3_thread_organize({action:"settle"})` once as its last tool call before the
final reply while omitting `threadId`. For host on-merge triggers with
unfinished work, call `unsettle` only when T3 explicitly instructs it. Never
archive threads and never use a generic thread-update call for settlement.
Child and worker threads never settle top-level or sibling threads. T3
independently auto-settles threads using its own inactivity and PR settings,
and users can choose `Auto-settle behavior` → `Never` on PM chats. Never
modify T3 settings. If settlement is unavailable or fails, leave the thread open
silently. Inability to settle never fails a completed task.
