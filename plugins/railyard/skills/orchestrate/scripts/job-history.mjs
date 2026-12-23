// Pure host projection. Rebuild from the same ordered facts for maintenance, dispatch and replay.
import { isDeepStrictEqual } from "node:util";
import { canonical, opaque } from "./recovery.mjs";
import { extraWindow } from "./quota.mjs";

const optional = test => v => v === undefined || test(v);
const one = (...choices) => v => choices.includes(v);
const list = test => v => Array.isArray(v) && v.every(test);
const record = schema => value => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).every(k => Object.hasOwn(schema, k)) &&
  Object.entries(schema).every(([key, valid]) => valid(value[key]));
const integer = n => Number.isSafeInteger(n) && n >= 0;
const quantity = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
const flag = one(true, false);
const pair = record({ route: one("native", "cli", "gateway"), provider: opaque,
  model: m => canonical(m) && !m.includes("..") && !m.includes("//") && !m.includes(":/") && !m.endsWith("/"),
  effort: one("low", "medium", "high", "xhigh", "max") });
const context = one("warm", "cold", "unknown");
const action = one("assign", "continue", "defer", "blocked", "started", "repair", "resolve", "transfer",
  "rescue", "stop", "refused", "quota-stopped", "reassess", "check");
const charge = record({ ocxPool: opaque, provider: opaque, allowance: opaque,
  window: w => ["weekly", "5h", "short"].includes(w) ||
    (typeof w === "string" && w.startsWith("family:") && extraWindow(w)),
  part: optional(one("total", "oversight", "implementation", "repair", "rescue", "review", "assessment")),
  commitment: optional(opaque), amount: n => n === null || (quantity(n) && n <= 100) });
const windowKey = c => JSON.stringify([c.ocxPool, c.provider, c.allowance, c.window]);

function charges(items) {
  if (!list(charge)(items) || !items.length) return false;
  const windows = new Map();
  for (const item of items) {
    const key = windowKey(item), part = item.part ?? "total";
    const seen = windows.get(key) ?? new Set();
    // A whole-window total includes all components. A commitment may appear once per window.
    const id = item.commitment ? "id:" + item.commitment : part;
    if (seen.has("total") || (seen.size && part === "total") || seen.has(id)) return false;
    seen.add(part === "total" ? part : id);
    windows.set(key, seen);
  }
  return true;
}

const common = { id: opaque, job: opaque, kind: opaque, at: integer };
const settings = { predicted: optional(pair), applied: optional(pair), observed: optional(pair),
  owner: optional(opaque), context: optional(context) };
const schemas = {
  start: record({ ...common, ...settings, workload: opaque, harness: opaque,
    check: s => opaque(s) && /-v\d+$/.test(s), consequence: one("visible", "silent", "unknown"),
    policy: one("A", "B", "C"), probability: p => quantity(p) && p > 0 && p <= 1,
    version: optional(opaque), session: optional(opaque), task: optional(opaque), requested: pair,
    eligible: optional(list(pair)), excluded: optional(list(record({ pair, reason: opaque }))),
    settled: optional(one("owner", "open", "unknown")), verification: optional(one("detecting", "weak", "unknown")),
    action: optional(action), factor: optional(opaque),
    shadow: optional(record({ action, requested: optional(pair), factor: optional(opaque) })) }),
  checkpoint: record({ ...common, ...settings, action, requested: optional(pair),
    evidence: optional(one("observed", "reported", "estimated", "unknown", "conflict", "resolved", "local")),
    cachedTokens: optional(integer), retainedSession: optional(flag), reasoningContinuity: optional(flag),
    handoff: optional(one("pending", "released", "completed", "failed", "unknown")) }),
  close: record({ ...common, status: one("accepted", "failed", "abandoned", "refused"),
    rescued: optional(flag), mixed: optional(flag), firstPass: optional(flag), corrections: optional(integer),
    abandoned: optional(integer), attempts: optional(integer), reviewerSeconds: optional(quantity),
    elapsed: optional(quantity), work: optional(quantity), charges: optional(charges) }),
  followup: record({ ...common, defect: one("unknown", "none", "minor", "serious") }),
  disposition: record({ ...common, independent: one(true), finding: opaque }),
};

// Only a host-confirmed initial observation identifies the starting path. A successor cannot supply it.
function initial({ start, checkpoints }) {
  return start.observed ?? (checkpoints[0]?.action === "started" ? checkpoints[0].observed : undefined);
}

function append(job, event) {
  if (!job) throw Error();
  const latest = job.disposition ?? job.followup ?? job.close ?? job.checkpoints.at(-1) ?? job.start;
  if (event.at < latest.at) throw Error();
  switch (event.kind) {
    case "checkpoint":
      if (job.close || (event.action === "started" && (job.start.observed || job.checkpoints.length))) throw Error();
      job.checkpoints.push(event);
      break;
    case "close":
      if (job.close || (event.firstPass && (event.status !== "accepted" || event.rescued || event.corrections))) throw Error();
      job.close = event;
      break;
    case "followup":
      if (job.close?.status !== "accepted" || (job.followup?.defect === "serious" && !job.disposition)) throw Error();
      job.followup = event;
      delete job.disposition;
      break;
    case "disposition":
      if (job.followup?.defect !== "serious" || event.finding !== job.followup.id || job.disposition) throw Error();
      job.disposition = event;
      break;
    default: throw Error();
  }
}

