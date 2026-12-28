#!/usr/bin/env node
// SessionStart prints the routing and publishing guide for the current repository.
const { statSync } = require("node:fs");
const path = require("node:path");
const { repoConfig } = require("./repo-config.js");

const config = repoConfig();

function routingOverride() {
  const explicit = process.env.RAILYARD_ROUTING_OVERRIDE || "";
  if (explicit && (/[\x00-\x1f\x7f]/.test(explicit) || explicit.trim() !== explicit || !path.isAbsolute(explicit))) {
    return null;
  }
  const home = process.env.HOME || process.env.USERPROFILE || "";
  const candidate = explicit || (home ? path.join(home, ".config", "railyard", "routing-override.md") : "");
  if (!candidate) return null;
  try {
    if (!statSync(candidate).isFile()) return null;
  } catch {
    return null;
  }
  return explicit ? "$RAILYARD_ROUTING_OVERRIDE" : "~/.config/railyard/routing-override.md";
}

const review = {
  full: "load the references/whole-candidate-review.md gate (full).",
  light: "apply light per references/whole-candidate-review.md. Independently review the whole change before first push and affected behavior for routine repairs.",
  checks: "run the repository's checks; no review passes.",
}[config.review];
const overridePath = routingOverride();
const lines = [
  "Railyard routing and publishing:",
  "Expand aliases via mapped files/roots/<skill>/SKILL.md. Links source-relative, references/ Railyard-relative.",
  "Handle questions/short tasks directly. railyard:recommend advises. railyard:orchestrate handles explicit Railyard requests, coordination, long/complex work and authorized delivery.",
  "Ponytail Ultra for planning/design/scope review (references/smallest-system.md), Full otherwise. Honor overrides/off.",
  "First prompt/follow-up/resume: human-selected Persistent, repair briefs (references/persistent.md, cumulative limits).",
  "Apply references/lead-relaunch.md#direct-review (Codex active-turn.mjs) before confirmation/delegation. Coordinators delegate natively in-harness, resume eligible owners, verify without duplication. Never self-launch outside references/worker-surfaces.md#harness-boundary. Ask only about user-dependent blockers.",
  "One owner implements, checks, repairs through feedback/CI. Batch reads. Report decisions/failures/completion/evidence once. Workers never re-enter. Preserve scope, approvals, data boundaries.",
  "Planning/review never authorize execution/publication. Offer client Orchestrate command/plan path, await execution intent.",
  "railyard:deliver ships through consumer verification. Honor holds/stops.",
  "Ready PRs only, never drafts.",
  "Run required and affected checks only.",
  `Before each push (including CE/LFG), ${review}`,
  "Reassess model/effort at dispatch/resume (references/worker-surfaces.md#model-discovery). Astra 6.3 defaults for decisions/reviews unless user-specified (references/agent-coordination.md).",
  ...(overridePath ? [`User override: ${overridePath}.`] : []),
  "Suggest /compact at milestones per references/quota-aware-execution.md#compaction. Keep watchers. CE only if user-requested/repository-required.",
];

process.stdout.write(config.off
  ? "Railyard is off in this repository (railyard.off): the startup guide is disabled here.\n"
  : lines.join("\n") + "\n");
