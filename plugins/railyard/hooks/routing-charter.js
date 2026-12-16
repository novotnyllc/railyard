#!/usr/bin/env node
// SessionStart prints the routing and publishing guide for the current repository.
const { repoConfig } = require("./repo-config.js");

const config = repoConfig();

const review = {
  full: "load the references/whole-candidate-review.md gate (full).",
  light: "apply the light policy in references/whole-candidate-review.md. Run checks, review the whole change independently before first publication and review affected behavior for routine repair pushes.",
  checks: "run the repository's checks; no review passes.",
}[config.review];
const lines = [
  "Railyard routing and publishing:",
  "Handle chat, questions and short standalone work directly without delegation. Use railyard:orchestrate for explicit Railyard requests, coordination, long or complex work and authorized delivery.",
  "On first prompt, follow-up or resume, check human-selected Persistent. Repair briefs per references/persistent.md, preserving cumulative limits.",
  "Coordinators delegate substantive work or report blockers. Assigned workers return evidence without redispatch or re-entry. Preserve scope, approvals, provider and destination limits.",
  "Planning and review grant no execution or publication authority. Offer `$railyard:orchestrate <plan-path>` in Codex chat and wait for execution intent.",
  "Apply railyard:deliver to authorized shipping through consumer verification. Respect holds and earlier stops.",
  "Before assigning or attempting publication, verify original user authority under references/publication-authority.md.",
  `Before every push, including direct CE/LFG, ${review}`,
  "Reassess model and effort at dispatch and resume. Require Astra 6.3 for model selection, brainstorming, planning and every review per references/agent-coordination.md.",
  "CE owns PR review settlement and CI watching per references/review-feedback-settlement.md.",
];

process.stdout.write(config.off
  ? "Railyard is off in this repository (railyard.off): the startup guide is disabled here.\n"
  : lines.join("\n") + "\n");
