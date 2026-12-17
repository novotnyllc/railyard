// Only the host supplies restrictions and observations. The work describes deliverables.
import { isDeepStrictEqual } from "node:util";
import { canonical, opaque } from "./recovery.mjs";

const efforts = ["low", "medium", "high", "xhigh", "max"];
const dataClasses = ["public", "private", "regulated"];
const fields = (row, names) => row && typeof row === "object" && !Array.isArray(row) &&
  Object.keys(row).every(name => names.includes(name));
const unique = (values, valid = opaque) => Array.isArray(values) && values.every(valid) && new Set(values).size === values.length;
const blocked = reason => ({ action: "blocked", reason });

// Strongest required role wins. A recommendation cannot be hidden by a lookup.
const roles = [
  ["adversarial", "xhigh", ["adversarial-finding"]],
  ["architecture", "xhigh", ["architecture"]],
  ["planning", "xhigh", ["substantial-plan"]],
  ["review", "high", ["finding"]],
  ["acceptance", "high", ["acceptance"]],
  ["design", "high", ["design", "recommendation"]],
  ["planning", "high", ["plan"]],
  ["brainstorm", "high", ["brainstorm"]],
  ["selection", "high", ["model-choice"]],
  ["implementation", "medium", ["code"]],
  ["repair", "medium", ["repair"]],
  ["tests", "medium", ["tests"]],
  ["documentation", "medium", ["documentation"]],
  ["debug", "medium", ["diagnosis"]],
  ["research", "medium", ["comparison"]],
  ["integration", "low", ["integration"]],
  ["lookup", "low", ["fact", "limit", "check"]],
];
const outputs = roles.flatMap(([, , names]) => names);

function validTask(t) {
  return fields(t, ["id", "outputs", "scope", "effects", "checks", "dependencies", "data", "tools", "endpoint"]) &&
    opaque(t.id) && opaque(t.scope) && unique(t.outputs, v => outputs.includes(v)) && t.outputs.length &&
    unique(t.checks) && t.checks.length && unique(t.dependencies) && unique(t.effects, v => v === "write") &&
    dataClasses.includes(t.data) && unique(t.tools) && ["local", "external"].includes(t.endpoint);
}

function validConstraint(c) {
  const { pin, owner, history, engine, attempts = [] } = c;
  const setting = s => canonical(s.model) && efforts.includes(s.effort) && (s.provider === undefined || opaque(s.provider));
  return fields(c, ["id", "pin", "owner", "history", "engine", "review", "attempts"]) &&
    [undefined, "independent", "adversarial"].includes(c.review) &&
    (engine === undefined || opaque(engine)) &&
    (pin === undefined || (fields(pin, ["model", "provider", "effort", "originalUser"]) &&
      (pin.model === undefined || canonical(pin.model)) && (pin.provider === undefined || opaque(pin.provider)) &&
      (pin.effort === undefined || efforts.includes(pin.effort)) &&
      (pin.originalUser === undefined || (pin.originalUser === true && pin.model && pin.provider)))) &&
    (owner === undefined || (fields(owner, ["worker", "model", "provider", "effort", "independent"]) &&
      opaque(owner.worker) && setting(owner) && [undefined, true].includes(owner.independent))) &&
    (history === undefined || (fields(history, ["model", "provider", "effort"]) && setting(history) && !owner)) &&
    Array.isArray(attempts) && attempts.every(a => fields(a, ["model", "outcome"]) && canonical(a.model) && opaque(a.outcome));
}

function validAccess(a) {
  return fields(a, ["scope", "data", "tools", "providers"]) && opaque(a.scope) &&
    unique(a.data, v => dataClasses.includes(v)) && unique(a.tools) &&
    (a.providers === undefined || unique(a.providers));
}

