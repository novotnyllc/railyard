// Stateless helper that expands compact live select/verify specs for route.mjs.
// Never persists host state and never copies decision fields into observed receipts.
import { readFileSync } from "node:fs";
import { routeKey } from "./bindings.mjs";
import { canonical, opaque } from "./recovery.mjs";
import { readOptionalFd3, route } from "./route.mjs";

export { routeKey };

const blocked = reason => ({ action: "blocked", reason });
const forbiddenKeys = new Set(["__proto__", "constructor", "prototype"]);

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Reject non-plain prototypes and prototype-mutating keys throughout the input tree.
function isSafeTree(value, seen = new Set()) {
  if (value === null || typeof value !== "object") return true;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) if (!isSafeTree(item, seen)) return false;
    seen.delete(value);
    return true;
  }
  if (!isPlainObject(value)) return false;
  for (const key of Object.keys(value)) {
    if (forbiddenKeys.has(key) || !isSafeTree(value[key], seen)) return false;
  }
  seen.delete(value);
  return true;
}

const fields = (row, names) => isPlainObject(row) &&
  Object.keys(row).every(name => !forbiddenKeys.has(name) && names.includes(name));
const sortStrings = values => Array.isArray(values) && values.every(v => typeof v === "string")
  ? [...values].sort() : values;

const selectTopFields = [
  "client", "batch", "defaults", "tasks", "models", "access", "host", "constraints",
  "results", "quota", "budgets", "standards", "slots", "priority", "deadlineSeconds", "execution",
];
const taskDefaultFields = ["scope", "data", "endpoint", "tools", "effects", "checks", "dependencies", "resources"];
const taskFields = ["id", "outputs", "designCheck", ...taskDefaultFields];
const sortedTaskArrayFields = ["tools", "effects", "dependencies", "resources"];

const hostFields = ["revision", "session", "sources", "routes", "grants", "checked", "authorizedSwarm", "routeDefaults"];
// Only non-authority mechanical launcher plumbing may be shared via routeDefaults.
// Binding-specific identity, permission, trust, proof, billing, budget, and capability flags stay explicit per route.
const safeRouteDefaultFields = ["source", "host", "audience", "transport", "tool", "mode", "tools", "levels"];

const verifyTopFields = ["decision", "revision", "session", "worker", "observed"];
// "route" is intentionally excluded so callers cannot copy decision.route into observed input.
const observedFields = [
  "origin", "id", "worker", "model", "effort", "provider", "account", "ocxPool", "host",
  "tenant", "audience", "transport", "tool", "mode", "tools", "permission", "engine",
  "program", "session", "startedAt",
];

