// Trusted host evidence is deliberately separate from tasks and launch arguments.
import { canonical, opaque } from "./recovery.mjs";
import { agyPool, allowance } from "./quota.mjs";

const fields = (row, names) => row && typeof row === "object" && !Array.isArray(row) &&
  Object.keys(row).every(name => names.includes(name));
const assessments = {
  settled: ["owner", "open", "unknown"],
  check: ["detecting", "weak", "unknown"],
  independent: [true, false, "unknown"],
  change: ["local", "conflict", "harder", "resolved", "unknown"],
  reversible: [true, false, "unknown"],
  consequence: ["silent", "visible", "unknown"],
  context: ["cold", "warm", "unknown"],
};
const assessment = row => Object.entries(assessments).every(([key, domain]) =>
  !Object.hasOwn(row, key) || domain.includes(row[key]));
const optionalId = id => id === undefined || opaque(id);
const identified = (row, ids) => ids.has(row?.id);
const unique = rows => Array.isArray(rows) && new Set(rows.map(row => row?.id)).size === rows.length;
const attested = ["authorized", "verified", "unattended", "included", "independent", "publicBrief", "toolsRestricted"];
const validGateway = g => fields(g, ["tool", "offers", "usage", ...attested]) && opaque(g.tool) &&
  Array.isArray(g.offers) && g.offers.length > 0 &&
  g.offers.every(o => fields(o, ["model", "effort"]) && canonical(o.model) && opaque(o.effort)) &&
  new Set(g.offers.map(o => o.model + " " + o.effort)).size === g.offers.length &&
  (g.usage === undefined || fields(g.usage, ["observedAt", "pools", "models"]));
const validRoute = row => fields(row, ["id", "refused", "requireMcp", "native", "cli", "gateway"]) &&
  (row.gateway === undefined || validGateway(row.gateway)) &&
  [row.refused, row.requireMcp].every(flag => flag === undefined || typeof flag === "boolean") &&
  (row.native === undefined || (Array.isArray(row.native) &&
    row.native.every(r => fields(r, ["model", "provider", "operations", "unattended", "verified"]) &&
      canonical(r.model) && opaque(r.provider) && Array.isArray(r.operations) && r.operations.every(opaque) &&
      typeof r.unattended === "boolean" && typeof r.verified === "boolean"))) &&
  (row.cli === undefined || (fields(row.cli, ["model", "provider", "effort", "tool", "authorized", "verified",
    "unattended", "included", "independent", "publicBrief", "toolsRestricted"]) &&
    canonical(row.cli.model) && opaque(row.cli.provider) && opaque(row.cli.tool)));

export function hostEvidence(adaptive, tasks, shadow) {
  if (!fields(adaptive, ["mode", "policy", "probability", "evidence", "advice", "routes", "handoffs", "forecast", "jobs"])) return;
  const { mode = "baseline", policy, probability, evidence = [], routes = [], handoffs = [], advice = [] } = adaptive;
  if (!["baseline", "observe", "trial", "rollback"].includes(mode) ||
      (mode === "trial" ? !["A", "B", "C"].includes(policy) || !Number.isFinite(probability) ||
        probability <= 0 || probability > 1 : policy !== undefined || probability !== undefined)) return;
  const commitments = new Set(), jobs = new Set();
  for (const rows of [evidence, routes, handoffs]) {
    if (!unique(rows) || !rows.every(row => identified(row, tasks))) return;
  }
  if (!routes.every(validRoute)) return;
  if (adaptive.jobs !== undefined && (!adaptive.jobs || typeof adaptive.jobs.held !== "function" ||
      typeof adaptive.jobs.estimate !== "function" || !Array.isArray(adaptive.jobs.jobs))) return;
  const projected = new Map();
  for (const row of evidence) {
    if (!fields(row, ["id", "job", "commitment", ...Object.keys(assessments)]) || !assessment(row) ||
        !optionalId(row.job) || !optionalId(row.commitment) || commitments.has(row.commitment) || jobs.has(row.job)) return;
    if (row.job) jobs.add(row.job);
    if (row.commitment) commitments.add(row.commitment);
    projected.set(row.id, row);
  }
  // Discard malformed classifier output. Even valid advice can only tighten a gate.
  const refused = new Set(routes.filter(r => r.refused).map(r => r.id));
  if (policy === "C" && Array.isArray(advice)) {
    for (const a of advice) if (identified(a, tasks) && a.refused === true) refused.add(a.id);
    if (unique(advice)) for (const row of advice) {
      if (!identified(row, tasks) || !fields(row, ["id", ...Object.keys(assessments)]) || !assessment(row)) continue;
      const merged = { ...projected.get(row.id) };
      for (const [key, stricter] of Object.entries({ settled: "open", check: "weak", independent: false,
        change: "conflict", reversible: false, consequence: "silent" })) {
        if (row[key] === stricter) merged[key] = stricter;
      }
      projected.set(row.id, merged);
    }
  }
  return {
    adaptiveMode: mode === "trial" && policy !== "A",
    forTask(id) {
      const evidence = projected.get(id) ?? {};
      const start = evidence.job && adaptive.jobs?.jobs?.find(job => job.start?.job === evidence.job)?.start;
      const mismatch = start && ((start.task !== undefined && start.task !== id) ||
        (!shadow && mode === "trial" && (start.policy !== policy || start.probability !== probability)));
      return { evidence, mismatch, refused: refused.has(id), routes: routes.find(r => r.id === id),
        handoff: handoffs.find(r => r.id === id) };
    },
  };
}

