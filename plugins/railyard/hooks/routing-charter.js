#!/usr/bin/env node
// SessionStart prints the routing and publishing guide for the current repository.
const { statSync } = require("node:fs");
const path = require("node:path");
const { repoConfig } = require("./repo-config.js");

const MAX_INPUT = 1024 * 1024;

function parseObject(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

// Reads the client's JSON payload. Anything unusable counts as an empty payload.
async function hookInput() {
  if (process.stdin.isTTY) return { payload: {} };
  // A client that leaves stdin open must not hold the guide past the hook timeout.
  const timer = setTimeout(() => process.stdin.destroy(), 1000);
  let text = "";
  let bytes = 0;
  let oversized = false;
  try {
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) {
      // Keep draining so the writer does not get EPIPE.
      if (oversized) continue;
      text += chunk;
      bytes += Buffer.byteLength(chunk);
      oversized = bytes > MAX_INPUT;
      // A complete object ends the read, since clients may never close stdin.
      const payload = !oversized && chunk.trimEnd().endsWith("}") && parseObject(text);
      if (payload) return { payload };
    }
  } catch {} finally {
    clearTimeout(timer);
  }
  return oversized ? { payload: {}, oversizedPrefix: text } : { payload: {} };
}

function isAntigravity({ payload, oversizedPrefix }) {
  if (process.argv.includes("--antigravity")) return true;
  if (oversizedPrefix !== undefined) {
    // Claude Code and Codex set CLAUDE_PLUGIN_ROOT and send snake_case keys. Codex also sets PLUGIN_ROOT.
    if (process.env.CLAUDE_PLUGIN_ROOT || /"hook_event_name"\s*:\s*"/.test(oversizedPrefix)) return false;
    return Boolean(process.env.PLUGIN_ROOT)
      || /"(?:(?:hookEventName|conversationId)"\s*:\s*"|workspacePaths"\s*:\s*\[)/.test(oversizedPrefix);
  }
  return typeof payload.hookEventName === "string"
    || Array.isArray(payload.workspacePaths)
    || typeof payload.conversationId === "string";
}

function isPlainAbsolutePath(value) {
  return typeof value === "string" && !/[\x00-\x1f\x7f]/.test(value) && value.trim() === value && path.isAbsolute(value);
}

// Antigravity runs plugin hooks from the plugin root, so only its payload names the workspace.
function targetDirectory(payload) {
  const workspace = Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : undefined;
  for (const candidate of [payload.cwd, workspace]) {
    try {
      if (isPlainAbsolutePath(candidate) && statSync(candidate).isDirectory()) return candidate;
    } catch {}
  }
  return process.cwd();
}

function routingOverride() {
  const explicit = process.env.RAILYARD_ROUTING_OVERRIDE || "";
  if (explicit && !isPlainAbsolutePath(explicit)) return null;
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

const captainTeams = "T3-designated captains only. For work spanning multiple roles, ask the first assigned project thread to also list optional Railyard teams (installed skills/manage/scripts/team.mjs list) if available. Offer a fit once from names, purposes and saved choice. Adopt only on request. For routine work or opt-outs, delegate directly through T3 without lookup.";

function startupText(config) {
  if (config.off) return "Railyard is off in this repository (railyard.off): the startup guide is disabled here.\n";
  const review = {
    full: "load the references/whole-candidate-review.md gate (full).",
    light: "apply light per references/whole-candidate-review.md. Independently review the whole change before first push and affected behavior for routine repairs.",
    checks: "run the repository's checks; no review passes.",
  }[config.review];
  const merge = {
    manual: "PR merge (manual): for direct and delivered PRs, prevent auto-merge before publication, wait for required checks/automated reviews, resolve valid findings and await merge approval unless merge was explicitly requested.",
    auto: "PR merge (auto): for direct and delivered PRs, wait for required checks/automated reviews, resolve valid findings, then merge via repo process; honor holds/stops, branch protection and required human approvals.",
  }[config.merge];
  const overridePath = routingOverride();
  const lines = [
    ...(isT3Session() ? [captainTeams, "Railyard (except T3-designated captains):"] : ["Railyard routing and publishing:"]),
    "Expand aliases: mapped files/roots/<skill>/SKILL.md. Links source-relative, references/ Railyard-relative.",
    "Handle questions/short tasks directly. railyard:recommend advises. railyard:orchestrate handles explicit Railyard requests, coordination, long/complex work and authorized delivery.",
    "Ponytail Ultra for planning/design/scope review (references/smallest-system.md), Full otherwise. Honor overrides/off.",
    "First prompt/follow-up/resume: human-selected Persistent, [repair](references/persistent.md), cumulative limits.",
    "references/lead-relaunch.md#direct-review (Codex active-turn.mjs) before confirmation/delegation. Coordinators delegate natively in-harness, resume eligible owners, verify without duplication. Never self-launch outside references/worker-surfaces.md#harness-boundary. Ask only about user-dependent blockers.",
    "One owner implements, checks, repairs through feedback/CI. Batch reads. Report decisions/failures/completion/evidence once. Workers never re-enter. Preserve scope, approvals, data boundaries.",
    "T3: [Verify inline screenshots](references/visual-ui.md) before visual reports/cleanup.",
    "Planning/review never authorize execution/publication. Offer client Orchestrate command/plan path, await execution intent.",
    "railyard:deliver ships through consumer verification. Honor holds/stops.",
    "Ready PRs, never drafts.",
    merge,
    "Minimize tests/time. Preserve gates.",
    `Before each push (including CE/LFG), ${review}`,
    "Reassess model/effort at dispatch/resume (references/worker-surfaces.md#model-discovery). Automatic native workers require [dispatch+marker](references/agent-coordination.md#model-and-effort) from session cwd.",
    ...(overridePath ? [`User override: ${overridePath}.`] : []),
    "[Completion](references/task-titles.md#thread-settlement): auto-settle only finished standalone tasks.",
    "Suggest /compact at milestones per references/quota-aware-execution.md#compaction. Keep watchers. CE only if user-requested/repository-required.",
  ];
  return lines.join("\n") + "\n";
}

function isT3Session() {
  return Boolean((process.env.T3CODE_THREAD_ID || "").trim())
    || process.env.CODEX_INTERNAL_ORIGINATOR_OVERRIDE === "T3 Code"
    || Boolean((process.env.T3CODE_DESKTOP_HOST_SCOPE || "").trim());
}

function t3CompletionReminder() {
  return [
    "T3 completion check by role",
    "- Only if T3 host instructions designate you captain, follow those instructions exclusively. Use message_user and user_status_update. Delegate via delegate_task or t3_thread_send with scope, approvals, checks and Railyard references/t3.md#captain-assignments. No commands, files, browsing, native subagents, polling, waiting or settlement.",
    captainTeams,
    "  For discovery alone request that list in the intended repository and stop. Keep direct T3 work moving without teams or Manage. Hold missing or ambiguous requested teams.",
    "  For explicit team requests needing a preview, send one approved project thread your lead settings and orchestrator_capabilities for Manage's team.mjs captain preview. Preserve the PM. Save only on request. For authorized starts verify targets against T3 and delegate needed roles with self-contained briefs. Hold conflicts.",
    "- Assigned workers skip this check. Under a captain follow installed references/t3.md#captain-assignments. Require explicit publication authority, limit review fixes to two rounds, own PR watches and return evidence.",
    "- Only in a top-level T3 thread outside captain mode, this check is required before every final reply, even for short tasks. Apply installed Railyard references/task-titles.md#thread-settlement. Check every commitment and refresh only this thread with t3_thread_read using T3CODE_THREAD_ID.",
    "Before any guard check, decide whether the result finishes the whole purpose. Keep conversational Q&A, advice, coaching/preparation, exploration, working through difficulties and collaborative iteration open after an answer, draft or edit, even with no next step or pending tool/approval. Carry that purpose across pivots and compaction until the user ends or transfers it. Never ask for closure.",
    "Only fully verified bounded tasks qualify without confirmation, including standalone objective checks phrased as questions, implementation or delivery. Concluded discussion need not veto later standalone work. A fresh `clear` only rules out local holds.",
    "Leave it open for PM ownership, unfinished work, pending decisions, open PRs, watches, Never, other holds or uncertainty.",
    'If eligible and fully verified, run `node --disable-warning=ExperimentalWarning scripts/t3-settle-check.mjs` from the trusted installed Railyard root. Only on a fresh `clear`, immediately call `t3_thread_organize({action:"settle"})` once as the last tool call, omitting `threadId`.',
  ].join("\n") + "\n";
}

function drainStdin() {
  if (process.stdin.isTTY) return;
  // Discard large prompts to avoid EPIPE. Some clients leave the pipe open.
  setTimeout(() => process.stdin.destroy(), 1000).unref();
  process.stdin.once("error", () => {});
  process.stdin.resume();
}

if (process.argv.includes("--t3-completion-reminder")) {
  // Synchronous Git lookups can outlast the drain timeout.
  const remind = isT3Session() && !repoConfig().off;
  drainStdin();
  if (remind) process.stdout.write(t3CompletionReminder());
} else {
  hookInput().then((input) => {
    if (!isAntigravity(input)) {
      process.stdout.write(startupText(repoConfig()));
      return;
    }
    // The workspace is unknown, so the guide could contradict its railyard.off.
    if (input.oversizedPrefix !== undefined) {
      process.stdout.write("{}\n");
      return;
    }
    const text = startupText(repoConfig(targetDirectory(input.payload)));
    // Antigravity parses stdout as strict protojson, which rejects unknown keys.
    process.stdout.write(JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: text.trimEnd() } }] }) + "\n");
  });
}
