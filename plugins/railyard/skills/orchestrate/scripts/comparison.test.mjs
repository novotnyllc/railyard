import { test } from "node:test";
import assert from "node:assert/strict";
import { selectBatch } from "./route.mjs";
import { jobHistory } from "./selection-data.mjs";
import { compareRemaining, planBatch, rankBy, rankChoices } from "./adaptive-comparison.mjs";
import { approve } from "./test/host-record.mjs";

const astra = "gpt-6.3-astra";
const alternate = "new/model";
const task = (id, output = "code", dependencies = []) => ({
  id, scope: "project", data: "private", tools: ["repo"], endpoint: "local", effects: [],
  outputs: [output], checks: ["suite-v1"], dependencies,
});
const batch = (...tasks) => ({
  batch: "example", client: "codex", tasks,
  models: [astra, alternate].map(model => ({ model, levels: ["medium", "high", "xhigh"] })),
  access: [{ scope: "project", tools: ["repo"], data: ["private"] }],
});
const metric = (work, elapsed, accepted = 10) => ({
  basis: "local-v1", count: 10, accepted, capability: accepted / 10, work, elapsed,
});
const route = (input, lookup = () => undefined, snapshot, resolveChoice) =>
  selectBatch(input, { lookup, snapshot, resolveChoice }).decisions;

test("deadline comparison includes the mandatory review", () => {
  const input = batch(task("edit"), task("review", "finding", ["edit"]));
  const lookup = ({ workload, model }) => workload === "review" ? metric(1, 5) :
    model === astra ? metric(1, 8) : metric(10, 3);
  assert.equal(route({ ...input, deadlineSeconds: 10 }, lookup)[0].model, alternate);
  assert.equal(route({ ...input, deadlineSeconds: 13 }, lookup)[0].model, astra);
});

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
  model, provider: "openai", allowance: "shared", ocxPool: "shared",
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
    const pinned = { ...input, constraints: [{ id: "work", source: { id: "work", ref: "policy" }, pin: { model: astra } }] };
    const host = approve({ id: "work", pin: { model: astra } });
    assert.equal(route(pinned, lookup, snapshot, host)[0].action, band === "exhausted" ? "blocked" : "assign");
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
  input.constraints = [{ id: "check", owner: { worker: "integrator", model: astra, effort: "high" } }];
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
  assert.equal(count({ constraints: [] }), 1);
  const integration = metrics.integration;
  for (const capability of [0.01, undefined]) {
    metrics.integration = { ...integration, count: 100, accepted: 1, capability };
    assert.equal(count(), 1);
  }
  metrics.integration = integration;
  for (const dependencies of [[], ["a"], ["a", "b"]]) {
    input.tasks[2].dependencies = dependencies;
    const groups = route(input, lookup).filter(d => d.operation === "implementation");
    assert.equal(groups.length, dependencies.length === 2 ? 2 : 1);
  }
  input.tasks[2].tools = [];
  assert.equal(count(), 1);
  input.tasks[2].tools = ["repo"];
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
  input.constraints.push({ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model: astra } });
  assert.equal(route(input, undefined, undefined, approve({ id: "edit", pin: { model: astra } }))[0].model, astra);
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
  assert.equal(selectBatch({ ...input, quota: { routes: [] } }).action, "blocked");
});

test("native holds owned and uncertain writes until release even with a passed check", () => {
  const input = batch(...["edit", "fix", "other"].map(id => ({
    ...task(id), effects: ["write"], resources: [id === "other" ? "other" : "same"],
  })), task("accept", "acceptance", ["edit"]));
  input.results = [{ id: "edit", check: "suite-v1", status: "passed" }];
  for (const effort of ["low", "medium"]) {
    input.constraints = [{ id: "edit", owner: { worker: "active", model: astra, effort } }];
    assert.equal(route(input).find(d => d.ids.includes("fix")).action, "defer");
  }
  input.constraints = [{ id: "edit", attempts: [{ model: astra, outcome: "timeout" }] }];
  for (const results of [[], input.results]) {
    const decisions = route({ ...input, results });
    assert.deepEqual(decisions.map(d => d.action), ["blocked", "defer", "assign", "defer"]);
  }
  input.constraints = [];
  assert.equal(route(input).find(d => d.ids.includes("fix")).action, "assign");
});

test("native retains one compatible grouped writer and validates every retained member", () => {
  const input = batch(...["a", "b"].map(id => ({ ...task(id), effects: ["write"] })));
  const [initial] = route(input);
  const owner = { model: initial.model, effort: initial.effort, worker: "group" };
  input.constraints = initial.ids.map(id => ({ id, owner }));
  const resumed = route(input);
  assert.deepEqual(resumed.map(d => [d.action, d.ids]), [["retain", ["a", "b"]]]);
  input.constraints[1].source = { id: "b", ref: "policy" };
  input.constraints[1].pin = { model: alternate };
  assert.deepEqual(route(input), resumed);
  const proof = approve({ id: "b", pin: { model: alternate } });
  assert.equal(route(input, undefined, undefined, proof)[1].action, "blocked");
});

test("native preserves committed demand when checkers run short and reports exhausted deferred checks", () => {
  const input = batch(task("edit"), task("extra", "tests"), task("judge", "acceptance", ["edit"]));
  input.constraints = [{ id: "edit", owner: { model: astra, effort: "medium", worker: "active" } }];
  input.quota = pooled(input.models);
  const lookup = ({ workload }) => ({ demand: { weekly: workload === "tests" ? 1 : 6 } });
  const decisions = route(input, lookup, quota(() => "balanced", 10));
  assert.equal(decisions[1].action, "blocked");
  assert.equal(decisions[2].action, "blocked");
  input.quota.associations[1].allowance = "other";
  const separate = route(input, lookup, quota(() => "balanced", 10));
  assert.equal(separate[1].model, alternate);
  const held = route(input, lookup, quota(() => "exhausted"));
  assert.equal(held[2].reason, "capacity");
});

test("native carries metered money only for its exact retained assignment", () => {
  const input = batch(task("a"), task("b", "tests"));
  Object.assign(input.access[0], { billing: "metered", budget: "grant", maximum: 6 });
  const owner = { worker: "active", model: astra, effort: "medium" };
  const reservation = { ...owner, ids: ["a"], amount: 6 };
  input.constraints = [{ id: "a", owner }];
  input.budgets = [{ id: "grant", limit: 6, committed: 0, reserved: 6, exclusive: true, reservations: [reservation] }];
  assert.deepEqual(route(input).map(d => d.action), ["retain", "blocked"]);
  for (const change of [{ worker: "wrong" }, { amount: 7 }, { ids: ["b"] }, { model: alternate }, { effort: "low" }]) {
    input.budgets[0].reservations = [{ ...reservation, ...change }];
    assert.equal(route(input)[0].action, "blocked");
  }
});

test("native compares unknown pressure neutrally and keeps member demand when grouped", () => {
  const input = batch(task("a"), task("b"));
  input.quota = pooled(input.models);
  input.quota.associations.pop();
  const snapshot = quota(() => "reserve", 10);
  assert.equal(route(input, undefined, snapshot)[0].model, alternate);
  const lookup = () => ({ demand: { weekly: 6 } });
  const [choice] = route(input, lookup, quota(() => "balanced", 10));
  assert.equal(choice.model, alternate);
  assert.deepEqual(choice.ids, ["a", "b"]);
  delete input.quota;
  const unreliable = ({ model }) => model === astra ? metric(1, 2, 3) : metric(7, 4);
  assert.equal(route(input, unreliable)[0].model, alternate);
});

test("native rejects contradictory provider identities for judgments", () => {
  const input = batch(task("architecture", "architecture"));
  input.models = [{ ...input.models[0], provider: "openai" }];
  input.quota = pooled(input.models);
  input.quota.associations[0].provider = "other";
  assert.equal(route(input, undefined, quota(() => "balanced"))[0].action, "blocked");
  input.constraints = [{ id: "architecture", owner: { model: astra, provider: "openai", effort: "xhigh", worker: "a" } }];
  input.results = [{ id: "architecture", check: "suite-v1", status: "passed" }];
  assert.equal(route(input, undefined, quota(() => "balanced"))[0].action, "blocked");
});

test("native compares elapsed time independently of rate versions and minor acceptance differences", () => {
  const input = { ...batch(task("edit")), priority: "time", deadlineSeconds: 5 };
  const slow = { ...metric(1, 150), count: 1, accepted: 1 };
  for (const fast of [{ ...metric(10, 3), basis: "local-v1:r2" },
    { ...metric(10, 3), count: 1000, accepted: 999, capability: 0.999 }]) {
    assert.equal(route(input, ({ model }) => model === astra ? slow : fast)[0].model, alternate);
  }
});

test("native counts an existing Persistent Astra acceptance owner without launching or continuing it", () => {
  const input = batch(task("edit"), task("judge", "acceptance", ["edit"]));
  const owner = { worker: "special", model: astra, effort: "persistent", provider: "openai" };
  input.constraints = [{ id: "judge", owner }];
  const [edit, check] = route(input);
  assert.equal(edit.model, alternate);
  assert.equal(check.action, "defer");
  input.results = [{ id: "edit", check: "suite-v1", status: "passed" }];
  const ready = route(input)[1];
  assert.deepEqual([ready.action, ready.reason, ready.effort], ["defer", "specialized-owner", undefined]);
  input.tasks[1].effects = ["write"];
  assert.equal(route(input)[1].action, "blocked");
  input.tasks[1].effects = [];
  input.tasks[1].outputs = ["code"];
  assert.equal(route(input)[1].action, "blocked");
  const persistent = { id: "judge", source: { id: "judge", ref: "policy" }, pin: { effort: "persistent" } };
  assert.equal(route({ ...input, constraints: [persistent] })[1].reason, "persistent-preflight");
  for (const constraint of [{ history: { model: astra, effort: "persistent" } },
    { owner: { ...owner, model: alternate } }]) {
    assert.equal(selectBatch({ ...input, constraints: [{ id: "judge", ...constraint }] }).action, "blocked");
  }
});

test("native effort translation uses only exact provider and model pairs and comparable observed settings", () => {
  const input = batch(task("edit"));
  const direct = { provider: "deepseek", model: "deepseek-flash", levels: ["low", "medium", "high", "xhigh", "max"] };
  const bridged = { ...direct, model: "Abliterator/deepseek-v4.1-flash-abliterated", provider: "Abliterator" };
  for (const [row, expected] of [[direct, "high"], [{ ...direct, model: "deepseek-v4-pro" }, "high"],
    [bridged, "medium"], [{ ...bridged, provider: "deepseek" }], [{ ...direct, model: "other/deepseek-flash" }],
    [{ ...direct, provider: "other" }], [{ ...direct, provider: undefined }]]) {
    input.models = [row];
    const queries = [];
    const [chosen] = route(input, q => { queries.push(q); });
    assert.deepEqual([chosen.effort, chosen.expectedEffort, queries[0].effort], ["medium", expected, expected ?? "medium"]);
    assert.equal("observed" in chosen, false);
  }
  input.models = [direct, bridged];
  assert.equal(route(input)[0].model, bridged.model);
  const lookup = ({ model, effort }) => model === direct.model && effort === "high" ? metric(1, 2) : metric(8, 9);
  assert.equal(route(input, lookup)[0].model, direct.model);
});

