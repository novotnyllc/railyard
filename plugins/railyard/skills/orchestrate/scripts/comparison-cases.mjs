import { test } from "node:test";
import assert from "node:assert/strict";
import { selectNative } from "./native-selection.mjs";

const astra = "gpt-6.3-astra";
const alternate = "new/model";
const task = (id, output = "code", dependencies = []) => ({
  id, scope: "project", data: "private", tools: ["repo"], endpoint: "local", effects: [],
  outputs: [output], checks: ["suite-v1"], dependencies,
});
const batch = (...tasks) => ({
  version: 2, batch: "example", client: "codex", tasks,
  models: [astra, alternate].map(model => ({ model, levels: ["medium", "high", "xhigh"] })),
  access: [{ scope: "project", tools: ["repo"], data: ["private"] }],
});
const metric = (work, elapsed, accepted = 10) => ({
  basis: "local-v1", count: 10, accepted, capability: accepted / 10, work, elapsed,
});
const route = (input, lookup = () => undefined, snapshot) => selectNative(input, { lookup, snapshot }).decisions;

test("native frontier compares work through acceptance, quality and time, falling back to native fit", () => {
  const input = batch(task("work"));
  for (const [evidence, expected] of [
    [metric(15, 10), alternate], // Same acceptance at lower work.
    [metric(20, 5), alternate],
    [metric(25, 6), astra], // The cheap first answer needed another repair.
    [metric(5, 5, 3), astra], // Most answers fail the same check.
    [metric(0, 0, 0), astra],
    [{ ...metric(1, 1), basis: "aa-other" }, astra],
    [{}, astra],
  ]) {
    const lookup = ({ model }) => model === astra ? metric(20, 10) : evidence;
    assert.equal(route(input, lookup)[0].model, expected);
  }
  const tradeoff = ({ model }) => model === astra ? metric(20, 10) : metric(25, 6);
  assert.equal(route({ ...input, priority: "time" }, tradeoff)[0].model, alternate);
  assert.equal(route({ ...input, deadlineSeconds: 8 }, tradeoff)[0].model, alternate);
  input.models.reverse();
  assert.equal(route(input, () => ({}))[0].model, alternate);
  input.models[1].default = "medium";
  assert.equal(route(input, () => ({}))[0].model, astra);
});

const pooled = models => ({ associations: models.map(({ model }) => ({
  model, provider: "gateway", allowance: "shared", ocxPool: "shared",
})) });
function quota(mode, remaining = 100) {
  return { mode, windows: () => ({ weekly: { remaining }, "5h": { remaining: 100 } }) };
}

test("native quota pressure changes peers without displacing pins or disclosing estimates", () => {
  const input = batch(task("work"));
  input.quota = pooled(input.models);
  const lookup = () => metric(20, 10);
  for (const [band, winner] of [["balanced", astra], ["prefer-alternates", alternate], ["exhausted", alternate]]) {
    const snapshot = quota(b => b.model === astra ? band : "balanced");
    const [choice] = route(input, lookup, snapshot);
    assert.equal(choice.model, winner);
    assert.doesNotMatch(JSON.stringify(choice), /workBasis|elapsed|pressure|capability|price|saving|rate|demand|cost|amount|proxy/i);
    const pinned = { ...input, constraints: [{ id: "work", pin: { model: astra } }] };
    assert.equal(route(pinned, lookup, snapshot)[0].action, band === "exhausted" ? "blocked" : "assign");
  }
});

test("native reserves deferred checkers first and shares balances across models and windows", () => {
  const input = batch(task("a"), task("b", "tests"), task("check", "acceptance", ["a", "b"]),
    task("review", "adversarial-finding", ["check"]));
  input.quota = pooled(input.models);
  const snapshot = quota(() => "balanced", 10);
  const lookup = ({ workload }) => ({ ...metric(20, 10), demand: { weekly: workload === "acceptance" ? 2 : 3 } });
  assert.deepEqual(route(input, lookup, snapshot).map(d => d.action), ["assign", "blocked", "defer", "defer"]);
  input.quota.associations[1].allowance = "different";
  assert.deepEqual(route(input, lookup, snapshot).map(d => d.action), ["assign", "assign", "defer", "defer"]);
  snapshot.windows = () => ({ weekly: { remaining: 100 }, "5h": { remaining: 2 } });
  assert.equal(route(input, () => ({ demand: { "5h": 3 } }), snapshot)[0].action, "blocked");
});

