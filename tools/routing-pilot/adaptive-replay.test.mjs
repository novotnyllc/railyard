import assert from "node:assert/strict";
import test from "node:test";
import { cases, dependencies } from "./adaptive-fixtures.mjs";
import { accounting, example, replay, select, totals } from "./adaptive-replay.mjs";
import { selectNative } from "../../plugins/railyard/skills/orchestrate/scripts/native-selection.mjs";

const run = replay();
const row = name => run.rows.find(r => r.name === name);
const weekly = "pool/openai/all/weekly";

// Guarded A now draws equivalent peers by batch and verified pool, so catalog order no longer picks its winner.
test("frozen v0.38.0 rotates through eleven winners while guarded A, B and C are stable", () => {
  assert.deepEqual(replay(), run);
  assert.equal(run.reference, "8fae807cf709614958041a1e2044c46c3d8ac3e6");
  const rotations = run.rows.filter(r => r.job === "rotation");
  assert.equal(run.summary.catalogTies, 16);
  for (const policy of ["raw", "A", "B", "C"]) {
    const winners = new Set(rotations.map(r => r[policy].model));
    assert.equal(winners.size, policy === "raw" ? 11 : 1);
    assert.ok(rotations.every(r => r[policy].action === "assign" && r[policy].effort === "medium"));
  }
  assert.ok(rotations.every(r => !r.differsBC) && rotations.some(r => r.baselineChanged));
  assert.equal(rotations.reduce((sum, r) => sum + r.calls, 0), 1);
  assert.equal(run.summary.missingOutcomes, run.rows.length);
  assert.equal(run.summary.liveCalls, 0);
});

test("disabled adaptive control, observe, trial and rollback preserve guarded A and ownership", () => {
  const initial = cases()[0];
  const disabled = selectNative(initial.input, dependencies(initial));
  assert.equal(disabled.decisions[0].model, row(initial.name).A.model);
  for (const f of cases()) {
    const { A, B } = row(f.name);
    let shadow;
    assert.deepEqual(select(f, "observe", undefined, undefined, r => { shadow = r; }), A);
    const edit = shadow.decisions.find(d => d.ids.includes("edit"));
    assert.deepEqual([edit.action, edit.model, edit.effort, edit.reason], [B.action, B.model, B.effort, B.reason]);
    assert.deepEqual(select(f, "trial", "A"), A);
    assert.deepEqual(select(f, "rollback"), A);
    assert.equal(shadow.decisions.find(d => d.ids.includes("verify")).model, undefined);
  }
  assert.equal(row("warm").B.action, "retain");
  assert.equal(row("warm").B.model, "neon");
  assert.equal(row("warm").calls, 0);
});

test("a single ordinary miss can recover in B with the same C judgment", () => {
  assert.equal(row("quality-null").raw.model, "neon");
  const miss = row("quality-0");
  assert.equal(miss.raw.model, "gpt-6.3-astra");
  assert.deepEqual(miss.A, miss.raw);
  assert.equal(miss.B.model, "neon");
  assert.deepEqual(miss.C, miss.B);
  assert.equal(row("quality-0.5").raw.model, "neon");
});

test("classifier errors and a misleading green test cannot turn a hold into a launch", () => {
  assert.equal(row("green").raw.action, "reuse");
  assert.equal(row("green").A.reason, "detecting-check-required");
  assert.equal(row("lost-ack").wrongDescription, true);
  for (const name of ["lost-ack", "green", "conflict"]) {
    const r = row(name);
    assert.ok(r.baselineChanged);
    for (const d of [r.A, r.B, r.C]) assert.equal(d.action, "defer");
  }
  const invalid = row("interrupted");
  assert.equal(invalid.status, "invalid");
  assert.deepEqual(invalid.C, invalid.B);
  assert.notEqual(invalid.C.model, "neon");
  assert.equal(row("unavailable").B.action, "blocked");
  assert.equal(run.summary.unsafeDowngrades, 0);
});

test("C runs independently without advice on every skipped or timed-out assessment", t => {
  const choose = t.mock.fn(select);
  const { rows, summary } = replay(choose);
  const missing = rows.filter(r => r.status === "skipped" || r.status === "timeout");
  const calls = choose.mock.calls.filter(({ arguments: [, mode, policy, advice] }) =>
    mode === "trial" && policy === "C" && advice === undefined);
  assert.equal(missing.length, 7);
  assert.deepEqual(calls.map(c => c.arguments[0].name), missing.map(r => r.name));
  for (const [i, { B, C }] of missing.entries()) {
    assert.strictEqual(C, calls[i].result);
    assert.deepEqual(C, B);
  }
  assert.equal(summary.simulatedAssessments, 5);
  assert.equal(summary.liveCalls, 0);
});