test("native mapped effort must meet actual pins and role floors on any model", () => {
  const input = batch(task("edit"));
  for (const [provider, model] of [["deepseek", "deepseek-v4-pro"],
    ["Abliterator", "Abliterator/deepseek-v4.1-flash-abliterated"]]) {
    input.models = [{ provider, model, levels: ["low", "medium", "high", "xhigh", "max", "ultra"] }];
    input.constraints = [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model, provider, effort: "xhigh" } }];
    const host = effort => approve({ id: "edit", pin: { model, provider, effort } });
    assert.equal(route(input, undefined, undefined, host("xhigh"))[0].action, "blocked");
    for (const effort of ["low", "high", "max"]) {
      input.constraints[0].pin.effort = effort;
      const [decision] = route({ ...input, tasks: [task("edit", "fact")] }, undefined, undefined, host(effort));
      assert.deepEqual([decision.effort, decision.expectedEffort], [effort, effort]);
    }
    input.constraints = [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model, provider, originalUser: true } }];
    const named = output => selectBatch({ ...input, tasks: [task("edit", output)] }, { now: 100, lookup: () => undefined,
      resolveChoice: () => ({ batch: "example", id: "edit", scope: "project", outputs: [output], ref: "policy",
        pin: { model, provider, originalUser: true }, origin: "user", revoked: false, expiresAt: 200, allowRoleOverride: true }) }).decisions[0];
    assert.equal(named("adversarial-finding").effort, "high");
    assert.equal(named("finding").action, "assign");
    const [open] = route({ ...input, tasks: [task("edit", "architecture")], constraints: [] });
    assert.deepEqual([open.model, open.effort], [model, "high"]);
  }
});

test("native reserves future integration without blocking its own disjoint writing prerequisites", () => {
  const ids = ["a", "b"];
  const edits = ids.map(id => ({ ...task(id), effects: ["write"], resources: [id] }));
  const input = batch(...edits, { ...task("check", "acceptance", ids), effects: ["write"],
    outputs: ["acceptance", "integration"], resources: ids });
  input.slots = 2;
  input.standards = [{ ids, workload: "combined", check: "suite-v1" }];
  const owner = { model: astra, effort: "high", worker: "integrator" };
  const rule = { id: "check", owner };
  input.constraints = [rule];
  const choose = () => route(input, ({ workload }) => workload === "combined" ? metric(100, 100) : metric(10, 10));
  assert.equal(choose().at(-1).reason, "active-integration-owner");
  assert.ok(choose().slice(0, 2).every(d => d.reason === "writer-in-scope"));
  owner.reserved = true;
  assert.deepEqual(choose().map(d => [d.ids, d.action]), [[["a"], "assign"], [["b"], "assign"], [["check"], "defer"]]);
  rule.attempts = [{ model: astra, outcome: "timeout" }];
  assert.ok(choose().every(d => d.action !== "assign"));
  delete rule.attempts;
  input.results = [{ id: "check", check: "suite-v1", status: "passed" }];
  assert.ok(choose().every(d => d.action !== "assign"));
  input.results = ids.map(id => ({ id, check: "suite-v1", status: "passed" }));
  assert.equal(choose().at(-1).reason, "confirm-integration-owner");
  input.constraints.push({ id: "a", owner: { model: alternate, effort: "medium", worker: "writer" } });
  assert.equal(choose().at(-1).reason, "writer-in-scope");
  input.constraints.pop();
  delete owner.reserved;
  assert.equal(choose().at(-1).action, "retain");
});

test("native trusted quota provider restricts mapped effort without creating a grant or a provider pin match", () => {
  const input = batch(task("edit"));
  const model = "deepseek-flash";
  input.models = [{ model, levels: ["medium", "xhigh"] }];
  input.quota = { associations: [{ model, provider: "deepseek", ocxPool: "one", allowance: "one" }] };
  const choose = proof => route(input, undefined, quota(() => "balanced"), proof)[0];
  for (const pin of [{ effort: "xhigh" }, { provider: "deepseek" }]) {
    input.constraints = [{ id: "edit", source: { id: "edit", ref: "policy" }, pin }];
    assert.equal(choose(approve({ id: "edit", pin })).action, "blocked");
  }
  delete input.constraints;
  input.access[0].providers = ["deepseek"];
  assert.equal(choose().action, "blocked");
  delete input.access[0].providers;
  assert.equal(choose().expectedEffort, "high");
});

test("native deferred active writer still consumes its existing allowance during reconciliation", () => {
  const input = batch(...[["a", "code"], ["b", "repair"], ["c", "tests"]].map(([id, output]) => ({
    ...task(id, output), effects: ["write"], resources: [id === "c" ? "other" : "same"],
  })));
  input.constraints = [{ id: "a", owner: { worker: "active", model: astra, effort: "medium" } },
    { id: "b", attempts: [{ model: astra, outcome: "timeout" }] }];
  input.quota = pooled(input.models);
  const lookup = ({ workload }) => ({ demand: { weekly: workload === "tests" ? 1 : 5 } });
  const run = remaining => route(input, lookup, quota(() => "balanced", remaining));
  assert.deepEqual(run(5).map(d => d.reason), ["writer-in-scope", "reconcile-attempt", "capacity"]);
  assert.equal(run(6)[2].action, "assign");
});

test("native keeps one reservation when a retained group has ready and deferred writes", () => {
  const edits = ["a", "b"].map(id => ({ ...task(id), effects: ["write"], resources: [id] }));
  const input = batch(...edits, task("extra", "tests"));
  const owner = { worker: "same", model: astra, effort: "medium" };
  input.constraints = edits.map(({ id }) => ({ id, owner }));
  Object.assign(input.access[0], { billing: "metered", budget: "meter", maximum: 6 });
  input.budgets = [{ id: "meter", exclusive: true, limit: 6, committed: 0, reserved: 6,
    reservations: [{ ...owner, ids: ["a", "b"], amount: 6 }] }];
  assert.deepEqual(route(input).map(d => [d.ids, d.action]), [[["a", "b"], "retain"], [["extra"], "blocked"]]);
  edits[1].dependencies = ["a"];
  const status = () => route(input).map(d => [d.ids, d.action, d.reason]);
  assert.deepEqual(status(), [[["a"], "retain", "existing-owner"], [["b"], "defer", "dependency"],
    [["extra"], "blocked", "capacity"]]);
  edits[1].dependencies = [];
  input.tasks.push({ ...task("uncertain", "repair"), effects: ["write"], resources: ["b"] });
  input.constraints.push({ id: "uncertain", attempts: [{ model: astra, outcome: "timeout" }] });
  assert.deepEqual(status().slice(0, 2), [[["a"], "retain", "existing-owner"], [["b"], "defer", "writer-in-scope"]]);
  edits[0].resources = ["b"];
  assert.deepEqual(status()[0], [["a", "b"], "defer", "writer-in-scope"]);
});

const open = { provider: "openai", ocxPool: "one", allowance: "one" };
const other = { provider: "anthropic", ocxPool: "two", allowance: "two" };
const evidenceFor = ({ id }) => ({ id, settled: "owner", check: "detecting", independent: true,
  change: "local", reversible: true, consequence: "visible", context: "cold" });
function trial(input, { lookup = () => undefined, snapshot, resolveChoice, slots, ...settings } = {}) {
  const adaptive = { mode: "trial", policy: "B", probability: 0.5, evidence: input.tasks.map(evidenceFor), ...settings };
  return selectBatch(input, { lookup, snapshot, resolveChoice, slots, adaptive, now: 1000 }).decisions;
}
function twoPools(...tasks) {
  const input = batch(...tasks);
  input.models = [{ model: astra, provider: "openai", levels: ["medium", "high"] },
    { model: alternate, provider: "anthropic", levels: ["medium"] }];
  input.quota = { associations: [{ ...open, model: astra }, { ...other, model: alternate }] };
  return input;
}
function attempt(job, model, result, at = 1) {
  const pair = { route: "native", model, provider: model === astra ? "openai" : "anthropic", effort: "medium" };
  return [
    { id: job + "-start", job, at, kind: "start", requested: pair, observed: pair, workload: "implementation",
      check: "suite-v1", harness: "codex", consequence: "visible", policy: "B", probability: 0.5 },
    { id: job + "-close", job, at: at + 1, kind: "close", status: "accepted", ...result },
  ];
}

test("adaptive compares the full starting path, including rescue on another allowance", () => {
  const input = twoPools(task("edit"));
  const snapshot = { mode: () => "balanced",
    windows: () => ({ weekly: { remaining: 20, observedAt: 1000, reset: 2200, seconds: 604800 } }) };
  const forecast = [open, other].map(pool => ({ ...pool, window: "weekly", observedAt: 1000, reset: 2200,
    refill: "fixed", upcoming: pool === open ? 25 : 0 }));
  const charge = (pool, amount, part = "total") => ({ ...pool, window: "weekly", amount, part });
  for (const [rescues, expected, winner] of [[3, 4.6, alternate], [8, 10.6, astra]]) {
    const events = attempt("direct", astra, { charges: [charge(open, 10)] });
    for (let i = 0; i < 10; i++) {
      const rescued = i < rescues;
      // Include a local repair. A measured total already contains that repair.
      events.push(...attempt("alt" + i, alternate, { rescued, mixed: rescued, corrections: i === 9 ? 1 : 0,
        charges: [charge(other, 2), charge(open, 1, "oversight"), charge(open, rescued ? 12 : 0, "rescue")] }));
    }
    const jobs = jobHistory(events);
    const start = events[2];
    const path = jobs.estimate({ ...start, ...start.observed });
    assert.equal(path.charges.find(c => c.provider === "openai").amount, expected);
    const [choice] = trial(input, { jobs, snapshot, forecast });
    assert.equal(choice.model, winner);
    assert.doesNotMatch(JSON.stringify(choice), /amount|work|charge|shortfall|cost|demand/);
  }
});

