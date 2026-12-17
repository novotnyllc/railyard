// Exercise the maintenance boundary with temporary private data and a fixed clock.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { jobHistory, mergeJob, mergeOutcome, pruneJobs, refresh, selectionData } from "./selection-data.mjs";

const cli = fileURLToPath(new URL("./selection-data.mjs", import.meta.url));
const now = 1800000000, day = 86400;
const pool = { ocxPool: "pool", provider: "example", allowance: "shared" };
const standard = { workload: "implementation", check: "suite-v1", harness: "codex" };
const observed = { model: "example/new", effort: "medium" };
const task = { ...standard, ...observed, pool };
const job = { ...standard, id: "completion-1", kind: "job", observed, accepted: true, repaired: false,
  elapsed: 12, work: 10, pool, demand: { weekly: 4 } };

function home(t, feed) {
  const dir = mkdtempSync(join(tmpdir(), "selection-data-"));
  const env = { RAILYARD_ROUTING_HOME: dir, RAILYARD_AA_FEED: feed, RAILYARD_AA_KEY: "fixture-only" };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    const set = v => v === undefined ? delete process.env[key] : process.env[key] = v;
    set(value);
    t.after(() => set(previous));
  }
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("local maintenance stores only projected totals and deduplicates completion IDs", t => {
  const dir = home(t);
  assert.equal(selectionData(now)(task), undefined);
  assert.deepEqual(readdirSync(dir), []);
  const input = JSON.stringify({ ...job, prompt: "secret-text", account: "private-account" });
  for (let i = 0; i < 2; i++) {
    const result = spawnSync(process.execPath, [cli, "merge"], { env: { RAILYARD_ROUTING_HOME: dir }, input, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /secret-text|private-account|completion-1/);
  }
  const path = join(dir, "outcomes-v1.json");
  assert.doesNotMatch(readFileSync(path, "utf8"), /prompt|secret-text|private-account|completion-1|example\/new/);
  mergeOutcome({ ...job, id: "failed", accepted: false, repaired: true, elapsed: 7, work: 8 });
  const lookup = selectionData(now);
  assert.deepEqual(lookup(task), { basis: "local-v1", count: 2, accepted: 1, capability: .5,
    elapsed: 19, work: 18, demand: { weekly: 8 } });
  for (const field of ["workload", "check", "harness", "model", "effort"]) {
    assert.equal(lookup({ ...task, [field]: "other" }), undefined);
  }
  for (const field of ["ocxPool", "provider", "allowance"]) {
    assert.equal(lookup({ ...task, pool: { ...pool, [field]: "other" } }).demand, undefined);
  }
  assert.equal(lookup({ ...task, pool: undefined }).demand, undefined);
  const changed = { ...pool, ocxPool: "next" };
  mergeOutcome({ ...job, id: "other-pool", pool: changed, demand: { weekly: 2 } });
  assert.equal(selectionData(now)(task).demand, undefined);
  assert.deepEqual(selectionData(now)({ ...task, pool: changed }).demand, { weekly: 2 });
  chmodSync(dir, 0o755);
  assert.equal(selectionData(now)(task), undefined);
  chmodSync(dir, 0o700);
  writeFileSync(path, "{");
  assert.equal(selectionData(now)(task), undefined);
  assert.throws(() => mergeOutcome(job));
  assert.equal(readFileSync(path, "utf8"), "{");
});

test("unknown or mixed settings stay out of model estimates for attempts and jobs", t => {
  home(t);
  mergeOutcome({ ...job, observed: { model: observed.model }, intended: observed });
  mergeOutcome({ ...job, id: "missing", observed: undefined });
  mergeOutcome({ ...job, id: "one-setting", observed: { effort: observed.effort } });
  mergeOutcome({ ...job, id: "mixed", mixed: true });
  assert.equal(selectionData(now)(task), undefined);
  mergeOutcome({ ...job, id: "attempt", kind: "attempt", accepted: false });
  assert.deepEqual(selectionData(now)(task), { basis: "attempt-v1", count: 1, accepted: 0, capability: 0 });
  mergeOutcome({ ...job, id: "accepted", kind: "attempt", repaired: true, repairWork: 5 });
  assert.equal(selectionData(now)(task).work, 25);
  mergeOutcome({ ...job, id: "whole", repaired: true, work: 40, repairWork: 5 });
  assert.equal(selectionData(now)(task).work, 40);
  mergeOutcome({ ...job, id: "partial", work: -2, demand: { weekly: "unknown" } });
  assert.deepEqual(selectionData(now)(task), { basis: "local-v1", count: 2, accepted: 2, capability: 1, elapsed: 12 });
});

const coding = { ...task, check: "aa-coding-2.1" };
const row = { agent: { name: "Codex" }, model: { slug: observed.model, effort: observed.effort },
  is_router: false, variant_of: null, publicly_available: true,
  coding_agent_index: 76, cost_caveat: null, cost_per_task: 6, time_per_task_seconds: 47 };
function page(data, index = 1, pages = 1) {
  return Response.json({ tier: "pro", coding_agent_index_version: "2.1", data,
    pagination: { page: index, page_size: 1, total_pages: pages, has_more: index < pages } });
}

test("AA refresh accepts only comparable coding agents and selection prefers exact local results", async t => {
  const dir = home(t, "coding");
  const calls = [];
  const network = t.mock.method(globalThis, "fetch", () => { throw Error("unexpected network"); });
  await refresh(now, async (url, options) => {
    calls.push(String(url));
    assert.equal(options.headers["x-api-key"], "fixture-only");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    return calls.length === 1 ? page([{ ...row, agent: { name: "Other" } }], 1, 2) : page([row], 2, 2);
  });
  assert.deepEqual(calls, [1, 2].map(i => "https://artificialanalysis.ai/api/v2/language/agents/coding?page=" + i));
  assert.doesNotMatch(readFileSync(join(dir, "benchmarks-v1.json"), "utf8"), /fixture-only/);
  const lookup = selectionData(now);
  assert.deepEqual(lookup(coding), { basis: "aa-coding-2.1", capability: .76, work: 6, elapsed: 47 });
  assert.equal(lookup(task), undefined);
  assert.equal(lookup({ ...coding, model: "new" }), undefined);
  assert.equal(lookup({ ...coding, effort: "low" }), undefined);
  assert.equal(lookup({ ...coding, harness: "other" }), undefined);
  assert.equal(selectionData(now - 1)(coding), undefined);
  assert.equal(selectionData(now + 7 * day + 1)(coding), undefined);
  mergeOutcome({ ...job, check: coding.check });
  assert.equal(selectionData(now)(coding).basis, "local-v1");
  assert.equal(network.mock.callCount(), 0);
});

test("AA failed pages preserve usable data, atomically throttle overlap and back off", async t => {
  const dir = home(t, "coding");
  await refresh(now, () => page([row]));
  const path = join(dir, "benchmarks-v1.json"), saved = readFileSync(path, "utf8");
  let calls = 0;
  const broken = () => ++calls === 1 ? page([{ ...row, coding_agent_index: 1 }], 1, 2) :
    new Response(page([row], 2, 2).body, { status: 403 });
  await refresh(now + day - 1, broken);
  assert.equal(calls, 0);
  await Promise.all([refresh(now + day, broken), refresh(now + day, broken)]);
  assert.equal(calls, 2);
  assert.equal(readFileSync(path, "utf8"), saved);
  await refresh(now + 2 * day, broken);
  await refresh(now + 3 * day, broken);
  assert.equal(calls, 3);
  await refresh(now + 6 * day, broken);
  await refresh(now + 7 * day, broken);
  assert.equal(calls, 4);
  await refresh(now + 14 * day, broken);
  assert.equal(calls, 5);
  assert.equal(readFileSync(path, "utf8"), saved);
});

test("AA requires enabled access and free rates deduct cache overlap without inferring effort", async t => {
  const dir = home(t);
  let calls = 0;
  const feed = url => {
    calls++;
    assert.equal(String(url), "https://artificialanalysis.ai/api/v2/language/models/free?page=1");
    return Response.json({ tier: "free", intelligence_index_version: 5,
      pagination: { page: 1, page_size: 200, total_pages: 1, has_more: false },
      data: [{ slug: observed.model, evaluations: { artificial_analysis_intelligence_index: 40 },
        pricing: { price_1m_input_tokens: 4, price_1m_cache_hit_tokens: 1, price_1m_output_tokens: 8 } }] });
  };
  await refresh(now, feed);
  process.env.RAILYARD_AA_FEED = "free";
  delete process.env.RAILYARD_AA_KEY;
  await refresh(now, feed);
  assert.equal(calls, 0);
  assert.deepEqual(readdirSync(dir), []);
  process.env.RAILYARD_AA_KEY = "fixture-only";
  await refresh(now, feed);
  assert.equal(calls, 1);
  assert.equal(selectionData(now)(task), undefined);
  const usage = { input: 1000000, cached: 500000, output: 1000000 };
  mergeOutcome({ ...job, work: undefined, usage }, now);
  assert.equal(selectionData(now)(task).work, 10.5);
  assert.match(selectionData(now)(task).basis, /^local-v1:aa-free-/);
  mergeOutcome({ ...job, id: "invalid", work: undefined, usage: { ...usage, cached: 1000001 } }, now);
  assert.equal(selectionData(now)(task).work, undefined);
  assert.equal(selectionData(now)(task).elapsed, 12);
});

test("concurrent merges deduplicate across processes without losing other outcomes", async t => {
  const dir = home(t);
  await Promise.all(["one", "two", "one", "three", "two", "four"].map(async id => {
    const child = spawn(process.execPath, [cli, "merge"], { env: { RAILYARD_ROUTING_HOME: dir } });
    child.stdin.end(JSON.stringify({ ...job, id }));
    assert.deepEqual(await once(child, "exit"), [0, null]);
  }));
  assert.equal(selectionData(now)(task).count, 4);
});

test("AA rejects incompatible or unbounded pages and omits caveated costs", async t => {
  home(t, "coding");
  let calls = 0;
  assert.equal(await refresh(now, () => {
    calls++;
    return page([row], 1, 17);
  }), false);
  assert.equal(calls, 1);
  assert.equal(selectionData(now)(coding), undefined);
  assert.equal(await refresh(now + day, () => page([{ ...row, cost_caveat: "unmatched", time_per_task_seconds: null }])), true);
  assert.deepEqual(selectionData(now + day)(coding), { basis: coding.check, capability: .76 });
  for (const item of [{ is_router: true }, { variant_of: "another" }, { agent: { name: "Other" } },
    { publicly_available: false }, { model: { slug: observed.model } }, { coding_agent_index: null }]) {
    const date = now + (calls++ * 7 + 1) * day;
    assert.equal(await refresh(date, () => page([{ ...row, ...item }])), false);
  }
});

test("a new rate version never mixes old and new work or loses acceptance history", async t => {
  home(t, "free");
  const merge = (id, date) => mergeOutcome({ ...job, id, work: undefined,
    usage: { input: 1000000, cached: 0, output: 0 } }, date);
  const update = (date, rate) => refresh(date, () => Response.json({
    tier: "free", intelligence_index_version: 5,
    pagination: { page: 1, page_size: 200, total_pages: 1, has_more: false },
    data: [{ slug: observed.model, evaluations: { artificial_analysis_intelligence_index: 50 },
      pricing: { price_1m_input_tokens: rate, price_1m_output_tokens: 1, price_1m_cache_hit_tokens: null } }],
  }));
  await update(now, 1);
  merge("one", now);
  const first = selectionData(now)(task);
  await update(now + day, 2);
  merge("two", now + day);
  const second = selectionData(now + day)(task);
  assert.notEqual(first.basis, second.basis);
  assert.equal(second.work, 2);
  assert.equal(second.count, 2);
  merge("expired", now + 9 * day);
  assert.equal(selectionData(now + 9 * day)(task).work, undefined);
});

const pair = { ...observed, provider: "example", route: "native" };
const labels = { ...standard, consequence: "visible" };
const query = { ...labels, ...pair };
const start = { ...labels, id: "s", job: "j", at: now, kind: "start", policy: "B", probability: .5,
  requested: pair, observed: pair };
const weekly = { ...pool, window: "weekly" };
const close = { id: "c", job: "j", at: now + 10, kind: "close", status: "accepted", rescued: false,
  mixed: false, firstPass: true, elapsed: 10, work: 3, charges: [{ ...weekly, amount: 1 }] };
const defect = { id: "f", job: "j", at: now + day, kind: "followup", defect: "serious" };
const sequence = (i, ...events) => events.map(e => ({ ...e, id: e.id + i, job: e.job + i, at: e.at + i }));

test("adaptive jobs keep rescues in the initial path across allowances and out of single-model history", t => {
  home(t);
  mergeOutcome(job);
  const rescue = { ...close, mixed: true, rescued: true, firstPass: false,
    charges: [{ ...weekly, part: "oversight", amount: 1 }, { ...weekly, part: "rescue", amount: 12 },
      { ...weekly, provider: "other", amount: 4 }] };
  for (const rescues of [3, 8]) {
    const events = Array.from({ length: 10 }, (_, i) => sequence(i, start, i < rescues ? rescue :
      { ...close, charges: [...close.charges, { ...weekly, provider: "other", amount: 4 }] })).flat();
    const h = jobHistory(events);
    const path = h.estimate(query);
    assert.equal(path.starts, 10);
    assert.equal(path.rescues, rescues);
    assert.equal(path.accepted, 10);
    assert.equal(path.charges.find(c => c.provider === "example").amount, rescues === 3 ? 4.6 : 10.6);
    assert.equal(path.charges.find(c => c.provider === "other").amount, 4);
    assert.equal(h.model(query).accepted, 10 - rescues);
    for (const key of ["provider", "route", "model", "effort", "check", "consequence", "harness", "workload"]) {
      assert.equal(h.estimate({ ...query, [key]: "other" }), undefined);
      assert.equal(h.model({ ...query, [key]: "other" }), undefined);
    }
  }
  assert.equal(selectionData(now)(task).count, 1);
  assert.equal(jobHistory([]).estimate(query), undefined);
  const unconfirmed = { ...close, rescued: undefined, charges: [{ ...weekly, part: "rescue", amount: 12 }] };
  assert.equal(jobHistory([start, unconfirmed]).model(query), undefined);
  assert.equal(jobHistory([{ ...start, observed: undefined }, close]).estimate(query), undefined);
});

test("job capture serializes idempotent close and follow-up across processes", async t => {
  const dir = home(t);
  mergeJob(start);
  const write = async event => {
    const child = spawn(process.execPath, [cli, "job"], { env: { RAILYARD_ROUTING_HOME: dir } });
    child.stdin.end(JSON.stringify(event));
    assert.deepEqual(await once(child, "exit"), [0, null]);
  };
  await Promise.all([1, 2].map(async () => { await write(close); await write(defect); }));
  const h = jobHistory();
  assert.equal(h.jobs.length, 1);
  assert.equal(h.estimate(query).accepted, 1);
  assert.equal(h.model(query).count, 1);
  assert.equal(h.held(query), true);
  assert.equal(h.held({ ...query, route: "cli" }), false);
  assert.equal(h.jobs[0].followup.defect, "serious");
  assert.throws(() => mergeJob({ ...close, status: "failed" }));
  assert.throws(() => mergeJob({ ...close, id: "second" }));
  assert.throws(() => mergeJob({ ...defect, id: "second", defect: "none" }));
  assert.throws(() => mergeJob({ ...defect, id: "second", defect: "cleared" }));
  assert.equal(jobHistory().held(query), true);
  mergeJob({ job: "j", id: "review", kind: "disposition", at: defect.at + 1, independent: true, finding: defect.id });
  assert.equal(jobHistory().held(query), false);
  assert.equal(selectionData(now)(task), undefined);
  assert.equal(JSON.parse(readFileSync(join(dir, "jobs-v1.json"))).events.length, 4);
});

test("explicit expiry keeps open jobs and independent serious holds outside the recent sample", t => {
  home(t);
  const event = (e, at) => ({ ...e, at });
  [event(start, 1), event(close, 2), event(defect, 3), ...sequence(1, event(start, 1), event(close, 2)),
    ...sequence(2, event(start, 1))].forEach(mergeJob);
  assert.throws(() => pruneJobs(-1));
  pruneJobs(10);
  assert.deepEqual(jobHistory().jobs.map(j => j.start.job), ["j", "j2"]);
  assert.equal(jobHistory().held({ ...query, provider: undefined, consequence: "unknown" }), true);
  assert.equal(jobHistory().held({ ...query, consequence: "silent" }), false);
  const many = jobHistory([{ ...start, consequence: "unknown" }, close, defect,
    ...Array.from({ length: 40 }, (_, i) => sequence(i, start, close)).flat()]);
  assert.equal(many.estimate(query).recent, 32);
  assert.equal(many.held(query), true);
  mergeJob({ kind: "disposition", id: "review", at: 11, job: "j", finding: defect.id, independent: true });
  pruneJobs(10);
  assert.equal(jobHistory().jobs.length, 2);
  pruneJobs(12);
  assert.equal(jobHistory().jobs.length, 1);
});

test("path costs count abandoned work and refusals once without penalizing model quality for refusal", () => {
  const review = { ...weekly, part: "review", amount: 2, commitment: "check-1" };
  const failed = { ...close, firstPass: false, status: "abandoned", abandoned: 1 };
  const retained = { ...close, firstPass: false, corrections: 1, reviewerSeconds: 3,
    charges: [{ ...weekly, part: "repair", amount: 3 }, review] };
  const events = [start, retained, ...sequence(1, start, failed), ...sequence(2, start, { ...failed, status: "refused" })];
  const h = jobHistory(events);
  const path = h.estimate(query);
  assert.deepEqual([path.count, path.starts, path.accepted, path.refusals, path.capability], [2, 3, 1, 1, .5]);
  assert.equal(h.model(query).count, 2);
  assert.equal(path.work, 9);
  assert.equal(path.elapsed, 30);
  assert.deepEqual(path.charges, [{ ...weekly, amount: 5 }, { ...weekly, amount: 2, commitment: "check-1" }]);
  for (const charges of [undefined, [{ ...weekly, amount: null }], [{ ...weekly, window: "5h", amount: 1 }]]) {
    const partial = jobHistory([...events, ...sequence(3, start, { ...close, charges, work: undefined })]).estimate(query);
    assert.equal(partial.charges, undefined);
    assert.equal(partial.work, undefined);
  }
  assert.equal(jobHistory([...events, ...sequence(3, start)]).estimate(query).charges, undefined);
  for (const charges of [[review, review], [...close.charges, review], [{ ...review, amount: -1 }]]) {
    assert.throws(() => jobHistory([start, { ...close, charges }]));
  }
});

test("a material checkpoint separates applied arguments from initial observed settings", () => {
  const alternate = { ...pair, effort: "high" };
  const pending = { ...start, task: "edit", observed: undefined, eligible: [pair], excluded: [{ pair: alternate, reason: "role" }],
    shadow: { action: "assign", requested: pair }, factor: "pressure", context: "cold" };
  const checkpoint = { kind: "checkpoint", job: start.job, id: "a", at: now + 2, action: "started", applied: pair,
    observed: alternate, cachedTokens: 0, retainedSession: false, reasoningContinuity: false, evidence: "observed" };
  const next = { ...checkpoint, id: "b", action: "transfer", observed: pair, handoff: "released" };
  const h = jobHistory([pending, checkpoint, next, { ...close, mixed: true }]);
  assert.equal(h.estimate(query), undefined);
  assert.equal(h.estimate({ ...query, ...alternate }).accepted, 1);
  assert.equal(h.model({ ...query, ...alternate }), undefined);
  assert.equal(h.jobs[0].checkpoints.length, 2);
  assert.equal(h.jobs[0].start.task, "edit");
  assert.throws(() => jobHistory([pending, next, checkpoint]));
  assert.throws(() => jobHistory([pending, close, next]));
  assert.throws(() => jobHistory([start, { ...close, id: start.id }]));
});

test("unsafe or interrupted capture cannot leak input, corrupt history or silently discard holds", t => {
  const dir = home(t);
  const file = join(dir, "jobs-v1.json");
  assert.equal(jobHistory().held(query), false);
  assert.deepEqual(readdirSync(dir), []);
  chmodSync(dir, 0o755);
  assert.throws(() => mergeJob(start));
  chmodSync(dir, 0o700);
  assert.deepEqual(readdirSync(dir), []);
  mergeJob(start);
  for (const event of [{ ...close, prompt: "secret" }, { ...close, job: "../secret" },
    { ...close, charges: [{ ...weekly, amount: 1, account: "secret" }] },
    { ...start, requested: { ...pair, model: "provider/../secret" } }]) {
    const r = spawnSync(process.execPath, [cli, "job"], { input: JSON.stringify(event),
      env: { RAILYARD_ROUTING_HOME: dir }, encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.doesNotMatch(r.stderr + r.stdout, /secret|prompt|account/);
  }
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const prior = readFileSync(file, "utf8");
  assert.doesNotMatch(prior, /prompt|secret|account|diagnostic|brief/);
  const interrupt = "import fs from 'node:fs';import {syncBuiltinESMExports} from 'node:module';" +
    "fs.renameSync=()=>{throw Error()};syncBuiltinESMExports()";
  const r = spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(interrupt), cli, "job"],
    { input: JSON.stringify(close), env: { RAILYARD_ROUTING_HOME: dir } });
  assert.equal(r.status, 1);
  assert.equal(readFileSync(file, "utf8"), prior);
  assert.equal(jobHistory().estimate(query).accepted, 0);
  assert.ok(!readdirSync(dir).some(n => n.startsWith("jobs-v1.json.")));
  for (const malformed of ["{", '{"version":1}', '{"version":1,"events":[{}]}']) {
    writeFileSync(file, malformed);
    assert.equal(jobHistory().estimate(query), undefined);
    assert.equal(jobHistory().held(query), true);
    assert.throws(() => mergeJob(close));
    assert.equal(readFileSync(file, "utf8"), malformed);
  }
  rmSync(file);
  symlinkSync(join(dir, "elsewhere"), file);
  assert.throws(() => mergeJob(start));
  assert.equal(jobHistory().unavailable, true);
  assert.ok(!readdirSync(dir).includes("elsewhere"));
});
