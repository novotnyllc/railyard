import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { updateAttempt } from "../../manage/scripts/t3-attempt.mjs";
import { test } from "node:test";
import { route, selectBatch } from "./route.mjs";
import { runPacket } from "./select-packet.mjs";
import { runTeam } from "../../manage/scripts/team.mjs";
import { approve } from "./test/host-record.mjs";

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
const decide = (p, extra) => selectBatch(p, { ...options, ...extra }).decisions?.[0];
const first = result => result.decisions?.[0] ?? result;

test("T3 uses actual provider option keys and a stable request for one reply-only attempt", async () => {
  const p = packet();
  const d = first(await runPacket(p, "select", options));
  assert.equal(d.action, "assign", JSON.stringify(d));
  assert.equal(d.tool, "delegate_task");
  assert.deepEqual(d.args.target, { driverKind: "antigravity", environmentId: "here", projectId: "app",
    providerInstanceId: "direct", model: neon, options: { thought_level: "medium" } });
  assert.equal(d.args.role, "implementation");
  assert.equal(d.args.runtimeMode, "inherit");
  assert.equal(d.args.task, undefined);
  assert.equal(d.args.sandbox, undefined);
  assert.equal(d.args.clientRequestId, decide(p).args.clientRequestId);
  p.host.t3.requests[0].attempt = "second";
  assert.notEqual(d.args.clientRequestId, decide(p).args.clientRequestId);
  assert.deepEqual(decide(packet("vendor")).args.target.options, { effort: "medium", ultracode: false });
  assert.equal(decide(packet("main")).action, "blocked");
});

function choice(p, pin) {
  const { id } = p.tasks[0];
  p.constraints = [{ id, source: { id, ref: "director" }, pin }];
  return p;
}

test("live catalog supports team previews, modes and scope while keeping provider and instance separate", async () => {
  const setup = await runTeam({ nonGit: true, models: capabilities() });
  assert.equal(setup.roles.find(r => r.role === "engineer").effective.model, opus);
  for (const lead of [{ model: neon, effort: "high" }, { model: astra, effort: "medium" }]) {
    const p = packet();
    p.host.t3.requests[0].providerInstanceId = undefined;
    const input = { nonGit: true, lead, packet: p, assignments: [{ id: "design-1", role: "engineer" }] };
    const unpinned = first(await runTeam(input, "preview", options));
    assert.equal(unpinned.model, opus);
    assert.equal(unpinned.args, undefined);
    const exact = choice(p, { model: neon, effort: "high" });
    const preview = first(await runPacket(exact, "select", { ...options, preview: true }));
    assert.deepEqual([preview.model, preview.effort, preview.args, preview.launch, preview.handoff],
      [neon, "high", undefined, undefined, undefined]);
    assert.equal(first(await runTeam(input, "select", options)).model, opus);
    const host = { ...options, resolveChoice: approve({ id: "design-1", ref: "director", pin: { model: neon, effort: "high" } }) };
    const result = await runTeam({ ...input, packet: exact }, "select", host);
    assert.equal(result.decisions[0].args.target.options.thought_level, "high");
    assert.equal(result.assignments[0].modes.persistentStatus, "unsupported-launcher");
    assert.equal(result.assignments[0].modes.ultracodeStatus, "excluded");
    input.assignments[0].modes = { ultracode: "required" };
    assert.equal(first(await runTeam(input, "select", host)).reason, "ultracode-unverified");
  }
  const p = packet("main");
  p.host.t3.capabilities.providers[0].models[0].id = "anthropic/" + opus;
  const selected = decide(choice(p, { provider: "anthropic" }), { authorizeT3: () => true,
    resolveChoice: approve({ id: p.tasks[0].id, ref: "director", pin: { provider: "anthropic" } }) });
  assert.equal(selected.provider, "anthropic");
  assert.equal(selected.args.target.providerInstanceId, "main");
  assert.equal(selected.args.target.driverKind, "codex");
  assert.deepEqual(selected.args.target.options, { reasoningEffort: "medium" });
  p.host.grants[0].provider = "openai";
  assert.equal(decide(p, { authorizeT3: () => true }).action, "blocked");
});

test("missing, stale, disputed or unapproved routes hold without weakening an explicit pin", () => {
  const approved = pin => ({ resolveChoice: approve({ id: "design-1", ref: "director", pin }) });
  for (const change of [
    (t, c, p) => { p.models[0].options = []; },
    (t, c, p) => { p.models[0].options[0].id = "reasoningEffort"; },
    (t, c, p) => { p.models[0].options[0].values = ["medium"]; },
    (t, c, p) => { p.models[0].alias = true; },
    (t, c, p) => { p.models[0].id = bundled; },
    (t, c, p) => { p.models[0].id = "other/gemini-4-neon"; },
    (t, c, p) => { p.models[0].provider = "different"; },
    (t, c, p) => { p.canRunCrossProviderChildTask = false; },
    (t, c, p) => { p.canRunChildTask = false; },
    (t, c, p) => { p.constraints = ["unknown"]; },
    (t, c, p) => { c.providers.push({ ...p }); },
    (t, c, p) => { p.models.push({ ...p.models[0] }); },
    (t, c) => { c.features = { ...features, cancellation: false }; },
    (t, c) => { c.parentThreadId = "someone-else"; },
    t => { t.checkedAt -= 3600; }, t => { t.revision = "old"; }, t => { t.environmentId = "other"; },
    t => { t.projectId = "other"; }, t => { t.requests[0].runtimeMode = "full-access"; },
    t => { t.requests[0].task = "must not leak"; }, t => { t.requests[0].isolation = "worktree"; },
  ]) {
    const p = choice(packet(), { effort: "high" });
    const t = p.host.t3, c = t.capabilities;
    change(t, c, c.providers[2]);
    assert.equal(decide(p, approved({ effort: "high" }))?.action, "blocked", String(change));
  }
  for (const pin of [{ model: bundled }, { model: "neon" }, { transport: "responses" }, { provider: "direct" }]) {
    assert.equal(decide(choice(packet(), pin), approved(pin)).action, "blocked");
  }
});

test("advance proof cannot come from a packet, an approval mode or an authorization for another setting", () => {
  const p = choice(packet("main"), { effort: "high" });
  const task = p.tasks[0];
  const resolveChoice = approve({ id: task.id, ref: "director", pin: { effort: "high" } });
  task.outputs = ["finding"];
  p.host.t3.requests[0].purpose = "work";
  p.host.t3.capabilities.runtimeMode = "approval-required";
  assert.equal(decide(p, { resolveChoice }).action, "blocked");
  p.host.t3.authorizeT3 = true;
  assert.equal(decide(p, { resolveChoice }).action, "blocked");
  delete p.host.t3.authorizeT3;
  const trusted = { resolveChoice, authorizeT3: proof => proof.review && proof.task.id === task.id && proof.effort === "high" &&
    proof.binding.runtimeMode === "approval-required" && proof.binding.providerInstanceId === "main" };
  const d = decide(p, trusted);
  assert.equal(d.args.role, "review");
  assert.equal(d.model, astra);
  assert.equal(d.effort, "high");
  task.outputs = ["code"];
  task.effects = ["write"];
  p.host.grants[0].effects = ["write"];
  assert.equal(decide(p, trusted).action, "blocked");
  assert.equal(decide(p, { resolveChoice }).action, "blocked");
  assert.equal(decide(p, { resolveChoice, authorizeT3: () => true }).action, "assign");
});

const parentCommand = "command%3Amcp%3A00000000-0000-4000-8000-000000000000%3Adelegate-task%3A" + "9".repeat(64);
const child = "thread:delegated-task:" + parentCommand;
const item = "message:agent:" + parentCommand;
const taskId = generation => "node:delegated-task:" + (generation === 1 ? parentCommand :
  "command%3Amcp%3A00000000-0000-4000-8000-000000000000%3Athread-send%3A" + "8".repeat(64));