test("adaptive choices remain stable, learn on reversible assignments and preserve serious holds", () => {
  const input = twoPools(task("edit"));
  input.models[0].levels = ["medium"];
  const first = trial(input)[0];
  assert.equal(first.reason, "insufficient-evidence");
  input.models.reverse();
  assert.deepEqual(trial(input)[0], first);
  // The tie draw picks the first model. Learning then moves to the untried peer.
  const untried = first.model === astra ? alternate : astra;
  const events = attempt("one", first.model, {});
  assert.equal(trial(input, { jobs: jobHistory(events) })[0].model, untried);
  const defect = { id: "found", job: "one", kind: "followup", at: 3, defect: "serious" };
  const jobs = jobHistory([...events, defect]);
  const grouped = twoPools(task("a"), task("b"));
  grouped.tasks[0].checks.push("extra-v1");
  grouped.tasks[1].checks = ["another-v1"];
  for (const policy of ["A", "B", "C"]) {
    assert.equal(trial(grouped, { jobs, policy })[0].model, untried);
  }
  const pin = { id: "edit", source: { id: "edit", ref: "policy" }, pin: { model: first.model, effort: "medium" } };
  const resolveChoice = approve({ id: "edit", pin: { model: first.model, effort: "medium" } });
  assert.equal(trial({ ...input, constraints: [pin] }, { jobs, resolveChoice })[0].action, "blocked");
  const lookup = ({ model }) => model === astra ? { ...metric(4, 4, 0), count: 1 } : { ...metric(5, 5), count: 1 };
  assert.equal(trial(input, { lookup, policy: "A" })[0].model, alternate);
  for (const policy of ["B", "C"]) {
    assert.equal(trial(input, { lookup, policy })[0].model, astra);
    const evidence = [{ ...evidenceFor(input.tasks[0]), independent: false }];
    assert.equal(trial(input, { lookup, policy, evidence })[0].model, alternate);
    const weak = q => q.model === astra ? metric(1, 1, 0) : metric(5, 5);
    assert.equal(trial(input, { lookup: weak, policy })[0].model, alternate);
  }
});

test("adaptive coding comparisons skip a small frontier gain at a large cost and time premium", () => {
  const input = batch(task("mockup"));
  input.models = [{ model: alternate, levels: ["medium", "high", "xhigh"] }];
  assert.equal(route(input)[0].effort, "medium");
  input.priority = "capability";
  const rows = {
    medium: { capability: .5824, work: 7.51, elapsed: 1879 },
    high: { capability: .5847, work: 15.47, elapsed: 3195 },
    // Even a dominant XHigh option needs an explicit pin.
    xhigh: { capability: 1, work: 1, elapsed: 1 },
  };
  const lookup = ({ effort }) => ({ basis: "aa-coding-fixture", ...rows[effort] });
  const choose = policy => trial(input, { policy, lookup })[0].effort;
  for (const policy of ["B", "C"]) {
    assert.equal(choose(policy), "medium");
    const grouped = { ...input, tasks: [...input.tasks, task("second")] };
    assert.deepEqual(trial(grouped, { policy, lookup }).map(d => [d.ids, d.effort]),
      [[["mockup", "second"], "medium"]]);
    input.constraints = [{ id: "mockup", source: { id: "mockup", ref: "policy" }, pin: { effort: "xhigh" } }];
    const host = approve({ id: "mockup", pin: { effort: "xhigh" } });
    assert.equal(trial(input, { policy, lookup, resolveChoice: host })[0].effort, "xhigh");
    delete input.constraints;
    const original = rows.high;
    for (const change of [{ capability: .60 }, { work: undefined }, { elapsed: 1900 }]) {
      rows.high = { ...original, ...change };
      assert.equal(choose(policy), "high");
    }
    const boundary = q => ({ ...lookup(q), ...({
      medium: { work: 7.08, elapsed: 7.08 }, high: { work: 10.62, elapsed: 10.62 },
    })[q.effort] });
    assert.equal(trial(input, { policy, lookup: boundary })[0].effort, "medium");
    rows.medium.capability = 58.21 / 100;
    rows.high = { ...original, capability: 58.71 / 100 };
    assert.equal(choose(policy), "high");
    rows.medium.capability = .5824;
    rows.high = original;
    const local = q => ({ ...lookup(q), basis: "local-v1", count: 10000 });
    assert.equal(trial(input, { policy, lookup: local })[0].effort, "high");
  }
});

test("adaptive effort earns its cost, preserves exact pins and collapses deployment aliases", () => {
  const input = batch(task("edit"));
  input.models = [{ model: alternate, provider: "example", levels: ["medium", "high", "xhigh", "max"] }];
  const evidence = [{ ...evidenceFor(input.tasks[0]), change: "harder" }];
  const lookup = ({ effort }) => ({ medium: metric(20, 8), high: metric(10, 7) })[effort];
  assert.equal(trial(input, { evidence, lookup })[0].effort, "high");
  input.constraints = [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { effort: "medium" } }];
  const resolveChoice = approve({ id: "edit", pin: { effort: "medium" } });
  assert.equal(trial(input, { evidence, lookup, resolveChoice })[0].effort, "medium");
  input.models[0] = { ...input.models[0], model: "deepseek-flash", provider: "deepseek" };
  assert.equal(trial(input, { evidence, lookup, resolveChoice })[0].action, "blocked");
  delete input.constraints;
  const mapped = trial(input, { evidence, lookup })[0];
  assert.deepEqual([mapped.effort, mapped.expectedEffort], ["medium", "high"]);
  input.models[0].provider = "near";
  assert.equal(trial(input, { evidence, lookup })[0].expectedEffort, undefined);
});

test("an optional stronger effort needs a matching reading on the lowest eligible effort of its model", () => {
  const priorities = [undefined, "time", "work", "capability"];
  for (const policy of ["B", "C"]) {
    const pick = (lookup, { resolveChoice, ...extra } = {}) =>
      trial({ ...batch(task("edit")), ...extra }, { policy, lookup, resolveChoice })[0];
    const only = (effort, reading, model) => q => q.effort === effort && (!model || q.model === model) ? reading : undefined;
    const work = { basis: "local-v1", work: 1 };
    assert.equal(pick(only("xhigh", work), { priority: "work" }).effort, "medium");
    assert.equal(pick(only("xhigh", { ...work, count: 4, capability: 1 }), { priority: "work" }).effort, "medium");
    assert.equal(pick(only("high", { ...metric(1, 1), work: undefined }), { priority: "time" }).effort, "medium");
    for (const priority of priorities) {
      // Unrelated readings on two models establish no gain on either.
      assert.equal(pick(only("high", work), { priority }).effort, "medium");
      const split = q => q.model === astra ? only("high", work)(q) : only("medium", { ...work, work: 3 })(q);
      assert.equal(pick(split, { priority }).effort, "medium");
      // A model-only pin implies no effort.
      const pinned = pick(only("high", work), { priority, resolveChoice: approve({ id: "edit", pin: { model: astra } }), constraints: [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model: astra } }] });
      assert.deepEqual([pinned.model, pinned.effort], [astra, "medium"]);
      // An intermediate reading cannot admit a dominated stronger effort.
      const ladder = q => ({ high: { ...work, work: 12 }, xhigh: { ...work, work: 36 } })[q.effort];
      assert.equal(pick(ladder, { priority }).effort, "medium");
    }
    // A matching lower reading keeps the measured gain.
    const gain = q => ({ medium: metric(20, 8), high: metric(10, 7) })[q.effort];
    assert.equal(pick(gain).effort, "high");
    assert.equal(pick(gain, { priority: "work" }).effort, "high");
    // The upgrade stays measured when the lower effort misses a real deadline.
    const late = q => q.model !== astra ? undefined : ({ medium: metric(20, 100), high: metric(30, 7) })[q.effort];
    const timely = pick(late, { priority: "work", deadlineSeconds: 50 });
    assert.deepEqual([timely.model, timely.effort], [astra, "high"]);
    // A lone timing cannot win a deadline the lower effort is not known to miss.
    const timing = { ...metric(1, 1), work: undefined };
    for (const deadlineSeconds of [3600, 10000]) {
      assert.equal(pick(only("xhigh", timing), { deadlineSeconds }).effort, "medium");
      const costly = q => q.model !== astra ? undefined :
        ({ medium: { basis: "local-v1", work: 1 }, xhigh: metric(36, 5) })[q.effort];
      const pinned = pick(costly, { deadlineSeconds, priority: "work", resolveChoice: approve({ id: "edit", pin: { model: astra } }),
        constraints: [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model: astra } }] });
      assert.deepEqual([pinned.model, pinned.effort], [astra, "medium"]);
    }
    // Silent work excludes an unobserved base without admitting its lone stronger reading.
    const input = batch(task("edit"));
    const silent = q => q.model === astra ? only("xhigh", metric(1, 1))(q) : only("medium", metric(3, 3))(q);
    const [quiet] = trial(input, { policy, lookup: silent, evidence: [{ ...evidenceFor(input.tasks[0]), consequence: "silent" }] });
    assert.deepEqual([quiet.model, quiet.effort], [alternate, "medium"]);
  }
});

test("a measured quota saving on the same windows justifies a stronger effort", () => {
  const input = batch(task("edit"));
  input.models = [{ model: astra, provider: "openai", levels: ["medium", "high"] }];
  input.quota = { associations: [{ ...open, model: astra }] };
  const weekly = { remaining: 40, observedAt: 1000, reset: 2200, seconds: 604800 };
  const hours = { remaining: 30, observedAt: 1000, reset: 2100, seconds: 18000 };
  const row = (window, reset, upcoming) => ({ ...open, window, observedAt: 1000, reset, refill: "fixed", upcoming });
  const tight = [row("weekly", 2200, 25)];
  for (const policy of ["B", "C"]) {
    const pick = (demand, windows = { weekly }, forecast = tight) => trial(input, { policy, forecast,
      lookup: q => ({ ...metric(5, 5), demand: demand[q.effort] }),
      snapshot: { mode: () => "balanced", windows: () => windows } })[0].effort;
    // The stronger effort removes a projected shortfall the lower one leaves.
    assert.equal(pick({ medium: { weekly: 39 }, high: { weekly: 1 } }), "high");
    // An equal draw on a tighter unrelated window does not hide the saving.
    assert.equal(pick({ medium: { weekly: 39, "5h": 2 }, high: { weekly: 1, "5h": 2 } },
      { weekly, "5h": hours }, [...tight, row("5h", 2100, 1)]), "high");
    // No advantage, an unread debit on either effort and unmatched windows show no saving.
    assert.equal(pick({ medium: { weekly: 39 }, high: { weekly: 39 } }), "medium");
    assert.equal(pick({ medium: { weekly: 39 } }), "medium");
    assert.equal(pick({ high: { weekly: 1 } }), "medium");
    assert.equal(pick({}), "medium");
    assert.equal(pick({ medium: { weekly: 39 }, high: { "5h": 1 } }, { weekly, "5h": hours }), "medium");
    assert.equal(pick({ medium: { weekly: 39, "5h": 2 }, high: { weekly: 1 } }, { weekly, "5h": hours }), "medium");
    // Ample quota leaves nothing to save.
    assert.equal(pick({ medium: { weekly: 39 }, high: { weekly: 1 } }, { weekly: { ...weekly, remaining: 400 } }), "medium");
  }
});

test("a base effort that misses the deadline with its check tail cannot remove a measured upgrade", () => {
  const input = batch(task("edit"), task("check", "acceptance", ["edit"]));
  input.models = [{ model: astra, provider: "openai", levels: ["medium", "high"] }];
  input.deadlineSeconds = 10;
  const lookup = q => q.workload !== "implementation" ? metric(5, 4) : q.effort === "medium" ? metric(5, 7) : undefined;
  const high = { route: "native", model: astra, provider: "openai", effort: "high" };
  for (const policy of ["B", "C"]) {
    const jobs = jobHistory(attempt("path", astra, { mixed: false, rescued: false, work: 5, elapsed: 7 })
      .map(e => e.kind === "start" ? { ...e, requested: high, observed: high, policy } : e));
    const [edit] = trial(input, { policy, lookup, jobs });
    assert.deepEqual([edit.action, edit.model, edit.effort], ["assign", astra, "high"]);
    // Without the measured path the base still misses and nothing stronger is assumed.
    assert.equal(trial(input, { policy, lookup })[0].action, "blocked");
  }
});