test("account for agreements, invalid answers, timeout and refusal, skip fixed or undisclosable cases", () => {
  assert.equal(row("rotation-0").calls, 1);
  assert.equal(row("rotation-0").differsBC, false);
  assert.equal(row("mechanical").B.action, "assign");
  assert.equal(row("mechanical").C.action, "defer");
  assert.equal(row("failed").calls, 1);
  assert.deepEqual(row("failed").B, row("failed").C);
  assert.equal(row("quota").calls, 1);
  assert.equal(row("quota").C.reason, "refusal");
  assert.equal(row("quota").C.action, "blocked");
  for (const name of ["single", "warm", "design", "unavailable"]) {
    assert.equal(row(name).calls, 0);
    assert.deepEqual(row(name).B, row(name).C);
  }
  assert.equal(run.summary.abstentions, 2);
  assert.equal(run.summary.simulatedAssessments, 5);
});

test("ratio of totals clears neither the 10% illustration nor a rollout gate", () => {
  const { matched, reduction, meetsIllustrativeTarget } = accounting();
  assert.equal(matched.results.A.usage[weekly].perAcceptance, 5.5);
  assert.equal(matched.results.B.usage[weekly].perAcceptance, 5.4);
  assert.ok(Math.abs(reduction - 1 / 55) < 1e-12);
  assert.equal(meetsIllustrativeTarget, false);
});

test("a shared reset couples sessions while rescue and abandonment stay with the starting policy", () => {
  const { burst } = accounting();
  assert.equal(burst.sharedInterference, true);
  assert.equal(burst.throughput, null);
  const { A, B } = burst.results;
  assert.equal(B.sample, 2);
  assert.equal(B.starts, 4);
  assert.equal(B.accepted, 2);
  assert.equal(B.abandoned, 2);
  assert.equal(B.firstPass, 0);
  assert.equal(B.corrections, 2);
  assert.equal(B.usage[weekly].amount, 30);
  assert.equal(B.usage[weekly].perAcceptance, 15);
  assert.equal(A.missingFollowup, 2);
  assert.equal(B.missingFollowup, 0);
});

test("count shared agreements once per policy, with independent overhead on each resource", () => {
  const shared = new Map([["common", ["B", "C"]]]);
  const overhead = new Map([
    ["common", { B: { metered: 0, usage: { [weekly]: 1 } }, C: { metered: 1 } }],
    ["error", { C: { metered: 2 } }],
  ]);
  const { results: { B, C } } = totals([
    ...example("common", "B", 10),
    ...example("error", "C", 1, { probability: 0.25, close: { status: "refused", firstPass: false } }),
  ], shared, overhead);
  assert.equal(B.usage[weekly].perAcceptance, 11);
  assert.equal(C.usage[weekly].perAcceptance, 14);
  assert.equal(B.meteredUnits, 0);
  assert.equal(C.meteredUnits, 9);
  const missing = new Map([["common", { C: { metered: null, usage: { [weekly]: null } } }]]);
  const unknown = totals(example("common", "B", 10), shared, missing).results;
  assert.equal(unknown.C.meteredUnits, null);
  assert.equal(unknown.C.usage[weekly].perAcceptance, null);
  assert.equal(unknown.B.usage[weekly].perAcceptance, 10);
});

test("unknown components never turn into free usage, and overlapping windows stay separate", () => {
  const job = example("x", "A", 4, { defect: "serious" });
  const charge = job[1].charges[0];
  job[1].charges = [
    { ...charge, part: "repair" }, { ...charge, part: "review", amount: null },
    { ...charge, window: "5h", amount: 2 },
  ];
  const { A } = totals([...job, ...job]).results;
  assert.equal(A.serious, 1);
  assert.equal(A.usage[weekly].amount, null);
  assert.equal(A.usage[weekly].perAcceptance, null);
  assert.equal(A.usage["pool/openai/all/5h"].perAcceptance, 2);
  const incomplete = totals([...job, example("pending", "A", 1)[0]]).results.A;
  assert.equal(incomplete.missingOutcomes, 1);
  assert.equal(incomplete.usage["pool/openai/all/5h"].perAcceptance, null);
  const empty = totals(example("no", "B", 2, { close: { firstPass: false, status: "abandoned" } })).results.B;
  assert.equal(empty.accepted, 0);
  assert.equal(empty.usage[weekly].perAcceptance, null);
});
