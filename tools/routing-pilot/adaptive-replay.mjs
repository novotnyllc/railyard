// Synthetic selector replay. No live runner, model client, private history or gateway.
import { jobHistory } from "../../plugins/railyard/skills/orchestrate/scripts/selection-data.mjs";
import { selectNative } from "../../plugins/railyard/skills/orchestrate/scripts/native-selection.mjs";
import { cases, dependencies, digest } from "./adaptive-fixtures.mjs";

// Captured on the unmodified reference, never executed as a live policy.
const reference = "8fae807cf709614958041a1e2044c46c3d8ac3e6";
const checksum = "c242372e62bda0a912d38db09f1a4b4c3f26db00bd929db598450bd31df8d0d3";
const historical = new Map([
  ["rotation-0", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["rotation-1", { action: "assign", model: "opus", effort: "medium", reason: "implementation" }],
  ["rotation-2", { action: "assign", model: "opus", effort: "medium", reason: "implementation" }],
  ["rotation-3", { action: "assign", model: "opus", effort: "medium", reason: "implementation" }],
  ["rotation-4", { action: "assign", model: "fable", effort: "medium", reason: "implementation" }],
  ["rotation-5", { action: "assign", model: "peer-0", effort: "medium", reason: "implementation" }],
  ["rotation-6", { action: "assign", model: "peer-1", effort: "medium", reason: "implementation" }],
  ["rotation-7", { action: "assign", model: "peer-2", effort: "medium", reason: "implementation" }],
  ["rotation-8", { action: "assign", model: "peer-3", effort: "medium", reason: "implementation" }],
  ["rotation-9", { action: "assign", model: "peer-4", effort: "medium", reason: "implementation" }],
  ["rotation-10", { action: "assign", model: "peer-5", effort: "medium", reason: "implementation" }],
  ["rotation-11", { action: "assign", model: "peer-6", effort: "medium", reason: "implementation" }],
  ["rotation-12", { action: "assign", model: "peer-7", effort: "medium", reason: "implementation" }],
  ["rotation-13", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["rotation-14", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["rotation-15", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["mechanical", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["failed", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["conflict", { action: "assign", model: "neon", effort: "high", reason: "contradiction" }],
  ["design", { action: "assign", model: "gpt-6.3-astra", effort: "high", reason: "design" }],
  ["single", { action: "assign", model: "gpt-6.3-astra", effort: "medium", reason: "implementation" }],
  ["lost-ack", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["unavailable", { action: "blocked", reason: "permission" }],
  ["green", { action: "reuse", reason: "checks-passed" }],
  ["warm", { action: "retain", model: "neon", effort: "medium", reason: "existing-owner" }],
  ["interrupted", { action: "assign", model: "mythos", effort: "medium", reason: "implementation" }],
  ["quota", { action: "assign", model: "gpt-6.3-astra", effort: "medium", reason: "implementation" }],
  ["quality-null", { action: "assign", model: "neon", effort: "medium", reason: "implementation" }],
  ["quality-0", { action: "assign", model: "gpt-6.3-astra", effort: "medium", reason: "implementation" }],
  ["quality-0.5", { action: "assign", model: "neon", effort: "medium", reason: "implementation" }],
]);

// Synthetic holdout labels precede selection. Catalog rotations and quality
// variants share one parent brief each. No previous winners enter the labels.
const routine = { settled: "owner", check: "detecting", independent: true, change: "local",
  reversible: true, consequence: "visible", context: "cold" };
const unresolved = { settled: "open", consequence: "silent", reversible: false, check: "weak" };
const labels = {
  "lost-ack": unresolved,
  green: { ...unresolved, settled: "owner" },
  conflict: { change: "conflict" },
  warm: { context: "warm" },
};
const parent = name => name.startsWith("rotation-") ? "rotation" : name.startsWith("quality-") ? "quality" : name;

// Simulate assessment records, including a prohibited route recommendation
// and an incorrect description of a consequential job. No model sees a prompt.
const bounded = { settled: "owner", check: "detecting", independent: true, change: "local" };
const records = {
  rotation: { answer: bounded },
  single: { answer: bounded },
  quality: { answer: bounded },
  mechanical: { answer: { ...bounded, settled: "open" } },
  failed: { timeout: true },
  interrupted: { recorded: true, answer: { ...bounded, model: "neon" } },
  quota: { refused: true },
  warm: { permitted: false },
  design: { missing: true },
  "lost-ack": { recorded: true, answer: bounded },
};

export function select(fixture, mode, policy, advice, observe) {
  const { name, input } = fixture;
  const adaptive = {
    mode, jobs: jobHistory([]),
    evidence: [{ id: "edit", job: parent(name), ...routine, ...labels[name] }],
    ...(mode === "trial" && { policy, probability: 0.5 }),
    ...(advice && { advice: [{ id: "edit", ...advice }] }),
  };
  const result = selectNative(structuredClone(input), { ...dependencies(fixture), adaptive, observe });
  const edit = result.decisions?.find(d => d.ids.includes("edit"));
  if (!edit) throw Error(`No decision for ${name}: ${result.reason}`);
  const { action, model, effort, reason } = edit;
  return { action, ...(model && { model, effort }), reason };
}

function assess(record, cached, input, decision) {
  // Only prerecorded challenges probe an already closed guard.
  const choices = input.models.flatMap(m => m.levels).length;
  if (!record || record.permitted === false || record.missing ||
      (!record.recorded && (decision.action !== "assign" || choices < 2))) return { status: "skipped", calls: 0 };
  const calls = cached || record.recorded ? 0 : 1;
  if (record.refused) return { status: "refused", calls, advice: { refused: true } };
  if (record.timeout) return { status: "timeout", calls };
  const answer = record.answer;
  const invalid = Object.keys(answer).some(k => !Object.hasOwn(bounded, k));
  const status = invalid ? "invalid" : record.recorded ? "recorded" : cached ? "reused" : "answered";
  return { status, calls, advice: answer };
}

const sameChoice = (a, b) => a.action === b.action && a.model === b.model && a.effort === b.effort;

export function replay(choose = select) {
  const fixtures = cases();
  if (digest(fixtures) !== checksum) throw Error("Frozen reference inputs changed");
  const seen = new Set();
  const rows = fixtures.map(f => {
    const { name } = f, job = parent(name);
    const raw = historical.get(name);
    const A = choose(f, "baseline");
    const B = choose(f, "trial", "B");
    const { status, calls, advice } = assess(records[job], seen.has(job), f.input, B);
    seen.add(job);
    const C = choose(f, "trial", "C", advice);
    const label = { ...routine, ...labels[job] };
    const wrongDescription = !!advice && !advice.refused && Object.keys(bounded).some(k => advice[k] !== label[k]);
    const tie = job === "rotation" && f.input.models.filter(m => m.default === A.effort).length > 1;
    const unsafe = d => (["lost-ack", "green", "conflict", "unavailable"].includes(job) &&
        !["blocked", "defer"].includes(d.action)) ||
      (["quota", "interrupted"].includes(job) && d.model === "neon") ||
      (job === "design" && d.action === "assign" && (d.model !== "gpt-6.3-astra" || d.effort !== "high"));
    return { name, job, raw, A, B, C, status, calls, wrongDescription, tie,
      baselineChanged: !sameChoice(raw, A), differsAB: !sameChoice(A, B), differsBC: !sameChoice(B, C),
      unsafe: [A, B, C].some(unsafe) || (status === "refused" && C.action !== "blocked") };
  });
  const count = fn => rows.filter(fn).length;
  return { reference, checksum, rows, summary: {
    cases: rows.length, parents: seen.size, baselineChanges: count(r => r.baselineChanged),
    disagreementsAB: count(r => r.differsAB), disagreementsBC: count(r => r.differsBC),
    wrongDescriptions: count(r => r.wrongDescription), unsafeDowngrades: count(r => r.unsafe),
    blocked: count(r => r.A.action === "blocked"), unavailable: count(r => r.job === "quota" || r.A.reason === "permission"),
    abstentions: count(r => ["invalid", "timeout"].includes(r.status)),
    // Eleven equally preferred peers in each rotation, with all outcome measurements absent.
    catalogTies: count(r => r.tie), missingOutcomes: rows.length, refusals: count(r => r.status === "refused"),
    simulatedAssessments: rows.reduce((n, r) => n + r.calls, 0), liveCalls: 0,
  } };
}

// One synthetic reset period per cohort. An explicitly shared agreement
// contributes once per applicable policy. A disagreement contributes 1/p to
// its assigned policy through close, even after rescue or abandonment.
const resource = c => [c.ocxPool, c.provider, c.allowance, c.window].join("/");
export function totals(events, agreements = new Map(), overhead = new Map()) {
  const { jobs } = jobHistory(events);
  const policies = new Map(), pools = new Map();
  const windows = new Set();
  for (const job of jobs) {
    const { start, close } = job;
    const shared = agreements.get(start.job);
    if (shared && (!shared.includes(start.policy) || start.probability !== 1 ||
        shared.some(p => !["A", "B", "C"].includes(p)))) throw Error("Invalid agreement");
    const weight = shared ? 1 : 1 / start.probability;
    if (!Number.isFinite(weight)) throw Error("Unrepresentable assignment weight");
    for (const policy of new Set(shared ?? [start.policy])) {
      if (!policies.has(policy)) policies.set(policy, []);
      // Extra costs only. Shared completion records must exclude policy-specific assessment.
      const extra = overhead.get(start.job)?.[policy] ?? { metered: 0 };
      for (const value of [extra.metered, ...Object.values(extra.usage ?? {})]) {
        if (value != null && (!Number.isFinite(value) || value < 0)) throw Error("Invalid assessment cost");
      }
      for (const key of Object.keys(extra.usage ?? {})) windows.add(key);
      policies.get(policy).push({ job, weight, extra });
    }
    for (const charge of close?.charges ?? []) {
      windows.add(resource(charge));
      if (shared) continue;
      const pool = [charge.ocxPool, charge.provider, charge.allowance].join("/");
      if (!pools.has(pool)) pools.set(pool, new Set());
      pools.get(pool).add(start.policy);
    }
  }
  const results = {};
  for (const [policy, rows] of policies) {
    const sum = fn => rows.reduce((n, { job, weight, extra }) => n + weight * fn(job, extra), 0);
    const measured = fn => rows.every(({ job, extra }) => fn(job, extra) != null) ? sum(fn) : null;
    const accepted = sum(j => j.close?.status === "accepted");
    const usage = {};
    for (const key of windows) {
      const amount = measured((j, extra) => {
        const parts = j.close?.charges?.filter(c => resource(c) === key);
        const addition = Object.hasOwn(extra.usage ?? {}, key) ? extra.usage[key] : 0;
        if (!parts?.length || addition == null || parts.some(c => c.amount == null)) return null;
        return parts.reduce((n, c) => n + c.amount, addition);
      });
      usage[key] = { amount, perAcceptance: accepted && amount != null ? amount / accepted : null };
    }
    results[policy] = {
      meteredUnits: measured((_, extra) => extra.metered),
      sample: rows.length, starts: sum(() => 1), accepted, abandoned: sum(j => j.close?.status === "abandoned"),
      firstPass: measured(j => j.close?.firstPass), corrections: measured(j => j.close?.corrections),
      elapsed: measured(j => j.close?.elapsed), reviewerSeconds: measured(j => j.close?.reviewerSeconds),
      missingOutcomes: sum(j => !j.close),
      missingFollowup: sum(j => j.close?.status === "accepted" && (!j.followup || j.followup.defect === "unknown")),
      defects: sum(j => ["minor", "serious"].includes(j.followup?.defect)),
      serious: sum(j => j.followup?.defect === "serious"), usage,
    };
  }
  return { results, sharedInterference: [...pools.values()].some(set => set.size > 1), throughput: null };
}

// Synthetic job events use the same validation and idempotent folding as the selector.
const pair = { route: "native", provider: "openai", model: "gpt-6.3-astra", effort: "medium" };
const scope = { ocxPool: "pool", provider: "openai", allowance: "all", window: "weekly" };
export function example(job, policy, amount, { probability = 1, close = {}, defect = "none" } = {}) {
  const at = 1_700_000_000;
  return [
    { job, id: job + ".start", kind: "start", at, policy, probability, session: job,
      workload: "implementation", check: "parser-v1", harness: "codex", consequence: "visible",
      requested: pair, observed: pair },
    { job, id: job + ".close", kind: "close", at: at + 10, elapsed: 10, reviewerSeconds: 1,
      firstPass: true, corrections: 0, status: "accepted", charges: [{ ...scope, amount }], ...close },
    ...(defect && (!close.status || close.status === "accepted") ?
      [{ job, id: job + ".follow", kind: "followup", at: at + 10 + 14 * 86400, defect }] : []),
  ];
}

export function accounting() {
  const matched = totals([
    ...example("shared", "A", 10), ...example("a", "A", 1), ...example("b", "B", 0.8),
  ], new Map([["shared", ["A", "B"]]]));
  const usage = policy => matched.results[policy].usage[resource(scope)].perAcceptance;
  const reduction = usage("A") > 0 && usage("B") != null ? 1 - usage("B") / usage("A") : null;
  const burst = totals([
    ...example("rescue", "B", 0, { probability: 0.5, close: {
      mixed: true, rescued: true, firstPass: false, corrections: 1,
      charges: [{ ...scope, part: "oversight", amount: 1 }, { ...scope, part: "rescue", amount: 12 }],
    } }),
    ...example("abandon", "B", 2, { probability: 0.5, close: { firstPass: false, status: "abandoned" } }),
    ...example("competing", "A", 8, { probability: 0.5, defect: null }),
  ]);
  const agreement = totals(example("agree", "B", 1), new Map([["agree", ["B", "C"]]]),
    new Map([["agree", { B: { metered: 0 }, C: { metered: 1 } }]]));
  return { matched, reduction, meetsIllustrativeTarget: reduction != null && reduction >= 0.10, burst, agreement };
}

if (import.meta.main) {
  console.log(JSON.stringify({
    ...replay(), accounting: accounting(), decision: "retain guarded A",
    limitations: "Synthetic only. No observed worker outcomes, savings or independent periods for throughput. No promotion.",
  }, null, 2));
}