function catalog(models) {
  const rows = new Map();
  for (const row of models) {
    if (!canonical(row?.model)) continue;
    const valid = fields(row, ["model", "provider", "levels", "default"]) &&
      (row.provider === undefined || opaque(row.provider)) &&
      unique(row.levels, level => [...efforts, "persistent", "ultra"].includes(level)) &&
      row.levels.length && (row.default === undefined || row.levels.includes(row.default));
    const prior = rows.get(row.model);
    rows.set(row.model, valid && (!rows.has(row.model) || isDeepStrictEqual(prior, row)) ? row : null);
  }
  return rows;
}

function derive(task, constraint, results) {
  const requested = [...task.outputs];
  if (constraint.review) requested.push(constraint.review === "adversarial" ? "adversarial-finding" : "finding");
  const [operation, floor] = roles.find(([, , names]) => names.some(name => requested.includes(name)));
  const review = requested.some(name => name === "finding" || name === "adversarial-finding");
  const conflict = results.find(r => r.conflict)?.conflict;
  const locked = ["high", "xhigh"].includes(floor);
  const target = conflict && review ? "xhigh" : conflict && !locked ? "high" : floor;
  return { task, constraint, operation, target, review, locked,
    conflict, satisfied: results.length === task.checks.length && results.every(r => r.status === "passed") };
}

function independent({ task, constraint }, constraints) {
  const { history, owner } = constraint;
  return !history && !task.effects.length &&
    task.outputs.every(name => ["finding", "adversarial-finding"].includes(name)) &&
    (!owner || (owner.independent && !constraints.some(c => c.id !== task.id && c.owner?.worker === owner.worker)));
}

function qualify(unit, rows, grant) {
  const { task, constraint, locked, review, target } = unit;
  const { owner, history, pin = {}, engine, attempts = [] } = constraint;
  if (task.endpoint === "external") return blocked("publication-authority");
  if (engine && engine !== "codex") return blocked("engine-lock");
  if (!grant?.data.includes(task.data) || !task.tools.every(t => grant.tools.includes(t))) return blocked("permission");
  if (attempts.some(a => a.outcome !== "not-started")) return blocked("reconcile-attempt");
  if (pin.originalUser && !review) return blocked("role-conflict");
  const astra = locked && !pin.originalUser;
  if (astra && ((pin.model && pin.model !== "gpt-6.3-astra") || (pin.provider && pin.provider !== "openai"))) {
    return blocked("role-conflict");
  }

  const candidates = [];
  const exclusions = new Set();
  function eligible(row) {
    const { model, provider } = row;
    if (astra && (model !== "gpt-6.3-astra" || (provider && provider !== "openai"))) return "role";
    if ((pin.model && pin.model !== model) || (pin.provider && pin.provider !== provider)) return "pin";
    if (history && (history.model !== model || (history.provider && history.provider !== provider))) return "history";
    if ((grant.providers && !grant.providers.includes(provider)) ||
        (model.startsWith("google-ai-plan/") && task.data !== "public")) return "data";
    if (attempts.some(a => a.model === model)) return "attempted";
    const effort = owner?.effort ?? history?.effort ?? pin.effort ??
      (target === "low" && !row.levels.includes(target) ? "medium" : target);
    if ((pin.effort && pin.effort !== effort) || efforts.indexOf(effort) < efforts.indexOf(target) ||
        (!owner && !row.levels.includes(effort))) return "unsupported-effort";
    candidates.push({ model, provider, effort, preferred: row.default === effort });
  }
  for (const row of owner ? [owner] : rows.values()) {
    const reason = row ? eligible(row) : "conflicting-or-invalid-model";
    if (reason) exclusions.add(reason);
  }
  if (!candidates.length) return blocked(owner ? "checkpoint-owner" : [...exclusions].join(",") || "missing-listing");
  return { candidates };
}

function decide(group) {
  const { constraint, candidates, target, conflict, operation } = group[0];
  const { owner } = constraint;
  const best = candidates.toSorted((a, b) =>
    efforts.indexOf(a.effort) - efforts.indexOf(b.effort) || b.preferred - a.preferred)[0];
  return { ids: group.map(u => u.task.id), operation, target, model: best.model, effort: best.effort,
    action: owner ? "retain" : "assign", ...(owner && { worker: owner.worker }),
    reason: owner ? "existing-owner" : constraint.pin ? "pin" : conflict ?? operation };
}