test("typed media still qualifies a measured stronger effort", () => {
  const readings = { medium: metric(10, 15), high: metric(12, 5) };
  for (const policy of ["B", "C"]) {
    for (const tasks of [[task("clip", "video-processing")], [task("edit"), task("clip", "video-processing")]]) {
      const pick = (lookup, extra) => trial({ ...batch(...tasks), ...extra }, { policy, lookup }).find(d => d.ids.includes("clip"));
      const measured = q => q.model === astra ? readings[q.effort] : undefined;
      const timely = pick(measured, { deadlineSeconds: 10 });
      assert.deepEqual([timely.action, timely.model, timely.effort], ["assign", astra, "high"]);
      // A lone stronger reading shows no gain.
      const lone = pick(q => q.model === astra && q.effort === "high" ? readings.high : undefined, { deadlineSeconds: 10 });
      assert.deepEqual([lone.action, lone.model, lone.effort], ["assign", astra, "medium"]);
    }
  }
});

test("adaptive batch reserves checks and leaves the only fitting pool for its dependent job", () => {
  const snapshot = { mode: () => "balanced", windows: b => ({ weekly: { remaining: b.provider === "openai" ? 4 : 1 } }) };
  const lookup = ({ workload, model }) => ({ ...metric(model === astra ? 5 : 3, 1),
    demand: { weekly: workload === "acceptance" ? 2 : workload === "tests" && model === astra ? 3 : 1 } });
  for (const [regular, tight] of [["a", "b"], ["b", "a"]]) {
    const input = twoPools(task(regular), task(tight, "tests"), task("check", "acceptance", [regular, tight]));
    const result = trial(input, { snapshot, lookup });
    assert.equal(result.find(c => c.ids.includes(regular)).model, astra);
    assert.equal(result.find(c => c.ids.includes(tight)).model, alternate);
    assert.equal(result.at(-1).action, "defer");
  }
});

test("adaptive groups retain member demand and count a matching review once", () => {
  const input = twoPools(task("a"), task("b"), task("review", "acceptance", ["a", "b"]));
  input.models = input.models.slice(0, 1);
  const jobs = jobHistory(attempt("prior", astra, { charges: [
    { ...open, window: "weekly", amount: 2, part: "implementation" },
    { ...open, window: "weekly", amount: 3, part: "review", commitment: "review" },
  ] }));
  const lookup = ({ workload }) => workload === "acceptance" ? { demand: { weekly: 3 } } : undefined;
  const evidence = input.tasks.map(evidenceFor);
  evidence[2].commitment = "review";
  for (const [remaining, action] of [[7, "assign"], [6, "blocked"]]) {
    const snapshot = { mode: () => "balanced", windows: () => ({ weekly: { remaining } }) };
    assert.equal(trial(input, { jobs, lookup, snapshot, evidence })[0].action, action);
  }
});

test("adaptive checkpoint requires measured cold reconstruction and a net improvement", () => {
  const owner = { work: 8, elapsed: 8, demand: 4, capability: 0.9 };
  const replacement = { work: 4, elapsed: 4, demand: 2, capability: 0.9 };
  const handoff = { work: 2, elapsed: 2, demand: 1, reuse: "measured" };
  const compare = changes => compareRemaining({ owner, replacement, handoff, context: "warm", ...changes });
  assert.equal(compare(), true);
  for (const changes of [{ context: "unknown" }, { handoff: { ...handoff, reuse: "unknown" } },
    { handoff: { ...handoff, demand: 3 } }, { deadlineSeconds: 5 },
    { replacement: { ...replacement, capability: 0.8 } }, { replacement: { ...replacement, work: null } },
    { owner: { ...owner, demand: 1, elapsed: 1 } }]) assert.equal(compare(changes), false);
});

test("adaptive uses the tightest shared window without treating unknown pressure as spare quota", () => {
  const input = batch(task("edit"));
  input.quota = pooled(input.models);
  const lookup = ({ model }) => ({ ...metric(model === astra ? 10 : 12, 1),
    demand: model === astra ? { weekly: 1, "5h": 4 } : { weekly: 8, "5h": 1 } });
  const snapshot = { mode: () => "reserve",
    windows: () => ({ weekly: { remaining: 40 }, "5h": { remaining: 6 } }) };
  assert.equal(trial(input, { lookup, snapshot })[0].model, alternate);
  assert.equal(trial({ ...input, priority: "work" }, { lookup, snapshot })[0].model, astra);
  input.quota.associations.pop();
  // An unread pool ranks as balanced (native-comparison.md), so it beats a pool in reserve without gaining quota.
  assert.equal(trial(input, { lookup, snapshot })[0].model, alternate);
});

test("adaptive moves one earlier assignment without reintroducing weak or late peers", () => {
  const input = batch(task("a"), task("b", "tests"), task("check", "acceptance", ["a", "b"]));
  input.quota = pooled(input.models);
  input.deadlineSeconds = 10;
  const snapshot = { mode: () => "balanced", windows: () => ({ weekly: { remaining: 3 } }) };
  for (const [alternative, completes] of [[metric(8, 3), true], [metric(8, 9), false], [metric(8, 3, 1), false]]) {
    const lookup = ({ workload, model, effort }) => {
      if (workload === "acceptance") return { ...metric(1, 3), demand: { weekly: 1 } };
      if (effort !== "medium") return;
      if (workload === "tests") return { ...metric(3, 3), demand: { weekly: 1 } };
      return model === astra ? { ...metric(4, 4), demand: { weekly: 2 } } : { ...alternative, demand: { weekly: 1 } };
    };
    const [a, b] = trial(input, { lookup, snapshot });
    assert.equal(a.model, completes ? alternate : astra);
    assert.equal(b.action, completes ? "assign" : "blocked");
  }
});

test("adaptive declines a speculative split on warm context or incomplete integration quality", () => {
  const input = batch(task("a"), task("b"), task("check", "acceptance", ["a", "b"]));
  input.slots = 2;
  input.constraints = [{ id: "check", owner: { worker: "accept", model: astra, effort: "high" } }];
  input.standards = [{ ids: ["a", "b"], workload: "whole", check: "suite-v1" }];
  for (const [context, integration, pieces] of [["cold", metric(1, 1), 2], ["warm", metric(1, 1), 1],
    ["cold", undefined, 1], ["cold", metric(1, 1, 2), 1]]) {
    const evidence = input.tasks.map(t => ({ ...evidenceFor(t), context }));
    const lookup = ({ workload }) => workload === "whole" ? metric(60, 50) :
      workload === "integration" ? integration : metric(10, 10);
    assert.equal(trial(input, { lookup, evidence }).filter(c => c.action === "assign").length, pieces);
  }
});

test("adaptive deadlines include serialized checkers and leave complete path totals intact", () => {
  const input = twoPools(task("edit"), task("check", "acceptance", ["edit"]), task("review", "finding", ["edit"]));
  input.models = input.models.slice(0, 1);
  input.deadlineSeconds = 9;
  const lookup = ({ workload }) => metric(1, workload === "implementation" ? 4 : 3);
  assert.equal(trial({ ...input, slots: 1 }, { lookup })[0].action, "blocked");
  assert.equal(trial({ ...input, slots: 2 }, { lookup })[0].action, "assign");
  const jobs = jobHistory(attempt("measured", astra, { elapsed: 9 }));
  assert.equal(trial({ ...input, slots: 1 }, { lookup, jobs })[0].action, "assign");
});

// Equivalent work on identified providers spreads by batch draw. Aliases,
// listing order and a default effort buy no extra share.
const crowded = ["gpt-6.3", "gpt-6.3-codex", "gpt-6.3-mini"];
const providers = [
  ...[astra, ...crowded].map(model => ({ model, provider: "openai", levels: ["medium", "high"], default: "medium" })),
  { model: "claude-opus-5-6", provider: "anthropic", levels: ["medium", "high"] },
  { model: "gemini-4-neon", provider: "google", levels: ["medium", "high"] },
];
const providerOf = model => providers.find(m => m.model === model).provider;
function shares(make, run = route, n = 90) {
  const counts = {};
  for (let i = 0; i < n; i++) {
    const input = make();
    input.batch = "b" + i;
    const [choice] = run(input);
    const key = choice.action === "assign" ? providerOf(choice.model) : choice.action;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}
const spreadBatch = (...tasks) => ({ ...batch(...tasks), models: structuredClone(providers) });
const partly = () => ({ ...spreadBatch(task("edit")), quota: { associations: [
  ...[astra, ...crowded].map(model => ({ ...open, model })), { ...other, model: "claude-opus-5-6" }] } });

test("equivalent identified providers share automatic work without alias or order advantage", () => {
  for (const make of [() => spreadBatch(task("edit")), partly]) {
    const counts = shares(make);
    for (const p of ["openai", "anthropic", "google"]) assert.ok(counts[p] >= 18, JSON.stringify(counts));
    const adaptive = shares(make, trial);
    for (const p of ["openai", "anthropic", "google"]) assert.ok(adaptive[p] >= 18, JSON.stringify(adaptive));
  }
  // Reordering or reconnecting with the same batch reproduces every decision.
  for (const make of [() => spreadBatch(task("edit"), task("other")), partly]) {
    const input = make();
    const expected = route(input);
    assert.deepEqual(route({ ...input, models: input.models.toReversed() }), expected);
    assert.deepEqual(route({ ...input, models: [...input.models.slice(2), ...input.models.slice(0, 2)] }), expected);
    assert.deepEqual(route(structuredClone(input)), expected);
    assert.deepEqual(trial({ ...input, models: input.models.toReversed() }), trial(input));
  }
  // Rows without a provider keep the legacy listing order.
  const legacy = batch(task("edit"));
  assert.equal(route(legacy)[0].model, astra);
  assert.equal(route({ ...legacy, models: legacy.models.toReversed() })[0].model, alternate);
});

test("pressure, demonstrated fit, pins and required roles outrank the spread", () => {
  // A constrained bound pool yields to the others, including an unbound provider treated as balanced.
  for (const [busy, idle] of [["openai", "anthropic"], ["anthropic", "openai"]]) {
    const snapshot = quota(b => b.provider === busy ? "prefer-alternates" : "balanced");
    const counts = shares(partly, input => route(input, undefined, snapshot));
    assert.equal(counts[busy], undefined, JSON.stringify(counts));
    assert.ok(counts[idle] >= 18 && counts.google >= 18, JSON.stringify(counts));
  }
  // Clearly better acceptance on the same check beats spare capacity elsewhere.
  const snapshot = quota(b => b.provider === "anthropic" ? "prefer-alternates" : "balanced");
  const fit = ({ model }) => metric(10, 10, providerOf(model) === "anthropic" ? 10 : 3);
  assert.deepEqual(shares(partly, input => route(input, fit, snapshot)), { anthropic: 90 });
  const pinned = () => ({ ...partly(), constraints: [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model: "gemini-4-neon" } }] });
  const host = approve({ id: "edit", pin: { model: "gemini-4-neon" } });
  assert.deepEqual(shares(pinned, input => route(input, undefined, undefined, host)), { google: 90 });
  const counts = {};
  for (let i = 0; i < 30; i++) {
    const [choice] = route({ ...spreadBatch(task("review", "finding")), batch: "r" + i });
    counts[choice.model] = (counts[choice.model] ?? 0) + 1;
  }
  assert.deepEqual(counts, { [astra]: 30 });
});

