// Only the host supplies restrictions and observations. The work describes deliverables.
import { isDeepStrictEqual } from "node:util";
import { canonical, opaque, pool, bound, snapshot as aggregateSnapshot } from "./recovery.mjs";
import { selectionData } from "./selection-data.mjs";
import { applies } from "./quota.mjs";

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
  return fields(t, ["id", "outputs", "scope", "effects", "resources", "checks", "dependencies", "data", "tools", "endpoint"]) &&
    opaque(t.id) && opaque(t.scope) && unique(t.outputs, v => outputs.includes(v)) && t.outputs.length &&
    unique(t.checks) && t.checks.length && unique(t.dependencies) && unique(t.effects, v => v === "write") &&
    (t.resources === undefined || unique(t.resources)) && dataClasses.includes(t.data) && unique(t.tools) && ["local", "external"].includes(t.endpoint);
}

function validConstraint(c) {
  const { pin, owner, history, engine, attempts = [] } = c;
  const setting = s => canonical(s.model) && (s.provider === undefined || opaque(s.provider)) &&
    (efforts.includes(s.effort) || (s === owner && s.model === "gpt-6.3-astra" && s.effort === "persistent"));
  return fields(c, ["id", "pin", "owner", "history", "engine", "review", "attempts"]) &&
    [undefined, "independent", "adversarial"].includes(c.review) &&
    (engine === undefined || opaque(engine)) &&
    (pin === undefined || (fields(pin, ["model", "provider", "effort", "originalUser"]) &&
      (pin.model === undefined || canonical(pin.model)) && (pin.provider === undefined || opaque(pin.provider)) &&
      (pin.effort === undefined || efforts.includes(pin.effort)) &&
      (pin.originalUser === undefined || (pin.originalUser === true && pin.model && pin.provider)))) &&
    (owner === undefined || (fields(owner, ["worker", "model", "provider", "effort", "independent", "reserved"]) &&
      [undefined, true].includes(owner.reserved) &&
      opaque(owner.worker) && setting(owner) && [undefined, true].includes(owner.independent))) &&
    (history === undefined || (fields(history, ["model", "provider", "effort"]) && setting(history) && !owner)) &&
    Array.isArray(attempts) && attempts.every(a => fields(a, a?.outcome === "quota-stopped" ?
      ["model", "outcome", "released", "reconciled"] : ["model", "outcome"]) && canonical(a.model) && opaque(a.outcome));
}

