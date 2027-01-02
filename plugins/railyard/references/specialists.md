# Specialist roles

Use a specialist for a distinct responsibility, with or without [Manage](../skills/manage/SKILL.md).
Assign only the roles the work needs. Give each worker a real context and
a bounded [brief](agent-coordination.md#worker-briefs-and-evidence).
These links are the canonical definitions. Read only the one you need.

| Role | Suitable assignment |
| --- | --- |
| [Principal Product Manager](../agents/railyard-product-manager.md) | Resolve a backlog conflict or propose milestone scope. Only the invoking Manage conversation owns the initiative. |
| [Product Research and Experience Lead](../agents/railyard-product-researcher.md) | Trace a user journey against existing evidence and identify gaps. |
| [Product Designer](../agents/railyard-product-designer.md) | Turn research into journeys, accessible interactions, visual states and prototypes. Verify the implementation against the handoff. |
| [Security Engineer](../agents/railyard-security-engineer.md) | Define defensive requirements early, revisit them as risk changes or independently assess a candidate. |
| [Reverse Engineer](../agents/railyard-reverse-engineer.md) | Explain authorized interoperability, crash or release differences from behavior evidence. |
| [Principal Architect](../agents/railyard-architect.md) | Compare alternatives and propose shared interfaces. |
| [Engineering Lead](../agents/railyard-engineering-lead.md) | Plan work boundaries, integration order and dependency resolution. |
| [Software Engineer](../agents/railyard-engineer.md) | Implement, test and repair a bounded change. Keep one [Deliver](../skills/deliver/SKILL.md) owner for shipping. |
| [Independent Quality Lead](../agents/railyard-quality-lead.md) | Exercise representative acceptance cases and report findings and limits. |
| [Technical Writer](../agents/railyard-technical-writer.md) | Author or review user-facing guides, READMEs, API/CLI references, migration notes, and accessible docs. Skip on trivial or internal-only changes. |
| [DevOps Engineer](../agents/railyard-devops-engineer.md) | Build and optimize CI/CD pipelines, caching, deterministic builds, release automation, OIDC publishing, signing, and provenance. Skip on ordinary PRs using existing CI and [Deliver](../skills/deliver/SKILL.md). |
| [Accessibility Specialist](../agents/railyard-accessibility-specialist.md) | Conditionally verify screen readers, keyboard/focus architecture, platform semantics, game/canvas accommodations, and WCAG on complex public UIs. Skip on demos, prototypes, internal scripts, and backend-only work. |

Use Impeccable whenever available for relevant UI work in any role. Apply
native or web workflows within the assignment's access and write limits.
Keep routine platform, optimization, and debugging work with Software Engineers.
Apply [system-default light/dark mode and 3-tier proportional accessibility](visual-ui.md#light-dark-and-accessible-ui)
across user-facing UI and documentation.

- **Role tiering and boundaries:**
  - **Technical Writer:** Opus Medium for docs authoring and information architecture, Helium Medium for light doc review; skip on trivial or internal-only changes.
  - **DevOps Engineer:** Opus Medium for routine CI/build maintenance, Astra High for CI architecture, OIDC Trusted Publishers, signing, or provenance. The Product Owner owns release and versioning policy. Hand trust, OIDC, signing, or permission changes to a **different**, fresh `railyard-security-engineer` for independent assessment. Skip on ordinary PRs using existing CI and [Deliver](../skills/deliver/SKILL.md).
  - **Accessibility Specialist:** Astra High; recruit conditionally only for Tier 3 complex public UIs, custom widgets, assistive-tech workflows, and games per [light, dark, and accessible UI](visual-ui.md#light-dark-and-accessible-ui). Skip on Tier 1 demos/internal tools and backend-only work.

## Subject Matter Experts

Beyond the twelve built-in roles, a Product Owner may dynamically recruit one or
more tailored **Subject Matter Experts (SMEs)** — **only** when specialized
domain or platform accuracy could materially change design, implementation, or
verification beyond what the assigned Software Engineer or built-in specialist
covers. **Zero SMEs** is expected for routine repository work; never spawn
ceremonial experts just to pad sign-off.

Match the skill set the actual request requires across any real-world domain or
discipline — for example, platform experts (`iOS`, `Android`, `Windows`),
science and engineering (`physics`, `chemistry`, `automobile engines`),
creative and humanities (`art styles`, `art history`, `typography`,
`music/audio`), or specialized operational domains. Do not create static
per-domain agent files; recruit each SME on demand with a tailored brief and
domain-appropriate model fit, starting advisory/read-only unless editing is
needed.

Bring in a Security Engineer early when work changes authentication,
permissions, sensitive data, code execution, third-party integrations or
the supply chain. Ask for testable requirements and evidence. Hand fixes to engineering. Use a **different**, fresh Security
Engineer to assess the exact candidate. Report severity, evidence, impact,
minimal mitigation and unresolved risk. Keep independent Quality Lead checks.
Neither role can waive risk or authorize release. Use [security routing](frontier-model-roles.md#security-and-reverse-engineering)
only with the required approvals.

For reverse engineering use live REA workflows when available and permitted.
Confirm tools in the current session. Separate observations, inferences and
unknowns with build and evidence identifiers. For clean-room work follow
clean-room-rebuild when available. Only a checked behavior specification
crosses to a fresh builder, never the analyst's context or raw artifacts.

## Eligibility

1. [Route the actual deliverables](provider-task-routing.md#host-protocol).
   Keep role names out of `route.mjs` inputs. Preserve overrides, grants, deadlines,
   effort, model, transport, tool limits, current owners and the shared budget.
   A role grants no authority. For independent quality or security assessment use a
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