test("one batch spreads separate tasks by provider before model when a pool is unbound", () => {
  const scopes = Array.from({ length: 12 }, (_, i) => "s" + i);
  const make = quota => ({ batch: "crowd", client: "codex", ...(quota && { quota }),
    tasks: scopes.map(scope => ({ ...task(scope), scope })),
    access: scopes.map(scope => ({ scope, tools: ["repo"], data: ["private"] })),
    models: [{ model: astra, provider: "openai", levels: ["medium"] },
      ...["claude-fable-5", "claude-opus-5-6"].map(model => ({ model, provider: "anthropic", levels: ["medium"] })),
      { model: "gemini-4-neon", provider: "google", levels: ["medium"] }] });
  const bound = { associations: [{ ...open, model: astra },
    ...["claude-fable-5", "claude-opus-5-6"].map(model => ({ ...other, model }))] };
  const busy = quota(b => b.provider === "openai" ? "prefer-alternates" : "balanced");
  const tally = decisions => decisions.reduce((n, d) => {
    const p = d.model === astra ? "openai" : d.model.startsWith("claude") ? "anthropic" : "google";
    return { ...n, [p]: (n[p] ?? 0) + 1 };
  }, {});
  const adaptive = (input, snapshot) => selectBatch(input, { snapshot, lookup: () => undefined,
    adaptive: { mode: "trial", policy: "B", probability: 0.5, evidence: input.tasks.map(evidenceFor) }, now: 1000 }).decisions;
  for (const run of [(input, snapshot) => route(input, undefined, snapshot), adaptive]) {
    assert.deepEqual(tally(run(make(bound), busy)), { anthropic: 6, google: 6 });
    assert.deepEqual(tally(run(make())), { openai: 4, anthropic: 4, google: 4 });
  }
});

test("fit comes after comparable results and capacity, before load, on every policy", () => {
  const input = spreadBatch(task("one", "design"), task("two", "adversarial-finding"),
    task("three", "design"), task("four", "design"));
  const glm = "zai/glm-5.4";
  input.models.push({ model: glm, provider: "zai", levels: ["high"] });
  input.quota = { associations: [{ ...open, model: astra }] };
  const held = quota(b => b.model === astra ? "exhausted" : "balanced");
  for (const policy of ["A", "B", "C"]) {
    const decisions = trial(input, { policy, snapshot: held });
    assert.equal(decisions.length, 4);
    assert.deepEqual(new Set(decisions.map(d => d.model)), new Set(["gemini-4-neon", "claude-opus-5-6"]));
    const lookup = ({ model }) => model === crowded[0] ? metric(1, 1) : metric(8, 8, 1);
    assert.ok(trial(input, { policy, lookup }).every(d => d.model === crowded[0]));
  }
});

test("an unread pool ranks as balanced beside a pool asking for alternates", () => {
  const make = () => ({ ...batch(task("edit")), models: [{ model: astra, provider: "openai", levels: ["medium"] },
    { model: "gemini-4-neon", provider: "google", levels: ["medium"] }],
    quota: { associations: [{ ...open, model: astra }] } });
  const busy = quota(b => b.provider === "openai" ? "prefer-alternates" : "balanced");
  assert.deepEqual(shares(make, input => route(input, undefined, busy)), { google: 90 });
  for (const policy of ["A", "B", "C"]) {
    assert.deepEqual(shares(make, input => trial(input, { snapshot: busy, policy })), { google: 90 }, policy);
  }
  // An exhausted verified pool stays held when the other pool is unread.
  const held = quota(b => b.provider === "openai" ? "exhausted" : "balanced");
  const solo = () => ({ ...make(), constraints: [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model: astra } }] });
  const resolveChoice = approve({ id: "edit", pin: { model: astra } });
  assert.deepEqual(shares(solo, input => trial(input, { snapshot: held, resolveChoice })), { blocked: 90 });
});

test("an extra alias in one pool does not win that pool the odd assignment", () => {
  const make = aliased => () => ({ ...batch(task("a"), task("b"), task("c")),
    tasks: ["a", "b", "c"].map(id => ({ ...task(id), scope: id })),
    access: ["a", "b", "c"].map(scope => ({ scope, tools: ["repo"], data: ["private"] })),
    models: [{ model: astra, provider: "openai", levels: ["medium"] },
      ...(aliased ? [{ model: "gpt-6.3", provider: "openai", levels: ["medium"] }] : []),
      { model: "claude-opus-5-6", provider: "anthropic", levels: ["medium"] }],
    quota: { associations: [{ ...open, model: astra }, { ...open, model: "gpt-6.3" },
      { ...other, model: "claude-opus-5-6" }] } });
  const pools = decisions => decisions.map(d => d.model === "claude-opus-5-6" ? "two" : "one").join();
  for (const run of [route, ...["A", "B", "C"].map(policy => input => trial(input, { policy }))]) {
    for (let i = 0; i < 30; i++) {
      const plain = make(false)(), crowded = make(true)();
      plain.batch = crowded.batch = "odd" + i;
      assert.equal(pools(run(crowded)), pools(run(plain)));
    }
  }
});

test("meter-only pressure and projected shortfalls survive an unread peer", () => {
  const three = () => ({ ...twoPools(task("edit")), models: [astra, alternate, "gemini-4-neon"]
    .map((model, i) => ({ model, provider: ["openai", "anthropic", "google"][i], levels: ["medium"] })) });
  // A meter-only reading in finish mode loses to a balanced weekly pool.
  const meter = { mode: b => b.provider === "openai" ? "finish" : "balanced",
    windows: b => b.provider === "openai" ? {} : { weekly: { remaining: 80 } } };
  const pair = () => ({ ...three(), models: three().models.slice(0, 2) });
  for (const policy of ["B", "C"]) {
    const picks = new Set(Array.from({ length: 90 }, (_, i) =>
      trial({ ...pair(), batch: "m" + i }, { snapshot: meter, policy })[0].model));
    assert.deepEqual([...picks], [alternate], policy);
  }
  // A known shortfall on one pool stays visible when an unbound slower peer joins.
  const snapshot = { mode: () => "balanced", windows: b => ({ weekly: { remaining: b.provider === "openai" ? 80 : 40,
    observedAt: 1000, reset: 2200, seconds: 604800 } }) };
  const forecast = [open, other].map(pool => ({ ...pool, window: "weekly", observedAt: 1000, reset: 2200,
    refill: "fixed", upcoming: pool === open ? 81 : 0 }));
  const lookup = ({ model }) => model === "gemini-4-neon" ? metric(10, 10) : { ...metric(3, 3), demand: { weekly: 1 } };
  for (const make of [pair, three]) {
    const picked = trial(make(), { lookup, snapshot, forecast })[0];
    assert.equal(picked.model, alternate, String(make.name));
  }
  // Grouped tasks keep the measured shortfall when an unmeasured unbound peer joins.
  const grouped = rows => () => ({ ...three(), models: three().models.slice(0, rows),
    tasks: [task("edit"), task("other")] });
  const measured = ({ model }) => model === "gemini-4-neon" ? undefined : { ...metric(3, 3), demand: { weekly: 1 } };
  for (const policy of ["B", "C"]) for (const rows of [2, 3]) {
    const picks = new Set(Array.from({ length: 90 }, (_, i) => trial({ ...grouped(rows)(), batch: "g" + i },
      { lookup: measured, snapshot, forecast, policy })[0].model));
    assert.deepEqual([...picks], [alternate], policy + rows);
  }
});

const opus = "claude-opus-5-6", sonnet = "claude-sonnet-5-6";
const older = ["claude-opus-5", "claude-opus-4-8", "claude-sonnet-5", "claude-haiku-5-5", "claude-haiku-4-5",
  "claude-fable-5-2", "claude-fable-5", "claude-mythos-5-2"];
const claudeLevels = ["low", "medium", "high", "xhigh", "max", "ultra"];
const everyPolicy = ["A", "B", "C"];
const orders = rows => rows.length < 2 ? [rows] :
  rows.flatMap((row, i) => orders(rows.toSpliced(i, 1)).map(rest => [row, ...rest]));
const claudeRows = (models = [sonnet, opus], provider = "anthropic") =>
  models.map(model => ({ model, provider, levels: claudeLevels }));
// A complete fresh reading. The mocks elsewhere expose no inspection and never confirm headroom.
const metered = (mode, view = {}) => {
  const balances = { weekly: { remaining: 90, observedAt: 1000, reset: 2200, seconds: 604800 } };
  return { mode: () => mode, windows: () => balances, inspect: () => ({ mode, incomplete: false, balances, ...view }) };
};
function claude(outputs = ["code"], { models = claudeRows(), mode = "balanced", view, policy = "A", snapshot = metered(mode, view),
  lookup, rule, resolveChoice, forecast, jobs = jobHistory([]), evidence = {}, trace, ...changes } = {}) {
  const input = { ...batch({ ...task("work"), outputs }), models,
    quota: { associations: models.map(({ model }) => ({ ...other, model })) }, ...changes };
  if (rule) input.constraints = [{ id: "work", ...(rule.pin && { source: { id: "work", ref: "policy" } }), ...rule }];
  return selectBatch(input, { snapshot, resolveChoice, lookup: lookup ?? (() => undefined), now: 1000, trace,
    adaptive: { mode: "trial", policy, probability: 0.5, jobs, forecast,
      evidence: input.tasks.map(t => ({ ...evidenceFor(t), ...evidence })) } }).decisions;
}
const model = (...args) => { const [d] = claude(...args); return d.action === "assign" ? d.model : d.reason; };

test("open Claude work follows the job and verified headroom under every policy", () => {
  const matrix = {
    code: [opus, sonnet, sonnet], tests: [opus, sonnet, sonnet], repair: [opus, opus, sonnet],
    diagnosis: [opus, opus, opus], documentation: [sonnet, sonnet, sonnet], comparison: [sonnet, sonnet, sonnet],
    fact: [sonnet, sonnet, sonnet], limit: [sonnet, sonnet, sonnet], check: [sonnet, sonnet, sonnet],
    integration: [sonnet, sonnet, sonnet],
  };
  for (const policy of everyPolicy) for (const [output, [balanced, unknown, pressed]] of Object.entries(matrix)) {
    for (const [mode, expected] of [["balanced", balanced], ["unknown", unknown], ["prefer-alternates", pressed], ["reserve", pressed]]) {
      for (const models of [claudeRows(), claudeRows().toReversed(), claudeRows(["opus", "sonnet", "haiku", "fable"])]) {
        const alias = models.length > 2 ? expected.split("-")[1] : expected;
        assert.equal(model([output], { mode, policy, models }), alias, [policy, output, mode].join());
      }
    }
  }
});

