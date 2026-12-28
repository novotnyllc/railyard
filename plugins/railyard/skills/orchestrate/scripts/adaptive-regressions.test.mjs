import assert from "node:assert/strict";
import { test } from "node:test";
import { selectBatch } from "./route.mjs";
import { jobHistory } from "./selection-data.mjs";
import { approve } from "./test/host-record.mjs";

const allowance = { provider: "example", allowance: "main", ocxPool: "aggregate" };
const worker = { model: "example/worker", provider: "example", levels: ["medium"] };
const task = (id, dependencies = [], output = "code") => ({
  id, scope: "project", checks: ["suite-v1"], outputs: [output], dependencies,
  endpoint: "local", effects: [], data: "private", tools: [],
});
function select(tasks, { models = [worker], constraints, deadlineSeconds, lookup = () => undefined,
  remaining, resolveChoice, ...adaptive } = {}) {
  const input = { batch: "batch", client: "codex", tasks, models, constraints, deadlineSeconds,
    access: [{ scope: "project", tools: [], data: ["private"] }] };
  if (remaining !== undefined) input.quota = { associations: models.map(({ model, provider }) => ({ ...allowance, model, provider })) };
  const snapshot = { mode: () => "balanced", windows: () => ({ weekly: { remaining } }) };
  const evidence = tasks.map(({ id }) => ({ id, consequence: "visible", reversible: true,
    independent: true, settled: "owner", check: "detecting" }));
  return selectBatch(input, { lookup, snapshot, resolveChoice, now: 1000,
    adaptive: { mode: "trial", policy: "B", probability: 1, evidence, ...adaptive } }).decisions;
}

function events({ model = worker.model, provider = worker.provider, effort = "medium", consequence = "visible",
  job = "prior", measured = true, defect = false, charge = 2 } = {}) {
  const requested = { model, provider, route: "native", effort };
  return [
    { kind: "start", id: job + "-s", job, at: 1, workload: "implementation", harness: "codex",
      policy: "B", probability: 1, consequence, requested, check: "suite-v1", ...(measured && { observed: requested }) },
    { kind: "close", id: job + "-c", job, at: 2, status: "accepted",
      charges: [{ ...allowance, window: "weekly", amount: charge }] },
    ...(defect ? [{ kind: "followup", id: job + "-d", job, at: 3, defect: "serious" }] : []),
  ];
}

test("tightening consequence cannot clear either applicable serious hold", () => {
  for (const consequence of ["visible", "silent"]) {
    const jobs = jobHistory(events({ defect: true, consequence }));
    const advice = [{ id: "edit", consequence: "silent" }];
    const [decision] = select([task("edit")], { jobs, policy: "C", advice });
    assert.equal(decision.action, "blocked");
  }
});

test("serious holds cover equivalent requested settings on the exact serving deployment", () => {
  const deployment = { provider: "deepseek", model: "deepseek-flash" };
  for (const [held, listed] of [["medium", "medium"], ["medium", "high"], ["xhigh", "medium"], ["high", "medium"]]) {
    const jobs = jobHistory(events({ ...deployment, effort: held, measured: false, defect: true }));
    const models = [{ ...deployment, levels: [listed] }];
    const constraints = [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { model: deployment.model, ...(listed === "high" && { effort: listed }) } }];
    const resolveChoice = approve({ id: "edit", pin: { model: deployment.model, ...(listed === "high" && { effort: listed }) } });
    for (const policy of ["A", "B", "C"]) {
      assert.equal(select([task("edit")], { jobs, models, constraints, resolveChoice, policy })[0].action, "blocked");
    }
    models[0].provider = "near";
    assert.equal(select([task("edit")], { jobs, models, constraints, resolveChoice })[0].action, "assign");
  }
});

test("a mixed group retains each member's measured demand once", () => {
  const jobs = jobHistory(events());
  const tasks = [task("a"), { ...task("b"), checks: ["legacy"] }];
  const lookup = ({ check }) => ({ demand: { weekly: check === "legacy" ? 6 : 30 } });
  for (const [remaining, expected] of [[5, "blocked"], [7, "blocked"], [8, "assign"]]) {
    for (const order of [tasks, tasks.toReversed()]) {
      assert.equal(select(order, { jobs, lookup, remaining })[0].action, expected);
    }
  }
});

