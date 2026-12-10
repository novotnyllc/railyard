# Workflow task titles

Default format when a Railyard workflow owns a task or thread title:

`<status> <general area> <specific focus>`

| Status | Meaning |
| --- | --- |
| `⏳` | Executing a Swarm or orchestrator thread; written `⏳🐝` |
| `⚙️` | In progress on a regular thread |
| `❓` | Waiting for a user decision, clarification, or approval |
| `🚀` | Plan or spec finalized and ready to launch |
| `⚠️` | Blocked or failed on an error, failing check, or external gate |
| `✅` | Done, or a planning thread handed off to an orchestrator thread |

Orchestrator and Swarm coordinator threads keep the compact `🐝` badge after
the status, as in `⏳🐝 <initiative>`, `❓🐝 <initiative>`, or
`✅🐝 <initiative>`, instead of a word such as "Orchestrator".

When a thread starts or resumes work from `🚀`, `❓`, `⚠️`, or `✅`, switch to
`⏳` (or `⏳🐝`) for an orchestrator thread or `⚙️` for a regular thread at the
start of that turn, before substantive work.

Set `🚀` when planning produces an executable implementation plan awaiting
launch. A requirements-only brainstorm stays `⚙️` or `❓`. Refining a `🚀`
plan returns it to `⚙️` or `⏳`, or `❓` if decisions remain, until it is
executable again. When execution starts in the same thread, switch to `⏳🐝`
or `⚙️`; when it moves to a separate orchestrator thread, start that thread at
`⏳🐝` and mark the planning thread `✅`.

Use `#123` and `PR #456` when the repository is unambiguous; otherwise qualify
them as `owner/repo#123` and `owner/repo PR #456`.

User preferences, repository instructions, and harness rules take precedence.
Keep an explicit user-provided title and update only its status prefix.
Retitle with the harness's naming tool only when the overall status or
material focus changes, not for intermediate steps. Do not create a
user-visible task just to title it.