test("only complete, included and unprojected balance readings prefer Opus for routine edits", () => {
  const forecast = upcoming => [{ ...other, window: "weekly", observedAt: 1000, reset: 2200, refill: "fixed", upcoming }];
  const lookup = () => ({ demand: { weekly: 1 } });
  const paid = { access: [{ scope: "project", tools: ["repo"], data: ["private"], billing: "metered", budget: "cap", maximum: 1 }],
    budgets: [{ id: "cap", limit: 9, reserved: 0, committed: 0, exclusive: true }] };
  for (const policy of everyPolicy) for (const output of ["code", "tests"]) {
    for (const [settings, expected] of [[{}, opus], [{ lookup }, opus], [{ lookup, forecast: forecast(0) }, opus],
      [{ lookup, forecast: forecast(95) }, sonnet], [{ lookup, forecast: [] }, sonnet], [{ forecast: forecast(0) }, sonnet],
      [{ view: { incomplete: true } }, sonnet], [{ view: { balances: {} } }, sonnet],
      [{ snapshot: { mode: () => "balanced", windows: () => ({}) } }, sonnet], [{ quota: undefined }, sonnet], [paid, sonnet]]) {
      assert.equal(model([output], { policy, ...settings }), expected, JSON.stringify([policy, output, settings]));
    }
    // A shortfall limits routine work only. Diagnosis still needs the stronger model.
    assert.equal(model(["diagnosis"], { policy, lookup, forecast: forecast(95) }), opus);
  }
  // Baseline and its shadow must read one supplied projection the same way.
  for (const [upcoming, expected] of [[0, opus], [95, sonnet]]) {
    let shadow;
    const input = { ...batch(task("work")), models: claudeRows(),
      quota: { associations: [opus, sonnet].map(model => ({ ...other, model })) } };
    const live = selectBatch(input, { snapshot: metered("balanced"), lookup, now: 1000, observe: result => { shadow = result.decisions[0]; },
      adaptive: { mode: "observe", jobs: jobHistory([]), forecast: forecast(upcoming) } }).decisions[0];
    assert.deepEqual([live.model, shadow.model], [expected, expected]);
  }
});

test("a different Claude choice carries its own measured charge", () => {
  const scopes = ["a", "b"];
  const view = { balances: { weekly: { remaining: 5 } } };
  const run = (charge, policy) => claude(["code"], { policy, tasks: scopes.map(scope => ({ ...task(scope), scope })),
    access: scopes.map(scope => ({ scope, tools: ["repo"], data: ["private"] })),
    snapshot: { ...metered("balanced", view), windows: () => view.balances },
    lookup: q => ({ demand: { weekly: q.model === opus ? 3 : charge } }) }).map(d => d.model ?? d.reason);
  for (const policy of everyPolicy) {
    // Adaptive ranking also puts lower measured demand on one window ahead of fit.
    assert.deepEqual(run(2, policy).sort(), [policy === "A" ? opus : sonnet, sonnet], policy);
    assert.deepEqual(run(3, policy).sort(), ["capacity", opus], policy);
  }
});

test("the strongest output, member, risk or effort decides the Claude preference", () => {
  for (const policy of everyPolicy) {
    const mode = "reserve";
    assert.equal(model(["code", "diagnosis"], { policy, mode }), opus);
    assert.equal(model(["code", "repair"], { policy, mode: "unknown" }), opus);
    assert.equal(model(["code", "documentation"], { policy, mode }), sonnet);
    // One group can hide a member's stronger signal behind the shared operation.
    const grouped = claude(["code"], { policy, mode: "unknown", tasks: [task("a"), { ...task("b"), outputs: ["code", "diagnosis"] }] });
    assert.deepEqual(grouped.map(d => [d.ids, d.model]), [[["a", "b"], opus]]);
    for (const risk of [{ change: "harder" }, { consequence: "silent" }, { reversible: false }]) {
      const [choice] = claude(["documentation"], { policy, mode: "unknown", evidence: risk });
      assert.deepEqual([choice.model, choice.effort === "max" || choice.effort === "xhigh"], [opus, false], JSON.stringify(risk));
    }
    assert.equal(model(["code"], { policy, evidence: { consequence: "silent", check: "weak" } }), "detecting-check-required");
    assert.equal(model(["code"], { policy, evidence: { change: "conflict" } }), "decision-required");
    const results = [{ id: "work", check: "suite-v1", status: "failed", conflict: "semantic" }];
    const [failed] = claude(["documentation"], { policy, mode, results });
    assert.deepEqual([failed.model, failed.effort], [opus, "high"]);
    for (const effort of ["high", "xhigh", "max"]) {
      const rule = { pin: { effort } };
      const approved = pin => approve({ id: "work", pin });
      const resolveChoice = approved({ effort });
      assert.equal(model(["documentation"], { policy, mode, rule, resolveChoice }), opus);
      assert.equal(model(["documentation"], { policy, mode, rule, resolveChoice, models: claudeRows(["claude-opus-5", sonnet]) }), sonnet);
      assert.equal(model(["documentation"], { policy, mode, rule: { pin: { effort, model: sonnet } },
        resolveChoice: approved({ effort, model: sonnet }) }), sonnet);
    }
    assert.equal(claude(["code"], { policy })[0].effort, "medium");
  }
});

test("comparable evidence outranks Claude fit, and unmatched evidence never does", () => {
  const coding = (capability, basis = "aa-coding-v1") => ({ basis, capability, work: 1, elapsed: 1 });
  const by = rows => q => rows[q.model];
  for (const policy of everyPolicy) {
    const run = (mode, rows, settings) => model(["code"], { policy, mode, lookup: by(rows), ...settings });
    assert.equal(run("unknown", { [opus]: coding(.9), [sonnet]: coding(.1) }), opus);
    assert.equal(run("balanced", { [opus]: coding(.1), [sonnet]: coding(.9) }), sonnet);
    assert.equal(run("unknown", { [opus]: { basis: "aa-coding-v1", capability: .9 }, [sonnet]: { basis: "aa-coding-v1", capability: .1 } }), opus);
    for (const rows of [{ [sonnet]: { basis: "aa-coding-v1", capability: .9 } },
      { [opus]: { basis: "aa-coding-v1", capability: .1 }, [sonnet]: { basis: "aa-coding-v2", capability: .9 } }]) {
      assert.equal(run("balanced", rows), opus);
      assert.equal(run("unknown", rows), sonnet);
    }
    // Separated acceptance on the same check excludes the weaker sibling first.
    assert.equal(run("balanced", { [opus]: metric(1, 1, 3), [sonnet]: metric(1, 1) }), sonnet);
    assert.equal(run("reserve", { [opus]: metric(1, 1), [sonnet]: metric(1, 1, 3) }), opus);
  }
  // Work without an independent check keeps a proven older model over unsampled ones.
  for (const policy of ["B", "C"]) {
    assert.equal(model(["code"], { policy, evidence: { independent: false }, models: claudeRows(["claude-opus-4-8", sonnet, opus]),
      lookup: by({ "claude-opus-4-8": metric(1, 1) }) }), "claude-opus-4-8");
  }
});

test("specialized and older Claude models never take open work, cold or after sampling", () => {
  const catalogs = [claudeRows([...older, sonnet, opus]), claudeRows(["haiku", "fable", "sonnet", "opus"])];
  const started = [opus, "opus"].flatMap(name => [1, 2].flatMap(i => attempt(name + i, name, {}, i)));
  for (const policy of everyPolicy) for (const models of catalogs) for (const jobs of [jobHistory([]), jobHistory(started)]) {
    for (let i = 0; i < 20; i++) for (const [mode, family] of [["balanced", "opus"], ["unknown", "sonnet"]]) {
      const picked = model(["code"], { policy, models, jobs, mode, batch: "cold" + i });
      assert.ok([family, "claude-" + family + "-5-6"].includes(picked), [policy, mode, picked].join());
    }
  }
  // An alias of another provider is not a Claude model.
  assert.ok(new Set(Array.from({ length: 30 }, (_, i) =>
    model(["code"], { models: claudeRows(["opus", "haiku"], "example"), quota: undefined, batch: "alias" + i }))).size > 1);
});

test("Claude siblings leave every provider's share unchanged", () => {
  const peers = [{ model: astra, provider: "openai", levels: ["medium"] }, { model: "gemini-4-neon", provider: "google", levels: ["medium"] }];
  const pools = { openai: open, google: { provider: "google", ocxPool: "three", allowance: "three" }, anthropic: other };
  const history = [...attempt("claude1", opus, {}), ...attempt("astra1", astra, {}),
    ...attempt("neon1", "gemini-4-neon", {}).map(e => e.kind === "start" ? { ...e,
      requested: { ...e.requested, provider: "google" }, observed: { ...e.observed, provider: "google" } } : e)];
  for (const policy of everyPolicy) for (const bound of [true, false]) for (const jobs of [[], history]) {
    const run = (names, i) => {
      const models = [...peers, ...names.map(model => ({ model, provider: "anthropic", levels: ["medium"] }))];
      const quota = bound ? { associations: models.map(({ model, provider }) => ({ ...pools[provider], model })) } : undefined;
      const picked = model(["code"], { policy, models, quota, jobs: jobHistory(jobs), batch: "n" + i });
      return picked.startsWith("claude") ? (assert.equal(picked, names.includes(sonnet) && !bound ? sonnet : opus), "claude") : picked;
    };
    const sequence = names => Array.from({ length: 90 }, (_, i) => run(names, i));
    const alone = sequence([opus]);
    assert.equal(new Set(alone).size, 3);
    // Without a pool Sonnet is preferred, so its own sampling is the comparable case.
    if (bound || !jobs.length) assert.deepEqual(sequence([...older, ...(jobs.length ? [] : [sonnet]), opus]), alone, [policy, bound].join());
  }
  // An unbound sibling moves the whole comparison from pools to providers. The draw
  // changes and every provider can still win. No verified allowance links Haiku to Opus,
  // so fit cannot order them. Binding every listed model restores it.
  const mixed = Array.from({ length: 90 }, (_, i) => {
    const models = [...peers, ...claudeRows([opus, "claude-haiku-4-5"])];
    return model(["code"], { models, batch: "m" + i, quota: { associations: models.slice(0, 3)
      .map(({ model, provider }) => ({ ...pools[provider], model })) } });
  });
  assert.deepEqual([...new Set(mixed)].sort(), [astra, "claude-haiku-4-5", "gemini-4-neon", opus].sort());
});

