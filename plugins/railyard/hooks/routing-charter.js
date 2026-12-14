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
  "- Start every new request under Railyard with railyard:orchestrate, including questions, brainstorming, planning, reviews, fixes, and single or multiple PRs. Include plain requests and named workflows.",
  "- Orchestrate coordinates only. Assign even one local task to a worker. With no authorized delegation route, report the blocker. Never execute substantive work inline.",
  "- Already assigned as a worker? Execute the bounded stage and return evidence. Never re-enter Orchestrate or redispatch the assignment. Preserve scope, approvals, and provider and destination limits.",
  "- Planning and review do not authorize implementation or publication. In Codex, offer `$railyard:orchestrate <plan-path>` in chat and wait for execution intent.",
  "- Deliver ships authorized repository work. An implementation, fix, or open-PR request includes review, CI, confirmed merge, required release or deployment, and consumer verification. Honor approvals, holds, and stops such as local-only, PR-only, or no merge.",
  "- Before assigning or attempting publication, verify original user authority under references/publication-authority.md.",
  review,
  "- Set effort and checkpoints per references/quota-aware-execution.md. Validate Persistent. Astra 6.3 high for coordination, medium for routine implementation. Balance verified workers across threads per references/provider-task-routing.md.",
  "- Require Astra 6.3 for model selection, brainstorming, planning and all reviews, including adversarial passes. Choose high (bounded), xhigh (complex), max (hardest). references/agent-coordination.md",
  "- When CE coordinates a PR, it owns review settlement and CI watching. Give it references/review-feedback-settlement.md.",
];

process.stdout.write(config.off
  ? "Railyard is off in this repository (railyard.off): the startup guide is disabled here.\n"
  : lines.join("\n") + "\n");