const receipt = (decision, generation = 1) => ({ origin: "runtime", id: decision.ids[0], attempt: decision.attempt,
  clientRequestId: decision.args.clientRequestId, taskId: taskId(generation), worker: child,
  runId: "run:thread:" + encodeURIComponent(child) + ":ordinal:" + generation });
function observation(identity, choice = "neon") {
  const { worker, runId, taskId } = identity;
  const direct = choice === "neon";
  const providerInstanceId = direct ? "direct" : "vendor", model = direct ? neon : opus;
  const executedModel = direct ? "gemini-4-neon-medium" : opus;
  const status = { childThreadId: worker, childRunId: runId, taskId, model, providerInstanceId, executedModel,
    hasPendingQuestion: false, hasPendingChildRuns: false, status: "completed", latestTerminalRunId: runId,
    latestTerminalStatus: "completed", workState: "result_available", summary: "final" };
  const thread = { threadId: worker, parentThreadId: "parent", projectId: "app", providerInstanceId, model,
    latestRunId: runId, runtimeMode: "full-access", interactionMode: "default", relationshipToParent: "subagent",
    worktreePath: null, settled: true, pendingBackgroundTasks: [], pendingQuestionRequestIds: [], pendingRequestCount: 0 };
  const message = { type: "assistant_message", runId, createdBy: "agent", creationSource: "provider" };
  return { ...identity, revision: "r1", driverKind: direct ? "antigravity" : "claudeAgent",
    provider: direct ? "antigravity" : "anthropic", environmentId: "here", permission: "project", base, workspace,
    isolation: "shared", status, read: { thread, recentRuns: [{ runId, status: "completed", model, providerInstanceId, executedModel }],
      items: [{ ...message, position: 8, itemId: item, text: "final" }, { ...message, position: 2, itemId: "progress", text: "wait" }] } };
}

test("only independent per-run evidence verifies a T3 route and delivered result", async () => {
  const decision = decide(packet());
  const observed = receipt(decision);
  const spec = { decision, worker: observed.worker, revision: "r1", observed };
  const verify = actual => runPacket(spec, "verify", { observeLaunch: () => actual });
  assert.equal((await runPacket(spec, "verify")).action, "hold");
  const fresh = observation(observed);
  const result = await verify(fresh);
  assert.equal(result.action, "verified", JSON.stringify(result));
  assert.equal(result.result.itemId, item);
  assert.ok(!JSON.stringify(result).includes("final"));
  for (const change of [
    a => { a.revision = "r2"; }, a => { a.id = "wrong"; }, a => { a.taskId = "other"; },
    a => { a.attempt = "earlier"; }, a => { a.clientRequestId = "other"; }, a => { a.permission = "wrong"; },
    a => { a.driverKind = "other"; }, a => { a.provider = "other"; }, a => { a.environmentId = "moved"; },
    a => { a.base = "c".repeat(40); }, a => { a.workspace = "c".repeat(64); }, a => { a.isolation = "worktree"; },
    a => { a.read.thread.parentThreadId = "other"; }, a => { a.read.thread.runtimeMode = "auto"; },
    a => { a.read.thread.projectId = "other"; }, a => { a.read.thread.worktreePath = "/elsewhere"; },
    a => { a.read.thread.settled = false; }, a => { a.read.thread.pendingBackgroundTasks = [{ taskId: "x" }]; },
    a => { a.read.recentRuns[0].providerInstanceId = "other"; }, a => { a.read.recentRuns[0].runId = "other"; },
    a => { a.status.executedModel = "gemini-4-neon-high"; }, a => { a.status.childRunId = "other"; },
    a => { a.status.hasPendingChildRuns = true; }, a => { a.status.pendingApproval = {}; },
    a => { a.status.summary = "earlier"; }, a => { a.read.items[0].nextTextOffset = 500; },
    a => { a.read.items[0].textTruncated = true; }, a => { a.read.items[0].visibility = "inherited"; },
    a => { a.read.items[0].createdBy = "user"; }, a => { a.read.items[0].runId = "earlier"; },
    a => { a.read.recentRuns[0].executedModel = a.status.executedModel = null; },
    a => { a.read.recentRuns[0].executedModel = a.status.executedModel = bundled; },
  ]) {
    const wrong = observation(observed);
    change(wrong);
    assert.equal((await verify(wrong)).action, "hold", String(change));
  }
  const restored = observation(observed);
  restored.status.summary = null;
  assert.equal((await verify(restored)).reason, "recover-terminal-message");
  restored.terminalItemId = "progress";
  assert.equal((await verify(restored)).reason, "recover-terminal-message");
  restored.terminalItemId = item;
  assert.deepEqual(await verify(restored), result);
});

test("Claude requested effort and options do not prove applied settings", async () => {
  const decision = decide(packet("vendor"));
  const identity = receipt(decision);
  const proof = observation(identity, "claude");
  const verify = () => route({ decision, worker: identity.worker, revision: "r1", receipt: identity },
    "verify", { observeLaunch: () => proof });
  proof.status.options = [{ id: "effort", value: "medium" }];
  assert.equal((await verify()).reason, "runtime-unverified");
  proof.effectiveEffort = "medium";
  assert.equal((await verify()).action, "verified");
  proof.status.executedModel = "opus";
  assert.equal((await verify()).action, "hold");
});