test("sibling order is transitive and leaves every other model in its place", () => {
  const future = "claude-opus-9-1", haiku = "claude-haiku-4-5", neon = "gemini-4-neon";
  const pool = provider => ({ ...other, provider });
  for (const policy of everyPolicy) {
    for (const [names, provider, batches] of [[[opus, neon, sonnet], "antigravity-acp", 20], [[opus, haiku, future], "anthropic", 20]]) {
      for (let i = 0; i < batches; i++) {
        const picks = orders(names).map(order => model(["code"], { policy, models: claudeRows(order, provider), batch: "b" + i,
          quota: { associations: order.map(model => ({ ...pool(provider), model })) } }));
        assert.equal(new Set(picks).size, 1, picks.join());
        assert.ok(![sonnet, haiku].includes(picks[0]));
      }
    }
  }
  // Haiku leads on load. Only the two recognized rows trade places.
  const records = [];
  const group = [{ task: task("work"), constraint: {}, evidence: {} }];
  const admitted = new Set([opus, haiku, future, neon]);
  const trace = { has: c => admitted.has(c.model) };
  const choice = (model, modelLoad, extra) => ({ model, provider: "anthropic", poolKey: "pool:one", route: "native", effort: "medium",
    pressure: 0, verified: true, group, trace, modelLoad, ...extra });
  const rules = [["pressure", c => c.pressure], ["model-load", c => c.modelLoad]];
  const rows = [choice(haiku, 0), choice(future, 1), choice(neon, 2), choice(opus, 3)];
  for (const order of orders(rows)) {
    const ranked = rankBy(order, rules, true);
    records.push(ranked.map(c => c.model).join());
    assert.equal(ranked[0].adaptiveReason, undefined);
    assert.equal(trace.decide(), "claude-fit");
  }
  assert.deepEqual([...new Set(records)], [[opus, future, neon, haiku].join()]);
  // After Opus is excluded the unfamiliar row and Haiku decide on their own terms.
  admitted.delete(opus);
  assert.equal(trace.decide(), "model-load");
  admitted.add(opus);
  // Incomplete measurements stay acyclic. A measured loser never precedes its winner.
  const partial = [choice(opus, 0, { standard: "s", capability: .2 }), choice(sonnet, 0),
    choice(haiku, 0, { standard: "s", capability: .5 }), choice("claude-fable-5", 0, { standard: "t", capability: 1 })];
  const results = new Set(orders(partial).map(order => rankBy(order, rules, true).map(c => c.model).join()));
  assert.deepEqual([...results], [[sonnet, "claude-fable-5", haiku, opus].join()]);
  // A different effort, pool or route is a different choice. Neither is reordered.
  for (const change of [{ effort: "high" }, { poolKey: "pool:two" }, { route: "gateway" }, { pressure: 1 }]) {
    const pair = [choice(haiku, 0), choice(opus, 1, change)];
    assert.deepEqual(rankBy(pair, rules, true).map(c => c.model), [haiku, opus], JSON.stringify(change));
  }
});

test("traces and reasons name Claude fit when it decides", () => {
  for (const policy of everyPolicy) {
    const traces = [];
    const [choice] = claude(["code"], { policy, trace: row => traces.push(row) });
    assert.deepEqual([traces[0].factor, choice.reason], ["claude-fit", "implementation"], policy);
  }
  // Two unknown siblings still report a lack of evidence.
  const [tied] = claude(["code"], { policy: "B", models: claudeRows(["claude-haiku-4-5", "claude-fable-5"]) });
  assert.equal(tied.reason, "insufficient-evidence");
});

const allowanceOf = { openai: open, google: { provider: "google", ocxPool: "three", allowance: "three" }, anthropic: other };
const rowFor = name => ({ model: name, levels: ["medium"],
  provider: name === astra ? "openai" : name.startsWith("claude") ? "anthropic" : "google" });
const startsOf = (...names) => names.flatMap((name, i) => {
  const { provider } = rowFor(name);
  return attempt("h" + i, name, { work: 1, elapsed: 1 }, 10 * i + 1).map(e => e.kind === "start" ? { ...e,
    requested: { ...e.requested, provider }, observed: { ...e.observed, provider } } : e);
});

const glmRow = { model: "zai/glm-5.4", provider: "zai", levels: ["medium"] };
function managedDraws(policy, models, modes, { unbound, incomplete, lookup, output = "code" } = {}) {
  const associations = models.filter(c => c.provider !== unbound)
    .map(({ model, provider }) => ({ model, provider, ocxPool: "test", allowance: "included" }));
  const input = { ...batch(task("work", output)), models, quota: { associations } };
  const mode = b => modes[b.provider] ?? "balanced";
  const snapshot = { mode, windows: () => metered("balanced").windows(),
    inspect: b => metered(mode(b), { incomplete: b.provider === incomplete }).inspect() };
  return Array.from({ length: 40 }, (_, i) => {
    const slots = new Map([["work", { id: "draw-" + i }]]);
    return trial(input, { policy, snapshot, slots, lookup })[0].model;
  });
}

test("managed fallback listings preserve ordinary pressure shares even with every preferred pool pressed", () => {
  for (const policy of everyPolicy) for (const both of [false, true]) {
    const models = [rowFor(astra), rowFor(opus)];
    const modes = { openai: "prefer-alternates", anthropic: both ? "prefer-alternates" : "balanced" };
    const expected = managedDraws(policy, models, modes);
    assert.deepEqual(new Set(expected), new Set([astra, opus]));
    if (!both) assert.ok(expected.filter(m => m === astra).length < expected.length / 2);
    for (const more of [[glmRow], [rowFor(sonnet)], [rowFor(sonnet), glmRow], [{ ...glmRow, levels: ["high"] }]]) {
      assert.deepEqual(managedDraws(policy, [...models, ...more], modes), expected);
    }
    for (const missing of [{ unbound: "zai" }, { incomplete: "zai" }]) {
      assert.deepEqual(managedDraws(policy, [glmRow, ...models], modes, missing), expected, JSON.stringify({ policy, modes, missing }));
    }
  }
});

test("a measured sibling cannot remove a healthy preferred pool from the draw", () => {
  const modes = { openai: "prefer-alternates" };
  const lookup = ({ model }) => model === opus ? undefined : { basis: "attempt-v1", count: 10, capability: 1 };
  for (const policy of everyPolicy) {
    const pair = managedDraws(policy, [astra, opus].map(rowFor), modes, { lookup });
    assert.deepEqual(new Set(pair), new Set([opus]));
    assert.deepEqual(managedDraws(policy, [astra, sonnet, opus].map(rowFor), modes, { lookup }), pair);
  }
});

test("an unmeasured fallback cannot outrank comparable work just by omitting its quota and history", () => {
  const models = [astra, opus].map(rowFor);
  const observed = { ...metric(3, 1), demand: { weekly: 1 } };
  for (const policy of everyPolicy) for (const anthropic of ["balanced", "prefer-alternates"]) {
    const modes = { openai: "prefer-alternates", anthropic };
    for (const record of [observed, { ...observed, work: 2 }, undefined]) {
      const lookup = ({ model }) => model === opus ? observed : model === astra ? record : undefined;
      const expected = managedDraws(policy, models, modes, { lookup });
      const extra = managedDraws(policy, [...models, glmRow], modes, { lookup, unbound: "zai" });
      assert.deepEqual(extra, expected, JSON.stringify({ policy, anthropic, record }));
    }
  }
});

test("a lone pressed pool or a whole tier in reserve shares routine work with a healthier alternative", () => {
  for (const policy of everyPolicy) for (const backup of [rowFor(sonnet), glmRow]) {
    for (const openai of ["prefer-alternates", "reserve"]) {
      const rows = managedDraws(policy, [rowFor(astra), backup], { openai });
      assert.deepEqual(new Set(rows), new Set([astra, backup.model]));
      assert.ok(rows.filter(m => m === backup.model).length > rows.length / 2);
    }
    const all = managedDraws(policy, [rowFor(astra), rowFor("gemini-4-neon"), backup], { openai: "reserve", google: "reserve" });
    assert.ok(all.includes(backup.model));
  }
});

test("verified relief at a different effective effort keeps its real pressure", () => {
  const deep = { model: "deepseek-flash", provider: "deepseek", levels: ["medium"] };
  const low = { ...rowFor(astra), levels: ["low", "medium"] };
  for (const policy of everyPolicy) for (const openai of ["prefer-alternates", "reserve"]) {
    for (const [output, primary, backup] of [["fact", low, glmRow], ["code", rowFor(astra), deep]]) {
      const pick = extra => new Set(managedDraws(policy, [primary, backup], { openai }, { output, ...extra }));
      assert.deepEqual(pick(), new Set([backup.model]), [policy, output, openai].join());
      assert.deepEqual(pick({ incomplete: backup.provider }), new Set([astra]));
      assert.deepEqual(pick({ unbound: backup.provider }), new Set([astra]));
    }
    if (openai === "reserve") {
      const modes = { openai, anthropic: "reserve", google: "reserve" };
      const models = [astra, opus, "gemini-4-neon"].map(rowFor);
      const rows = managedDraws(policy, [...models, deep, glmRow], modes, { unbound: "zai" });
      assert.deepEqual(new Set(rows), new Set([deep.model]));
    }
  }
});

test("managed Claude siblings keep the better matched acceptance alongside an unrelated index", () => {
  const input = { ...batch(task("work")), models: [astra, opus, sonnet].map(rowFor) };
  for (const policy of everyPolicy) for (const best of [opus, sonnet]) {
    const lookup = ({ model }) => model === astra ? { basis: "aa-coding-v1", capability: .9, work: 1, elapsed: 1 } :
      { basis: "local-v1", count: 5, accepted: model === best ? 5 : 3, capability: model === best ? 1 : .6, work: 1, elapsed: 1 };
    const picks = Array.from({ length: 24 }, (_, i) => {
      const slots = new Map([["work", { id: "draw-" + i }]]);
      return trial(input, { policy, lookup, slots })[0].model;
    });
    assert.deepEqual(new Set(picks), new Set([astra, best]), [policy, best].join());
  }
});

test("sampled, old and unlisted Claude siblings never change another provider's share", () => {
  const neon = "gemini-4-neon", haiku = "claude-haiku-4-5";
  const modes = by => ({ mode: b => by[b.provider], windows: () => metered("balanced").windows(),
    inspect: b => metered(by[b.provider]).inspect() });
  const calm = modes({ anthropic: "unknown", openai: "unknown" });
  const pressed = modes({ anthropic: "balanced", openai: "prefer-alternates" });
  const oldest = first => startsOf(first, ...Array(30).fill(neon), opus, astra);
  // The first start has left the recent window. Later mixes keep several siblings inside it.
  const histories = [oldest(sonnet), oldest(haiku), startsOf(sonnet, sonnet, haiku, opus, astra), startsOf(sonnet, opus, astra, astra), []];
  let shared = 0;
  for (const policy of everyPolicy) for (const snapshot of [calm, pressed]) for (const events of histories) {
    const jobs = jobHistory(events);
    const sequence = names => Array.from({ length: 90 }, (_, i) => {
      const models = [...names, astra].map(rowFor);
      const quota = { associations: models.map(({ model, provider }) => ({ ...allowanceOf[provider], model })) };
      return model(["code"], { policy, snapshot, jobs, models, quota, batch: "n" + i, tasks: [task("work")] }) === astra;
    }).join();
    const alone = sequence([opus]);
    for (const names of [[sonnet, opus], [opus, haiku], [haiku, "claude-mythos-5-2", opus, sonnet]]) {
      assert.equal(sequence(names), alone, [policy, snapshot === pressed, events.length, names].join());
    }
    if (alone.includes("true") && alone.includes("false")) shared++;
  }
  assert.ok(shared >= 8, "both providers must stay in play for the comparison to mean anything");
});