export function guardDecision({ task, evidence, conflict, mismatch, refused }) {
  if (refused) return { action: "blocked", reason: "refusal" };
  if (mismatch) return { action: "blocked", reason: "assignment-changed" };
  const edit = task.effects.length || task.outputs.some(name =>
    ["code", "3d-modeling", "video-processing", "audio-processing", "tests", "repair", "integration", "documentation"].includes(name));
  if (!edit) return;
  const consequential = evidence.consequence === "silent" || evidence.reversible === false;
  // A current failed check can reopen a previously settled invariant.
  if (evidence.settled === "open" || evidence.change === "conflict" ||
      (consequential && (evidence.settled !== "owner" || conflict))) {
    return { action: "defer", reason: "decision-required" };
  }
  if (consequential && evidence.check !== "detecting") {
    return { action: "defer", reason: "detecting-check-required" };
  }
}

export function nativeRestriction({ routes, operation }, row) {
  if (routes?.requireMcp) return "mcp-required";
  if (!routes?.native) return;
  const matched = routes.native.filter(r => r.model === row.model);
  if (matched.length !== 1 || !row.provider || matched[0].provider !== row.provider) return "unconfirmed-route";
  if (!matched[0].verified || !matched[0].unattended) return "transport";
  if (!matched[0].operations.includes(operation)) return "operation";
}

// These are offers for existing host tools. They never qualify a native fork.
function offerable({ task, constraint, operation, locked, evidence }, grant, offer) {
  return !locked && operation === "research" && evidence?.independent !== false && task.outputs.length === 1 &&
    task.data === "public" && !task.tools.length && !task.effects.length && !task.dependencies.length &&
    !constraint.owner && !constraint.history && !constraint.engine && !constraint.attempts?.length &&
    grant.billing !== "metered" && attested.every(key => offer[key] === true);
}

export function researchOffer(unit, grant) {
  const cli = unit.routes?.cli;
  if (!cli || unit.routes.requireMcp || !["agy", "claude"].includes(cli.tool) || !offerable(unit, grant, cli)) return;
  return { model: cli.model, provider: cli.provider, levels: [cli.effort], route: "cli" };
}

// The registered direct Antigravity tool. Each model is judged by its own
// pool from one usage reading. No pool is shared with native or OCX routes.
export function gatewayOffers(unit, grant, now) {
  const gateway = unit.routes?.gateway;
  if (gateway?.tool !== "antigravity" || !offerable(unit, grant, gateway)) return [];
  const { observedAt, pools, models } = gateway.usage ?? {};
  const fresh = Number.isSafeInteger(observedAt) && observedAt <= now && now - observedAt < 300;
  return gateway.offers.map(({ model, effort }) => {
    // The helper's own lookup for this advertised ID must agree before its pool is trusted.
    const name = models && Object.hasOwn(models, model) && models[model] === agyPool(model) ? models[model] : null;
    const windows = fresh && name && pools && Object.hasOwn(pools, name) ? pools[name] : undefined;
    const mode = fields(windows, ["weekly", "5h"]) && windows.weekly && windows["5h"]
      ? allowance(windows, now) : undefined;
    // Attribute this route to Antigravity only, whichever pool serves the model.
    return { model, provider: "antigravity", levels: [effort], route: "gateway", quotaMode: mode,
      unusable: mode === "empty" ? "exhausted" : mode ? undefined : "quota-unknown" };
  });
}