function safeMerge(base, override) {
  const out = {};
  if (base) {
    for (const [k, v] of Object.entries(base)) {
      if (v !== undefined) Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
    }
  }
  for (const [k, v] of Object.entries(override)) {
    if (v !== undefined) Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

function expandHost(host) {
  if (!fields(host, hostFields)) return null;
  const { routeDefaults, sources, routes, ...rest } = host;
  if (routeDefaults !== undefined && !fields(routeDefaults, safeRouteDefaultFields)) return null;
  const expanded = { ...rest };
  if (sources !== undefined) {
    if (!Array.isArray(sources)) return null;
    expanded.sources = sources.map(source => {
      if (!isPlainObject(source)) return source;
      return source.revision === undefined && host.revision !== undefined
        ? safeMerge(source, { revision: host.revision }) : safeMerge(null, source);
    });
  }
  if (routes !== undefined) {
    if (!Array.isArray(routes)) return null;
    const out = [];
    for (const row of routes) {
      if (!isPlainObject(row)) return null;
      if ((row.budget !== undefined || row.maximum !== undefined) && row.billing !== "metered") return null;
      const merged = safeMerge(routeDefaults, row);
      if (merged.tools !== undefined) merged.tools = sortStrings(merged.tools);
      out.push(merged);
    }
    expanded.routes = out;
  }
  return expanded;
}

export function expandSelect(spec) {
  if (!isSafeTree(spec) || !fields(spec, selectTopFields)) return blocked("invalid-request");
  const { defaults, tasks, constraints, host, ...rest } = spec;
  if (defaults !== undefined) {
    if (!fields(defaults, taskDefaultFields)) return blocked("invalid-request");
    for (const key of ["tools", "effects", "checks", "dependencies", "resources"]) {
      if (defaults[key] !== undefined && !Array.isArray(defaults[key])) return blocked("invalid-request");
    }
  }
  if (!Array.isArray(tasks) || !tasks.length) return blocked("invalid-request");
  if (constraints !== undefined && !Array.isArray(constraints)) return blocked("invalid-constraint");

  const expandedTasks = [];
  for (const raw of tasks) {
    // Keep tasks strictly work facts; authority-bearing constraints stay separate at top-level.
    if (!fields(raw, taskFields)) return blocked("invalid-request");
    const task = {};
    for (const key of taskFields) {
      const value = Object.hasOwn(raw, key) && raw[key] !== undefined
        ? raw[key] : (defaults && Object.hasOwn(defaults, key) ? defaults[key] : undefined);
      if (value !== undefined) {
        task[key] = sortedTaskArrayFields.includes(key) ? sortStrings(value) : Array.isArray(value) ? [...value] : value;
      }
    }
    // Never default effects to [] — missing effects must fail closed rather than silently disabling writer isolation.
    if (task.dependencies === undefined) task.dependencies = [];
    expandedTasks.push(task);
  }

  const packet = { ...rest, tasks: expandedTasks };
  if (constraints !== undefined) packet.constraints = constraints.map(c => isPlainObject(c) ? safeMerge(null, c) : c);
  if (host !== undefined) {
    const expandedHost = expandHost(host);
    if (!expandedHost) return blocked("invalid-request");
    packet.host = expandedHost;
  }
  return packet;
}

export function expandVerify(spec) {
  if (!isSafeTree(spec) || !fields(spec, verifyTopFields)) return blocked("invalid-request");
  const { decision, revision, session, worker, observed } = spec;
  if (!isPlainObject(decision) || !opaque(revision) || !opaque(worker) ||
      (session !== undefined && !opaque(session))) {
    return blocked("invalid-request");
  }
  if (!fields(observed, observedFields)) return blocked("invalid-receipt");
  if (observed.origin !== undefined && observed.origin !== "runtime") return blocked("invalid-receipt");
  if (!opaque(observed.id) || !opaque(observed.worker) || !canonical(observed.model) || !opaque(observed.effort)) {
    return blocked("invalid-receipt");
  }
  if (observed.startedAt !== undefined && (!Number.isSafeInteger(observed.startedAt) || observed.startedAt <= 0)) {
    return blocked("invalid-receipt");
  }
  const key = routeKey(observed);
  if (!key) return blocked("invalid-receipt");

  // Every receipt field is populated strictly from observed runtime data, never from decision.
  const receipt = {
    origin: "runtime",
    id: observed.id,
    worker: observed.worker,
    model: observed.model,
    effort: observed.effort,
    route: key,
    provider: observed.provider,
    ...(observed.ocxPool !== undefined
      ? { ocxPool: observed.ocxPool }
      : { account: observed.account, tenant: observed.tenant }),
    ...(observed.session != null && { session: observed.session }),
    ...(observed.program != null && { program: observed.program }),
    ...(observed.startedAt !== undefined && { startedAt: observed.startedAt }),
  };

  return {
    decision,
    revision,
    ...(session !== undefined && { session }),
    worker,
    receipt,
  };
}

export async function runPacket(spec, command = "select", options = {}) {
  if (command !== "select" && command !== "verify") return blocked("invalid-request");
  const packet = command === "verify" ? expandVerify(spec) : expandSelect(spec);
  if (packet.action === "blocked") return packet;
  return route(packet, command, options);
}

function parseCli(argv) {
  let command;
  let run = false;
  let ocxPool;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--run") {
      if (run) return null;
      run = true;
    } else if (arg === "--ocx-pool") {
      if (ocxPool !== undefined || i + 1 >= argv.length) return null;
      ocxPool = argv[++i];
      if (ocxPool.startsWith("-") || !opaque(ocxPool)) return null;
    } else if (!arg.startsWith("-") && command === undefined && (arg === "select" || arg === "verify")) {
      command = arg;
    } else {
      return null;
    }
  }
  command ??= "select";
  if (ocxPool !== undefined && (!run || command !== "select")) return null;
  return { command, run, ocxPool };
}

if (import.meta.main) {
  try {
    const parsed = parseCli(process.argv.slice(2));
    if (!parsed) throw new Error("usage");
    const spec = JSON.parse(readFileSync(0, "utf8"));
    if (!parsed.run) {
      console.log(JSON.stringify(parsed.command === "verify" ? expandVerify(spec) : expandSelect(spec)));
    } else {
      let report;
      try { if (parsed.ocxPool) report = await readOptionalFd3(); } catch {}
      const options = parsed.ocxPool ? { providerQuota: { ocxPool: parsed.ocxPool, report } } : {};
      console.log(JSON.stringify(await runPacket(spec, parsed.command, options)));
    }
  } catch (e) {
    console.log(JSON.stringify(blocked(e.code === "ERR_SQLITE_ERROR" ? "state-unavailable" : "invalid-request")));
  }
}