function checkpoint(t, limits = { parallel: 2, starts: 3 }) {
  const dir = mkdtempSync(join(tmpdir(), "test-t3-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { HOME: dir, PATH: process.env.PATH, RAILYARD_ROUTING_HOME: join(dir, "routing") };
  const script = name => join(import.meta.dirname, "../../manage/scripts", name + ".mjs");
  const call = (name, args, input) => execFileSync(process.execPath, [script(name), ...args],
    { env, input, cwd: dir, encoding: "utf8", stdio: "pipe" });
  const initial = call("checkpoint", ["init", "doc", "lead", "--dir", dir], "# Product goals\nKeep me.\n");
  const header = { parentThreadId: "parent", revision: initial.split("\n")[0].slice(10),
    owner: initial.split("\n")[1].slice(7), slug: "doc", dir };
  const body = () => readFileSync(join(dir, "doc.md"), "utf8");
  const log = () => JSON.parse(body().split("\n## T3 assignments\n")[1]).records;
  const action = async (command, extra, opts = {}) => {
    const input = { ...header, ...extra };
    const result = opts.cli ? JSON.parse(call("t3-attempt", [command], JSON.stringify(input))) :
      await updateAttempt(command, input, { ...options, ...opts });
    header.revision = result.revision;
    return result;
  };
  const reserve = (p, opts, extra) => action("reserve", { id: p.tasks[0].id,
    team: { nonGit: true, packet: p, assignments: [{ id: p.tasks[0].id, role: "engineer" }] },
    definition: { name: "engineer", version: "1.0.0", evidence: "checked-role" }, limits,
    other: { active: 0, starts: 0 }, ...extra }, opts);
  return { action, reserve, log, header, body };
}
test("T3 verifies specialist definitions and isolates security assessments", async t => {
  for (const [role, name, output, expected] of [
    ["designer", "product-designer", "design", "design"],
    ["security", "security-engineer", "finding", "review"],
    ...["reverse-engineer", "engineer", "product-researcher"].map(n => ["investigation", n, "comparison", "research"]),
  ]) {
    const { reserve, log } = checkpoint(t);
    const p = packet("main"), [task] = p.tasks, [request] = p.host.t3.requests;
    const team = { nonGit: true, packet: p, assignments: [{ id: task.id, role }] };
    const definition = { name, version: "1.0.0", evidence: "checked-role" };
    const opts = { authorizeT3: proof => proof.review === (expected === "review") };
    task.outputs = [output];
    request.purpose = "work";
    if (expected === "review") {
      await assert.rejects(reserve(p, opts, { team, definition }), /review-isolation/);
      request.isolation = "worktree";
    }
    await assert.rejects(reserve(p, opts, { team, definition: { ...definition, name: "architect" } }), /check-role/);
    const d = await reserve(p, opts, { team, definition });
    assert.equal(d.args.role, expected);
    assert.equal(log()[0].definition.name, name);
  }
});

test("T3 keeps the reverse engineer out of implementation while preserving general investigations", async t => {
  const { reserve, log } = checkpoint(t);
  const p = packet("main"), [task] = p.tasks;
  const team = { nonGit: true, packet: p, assignments: [{ id: task.id, role: "investigation" }] };
  const definition = { name: "reverse-engineer", version: "1.0.0", evidence: "checked-role" };
  p.host.t3.requests[0].purpose = "work";
  const opts = { authorizeT3: () => true };
  await assert.rejects(reserve(p, opts, { team, definition }), /analyst-scope/);
  task.outputs = ["comparison", "repair"];
  await assert.rejects(reserve(p, opts, { team, definition }), /analyst-scope/);
  task.outputs = ["diagnosis"];
  delete task.effects;
  p.defaults = { effects: ["write"] };
  await assert.rejects(reserve(p, opts, { team, definition }), /analyst-scope/);
  task.outputs = ["code"];
  task.effects = [];
  definition.name = "engineer";
  assert.equal((await reserve(p, opts, { team, definition })).args.role, "implementation");
  assert.equal(log().length, 1);
});

function startOf(r, reused = false) {
  const { clientRequestId, worker, taskId, runId } = r;
  const response = reused ? { threadId: worker, runId, taskId, delivery: "started" } :
    { childThreadId: worker, childRunId: runId, taskId };
  return { clientRequestId, response };
}

test("real Manage checkpoint handles lost responses, restart, consumed results and overlapping claims", async t => {
  const { reserve, action, log, body, header } = checkpoint(t, { parallel: 1, starts: 1 });
  const p = packet(), r = receipt(decide(p));
  const cli = { cli: true };
  p.host.t3.checkedAt = Math.floor(Date.now() / 1000);
  const old = { ...header };
  const d = await reserve(p, cli);
  assert.equal(d.args.clientRequestId, r.clientRequestId);
  await assert.rejects(reserve(p, {}, old), /claim-conflict/);
  await assert.rejects(reserve(p), /capacity/);
  assert.equal(log()[0].phase, "reserved");
  await action("start", { clientRequestId: r.clientRequestId, response: { taskId: r.taskId } }, cli);
  await action("start", startOf(r), cli);
  const o = observation(r);
  o.status.summary = null;
  const event = { clientRequestId: r.clientRequestId, observation: o };
  assert.equal((await action("observe", event, cli)).reason, "recover-terminal-message");
  o.terminalItemId = item;
  const recovered = await action("observe", event, cli);
  assert.equal(recovered.action, "recovered");
  assert.equal(recovered.verified, false);
  assert.equal(recovered.observed.effort, "medium");
  const before = body();
  assert.equal((await action("observe", event, cli)).action, "duplicate");
  assert.equal(body(), before);
  assert.match(body(), /Keep me/);
  assert.doesNotMatch(body(), /final|assistant_message|progress/);
  await assert.rejects(reserve(packet("direct", "next")), /capacity/);
  assert.equal(log().length, 1);
});

test("reuse requires the same eligible idle specialist and a fresh task/run, late A cannot settle B", async t => {
  const { reserve, action, log } = checkpoint(t);
  const p = packet(), d = decide(p), r = receipt(d);
  const o = observation(r);
  const opts = { observeLaunch: () => o };
  await reserve(p);
  await action("start", startOf(r));
  const event = { clientRequestId: r.clientRequestId, observation: o };
  assert.equal((await action("observe", event, opts)).verified, true);
  const b = packet("direct", "repair");
  b.constraints = [{ id: "repair", owner: { worker: r.worker, verified: true, route: d.route, effort: d.effort } }];
  b.tasks[0].outputs = ["repair"];
  assert.equal(decide(b).action, "blocked");
  assert.equal(decide(b, opts).action, "blocked");
  await assert.rejects(reserve(b, opts), /recheck-owner/);
  o.contextSuitable = true;
  for (const key of ["readOnly", "archived"]) {
    o.read.thread[key] = true;
    await assert.rejects(reserve(b, opts), /recheck-owner/);
    delete o.read.thread[key];
  }
  b.host.t3.base = "e".repeat(40);
  await assert.rejects(reserve(b, opts), /release-owner/);
  b.host.t3.base = base;
  await assert.rejects(reserve(b, opts, { definition: { name: "engineer", version: "2.0.0", evidence: "other" } }), /recheck-owner/);
  const continuation = await reserve(b, opts);
  assert.equal(continuation.tool, "t3_thread_send");
  assert.equal(continuation.args.threadId, r.worker);
  const continued = first(await runPacket(b, "select", { ...options, ...opts }));
  assert.equal(continued.proof, "observe-after");
  assert.equal(continued.args.threadId, child);
  const next = receipt(decide(b, opts), 2);
  assert.notEqual(r.clientRequestId, next.clientRequestId);
  assert.equal(continuation.args.clientRequestId, next.clientRequestId);
  for (const bad of [{ taskId: r.taskId }, { runId: r.runId }, { delivery: "steered" }, { delivery: "queued" }]) {
    const reply = startOf(next, true);
    Object.assign(reply.response, bad);
    await assert.rejects(action("start", reply), /reconcile-dispatch/);
  }
  await action("start", startOf(next, true));
  assert.equal((await action("observe", event, opts)).action, "duplicate");
  assert.equal((await action("observe", { ...event, clientRequestId: next.clientRequestId })).reason, "reconnect-by-id");
  await assert.rejects(action("cancel", { ...event, read: o.read }), /reconcile-cancellation/);
  assert.equal(log()[1].phase, "started");
  const obs2 = observation(next);
  const current = { clientRequestId: next.clientRequestId, observation: obs2 };
  assert.equal((await action("observe", current, { observeLaunch: () => obs2 })).verified, true);
  assert.equal((await action("observe", current)).action, "duplicate");
  assert.equal(log().length, 2);
});

test("cancel only current task and hold all writers through approvals, descendants and release", async t => {
  const { reserve, action, log } = checkpoint(t);
  const p = packet();
  p.host.t3.requests[0].purpose = "work";
  p.tasks[0].effects = p.host.grants[0].effects = ["write"];
  const opts = { authorizeT3: () => true };
  const r = receipt(decide(p, opts));
  await reserve(p, opts);
  await action("start", startOf(r));
  const o = observation(r);
  const event = { clientRequestId: r.clientRequestId, observation: o };
  o.status.pendingApproval = { requestId: "approval" };
  assert.equal((await action("observe", event)).reason, "waiting");
  o.status.pendingApproval = null;
  const cancel = { clientRequestId: r.clientRequestId, read: o.read };
  await assert.rejects(action("cancel", cancel), /reconcile-cancellation/);
  o.read.thread.activeRunId = r.runId;
  const stop = await action("cancel", cancel);
  assert.equal(stop.args.taskId, r.taskId);
  await assert.rejects(action("cancel", cancel), /reconcile-cancellation/);
  o.read.thread.activeRunId = null;
  o.status.hasPendingChildRuns = true;
  assert.equal((await action("observe", event)).reason, "unsettled");
  o.status.hasPendingChildRuns = false;
  assert.equal((await action("observe", event)).action, "late");
  p.host.t3.requests[0].attempt = "second";
  await assert.rejects(reserve(p, opts), /reconcile-writer/);
  await action("release", { clientRequestId: r.clientRequestId, evidence: "released" });
  await reserve(p, opts);
  assert.equal(log().length, 2);
});

test("a successor thread takes over the record only after every attempt and writer is settled", async t => {
  const { reserve, action, log, header, body } = checkpoint(t);
  const rebind = (extra, opts) => action("rebind-parent", { newParentThreadId: "successor", ...extra }, opts);
  await assert.rejects(rebind(), /reconcile-checkpoint/);
  const p = packet();
  p.host.t3.requests[0].purpose = "work";
  p.tasks[0].effects = p.host.grants[0].effects = ["write"];
  const opts = { authorizeT3: () => true };
  const r = receipt(decide(p, opts));
  await reserve(p, opts);
  await assert.rejects(rebind(), /reconcile-attempt/);
  await action("start", startOf(r));
  await assert.rejects(rebind(), /reconcile-attempt/);
  const o = observation(r);
  await action("observe", { clientRequestId: r.clientRequestId, observation: o });
  await assert.rejects(rebind(), /reconcile-writer/);
  await action("release", { clientRequestId: r.clientRequestId, evidence: "released" });
  const settled = body();
  await assert.rejects(rebind({ parentThreadId: "other" }), /wrong-parent/);
  await assert.rejects(rebind({ newParentThreadId: "parent" }), /wrong-parent/);
  await assert.rejects(rebind({ newParentThreadId: "not valid" }), /wrong-parent/);
  await assert.rejects(rebind({ owner: "stranger@" + "0".repeat(36) }), /claim-conflict/);
  await assert.rejects(rebind({ revision: "0".repeat(36) }), /claim-conflict/);
  assert.equal(body(), settled);
  const records = log();
  const result = await rebind({}, { cli: true });
  assert.deepEqual(result, { action: "rebound", parentThreadId: "successor", revision: header.revision });
  const state = JSON.parse(body().split("\n## T3 assignments\n")[1]);
  assert.deepEqual(state, { parentThreadId: "successor", limits: { parallel: 2, starts: 3 }, records, otherStarts: 0 });
  assert.match(body(), /Keep me/);

  await assert.rejects(reserve(packet("direct", "next")), /wrong-parent/);
  header.parentThreadId = "successor";
  const fresh = packet("direct", "fresh");
  fresh.host.session = fresh.host.t3.capabilities.parentThreadId = "successor";
  assert.equal((await reserve(fresh)).action, "reserved");
  assert.equal(log().at(-1).binding.parentThreadId, "successor");
});

test("a rebound lead starts fresh because T3 keeps a child under its first parent", async t => {
  const { reserve, action, header } = checkpoint(t);
  const p = packet(), d = decide(p), r = receipt(d);
  const o = { ...observation(r), contextSuitable: true };
  const opts = { observeLaunch: () => o };
  await reserve(p);
  await action("start", startOf(r));
  await action("observe", { clientRequestId: r.clientRequestId, observation: o }, opts);
  await action("rebind-parent", { newParentThreadId: "successor" });
  header.parentThreadId = "successor";
  const b = packet("direct", "repair");
  b.host.session = b.host.t3.capabilities.parentThreadId = "successor";
  b.constraints = [{ id: "repair", owner: { worker: r.worker, verified: true, route: d.route, effort: d.effort } }];
  await assert.rejects(reserve(b, opts), /release-owner/);
});

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "setup-t3-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { HOME: dir, PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", RAILYARD_ROUTING_HOME: join(dir, "routing") };
  const call = (command, args, input) => execFileSync(command, args, { cwd: dir, env, input, stdio: "pipe", encoding: "utf8" });
  call("git", ["init", "-q"]);
  const config = join(import.meta.dirname, "../../config/scripts/config.mjs");
  const team = join(import.meta.dirname, "../../manage/scripts/team.mjs");
  const project = (command, body) => JSON.parse(call(process.execPath, [config, "team", command], JSON.stringify(body)));
  const preview = (body, command = "preview") => JSON.parse(call(process.execPath, [team, command], JSON.stringify(body)));
  return { dir, project, preview, call };
}

