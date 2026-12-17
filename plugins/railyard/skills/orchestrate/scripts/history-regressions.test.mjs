// Keep history formation and a real native host selection on the same fixtures.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { selectNative } from "./native-selection.mjs";
import { jobHistory } from "./selection-data.mjs";

const astra = { route: "native", provider: "openai", model: "gpt-6.3-astra", effort: "medium" };
const neon = { ...astra, provider: "example", model: "neon" };
const deep = { ...astra, provider: "deepseek", model: "deepseek-flash" };
const predicted = { ...deep, effort: "high" };
const standard = { workload: "implementation", check: "suite-v1", harness: "codex", consequence: "visible" };
const start = { kind: "start", job: "j", id: "a", at: 1, policy: "B", probability: 1, requested: astra, ...standard };
const close = { kind: "close", job: "j", id: "b", at: 3, status: "accepted", mixed: false };
const defect = { kind: "followup", job: "j", id: "c", at: 4, defect: "serious" };
const cleared = { kind: "disposition", job: "j", id: "d", at: 5, finding: defect.id, independent: true };
const input = ({ model, provider, effort }) => ({
  version: 2, batch: "batch", client: "codex", models: [{ model, provider, levels: [effort] }],
  tasks: [{ id: "edit", outputs: ["code"], checks: [standard.check], dependencies: [], effects: [],
    scope: "local", data: "private", tools: [], endpoint: "local" }],
  access: [{ scope: "local", data: ["private"], tools: [] }],
});
const choose = (jobs, pair) => selectNative(input(pair), {
  now: 10, lookup: () => undefined, adaptive: { jobs, evidence: [{ id: "edit", consequence: "visible" }] },
}).decisions[0].action;

test("a serious escape holds the applied route even without a matching observation", () => {
  const events = [{ ...start, applied: neon, eligible: [astra, neon, deep] }, close, defect];
  const jobs = jobHistory(events);
  for (const pair of [astra, neon]) {
    assert.equal(choose(jobs, pair), "blocked");
    assert.equal(jobs.estimate({ ...standard, ...pair }), undefined);
    assert.equal(jobs.model({ ...standard, ...pair }), undefined);
    assert.equal(choose(jobHistory([...events, cleared]), pair), "assign");
  }
  assert.equal(choose(jobs, deep), "assign");
});

test("all effort aliases retain a serious hold but only initial observations inform quality", () => {
  for (const observed of [undefined, deep, predicted]) {
    const job = { ...start, requested: deep, predicted, observed };
    const jobs = jobHistory([job, close, defect]);
    for (const pair of [deep, predicted]) {
      const key = { ...standard, ...pair };
      assert.equal(jobs.held(key), true);
      assert.equal(jobs.model(key)?.count, observed === pair ? 1 : undefined);
      assert.equal(jobs.estimate(key)?.starts, observed === pair ? 1 : undefined);
    }
    assert.equal(choose(jobs, deep), "blocked");
    assert.equal(choose(jobHistory([job, close, defect, cleared]), deep), "assign");
  }
});

test("checkpoints preserve applicable aliases through independent disposition", () => {
  const checkpoint = { kind: "checkpoint", job: "j", id: "e", at: 2, action: "transfer",
    requested: deep, applied: neon, predicted: { ...astra, effort: "high" }, observed: predicted };
  const jobs = jobHistory([start, checkpoint, { ...close, mixed: true }, defect]);
  for (const pair of [astra, neon, deep, predicted, checkpoint.predicted]) {
    assert.equal(jobs.held({ ...standard, ...pair }), true);
    assert.equal(jobs.estimate({ ...standard, ...pair }), undefined);
  }
});

test("a previous review tag describes measured cost without reducing the next path estimate", () => {
  const window = { provider: "openai", ocxPool: "pool", allowance: "shared", window: "weekly" };
  const charges = [{ ...window, part: "implementation", amount: 2 },
    { ...window, part: "review", amount: 3, commitment: "old-review" }];
  const jobs = jobHistory([{ ...start, observed: astra }, { ...close, charges }]);
  for (const task of ["first", "second"]) {
    const path = jobs.estimate({ ...standard, ...astra, task });
    assert.equal(path.charges.reduce((total, row) => total + row.amount, 0), 5);
    assert.equal(path.charges.find(c => c.commitment === "old-review").amount, 3);
  }
});

function noUid(t) {
  const root = mkdtempSync(join(tmpdir(), "history-uid-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "routing");
  const env = { PATH: "", HOME: root, RAILYARD_ROUTING_HOME: home, RAILYARD_CODEX_NATIVE: "1" };
  const run = (file, operation, body) => spawnSync(process.execPath,
    ["--import", "data:text/javascript,process.getuid=undefined", join(import.meta.dirname, file), operation],
    { cwd: root, input: JSON.stringify(body), env, encoding: "utf8", timeout: 5000 });
  const binding = { provider: neon.provider, model: neon.model, allowance: "shared", ocxPool: "pool" };
  const route = (readings = []) => {
    const request = { ...input(neon), quota: { associations: [binding], readings } };
    const result = run("route.mjs", "select", request);
    assert.equal(result.status, 0, result.stderr);
    const response = JSON.parse(result.stdout);
    return response.decisions?.[0] ?? response;
  };
  return { root, home, run, route, binding };
}

test("missing UID support keeps repeated native selections usable with no history and no storage writes", t => {
  const { home, run, route, binding } = noUid(t);
  assert.equal(route().action, "assign");
  assert.equal(route().action, "assign");
  assert.equal(run("selection-data.mjs", "job", start).status, 1);
  assert.equal(existsSync(home), false);
  mkdirSync(home);
  assert.equal(route().action, "assign");
  assert.equal(route([{ ...binding, source: "ocx", observedAt: Math.floor(Date.now() / 1000),
    windows: { weekly: { remaining: 0 } } }]).action, "blocked");
  assert.equal(run("selection-data.mjs", "job", start).status, 1);
  assert.deepEqual(readdirSync(home), []);
});

test("missing UID support cannot dismiss existing or unreadable safety evidence", t => {
  const { home, route } = noUid(t);
  mkdirSync(home, { mode: 0o700 });
  for (const content of ["{", JSON.stringify({ version: 1, events: [{ ...start, applied: neon }, close, defect] })]) {
    writeFileSync(join(home, "jobs-v1.json"), content, { mode: 0o600 });
    assert.deepEqual(route(), { action: "blocked", reason: "job-history-unavailable" });
  }
});

test("missing UID support cannot overwrite or bypass an unverified quota cache", t => {
  const { home, route } = noUid(t);
  mkdirSync(home, { mode: 0o700 });
  writeFileSync(join(home, "windows.db"), "unverified", { mode: 0o600 });
  assert.equal(route().action, "blocked");
  assert.deepEqual(readdirSync(home), ["windows.db"]);
});
