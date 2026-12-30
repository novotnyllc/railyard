// Ordinary launches stop here, before any repository, session or routing lookup.
const { readFileSync } = require("node:fs");
const marker = /^Railyard-Managed: v1; assignment=([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\r?\n|$)/;
const assignment = text => typeof text === "string" && marker.exec(text)?.[1];

async function main(event) {
  if (!event || typeof event !== "object") return;
  const { tool_name: name, tool_input: input, toolCall, cwd } = event;
  const agy = toolCall?.name === "invoke_subagent";
  // Codex flattens the collaboration namespace and tool name without a separator.
  const codex = /^(?:collaboration-optimize)?(?:spawn_agent|start_delegated_task)$/.test(name) ||
    (name === "Agent" && !input?.prompt && typeof input?.message === "string");
  const id = agy ? Array.isArray(toolCall.args?.Subagents) && toolCall.args.Subagents.some(s => assignment(s?.Prompt))
    : codex ? assignment(input?.message) : ["Agent", "Task"].includes(name) && assignment(input?.prompt);
  if (!id) return;
  const stage = agy ? event.hookEventName : event.hook_event_name;
  if (stage !== "PreToolUse" && stage !== "PostToolUse") return;
  try {
    if (cwd && require("./repo-config.js").repoConfig(cwd).off) return;
    if (!agy) {
      const { launchEvent } = await import("../skills/orchestrate/scripts/managed-worker.mjs");
      if (launchEvent(event, id, codex ? "codex" : "claude")) return;
    }
  } catch {}
  if (stage !== "PreToolUse") return;
  const reason = "Railyard could not match this launch to an unused assignment. Check the original dispatch and client session.";
  console.log(JSON.stringify(agy ? { decision: "deny", reason } : { hookSpecificOutput: {
    hookEventName: stage, permissionDecision: "deny", permissionDecisionReason: reason,
  } }));
}

try { main(JSON.parse(readFileSync(0, "utf8"))); } catch {}
