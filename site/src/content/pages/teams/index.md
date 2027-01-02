---
title: Direct a product team
description: Plan the next milestone, choose Small or Product, adjust roles and keep decisions and assignments across sessions.
has_children: true
---
# Direct a product team

For a single assignment, use [Orchestrate](/skills/orchestrate/). For a continuing initiative, use [Manage](/skills/manage/). **You’re the director.** Set priorities, reserve decisions and decide what counts as accepted. The current conversation acts as product manager (PM). It keeps the roadmap and coordinates people’s responsibilities through agents as needed.

Start in a fresh project chat after [installation](/start/install/). Prompts here use Codex. In Claude Code replace `$railyard:manage` with `/railyard:manage`. In T3 Code, [use a Captain with your team](/teams/t3/#use-a-t3-captain) or [check the ordinary worker path](/teams/t3/#check-the-lead-and-project).

## From a fix to a milestone

Suppose you [fixed retries](/delivery/lifecycle/) for new orders. What about the ones customers already lost? A product question remains even if the code shipped.

```text
$railyard:manage Plan recovery of earlier orders after webhook outages.
Compare automatic replay with a queue for human review. Recommend
the first milestone and have someone independent challenge the plan.
Keep a private checkpoint. Planning only. No edits to the product,
customer contact or replay. Bring the replay decision back to me.
```

Expect a choice you can make. An investigator might find missing receipts, an engineer could identify orders without a stable ID, and a reviewer could question whether a duplicate charge is possible. Ask for supporting paths or records and what remains unknown. No evidence of lost orders? Make measuring the gap the first milestone.

An illustrative checkpoint might read like this.

| Item | State |
| --- | --- |
| First milestone | Identify orders that lack a receipt without replaying any. |
| Ownership | PM holds the plan. Engineering traces missing IDs. Independent review is waiting for that trace. |
| Acceptance | Report missing, duplicate and uncertain cases separately on a synthetic batch. Verify no writes to the receiver. |
| Decision | Replay is on hold. Director must choose between manual review and automation. |
| Next event | Trace returned or explicit resume. One review left in the agreed budget. |

You can change the direction without restarting the initiative.

```text
Keep replay on hold. Prioritize a read-only report for support staff.
Show the revised checks, who is still working, and what can stop.
Stay in planning. I will decide whether to build it.
```

When ready, explicitly authorize the next outcome and limits. For parallel work, agree on the report format first, give each writer a separate checkout and scope, and name one integration owner. Have a fresh reviewer challenge the integrated result. The author repairs findings. You accept the milestone after checking evidence.

## Preview a team

```text
$railyard:manage Compare Small and Product here. Show the lead,
roles, model and effort, backups, gaps and current owners.
Preview only. Save nothing and start no work.
```

| Responsibility | Small | Product |
| --- | --- | --- |
| Product manager | Astra Medium | Astra High |
| Engineering lead | Astra High | Astra High |
| Architecture and user research | PM covers both | Separate roles, Astra High |
| Quality lead | On demand | Astra High |
| Product Designer and Security Engineer | On demand, Astra High | On demand, Astra High |
| Reverse Engineer through investigation | On demand, Neon High | On demand, Neon High |

These are starting preferences, and any eligible model can fill a role. If harder work needs High, the role keeps its model and raises the effort. The current PM stays in place. Small suits a single milestone with few decisions. Choose Product when architecture, experience and test strategy each need attention. The [nine specialists](/skills/manage/#choose-a-specialist) describe responsibilities. You can also request just one.

Both templates suggest Opus Medium for implementation and follow-up repairs, Helium Medium for bounded research, regular Gemini Neon High for broad investigation and a fresh Astra High for independent review. The quality lead designs checks. A separate reviewer reports to the PM. [Check model fit](/skills/recommend/) for your task. A team is reusable policy, so previewing it doesn’t create a set of running workers.

## Change a team

```text
$railyard:manage Save Small for this project. Add engineer.webhook
using Opus Medium with Astra High as backup. Show the resulting team.
Setup only. Do not start the initiative.
```

A project save uses [Config](/skills/config/) in the local clone. It needs explicit approval and the current revision. For a temporary change, choose the scope instead.

```text
$railyard:manage For this initiative only, prefer regular Neon High
for research. Leave the saved project team alone.
```

```text
$railyard:manage For this one plan review, require Astra High only.
Hold if unavailable. Do not change future assignments.
```

A task choice takes precedence over the initiative, then project and template. Within a scope a component like `engineer.webhook` overrides `engineer`. A **preference** allows another eligible choice. **Only** blocks a mismatch. Changing a saved or template setting for an initiative or task needs evidence of your instruction. Without a host that can confirm it, the CLI previews the change and holds selection. For a one-task model your agent can use a sourced pin, or save the change if you want it to last. An **ordered backup** lets the selector consider the named alternative when the primary is unavailable before launch and the backup meets the constraints. A failed or uncertain launch still needs reconciliation.

Check the source and effective choice in the next preview. A model change drops inherited effort and provider. Specify them if they matter. Saved choices don’t change active owners, resolve a mandatory conflict or grant permission. [Try changing and resetting a team in T3](/teams/t3/#edit-future-assignments) or use the same prompts in your client.

## Pause and resume

```text
$railyard:manage Pause new assignments. Record remaining limits,
active work, decisions and holds. Tell me what can still run,
what will wake you, and where to resume.
```

Return to the original conversation and checkout when possible.

```text
$railyard:manage Resume order recovery from the current checkpoint.
Reconcile owners and results first. Keep replay on hold.
Tell me what changed before starting anything else.
```

A different chat needs an authorized handoff, a current record and one exclusive PM claim. For [T3-owned children](/teams/t3/#recover-an-interruption), return to the original parent. A checkpoint saves state. [Whether work continues](/why-railyard/#what-keeps-working-after-i-leave) depends on the host.