export function selectNative(input) {
  const { tasks, models = [], access = [], constraints = [], results = [] } = input;
  if (input.version !== 2 || input.client !== "codex" || !opaque(input.batch) ||
      !fields(input, ["version", "batch", "client", "tasks", "models", "access", "constraints", "results"]) ||
      !Array.isArray(tasks) || !tasks.length || !tasks.every(validTask) || !unique(tasks.map(t => t.id)) ||
      !Array.isArray(models) || !Array.isArray(access) || !access.every(validAccess) || !unique(access.map(a => a.scope)) ||
      !Array.isArray(constraints) || !Array.isArray(results)) return blocked("invalid-request");
  const tasksById = new Map(tasks.map(t => [t.id, t]));
  const rules = new Map();
  for (const c of constraints) {
    if (!tasksById.has(c?.id) || rules.has(c.id) || !validConstraint(c)) return blocked("invalid-constraint");
    rules.set(c.id, c);
  }
  const observations = new Map(tasks.map(t => [t.id, []]));
  for (const r of results) {
    if (!fields(r, ["id", "check", "status", "conflict"]) || !tasksById.get(r.id)?.checks.includes(r.check) ||
        observations.get(r.id).some(v => v.check === r.check) || !["passed", "failed"].includes(r.status) ||
        (r.conflict !== undefined && (r.status !== "failed" || !["contradiction", "dependency", "reasoning"].includes(r.conflict)))) {
      return blocked("invalid-result");
    }
    observations.get(r.id).push(r);
  }

  const pending = new Set([...tasksById.keys()].sort());
  const ordered = [];
  while (pending.size) {
    const ready = [...pending].filter(id => tasksById.get(id).dependencies.every(dep => tasksById.has(dep) && !pending.has(dep)));
    if (!ready.length) return blocked("invalid-dependencies");
    for (const id of ready) {
      pending.delete(id);
      ordered.push(derive(tasksById.get(id), rules.get(id) ?? {}, observations.get(id)));
    }
  }

  const rows = catalog(models);
  const groups = new Map(), complete = new Set(), writers = new Map();
  for (const { task, constraint, satisfied } of ordered) {
    if (!satisfied && task.effects.length && constraint.owner) writers.set(task.scope, task.id);
  }
  const decisions = [];
  for (const unit of ordered) {
    const { task, operation, target, locked, satisfied, constraint } = unit;
    const { id, scope } = task;
    const skip = outcome => decisions.push({ ids: [id], operation, target, ...outcome });
    if (!task.dependencies.every(dep => complete.has(dep))) {
      skip({ action: "defer", reason: "dependency" });
      continue;
    }
    if (unit.review && !independent(unit, constraints)) {
      skip(blocked("independent-review"));
      continue;
    }
    const { owner, pin, history, attempts, engine } = constraint;
    // A passed check cannot override known evidence of an unqualified owner.
    const result = satisfied && !owner ? null : qualify(unit, rows, access.find(a => a.scope === scope));
    if (result?.action === "blocked") {
      skip(result);
      continue;
    }
    if (satisfied) {
      complete.add(id);
      skip({ action: "reuse", reason: "checks-passed" });
      continue;
    }
    const key = locked || owner || pin || history || attempts?.length || unit.conflict ? id :
      JSON.stringify([scope, task.data, task.tools.toSorted(), task.effects, operation, target, engine]);
    if (task.effects.length && writers.has(scope) && writers.get(scope) !== key) {
      skip({ action: "defer", reason: "writer-in-scope" });
      continue;
    }
    if (task.effects.length) writers.set(scope, key);
    if (!groups.has(key)) {
      groups.set(key, []);
      decisions.push(groups.get(key));
    }
    groups.get(key).push({ ...unit, ...result });
  }
  return { version: 2, batch: input.batch, decisions: decisions.map(d => Array.isArray(d) ? decide(d) : d) };
}
