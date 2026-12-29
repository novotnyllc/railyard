// The host owns the draw and the outstanding launch, independently of task labels.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { isAbsolute } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { nativeModel, projectCodex } from "./catalog.mjs";
import { opaque } from "./recovery.mjs";
import { transaction } from "./selection-data.mjs";

const blocked = reason => ({ action: "blocked", reason });
const hash = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const prefix = "Railyard-Managed: v1; assignment=";

function scope(client, session, cwd) {
  if (!opaque(session) || !isAbsolute(cwd)) throw Error();
  return hash(client, session, realpathSync.native(cwd));
}

// Keep session, workspace, call and worker identities out of the private store.
function update(key, fn) {
  return transaction((_, db) => {
    db.exec("CREATE TABLE IF NOT EXISTS dispatch (scope TEXT PRIMARY KEY, updated INTEGER, state TEXT)");
    db.exec("DELETE FROM dispatch WHERE updated < unixepoch() - 86400");
    const row = db.prepare("SELECT state FROM dispatch WHERE scope=?").get(key);
    const state = row ? JSON.parse(row.state) : { pending: [], owners: {} };
    const result = fn(state);
    if (result === false) return false;
    db.prepare("INSERT OR REPLACE INTO dispatch VALUES (?, unixepoch(), ?)").run(key, JSON.stringify(state));
    return result;
  });
}

function catalog() {
  const out = execFileSync("codex", ["debug", "models"], {
    stdio: ["ignore", "pipe", "ignore"], encoding: "utf8", timeout: 10000, maxBuffer: 32 * 1024 * 1024,
  });
  return projectCodex(JSON.parse(out)).models;
}

export async function managedDispatch(input, options, select) {
  const { client, tasks, constraints = [] } = input;
  const started = Date.now() / 1000;
  if (!Array.isArray(tasks) || !tasks.length || !Array.isArray(constraints) || options.preview) return blocked("invalid-request");
  const codex = client === "codex";
  const session = codex ? process.env.CODEX_THREAD_ID : client === "claude" && process.env.CLAUDE_CODE_SESSION_ID;
  if (!opaque(session)) return blocked("managed-session-unavailable");
  if (!Number.isInteger(process.getuid?.())) return blocked("state-unavailable");
  if (codex ? input.host : !Array.isArray(input.host?.routes) || input.host.t3 ||
      input.host.routes.some(r => r?.transport !== "native" || r.tool !== "Agent")) {
    return blocked("managed-launch-unavailable");
  }
  if (codex) {
    let models;
    try { models = catalog()?.map(nativeModel); } catch {}
    input = { ...input, models: models ?? [] };
  }

  const key = scope(client, session, process.cwd());
  // Commit the identities before ranking, including the unrestricted access comparison.
  const state = update(key, state => {
    // Expired, unclaimed work may start a new time box. Rotate the markers
    // but keep the models so a short caller deadline cannot buy a fresh draw.
    if (state.labels && state.pending.every(s => !s || (!s.call && s.deadline != null && s.deadline <= started))) {
      state.renew = true;
    }
    if (!state.labels || state.renew) {
      while (state.pending.length < tasks.length) state.pending.push({ id: randomUUID() });
    }
    // Recheck eligibility on every submission, keeping the draw on a hold.
    // A concurrent older comparison must not restore stale permission.
    state.revision = (state.revision ?? 0) + 1;
    for (const slot of state.pending) if (slot && !slot.call) delete slot.args;
    // Only explicit withdrawal by the active client can replace an unclaimed
    // reservation. A missing row, disputed listing or claimed failure cannot.
    if (codex) for (const [i, slot] of state.pending.entries()) {
      if (!slot?.model || slot.call) continue;
      const rows = input.models.filter(row => row.model === slot.model);
      if (rows.length && rows.every(row => row.provider === slot.provider && row.spawn === false)) {
        state.pending[i] = { id: randomUUID(), members: slot.members, deadline: slot.deadline };
      }
    }
    return state;
  });
  if (constraints.some(c => c?.history || c?.attempts?.length)) return blocked("runtime-unverified");
  if (codex && !input.models.length) return blocked("catalog-unconfirmed");
  if (constraints.some(c => {
    const owner = c?.owner;
    if (!owner) return false;
    const seen = state.owners[hash(owner.worker)];
    const task = tasks.find(t => t?.id === c.id);
    const review = !!c.review || task?.outputs?.some?.(v => v === "finding" || v === "adversarial-finding");
    return !seen || seen.review !== review || (owner.independent && !seen.review) || seen.effort !== owner.effort ||
      (input.host ? seen.route !== owner.route : seen.model !== owner.model ||
        (owner.provider && owner.provider !== seen.provider));
  })) return blocked("runtime-unverified");
  // Remember every alias until launch. Forgetting an old name lets a sequence
  // of temporary renames swap two already committed assignments.
  const byPosition = state.pending.slice();
  for (const slot of state.pending) for (const i of slot?.members ?? []) byPosition[i] = slot;
  const free = new Set(byPosition.keys());
  // After a partial launch accept the original batch or exactly the unclaimed work.
  if (state.labels && !state.renew && tasks.length !== free.size) {
    for (const [i, slot] of byPosition.entries()) if (!slot || slot.call) free.delete(i);
    if (tasks.length !== free.size) return blocked("pending-launch");
  }
  const known = tasks.map(t => state.labels?.[hash(t?.id)]);
  for (const i of known) if (i !== undefined && !free.delete(i)) return blocked("pending-launch");
  const unused = free.values();
  const positions = new Map(tasks.map((task, i) => [task?.id, known[i] ?? unused.next().value]));
  // Rebase the previous places only after resolving all known names. A
  // renewal can then grow, shrink or reorder a batch without swapping models.
  let { pending, labels = {} } = state;
  if (state.renew) {
    const moved = new Map([...positions.values()].map((old, i) => [old, i]));
    labels = Object.fromEntries(Object.entries(labels).filter(([, old]) => moved.has(old))
      .map(([label, old]) => [label, moved.get(old)]));
    pending = tasks.map((task, i) => {
      const prior = byPosition[positions.get(task.id)];
      positions.set(task.id, i);
      return prior?.model ? { id: randomUUID(), model: prior.model, provider: prior.provider, route: prior.route }
        : { id: prior?.id ?? randomUUID() };
    });
  }
  const slots = new Map([...positions].map(([id, i]) => [id, state.renew ? pending[i] : byPosition[i]]));
  const result = await select(input, "select", { ...options, slots });
  if (!result.decisions) return result;
  if (!codex && result.gaps) return blocked("catalog-unconfirmed");
  const planned = result.decisions.filter(d => d.action === "assign" && !d.selectionHold);
  const cutoff = Math.min(result.deadline ?? Infinity, started + (input.deadlineSeconds ?? Infinity));
  if (state.renew && !Number.isFinite(cutoff)) return blocked("deadline");
  for (const d of planned) {
    const slot = slots.get(d.ids[0]);
    if (!slot || slot.call || (d.binding && d.binding.transport !== "native") ||
        (codex ? d.args?.fork_turns !== "none" : d.tool !== "Agent") || d.args?.model !== d.model ||
        d.prepareOnly || d.handoff || d.program) return blocked("managed-launch-unavailable");
    if (Date.now() / 1000 >= Math.min(cutoff, slot.deadline ?? Infinity)) return blocked("deadline");
    if (slot.members && (slot.members.length !== d.ids.length || d.ids.some(id => slots.get(id) !== slot))) {
      return blocked("pending-launch");
    }
    if (slot.model && (slot.model !== d.model || slot.route !== (d.route ?? null))) return blocked("pending-launch");
  }
  // Recheck the snapshot after asynchronous host work. Never publish a losing proposal.
  const saved = update(key, current => {
    if (!isDeepStrictEqual(current, state)) return false;
    for (const d of planned) {
      const slot = slots.get(d.ids[0]);
      slot.members = d.ids.map(id => positions.get(id));
      slot.review = d.operation === "review" || d.operation === "adversarial";
      const deadline = Math.min(cutoff, slot.deadline ?? Infinity);
      slot.deadline = Number.isFinite(deadline) ? deadline : null;
      Object.assign(slot, { model: d.model, provider: d.provider, route: d.route ?? null, effort: d.effort, args: d.args });
      d.marker = prefix + slot.id;
    }
    if (planned.length) {
      delete current.renew;
      current.labels = labels;
      for (const [id, i] of positions) current.labels[hash(id)] = i;
      if (!state.labels) pending.length = tasks.length;
      current.pending = pending.map(slot => slot?.members ? slot : null);
    }
    return true;
  });
  return saved ? result : blocked("pending-launch");
}

