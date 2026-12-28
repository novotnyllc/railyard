import assert from "node:assert/strict";
import { test } from "node:test";
import { jobHistory } from "./selection-data.mjs";
import { selectBatch } from "./route.mjs";

const primary = { ocxPool: "one", provider: "openai", allowance: "common" };
const secondary = { ocxPool: "two", provider: "anthropic", allowance: "common" };
const pair = { model: "gpt-6.3-astra", provider: primary.provider, effort: "medium", route: "native" };
const measured = (charges, setting = pair) => jobHistory([
  { id: "start", kind: "start", job: "previous", at: 1, requested: setting, observed: setting, workload: "implementation",
    harness: "codex", check: "suite-v1", policy: "B", probability: 0.5, consequence: "visible" },
  { id: "close", kind: "close", job: "previous", at: 2, status: "accepted", charges },
]);
const weekly = (amount, part = "total", pool = primary) => ({ ...pool, window: "weekly", part, amount });

function decisions({ ids = ["edit"], grouped = false, remaining = 7, jobs, forecast, commitment, observe, alternate, batch = "test",
  mode = "trial", policy = "B", lookup = () => undefined } = {}) {
  const tasks = ids.map(id => ({ id, scope: grouped ? "project" : id, endpoint: "local", data: "private", tools: [],
    outputs: ["code"], dependencies: [], effects: [], checks: ["suite-v1"] }));
  const input = {
    client: "codex", batch, tasks,
    access: [...new Set(tasks.map(t => t.scope))].map(scope => ({ scope, tools: [], data: ["private"] })),
    models: [{ model: pair.model, provider: primary.provider, levels: ["medium"] }],
    quota: { associations: [{ ...primary, model: pair.model }, { ...secondary, model: "other" }] },
  };
  if (alternate) input.models.push({ model: "other", provider: secondary.provider, levels: ["medium"] });
  const adaptive = { mode, ...(mode === "trial" && { policy, probability: 0.5 }), jobs, forecast,
    evidence: ids.map(id => ({ id, consequence: "visible", commitment })) };
  const snapshot = {
    mode: b => !alternate && b.provider === secondary.provider ? "exhausted" : "balanced",
    windows: () => ({ weekly: { remaining, observedAt: 1000, reset: 2200, seconds: 604800 } }),
  };
  return selectBatch(input, { snapshot, adaptive, lookup, observe, now: 1000 }).decisions;
}
const select = options => decisions(options).map(d => d.action);

test("an old review label cannot make another job's review free", () => {
  const ids = ["first", "second"];
  for (const charges of [
    [weekly(5)],
    [weekly(2, "implementation"), { ...weekly(3, "review"), commitment: "old-review" }],
  ]) {
    const jobs = measured(charges);
    assert.deepEqual(select({ ids, jobs }), ["assign", "blocked"]);
    assert.deepEqual(select({ ids, jobs, grouped: true }), ["blocked"]);
    assert.deepEqual(select({ ids, jobs, remaining: 10 }), ["assign", "assign"]);
  }
});

test("an explicitly unused rescue pool cannot veto a path, but a positive rescue still needs it", () => {
  for (const [amount, action] of [[0, "assign"], [1, "blocked"]]) {
    const jobs = measured([weekly(2), weekly(amount, "rescue", secondary)]);
    assert.deepEqual(select({ jobs }), [action]);
  }
});

test("carried obligations constrain every live policy and the observation shadow", () => {
  const row = { ...primary, window: "weekly", observedAt: 1000, reset: 2200, refill: "fixed", upcoming: 0 };
  const forecast = [{ ...row, commitments: [{ id: "carried", amount: 5 }] }];
  const lookup = () => ({ demand: { weekly: 1 } });
  const modes = ["baseline", "observe", "rollback"].map(mode => ({ mode }))
    .concat(["A", "B", "C"].map(policy => ({ policy })));
  const shadows = [];
  for (const mode of modes) {
    const options = { ...mode, lookup, remaining: 5 };
    assert.deepEqual(select({ ...options, forecast, observe: result => shadows.push(result.decisions[0].action) }),
      ["blocked"], JSON.stringify(mode));
    assert.deepEqual(select({ ...options, forecast, commitment: "carried" }), ["assign"]);
    assert.deepEqual(select({ ...options, forecast: [{ ...row, upcoming: 50 }] }), ["assign"]);
  }
  assert.deepEqual(shadows, ["blocked"]);
});

