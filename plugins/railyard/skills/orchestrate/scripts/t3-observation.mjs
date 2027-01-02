// Read only host evidence. A result pointer is neither a verified route
// nor acceptance of the work. No message text enters a selection packet.
import { createHash } from "node:crypto";
import { canonical, opaque } from "./recovery.mjs";
import { effortKeys, providerFor, t3Id, t3Key, t3Parent, validLeadEffort } from "./t3.mjs";

const hold = reason => ({ action: "hold", reason });
const hash = s => createHash("sha256").update(s).digest("hex");
const same = (a, b, keys) => keys.every(k => a?.[k] === b?.[k]);
const ids = ["id", "attempt", "clientRequestId", "taskId", "worker", "runId"];
// T3 omits empty collections. A malformed present collection cannot
// establish absence. Always require positive task and thread settlement.
const clear = items => items == null || (Array.isArray(items) && items.length === 0);
const closed = ["completed", "cancelled", "failed", "interrupted"];

// Configured controls can contradict the binding. Even an exact match
// supplies no evidence that the provider applied the requested setting.
function consistentOptions(options, driver, effort) {
  if (options == null) return true;
  if (!Array.isArray(options)) return false;
  const seen = new Set();
  return options.every(option => {
    const { id, value } = option ?? {};
    if (typeof id !== "string" || !id || !["boolean", "string"].includes(typeof value)) return false;
    if (id !== "ultracode" && !Object.values(effortKeys).includes(id)) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return id === "ultracode" ? driver === "claudeAgent" && value === false :
      id === effortKeys[driver] && value === effort;
  });
}

export function consistentLead(c, lead) {
  const parent = t3Parent(c);
  if (!parent || !lead || (c.inheritedModel != null && c.inheritedModel !== lead.model) ||
      (lead.provider && providerFor(parent.driverKind, lead.model) !== lead.provider)) return false;
  const options = c.inheritedOptions ?? [];
  if (!Array.isArray(options) || !options.every(o => opaque(o?.id) && Object.keys(o).length === 2) ||
      new Set(options.map(o => o.id)).size !== options.length) return false;
  // An inherited setting can contradict the lead. It cannot prove applied effort.
  const driver = parent.driverKind;
  const effort = lead.effort ?? options.find(o => o.id === effortKeys[driver])?.value;
  return validLeadEffort(driver, effort) && consistentOptions(options, driver, effort);
}

export function inspectT3(a, observation) {
  const { status: s, read, environmentId, workspace, base } = observation ?? {};
  const { thread: t, recentRuns: runs } = read ?? {};
  const b = a.binding;
  if (!b || !a.worker || !a.runId || !a.taskId || s?.taskId !== a.taskId || s.childRunId !== a.runId ||
      s.childThreadId !== a.worker || t?.threadId !== a.worker || t.latestRunId !== a.runId ||
      !Array.isArray(runs) || runs.filter(r => r?.runId === a.runId).length !== 1) return hold("reconnect-by-id");
  const run = runs.find(r => r?.runId === a.runId);
  if (s.remoteChild || t.movedTo || t.relationshipToParent !== "subagent" || environmentId !== b.environmentId ||
      !same(t, b, ["parentThreadId", "projectId", "providerInstanceId", "runtimeMode", "interactionMode"]) ||
      !same(s, b, ["providerInstanceId", "model"]) || !same(run, b, ["providerInstanceId", "model"])) return hold("t3-drift");
  if (!consistentOptions(s.options, b.driverKind, a.effort)) return hold("t3-options");
  if (base !== b.base || !/^[a-f0-9]{64}$/.test(workspace) ||
      (b.isolation === "shared" ? workspace !== b.workspace || (t.worktreePath != null && hash(t.worktreePath) !== workspace)
        : !t.worktreePath || hash(t.worktreePath) !== workspace || workspace === b.workspace || observation.parentWorkspace !== b.workspace)) return hold("workspace");
  if (s.hasPendingQuestion || s.pendingApproval != null || (t.pendingRequestCount != null && t.pendingRequestCount !== 0) ||
      !clear(t.pendingQuestionRequestIds)) return hold("waiting");
  if (!closed.includes(s.status) || s.status !== run.status || s.latestTerminalRunId !== a.runId ||
      s.latestTerminalStatus !== s.status || s.workState !== "result_available" || s.hasPendingChildRuns !== false ||
      s.hasPendingQuestion !== false || t.activeRunId != null || t.settled !== true ||
      (t.status != null && t.status !== "idle" && t.status !== s.status) ||
      (t.blockedOnThreadWait != null && t.blockedOnThreadWait !== false) || !clear(t.pendingBackgroundTasks)) return hold("unsettled");
  if (s.status !== "completed") return { action: "stopped", reason: s.status };
  const result = finalItem(read, s, a.runId, observation.terminalItemId);
  if (!result) return hold("recover-terminal-message");
  const executed = run.executedModel ?? s.executedModel;
  const direct = b.driverKind === "antigravity" && b.model === "gemini-4-neon";
  const applied = direct && /^gemini-4-neon-(low|medium|high|xhigh)$/.exec(executed);
  const observed = { executedModel: canonical(executed) ? executed : null, effort: applied ? applied[1] : null };
  const mismatch = direct ? observed.effort !== a.effort : executed !== b.model;
  const drift = executed && (mismatch || (s.executedModel && s.executedModel !== executed));
  return { action: "recovered", result, observed, ...(drift && { reason: "executed-model-mismatch" }) };
}

