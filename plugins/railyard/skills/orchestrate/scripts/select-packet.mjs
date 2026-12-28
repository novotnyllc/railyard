// Stateless helper that expands compact live select/verify specs for route.mjs.
// Never persists host state and never copies decision fields into observed receipts.
import { readFileSync } from "node:fs";
import { t3Id } from "./t3.mjs";
import { routeKey } from "./bindings.mjs";
import { pooledSlug } from "./catalog.mjs";
import { canonical, opaque } from "./recovery.mjs";
import { readOptionalFd3, route } from "./route.mjs";

export { routeKey };

const blocked = reason => ({ action: "blocked", reason });
const forbiddenKeys = new Set(["__proto__", "constructor", "prototype"]);
const own = (obj, key) => obj !== null && obj !== undefined && Object.hasOwn(obj, key) ? obj[key] : undefined;
const setOwn = (obj, key, value) =>
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Validate and clone into null-prototype objects so prototype pollution, inherited setters,
// sparse/mutated arrays, symbols, accessors, non-enumerable properties, and cycles fail closed.
function sanitizeTree(value, seen = new Set()) {
  if (value === null || typeof value !== "object") return { ok: true, value };
  if (seen.has(value) || Object.getOwnPropertySymbols(value).length) return { ok: false };
  seen.add(value);
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) return { ok: false };
    const names = Object.getOwnPropertyNames(value);
    if (names.length !== value.length + 1) return { ok: false };
    const out = [];
    for (let i = 0; i < value.length; i++) {
      const desc = Object.getOwnPropertyDescriptor(value, String(i));
      if (!desc || !desc.enumerable || !Object.hasOwn(desc, "value")) return { ok: false };
      const item = sanitizeTree(desc.value, seen);
      if (!item.ok) return { ok: false };
      setOwn(out, String(i), item.value);
    }
    seen.delete(value);
    return { ok: true, value: out };
  }
  if (!isPlainObject(value)) return { ok: false };
  const out = Object.create(null);
  for (const key of Object.getOwnPropertyNames(value)) {
    if (forbiddenKeys.has(key)) return { ok: false };
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (!desc || !desc.enumerable || !Object.hasOwn(desc, "value")) return { ok: false };
    const child = sanitizeTree(desc.value, seen);
    if (!child.ok) return { ok: false };
    setOwn(out, key, child.value);
  }
  seen.delete(value);
  return { ok: true, value: out };
}

const fields = (row, names) => isPlainObject(row) &&
  Object.getOwnPropertyNames(row).every(name => !forbiddenKeys.has(name) && names.includes(name));
const sortStrings = values => Array.isArray(values) && values.every(v => typeof v === "string")
  ? [...values].sort() : values;

const selectTopFields = [
  "client", "batch", "defaults", "tasks", "models", "access", "host", "constraints",
  "results", "quota", "budgets", "standards", "versions", "slots", "priority", "deadlineSeconds", "execution",
];
const taskDefaultFields = ["scope", "data", "endpoint", "tools", "effects", "checks", "dependencies", "resources"];
const taskFields = ["id", "outputs", "designCheck", ...taskDefaultFields];
const sortedTaskArrayFields = ["tools", "effects", "dependencies", "resources"];

const hostFields = ["revision", "session", "sources", "routes", "grants", "checked", "authorizedSwarm", "routeDefaults", "t3"];
// Only non-authority mechanical launcher plumbing may be shared via routeDefaults.
// Binding-specific identity, permission, trust, proof, billing, budget, and capability flags stay explicit per route.
const safeRouteDefaultFields = ["source", "host", "audience", "transport", "tool", "mode", "tools", "levels"];

const verifyTopFields = ["decision", "revision", "session", "worker", "observed"];
// "route" is intentionally excluded so callers cannot copy decision.route into observed input.
const observedFields = [
  "origin", "id", "worker", "model", "effort", "provider", "account", "ocxPool", "host",
  "tenant", "audience", "transport", "tool", "mode", "tools", "permission", "engine",
  "program", "session", "sandbox", "startedAt",
];

function safeMerge(base, override) {
  const out = Object.create(null);
  if (base) {
    for (const [k, v] of Object.entries(base)) {
      if (v !== undefined) setOwn(out, k, v);
    }
  }
  for (const [k, v] of Object.entries(override)) {
    if (v !== undefined) setOwn(out, k, v);
  }
  return out;
}

