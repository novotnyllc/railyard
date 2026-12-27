# Specialist roles

Use a specialist for a distinct responsibility, with or without [Manage](../skills/manage/SKILL.md).
Assign only the roles the work needs. Give each worker a real context and
a bounded [brief](agent-coordination.md#worker-briefs-and-evidence).
These links are the canonical definitions. Read only the one you need.

| Role | Suitable assignment |
| --- | --- |
| [Principal Product Manager](../agents/railyard-product-manager.md) | Resolve a backlog conflict or propose milestone scope. Only the invoking Manage conversation owns the initiative. |
| [Product Research and Experience Lead](../agents/railyard-product-researcher.md) | Trace a user journey against existing evidence and identify gaps. |
| [Principal Architect](../agents/railyard-architect.md) | Compare alternatives and propose shared interfaces. |
| [Engineering Lead](../agents/railyard-engineering-lead.md) | Plan work boundaries, integration order and dependency resolution. |
| [Software Engineer](../agents/railyard-engineer.md) | Implement, test and repair a bounded change. Keep one [Deliver](../skills/deliver/SKILL.md) owner for shipping. |
| [Independent Quality Lead](../agents/railyard-quality-lead.md) | Exercise representative acceptance cases and report findings and limits. |

## Eligibility

1. [Route the actual deliverables](provider-task-routing.md#host-protocol).
   Keep role names out of `route.mjs` inputs. Preserve overrides, grants, deadlines,
   effort, model, transport, tool limits, current owners and the shared budget.
   A role grants no authority. For an independent Quality Lead pass use a
   fresh read-only worker with no inherited history, finding outputs only and
   the [independent review constraint](native-selection.md#constraints-and-result).
   Exclude all contributors to the work under review. The Director retains milestone acceptance.
2. For a fresh `assign`, check only the requested role. Resolve its effective
   definition in the target project and session. Check a minimum version only
   for a required capability. Recheck after a plugin, project or session change.
   Respect intentional overrides. Report conflicts, incompatible overrides,
   unexpected changes or uncertain precedence and hold the affected role.
   Never silently switch definitions, overwrite a local choice or use a brief
   to bypass it. For `retain`, continue the existing owner by ID.
3. Use a native selector only if the live launcher supports it and the
   effective definition preserves the routed settings and restrictions.
   A selected role cannot change the model, effort, tool permissions or data access.
   Keep the returned arguments intact. If the selector is unavailable,
   include the canonical role body in the authorized brief to the selected
   worker when permitted. Identify this as a brief. If native activation
   is required, report the gap instead. Do not simulate multiple reviewers
   in one context.

## Client checks

- **Codex** uses standalone TOML. On POSIX with Python 3.11+, resolve `PLUGIN_ROOT` from
  the current installation. From the intended project, run
  `python3 -I "$PLUGIN_ROOT/scripts/agents.py" check --role railyard-architect`,
  substituting the role, with `--min-version X.Y.Z` only when needed.
  Exit 0 indicates a healthy check. For exit 1 inspect drift, shadows or
  incompatible versions. Exit 2 indicates an unsafe path, configuration or
  source error. Hold the affected role on uncertainty.
  Use [Setup](../skills/setup/SKILL.md) for an authorized install and
  [Doctor](../skills/doctor/SKILL.md) for drift. Check whether the current
  launch schema can actually select that name. Where supported, inspect
  `codex debug prompt-input` locally for the exact role in the available
  agents list. Filter in memory and report only matching role names.
  Never save or display the raw prompt. A successful exit can omit an
  invalid definition. This checks discovery without launching an agent.
- **Claude Code** discovers the plugin's `agents/` files. Verify the
  qualified name, for example `railyard:railyard-architect`, in the active
  Agent tool.
- **Antigravity** converts the Claude plugin at install. Check the raw name
  (for example `railyard-architect`) and actual selection support before using
  it on an [authorized Swarm](../skills/orchestrate/references/antigravity-swarm.md).
- **OpenCode** uses the authorized [worker route](worker-surfaces.md#harness-boundary)
  with the role in the brief.

Distinguish installed files, discovery in the live client, and activation
on a real assignment. Verify the selected role and effective settings from
runtime evidence. Mark unobserved activation unknown. If discovery is stale,
use the supported reload or a fresh session after a safe handoff.
