# Workflow task titles

Use `<status> <area> <focus>` unless user, repository or harness rules
override it. Keep an explicit user-provided title and update only its status prefix.

| Status | Meaning |
| --- | --- |
| `⏳🐝` | Executing on an orchestrator or Swarm thread |
| `⚙️` | Regular work in progress |
| `❓` | Awaiting clarification, decision or approval |
| `🚀` | Executable plan awaiting launch |
| `⚠️` | Blocked or failed |
| `✅` | Complete or planning handed off |

When a thread starts or resumes work from `🚀`, `❓`, `⚠️`, or `✅`, restore
its active status at the start of that turn, before substantive work.
Coordinators keep `🐝` after every status. Brainstorming or refinement
stays active or `❓`. For a separate execution thread start it at `⏳🐝`
and mark planning `✅`.

Use the harness naming tool only for status or material focus changes.
Never create a task just to title it. In one clear repository use `#123`
or `PR #456`, otherwise include `owner/repo`.
