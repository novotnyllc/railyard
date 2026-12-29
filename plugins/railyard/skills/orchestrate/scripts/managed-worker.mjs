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
  if (!Array.isArray(tasks) || !tasks.length || !Array.isArray(constraints) || options.preview) return blocked("invalid-request");
  const codex = client === "codex";
  const session = codex ? process.env.CODEX_THREAD_ID : client === "claude" && process.env.CLAUDE_CODE_SESSION_ID;
  if (!opaque(session)) return blocked("managed-session-unavailable");
  if (!Number.isInteger(process.getuid?.())) return blocked("state-unavailable");
  if (constraints.some(c => c?.history || c?.attempts?.length)) return blocked("runtime-unverified");
  if (codex ? input.host : !Array.isArray(input.host?.routes) || input.host.t3 ||
      input.host.routes.some(r => r?.transport !== "native" || r.tool !== "Agent")) {
    return blocked("managed-launch-unavailable");
  }
  if (codex) {
    try {
      const models = catalog();
      if (!models?.length) return blocked("catalog-unconfirmed");
      input = { ...input, models: models.map(nativeModel) };
    } catch { return blocked("catalog-unconfirmed"); }
  }

  const key = scope(client, session, process.cwd());
  // Commit the identities before ranking, including the unrestricted access comparison.
  const state = update(key, state => {
    if (!state.order) {
      while (state.pending.length < tasks.length) state.pending.push({ id: randomUUID() });
    }
    // Only explicit withdrawal by the active client can replace an unclaimed
    // reservation. A missing row, disputed listing or claimed failure cannot.
    if (codex) for (const slot of state.pending) {
      if (!slot?.model || slot.call) continue;
      const rows = input.models.filter(row => row.model === slot.model);
      if (rows.length && rows.every(row => row.provider === slot.provider && row.spawn === false)) {
        state.pending[state.pending.indexOf(slot)] = { id: randomUUID(), members: slot.members };
      }
    }
    return state;
  });
  if (constraints.some(c => {
    const owner = c?.owner;
    if (!owner) return false;
    const seen = state.owners[hash(owner.worker)];
    return !seen || seen.effort !== owner.effort ||
      (input.host ? seen.route !== owner.route : seen.model !== owner.model ||
        (owner.provider && owner.provider !== seen.provider));
  })) return blocked("runtime-unverified");
  if (state.order && state.order.length !== tasks.length) return blocked("pending-launch");
  // Existing names find their original places even after reordering. Only
  // unmatched names take the remaining places, in order, without a new draw.
  const names = tasks.map(task => hash(task?.id));
  const order = state.order ?? names;
  const remaining = order.map((_, i) => i).filter(i => !names.includes(order[i]));
  const positions = new Map(tasks.map((task, i) => {
    const known = order.indexOf(names[i]);
    return [task?.id, known < 0 ? remaining.shift() : known];
  }));
  const byPosition = state.pending.slice();
  for (const slot of state.pending) for (const i of slot?.members ?? []) byPosition[i] = slot;
  const slots = new Map([...positions].map(([id, i]) => [id, byPosition[i]]));
  const result = await select(input, "select", { ...options, slots });
  if (!result.decisions) return result;
  if (!codex && result.gaps) return blocked("catalog-unconfirmed");
  const planned = result.decisions.filter(d => d.action === "assign" && !d.selectionHold);
  for (const d of planned) {
    const slot = slots.get(d.ids[0]);
    if (!slot || slot.call || (d.binding && d.binding.transport !== "native") ||
        (codex ? d.args?.fork_turns !== "none" : d.tool !== "Agent") || d.args?.model !== d.model ||
        d.prepareOnly || d.handoff || d.program) return blocked("managed-launch-unavailable");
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
      Object.assign(slot, { model: d.model, provider: d.provider, route: d.route ?? null, effort: d.effort, args: d.args });
      d.marker = prefix + slot.id;
    }
    if (planned.length) {
      current.order = order.slice();
      for (const [id, i] of positions) current.order[i] = hash(id);
      current.pending = state.pending.slice(0, tasks.length).map(slot => slot?.members ? slot : null);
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
    const call = hash(tool_use_id);
    if (!slot?.args || input.program !== undefined || input.model_provider !== undefined ||
        slot.model !== input.model || input.effort !== slot.args.effort ||
        input.reasoning_effort !== slot.args.reasoning_effort || input.fork_turns !== slot.args.fork_turns) return false;
    if (hook_event_name === "PreToolUse") {
      if (slot.call) return false;
      slot.call = call;
      return true;
    }
    if (hook_event_name !== "PostToolUse" || slot.call !== call) return false;
    let response = event.tool_response;
    if (typeof response === "string") response = JSON.parse(response);
    const worker = client === "codex" ? response?.agent_id :
      ["completed", "async_launched"].includes(response?.status) && response.agentId;
    if (!opaque(worker) || response?.error || response?.isError) return false;
    state.owners[hash(worker)] = { model: slot.model, provider: slot.provider, effort: slot.effort, route: slot.route };
    state.pending[state.pending.indexOf(slot)] = null;
    if (!state.pending.some(Boolean)) {
      state.pending = [];
      delete state.order;
    }
    return true;
  });
}