function expandHost(host) {
  if (!fields(host, hostFields)) return null;
  const routeDefaults = own(host, "routeDefaults");
  const sources = own(host, "sources");
  const routes = own(host, "routes");
  const hostRevision = own(host, "revision");
  if (routeDefaults !== undefined && !fields(routeDefaults, safeRouteDefaultFields)) return null;
  const expanded = Object.create(null);
  for (const [k, v] of Object.entries(host)) {
    if (k !== "routeDefaults" && k !== "sources" && k !== "routes" && v !== undefined) setOwn(expanded, k, v);
  }
  if (sources !== undefined) {
    if (!Array.isArray(sources)) return null;
    setOwn(expanded, "sources", sources.map(source => {
      if (!isPlainObject(source)) return source;
      return own(source, "revision") === undefined && hostRevision !== undefined
        ? safeMerge(source, { revision: hostRevision }) : safeMerge(null, source);
    }));
  }
  if (routes !== undefined) {
    if (!Array.isArray(routes)) return null;
    const out = [];
    for (const row of routes) {
      if (!isPlainObject(row)) return null;
      if ((own(row, "budget") !== undefined || own(row, "maximum") !== undefined) && own(row, "billing") !== "metered") {
        return null;
      }
      const merged = safeMerge(routeDefaults, row);
      if (own(merged, "tools") !== undefined) setOwn(merged, "tools", sortStrings(merged.tools));
      out.push(merged);
    }
    setOwn(expanded, "routes", out);
  }
  return expanded;
}

// Native selection has one identity per model. Preserve conflicting rows as
// invalid entries so they cannot qualify through a duplicate or an owner.
export function nativeModel(row) {
  if (!isPlainObject(row) || row.slug === undefined) return row;
  const { slug, provider, levels, hidden, enabled, spawn, visibility } = row;
  if (!fields(row, ["slug", "provider", "levels", "default", "hidden", "enabled", "spawn", "visibility", "programs"]) ||
      !pooledSlug(provider, slug) || ![true, false].includes(enabled) || ![undefined, true, false].includes(spawn) ||
      ![undefined, "list", "hide"].includes(visibility) || ![undefined, false, true].includes(hidden)) {
    return { model: slug };
  }
  // A known disabled deployment still identifies an owner. A conflicting
  // duplicate stays visible to catalog() and fails its equality check.
  const unavailable = !enabled || spawn === false;
  if (unavailable && levels === undefined) return { model: slug, provider, levels: [], spawn: false };
  return { model: slug, provider, levels, ...(unavailable && { spawn: false }),
    ...(row.default !== undefined && { default: row.default }),
    ...((hidden || visibility === "hide") && { hidden: true }) };
}

export function expandSelect(rawSpec) {
  const sanitized = sanitizeTree(rawSpec);
  if (!sanitized.ok || !fields(sanitized.value, selectTopFields)) return blocked("invalid-request");
  const spec = sanitized.value;
  const defaults = own(spec, "defaults");
  const tasks = own(spec, "tasks");
  const constraints = own(spec, "constraints");
  const host = own(spec, "host");
  if (defaults !== undefined) {
    if (!fields(defaults, taskDefaultFields)) return blocked("invalid-request");
    for (const key of ["tools", "effects", "checks", "dependencies", "resources"]) {
      if (own(defaults, key) !== undefined && !Array.isArray(own(defaults, key))) return blocked("invalid-request");
    }
  }
  if (!Array.isArray(tasks) || !tasks.length) return blocked("invalid-request");
  if (constraints !== undefined) {
    if (!Array.isArray(constraints)) return blocked("invalid-constraint");
    const seenIds = new Set();
    for (const c of constraints) {
      const id = isPlainObject(c) ? own(c, "id") : undefined;
      if (typeof id !== "string" || seenIds.has(id)) return blocked("invalid-constraint");
      seenIds.add(id);
    }
  }

  const expandedTasks = [];
  for (const raw of tasks) {
    // Keep tasks strictly work facts; authority-bearing constraints stay separate at top-level.
    if (!fields(raw, taskFields)) return blocked("invalid-request");
    const task = Object.create(null);
    for (const key of taskFields) {
      const value = own(raw, key) !== undefined ? own(raw, key) : own(defaults, key);
      if (value !== undefined) {
        setOwn(task, key, sortedTaskArrayFields.includes(key) ? sortStrings(value) : Array.isArray(value) ? [...value] : value);
      }
    }
    // Never default effects to [] — missing effects must fail closed rather than silently disabling writer isolation.
    if (own(task, "dependencies") === undefined) setOwn(task, "dependencies", []);
    expandedTasks.push(task);
  }

  const packet = Object.create(null);
  for (const [k, v] of Object.entries(spec)) {
    if (k !== "defaults" && k !== "tasks" && k !== "constraints" && k !== "host" && v !== undefined) setOwn(packet, k, v);
  }
  setOwn(packet, "tasks", expandedTasks);
  if (Array.isArray(spec.models) && spec.models.some(row => row?.slug !== undefined)) {
    setOwn(packet, "models", spec.models.map(nativeModel));
  }
  if (constraints !== undefined) setOwn(packet, "constraints", constraints.map(c => safeMerge(null, c)));
  if (host !== undefined) {
    const expandedHost = expandHost(host);
    if (!expandedHost) return blocked("invalid-request");
    setOwn(packet, "host", expandedHost);
  }
  return packet;
}

