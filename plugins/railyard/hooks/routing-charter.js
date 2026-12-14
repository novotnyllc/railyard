#!/usr/bin/env node
// SessionStart prints the routing and publishing guide for the current repository.
const { repoConfig } = require("./repo-config.js");

const config = repoConfig();

const review = {
  full: "- Before every push, load Railyard's references/whole-candidate-review.md gate, including direct CE/LFG publishing calls.",
  light: "- Before every push, including direct CE/LFG publishing calls, apply the light policy in references/whole-candidate-review.md. Run repository checks, review the whole change independently before first publication, review affected behavior for routine repair pushes.",
  checks: "- Before every push, run the repository's checks; no review passes (railyard.review checks).",
}[config.review];
const lines = [
  "Railyard routing and publishing:",
  "- At first prompt, follow-up or resume check for human-selected Persistent. Before work, repair per references/persistent.md.",
  "- Start every request with railyard:orchestrate for questions, brainstorming, planning, reviews, fixes, single or multiple PRs, plain requests and named workflows.",
  "- Orchestrate coordinates only. Never execute substantive work inline. Assign even one local task to a worker. With no authorized delegation route, report the blocker.",
  "- Already assigned? Execute your stage and return evidence. Never re-enter Orchestrate or redispatch. Preserve scope, approvals, provider and destination limits.",
  "- Planning and review do not authorize implementation or publication. In Codex offer `$railyard:orchestrate <plan-path>` in chat and wait for execution intent.",
  "- Deliver ships authorized repository work. Implementation, fix, or open-PR requests include review, CI, confirmed merge, required release or deployment, and consumer verification. Honor approvals, holds and stops (local-only, PR-only, no merge).",
  "- Before assigning or attempting publication, verify original user authority under references/publication-authority.md.",
  review,
  "- Reassess model and effort every dispatch and resume. Default high for coordination, low for mechanical work, medium for routine implementation. Set checkpoints per references/quota-aware-execution.md. Balance via references/provider-task-routing.md.",
  "- Require Astra 6.3 for model selection, brainstorming, planning and all reviews, including adversarial passes. Choose high (bounded), xhigh (complex), max (hardest). references/agent-coordination.md",
  "- CE owns PR review settlement and CI watching. Apply references/review-feedback-settlement.md.",
];

process.stdout.write(config.off
  ? "Railyard is off in this repository (railyard.off): the startup guide is disabled here.\n"
  : lines.join("\n") + "\n");