test("the small team recipe keeps the active Codex lead and native catalog distinct from T3 deployments", t => {
  const { project, preview, call } = setup(t);
  const guide = readFileSync(join(import.meta.dirname, "../../manage/references/team.md"), "utf8");
  const lead = JSON.parse(guide.match(/^lead='(.+)'$/m)[1]);
  const patch = JSON.parse(guide.match(/^patch='(.+)'$/m)[1]);
  const mixed = capabilities();
  const native = [astra, "anthropic/" + opus, "antigravity-acp/" + neon];
  mixed.providers[0].models = native.map(id => ({ ...mixed.providers[0].models[0], id }));
  const blocked = preview({ lead, initiative: patch, models: mixed });
  assert.equal(blocked.reason, "lead-selection");
  assert.equal(blocked.roles.find(r => r.role === "engineer").status, "ambiguous");
  const state = project("show");
  const catalog = { models: native.map(slug => ({ slug, visibility: "list",
    supported_reasoning_levels: [{ effort: "medium" }, { effort: "high" }] })) };
  const { models } = JSON.parse(call(process.execPath, [join(import.meta.dirname, "catalog.mjs"), "codex"], JSON.stringify(catalog)));
  const separate = preview({ lead, leadModels: models, models: mixed, initiative: patch });
  assert.equal(separate.roles[0].status, "current");
  assert.equal(separate.roles.find(r => r.role === "engineer").status, "ambiguous");
  const proposed = preview({ lead, models, initiative: patch });
  assert.equal(proposed.revision, state.revision);
  const saved = project("update", { revision: state.revision, patch, models });
  assert.deepEqual(saved.team, patch);
  const after = preview({ lead, models });
  assert.equal(after.revision, saved.revision);
  for (const result of [proposed, after]) {
    assert.equal(result.roles[0].status, "current");
    assert.deepEqual(result.roles[0].effective, lead);
    assert.equal(result.roles.find(r => r.role === "engineer").effective.model, native[1]);
    assert.equal(result.roles.find(r => r.role === "review").effective.model, astra);
  }
});

test("project setup can use the capability response without installing roles or saving host state", t => {
  const { dir, project, preview } = setup(t);
  const update = body => project("update", body);
  const roles = { engineer: { model: "opus", effort: "medium" }, investigation: { model: "neon", effort: "high" } };
  const models = capabilities();
  const stored = update({ models, patch: { roles }, revision: "absent" });
  assert.deepEqual(stored.team, { roles });
  assert.doesNotMatch(readFileSync(join(dir, ".git", "config"), "utf8"), /parentThread|vendor|driverKind|full-access/);
  assert.equal(preview({ models }).roles.find(r => r.role === "investigation").effective.model, neon);
  models.providers[2].models.shift();
  assert.throws(() => update({ models, patch: { roles }, revision: stored.revision }));
});

test("a project thread can list the current templates before a captain selects one, without a catalog or save", t => {
  const { dir, project, preview, call } = setup(t);
  const other = setup(t);
  const list = () => preview(undefined, "list");
  const empty = list();
  assert.equal(empty.action, "list");
  assert.equal(empty.scope, "clone");
  assert.equal(empty.revision, "absent");
  assert.equal(empty.savedTemplate, null);
  assert.match(empty.templates.small, /PM covering architecture/);
  assert.match(empty.templates.product, /separate leads/);
  const models = capabilities(), lead = { model: astra, provider: "openai", effort: "high" };
  const roles = { "engineer.webhook": { model: "opus", effort: "medium", only: true } };
  const saved = project("update", { revision: empty.revision, models, patch: { template: "product", roles } });
  const before = readFileSync(join(dir, ".git", "config"));
  assert.deepEqual(list(), { ...empty, revision: saved.revision, savedTemplate: "product" });
  assert.deepEqual(other.preview({}, "list"), empty);
  assert.deepEqual(preview({ nonGit: true }, "list"), {
    action: "list", templates: empty.templates, scope: "initiative-only", savedTemplate: null,
  });
  const lookup = template => preview({ models, lead, initiative: { template } }, "captain");
  for (const name of Object.keys(empty.templates)) {
    const result = lookup(name);
    assert.equal(result.action, "preview");
    assert.equal(result.template, name);
    assert.equal(result.revision, saved.revision);
    assert.equal(result.roles.find(r => r.role === "engineer.webhook").selection, "only");
  }
  for (const name of ["unknown", "constructor", ["small", "product"]]) {
    assert.throws(() => lookup(name), error => JSON.parse(error.stdout).reason === "invalid-team");
  }
  assert.throws(() => preview({ packet: packet() }, "list"), error => JSON.parse(error.stdout).reason === "invalid-request");
  assert.deepEqual(readFileSync(join(dir, ".git", "config")), before);
  assert.equal(existsSync(join(dir, "routing")), false);
  const overrides = project("update", { revision: saved.revision, patch: { template: null } });
  assert.deepEqual(list(), { ...empty, revision: overrides.revision });
  assert.notEqual(overrides.revision, "absent");
  call(process.execPath, [join(import.meta.dirname, "../../config/scripts/config.mjs"), "off"]);
  assert.deepEqual(list(), { action: "blocked", reason: "repository-off" });
});

