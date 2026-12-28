import assert from "node:assert/strict";
import test from "node:test";
import { selectBatch } from "./route.mjs";
import { jobHistory } from "./selection-data.mjs";
import { approve } from "./test/host-record.mjs";

const model = "worker", provider = "example";
const owner = { worker: "current", model, provider, effort: "medium" };
const astra = "gpt-6.3-astra";
const trial = policy => ({ mode: "trial", policy, probability: 0.5 });
const policies = [{}, { mode: "observe" }, ...["A", "B", "C"].map(trial), { mode: "rollback" }];
const task = (id, output = "code", dependencies = []) => ({
  id, scope: "repo", data: "private", tools: ["git"], endpoint: "local", checks: ["suite-v1"],
  effects: output === "code" ? ["write"] : [], outputs: [output], dependencies,
});
function batch(...tasks) {
  const models = [{ model, provider, levels: ["medium", "high"] },
    { model: astra, provider: "openai", levels: ["high"] }];
  return {
    client: "codex", batch: "batch", tasks, models,
    access: [{ scope: "repo", data: ["private"], tools: ["git"] }],
    constraints: [{ id: "edit", owner: { ...owner } }],
    quota: { associations: models.map(({ model, provider }) =>
      ({ model, provider, ocxPool: "shared", allowance: "weekly" })) },
  };
}
function meter(input, limit, reserved = 0, reservations = []) {
  Object.assign(input.access[0], { billing: "metered", budget: "budget", maximum: 5 });
  input.budgets = [{ id: "budget", limit, reserved, reservations, committed: 0, exclusive: true }];
}

const select = (input, adaptive, remaining = 100, usage = {}, resolveChoice) => selectBatch(input, {
  resolveChoice,
  adaptive, now: 100,
  lookup: ({ workload }) => ({ demand: { weekly: usage[workload] ?? 1 } }),
  snapshot: { mode: () => "balanced", windows: () => ({ weekly: { remaining } }) },
}).decisions;

test("an owner who cannot continue still consumes the shared allowance exactly once", () => {
  const input = batch(task("edit"), task("extra", "tests"));
  input.models.pop();
  const requested = { model, provider, route: "native", effort: "medium" };
  const jobs = jobHistory([
    { kind: "start", id: "start", job: "prior", at: 1, workload: "implementation", check: "suite-v1",
      harness: "codex", consequence: "visible", policy: "A", probability: 1, requested, observed: requested },
    { kind: "close", id: "close", job: "prior", at: 2, status: "accepted" },
    { kind: "followup", id: "escaped", job: "prior", at: 3, defect: "serious" },
  ]);
  for (const control of policies) for (const restriction of [
    { routes: [{ id: "edit", native: [] }] }, { routes: [{ id: "edit", requireMcp: true }] },
    { evidence: [{ id: "edit", change: "conflict" }] }, { jobs },
    // A matching history with an escaped defect has no measured window
    // amounts. The known current reservation must still be honored.
    { jobs, evidence: [{ id: "edit", consequence: "visible" }] },
  ]) {
    const choose = n => select(input, { ...control, ...restriction }, n, { implementation: 5 });
    const [edit, extra] = choose(5);
    assert.ok(["blocked", "defer"].includes(edit.action));
    assert.equal(extra.action, "blocked");
    assert.equal(choose(6)[1].action, "assign");
  }
});

test("one verified writing owner can retain related jobs and carry a single exact reservation", () => {
  const input = batch(task("edit"), task("more"), task("other", "tests"));
  input.constraints.push({ id: "more", owner: { ...owner } });
  const evidence = [{ id: "edit", job: "j1" }, { id: "more", job: "j2" }];
  meter(input, 10, 5, [{ ...owner, amount: 5, ids: ["edit", "more"] }]);
  for (const control of policies) {
    const [retained, extra] = select(input, { ...control, evidence });
    assert.deepEqual(retained.ids, ["edit", "more"]);
    assert.equal(retained.action, "retain");
    assert.equal(extra.action, "assign");
    const restricted = select(input, { ...control, evidence, routes: [{ id: "more", native: [] }] });
    assert.equal(restricted.find(d => d.ids.includes("more")).action, "blocked");
    assert.equal(restricted.find(d => d.ids.includes("other")).action, "assign");
  }
});