test("missing path time still respects a known downstream checker duration", () => {
  const jobs = jobHistory(events());
  const models = [worker, { model: "gpt-6.3-astra", provider: "openai", levels: ["high"] }];
  const tasks = [task("edit"), task("accept", ["edit"], "acceptance")];
  const lookup = ({ workload }) => workload === "acceptance" ? { elapsed: 4 } : undefined;
  assert.equal(select(tasks, { models, jobs, lookup, deadlineSeconds: 3 })[0].action, "blocked");
  assert.equal(select(tasks, { models, jobs, lookup, deadlineSeconds: 4 })[0].action, "assign");
});

test("deferred ordinary tasks preserve the path to a required check", () => {
  const models = [worker, { model: "gpt-6.3-astra", provider: "openai", levels: ["high"] }];
  const tasks = [task("edit"), task("prepare", ["edit"]), task("accept", ["prepare"], "acceptance")];
  const lookup = ({ workload }) => ({ elapsed: workload === "acceptance" ? 8 : 1 });
  assert.equal(select(tasks, { models, lookup, deadlineSeconds: 5 })[0].action, "blocked");
  assert.equal(select(tasks, { models, lookup, deadlineSeconds: 9 })[0].action, "assign");
});

test("batch exchanges read each invariant history once per selection and recheck fresh capacity", () => {
  const models = [worker, { ...worker, model: "example/peer" }];
  const tasks = Array.from({ length: 40 }, (_, i) => task("unit" + i));
  const constraints = tasks.map(({ id }) => ({ id, source: { id, ref: "policy" }, pin: { provider: "example" } }));
  const history = jobHistory(Array.from({ length: 2000 }, (_, i) =>
    events({ job: "history" + i, model: models[i % 2].model, charge: 1 })).flat());
  let estimates = 0, holds = 0, lookups = 0;
  const jobs = { ...history,
    estimate(key) { estimates++; return history.estimate(key); },
    held(key) { holds++; return history.held(key); },
  };
  const lookup = () => { lookups++; };
  for (const remaining of [20, 19]) {
    const resolveChoice = approve(...tasks.map(({ id }) => ({ id, pin: { provider: "example" } })));
    const result = select(tasks, { jobs, models, constraints, resolveChoice, remaining, lookup });
    assert.equal(result.filter(d => d.action === "assign").length, remaining);
    assert.deepEqual([estimates, holds, lookups], [2, 2, 2]);
    estimates = holds = lookups = 0;
  }
});

test("a grouped owner keeps its reservation on missing path costs and respects measured zero", () => {
  const tasks = [task("a"), { ...task("b"), checks: ["legacy"] }, task("extra", [], "tests")];
  const owner = { model: worker.model, provider: worker.provider, worker: "current", effort: "medium" };
  const constraints = ["a", "b"].map(id => ({ id, owner }));
  const lookup = ({ workload, check }) => ({ demand: { weekly: workload === "tests" ? 1 : check === "legacy" ? 6 : 2 } });
  for (const [charge, remaining, action] of [[null, 8, "blocked"], [null, 9, "assign"], [0, 7, "assign"]]) {
    const jobs = jobHistory(events({ charge }));
    const decisions = select(tasks, { jobs, lookup, remaining, constraints });
    assert.equal(decisions[0].action, "retain");
    assert.equal(decisions.at(-1).action, action);
  }
});

test("an unpriced observation cannot release unowned checker capacity or explicit commitments", () => {
  const astra = { model: "gpt-6.3-astra", provider: "openai", levels: ["high"] };
  const models = [{ ...worker, provider: "openai" }, astra];
  for (const [output, workload] of [["finding", "review"], ["acceptance", "acceptance"], ["tests", "tests"]]) {
    const optional = output === "tests";
    const tasks = [task("edit"), task("verify", optional ? [] : ["edit"], output)];
    const pair = optional ? { ...models[0], effort: "medium" } : { ...astra, effort: "high" };
    const [start, close] = events(pair);
    start.workload = workload;
    close.elapsed = 2;
    delete close.charges;
    const lookup = key => ({ demand: { weekly: key.workload === workload ? 5 : 1 } });
    const evidence = tasks.map(({ id }) => ({ id, consequence: "visible",
      ...(id === "verify" && optional && { commitment: "held" }) }));
    for (const policy of ["B", "C"]) for (const jobs of [jobHistory([]), jobHistory([start, close])]) {
      const run = remaining => select(tasks, { models, policy, jobs, evidence, lookup, remaining });
      assert.equal(run(5).filter(d => d.action === "assign").length, optional ? 1 : 0, workload);
      assert.equal(run(6)[0].action, "assign", workload);
    }
  }
});