export function collectJobs(events) {
  if (!Array.isArray(events)) throw Error();
  const seen = new Map(), jobs = new Map();
  for (const event of events) {
    if (!Object.hasOwn(schemas, event?.kind) || !schemas[event.kind](event)) throw Error();
    if (seen.has(event.id)) {
      if (!isDeepStrictEqual(event, seen.get(event.id))) throw Error();
      continue;
    }
    seen.set(event.id, event);
    if (event.kind === "start" && !jobs.has(event.job)) jobs.set(event.job, { start: event, checkpoints: [] });
    else append(jobs.get(event.job), event);
  }
  return { events: [...seen.values()], jobs: [...jobs.values()] };
}

const standard = t => JSON.stringify([t.workload, t.check, t.harness, t.consequence]);
const path = (t, p = t) => JSON.stringify([standard(t), p.route, p.provider, p.model, p.effort]);

function demand(rows, accepted) {
  // A missing window or null amount is unknown. Require explicit zero for a measured unused pool.
  if (!rows.every(row => row.charges)) return;
  const totals = new Map();
  const complete = new Set(rows[0].charges.map(windowKey));
  for (const row of rows) {
    const known = new Set();
    for (const { part, amount, ...charge } of row.charges) {
      const window = windowKey(charge);
      if (amount === null) complete.delete(window);
      known.add(window);
      const key = JSON.stringify([window, charge.commitment]);
      const total = totals.get(key) ?? { ...charge, amount: 0 };
      total.amount += amount ?? 0;
      totals.set(key, total);
    }
    for (const key of complete) if (!known.has(key)) complete.delete(key);
  }
  const result = [...totals.values()].filter(c => complete.has(windowKey(c)));
  if (result.length) return result.map(c => ({ ...c, amount: c.amount / accepted }));
}

export function projectJobs(jobs, merge, lookup) {
  const paths = new Map(), recent = new Map(), holds = [];
  for (const job of jobs.toSorted((a, b) => b.start.at - a.start.at || a.start.job.localeCompare(b.start.job, "en"))) {
    const { start, close, checkpoints } = job;
    const observed = initial(job);
    if (job.followup?.defect === "serious" && !job.disposition) {
      // Any alias of the affected setting may be offered again. Keep alternatives and
      // shadow recommendations out of the hold, and use observations alone for estimates.
      for (const event of [start, ...checkpoints]) {
        for (const setting of [event.requested, event.predicted, event.applied, event.observed]) {
          if (setting) holds.push({ ...start, ...setting });
        }
      }
    }
    if (!observed) continue;
    const key = path(start, observed), rows = paths.get(key) ?? [];
    rows.push(close);
    paths.set(key, rows);
    const group = standard(start), sample = recent.get(group) ?? [];
    if (sample.length < 32) sample.push(key);
    recent.set(group, sample);
    if (close?.mixed === false && !close.rescued && close.status !== "refused" &&
        !close.charges?.some(c => c.part === "rescue" && c.amount !== 0) &&
        checkpoints.every(c => !["rescue", "transfer"].includes(c.action) &&
          (!c.applied || c.observed || path(start, c.applied) === key) &&
          (!c.observed || path(start, c.observed) === key))) {
      merge(key, { kind: "job", id: close.id, observed, accepted: close.status === "accepted",
        repaired: !!close.corrections, elapsed: close.elapsed, work: close.work });
    }
  }
  // An omitted association or uncertain consequence cannot silently lift a safety hold.
  const held = task => holds.some(h =>
    ["workload", "check", "harness", "route", "model", "effort"].every(k => h[k] === task[k]) &&
    (!task.provider || task.provider === h.provider) &&
    (!task.consequence || task.consequence === "unknown" || h.consequence === "unknown" ||
      h.consequence === task.consequence));
  // Recent starts on one provider path and effort, for every model the caller accepts.
  const starts = (task, accepts) => (recent.get(standard(task)) ?? []).filter(key => {
    const [, route, provider, model, effort] = JSON.parse(key);
    return route === task.route && provider === task.provider && effort === task.effort && accepts(model);
  }).length;
  function estimate(task) {
    const key = path(task), rows = paths.get(key);
    if (!rows) return;
    const count = rows.filter(r => r && r.status !== "refused").length;
    const accepted = rows.filter(r => r?.status === "accepted").length;
    const result = { basis: "path-v1", held: held(task), starts: rows.length, count, accepted,
      recent: recent.get(standard(task)).filter(v => v === key).length,
      refusals: rows.filter(r => r?.status === "refused").length };
    if (count) result.capability = accepted / count;
    if (rows.every(r => flag(r?.rescued))) result.rescues = rows.filter(r => r.rescued).length;
    if (!accepted || rows.includes(undefined)) return result;
    for (const field of ["work", "elapsed"]) {
      if (rows.every(r => quantity(r[field]))) result[field] = rows.reduce((sum, r) => sum + r[field], 0) / accepted;
    }
    const charges = demand(rows, accepted);
    if (charges) result.charges = charges;
    return result;
  }
  return { jobs, held, estimate, starts, model: task => lookup(path(task), task) };
}