test("native compares complete optional splits, including scheduling, repair and required checks", () => {
  const input = batch(task("a"), task("b"),
    task("check", "acceptance", ["a", "b"]), task("review", "adversarial-finding", ["check"]));
  input.slots = 2;
  input.standards = [
    { ids: ["a", "b"], workload: "combined", check: "suite-v1" },
    { ids: ["a"], workload: "left", check: "suite-v1" },
    { ids: ["b"], workload: "right", check: "suite-v1" },
  ];
  const metrics = {
    combined: metric(65 + 5 + 10, 34), left: metric(26, 16), right: metric(24 + 8, 14),
    integration: metric(12, 4), acceptance: metric(12, 9), adversarial: metric(8, 7),
  };
  const lookup = ({ workload }) => metrics[workload];
  const count = (changes = {}, snapshot) => route({ ...input, ...changes }, lookup, snapshot)
    .filter(d => d.action === "assign").length;
  assert.equal(count(), 2); // 90 and 36 seconds beats 100 and 50 seconds.
  metrics.right = metric(24 + 28, 14);
  assert.equal(count(), 1); // 110 loses even when faster.
  metrics.right = metric(24 + 8, 14);
  assert.equal(count({ slots: 1 }), 1);
  assert.equal(count({ quota: pooled(input.models) }, quota(() => "reserve")), 1);
  metrics.combined.elapsed = 30; // Parallel pieces take 16 seconds, not their sum of 30.
  assert.equal(count(), 2);
  const snapshot = quota(() => "balanced", 10);
  const readings = { quota: pooled(input.models) };
  for (const [key, value] of Object.entries(metrics)) {
    value.demand = { weekly: { combined: 4, left: 3, right: 3, integration: 1, acceptance: 2, adversarial: 1 }[key] };
  }
  assert.equal(count(readings, snapshot), 1); // The 5h demand is unknown.
  for (const value of Object.values(metrics)) value.demand["5h"] = 1;
  assert.equal(count(readings, snapshot), 2);
  assert.equal(count(readings, quota(() => "balanced", 9)), 1);
  metrics.integration = undefined;
  assert.equal(count(), 1);
});

test("native never shares a finite metered grant beyond its exclusive budget", () => {
  const input = batch(task("a"), task("b", "tests"));
  Object.assign(input.access[0], { billing: "metered", budget: "grant", maximum: 6 });
  const budget = { id: "grant", limit: 12, reserved: 1, committed: 1, exclusive: true };
  input.budgets = [budget];
  assert.deepEqual(route(input).map(d => d.action), ["assign", "blocked"]);
  budget.exclusive = false;
  assert.ok(route(input).every(d => d.action === "blocked"));
});

test("native cold start protects a committed checker, then reselects after confirmed release", () => {
  const input = batch(task("edit"), task("judge", "acceptance", ["edit"]));
  for (const model of input.models) {
    model.default = "medium";
    model.levels.unshift("low");
  }
  const owner = { worker: "judge", model: astra, effort: "high" };
  input.constraints = [{ id: "judge", owner }];
  const [cold] = route(input);
  assert.deepEqual([cold.action, cold.model, cold.effort], ["assign", alternate, "medium"]);
  input.constraints.push({ id: "edit", owner: { worker: "editing", model: astra, effort: "high" } });
  assert.equal(route(input)[0].action, "retain");
  input.constraints.pop();
  input.tasks[0].outputs = ["fact"];
  assert.equal(route(input)[0].effort, "low");
  input.constraints.push({ id: "edit", pin: { model: astra } });
  assert.equal(route(input)[0].model, astra);
  input.constraints[0].owner.model = alternate;
  const blocked = route(input);
  assert.equal(blocked.length, 2);
});

test("native cold load accounts for distinct allowance commitments without interpreting names", () => {
  const input = batch(task("edit"), task("judge", "acceptance", ["edit"]));
  input.models.unshift({ model: "other/one", levels: ["medium"] });
  input.quota = pooled(input.models);
  input.quota.associations[2].allowance = "alternate";
  const snapshot = quota(() => "balanced");
  assert.equal(route(input, () => ({}), snapshot)[0].model, alternate);
  delete input.quota;
  assert.equal(route(input, () => ({}))[0].model, "other/one");
});

test("native cold start keeps disjoint owned edits independent and serializes overlapping writes", () => {
  const edits = ["a", "b"].map(id => ({ ...task(id), effects: ["write"], resources: [id] }));
  const input = batch(...edits);
  input.constraints = edits.map(({ id }) => ({ id, owner: { worker: id, model: alternate, effort: "medium" } }));
  assert.deepEqual(route(input).map(d => d.action), ["retain", "retain"]);
  edits[1].resources = ["a"];
  assert.ok(route(input).every(d => d.action === "defer"));
  input.constraints = [];
  assert.deepEqual(route(input)[0].ids, ["a", "b"]);
});

test("native drops a dominated alternative even with another candidate missing measurements", () => {
  const input = batch(task("edit"));
  input.models.push({ model: "unmeasured", levels: ["medium"] });
  const lookup = ({ model }) => ({ [astra]: metric(30, 10), [alternate]: metric(20, 8) })[model];
  assert.equal(route(input, lookup)[0].model, alternate);
  assert.equal(route(input, () => undefined)[0].model, astra);
});

test("native missing estimates cannot spend the last capacity reserved for the checker", () => {
  const input = batch(task("edit"), task("judge", "acceptance", ["edit"]));
  input.quota = pooled(input.models);
  const lookup = ({ workload }) => workload === "acceptance" ? { demand: { weekly: 5 } } : undefined;
  assert.equal(route(input, lookup, quota(() => "balanced", 5))[0].action, "blocked");
  assert.equal(route(input, lookup, quota(() => "balanced", 6))[0].action, "assign");
});

test("native malformed optional measurements leave ordinary work eligible without accepting route hints", () => {
  const input = batch(task("a"));
  const expected = route(input);
  for (const fields of [{ standards: "missing" }, { quota: { associations: "missing" } },
    { quota: { associations: [null], readings: "bad" } }]) {
    assert.deepEqual(route({ ...input, ...fields }), expected);
  }
  assert.equal(selectNative({ ...input, quota: { routes: [] } }).action, "blocked");
});