export function launchEvent(event, id, client) {
  const { session_id, cwd, tool_input: input, tool_use_id, hook_event_name } = event;
  if (!tool_use_id || typeof tool_use_id !== "string") return false;
  const key = scope(client, session_id, cwd);
  return update(key, state => {
    const slot = state.pending.find(s => s?.id === id);
    const call = hash(event.tool_name, tool_use_id, input.task_name);
    if (!slot?.args || input.program !== undefined || input.model_provider !== undefined ||
        slot.model !== input.model || input.effort !== slot.args.effort ||
        input.reasoning_effort !== slot.args.reasoning_effort || input.fork_turns !== slot.args.fork_turns) return false;
    if (hook_event_name === "PreToolUse") {
      if (slot.call || (slot.deadline !== null && Date.now() / 1000 >= slot.deadline)) return false;
      slot.call = call;
      return true;
    }
    if (hook_event_name !== "PostToolUse" || slot.call !== call) return false;
    let response = event.tool_response;
    if (typeof response === "string") response = JSON.parse(response);
    if (!response || response.error || response.isError || response.success === false) return false;
    let worker = client === "codex" ? response.agent_id :
      ["completed", "async_launched"].includes(response.status) && response.agentId;
    // Named Codex tasks return their canonical path and nickname instead of an ID.
    if (!worker && event.tool_name === "start_delegated_task" && opaque(input.task_name) &&
        response.task_name === "/root/" + input.task_name) worker = input.task_name;
    if (!opaque(worker)) return false;
    const { model, provider, effort, route, review } = slot;
    state.owners[hash(worker)] = { model, provider, effort, route, review };
    state.pending[state.pending.indexOf(slot)] = null;
    if (!state.pending.some(Boolean)) {
      state.pending = [];
      delete state.labels;
    }
    return true;
  });
}
