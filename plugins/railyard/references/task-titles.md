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

When a thread starts or resumes work from `🚀`, `❓`, `⚠️`, or `✅`, restore
its active status at the start of that turn, before substantive work.
Orchestrator and Swarm threads keep `🐝` after every status. Brainstorming or refinement
stays active or `❓`. For a separate execution thread start it at `⏳🐝`
and mark planning `✅`.

Where supported, the parent sets each visible title at creation or as soon
as the real ID arrives. Verify once on that ID alongside other dispatch
work. Tell workers the parent handles titles. Update only for status or
material focus changes. Report missing tools or failures once.

Workers skip title discovery and repeat checks. Only for a visible task
without parent confirmation or ownership, fix a known generic or inherited title
before work with the available tool and confirmed ID. Report a missing ID once
with the result. Skip naming on unsupported hosts.

Never create a task just to title it. In one clear repository use `#123`
or `PR #456`, otherwise include `owner/repo`.