function validAccess(a) {
  return fields(a, ["scope", "data", "tools", "providers", "billing", "budget", "maximum"]) && opaque(a.scope) &&
    [undefined, "included", "metered"].includes(a.billing) &&
    (a.billing === "metered" || (a.budget === undefined && a.maximum === undefined)) &&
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
      (row.default === undefined || row.levels.includes(row.default));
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

// Exact serving contracts only. This predicts effort, never a runtime observation.
function expectedEffort({ provider, model }, effort) {
  if (provider === "Abliterator" && model === "Abliterator/deepseek-v4.1-flash-abliterated") {
    return effort === "xhigh" ? "high" : effort;
  }
  if (provider === "deepseek" && (model === "deepseek-flash" || model === "deepseek-v4-pro")) {
    return ["medium", "xhigh"].includes(effort) ? "high" : effort;
  }
}

function qualify(unit, rows, grant, aliases) {
  const { task, constraint, locked, review, target } = unit;
  const { owner, history, pin = {}, engine, attempts = [] } = constraint;
  if (task.endpoint === "external") return blocked("publication-authority");
  if (engine && engine !== "codex") return blocked("engine-lock");
  if (!grant?.data.includes(task.data) || !task.tools.every(t => grant.tools.includes(t))) return blocked("permission");
  if (pin.originalUser && !review) return blocked("role-conflict");
  const astra = locked && !pin.originalUser;
  if (astra && ((pin.model && pin.model !== "gpt-6.3-astra") || (pin.provider && pin.provider !== "openai"))) {
    return blocked("role-conflict");
  }

  // Account for an already active specialized checker without routing its continuation.
  const specialized = owner?.effort === "persistent";
  if (specialized && (task.effects.length || task.outputs.length !== 1 || unit.operation !== "acceptance")) {
    return blocked("checkpoint-owner");
  }
  const candidates = [];
  const exclusions = new Set();
  function eligible(row) {
    const { model, provider } = row;
    const binding = aliases.get(model);
    if (binding === null || (binding && provider && binding.provider !== provider)) return "provider-conflict";
    if (astra && (model !== "gpt-6.3-astra" || (provider && provider !== "openai") ||
        (binding && binding.provider !== "openai"))) return "role";
    if ((pin.model && pin.model !== model) || (pin.provider && pin.provider !== provider)) return "pin";
    if (history && (history.model !== model || (history.provider && history.provider !== provider))) return "history";
    if ((grant.providers && !grant.providers.includes(provider)) ||
        (model.startsWith("google-ai-plan/") && task.data !== "public")) return "data";
    if (attempts.some(a => a.model === model)) return "attempted";
    if (!owner && !row.levels.length) return "no-adjustable-effort";
    const effort = owner?.effort ?? history?.effort ?? pin.effort ??
      (target === "low" && !row.levels.includes(target) ? "medium" : target);
    // An association can constrain effort. It cannot supply a grant or satisfy a provider pin.
    const expected = expectedEffort(binding ?? row, effort);
    const effective = expected ?? effort;
    if ((pin.effort && (pin.effort !== effort || pin.effort !== effective)) ||
        (!specialized && efforts.indexOf(effective) < efforts.indexOf(target)) ||
        (!owner && !row.levels.includes(effort))) return "unsupported-effort";
    candidates.push({ model, provider, effort, expected, preferred: row.default === effort });
  }
  for (const row of owner ? [owner] : rows.values()) {
    const reason = row ? eligible(row) : "conflicting-or-invalid-model";
    if (reason) exclusions.add(reason);
  }
  if (!candidates.length) return blocked(owner ? "checkpoint-owner" : [...exclusions].join(",") || "missing-listing");
  return { candidates };
}

const number = value => Number.isFinite(value) && value >= 0;
const money = value => Number.isSafeInteger(value) && value >= 0;
const checker = unit => unit.review || unit.operation === "acceptance";
const keyFor = ids => JSON.stringify(ids.toSorted());
const idsOf = group => group.map(unit => unit.task.id);
const modes = ["balanced", "prefer-alternates", "reserve", "finish"];

function groupKey({ task, constraint, locked, conflict, operation, target }) {
  const { pin, history, attempts, engine, owner } = constraint;
  if (locked || pin || history || attempts?.length || conflict) return task.id;
  return JSON.stringify([task.scope, task.data, task.tools.toSorted(), task.effects, operation, target, engine,
    owner?.worker, owner?.model, owner?.provider, owner?.effort]);
}

const unresolved = ({ attempts }) => attempts?.some(a => a.outcome !== "not-started" &&
  !(a.outcome === "quota-stopped" && a.released === true && a.reconciled === true));

const qualityBasis = basis => /^(?:parts:)?(?:local|attempt)-v1\b/.exec(basis)?.[0] ?? basis;

// Compare the ends of 95% Wilson intervals before excluding a peer on observed quality.
function bound95({ capability: p, count: n }, sign) {
  const z = 1.96;
  const offset = z * z / (4 * n);
  return (p + 2 * offset + sign * z * Math.sqrt((p * (1 - p) + offset) / n)) / (1 + 4 * offset);
}

function frontier(choices, { priority, deadlineSeconds }) {
  const dimensions = ["pressure", "work", "elapsed", "capability"];
  const compare = (a, b, k) => k === "capability" ? b[k] - a[k] : a[k] - b[k];
  // Whole jobs, attempts and each benchmark index have different quality bases.
  const eligible = choices.filter(b => !b.count || !choices.some(a =>
    a.standard === b.standard && a.count && a.capability > b.capability &&
    (!b.capability || bound95(a, -1) > bound95(b, 1))));
  const comparable = (a, b, k) => k === "pressure" || a.basis === b.basis ||
    (k !== "work" && a.standard === b.standard);
  const peers = eligible.filter(b => !eligible.some(a => {
    if (dimensions.some(k => number(a[k]) !== number(b[k]))) return false;
    const known = dimensions.filter(k => number(a[k]) && comparable(a, b, k));
    return known.every(k => compare(a, b, k) <= 0) && known.some(k => compare(a, b, k) < 0);
  }));
  const metrics = dimensions.filter(k => peers.every(c => number(c[k]) && comparable(c, peers[0], k)));
  const shared = peers.every(c => c.poolLoad !== undefined);
  const first = priority === "time" ? "elapsed" : priority;
  if (metrics.includes(first)) metrics.unshift(metrics.splice(metrics.indexOf(first), 1)[0]);
  return peers.toSorted((a, b) => {
    if (deadlineSeconds !== undefined && metrics.includes("elapsed")) {
      const late = Number(a.elapsed > deadlineSeconds) - Number(b.elapsed > deadlineSeconds);
      if (late) return late;
    }
    for (const key of metrics) {
      const d = compare(a, b, key);
      if (d) return d;
    }
    return efforts.indexOf(a.expected ?? a.effort) - efforts.indexOf(b.expected ?? b.effort) ||
      (shared && a.poolLoad - b.poolLoad) || a.modelLoad - b.modelLoad || b.preferred - a.preferred;
  })[0];
}

// A budget or a window belongs to the whole batch, including future required checks.
function charges(input, grant, binding, snapshot, demand, group) {
  const items = [];
  if (grant.billing === "metered") {
    const matches = input.budgets?.filter(b => b?.id === grant.budget);
    const budget = matches?.length === 1 && matches[0];
    if (budget?.exclusive !== true || !opaque(grant.budget) ||
        ![budget.limit, budget.reserved, budget.committed, grant.maximum].every(money) || !grant.maximum) return;
    const owner = group?.[0].constraint.owner;
    const records = budget.reservations ?? [];
    if (!Array.isArray(records) || !records.every(r => money(r?.amount) && unique(r.ids)) ||
        records.reduce((n, r) => n + r.amount, 0) > budget.reserved) return;
    const carried = owner && records.find(r => r.worker === owner.worker && r.model === owner.model &&
      r.effort === owner.effort && r.provider === owner.provider && keyFor(r.ids) === keyFor(idsOf(group)));
    items.push(["budget:" + grant.budget, Math.max(0, grant.maximum - (carried?.amount ?? 0)),
      budget.limit - budget.reserved - budget.committed]);
  }
  if (binding && snapshot) {
    const windows = snapshot.windows(binding);
    for (const [name, value] of Object.entries(windows)) {
      if (!applies(name, binding.model) || !number(value?.remaining)) continue;
      items.push([pool(binding) + ":" + name, number(demand?.[name]) ? demand[name] : null, value.remaining]);
    }
  }
  return items;
}

function commit(choice, balance) {
  for (const [key, used] of choice.charges) {
    if (used !== null) balance.set(key, (balance.get(key) ?? 0) + used);
  }
}

function estimateGroup(group, { standards, lookup }, settings, integration) {
  const standard = standards.get(keyFor(idsOf(group)));
  if (group.length === 1) {
    const { operation, task } = group[0];
    const check = standard?.check ?? (task.checks.length === 1 ? task.checks[0] : undefined);
    return check && lookup({ ...settings, workload: standard?.workload ?? operation, check });
  }
  if (integration) return standard && lookup({ ...settings, workload: "integration", check: standard.check });
  const whole = standard && lookup({ ...settings, workload: standard.workload, check: standard.check });
  // Use a whole observation or its parts for each window, never both.
  const parts = group.map(unit => estimateGroup([unit], { standards, lookup }, settings));
  const demand = {};
  for (const part of parts) {
    for (const [window, amount] of Object.entries(part?.demand ?? {})) {
      if (number(amount)) demand[window] = (demand[window] ?? 0) + amount;
    }
  }
  if (whole) return { ...whole, demand: { ...demand, ...whole.demand } };
  const estimate = { demand };
  const standardBasis = qualityBasis(parts[0]?.basis);
  if (standardBasis && parts.every(p => qualityBasis(p?.basis) === standardBasis)) {
    const sameUnits = parts.every(p => p.basis === parts[0].basis);
    estimate.basis = "parts:" + (sameUnits ? parts[0].basis : standardBasis);
    if (sameUnits && parts.every(p => number(p.work))) estimate.work = parts.reduce((sum, p) => sum + p.work, 0);
    if (parts.every(p => number(p.elapsed))) estimate.elapsed = parts.reduce((sum, p) => sum + p.elapsed, 0);
    if (parts.every(p => number(p.capability))) {
      const weakest = parts.reduce((a, b) => a.capability <= b.capability ? a : b);
      estimate.capability = weakest.capability;
      estimate.count = weakest.count;
    }
  }
  return estimate;
}

function selectGroup(group, balance, context, integration, mandatory = false) {
  const { input, snapshot, aliases } = context;
  const { grant } = group[0];
  const shortfalls = new Set();
  const candidates = integration ? [integration] : group[0].candidates;
  const choices = [];
  for (const { model, provider, effort, expected, preferred } of candidates) {
    const binding = aliases.get(model);
    const mode = binding && snapshot?.mode(binding);
    if (["exhausted", "unresolved-limit"].includes(mode)) continue;
    const pressure = Math.max(0, modes.indexOf(mode));
    const estimate = estimateGroup(group, context, {
      harness: "codex", model, effort: expected ?? effort, ...(binding && { pool: binding }),
    }, integration);
    const items = charges(input, grant, binding, snapshot, estimate?.demand, integration ? undefined : group);
    if (!items) continue;
    const modelKey = "model:" + model;
    const poolKey = binding && "pool:" + pool(binding);
    items.push([modelKey, 1, Infinity]);
    if (poolKey) items.push([poolKey, 1, Infinity]);
    const deficits = items.filter(([key, used, limit]) => {
      const available = limit - (balance.get(key) ?? 0);
      return used === null ? available <= 0 : used > available;
    });
    if (deficits.length) {
      for (const [key] of deficits) shortfalls.add(key);
      continue;
    }
    const { basis, elapsed, work, capability, count } = estimate ?? {};
    choices.push({ model, provider, effort, expected, preferred, pressure, charges: items, group,
      modelLoad: balance.get(modelKey) ?? 0, poolLoad: poolKey && (balance.get(poolKey) ?? 0),
      basis, elapsed, work, capability, count, standard: qualityBasis(basis) });
  }
  if (choices.length) return frontier(choices, input);
  if (mandatory) for (const key of shortfalls) balance.set(key, Infinity);
}

// Ready pieces have no unresolved dependencies. Checks can depend on one another.
function planCost(pieces, integration, checks, slots) {
  const lane = Array(slots).fill(0);
  let work = 0;
  for (const piece of pieces) {
    lane[0] += piece.elapsed;
    lane.sort((a, b) => a - b);
    work += piece.work;
  }
  const ready = lane.at(-1) + (integration?.elapsed ?? 0);
  const finished = new Map(), workers = new Map();
  lane.fill(ready);
  for (const check of checks) {
    const { task, constraint } = check.group[0];
    const worker = constraint.owner?.worker;
    const start = Math.max(lane[0], workers.get(worker) ?? 0,
      ...task.dependencies.map(id => finished.get(id) ?? ready));
    const end = start + check.elapsed;
    lane[0] = end;
    lane.sort((a, b) => a - b);
    finished.set(task.id, end);
    if (worker) workers.set(worker, end);
    work += check.work;
  }
  return { work: work + (integration?.work ?? 0), elapsed: lane.at(-1) };
}

function prerequisites(task, tasksById) {
  const ids = new Set(task.dependencies);
  for (const id of ids) {
    for (const dep of tasksById.get(id).dependencies) ids.add(dep);
  }
  return ids;
}

function split(group, whole, balance, context, checks) {
  const { slots } = context.input;
  if (group.length < 2 || !slots || slots < 2 || !whole.basis || !number(whole.work)) return;
  const writes = group.filter(u => u.task.effects.length);
  if (writes.some(u => !u.task.resources?.length) || !unique(writes.flatMap(u => u.task.resources))) return;
  const owner = checks.find(c => {
    const { task, operation, constraint } = c.group[0];
    if (!constraint.owner || c.effort === "persistent") return false;
    if (operation !== "acceptance" || task.data !== group[0].task.data ||
        !group[0].task.tools.every(tool => task.tools.includes(tool))) return false;
    if (writes.length && !c.group[0].prerequisites) return false;
    const dependencies = c.group[0].prerequisites ?? prerequisites(task, context.tasksById);
    return group.every(u => dependencies.has(u.task.id));
  });
  if (!owner || !number(whole.capability)) return;
  const fits = choice => choice && choice.pressure < 2 &&
    number(choice.capability) && choice.capability >= whole.capability;
  const proposed = new Map(balance);
  const pieces = [];
  for (const unit of group) {
    const part = selectGroup([unit], proposed, context);
    if (!fits(part)) return;
    commit(part, proposed);
    pieces.push(part);
  }
  const integration = selectGroup(group, proposed, context, owner);
  if (!fits(integration)) return;
  const all = [whole, ...pieces, integration, ...checks];
  if (!all.every(c => c.basis === whole.basis && number(c.work) && number(c.elapsed) &&
      c.charges.every(([, used]) => used !== null))) return;
  const capacity = Math.min(slots, all.length);
  const base = planCost([whole], null, checks, capacity);
  const option = planCost(pieces, integration, checks, capacity);
  if (option.work > base.work || option.elapsed > base.elapsed ||
      (option.work === base.work && option.elapsed === base.elapsed)) return;
  commit(integration, balance);
  return pieces;
}

function decision(choice) {
  const { group, model, effort } = choice;
  const { constraint, target, conflict, operation } = group[0];
  const { owner } = constraint;
  return { ids: idsOf(group), operation, target, model, effort, ...(choice.expected && { expectedEffort: choice.expected }),
    action: owner ? "retain" : "assign", ...(owner && { worker: owner.worker }),
    reason: owner ? "existing-owner" : constraint.pin ? "pin" : conflict ?? operation };
}

function compare(groups, decisions, context) {
  const balance = new Map(), mandatory = new Map();
  let missing = context.missingCheck;
  // Existing workers are committed. Reserve required checks before any new optional work.
  const required = [...groups.values()].filter(g => g[0].constraint.owner || checker(g[0]));
  required.sort((a, b) => Number(!!b[0].constraint.owner) - Number(!!a[0].constraint.owner));
  for (const group of required) {
    const choice = selectGroup(group, balance, context, undefined, true);
    mandatory.set(group, choice);
    if (!choice) {
      missing = true;
      continue;
    }
    commit(choice, balance);
  }
  // Capacity priority does not change dependency order for timing.
  const checks = [...groups.values()].filter(g => checker(g[0])).map(g => mandatory.get(g)).filter(Boolean);
  return decisions.flatMap(group => {
    if (!Array.isArray(group)) return group;
    const held = mandatory.has(group);
    const choice = held ? mandatory.get(group) : selectGroup(group, balance, context);
    if (!choice) return { ids: idsOf(group), operation: group[0].operation, target: group[0].target, ...blocked("capacity") };
    if (held) {
      // Reserve the whole assignment once, then report readiness for each subset.
      const fallback = choice.effort === "persistent" ? "specialized-owner" : undefined;
      return Array.from(Map.groupBy(group, u => u.defer ?? fallback), ([reason, units]) =>
        reason ? { ids: idsOf(units), operation: units[0].operation, target: units[0].target, action: "defer", reason }
          : decision({ ...choice, group: units }));
    }
    const scope = group[0].task.scope;
    const pieces = !missing && split(group, choice, balance, context, checks.filter(c => c.group[0].task.scope === scope));
    const selected = pieces || [choice];
    for (const part of selected) commit(part, balance);
    return selected.map(decision);
  });
}

export function selectNative(input, { lookup, snapshot } = {}) {
  const { tasks, models = [], access = [], constraints = [], results = [] } = input;
  if (input.version !== 2 || input.client !== "codex" || !opaque(input.batch) ||
      !fields(input, ["version", "batch", "client", "tasks", "models", "access", "constraints", "results",
        "quota", "budgets", "standards", "slots", "priority", "deadlineSeconds"]) ||
      !Array.isArray(tasks) || !tasks.length || !tasks.every(validTask) || !unique(tasks.map(t => t.id)) ||
      !Array.isArray(models) || !Array.isArray(access) || !access.every(validAccess) || !unique(access.map(a => a.scope)) ||
      !Array.isArray(constraints) || !Array.isArray(results)) return blocked("invalid-request");
  const tasksById = new Map(tasks.map(t => [t.id, t]));
  const standards = new Map(), aliases = new Map();
  if ((input.quota !== undefined && !fields(input.quota, ["associations", "readers", "readings"])) ||
      !Array.isArray(input.budgets ?? []) || ![undefined, "time", "capability", "work"].includes(input.priority) ||
      (input.slots !== undefined && (!money(input.slots) || !input.slots)) ||
      (input.deadlineSeconds !== undefined && !number(input.deadlineSeconds))) return blocked("invalid-request");
  for (const s of Array.isArray(input.standards) ? input.standards : []) {
    if (!fields(s, ["ids", "workload", "check"]) || !opaque(s.workload) || !opaque(s.check) ||
        !unique(s.ids, id => tasksById.has(id)) || !s.ids.length || standards.has(keyFor(s.ids))) continue;
    standards.set(keyFor(s.ids), s);
  }
  for (const a of Array.isArray(input.quota?.associations) ? input.quota.associations : []) {
    if (!canonical(a?.model) || !a.ocxPool || !bound(a)) continue;
    const prior = aliases.get(a.model);
    const { model, provider, allowance, ocxPool } = a;
    aliases.set(model, prior === null || (prior && pool(prior) !== pool(a)) ? null : { model, provider, allowance, ocxPool });
  }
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
  const groups = new Map(), complete = new Set(), writers = [];
  for (const unit of ordered) {
    const { task, constraint } = unit;
    if (!task.effects.length || (!constraint.owner && !unresolved(constraint))) continue;
    unit.integrator = unit.operation === "acceptance" && task.outputs.includes("integration") && task.dependencies.length > 0;
    const reserved = constraint.owner?.reserved && unit.integrator &&
      !observations.get(task.id).length && !constraint.attempts?.length;
    // Only the future integrator's own prerequisites may use its reserved resources.
    if (reserved) unit.prerequisites = prerequisites(task, tasksById);
    writers.push({ key: groupKey(unit), task, prerequisites: unit.prerequisites });
  }
  const decisions = [];
  let missingCheck = false;
  for (const unit of ordered) {
    const { task, operation, target, satisfied, constraint } = unit;
    const { id, scope } = task;
    const waiting = !task.dependencies.every(dep => complete.has(dep));
    const skip = outcome => {
      if (outcome.action === "blocked" && checker(unit)) missingCheck = true;
      decisions.push({ ids: [id], operation, target, ...outcome });
    };
    if (unresolved(constraint)) {
      skip(blocked("reconcile-attempt"));
      continue;
    }
    if (constraint.owner?.reserved && !unit.prerequisites) {
      skip(blocked("reconcile-owner"));
      continue;
    }
    if (waiting && ((!checker(unit) && !constraint.owner) || satisfied)) {
      skip({ action: "defer", reason: "dependency" });
      continue;
    }
    if (unit.review && !independent(unit, constraints)) {
      skip(blocked("independent-review"));
      continue;
    }
    const { owner } = constraint;
    // A passed check cannot override known evidence of an unqualified owner.
    const grant = access.find(a => a.scope === scope);
    const result = satisfied && !owner ? null : qualify(unit, rows, grant, aliases);
    if (result?.action === "blocked") {
      skip(result);
      continue;
    }
    if (satisfied) {
      complete.add(id);
      skip({ action: "reuse", reason: "checks-passed" });
      continue;
    }
    const key = groupKey(unit);
    let defer;
    if (waiting) {
      defer = unit.integrator && owner && !owner.reserved ? "active-integration-owner" : "dependency";
    } else if (task.effects.length && writers.some(w => w.task.scope === scope && w.key !== key &&
        !w.prerequisites?.has(id) && (!task.resources?.length || !w.task.resources?.length ||
          task.resources.some(r => w.task.resources.includes(r))))) {
      if (!owner) {
        skip({ action: "defer", reason: "writer-in-scope" });
        continue;
      }
      defer = "writer-in-scope";
    } else if (owner?.reserved) {
      defer = "confirm-integration-owner";
    }
    if (!waiting && task.effects.length && !owner) writers.push({ key, task });
    if (!groups.has(key)) {
      groups.set(key, []);
      decisions.push(groups.get(key));
    }
    groups.get(key).push({ ...unit, defer, grant, ...result });
  }
  const now = Math.floor(Date.now() / 1000);
  if (groups.size) lookup ??= selectionData(now);
  if (aliases.size) snapshot ??= aggregateSnapshot(input.quota, now);
  const decisionsByGroup = compare(groups, decisions, { input, tasksById, aliases, standards, lookup, snapshot, missingCheck });
  const result = { version: 2, batch: input.batch, decisions: decisionsByGroup };
  if (snapshot?.info) {
    const { next, overdue, missing, cached, retryReadings } = snapshot.info;
    Object.assign(result, { next, overdue, missing, cached, retryReadings });
  }
  return result;
}
