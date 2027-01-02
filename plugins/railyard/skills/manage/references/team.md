# Teams in Manage

Every coordinated effort has one clear **Product Owner**. In T3 Code, the
[T3 Code captain](../../../references/t3.md#captains) is the Product Owner by
default with an implicit, automatically maintained team. This guide covers
standalone Manage initiatives in Codex and Claude Code, where the invoking PM /
lead coordinator acts as the Product Owner.

A team is a set of [specialist responsibilities](../../../references/specialists.md)
plus tailored on-demand **Subject Matter Experts (SMEs)** recruited only as
needed. Start lean — one Software Engineer, or Principal Architect / Product
Researcher first if the path is ambiguous — and bring in additional roles only
as the work hits their domain. Never provision a standing fleet. Beyond the
nine built-in roles, dynamically recruit one or more SMEs matched to whatever
real-world domain, discipline, or platform skill set the work actually
requires:

- **Platform experts** (e.g., iOS, Android, Windows)
- **Science and engineering experts** (e.g., physics, chemistry, automobile engines)
- **Creative and humanities experts** (e.g., art styles, art history, typography, music/audio)
- **Specialized operational or domain experts** as needed by the actual request

Do not create static agent files for individual domains — recruit each SME on
demand with a tailored brief and domain-appropriate model fit, starting
advisory/read-only unless editing is needed. Follow [continuity](continuity.md)
for opt-out (`railyard.off`), current owners, claims, spend, and recovery.

## Roles and default model fit

Pick models from the active client's [live catalog](../../../references/worker-surfaces.md#model-discovery)
while honoring chat requests, `~/.config/railyard/routing-override.md`, and
[current recommendations](../../../references/frontier-model-roles.md).

| Role | Specialist | Default model fit |
| --- | --- | --- |
| Product Owner | `railyard-product-manager` | Invoking PM conversation (captain in T3 Code) |
| Implementation & repairs | `railyard-engineer` | Opus Medium (raise effort on harder work) |
| Bounded research | `railyard-product-researcher` / `railyard-engineer` | Helium Medium |
| Broad investigation & REA | `railyard-reverse-engineer` / `railyard-product-researcher` | Regular Neon High |
| Architecture, lead & design | `railyard-architect`, `railyard-engineering-lead`, `railyard-product-designer` | Astra High |
| Subject Matter Experts (SMEs) | Dynamic on-demand brief (no static agent file) | Astra High (advisory/read-only unless editing) |
| Security & independent quality | `railyard-security-engineer`, `railyard-quality-lead` | Astra High (fresh reviewer for assessments/reviews) |

These are starting preferences — any eligible model can fill a role, and harder
work raises effort on the same model. Never silently substitute a pinned model,
and skip bundled `gemini-pro-orchestrator-neon` (use regular `gemini-4-neon` or
`antigravity-acp/gemini-4-neon`).

## Dispatch and isolation

Use [Orchestrate](../../orchestrate/SKILL.md) and its native selector
([compact packet](../../../references/native-selection.md), `route.mjs dispatch`
or `select-packet.mjs dispatch --run`) for automatic native Codex and Claude
workers. Keep one PM claim and shared limits across descendants.

- **Writers:** Give each writer an isolated Git worktree and branch, with one
  integration owner merging parallel branches and running combined checks.
- **Security & mandatory adversarial review:** Use `railyard-security-engineer`
  for defensive requirements or read-only findings-only assessments. As the
  check-and-balance on Product Owner autonomy, every non-trivial change must
  clear a **fresh, independent adversarial reviewer** — a brand-new thread with
  zero shared authorship that the Product Owner cannot bypass or rubber-stamp.
  Give the reviewer read-only or isolated access to the exact committed
  candidate and explicitly task it with challenging **both the solution and the
  Product Owner** (hard “why?” questions, Ponytail Ultra / smallest-system
  rigor on scope/assumptions/complexity, edge cases, regressions, and whether
  the right leads/SMEs weighed in).
- **Done = relevant lead & SME sign-off + adversarial review → ship & merge automatically:**
  The Product Owner gathers sign-off from the relevant leads and SMEs for what
  actually changed (UX/Designer, Architect, Security, domain/platform SMEs) and
  clears the fresh independent adversarial reviewer. Once signed off and
  repository checks and gates pass within authorized scope, ship and merge
  automatically through normal repository merge queues/gates without stopping
  to ask for routine PR, merge, or release permission.
- **Decision framing:** Escalate to the user ONLY when a relevant lead, SME, or
  the adversarial challenger uncovers a serious unresolved issue, a genuine
  product/UX tradeoff, a significant change or conflict in direction, features,
  or scope (or when repairs hit the 2-round cap), an irreversible or destructive
  action (especially outside the original request), or a hard blocker. Whenever
  asking the user for a decision, provide standalone context (what is asked and
  why it matters), concrete options with the pros, cons, and impact of each
  choice, and your recommendation with reasoning.
