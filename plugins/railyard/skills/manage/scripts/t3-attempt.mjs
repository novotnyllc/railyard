// Cooperative Markdown checkpoint, not a launch service. Emit an effect
// only after winning the existing revision and PM claim, never on replay.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { opaque } from "../../orchestrate/scripts/recovery.mjs";
import { t3Id } from "../../orchestrate/scripts/t3.mjs";
import { inspectHostT3, inspectT3 } from "../../orchestrate/scripts/t3-observation.mjs";
import { verify } from "../../orchestrate/scripts/bindings.mjs";
import { evidenceOnly, runTeam } from "./team.mjs";

const marker = "\n## T3 assignments\n";
const requireState = (condition, reason) => { if (!condition) throw Error(reason); };
const positive = n => Number.isSafeInteger(n) && n > 0;
const pending = a => !["result", "stopped"].includes(a.phase);
const definitions = { engineer: ["engineer"], "engineering-lead": ["engineering-lead"], architect: ["architect"],
  designer: ["product-designer"], security: ["security-engineer"],
  quality: ["quality-lead"], review: ["quality-lead"], experience: ["product-researcher"],
  research: ["product-researcher", "engineer"], investigation: ["reverse-engineer", "product-researcher", "engineer"] };

function checkpoint({ slug, dir }, action, args = [], input = "") {
  return execFileSync(process.execPath, [join(import.meta.dirname, "checkpoint.mjs"), action, slug, ...args,
    ...(dir === undefined ? [] : ["--dir", dir])], { encoding: "utf8", input, stdio: "pipe" });
}

function verifyRun(a, observer) {
  const { id, attempt, clientRequestId, taskId, worker, runId, binding, revision, route, effort } = a;
  const receipt = { origin: "runtime", id, attempt, clientRequestId, taskId, worker, runId };
  const decision = { action: a.reused ? "retain" : "assign", worker, ids: [id], attempt, args: { clientRequestId },
    binding, model: binding.model, provider: binding.provider, revision, route, effort };
  return verify({ decision, revision, worker, receipt }, observer);
}

function matchesResult(proof, result) {
  return proof.action === "verified" && proof.result.digest === result.digest &&
    proof.result.itemId === result.itemId && proof.result.position === result.position;
}

async function reserve(input, state, options) {
  const { team, id, other, definition } = input;
  const { records, limits } = state;
  requireState(positive(limits?.parallel) && positive(limits?.starts) &&
    [other?.active, other?.starts].every(n => Number.isSafeInteger(n) && n >= 0) &&
    other.active <= other.starts && other.starts >= (state.otherStarts ?? 0) &&
    records.filter(pending).length + other.active < limits.parallel &&
    records.length + other.starts < limits.starts, "capacity");
  requireState(team.packet?.host?.session === state.parentThreadId, "wrong-parent");
  const task = team.packet.tasks.find(row => row.id === id);
  if (definition?.name === "reverse-engineer") requireState(evidenceOnly(task, team.packet.defaults), "analyst-scope");
  const selected = await runTeam(team, "select", options);
  const d = selected.decisions?.find(row => row.ids.includes(id));
  requireState(["assign", "retain"].includes(d?.action) && d.binding?.transport === "t3" && d.args,
    d?.reason ?? selected.reason ?? "no-t3-assignment");
  const { attempt, binding, revision, route, effort } = d;
  const { clientRequestId } = d.args;
  const { scope, effects } = task;
  const role = selected.assignments.find(row => row.id === id).role;
  const write = effects?.includes("write") ?? team.packet.defaults?.effects?.includes("write");
  const responsibility = scope ?? team.packet.defaults.scope;
  requireState(!records.some(a => a.clientRequestId === clientRequestId || (a.id === id && pending(a))), "reconcile-attempt");
  if (write) requireState(!records.some(a => a.write && !a.release && (a.responsibility === responsibility ||
    a.binding.isolation !== "worktree" || binding.isolation !== "worktree")), "reconcile-writer");
  // Role resolution happens in the destination session. Record only its
  // version and evidence pointer. Never translate a role name into a tool.
  const { name, version, evidence } = definition ?? {};
  requireState(definitions[role.split(".")[0]]?.includes(name) && typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version) && opaque(evidence), "check-role");
  const reused = d.action === "retain";
  if (reused) {
    const prior = records.findLast(a => a.worker === d.worker);
    const fresh = options.observeLaunch?.(d.worker);
    const thread = fresh?.read?.thread;
    requireState(prior?.phase === "result" && !prior.cancelled && prior.route === route &&
      prior.effort === effort && prior.role === role && prior.definition.name === name && prior.definition.version === version &&
      prior.responsibility === responsibility && fresh?.contextSuitable === true && !thread?.archived && !thread?.readOnly &&
      thread.model === binding.model && fresh.workspace === prior.workspace &&
      matchesResult(verifyRun(prior, () => fresh), prior.result), "recheck-owner");
    // A result captured before verification can be checked on restart.
    // This promotion commits once, with the new reservation.
    prior.verified = true;
  }
  state.otherStarts = other.starts;
  records.push({ id, attempt, role, definition: { name, version, evidence }, responsibility, write, clientRequestId,
    binding, effort, revision, route, reused, ...(reused && { worker: d.worker }), phase: "reserved", next: "dispatch-response" });
  return { action: "reserved", tool: d.tool, args: d.args };
}