function checkpoint(policy) {
  const input = batch(task("edit"), task("review", "finding", ["edit"]));
  input.constraints[0].owner.effort = "high";
  const path = n => ({ work: n, elapsed: n, demand: n, capability: 1 });
  const adaptive = {
    ...trial(policy),
    evidence: [{ id: "edit", job: "job", settled: "owner", check: "detecting", context: "warm",
      consequence: "visible", change: "resolved", independent: true, reversible: true }],
    handoffs: [{ id: "edit", job: "job", worker: "current", revision: "rev", checkpoint: "checkpoint",
      change: "new", grant: "grant", worktree: "tree", branch: "branch", base: "base", tip: "tip", edits: "edits",
      event: "resolved", comparison: { next: { model, effort: "medium" }, owner: path(10),
        replacement: path(3), handoff: { work: 1, elapsed: 1, demand: 1, reuse: "measured" } } }],
  };
  return { input, adaptive };
}

test("a voluntary replacement must fit alongside its owner and mandatory metered checks", () => {
  for (const policy of ["B", "C"]) {
    const { input, adaptive } = checkpoint(policy);
    meter(input, 10);
    assert.equal(select(input, adaptive)[0].action, "retain");
    meter(input, 15);
    assert.equal(select(input, adaptive)[0].reason, "checkpoint-release");
  }
});

test("voluntary replacement includes the mandatory review in the remaining deadline", () => {
  for (const policy of ["B", "C"]) {
    const { input, adaptive } = checkpoint(policy);
    const choose = deadlineSeconds => selectBatch({ ...input, deadlineSeconds }, {
      adaptive, now: 100,
      lookup: ({ workload, effort }) => ({ elapsed: workload === "review" ? 8 : effort === "high" ? 10 : 3 }),
      snapshot: { mode: () => "balanced", windows: () => ({ weekly: { remaining: 100 } }) },
    }).decisions[0];
    assert.equal(choose(5).action, "retain");
    assert.equal(choose(10).action, "retain");
    assert.equal(choose(11).reason, "checkpoint-release");
  }
});

test("a proposed successor reserves capacity through later previews and optional admissions", () => {
  for (const policy of ["B", "C"]) {
    const { input, adaptive } = checkpoint(policy);
    input.tasks[0].resources = ["left"];
    input.tasks.push({ ...task("other"), resources: ["right"] }, task("extra", "tests"));
    // The review draws on its own allowance.
    input.constraints.push({ id: "review", source: { id: "review", ref: "policy" }, pin: { model: astra } });
    input.constraints.push({ id: "other", owner: { ...input.constraints[0].owner, worker: "second" } });
    adaptive.evidence.push({ ...adaptive.evidence[0], id: "other", job: "second" });
    adaptive.handoffs.push({ ...adaptive.handoffs[0], id: "other", worker: "second", job: "second",
      worktree: "other", branch: "other" });
    const choose = remaining => selectBatch(input, {
      adaptive, now: 100, resolveChoice: approve({ id: "review", pin: { model: astra } }),
      lookup: ({ effort }) => ({ demand: { weekly: effort === "high" ? 1 : 3 } }),
      snapshot: { mode: () => "balanced", windows: () => ({ weekly: { remaining } }) },
    }).decisions;
    const scarce = choose(5);
    assert.equal(scarce.filter(d => d.reason === "checkpoint-release").length, 1);
    assert.equal(scarce.filter(d => d.action === "retain").length, 1);
    assert.equal(scarce.find(d => d.ids.includes("extra")).action, "blocked");
    assert.equal(choose(8).filter(d => d.reason === "checkpoint-release").length, 2);
    assert.equal(choose(11).find(d => d.ids.includes("extra")).action, "assign");
  }
});

test("replacement preview respects an unavailable or capacity-consuming dependent reviewer", () => {
  for (const policy of ["B", "C"]) {
    const { input, adaptive } = checkpoint(policy);
    input.quota.associations[0].provider = input.models[0].provider = input.constraints[0].owner.provider = "openai";
    const choose = remaining => selectBatch(input, {
      adaptive, now: 100,
      lookup: ({ workload, effort }) => ({ demand: { weekly: workload === "review" ? 5 : effort === "medium" ? 1 : 0 } }),
      snapshot: { mode: () => "balanced", windows: () => ({ weekly: { remaining } }) },
    }).decisions;
    assert.equal(choose(5)[0].action, "retain");
    assert.equal(choose(6)[0].reason, "checkpoint-release");
    input.constraints.push({ id: "review", source: { id: "review", ref: "policy" }, pin: { model: "missing", provider, originalUser: true } });
    const [edit, review] = choose(6);
    assert.equal(review.action, "blocked");
    assert.equal(edit.action, "retain");
  }
});

