# Workflow task titles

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