test("a captain's team lookup uses saved roles and exact T3 targets without starting or claiming work", t => {
  const { dir, project, preview } = setup(t);
  const models = capabilities();
  const lead = { provider: "openai", model: astra, effort: "medium" };
  const lookup = initiative => preview({ models, lead, initiative }, "captain");
  const role = (team, name) => team.roles.find(r => r.role === name);
  const small = lookup();
  assert.equal(small.action, "preview");
  assert.equal(small.template, "small");
  assert.equal(small.modes.launcher, "t3");
  assert.equal(small.modes.persistentStatus, "unsupported-launcher");
  assert.equal(role(small, "pm").target, undefined);
  assert.equal(role(small, "architect").coverage, "pm");
  assert.equal(role(small, "architect").target, undefined);
  assert.deepEqual(role(small, "engineer").target, {
    driverKind: "claudeAgent", providerInstanceId: "vendor", model: opus, options: { effort: "medium", ultracode: false }
  });
  assert.equal(role(preview({ models, lead }), "engineer").target, undefined);
  const patch = { template: "product", roles: {
    "engineer.web": { model: "neon", effort: "high", backup: { model: "astra", effort: "medium" } }
  } };
  const saved = project("update", { revision: "absent", models, patch });
  const product = lookup();
  assert.equal(product.revision, saved.revision);
  assert.equal(role(product, "architect").target.model, astra);
  const web = role(product, "engineer.web");
  assert.deepEqual(web.specialists, ["engineer"]);
  assert.deepEqual(web.target, { driverKind: "antigravity", providerInstanceId: "direct",
    model: neon, options: { thought_level: "high" } });
  assert.equal(web.selection, "ordered-pair");
  assert.deepEqual(web.backup.target.options, { reasoningEffort: "medium" });
  assert.deepEqual(role(product, "review").specialists, ["quality-lead"]);
  assert.deepEqual(role(product, "review").target.options, { reasoningEffort: "high" });
  const override = lookup({ roles: { "engineer.web": { model: astra, effort: "high", only: true } } });
  assert.equal(role(override, "engineer.web").target.model, astra);
  assert.equal(role(override, "engineer.web").backup, null);
  assert.deepEqual(project("show"), saved);
  assert.equal(existsSync(join(dir, ".git", "railyard")), false);
  assert.equal(existsSync(join(dir, "routing")), false);
  assert.doesNotMatch(JSON.stringify(product), /"tool"|"args"|"clientRequestId"|"taskId"|"verified"/);
});

test("captain previews hold ambiguous or unsupported settings and cannot authorize a managed assignment", async () => {
  const lead = { model: astra, provider: "openai", effort: "medium" };
  const lookup = (models, extra) => runTeam({ nonGit: true, lead, models, ...extra }, "captain");
  const engineer = async c => (await lookup(c)).roles.find(r => r.role === "engineer");
  const duplicate = capabilities();
  duplicate.providers.push({ ...duplicate.providers[1], providerInstanceId: "other" });
  assert.equal((await engineer(duplicate)).target, undefined);
  const mixed = capabilities();
  mixed.providers[0].models.push({ ...mixed.providers[0].models[0], id: "anthropic/" + opus });
  assert.equal((await engineer(mixed)).status, "ambiguous");
  assert.equal((await engineer(mixed)).target, undefined);
  const restricted = capabilities();
  restricted.providers[1].canRunCrossProviderChildTask = false;
  assert.equal((await engineer(restricted)).hold, "t3-instance");
  const pair = { initiative: { roles: { engineer: { model: "opus", backup: { model: astra, effort: "high" } } } } };
  const missing = capabilities();
  missing.providers.splice(1, 1);
  for (const models of [duplicate, mixed, restricted, missing]) {
    const row = (await lookup(models, pair)).roles.find(r => r.role === "engineer");
    assert.equal(row.target, undefined);
    assert.equal(row.backup.target, undefined);
    assert.ok(row.hold || row.status === "ambiguous");
  }
  missing.providers[0].omittedModels = 0;
  const absent = await lookup(missing, pair);
  assert.equal(absent.roles.find(r => r.role === "engineer").backup.target.model, astra);
  const conflict = capabilities();
  conflict.inheritedOptions = [{ id: "reasoningEffort", value: "high" }];
  for (const query of [{ models: [] }, { packet: packet() }, { assignments: [{ id: "one", role: "review" }] },
    { models: conflict }, { models: { ...capabilities(), inheritedModel: neon } },
    { lead: { model: astra, provider: "antigravity" } },
    { initiative: { modes: { persistent: "required" } } }, { initiative: { roles: { pm: { model: "neon" } } } }]) {
    const result = await lookup(capabilities(), query);
    assert.equal(result.action, "blocked");
    assert.ok(!result.roles?.some(role => role.target));
  }
  assert.equal(decide(packet("main")).action, "blocked");
});

test("a captain accepts absent T3 options but rejects duplicate or foreign effort controls", async () => {
  const lead = { model: astra, provider: "openai", effort: "high" };
  const lookup = inheritedOptions => runTeam({ nonGit: true, lead, models: { ...capabilities(), inheritedOptions } }, "captain");
  const option = { id: "reasoningEffort", value: "high" };
  assert.equal((await lookup(null)).action, "preview");
  assert.equal((await lookup([option])).action, "preview");
  for (const invalid of [[option, option], [{ id: "effort", value: "high" }], [null], {}]) {
    assert.equal((await lookup(invalid)).reason, "captain-context");
  }
});

test("a filtered primary in a complete T3 catalog cannot unlock a captain's component backup", t => {
  const { project, preview } = setup(t);
  const models = capabilities(), lead = { model: astra, provider: "openai", effort: "high" };
  delete models.providers[0].omittedModels;
  const roles = { "engineer.webhook": { model: "opus", provider: "anthropic", backup: { model: "astra" } },
    review: { model: astra, effort: "high", only: true } };
  const saved = project("update", { revision: "absent", models, patch: { template: "product", roles } });
  models.providers[1].constraints.push("approval-required");
  const product = preview({ models, lead }, "captain");
  const engineer = product.roles.find(r => r.role === "engineer.webhook");
  assert.equal(engineer.hold, "t3-primary-unconfirmed");
  assert.equal(engineer.backup.target, undefined);
  const review = product.roles.find(r => r.role === "review");
  assert.equal(review.selection, "only");
  assert.equal(review.target.model, astra);
  assert.deepEqual(review.target.options, { reasoningEffort: "high" });
  for (const name of new Set(product.roles.flatMap(role => role.specialists ?? []))) {
    const source = readFileSync(join(import.meta.dirname, "../../../agents", `railyard-${name}.md`), "utf8");
    assert.ok(source.startsWith(`---\nname: railyard-${name}\n`));
  }
  assert.deepEqual(project("show"), saved);
});

test("current checkout, parent and instance are mandatory even with a permissive grant", async () => {
  const p = packet();
  const t = p.host.t3;
  const c = t.capabilities;
  delete t.requests[0].providerInstanceId;
  const duplicate = { ...c.providers[2], providerInstanceId: "alternate" };
  c.providers.push(duplicate);
  p.host.grants[0].providerInstanceIds.push("alternate");
  choice(p, { model: neon });
  const resolveChoice = approve({ id: p.tasks[0].id, ref: "director", pin: { model: neon } });
  assert.equal(decide(p, { resolveChoice }).action, "blocked");
  t.requests[0].providerInstanceId = "alternate";
  assert.equal(decide(p, { resolveChoice }).args.target.providerInstanceId, "alternate");
  c.inheritedModel = bundled;
  assert.equal(decide(p, { resolveChoice }).action, "blocked");
  const input = { nonGit: true, models: c };
  assert.equal((await runTeam(input)).reason, "lead-selection");
  c.inheritedModel = astra;
  c.inheritedProviderInstanceId = "alternate";
  assert.equal(decide(p, { resolveChoice }).action, "blocked");
});

