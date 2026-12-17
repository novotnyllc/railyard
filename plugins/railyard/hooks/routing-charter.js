#!/usr/bin/env node
// SessionStart prints the routing and publishing guide for the current repository.
const { repoConfig } = require("./repo-config.js");

const config = repoConfig();

const review = {
  full: "load the references/whole-candidate-review.md gate (full).",
  light: "apply light per references/whole-candidate-review.md. Run checks. Independently review the whole change before first push and affected behavior for routine repairs.",
  checks: "run the repository's checks; no review passes.",
}[config.review];
const lines = [
  "Railyard routing and publishing:",
  "Expand aliases. Use mapped files or <skill>/SKILL.md under roots. Resolve source-relative links, references/ from Railyard.",
  "Handle questions/short tasks directly. railyard:recommend advises. railyard:orchestrate handles explicit Railyard requests, coordination, long/complex work and authorized delivery.",
  "Trust documented behavior. Check results. Before unattended work, ask only about user-dependent blockers.",
  "First prompt/follow-up/resume: check human-selected Persistent. Repair briefs (references/persistent.md, cumulative limits).",
  "Coordinators delegate substantive work or report blockers. Workers return evidence without re-entry/reassignment. Preserve scope, approvals, provider and destination limits.",
  "Delegate natively within harness. Never self-launch. Explicit Blue reviews use OCX API.",
  "Planning/review authorize neither execution nor publication. Offer client Orchestrate command with plan path. Await execution intent.",
  "railyard:deliver handles authorized shipping through consumer verification. Honor holds/stops.",
  "Before assigning/attempting publication, verify original user authority under references/publication-authority.md.",
  `Before each push (including CE/LFG), ${review}`,
  "Models (references/worker-surfaces.md#model-discovery). Reassess model/effort at dispatch/resume. Astra 6.3 required for discretionary model selection, brainstorming/planning, default for reviews (references/agent-coordination.md).",
  "CE owns review settlement and CI per references/review-feedback-settlement.md.",
];

process.stdout.write(config.off
  ? "Railyard is off in this repository (railyard.off): the startup guide is disabled here.\n"
  : lines.join("\n") + "\n");