export function expandVerify(rawSpec) {
  const sanitized = sanitizeTree(rawSpec);
  if (!sanitized.ok || !fields(sanitized.value, verifyTopFields)) return blocked("invalid-request");
  const spec = sanitized.value;
  const decision = own(spec, "decision");
  const revision = own(spec, "revision");
  const session = own(spec, "session");
  const worker = own(spec, "worker");
  const observed = own(spec, "observed");
  const validId = decision?.binding?.transport === "t3" ? t3Id : opaque;
  if (!isPlainObject(decision) || !opaque(revision) || !validId(worker) ||
      (session !== undefined && !validId(session))) {
    return blocked("invalid-request");
  }
  if (decision.binding?.transport === "t3") {
    if (!fields(observed, ["origin", "id", "attempt", "clientRequestId", "taskId", "worker", "runId"])) {
      return blocked("invalid-receipt");
    }
    return { decision, revision, worker, receipt: observed };
  }
  if (!fields(observed, observedFields)) return blocked("invalid-receipt");
  const origin = own(observed, "origin");
  const id = own(observed, "id");
  const obsWorker = own(observed, "worker");
  const model = own(observed, "model");
  const effort = own(observed, "effort");
  const startedAt = own(observed, "startedAt");
  if (origin !== undefined && origin !== "runtime") return blocked("invalid-receipt");
  if (!opaque(id) || !opaque(obsWorker) || !canonical(model) || !opaque(effort)) {
    return blocked("invalid-receipt");
  }
  if (startedAt !== undefined && (!Number.isSafeInteger(startedAt) || startedAt <= 0)) {
    return blocked("invalid-receipt");
  }
  const key = routeKey(observed);
  if (!key) return blocked("invalid-receipt");

  // Every receipt field is populated strictly from own observed runtime data, never from decision or prototypes.
  const provider = own(observed, "provider");
  const ocxPool = own(observed, "ocxPool");
  const account = own(observed, "account");
  const tenant = own(observed, "tenant");
  const obsSession = own(observed, "session");
  const program = own(observed, "program");
  const sandbox = own(observed, "sandbox");
  const receipt = Object.create(null);
  setOwn(receipt, "origin", "runtime");
  setOwn(receipt, "id", id);
  setOwn(receipt, "worker", obsWorker);
  setOwn(receipt, "model", model);
  setOwn(receipt, "effort", effort);
  setOwn(receipt, "route", key);
  setOwn(receipt, "provider", provider);
  if (ocxPool !== undefined) setOwn(receipt, "ocxPool", ocxPool);
  else {
    setOwn(receipt, "account", account);
    setOwn(receipt, "tenant", tenant);
  }
  if (obsSession != null) setOwn(receipt, "session", obsSession);
  if (program != null) setOwn(receipt, "program", program);
  if (sandbox != null) setOwn(receipt, "sandbox", sandbox);
  if (startedAt !== undefined) setOwn(receipt, "startedAt", startedAt);

  const out = Object.create(null);
  setOwn(out, "decision", decision);
  setOwn(out, "revision", revision);
  if (session !== undefined) setOwn(out, "session", session);
  setOwn(out, "worker", worker);
  setOwn(out, "receipt", receipt);
  return out;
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
