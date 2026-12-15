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
  process.argv.includes("--claude")
    ? "- Start every request with railyard:orchestrate, including questions, plain requests and named workflows."
    : "- Handle chat, questions and short standalone tasks directly without Railyard or delegation. Use railyard:orchestrate for explicit Railyard requests, coordinated, long or complex work and authorized repository delivery.",
  "- In Railyard, check first prompt, follow-up or resume for human-selected Persistent and repair per references/persistent.md.",
  "- Orchestrate coordinates only. Assign substantive work to workers. Report blocked delegation.",
  "- Already assigned? Execute your stage and return evidence. Never re-enter Orchestrate or redispatch. Preserve scope, approvals, provider and destination limits.",
  "- Planning and review do not authorize implementation or publication. In Codex offer `$railyard:orchestrate <plan-path>` in chat and wait for execution intent.",
  "- Deliver only ships authorized repository work. Implementation, fix, or open-PR requests include review, CI, confirmed merge, required release or deployment, and consumer verification. Honor approvals, holds and stops (local-only, PR-only, no merge).",
  "- Before assigning or attempting publication, verify original user authority under references/publication-authority.md.",
  review,
  "- Reassess model and effort every dispatch and resume. Use high for coordination, low for mechanical, medium for routine work. Set checkpoints per references/quota-aware-execution.md. Balance via references/provider-task-routing.md.",
  "- Require Astra 6.3 for model selection, brainstorming, planning and all reviews, including adversarial passes. Choose high (bounded), xhigh (complex), max (hardest). references/agent-coordination.md",
  "- CE owns PR review settlement and CI watching. Apply references/review-feedback-settlement.md.",
];

process.stdout.write(config.off
  ? "Railyard is off in this repository (railyard.off): the startup guide is disabled here.\n"
  : lines.join("\n") + "\n");
