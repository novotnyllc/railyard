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
    "Railyard routing and publishing:",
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
    "Reassess model/effort at dispatch/resume (references/worker-surfaces.md#model-discovery). Any eligible model decides/reviews. Keep selected models (references/agent-coordination.md).",
    ...(overridePath ? [`User override: ${overridePath}.`] : []),
    "Read [pivots/completion](references/task-titles.md#thread-settlement). Auto-settle eligible T3 tasks.",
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
    "T3 completion check (required before final reply, even for short checks):",
    "Only in a top-level T3 thread, read references/task-titles.md#thread-settlement from the trusted installed Railyard plugin root, assess the entire thread, and call t3_thread_read on the current thread (T3CODE_THREAD_ID) for fresh state.",
    "Keep open on PM ownership, incomplete/uncertain work, open PR/watch/background work, unresolved commitment, pending decision/suggestion, result needing attention, or explicit hold. Never bypass safety gates.",
    'If eligible and everything is verified, run `node --disable-warning=ExperimentalWarning scripts/t3-settle-check.mjs` from the trusted installed plugin root immediately before settling; only on a fresh `clear`, call `t3_thread_organize({action:"settle"})` once as the last tool call, omitting `threadId`.',
  ].join("\n") + "\n";
}

function drainStdin() {
  if (process.stdin.isTTY) return;
  // Drain and discard so writers do not get EPIPE; never collect or inspect prompt input.
  const timer = setTimeout(() => process.stdin.destroy(), 1000);
  timer.unref();
  process.stdin.on("error", () => {});
  process.stdin.on("end", () => clearTimeout(timer));
  process.stdin.on("close", () => clearTimeout(timer));
  process.stdin.resume();
}

if (process.argv.includes("--t3-completion-reminder")) {
  // Never read, log, or repeat prompt input for the prompt-time reminder.
  if (isT3Session() && !repoConfig().off) process.stdout.write(t3CompletionReminder());
  drainStdin();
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