test("a sibling's sampling moves no other model inside one allowance", () => {
  const group = [{ task: task("work"), constraint: {}, evidence: {} }];
  const choice = (model, recent) => ({ model, recent, provider: "antigravity-acp", poolKey: "pool:one", route: "native",
    effort: "medium", pressure: 0, verified: true, group, modelLoad: 0 });
  const rows = [choice(opus, 2), choice(sonnet, 0), choice("gemini-4-neon", 1)];
  const rules = [["recent", c => c.recent], ["model-load", c => c.modelLoad]];
  for (const order of orders(rows)) {
    assert.deepEqual(rankBy(order, rules, true).map(c => c.model), [opus, "gemini-4-neon", sonnet]);
  }
});

test("Claude models on separate verified allowances are never treated as siblings", () => {
  const associations = [{ ...other, allowance: "x", model: opus }, { ...other, allowance: "y", model: sonnet }];
  for (const policy of everyPolicy) {
    const traces = [], won = new Set();
    for (let i = 0; i < 40; i++) {
      won.add(model(["code"], { policy, batch: "n" + i, tasks: [task("work")], quota: { associations },
        models: [opus, sonnet, "gemini-4-neon"].map(rowFor), trace: row => traces.push(row) }));
    }
    assert.deepEqual([...won].sort(), [opus, sonnet, "gemini-4-neon"].sort(), policy);
    assert.ok(traces.every(t => t.factor !== "claude-fit"), policy);
  }
});

test("final deadline and batch exclusions are settled before siblings are ordered", () => {
  const haiku = "claude-haiku-4-5";
  const local = (accepted, elapsed, basis = "local-v1") => ({ ...metric(1, elapsed, accepted), basis });
  const measured = { [opus]: local(8, 2), [haiku]: local(9, 8), [sonnet]: local(8, 2, "attempt-v1") };
  function pick(names, deadlineSeconds, rows, policy) {
    const traces = [];
    const tasks = [task("work"), task("review", "finding", ["work"])];
    const [choice] = claude(["code"], { policy, tasks, deadlineSeconds, trace: row => traces.push(row),
      models: [...names.map(rowFor), { model: astra, provider: "openai", levels: ["medium", "high"] }],
      quota: { associations: [...names, astra].map(name => ({ ...allowanceOf[rowFor(name).provider], model: name })) },
      constraints: [{ id: "work", attempts: [{ model: astra, outcome: "not-started" }] }],
      lookup: q => q.workload === "review" ? { elapsed: 5 } : rows[q.model] });
    return [choice, traces.find(t => t.ids.includes("work"))];
  }
  for (const policy of ["B", "C"]) {
    for (const [names, deadline] of [[[opus, haiku, sonnet], 10], [[sonnet, haiku, opus], 10], [[opus, sonnet], 10], [[opus, haiku, sonnet], 7]]) {
      const [choice, trace] = pick(names, deadline, measured, policy);
      assert.equal(choice.model, opus, [policy, names, deadline].join());
      if (names.includes(haiku)) assert.equal(trace.excluded.find(e => e.pair.model === haiku).reason, "deadline");
    }
    // A timely and better Haiku still wins on the same check.
    assert.equal(pick([opus, haiku, sonnet], 20, { [opus]: local(8, 2), [haiku]: local(9, 2) }, policy)[0].model, haiku);
    // After late Opus leaves, two unmeasured providers remain and only the draw decides.
    const [tied, trace] = pick([opus, sonnet, "gemini-4-neon"], 10, { [opus]: local(8, 8) }, policy);
    assert.deepEqual([tied.reason, trace.factor], ["insufficient-evidence", "tie"], policy);
  }
  // A choice that appears only after another job was placed cannot join or reorder this one.
  const group = id => [{ task: task(id), constraint: {}, operation: "implementation", target: "medium",
    evidence: evidenceFor({ id }) }];
  const [first, second] = [group("a"), group("b")];
  const row = (group, model, extra) => ({ group, model, provider: "anthropic", poolKey: "pool:one", poolLoad: 0, modelLoad: 0,
    route: "native", effort: "medium", pressure: 0, verified: true, charges: [["slot", 1, Infinity]], ...extra });
  const quality = (capability, standard) => ({ capability, standard, basis: standard, count: 10, work: 1, elapsed: 2 });
  const seen = [];
  const context = { input: { batch: "x" } };
  const planned = planBatch([first, second], new Map(), context, (group, ledger, admit) => {
    if (group === first) return rankChoices([row(first, opus)], { ...context, admit });
    const late = ledger.size ? [row(second, haiku, quality(.9, "one"))] : [];
    const ranked = rankChoices([row(second, opus, quality(.8, "one")), row(second, sonnet, quality(.8, "two")), ...late,
      row(second, "claude-fable-5")], { ...context, admit });
    seen.push(ranked.map(c => c.model));
    return ranked;
  });
  assert.equal(planned.get(second).model, opus);
  assert.ok(seen.length > 1 && seen.every(models => !models.includes(haiku)));
});

test("a matching sibling never earns a pressure share for a different one", () => {
  const by = { anthropic: "prefer-alternates", openai: "balanced" };
  const snapshot = { mode: b => by[b.provider], windows: () => metered("balanced").windows(),
    inspect: b => metered(by[b.provider]).inspect() };
  const wins = (names, rows, policy) => {
    const counts = {};
    for (let i = 0; i < 90; i++) {
      const models = names.map(rowFor);
      const quota = { associations: models.map(({ model, provider }) => ({ ...allowanceOf[provider], model })) };
      const picked = model(["code"], { policy, snapshot, models, quota, batch: "a" + i, lookup: q => rows[q.model] });
      counts[picked] = (counts[picked] ?? 0) + 1;
    }
    return counts;
  };
  const cost = weekly => ({ ...metric(1, 1), demand: { weekly } });
  for (const policy of everyPolicy) {
    // Sonnet costs twenty times as much. Strict pressure keeps every start on Astra.
    const rows = { [astra]: cost(1), [opus]: cost(1), [sonnet]: cost(20) };
    assert.deepEqual(wins([astra, sonnet], rows, policy), { [astra]: 90 });
    const pair = wins([astra, opus], rows, policy);
    assert.ok(pair[opus] > 0 && pair[astra] > pair[opus], JSON.stringify(pair));
    for (const names of orders([astra, sonnet, opus])) assert.deepEqual(wins(names, rows, policy), { [astra]: 90 }, policy);
    // Equal cost with no quality record leaves the share to the model that earned it.
    const equal = { basis: "attempt-v1", count: 10, capability: 1 };
    const proven = { [astra]: equal, [opus]: equal };
    const alone = wins([astra, opus], proven, policy);
    assert.ok(alone[opus] > 0);
    assert.deepEqual(wins([sonnet, astra, opus], proven, policy), alone, policy);
  }
});

test("equal Claude models report the draw that chose them, whatever their recent starts", () => {
  const haiku = "claude-haiku-4-5", fable = "claude-fable-5", neon = "gemini-4-neon";
  for (const policy of ["B", "C"]) {
    const sequence = (names, events) => Array.from({ length: 12 }, (_, i) => {
      const traces = [];
      const [choice] = claude(["code"], { policy, mode: "unknown", batch: "a" + i, jobs: jobHistory(events), trace: row => traces.push(row),
        models: names.map(rowFor), quota: { associations: names.map(name => ({ ...allowanceOf[rowFor(name).provider], model: name })) } });
      return [choice.model, choice.reason, traces[0].factor];
    });
    const both = sequence([haiku, fable], startsOf(haiku, fable));
    assert.equal(new Set(both.map(([model]) => model)).size, 2);
    assert.ok(both.every(([, reason, factor]) => reason === "insufficient-evidence" && factor === "tie"));
    for (const [old, recent] of [[haiku, fable], [fable, haiku]]) {
      assert.deepEqual(sequence([haiku, fable], startsOf(old, ...Array(31).fill(neon), recent)), both, policy);
    }
    // Fit still names itself, and rotation between providers still reports the starts.
    assert.ok(sequence([haiku, opus], startsOf(haiku, opus)).every(row => row.join() === [opus, "implementation", "claude-fit"].join()));
    assert.ok(sequence([haiku, neon], startsOf(haiku, haiku, neon)).every(row => row.join() === [neon, "implementation", "recent"].join()));
  }
});

test("a pressure share never hides a better or less pressed Claude sibling", () => {
  // Pressure can differ inside one allowance when a family limit applies to one model.
  const view = by => ({ mode: b => by(b), windows: () => metered("balanced").windows(), inspect: b => metered(by(b)).inspect() });
  const wins = (names, rows, by, policy) => {
    const counts = {};
    for (let i = 0; i < 90; i++) {
      const models = names.map(rowFor);
      const quota = { associations: models.map(({ model, provider }) => ({ ...allowanceOf[provider], model })) };
      const picked = model(["code"], { policy, snapshot: view(by), models, quota, batch: "a" + i, lookup: q => rows[q.model] });
      counts[picked] = (counts[picked] ?? 0) + 1;
    }
    return counts;
  };
  const record = (accepted, count = 10) => ({ basis: "local-v1", count, accepted, capability: accepted / count,
    work: 1, elapsed: 1, demand: { weekly: 1 } });
  const opusPressed = b => b.model === opus ? "prefer-alternates" : "balanced";
  const astraPressed = b => b.provider === "openai" ? "prefer-alternates" : "balanced";
  const claudePressed = b => b.provider === "anthropic" ? "prefer-alternates" : "balanced";
  for (const policy of everyPolicy) {
    for (const names of orders([opus, sonnet])) {
      for (const rows of [{ [opus]: record(8), [sonnet]: record(9) }, { [opus]: record(9), [sonnet]: record(8) }, { [opus]: record(8) }]) {
        assert.deepEqual(wins(names, rows, opusPressed, policy), { [sonnet]: 90 }, JSON.stringify([policy, rows]));
      }
    }
    for (const names of orders([astra, sonnet, opus])) {
      // The stronger record wins inside the healthy allowance, and pressure stays strict.
      assert.deepEqual(wins(names, { [astra]: record(8), [sonnet]: record(8), [opus]: record(9) }, astraPressed, policy), { [opus]: 90 }, policy);
      assert.deepEqual(wins(names, { [astra]: record(8), [sonnet]: record(8), [opus]: record(9) }, claudePressed, policy), { [astra]: 90 }, policy);
    }
    // The same results over more starts are the same evidence, so the share survives.
    const rows = { [astra]: record(10), [opus]: record(10), [sonnet]: record(20, 20) };
    const alone = wins([astra, opus], rows, claudePressed, policy);
    assert.ok(alone[opus] > 0 && alone[astra] > alone[opus]);
    assert.deepEqual(wins([astra, opus, sonnet], rows, claudePressed, policy), { [astra]: alone[astra], [sonnet]: alone[opus] }, policy);
  }
});