function finalItem(read, status, runId, terminalItemId) {
  if (!Array.isArray(read.items)) return;
  const items = read.items.filter(i => i?.runId === runId && i.type === "assistant_message");
  const [last, previous] = items.sort((a, b) => b.position - a.position);
  if (!last || last.createdBy !== "agent" || last.creationSource !== "provider" ||
      (last.visibility != null && last.visibility !== "local") || (last.status != null && last.status !== "completed") ||
      !Number.isSafeInteger(last.position) || previous?.position === last.position ||
      (terminalItemId != null && terminalItemId !== last.itemId) ||
      (status.summary == null && status.latestTerminalSummary == null && !terminalItemId) ||
      !t3Id(last.itemId) || last.textTruncated || last.nextTextOffset != null ||
      typeof last.text !== "string" || !last.text.trim() ||
      [status.summary, status.latestTerminalSummary].some(text => text != null && text !== last.text)) return;
  return { itemId: last.itemId, position: last.position, digest: hash(last.text) };
}

export function verifyT3(d, revision, worker, receipt, observeLaunch) {
  if (!opaque(revision) || !canonical(d.model) ||
      !["low", "medium", "high", "xhigh", "max"].includes(d.effort) ||
      receipt?.origin !== "runtime" || !ids.every(k =>
        (["taskId", "worker", "runId"].includes(k) ? t3Id : opaque)(receipt[k])) ||
      Object.keys(receipt).some(k => !ids.includes(k) && k !== "origin") || !["assign", "retain"].includes(d.action) ||
      d.ids?.length !== 1 || receipt.id !== d.ids[0] || receipt.worker !== worker ||
      receipt.attempt !== d.attempt || receipt.clientRequestId !== d.args?.clientRequestId ||
      (d.action === "retain" && d.worker !== worker) || d.revision !== revision ||
      d.route !== t3Key(d.binding) || d.model !== d.binding.model || d.provider !== d.binding.provider ||
      d.program || d.sandbox || d.effort === "persistent" || d.expectedEffort) return hold("reconnect-by-id");
  if (typeof observeLaunch !== "function") return hold("runtime-unverified");
  try {
    const actual = observeLaunch(worker);
    const evidence = attest({ ...receipt, revision, binding: d.binding, effort: d.effort }, actual);
    if (evidence.action !== "recovered") return evidence;
    return { action: "verified", id: receipt.id, route: d.route, worker, taskId: receipt.taskId,
      runId: receipt.runId, result: evidence.result };
  } catch { return hold("reconnect-by-id"); }
}

export function inspectHostT3(a, actual) {
  const b = a.binding;
  if (!same(actual, a, ids) || actual.revision !== a.revision || ![undefined, "runtime"].includes(actual.origin) ||
      !same(actual, b, ["driverKind", "environmentId", "permission", "isolation"]) ||
      actual.status?.model !== b.model || providerFor(actual.driverKind, actual.status.model) !== b.provider ||
      (actual.provider !== undefined && actual.provider !== b.provider)) return hold("reconnect-by-id");
  if (actual.effectiveEffort != null && actual.effectiveEffort !== a.effort) return hold("t3-drift");
  return inspectT3(a, actual);
}

function attest(a, actual) {
  const evidence = inspectHostT3(a, actual);
  if (evidence.action !== "recovered" || evidence.reason || !evidence.observed.executedModel ||
      (actual.effectiveEffort ?? evidence.observed.effort) !== a.effort) return hold(evidence.reason ?? "runtime-unverified");
  return evidence;
}

// Recheck live state even for an already verified owner. A saved flag
// cannot prove the thread is still ours, idle or suitable for this task.
export function readyT3(owner, binding, observeLaunch) {
  try {
    const prior = observeLaunch(owner.worker);
    const thread = prior?.read?.thread;
    return prior?.worker === owner.worker && prior.contextSuitable === true && !thread?.readOnly && !thread?.archived &&
      thread?.model === binding.model && attest({ ...prior, binding, effort: owner.effort }, prior).action === "recovered";
  } catch { return false; }
}
