// Stateless helper that expands compact live select/verify specs for route.mjs.
// Never persists host state and never copies decision fields into observed receipts.
import { readFileSync } from "node:fs";
import { routeKey } from "./bindings.mjs";
import { canonical, opaque } from "./recovery.mjs";
import { readOptionalFd3, route } from "./route.mjs";

export { routeKey };

const blocked = reason => ({ action: "blocked", reason });
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const fields = (row, names) => isObject(row) && Object.keys(row).every(name => names.includes(name));
const sortStrings = values => Array.isArray(values) && values.every(v => typeof v === "string")
  ? [...values].sort() : values;

const selectTopFields = [
  "client", "batch", "defaults", "tasks", "models", "access", "host", "constraints",
  "results", "quota", "budgets", "standards", "slots", "priority", "deadlineSeconds", "execution",
];
const taskDefaultFields = ["scope", "data", "endpoint", "tools", "effects", "checks", "dependencies", "resources"];
const taskFields = ["id", "outputs", "designCheck", ...taskDefaultFields];
const inlineConstraintFields = ["pin", "owner", "history", "engine", "review", "attempts"];
const sortedTaskArrayFields = ["tools", "effects", "dependencies", "resources"];

const hostFields = ["revision", "session", "sources", "routes", "grants", "checked", "authorizedSwarm", "routeDefaults"];
// Only non-privileged route plumbing may be shared via routeDefaults.
// Trust/authority/capability flags (original, independent, publication, tee, etc.) stay explicit per route.
const safeRouteDefaultFields = [
  "source", "provider", "account", "allowance", "ocxPool", "host", "tenant", "audience",
  "transport", "tool", "mode", "proof", "trust", "tools", "permission", "billing", "levels",
];

const verifyTopFields = ["decision", "revision", "session", "worker", "observed"];
// "route" is intentionally excluded so callers cannot copy decision.route into observed input.
const observedFields = [
  "origin", "id", "worker", "model", "effort", "provider", "account", "ocxPool", "host",
  "tenant", "audience", "transport", "tool", "mode", "tools", "permission", "engine",
  "program", "session", "runtime", "startedAt",
];

function expandHost(host) {
  if (!fields(host, hostFields)) return null;
  const { routeDefaults, sources, routes, ...rest } = host;
  if (routeDefaults !== undefined) {
    if (!fields(routeDefaults, safeRouteDefaultFields)) return null;
    if (routeDefaults.ocxPool !== undefined &&
        (routeDefaults.account !== undefined || routeDefaults.tenant !== undefined)) return null;
  }
  const expanded = { ...rest };
  if (sources !== undefined) {
    if (!Array.isArray(sources)) return null;
    expanded.sources = sources.map(source => {
      if (!isObject(source)) return source;
      return source.revision === undefined && host.revision !== undefined
        ? { ...source, revision: host.revision } : { ...source };
    });
  }
  if (routes !== undefined) {
    if (!Array.isArray(routes)) return null;
    const out = [];
    for (const row of routes) {
      if (!isObject(row)) return null;
      if (routeDefaults !== undefined) {
        const defaultOcx = routeDefaults.ocxPool !== undefined;
        const rowOcx = row.ocxPool !== undefined;
        const rowDirect = row.account !== undefined || row.tenant !== undefined;
        const defaultDirect = routeDefaults.account !== undefined || routeDefaults.tenant !== undefined;
        if ((defaultOcx && rowDirect) || (rowOcx && defaultDirect)) return null;
      }
      const merged = routeDefaults ? { ...routeDefaults } : {};
      for (const [k, v] of Object.entries(row)) {
        if (v !== undefined) merged[k] = v;
      }
      if (merged.tools !== undefined) merged.tools = sortStrings(merged.tools);
      out.push(merged);
    }
    expanded.routes = out;
  }
  return expanded;
}

export function expandSelect(spec) {
  if (!fields(spec, selectTopFields)) return blocked("invalid-request");
  const { defaults, tasks, constraints, host, ...rest } = spec;
  if (defaults !== undefined) {
    if (!fields(defaults, taskDefaultFields)) return blocked("invalid-request");
    for (const key of ["tools", "effects", "checks", "dependencies", "resources"]) {
      if (defaults[key] !== undefined && !Array.isArray(defaults[key])) return blocked("invalid-request");
    }
  }
  if (!Array.isArray(tasks) || !tasks.length) return blocked("invalid-request");
  if (constraints !== undefined && !Array.isArray(constraints)) return blocked("invalid-constraint");

  const mergedConstraints = [];
  const seenConstraintIds = new Set();
  for (const c of constraints ?? []) {
    if (!isObject(c) || typeof c.id !== "string" || seenConstraintIds.has(c.id)) {
      return blocked("invalid-constraint");
    }
    seenConstraintIds.add(c.id);
    mergedConstraints.push({ ...c });
  }

  const expandedTasks = [];
  const allowedTaskInputFields = [...taskFields, ...inlineConstraintFields];
  for (const raw of tasks) {
    if (!fields(raw, allowedTaskInputFields)) return blocked("invalid-request");
    const task = {};
    for (const key of taskFields) {
      const value = raw[key] !== undefined ? raw[key] : defaults?.[key];
      if (value !== undefined) {
        task[key] = sortedTaskArrayFields.includes(key) ? sortStrings(value) : Array.isArray(value) ? [...value] : value;
      }
    }
    if (task.dependencies === undefined) task.dependencies = [];
    if (task.effects === undefined) task.effects = [];
    expandedTasks.push(task);

    const inline = {};
    let hasInline = false;
    for (const key of inlineConstraintFields) {
      if (raw[key] !== undefined) {
        inline[key] = raw[key];
        hasInline = true;
      }
    }
    if (hasInline) {
      if (typeof task.id !== "string" || seenConstraintIds.has(task.id)) {
        return blocked("invalid-constraint");
      }
      seenConstraintIds.add(task.id);
      mergedConstraints.push({ id: task.id, ...inline });
    }
  }

  const packet = { ...rest, tasks: expandedTasks };
  if (mergedConstraints.length || constraints !== undefined) packet.constraints = mergedConstraints;
  if (host !== undefined) {
    const expandedHost = expandHost(host);
    if (!expandedHost) return blocked("invalid-request");
    packet.host = expandedHost;
  }
  return packet;
}

export function expandVerify(spec) {
  if (!fields(spec, verifyTopFields)) return blocked("invalid-request");
  const { decision, revision, session, worker, observed } = spec;
  if (!isObject(decision) || !opaque(revision) || !opaque(worker) ||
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
      if (!opaque(ocxPool)) return null;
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