test("two reserving turns cannot both emit an effect and external commitments survive restart", async t => {
  const { reserve, header, log } = checkpoint(t);
  const p = packet();
  await assert.rejects(reserve(p, {}, { other: { active: 2, starts: 2 } }), /capacity/);
  const current = { ...header };
  const race = await Promise.allSettled([reserve(p, {}, current), reserve(p, {}, current)]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(log().length, 1);
  await assert.rejects(reserve(p), /reconcile-attempt/);
  await assert.rejects(reserve(packet("direct", "unrelated"), {}, { parentThreadId: "other" }), /wrong-parent/);
  assert.equal((await reserve(packet("direct", "unrelated"))).action, "reserved");
});

test("realistic encoded identifiers stay limited to trusted T3 fields", async () => {
  const decision = decide(packet());
  const observed = receipt(decision);
  const spec = { decision, worker: observed.worker, revision: "r1", observed };
  for (const invalid of ["space /", "x%0A", "x%2f", "x\n", "x".repeat(1025)]) {
    const changed = { ...observed, worker: invalid };
    assert.equal((await runPacket({ ...spec, worker: invalid, observed: changed }, "verify")).action, "blocked");
    assert.equal((await runPacket({ ...spec, observed: { ...observed, taskId: invalid } }, "verify")).action, "hold");
  }
  const other = packet();
  other.tasks[0].id = child;
  assert.equal(selectBatch(other, options).action, "blocked");
  const native = packet();
  delete native.host.t3;
  native.constraints = [{ id: native.tasks[0].id, owner: { worker: child, route: decision.route, verified: true, effort: "medium" } }];
  assert.equal(selectBatch(native, options).reason, "invalid-constraint");
});

test("shipped Manage T3 example selects regular Neon without a provider rewrite", async () => {
  const guide = readFileSync(join(import.meta.dirname, "../../../references/t3.md"), "utf8");
  const input = JSON.parse(guide.split("```json\n")[1].split("\n```")[0]);
  input.nonGit = true;
  input.packet.host.t3.checkedAt = now;
  const result = first(await runTeam(input, "select", options));
  assert.equal(result.args.target.model, neon);
  assert.deepEqual(result.args.target.options, { thought_level: "high" });
  assert.equal(result.args.role, "research");
});

test("an Antigravity PM chooses among cross-provider workers and keeps a qualified Neon pin", async () => {
  const input = packet();
  input.client = "antigravity";
  const c = input.host.t3.capabilities;
  c.inheritedProviderInstanceId = "direct";
  c.inheritedModel = neon;
  const qualified = "antigravity-acp/" + neon;
  c.providers[0].models = [{ ...c.providers[0].models[0], id: qualified }];
  const q = input.host.t3.requests[0];
  delete q.providerInstanceId;
  const args = { nonGit: true, packet: input, lead: { model: neon, effort: "high" },
    assignments: [{ id: q.id, role: "engineer" }] };
  const open = first(await runTeam(args, "select", options));
  assert.equal(open.model, opus);
  assert.ok(open.qualified >= 2);
  choice(input, { provider: "antigravity-acp", model: qualified, effort: "high" });
  const resolveChoice = approve({ id: q.id, ref: "director",
    pin: { provider: "antigravity-acp", model: qualified, effort: "high" } });
  const selected = first(await runTeam(args, "select", { ...options, resolveChoice }));
  assert.equal(selected.args.target.driverKind, "codex");
  assert.deepEqual(selected.args.target.options, { reasoningEffort: "high" });
  assert.equal(selected.model, qualified);
});

test("isolated work needs advance authorization plus the actual committed base and distinct workspace", async () => {
  const p = packet();
  p.tasks[0].effects = p.host.grants[0].effects = ["write"];
  Object.assign(p.host.t3.requests[0], { purpose: "work", isolation: "worktree" });
  const trusted = { authorizeT3: ({ binding }) => binding.base === base && binding.isolation === "worktree" };
  const decision = decide(p, trusted);
  assert.equal(decision.args.isolation, "worktree");
  const r = receipt(decision);
  const o = observation(r);
  const verify = () => route({ decision, worker: r.worker, revision: "r1", receipt: r }, "verify", { observeLaunch: () => o });
  o.isolation = "worktree";
  o.parentWorkspace = workspace;
  assert.equal((await verify()).action, "hold");
  o.read.thread.worktreePath = "/synthetic/isolated";
  o.workspace = createHash("sha256").update(o.read.thread.worktreePath).digest("hex");
  assert.equal((await verify()).action, "verified");
  o.read.thread.worktreePath = "/synthetic/other";
  assert.equal((await verify()).reason, "workspace");
});

test("a cancelled terminal attempt with no remaining descendants releases only its own slot", async t => {
  const { reserve, action, log } = checkpoint(t, { parallel: 1, starts: 2 });
  const p = packet(), r = receipt(decide(p)), o = observation(r);
  await reserve(p);
  await action("start", startOf(r));
  o.read.thread.activeRunId = r.runId;
  await action("cancel", { clientRequestId: r.clientRequestId, read: o.read });
  await assert.rejects(reserve(packet("direct", "other")), /capacity/);
  o.read.thread.activeRunId = null;
  o.status.status = o.status.latestTerminalStatus = o.read.recentRuns[0].status = "cancelled";
  const event = { clientRequestId: r.clientRequestId, observation: o };
  assert.equal((await action("observe", event)).action, "stopped");
  assert.equal((await reserve(packet("direct", "other"))).action, "reserved");
  assert.equal((await action("observe", event)).action, "duplicate");
  assert.equal(log()[1].phase, "reserved");
});

test("a T3 grant cannot make a disallowed primary look unavailable to an ordered pair", async () => {
  const p = packet();
  p.host.grants[0].provider = "antigravity";
  const team = { nonGit: true, packet: p, assignments: [{ id: "design-1", role: "engineer",
    source: { id: "design-1", ref: "director" }, choice: { model: "opus", effort: "medium",
      backup: { model: "neon", effort: "high" } } }] };
  assert.equal(first(await runTeam(team, "select", options)).action, "blocked");
});

test("loss of a required T3 launcher holds just its task when native selection remains", () => {
  const one = packet().tasks[0], two = { ...one, id: "another" };
  const result = selectBatch({ batch: "batch", client: "codex", tasks: [one, two],
    models: [{ model: astra, provider: "openai", levels: ["medium"] }],
    access: [{ scope: one.scope, data: ["public"], tools: [] }],
    constraints: [{ id: one.id, source: { id: one.id, ref: "required" }, pin: { transport: "t3" } }] }, options);
  assert.equal(result.decisions.find(d => d.ids.includes(one.id)).reason, "missing-binding");
  assert.equal(result.decisions.find(d => d.ids.includes(two.id)).action, "assign");
});

test("a settled direct Antigravity response may omit optional empty lists, never positive completion evidence", async () => {
  const p = choice(packet(), { effort: "high" });
  const decision = decide(p, { resolveChoice: approve({ id: p.tasks[0].id, ref: "director", pin: { effort: "high" } }) });
  const identity = receipt(decision);
  const proof = observation(identity);
  const { status: s, read: { thread, recentRuns, items } } = proof;
  s.latestTerminalSummary = s.pendingApproval = s.latestTerminalResultContextTransferId = null;
  s.resultContextTransferId = "transfer";
  s.executedModel = recentRuns[0].executedModel = "gemini-4-neon-high";
  thread.activeRunId = null;
  thread.status = "completed";
  delete thread.pendingBackgroundTasks;
  delete thread.pendingQuestionRequestIds;
  items[1].position = 1;
  items[0].position = 2;
  items[0].itemId = "turn-item:provider:antigravity:native-item:provider-instance%3Aantigravity%3A" +
    "00000000-0000-4000-8000-000000000000%3Aturn%3A1%3Aassistant%3Amessage%3Astep-1";
  const verify = () => route({ decision, worker: identity.worker, revision: "r1", receipt: identity },
    "verify", { observeLaunch: () => proof });
  assert.equal((await verify()).action, "verified");
  for (const key of ["pendingBackgroundTasks", "pendingQuestionRequestIds"]) {
    for (const value of [null, []]) {
      thread[key] = value;
      assert.equal((await verify()).action, "verified");
    }
    for (const value of [["waiting"], {}, "", false]) {
      thread[key] = value;
      assert.equal((await verify()).action, "hold");
    }
    delete thread[key];
  }
  for (const [target, key, value] of [[thread, "settled", false], [thread, "status", "running"],
    [thread, "blockedOnThreadWait", true], [s, "hasPendingChildRuns", undefined], [s, "workState", "working"],
    [s, "hasPendingQuestion", undefined], [s, "summary", null], [s, "pendingApproval", {}]]) {
    const old = target[key];
    target[key] = value;
    assert.equal((await verify()).action, "hold", key);
    target[key] = old;
  }
});

test("after a CLI-only capture a trusted prior-run lookup can qualify reuse without a second capture", async t => {
  const { reserve, action, log } = checkpoint(t);
  const p = packet(), d = decide(p), r = receipt(d);
  await reserve(p);
  await action("start", startOf(r));
  const o = observation(r);
  const event = { clientRequestId: r.clientRequestId, observation: o };
  assert.equal((await action("observe", event)).verified, false);
  const [prior] = log();
  const b = packet("direct", "follow-up");
  b.constraints = [{ id: "follow-up", owner: { worker: r.worker, verified: true, route: d.route, effort: "medium" } }];
  o.contextSuitable = true;
  const opts = { observeLaunch: () => o };
  o.read.items[0].text = o.status.summary = "other";
  await assert.rejects(reserve(b, opts), /recheck-owner/);
  assert.deepEqual(log(), [prior]);
  o.read.items[0].text = o.status.summary = "final";
  o.read.items[0].itemId = "other";
  await assert.rejects(reserve(b, opts), /recheck-owner/);
  o.read.items[0].itemId = item;
  const reserved = await reserve(b, opts);
  assert.equal(reserved.tool, "t3_thread_send");
  assert.deepEqual(log()[0], { ...prior, verified: true });
  assert.equal((await action("observe", event, opts)).action, "duplicate");
  assert.equal(log()[1].phase, "reserved");
});

test("an independent live, conflicting or unavailable observation holds the slot until reconciled", async t => {
  const { reserve, action, log } = checkpoint(t, { parallel: 1, starts: 2 });
  const p = packet(), r = receipt(decide(p));
  await reserve(p);
  await action("start", startOf(r));
  const done = observation(r);
  const cancelled = observation(r);
  cancelled.status.status = cancelled.status.latestTerminalStatus = cancelled.read.thread.status =
    cancelled.read.recentRuns[0].status = "cancelled";
  const live = observation(r);
  live.read.thread.settled = false;
  live.status.hasPendingChildRuns = true;
  const other = observation(r);
  other.status.summary = other.read.items[0].text = "contradiction";
  const observe = (local, trusted) => action("observe", { clientRequestId: r.clientRequestId, observation: local },
    { observeLaunch: () => trusted });
  for (const [local, trusted] of [[done, live], [cancelled, live], [cancelled, done], [done, cancelled],
    [other, done], [done, undefined], [done, { ...done, attempt: "other" }], [done, { ...done, base: "bad" }], [done, { ...done, effectiveEffort: "high" }]]) {
    assert.equal((await observe(local, trusted)).action, "hold");
    assert.equal((await action("observe", { clientRequestId: r.clientRequestId, observation: local })).reason, "observer-required");
    assert.equal(log()[0].phase, "started");
    assert.equal(log()[0].result, undefined);
    await assert.rejects(reserve(packet("direct", "another")), /capacity/);
  }
  const recovered = await observe(done, done);
  assert.equal(recovered.verified, true);
  assert.equal(recovered.result.digest, createHash("sha256").update("final").digest("hex"));
  assert.equal((await reserve(packet("direct", "another"))).action, "reserved");
});

test("a host hold survives a CLI restart until an independent matching resolution", async t => {
  const { reserve, action, log } = checkpoint(t, { parallel: 1, starts: 2 });
  const p = packet(), r = receipt(decide(p));
  await reserve(p);
  await action("start", startOf(r));
  const done = observation(r), live = observation(r);
  live.status.hasPendingChildRuns = true;
  live.read.thread.settled = false;
  const event = { clientRequestId: r.clientRequestId, observation: done };
  assert.equal((await action("observe", event, { observeLaunch: () => live })).reason, "unsettled");
  const cli = { cli: true };
  assert.equal((await action("observe", event, cli)).action, "hold");
  const stopped = observation(r);
  stopped.status.status = stopped.status.latestTerminalStatus = stopped.read.recentRuns[0].status = "failed";
  assert.equal((await action("observe", { ...event, observation: stopped }, cli)).action, "hold");
  assert.equal(log()[0].phase, "started");
  await assert.rejects(reserve(packet("direct", "another")), /capacity/);
  assert.equal((await action("observe", event, { observeLaunch: () => done })).verified, true);
  assert.equal((await action("observe", event, cli)).action, "duplicate");
  assert.equal((await reserve(packet("direct", "another"))).action, "reserved");
});

function capped(usage) {
  return { brief: { longExecution: true, authorized: true, unblocked: true, objective: "Revise comparison",
    scope: "module", done: "verified examples", quality: "cases", measure: "fixture", deadline: now + 3600,
    checks: ["look"], maxAttempts: 4, maxStalled: 2, trials: [], next: "repair", limits: { requests: 6 }, usage },
    evidence: { usage, reserved: { requests: 1 } } };
}

for (const mode of [[], ["select"]]) {
  test(`standalone Persistent ${mode[0] ?? "repair"} keeps known retired T3 usage`, () => {
    const previous = [{ id: "lead", requests: 2 }, { id: child, requests: 3 }];
    const input = capped(structuredClone(previous));
    input.evidence.usage = structuredClone(previous);
    if (mode.length) Object.assign(input, { role: "owner",
      destination: { verifiedAstraPersistent: true, enforcesDeadline: true } });
    const run = () => JSON.parse(execFileSync(process.execPath, [join(import.meta.dirname, "persistent.mjs"), ...mode],
      { encoding: "utf8", input: JSON.stringify(input) }));
    const exact = run();
    assert.equal(exact.decision, "persistent", JSON.stringify(exact));
    assert.equal(exact.team.requests, 5);
    input.brief.limits.requests = 5;
    assert.equal(run().reason, "budget");
    input.brief.limits.requests = 6;
    input.evidence.usage[1].requests--;
    assert.equal(run().reason, "invalid-usage");
    input.evidence.usage.pop();
    assert.equal(run().reason, "invalid-usage");
    input.evidence.usage = previous;
    delete input.brief.usage;
    assert.equal(run().reason, "invalid-usage");
    input.brief.usage = [previous[1]];
    input.evidence.usage = [previous[1]];
    input.brief.limits.requests = 4;
    assert.equal(run().reason, "unknown-usage");
    input.evidence.usage.push({ id: "lead", requests: 0 });
    assert.equal(run().decision, "persistent");
    input.evidence.usage.pop();
    delete input.brief.limits;
    assert.equal(run().decision, "persistent");
  });
}

test("execution caps account for the exact encoded T3 thread ID without weakening ordinary usage", async () => {
  const d = decide(packet());
  const r = receipt(d);
  const o = observation(r);
  o.contextSuitable = true;
  const p = packet("direct", "follow-up");
  p.constraints = [{ id: "follow-up", owner: { worker: r.worker, verified: true, route: d.route, effort: d.effort } }];
  const select = async () => first(await runPacket(p, "select", { ...options, observeLaunch: () => o }));
  assert.equal((await select()).action, "retain");
  const usage = [{ id: "lead", requests: 2 }, { id: r.worker, requests: 3 }];
  p.execution = capped(usage);
  const result = await select();
  assert.equal(result.action, "retain", JSON.stringify(result));
  assert.equal(result.args.threadId, r.worker);
  p.execution.evidence.reserved.requests++;
  assert.equal((await select()).reason, "budget");
  p.execution.evidence.reserved.requests--;
  p.execution.evidence.usage = [usage[0], { id: r.worker, requests: 2 }];
  assert.equal((await select()).reason, "invalid-usage");
  delete p.execution.brief.usage;
  p.execution.evidence.usage = [usage[0], { id: r.worker + "-other", requests: 3 }];
  assert.equal((await select()).reason, "invalid-usage");
  p.execution.evidence.usage = [usage[0]];
  assert.equal((await select()).reason, "unknown-usage");
  p.execution.evidence.usage = [...usage, usage[1]];
  assert.equal((await select()).reason, "invalid-usage");
  p.execution.brief.usage = structuredClone(usage);
  p.execution.evidence.usage = usage;
  p.host.t3.requests = [];
  delete p.constraints;
  addNative(p);
  // The T3 child retired but its requests remain in the team total.
  assert.equal((await select()).action, "assign");
  p.execution.brief.limits.requests = 5;
  assert.equal((await select()).reason, "budget");
  p.execution.brief.limits.requests = 6;
  delete p.host.t3;
  assert.equal((await select()).action, "assign");
  p.execution.evidence.usage = [usage[0], { id: r.worker, requests: 2 }];
  assert.equal((await select()).reason, "invalid-usage");
  p.execution.evidence.usage = [usage[0]];
  assert.equal((await select()).reason, "invalid-usage");
  delete p.execution.brief.usage;
  for (const id of [r.worker, "thread:other", "thread:delegated-task:", r.runId, r.taskId, r.worker + "%2F"]) {
    p.execution.evidence.usage = [usage[0], { id, requests: 3 }];
    assert.equal((await select()).reason, "invalid-usage");
  }
});

test("conflicting, malformed or duplicate advertised controls cannot verify or continue a T3 worker", async () => {
  for (const [instance, key] of [["direct", "thought_level"], ["vendor", "effort"]]) {
    const p = packet(instance), d = decide(p), r = receipt(d);
    const o = observation(r, instance === "direct" ? "neon" : "claude");
    o.contextSuitable = true;
    o.effectiveEffort = "medium";
    const extra = { observeLaunch: () => o };
    const verify = () => route({ decision: d, revision: "r1", worker: r.worker, receipt: r }, "verify", extra);
    const b = packet(instance, "follow-up");
    b.constraints = [{ id: "follow-up", owner: { worker: r.worker, verified: true, route: d.route, effort: d.effort } }];
    const valid = { id: key, value: "medium" };
    o.status.options = [valid, { id: "vendorHint", value: "x" }];
    assert.equal((await verify()).action, "verified");
    assert.equal(decide(b, extra).action, "retain");
    for (const invalid of [[{ id: key, value: "high" }], [valid, valid], [valid, { id: key, value: "high" }],
      [{ id: key }], [{ id: key, value: true }], [null], {}, [{ id: "ultracode", value: true }],
      [{ id: "ultracode", value: "false" }], [{ id: "ultracode", value: false }, { id: "ultracode", value: true }]]) {
      o.status.options = invalid;
      assert.equal((await verify()).action, "hold", JSON.stringify(invalid));
      assert.equal(decide(b, extra).action, "blocked", JSON.stringify(invalid));
    }
  }
});

function addNative(p) {
  const levels = ["medium", "high"];
  p.host.sources.push({ name: "native", complete: true, revision: "r1", models: [{ slug: astra, enabled: true, levels }] });
  p.host.routes.push({ model: astra, source: "native", provider: "openai", account: "a", allowance: "pool",
    host: "local", tenant: "t", audience: "team", transport: "native", tool: "spawn_agent",
    mode: "explicit", proof: "guarantee", trust: "shared", tools: [], permission: "native", billing: "included", levels });
  p.host.grants.push({ permission: "native", tenant: "t", audience: "team", data: ["public"],
    endpoints: ["local"], scope: "module", tools: [] });
}

test("an encoded continuing T3 owner losing its required launcher never blocks unrelated native work", async () => {
  const d = decide(packet()), r = receipt(d), o = observation(r);
  o.contextSuitable = true;
  const p = choice(packet("direct", "follow-up"), { transport: "t3" });
  p.constraints[0].owner = { worker: r.worker, verified: true, route: d.route, effort: d.effort };
  p.tasks.push({ ...p.tasks[0], id: "native" });
  addNative(p);
  const select = async () => (await runPacket(p, "select", { ...options, observeLaunch: () => o })).decisions;
  assert.deepEqual((await select()).map(d => d.action), ["retain", "assign"]);
  delete p.host.t3;
  const result = await select();
  assert.deepEqual(result?.map(d => d.action), ["blocked", "assign"]);
  assert.match(result[0].reason, /t3-required/);
});

// A trusted host that confirms the stated assignment.
const confirmed = ({ assignments: [{ source, choice }] }) => ({ ...options, resolveChoice: facts => ({ ...facts,
  assignment: { source, choice }, origin: "user", revoked: false, expiresAt: Number.MAX_SAFE_INTEGER }) });

test("a disputed T3 primary is not an outage in preview or selection", async () => {
  const p = packet();
  delete p.host.t3.requests[0].providerInstanceId;
  const providers = p.host.t3.capabilities.providers;
  delete providers[0].omittedModels;
  const team = { nonGit: true, packet: p, assignments: [{ id: "design-1", role: "engineer",
    source: { id: "design-1", ref: "director" }, choice: { model: "opus", effort: "medium",
      backup: { model: "neon", effort: "high" } } }] };
  const vendor = providers[1], primary = vendor.models[0];
  for (const command of ["preview", "select"]) {
    for (const duplicate of [{ ...primary, options: [] }, { ...primary, provider: "other" }]) {
      vendor.models = [primary, duplicate];
      assert.equal(first(await runTeam(team, command, confirmed(team))).action, "blocked");
      vendor.models.reverse();
      assert.equal(first(await runTeam(team, command, confirmed(team))).action, "blocked");
    }
    vendor.models = [{ ...primary, options: [...primary.options, { id: "effort", values: ["high"] }] }];
    assert.equal(first(await runTeam(team, command, confirmed(team))).action, "blocked");
    vendor.models = [];
    assert.equal(first(await runTeam(team, command, confirmed(team))).model, neon);
  }
});

test("a second T3 deployment cannot turn a disputed primary into an effort fallback", async () => {
  const p = packet();
  delete p.host.t3.requests[0].providerInstanceId;
  const providers = p.host.t3.capabilities.providers;
  delete providers[0].omittedModels;
  const vendor = providers[1], clean = structuredClone(vendor);
  clean.providerInstanceId = "other";
  clean.models[0].options[0] = { id: "effort", values: ["high"] };
  providers.push(clean);
  p.host.grants[0].providerInstanceIds.push("other");
  const primary = vendor.models[0];
  const pair = { model: "opus", effort: "medium", backup: { model: "neon", effort: "high" } };
  const team = { nonGit: true, packet: p, assignments: [{ id: "design-1", role: "engineer",
    source: { id: "design-1", ref: "director" }, choice: pair }] };
  for (const command of ["preview", "select"]) {
    vendor.models = [primary, { ...primary, options: [] }];
    const decide = async () => first(await runTeam(team, command, confirmed(team)));
    assert.equal((await decide()).action, "blocked");
    pair.effort = "high";
    choice(p, { model: neon });
    assert.equal((await decide()).action, "blocked");
    delete p.constraints;
    p.host.t3.requests[0].providerInstanceId = "other";
    assert.equal((await decide()).model, opus);
    delete p.host.t3.requests[0].providerInstanceId;
    pair.effort = "medium";
    vendor.models = [];
    assert.equal((await decide()).model, neon);
    p.host.grants[0].model = neon;
    assert.equal((await decide()).action, "blocked");
    delete p.host.grants[0].model;
  }
});
