import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const astra = "gpt-6.3-astra", neon = "gemini-4-neon", opus = "claude-opus-5-6";
const bundled = "gemini-pro-orchestrator-neon";
const base = "a".repeat(40), workspace = "b".repeat(64);
const now = Math.floor(Date.now() / 1000);
const features = { appOwnedSubagents: true, asyncPolling: true, cancellation: true,
  threadManagement: true, incrementalThreadRead: true };
function provider(providerInstanceId, driverKind, id, key) {
  return { providerInstanceId, driverKind, canRunChildTask: true, canRunCrossProviderChildTask: true,
    constraints: [], models: [{ id, options: [{ id: key, values: ["medium", "high"], default: "medium" }] }] };
}
function capabilities() {
  const claude = provider("vendor", "claudeAgent", opus, "effort");
  claude.models[0].options.push({ id: "ultracode", values: [false, true] });
  const codex = provider("main", "codex", astra, "reasoningEffort");
  codex.omittedModels = 2;
  codex.models[0].options.push({ id: "serviceTier", values: ["default", "priority"] });
  const ag = provider("direct", "antigravity", neon, "thought_level");
  ag.models.push({ ...ag.models[0], id: bundled });
  return { features, inheritedProviderInstanceId: "main", parentThreadId: "parent",
    runtimeMode: "full-access", interactionMode: "default", providers: [codex, claude, ag] };
}
function packet(instance = "direct", id = "design-1") {
  const grant = { permission: "project", transport: "t3", host: "here", projectId: "app", scope: "module",
    providerInstanceIds: ["main", "vendor", "direct"], billing: "included", data: ["public"],
    tools: [], endpoints: ["local"], effects: [] };
  const t3 = { environmentId: "here", projectId: "app", workspace, base, revision: "r1", checkedAt: now,
    capabilities: capabilities(), requests: [{ id, attempt: "first", permission: "project", isolation: "shared",
      providerInstanceId: instance, purpose: "reply" }] };
  return { client: "codex", batch: "batch", tasks: [{ id, outputs: ["code"], checks: ["look"],
    dependencies: [], effects: [], scope: "module", tools: [], data: "public", endpoint: "local" }],
    host: { revision: "r1", session: "parent", sources: [], routes: [], checked: true, grants: [grant], t3 } };
}

const options = { now, adaptive: { jobs: { held: () => false, estimate: () => undefined, jobs: [] } }, snapshot: { mode: () => "balanced", windows: () => ({}) }, lookup: () => undefined };

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "setup-t3-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { HOME: dir, PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", RAILYARD_ROUTING_HOME: join(dir, "routing") };
  const call = (command, args, input) => execFileSync(command, args, { cwd: dir, env, input, stdio: "pipe", encoding: "utf8" });
  call("git", ["init", "-q"]);
  const config = join(import.meta.dirname, "../../../config/scripts/config.mjs");
  const team = join(import.meta.dirname, "../../../manage/scripts/team.mjs");
  const project = (command, body) => JSON.parse(call(process.execPath, [config, "team", command], JSON.stringify(body)));
  const preview = (body, command = "preview") => JSON.parse(call(process.execPath, [team, command], JSON.stringify(body)));
  return { dir, env, project, preview, call };
}

export { astra, neon, opus, bundled, base, workspace, now, features, capabilities, packet, options, setup };
