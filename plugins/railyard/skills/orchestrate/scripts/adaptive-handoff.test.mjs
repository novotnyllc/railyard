import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { selectBatch } from "./route.mjs";
import { retentionReason } from "./adaptive-handoff.mjs";
import { approve } from "./test/host-record.mjs";

const model = "example/owner";
const alternate = "example/peer";
const row = model => ({ model, provider: "example", levels: ["medium", "high"] });
const path = n => ({ work: n, elapsed: n, demand: n, capability: 1 });

function checkpoint() {
  const id = "edit";
  const task = { id, scope: "repo", data: "private", tools: ["git"], endpoint: "local", effects: ["write"],
    outputs: ["code"], checks: ["case-v1"], dependencies: [] };
  const constraint = { id, owner: { model, worker: "first", provider: "example", effort: "high" } };
  const input = { client: "codex", batch: "batch", models: [row(model)],
    tasks: [task], access: [{ scope: "repo", data: ["private"], tools: ["git"], providers: ["example"] }],
    constraints: [constraint] };
  const evidence = { id, job: "job", settled: "owner", check: "detecting", independent: true, reversible: true,
    change: "resolved", context: "warm", consequence: "visible" };
  const h = { id, job: evidence.job, worker: "first", revision: "rev", checkpoint: "checkpoint", change: "material2",
    grant: "destination", worktree: "tree", branch: "branch", base: "base", tip: "tip", edits: "edits",
    event: "resolved", assessed: "material1", comparison: { next: { model, effort: "medium" },
      owner: path(10), replacement: path(3), handoff: { work: 1, elapsed: 1, demand: 1, reuse: "measured" } } };
  const adaptive = { mode: "trial", policy: "B", probability: 0.5, evidence: [evidence], handoffs: [h] };
  const options = { adaptive, lookup: () => undefined };
  function run() {
    const result = selectBatch(input, options);
    assert.ok(result.decisions, JSON.stringify(result));
    return result.decisions[0];
  }
  function release(quota = false) {
    const { job, worker, revision, checkpoint, change, grant, worktree, branch, base, tip, edits } = h;
    const { model, effort } = constraint.owner;
    const outcome = quota ? "quota-stopped" : "checkpoint-released";
    if (quota) h.event = "quota";
    const stop = { job, worker, revision, checkpoint, change, model, effort, outcome };
    if (quota) Object.assign(stop, { released: true, reconciled: true });
    constraint.attempts = [stop];
    delete constraint.owner;
    h.proof = { job, worker, revision, checkpoint, change, grant, worktree, branch, base, tip, edits, model, effort,
      terminal: outcome, tools: "settled", jobs: "settled", writes: "settled", effects: "settled",
      exclusive: true, authorized: true };
    return stop;
  }
  return { input, options, adaptive, evidence, h, constraint, run, release };
}

function held(decision) {
  assert.ok(["defer", "blocked"].includes(decision.action), JSON.stringify(decision));
  assert.equal(decision.args, undefined);
}

test("a focused correction retains context, a contradiction requires judgment, resolution permits lower effort", () => {
  const { h, input, evidence, run, release, constraint, adaptive } = checkpoint();
  h.event = evidence.change = "local";
  assert.equal(run().worker, "first");
  h.event = "fact";
  assert.equal(run().reason, "gather-evidence");
  h.event = evidence.change = "conflict";
  input.results = [{ id: "edit", check: "case-v1", status: "failed", conflict: "contradiction" }];
  held(run());
  assert.ok(["high", "xhigh"].includes(run().target));
  h.event = evidence.change = "resolved";
  delete input.results;
  assert.equal(run().reason, "checkpoint-release");
  held(run());
  release();
  input.results = [{ id: "edit", check: "case-v1", status: "passed" }];
  const next = run();
  assert.deepEqual([next.action, next.model, next.effort], ["assign", model, "medium"]);
  delete input.results;
  constraint.owner = { model, worker: "second", provider: "example", effort: "medium" };
  adaptive.handoffs = [];
  assert.equal(run().worker, "second");
});

test("only a new material change and a feasible net gain justify a voluntary checkpoint", () => {
  const { h, run, constraint, options } = checkpoint();
  for (const event of ["difficulty", "queue", "pressure", "scope"]) {
    h.event = event;
    assert.equal(run().reason, "checkpoint-release");
    held(run());
  }
  h.assessed = h.change;
  assert.equal(run().reason, "await-evidence");
  h.change = "material3";
  h.comparison.handoff.reuse = "unknown";
  assert.equal(run().worker, "first");
  h.comparison.handoff.reuse = "measured";
  h.comparison.handoff.demand = 11;
  assert.equal(run().worker, "first");
  h.comparison.handoff.demand = 1;
  constraint.source = { id: "edit", ref: "policy" };
  constraint.pin = { model, effort: "high" };
  options.resolveChoice = approve({ id: "edit", pin: { model, effort: "high" } });
  assert.equal(run().worker, "first");
});