function confirmRelease({ input, adaptive }) {
  const h = adaptive.handoffs[0];
  const { job, worker, revision, checkpoint, change, grant, worktree, branch, base, tip, edits } = h;
  const stop = { job, worker, revision, checkpoint, change, model, effort: "high", outcome: "checkpoint-released" };
  input.constraints[0] = { id: "edit", attempts: [stop] };
  h.proof = { job, worker, revision, checkpoint, change, grant, worktree, branch, base, tip, edits,
    model, effort: "high", terminal: stop.outcome, tools: "settled", jobs: "settled", writes: "settled",
    effects: "settled", exclusive: true, authorized: true };
}

test("a confirmed successor precedes new starts and voluntary previews but still needs its reviewer", () => {
  for (const policy of ["B", "C"]) {
    const fixture = checkpoint(policy);
    const { input, adaptive } = fixture;
    input.tasks[1] = task("a", "tests");
    input.constraints.push({ id: "a", source: { id: "a", ref: "policy" }, pin: { model, effort: "medium" } });
    const run = resolveChoice => selectBatch(input, { adaptive, now: 100, resolveChoice,
      lookup: ({ effort }) => ({ demand: { weekly: effort === "high" ? 1 : 3 } }),
      snapshot: { mode: () => "balanced", windows: () => ({ weekly: { remaining: 5 } }) },
    }).decisions;
    const host = approve({ id: "a", pin: { model, effort: "medium" } });
    assert.deepEqual(run(host).map(d => d.reason), ["capacity", "checkpoint-release"]);
    confirmRelease(fixture);
    assert.deepEqual(run(host).map(d => d.action), ["blocked", "assign"]);
    input.tasks[0].resources = ["left"];
    input.tasks[1] = { ...task("a"), resources: ["right"] };
    input.constraints[1] = { id: "a", owner: { ...owner, worker: "second", effort: "high" } };
    adaptive.evidence.push({ ...adaptive.evidence[0], id: "a", job: "second" });
    const second = { ...checkpoint(policy).adaptive.handoffs[0], id: "a", job: "second", worker: "second",
      branch: "right", worktree: "right" };
    adaptive.handoffs.push(second);
    assert.deepEqual(run().map(d => d.action), ["retain", "assign"]);
    input.tasks.push(task("review", "finding", ["edit"]));
    const traces = [];
    const late = selectBatch({ ...input, deadlineSeconds: 10 }, {
      adaptive, now: 100, trace: entry => traces.push(entry),
      lookup: ({ workload }) => ({ elapsed: workload === "review" ? 4 : 7 }),
      snapshot: { mode: () => "balanced", windows: () => ({}) },
    });
    assert.equal(late.decisions.find(d => d.ids.includes("edit")).action, "blocked");
    const trace = traces.find(t => t.ids.includes("edit"));
    assert.deepEqual(trace.eligible, []);
    assert.ok(trace.excluded.some(e => e.pair.model === model && e.reason === "deadline"));

    input.constraints.push({ id: "review", source: { id: "review", ref: "policy" }, pin: { model: "missing", provider, originalUser: true } });
    assert.equal(run().find(d => d.ids.includes("edit")).reason, "required-check-unavailable");
  }
});

