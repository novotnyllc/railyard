import test from "node:test";
import assert from "node:assert/strict";
import { route } from "./route.mjs";
import { jobHistory } from "./selection-data.mjs";
import { selectNative } from "./native-selection.mjs";
import { collectJobs } from "./job-history.mjs";

const models = ["a", "b", "c"].map(model => ({ model, provider: "example", levels: ["medium"] }));
const pair = model => ({ route: "native", provider: "example", model, effort: "medium" });
const input = {
  version: 2, batch: "batch", client: "codex", models,
  tasks: [{ id: "edit", outputs: ["code"], checks: ["suite-v1"], scope: "private-scope",
    data: "private", tools: [], effects: [], dependencies: [], endpoint: "local" }],
  access: [{ scope: "private-scope", data: ["private"], tools: [] }],
  quota: { associations: models.map(({ model, provider }) =>
    ({ model, provider, ocxPool: "private-pool", allowance: model })) },
};
const options = (preferred = "a") => ({
  now: 100, adaptive: { mode: "observe", jobs: jobHistory([]) }, lookup: () => undefined,
  snapshot: { mode: ({ model }) => model === "c" ? "exhausted" : model === preferred ? "balanced" : "reserve",
    windows: () => ({ weekly: { remaining: 20 } }) },
});

test("host captures pressure and exhaustion for A and shadow B without changing launch or reporting", async t => {
  const old = process.env.RAILYARD_CODEX_NATIVE;
  process.env.RAILYARD_CODEX_NATIVE = "1";
  t.after(() => {
    if (old === undefined) delete process.env.RAILYARD_CODEX_NATIVE;
    else process.env.RAILYARD_CODEX_NATIVE = old;
  });
  for (const preferred of ["a", "b"]) {
    const records = [];
    let shadow;
    const choice = await route(input, "select", { ...options(preferred), trace: row => records.push(row),
      observe: result => { shadow = result.decisions[0]; } });
    assert.deepEqual(choice, await route(input, "select", options(preferred)));
    const [live] = choice.decisions;
    assert.equal(live.args.model, preferred);
    assert.equal(shadow.model, preferred);
    assert.equal(live.reason, "implementation");
    assert.equal(shadow.reason, "implementation");
    assert.equal(shadow.args, undefined);
    assert.deepEqual(records, ["A", "B"].map(policy => ({ policy, shadow: policy === "B", ids: ["edit"],
      eligible: [pair("a"), pair("b")], excluded: [{ pair: pair("c"), reason: "exhausted" }], factor: "pressure" })));
    const { eligible, excluded, factor } = records[0];
    collectJobs([{ kind: "start", id: "start", job: "job", at: 100, check: "suite-v1",
      workload: "implementation", harness: "codex", consequence: "visible", requested: pair(preferred),
      policy: "A", probability: 1, eligible, excluded, factor,
      shadow: { action: shadow.action, requested: pair(shadow.model), factor: records[1].factor } }]);
  }
});

test("trace records the first separating metric and identifies ties", () => {
  for (const priority of ["work", "time", undefined]) {
    const traces = [];
    const request = { ...input, priority, quota: undefined };
    selectNative(request, { ...options(), trace: row => traces.push(row),
      lookup: ({ model }) => priority && ({ basis: "local-v1", work: model === "a" ? 1 : 2,
        elapsed: model === "b" ? 1 : 2 }) });
    const factor = priority ? priority === "time" ? "elapsed" : "work" : "tie";
    assert.deepEqual(traces.map(t => t.factor), [factor, factor]);
  }
});

test("shadow compares additional efforts without overwriting live evidence", () => {
  const request = { ...input, quota: undefined,
    models: models.slice(0, 2).map(row => ({ ...row, levels: ["medium", "high"] })) };
  const traces = [];
  let shadow;
  const live = selectNative(request, { ...options(), trace: row => traces.push(row),
    observe: result => { shadow = result.decisions[0]; },
    lookup: ({ model, effort }) => ({ basis: "local-v1", work: model === "b" && effort === "high" ? 1 : 3 }) });
  assert.equal(live.decisions[0].effort, "medium");
  assert.equal(shadow.effort, "high");
  assert.deepEqual(traces.map(t => [t.factor, t.eligible.length]), [["tie", 2], ["work", 3]]);
  assert.deepEqual(traces[1].excluded, [{ pair: { ...pair("a"), effort: "high" }, reason: "effort-evidence" }]);
});

test("unknown settings and noncanonical labels stay private, and request JSON cannot opt in", () => {
  const request = { ...input, quota: undefined, models: [models[0], { ...models[1], provider: undefined },
    { ...models[2], model: "private://location" }] };
  const capture = [];
  const trace = row => capture.push(row);
  assert.equal(selectNative({ ...request, trace }, options()).reason, "invalid-request");
  assert.deepEqual(capture, []);
  const adaptive = { routes: [{ id: "edit", native: [] }] };
  const [decision] = selectNative(request, { ...options(), adaptive, trace }).decisions;
  assert.equal(decision.action, "blocked");
  assert.deepEqual(capture[0].eligible, []);
  assert.deepEqual(capture[0].excluded, [{ pair: pair("a"), reason: "unconfirmed-route" }]);
  assert.equal(capture[0].factor, "unconfirmed-route");
  const isolated = selectNative(request, { ...options(), adaptive: {}, trace: row => { row.ids.length = 0; } });
  assert.deepEqual(isolated.decisions[0].ids, ["edit"]);
});

test("a lone option is not a tie, and no speculative fit escapes a failed placement", () => {
  const traces = [];
  const trace = row => traces.push(row);
  const adaptive = { mode: "trial", policy: "B", probability: 1 };
  const request = { ...input, quota: undefined };
  selectNative({ ...request, models: [models[0]] }, { ...options(), adaptive, trace });
  assert.equal(traces.pop().factor, "unknown");
  request.tasks = [input.tasks[0], { ...input.tasks[0], id: "tests", outputs: ["tests"] }];
  request.budgets = [{ id: "private-budget", limit: 1, reserved: 0, committed: 0, exclusive: true }];
  request.access = [{ ...input.access[0], billing: "metered", budget: "private-budget", maximum: 1 }];
  const { decisions } = selectNative(request, { ...options(), adaptive, trace });
  assert.deepEqual(decisions.map(d => d.action), ["assign", "blocked"]);
  assert.equal(traces.length, 2);
  assert.equal(traces[0].eligible.length, 3);
  assert.deepEqual(traces[1].eligible, []);
  assert.deepEqual(traces[1].excluded.map(c => c.reason), ["budget", "budget", "budget"]);
});