test("uncertain stops, refusals and stale proof keep the writer claim across lanes", () => {
  const { h, input, run, release, options, adaptive } = checkpoint();
  input.tasks.push({ ...input.tasks[0], id: "other" });
  adaptive.evidence.push({ ...adaptive.evidence[0], id: "other", job: "second" });
  const verifyClaim = () => {
    held(run());
    const other = selectBatch(input, options).decisions[1];
    held(other);
    assert.equal(other.reason, "writer-in-scope");
  };
  for (const event of ["cancel-requested", "timeout", "429", "refusal", "quota"]) {
    h.event = event;
    verifyClaim();
  }
  h.event = "scope";
  release();
  const good = h.proof;
  for (const key of ["job", "worker", "revision", "checkpoint", "change", "model", "effort", "grant",
    "branch", "base", "worktree", "tip", "edits", "terminal", "tools", "jobs", "writes", "effects"]) {
    h.proof = { ...good, [key]: "stale" };
    verifyClaim();
  }
  for (const proof of [undefined, { ...good, worker: undefined }, { ...good, authorized: false },
    { ...good, exclusive: false }, { ...good, writes: "partial" }]) {
    h.proof = proof;
    verifyClaim();
  }
  h.proof = good;
  adaptive.handoffs.push({ ...h, id: "other", job: "second" });
  held(run());
});

test("a release cannot replay, relax an exclusion, or restore spent budget", () => {
  const { input, h, run, constraint, release, adaptive, options } = checkpoint();
  const stop = release();
  constraint.attempts.push({ ...stop, worker: "second", checkpoint: "later" });
  held(run());
  constraint.attempts.pop();
  adaptive.handoffs = [];
  held(run());
  adaptive.handoffs = [h];
  constraint.source = { id: "edit", ref: "policy" };
  constraint.pin = { effort: "high" };
  options.resolveChoice = approve({ id: "edit", pin: { effort: "high" } });
  held(run());
  delete options.resolveChoice;
  delete constraint.pin;
  delete constraint.source;
  constraint.attempts.unshift({ model, outcome: "not-started" });
  held(run());
  constraint.attempts.shift();
  Object.assign(input.access[0], { billing: "metered", budget: "budget", maximum: 2 });
  input.budgets = [{ id: "budget", exclusive: true, limit: 10, committed: 9, reserved: 0 }];
  held(run());
  input.budgets[0].committed = 8;
  assert.equal(run().action, "assign");
});

test("verified quota exhaustion excludes every effort on the failed model and preserves shared holds", () => {
  const { input, run, options, release, h } = checkpoint();
  const stop = release(true);
  held(run());
  input.models.push(row(alternate));
  input.quota = { associations: input.models.map(({ model, provider }) =>
    ({ model, provider, allowance: "shared", ocxPool: "aggregate" })) };
  options.snapshot = { mode: () => "exhausted", windows: () => ({}) };
  held(run());
  options.snapshot.mode = () => "balanced";
  h.proof.terminal = "429";
  held(run());
  h.proof.terminal = stop.outcome;
  stop.reconciled = false;
  held(run());
  stop.reconciled = true;
  assert.equal(run().model, alternate);
});

test("only a verified integration and clean, task-owned, unchanged tip permit cleanup", () => {
  const lane = { taskCreated: true, active: false, shared: false, userOwned: false, protected: false, dirty: false, ignored: false,
    untracked: false, tip: "head", recheckedTip: "head", target: "main",
    integration: { target: "main", head: "head", commit: "head", onBase: true } };
  assert.equal(retentionReason(lane), undefined);
  for (const key of ["active", "shared", "userOwned", "protected", "dirty", "untracked", "ignored"]) {
    assert.equal(retentionReason({ ...lane, [key]: true }), key);
    assert.equal(retentionReason({ ...lane, [key]: undefined }), key);
  }
  for (const change of [{ taskCreated: false }, { active: true }, { target: "other" }, { recheckedTip: "new" },
    { integration: { ...lane.integration, onBase: false } }]) assert.ok(retentionReason({ ...lane, ...change }));
  lane.integration.commit = "squash";
  assert.equal(retentionReason(lane), "squash-head");
  lane.integration.mergedHead = "stale";
  assert.equal(retentionReason(lane), "squash-head");
  lane.integration.mergedHead = "head";
  assert.equal(retentionReason(lane), undefined);
});