test("guarded A retains its comparison order after reserving known obligations", () => {
  const forecast = [primary, secondary].map(pool => ({ ...pool, window: "weekly", observedAt: 1000, reset: 2200,
    refill: "fixed", upcoming: pool === primary ? 20 : 0, commitments: [{ id: "carried", amount: 1 }] }));
  // The pools tie under A, so the batch draw decides. Obligations must not change that order.
  const winners = new Set();
  for (const batch of ["test", "b1", "b2", "b3", "b4", "b5"]) {
    const options = { forecast, alternate: true, batch, lookup: () => ({ demand: { weekly: 1 } }) };
    const order = decisions({ ...options, forecast: undefined, policy: "A" })[0].model;
    winners.add(order);
    assert.equal(decisions({ ...options, policy: "A" })[0].model, order);
    assert.equal(decisions({ ...options, mode: "rollback" })[0].model, order);
    const shadows = [];
    const observe = result => shadows.push(result.decisions[0].model);
    assert.equal(decisions({ ...options, mode: "observe", observe })[0].model, order);
    assert.deepEqual(shadows, ["other"]);
  }
  assert.ok(winners.has(pair.model), "pressure must not decide A");
});

test("a current review is charged once whether its prerequisite is active or new", () => {
  const worker = { model: "worker", provider: primary.provider, effort: "medium" };
  const models = [{ model: worker.model, provider: worker.provider, levels: ["medium"] },
    { model: pair.model, provider: primary.provider, levels: ["high"] }];
  const base = { scope: "project", endpoint: "local", data: "private", tools: [], checks: ["suite-v1"] };
  const input = {
    client: "codex", batch: "test", models,
    tasks: [{ ...base, id: "edit", outputs: ["code"], effects: ["write"], dependencies: [] },
      { ...base, id: "review", outputs: ["finding"], effects: [], dependencies: ["edit"] }],
    access: [{ scope: "project", tools: [], data: ["private"] }],
    quota: { associations: models.map(({ model }) => ({ ...primary, model })) },
  };
  const jobs = measured([weekly(2, "implementation"), { ...weekly(3, "review"), commitment: "review" }],
    { ...worker, route: "native" });
  for (const policy of ["B", "C"]) for (const active of [true, false]) {
    input.constraints = active ? [{ id: "edit", owner: { ...worker, worker: "current" } }] : [];
    const run = (commitment, cost = 3, shortLimit) => selectBatch(input, {
      adaptive: { mode: "trial", policy, probability: 0.5, jobs,
        evidence: [{ id: "edit", consequence: "visible" }, { id: "review", commitment }] },
      lookup: ({ workload }) => workload === "review" ? { demand: { weekly: cost, ...(shortLimit && { "5h": 3 }) } } : undefined,
      snapshot: { mode: () => "balanced", windows: () => ({ weekly: { remaining: 5 },
        ...(shortLimit && { "5h": { remaining: shortLimit } }) }) },
      now: 1000,
    }).decisions;
    const [edit, review] = run("review");
    assert.equal(edit.action, active ? "retain" : "assign");
    assert.deepEqual([review.action, review.reason], ["defer", "dependency"]);
    for (const result of [run("unrelated"), run("review", 4)]) {
      assert.equal(result[active ? 1 : 0].action, "blocked");
    }
    assert.equal(run("review", 3, 2)[1].action, "blocked");
    if (!active) continue;
    // Extra work fits only while the review is already paid for. A reviewer on
    // another allowance means the owner cannot have prepaid it.
    const extra = models => {
      const wider = { ...input, models: [...input.models, ...models],
        tasks: [...input.tasks, { ...base, id: "extra", outputs: ["tests"], effects: [], dependencies: [] }],
        quota: { associations: [...input.quota.associations, { ...secondary, model: "elsewhere" }] } };
      return selectBatch(wider, { adaptive: { mode: "trial", policy, probability: 0.5, jobs,
        evidence: [{ id: "edit", consequence: "visible" }, { id: "review", commitment: "review" }] },
        lookup: ({ workload }) => ({ demand: { weekly: { review: 3, tests: 2 }[workload] } }),
        snapshot: { mode: () => "balanced", windows: () => ({ weekly: { remaining: 9 } }) }, now: 1000,
      }).decisions.find(d => d.ids.includes("extra")).action;
    };
    assert.equal(extra([]), "assign");
    assert.equal(extra([{ model: "elsewhere", provider: secondary.provider, levels: ["high"] }]), "blocked");
  }
});