function start(a, records, response) {
  const { taskId, childThreadId, childRunId, threadId, runId, delivery } = response ?? {};
  const worker = a.reused ? threadId : childThreadId, run = a.reused ? runId : childRunId;
  requireState(a.phase === "reserved" && t3Id(taskId) && (!a.taskId || a.taskId === taskId) &&
    (!a.worker || a.worker === worker) && (!a.runId || a.runId === run) &&
    (worker == null || t3Id(worker)) && (run == null || t3Id(run)) &&
    (!a.reused || (delivery === "started" && run)) && !records.some(r => r !== a &&
      (r.taskId === taskId || (run && r.runId === run) || (!a.reused && worker && r.worker === worker))), "reconcile-dispatch");
  a.taskId = taskId;
  if (worker) a.worker = worker;
  if (run) a.runId = run;
  if (a.worker && a.runId) Object.assign(a, { phase: "started", next: "completion" });
  return { action: a.phase };
}

function reconcile(command, input, state, options) {
  const { records } = state;
  const a = records.find(r => r.clientRequestId === input.clientRequestId);
  requireState(a, "unknown-attempt");
  if (command === "start") return start(a, records, input.response);
  if (command === "release") {
    requireState(a.write && !pending(a) && !a.release && opaque(input.evidence), "reconcile-writer");
    a.release = input.evidence;
    return { action: "released" };
  }
  requireState(a.runId && a.worker && a.taskId, "reconcile-dispatch");
  if (command === "cancel") {
    const thread = input.read?.thread;
    requireState(pending(a) && !a.cancelled && thread?.threadId === a.worker &&
      thread.parentThreadId === state.parentThreadId && thread.latestRunId === a.runId &&
      thread.activeRunId === a.runId && !thread.movedTo && thread.projectId === a.binding.projectId &&
      thread.providerInstanceId === a.binding.providerInstanceId, "reconcile-cancellation");
    a.cancelled = true;
    a.next = "confirm-stopped";
    return { action: "cancel-requested", tool: "task_cancel", args: { taskId: a.taskId, clientRequestId: "stop-" + a.clientRequestId } };
  }
  requireState(command === "observe", "invalid-command");
  if (!pending(a)) return { action: "duplicate", unchanged: true };
  // Once an independent check holds, a restart without that observer
  // cannot downgrade the attempt to CLI-only recovery.
  if (a.observerRequired && options.observeLaunch === undefined) {
    return { action: "hold", reason: "observer-required", unchanged: true };
  }
  let result = inspectT3(a, input.observation);
  // A supplied observer must independently confirm closure, including
  // stopped attempts. Use one snapshot for reconciliation and verification.
  let actual;
  if (result.action !== "hold" && options.observeLaunch !== undefined) {
    try {
      actual = options.observeLaunch(a.worker);
      const trusted = inspectHostT3(a, actual);
      if (trusted.action === "hold") result = trusted;
      else if (!isDeepStrictEqual(result, trusted) || actual.workspace !== input.observation.workspace) {
        result = { action: "hold", reason: "observation-conflict" };
      }
    } catch { result = { action: "hold", reason: "reconnect-by-id" }; }
  }
  if (result.action === "hold") {
    if (options.observeLaunch !== undefined) a.observerRequired = true;
    a.next = result.reason;
    return result;
  }
  delete a.observerRequired;
  if (result.action === "stopped") {
    Object.assign(a, { phase: "stopped", next: "reconcile", outcome: result.reason });
    return result;
  }
  const verified = !!actual && matchesResult(verifyRun(a, () => actual), result.result);
  Object.assign(a, { phase: "result", next: a.cancelled ? "reconcile" : "evaluate", verified,
    result: result.result, observed: result.observed, workspace: input.observation.workspace });
  return { ...result, verified, ...(a.cancelled && { action: "late" }) };
}

function rebind({ newParentThreadId }, state) {
  requireState(t3Id(newParentThreadId) && newParentThreadId !== state.parentThreadId, "wrong-parent");
  requireState(!state.records.some(pending), "reconcile-attempt");
  requireState(!state.records.some(a => a.write && !a.release), "reconcile-writer");
  state.parentThreadId = newParentThreadId;
  return { action: "rebound", parentThreadId: newParentThreadId };
}

export async function updateAttempt(command, input, options = {}) {
  const { revision, owner, parentThreadId, limits } = input;
  const [header, ...lines] = checkpoint(input, "read").split("\n\n");
  requireState(header === "Revision: " + revision + "\nOwner: " + owner && owner !== "released", "claim-conflict");
  const [text, block, ...extra] = lines.join("\n\n").split(marker);
  requireState(!extra.length && t3Id(parentThreadId) && (block !== undefined || command === "reserve"), "reconcile-checkpoint");
  const state = block === undefined ? { parentThreadId, limits: { parallel: limits?.parallel, starts: limits?.starts }, records: [] }
    : JSON.parse(block);
  requireState(parentThreadId === state.parentThreadId && Array.isArray(state.records), "wrong-parent");
  const result = command === "reserve" ? await reserve(input, state, options) :
    command === "rebind-parent" ? rebind(input, state) : reconcile(command, input, state, options);
  if (result.unchanged) return { ...result, revision };
  const saved = checkpoint(input, "write", [revision, owner], text + marker + JSON.stringify(state) + "\n");
  return { ...result, revision: saved.split("\n")[0].slice(10) };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await updateAttempt(process.argv[2], JSON.parse(readFileSync(0, "utf8")))));
  } catch (error) {
    const reason = /^[a-z-]+$/.test(error.message) ? error.message : "reconcile-checkpoint";
    console.log(JSON.stringify({ action: "hold", reason }));
    process.exitCode = 1;
  }
}
