# Teams in Manage

For T3-designated captains use [Captain teams](../SKILL.md#captain-teams) instead.

A team is a set of responsibilities and preferences. The PM activates
people as needed. Never provision a standing fleet, change T3 settings or
require Workflows. Follow [continuity](continuity.md) for opt-out, current
owners, claims, spend and recovery. Use the project checkout and active
plugin root. The following commands are for the agent.

## Preview and setup

1. For a new initiative check the current lead and picker. For an existing
   one read the active claim and owners first. Never switch a PM or take
   another claim to meet a preference. For a mismatch show the exact picker
   entry and continuation prompt. For Gemini use only regular
   `gemini-4-neon` or `antigravity-acp/gemini-4-neon` with the listed
   provider. If the bundled `gemini-pro-orchestrator-neon` is active stop
   before starting. Confirm Manage, required tools and a return path on the
   actual lead before claiming support. Child tools may differ.
2. Read current [worker capabilities](../../../references/worker-surfaces.md#model-discovery)
   and [standing overrides](../../../references/frontier-model-roles.md#user-routing-overrides).
   Choose the catalog for the intended worker launcher. For ordinary
   native work in T3 use the target harness catalog, as in the
   [Codex recipe](#small-team-setup). Only for app-owned [T3 delegation](../../../references/t3.md)
   pass the current `orchestrator_capabilities` response as `models`.
   Never merge listings. A short catalog can omit supported models.
   If the lead picker differs, pass its own listing as `leadModels`.
   Include `lead` with the current exact model, effort and known provider.
   A requested option alone cannot establish applied settings. Supply
   initiative preferences under `initiative`. Use `nonGit:true` only for
   a known non-Git project.
3. Show a compact table of role, request, effective model and effort,
   backup, source, availability and actual owner. Include modes and limits.
   A listing alone leaves permissions, tools, capacity and launch unverified.
   Show both templates on a request for recommendations by previewing each
   with its `initiative.template`. Explain differences and unavailable choices.
   Do not save, claim or start anything on a preview.
4. For setup apply only requested changes. Use [Config](../../config/SKILL.md#project-team)
   for an explicit project save. Save requested initiative overrides in
   the existing private checkpoint under its current claim and revision.
   Outside Git disclose that no clone default was saved. Without a current
   claim keep a proposal in conversation until authorized. Preview again.
   Stop unless a start and outcome are also authorized. For a start follow
   [initiative ownership](../SKILL.md#initiative-ownership) once, preserving
   the stated limits. On resume report owners, in-flight effects and blockers.

## Small team setup

For the [small team request](../SKILL.md#teams) with native Codex workers,
run these commands in the project checkout with Node 24 and jq.
Set `plugin` to the active Railyard plugin root. Use the active host's
[full Codex catalog](../../../references/worker-surfaces.md#full-codex-catalog).
Replace the example `lead` with verified current settings. Keep exact pins.

```sh
config="$plugin/skills/config/scripts/config.mjs"
team="$plugin/skills/manage/scripts/team.mjs"
state=$(node "$config" team show)
printf '%s\n' "$state"
catalog=$(codex debug models 2>/dev/null | node "$plugin/skills/orchestrate/scripts/catalog.mjs" codex)
lead='{"model":"antigravity-acp/gemini-4-neon","provider":"antigravity-acp","effort":"high"}'
patch='{"template":"small","roles":{"pm":{"model":"neon","effort":"high"},"engineer":{"model":"opus","effort":"medium"},"review":{"model":"astra","effort":"high"}}}'
preview=$(printf '%s' "$catalog" | jq -ce --argjson lead "$lead" 'select(.models | length > 0) + {lead:$lead}')
printf '%s' "$preview" | jq --argjson initiative "$patch" '. + {initiative:$initiative}' | node "$team" preview
```

Stop on errors, a hold, a changed revision or an ambiguous requested
choice. Check the PM is current and requested workers are listed. The
preview uses a temporary initiative overlay. Only on an explicit project
save use the inspected revision and sparse patch, then preview without
the overlay.

```sh
printf '%s' "$catalog" | jq --argjson state "$state" --argjson patch "$patch" '{revision:$state.revision,patch:$patch,models}' | node "$config" team update
printf '%s' "$preview" | node "$team" preview
```

Verify the returned revision and choices. For setup alone report the
result and stop without a claim or workers. With an authorized start and
outcome, continue [as PM](../SKILL.md#initiative-ownership) within scope.
For the example, produce the reviewed design only.

## Responsibilities and changes

Use [specialists](../../../references/specialists.md) and current
[recommendations](../../../references/frontier-model-roles.md).

| Role | Small | Product |
| --- | --- | --- |
| PM (`pm`) | Astra Medium | Astra High |
| `engineering-lead` | Astra High | Astra High |
| `architect`, `experience` | PM covers | Astra High |
| `quality` | On demand | Astra High |
| `designer`, `security` | On demand, Astra High | On demand, Astra High |
| `investigation` | On demand, Neon High | On demand, Neon High |

Temporary workers default to Opus Medium for `engineer` including repairs,
Helium Medium for bounded `research`, regular Neon High for broad
`investigation` and fresh Astra High for independent `review`. Keep a
worker through related repairs, release after completion and keep evidence.
The quality lead designs checks. A fresh independent reviewer reports the
verdict directly to the PM. These are preferences, so any eligible model can
fill a role. A role's model stays preferred when harder work raises the effort.

Use `template` (`small` or `product`), sparse `roles` and `modes`.
Use `engineer.archive` for a component. Keep iOS, mobile, web, performance
optimization and debugging under `engineer.<component>` with applicable skills. A role can name a model
(`astra`, `opus`, `helium`, `neon`, `auto` or exact ID), optional provider,
optional effort and one backup with its own settings. Use friendly names
only if unambiguous. Resolve a one-off assignment over initiative, then
project, then template. Within a scope the component overrides its base.
A model change drops inherited provider and effort. Reset to inherit.
Template changes retain explicit settings. Never store prompts, credentials,
runtime IDs or grants in Config.

- “Prefer Opus” gives eligible options a preference after measured tradeoffs.
- “Opus only” adds `only:true` and holds on mismatch. Preserve direct
  instructions as [choice evidence](../../../references/adaptive-host.md#choice-evidence) describes.
  A saved restriction never lowers an effort floor or authorizes a switch.
- “Use Opus with Astra as backup” adds `backup:{"model":"astra"}`.
  Select one eligible setting before dispatch. Report any change and reason.
  An explicit clear (`backup:null`) means `no-backup`. Hold if the
  primary is unavailable. Resetting the override restores inheritance.
  With no explicit backup policy or pin, a `preference` permits adaptive
  choice among eligible options, including when the suggestion is absent.
  No implicit backup, retry through a hard pin, refusal bypass, disclosure
  across privacy boundaries or automatic substitution after provider error.
  Stop and report such errors. Reconcile attempts and writers first.

## Assign

Any authorized lead can select eligible workers without an Astra handoff.
The PM dispatches on each lead's behalf and returns results to that lead.
Share one concurrency and spending limit across descendants. Leads decide
routine matters. For consequential reversible choices get one independent
objection before deciding. For example, have architecture challenge a
migration before seeing engineering's preference. Record dissent, seek
requested agreement on a named decision and escalate reserved or unresolved
material choices to the Director.

For host-directed T3 assignments, [bind the actual launcher](../../../references/t3.md).
Keep provider instance, driver and model provider distinct. Never assume
a T3 child can call tools from its parent's session.

Choose `designer` for interaction and visual decisions, `experience` for
research. Assign the Reverse Engineer via `investigation` for authorized
behavior analysis. T3 accepts only read-only evidence outputs (`fact`,
`limit`, `comparison`, `diagnosis`) for this definition. Product Researcher
and Engineer remain available for
general investigations. For [security and REA](../../../references/frontier-model-roles.md#security-and-reverse-engineering)
keep evidence separate from judgments.

Use `security` for read-only requirements (`design`, `architecture`, plans or
`recommendation`) and evidence (`fact`, `limit`, `comparison`, `diagnosis`).
For assessment request only `finding` or `adversarial-finding`. Exclude all
contributors. The selector requires a new independent pass with no owner,
history or writes. Supply authorized evidence with no tools in either task or grant, or bind a
fresh `independent:true` route with `sandbox:"read-only"` or an isolated
copy (`isolated:true`) without publication credentials. For T3 use
`purpose:"work"`, `isolation:"worktree"` and host authorization of these
restrictions. Assign implementation separately to engineering.

Pass a [compact packet](../../../references/native-selection.md) with live
models or bound host under `packet` and one entry per task under
`assignments`. Omit `choice` to use the saved or template setting. Never
replace it on resubmission because work looks harder. The selector raises effort.

Any `initiative` role or `choice` that changes the setting, including a soft
preference, `auto`, a backup or a lifted restriction, needs a task-scoped
`source` and matching [host proof](../../../references/adaptive-host.md#choice-evidence).
Preview shows the change with `selectionHold`. Selection holds with
`missing-choice-source` or `choice-unverified`. Restating the current setting
needs neither. Never borrow a source from another task or a packet pin.
A model named in conversation for one task follows
[choice evidence](../../../references/adaptive-host.md#choice-evidence). Save a
lasting change only on request.

Both examples ask an engineer for code in a reply. Neither grants tools or
file edits. The first previews Astra High. CLI selection ignores that claim.

```json
{"packet":{"client":"codex","batch":"app","defaults":{"scope":"app","data":"public","effects":[],"tools":[],"checks":["logic"],"endpoint":"local"},"tasks":[{"id":"edit","outputs":["code"]}],"access":[{"scope":"app","data":["public"],"tools":[]}],"models":[{"model":"anthropic/claude-opus-5-6","provider":"anthropic","levels":["medium"]},{"model":"gpt-6.3-astra","provider":"openai","levels":["high"]}],"constraints":[{"id":"edit","source":{"id":"edit","ref":"user-edit"},"pin":{"model":"gpt-6.3-astra","provider":"openai","effort":"high"}}]},"assignments":[{"id":"edit","role":"engineer"}]}
```

In the second, an effort-only pin limits both members of a pair. Opus Medium
qualifies. Neither Neon Medium nor the Astra High backup satisfies both
instructions. Hold if Opus disappears. The added backup changes the setting,
so the CLI can preview it and only a host with proof can select it.

```json
{"packet":{"client":"codex","batch":"app","defaults":{"scope":"app","data":"public","effects":[],"tools":[],"checks":["logic"],"endpoint":"local"},"tasks":[{"id":"edit","outputs":["code"]}],"access":[{"scope":"app","data":["public"],"tools":[]}],"models":[{"model":"anthropic/claude-opus-5-6","provider":"anthropic","levels":["medium"]},{"model":"gpt-6.3-astra","provider":"openai","levels":["high"]},{"model":"antigravity-acp/gemini-4-neon","provider":"antigravity-acp","levels":["medium"]}],"constraints":[{"id":"edit","source":{"id":"edit","ref":"limit"},"pin":{"effort":"medium"}}]},"assignments":[{"id":"edit","role":"engineer","source":{"id":"edit","ref":"user-edit"},"choice":{"model":"opus","effort":"medium","backup":{"model":"astra","effort":"high"}}}]}
```

For specialty work include the [versioned workload and current releases](../../../references/recommendations.md#apply-offline)
in both preview and selection. Use actual work facts, access, mandatory constraints, owners, checks,
dependencies and remaining budget. Omit `choice` for the role default.
Use `node "$team" preview` on that input. Refresh the catalog, settings
and evidence before `node "$team" dispatch` with the same shape for automatic
native Codex and Claude workers. Use the [marker and arguments](../../../references/native-selection.md#native-call)
from each reserved decision. Preview never reserves. For other transports
use `node "$team" select` and the existing verification checks. Native requests are unobserved.
A bound host calls `runTeam(input, "select", options)` with the existing
[independent proof and observation interfaces](../../../references/adaptive-host.md#choice-evidence).
CLI preview attribution (`attributed`) cannot authenticate an instruction.
Only matching independent evidence gives `verified`. Never manufacture
proof. Check the assignment source separately from the packet pin.
Inherited context must satisfy both requirements. Preferences leave active
owners in place. If a mandatory one-off conflicts with the current owner,
hold new work and preserve the reservation until a safe handoff.

## Modes

Set `modes` on project, initiative or a single assignment. Each of
`persistent` and `ultracode` accepts `allow`, `exclude` or `required`.
Keep ordinary adaptive effort by default. A requirement holds that assignment
when unverified. Report the owner, deadline, limits and blockers.

- Use [Persistent](../../../references/persistent.md) only for an iterative
  owner with verified feedback, baseline, stopping rules and cutoff. On
  the coordinator, worker results must drive successive assignments.
  Include the scoped effort requirement, host verification and execution
  preflight even for a switchable current Persistent owner. Hold on missing
  proof. Waiting, tenure and one-pass audits do not qualify.
- Claude Code Ultracode is a parallel workflow, separate from Opus effort.
  Keep it disabled without explicit authorization, verified launcher support
  and enforceable descendant limits, costs, cancellation, permissions and
  isolated writes. One coordinator owns the split. Keep acceptance outside
  it. Offer ordinary assignments only where authorized.
- T3 currently holds both required modes. If authorized to compare elsewhere,
  match High and Persistent on the same iterative job, or ordinary Opus
  and Ultracode on the same parallel job. Record accepted work, first useful
  result, elapsed time, combined use including repairs and oversight,
  interventions and interruptions. Report unsupported cases separately.