test("disposable Git lane has one successor, no overlap and no duplicate effects", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "railyard-lane-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { HOME: cwd, PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture", ...args],
    { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-b", "lane");
  git("commit", "--allow-empty", "-m", "fixture");
  const claim = join(cwd, ".git", "claim");
  // Simulate the host's atomic acquisition before dispatch. Process exit alone
  // cannot clear a claim. An interrupted worker's edits remain in this checkout.
  const writer = String.raw`
    const { readFileSync, writeFileSync, appendFileSync, renameSync } = require("node:fs");
    const [name, effect, checkpoint] = process.argv.slice(1);
    if (checkpoint && readFileSync(".git/claim", "utf8") !== "first") process.exit(0);
    try { writeFileSync(checkpoint ? ".git/consumed-" + checkpoint : ".git/claim", name, { flag: "wx" }); }
    catch (e) { if (e.code === "EEXIST") process.exit(0); throw e; }
    if (checkpoint) {
      writeFileSync(".git/next", name, { flag: "wx" });
      renameSync(".git/next", ".git/claim");
    }
    appendFileSync("effect", effect + "\n");
    process.stdout.write("claimed");
  `;
  const start = async (name, effect, checkpoint = "") => (await promisify(execFile)(process.execPath,
    ["-e", writer, name, effect, checkpoint], { cwd, env })).stdout;
  const { h, run, release } = checkpoint();
  assert.equal(await start("first", "pending"), "claimed");
  assert.equal(await start("overlap", "duplicate"), "");
  held(run());
  Object.assign(h, { branch: git("branch", "--show-current"), tip: git("rev-parse", "HEAD"),
    base: git("rev-parse", "HEAD"), edits: git("hash-object", "effect") });
  release();
  h.proof.effects = "unknown";
  held(run());
  assert.equal(readFileSync(claim, "utf8"), "first");
  h.proof.effects = "settled";
  assert.equal(run().action, "assign");
  const claims = await Promise.all(["second", "third"].map(id => start(id, "continued", h.checkpoint)));
  assert.equal(readFileSync(claim, "utf8"), ["second", "third"][claims.indexOf("claimed")]);
  assert.deepEqual(claims.sort(), ["", "claimed"]);
  assert.equal(await start("replay", "duplicate", h.checkpoint), "");
  assert.equal(readFileSync(join(cwd, "effect"), "utf8"), "pending\ncontinued\n");
  assert.equal(git("branch", "--show-current"), h.branch);
  assert.equal(git("rev-parse", "HEAD"), h.tip);
});

test("a provider mapping cannot turn a request for Medium into another attempt at High", () => {
  const { input, constraint, run, release } = checkpoint();
  const direct = { model: "deepseek-flash", provider: "deepseek" };
  Object.assign(constraint.owner, direct);
  Object.assign(input.models[0], direct);
  input.access[0].providers.push(direct.provider);
  release();
  held(run());
  input.models.push(row(alternate));
  assert.equal(run().model, alternate);
});

test("a released checkpoint cannot displace another owner or bypass a changed grant", () => {
  const { input, h, release, run } = checkpoint();
  release();
  input.access[0].providers = [];
  held(run());
  input.access[0].providers.push("example");
  input.tasks.push({ ...input.tasks[0], id: "other", effects: [] });
  input.constraints.push({ id: "other", owner: { worker: h.worker, model, effort: "high", provider: "example" } });
  held(run());
  input.constraints[1].owner.worker = "separate";
  assert.equal(run().action, "assign");
});

test("a second voluntary replacement needs a distinct material event, even after a new checkpoint", () => {
  const { constraint, release, h, run, evidence } = checkpoint();
  const first = release();
  constraint.owner = { worker: "second", model, effort: "medium", provider: "example" };
  delete h.proof;
  h.worker = "second";
  h.checkpoint = "later";
  h.event = "difficulty";
  evidence.change = "harder";
  h.comparison.next.effort = "high";
  assert.equal(run().reason, "await-evidence");
  h.change = "material3";
  assert.equal(run().reason, "checkpoint-release");
  const second = release();
  first.change = second.change;
  constraint.attempts.unshift(first);
  held(run());
  first.change = "material2";
  const assigned = run();
  assert.deepEqual([assigned.action, assigned.model, assigned.effort], ["assign", model, "high"]);
});