test("an active or finished owner on a retired model completes without becoming a successor", () => {
  for (const policy of ["B", "C"]) {
    // A replacement that misses the deadline cannot reorder the ones that remain.
    const fixture = checkpoint(policy);
    const { input, adaptive } = fixture;
    const [opus, haiku, sonnet] = ["claude-opus-5-6", "claude-haiku-4-5", "claude-sonnet-5-6"];
    input.models = [...[opus, haiku, sonnet].map(model => ({ model, provider: "anthropic", levels: ["medium"] })),
      { model: astra, provider: "openai", levels: ["medium", "high"] }];
    input.quota.associations = input.models.map(({ model, provider }) => ({ model, provider, ocxPool: "shared", allowance: provider }));
    input.constraints[0].owner = { worker: "current", model: "claude-opus-5-5", provider: "anthropic", effort: "high" };
    confirmRelease(fixture);
    input.constraints[0].attempts[0].model = adaptive.handoffs[0].proof.model = "claude-opus-5-5";
    input.access[0].providers = ["anthropic"];
    const row = (accepted, elapsed, basis = "local-v1") => ({ basis, count: 10, accepted, capability: accepted / 10, work: 1, elapsed });
    const rows = { [opus]: row(8, 2), [haiku]: row(9, 8), [sonnet]: row(8, 2, "attempt-v1") };
    input.access[0].providers.push("openai");
    input.constraints[0].source = { id: "edit", ref: "policy" };
    input.constraints[0].pin = { provider: "anthropic" };
    const view = { mode: "balanced", incomplete: false, balances: { weekly: { remaining: 90 } } };
    const [choice] = selectBatch({ ...input, deadlineSeconds: 10 }, { adaptive, now: 100,
      resolveChoice: approve({ id: "edit", pin: { provider: "anthropic" } }),
      lookup: ({ workload, model }) => workload === "review" ? { elapsed: 5 } : rows[model],
      snapshot: { mode: () => "balanced", inspect: () => view, windows: () => view.balances } }).decisions;
    assert.deepEqual([choice.action, choice.model], ["assign", opus]);
  }
  const stale = "claude-opus-5-5", current = "claude-opus-5-6";
  const held = { worker: "current", model: stale, provider: "anthropic", effort: "medium" };
  function setup(...tasks) {
    const input = batch(...tasks);
    input.models = [stale, current].map(model => ({ model, provider: "anthropic", levels: ["medium", "high"] }));
    input.models.push({ model: astra, provider: "openai", levels: ["high"] });
    input.constraints = [{ id: "edit", owner: { ...held } }];
    input.quota.associations = input.models.map(({ model, provider }) => ({ model, provider, ocxPool: "shared", allowance: "weekly" }));
    return input;
  }
  const passed = id => ({ id, check: "suite-v1", status: "passed" });
  for (const control of policies) {
    // Retained work keeps its claim whether or not the listing still shows it.
    const input = setup(task("edit"), task("extra", "tests"));
    for (const models of [input.models, input.models.slice(1)]) {
      const run = remaining => select({ ...input, models }, control, remaining, { implementation: 5 });
      assert.deepEqual([run(5)[0].action, run(5)[0].worker, run(5)[1].action], ["retain", "current", "blocked"]);
      assert.deepEqual([run(6)[1].action, run(6)[1].model], ["assign", current]);
    }
    // Without its association the owner is still retained. Its route is never rebuilt from discovery.
    const unbound = { ...input, quota: { associations: input.quota.associations.slice(1) } };
    assert.equal(select(unbound, control)[0].action, "retain");
    const done = setup(task("edit"), task("next", "tests", ["edit"]));
    done.results = [passed("edit")];
    assert.deepEqual(select(done, control).map(d => [d.action, d.model]), [["reuse", undefined], ["assign", current]]);
    delete done.constraints;
    assert.deepEqual(select(done, control).map(d => [d.action, d.model]), [["reuse", undefined], ["assign", current]]);
    // An active reviewer on the old model still protects its prerequisite.
    const review = setup(task("edit"), task("review", "finding", ["edit"]));
    review.constraints = [{ id: "review", source: { id: "review", ref: "policy" }, pin: { model: stale, provider: "anthropic", originalUser: true },
      owner: { ...held, worker: "reviewer", independent: true } }];
    const [edit, waiting] = select(review, control, 100, {}, ({ id }) => id === "review" ? {
      batch: "batch", id, scope: "repo", outputs: ["finding"], ref: "policy", origin: "user", revoked: false,
      expiresAt: 200, allowRoleOverride: true, pin: { model: stale, provider: "anthropic", originalUser: true },
    } : null);
    assert.deepEqual([edit.action, edit.model, waiting.reason], ["assign", current, "dependency"]);
    // Related retained work keeps one grouped reservation.
    const grouped = setup(task("edit"), task("more"), task("other", "tests"));
    grouped.constraints.push({ id: "more", owner: { ...held } });
    meter(grouped, 10, 5, [{ ...held, amount: 5, ids: ["edit", "more"] }]);
    const [retained, other] = select(grouped, control);
    assert.deepEqual([retained.ids, retained.action, other.action], [["edit", "more"], "retain", "assign"]);
  }
  for (const policy of ["B", "C"]) {
    const fixture = checkpoint(policy);
    const { input, adaptive } = fixture;
    Object.assign(input, { models: setup().models });
    input.quota.associations = setup().quota.associations;
    input.constraints[0].owner = { ...held, effort: "high" };
    const { next } = adaptive.handoffs[0].comparison;
    next.model = stale;
    assert.equal(select(input, adaptive)[0].action, "retain");
    next.model = current;
    assert.equal(select(input, adaptive)[0].reason, "checkpoint-release");
    confirmRelease(fixture);
    input.constraints[0].attempts[0].model = adaptive.handoffs[0].proof.model = stale;
    const [successor] = select(input, adaptive);
    assert.deepEqual([successor.action, successor.model], ["assign", current]);
  }
});
