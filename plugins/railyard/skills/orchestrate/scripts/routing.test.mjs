import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import { chmodSync, existsSync, cpSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { route as hostRoute, selectBatch } from "./route.mjs";
import { jobHistory } from "./selection-data.mjs";
import { guardDecision } from "./adaptive-guards.mjs";
import { retired } from "./adaptive-comparison.mjs";
import { routeKey } from "./bindings.mjs";
import { expandVerify } from "./select-packet.mjs";
import { pooledReading } from "./quota.mjs";

const helper = join(import.meta.dirname, "route.mjs");
const now = 1800000000;
const astra = "gpt-6.3-astra";
const models = [astra, "opus", "neon", "flash", "future"];
const levels = ["low", "medium", "high", "xhigh"];
const unit = (id, output = "code") => ({
  id, outputs: [output], checks: ["evidence"], dependencies: [], effects: [], tools: ["repo"], data: "private", endpoint: "local", scope: "project",
});
function request(tasks = [unit("one")], slugs = models) {
  return {
    client: "codex", batch: "batch", tasks, constraints: [],
    quota: { readers: [{ account: "a0", allowance: "pool" }] },
    host: {
      revision: "r1",
      sources: [{ name: "native", complete: true, revision: "r1",
        models: slugs.map(slug => ({ slug, enabled: true, levels })) }],
      routes: slugs.map((model, i) => ({
        model, source: "native", provider: i ? model : "openai", account: "a" + i, allowance: "pool",
        host: "local", tenant: "t", audience: "team", transport: "native", tool: "spawn_agent",
        mode: "explicit", proof: "guarantee", trust: "shared", tools: ["repo"],
        permission: "p", billing: "included", levels,
      })),
      grants: [{ permission: "p", tenant: "t", audience: "team", data: ["private", "public"],
        endpoints: ["local"], scope: "project", tools: ["repo"] }],
    },
  };
}

function home(t) {
  const dir = mkdtempSync(join(tmpdir(), "router-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// These routing fixtures describe already authorized work. Keep the synthetic
// host separate from the actual JSON CLI tested in select-packet.test.mjs.
function fixture(input) {
  const approvals = new Map();
  const constraints = input.constraints?.map(rule => {
    const { id, engine, pin, review } = rule;
    if (!engine && !pin) return rule;
    const ref = "requirement";
    const task = input.tasks.find(t => t.id === id);
    approvals.set(id, { id, ref, pin, engine, review, batch: input.batch, scope: task?.scope,
      outputs: task?.outputs, revision: input.host?.revision, expiresAt: now + 86400, revoked: false,
      origin: pin?.originalUser ? "user" : "policy", allowRoleOverride: true });
    return { ...rule, source: { id, ref } };
  });
  return { input: { ...input, constraints }, approvals, resolveChoice: ({ id }) => approvals.get(id) ?? null };
}

function invoke(input, command = "select", { dir, time = now, file = helper, meter, path = "", args = [] } = {}) {
  const scratch = !dir && mkdtempSync(join(tmpdir(), "router-state-"));
  let run;
  try {
    let argv = [file, command, ...args];
    if (file === helper && command === "select" && Array.isArray(input?.constraints) &&
        input.constraints.some(rule => rule?.pin || rule?.engine)) {
      const prepared = fixture(input);
      input = prepared.input;
      if (input.constraints.some(({ pin }) => pin?.originalUser || pin?.program || pin?.effort === "persistent")) {
        argv = ["--input-type=module", "--eval", `
          import { route } from ${JSON.stringify("file://" + helper)};
          import { readFileSync } from "node:fs";
          const approvals = new Map(${JSON.stringify([...prepared.approvals])});
          console.log(JSON.stringify(await route(JSON.parse(readFileSync(0)), "select",
            { resolveChoice: ({ id }) => approvals.get(id) ?? null })));
        `];
      }
    }
    run = spawnSync(process.execPath, ["--import", "data:text/javascript,Date.now=()=>" + time * 1000, ...argv], {
      input: JSON.stringify(input), encoding: "utf8", timeout: 5000, cwd: dir,
      env: { PATH: path, HOME: dir ?? tmpdir(),
        RAILYARD_ROUTING_HOME: dir ?? (scratch || ""), RAILYARD_OCX_READER: meter },
    });
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stdout + run.stderr, /private@example/);
  return JSON.parse(run.stdout);
}

test("local discovery joins host and cache rows without a CLI or alias votes", t => {
  const dir = home(t);
  mkdirSync(join(dir, ".codex"));
  const input = request();
  for (const [name, file] of [["codex", "models_cache.json"], ["ocx", "opencodex-catalog.json"]]) {
    const { slug } = input.host.sources[0].models.shift();
    const row = input.host.routes.find(r => r.model === slug);
    row.source = name;
    const source = { name, complete: true, revision: "r1", cache: name };
    if (name === "ocx") {
      const provider = "anthropic", ocxPool = "gateway";
      Object.assign(source, { provider, ocxPool });
      Object.assign(row, { model: provider + "/" + slug, provider, ocxPool, account: undefined, tenant: undefined, permission: "pool" });
      input.host.grants.push({ ...input.host.grants[0], tenant: undefined, provider, ocxPool, permission: "pool" });
    }
    input.host.sources.push(source);
    writeFileSync(join(dir, ".codex", file), JSON.stringify({ models: [
      { slug: row.model, visibility: "list", supported_reasoning_levels: levels.map(effort => ({ effort })) },
    ] }));
  }
  input.host.routes.push({ ...input.host.routes[0], label: "private@example" });
  const result = invoke(input, "select", { dir });
  assert.equal(result.decisions[0].qualified, 5);
  input.constraints = [{ id: "one", pin: { model: astra } }];
  assert.equal(invoke(input, "select", { dir }).decisions[0].action, "blocked");
});

test("a program-only pin cannot launch from a cached catalog", t => {
  const input = investigation();
  const dir = home(t);
  mkdirSync(join(dir, ".codex"));
  const [source] = input.host.sources;
  delete source.runtime;
  source.cache = "codex";
  writeFileSync(join(dir, ".codex", "models_cache.json"), JSON.stringify({ models: [
    { slug: "new-model", visibility: "list", supported_reasoning_levels: [{ effort: "medium" }] },
  ] }));
  assert.equal(one(input, { dir }).reason, "catalog-unconfirmed");
  delete input.constraints;
  assert.equal(one(input, { dir }).action, "assign");
});

test("no task can name candidates or supply permissions, and gaps require one metadata pass", () => {
  const input = request();
  for (const field of ["eligible", "grants", "effort", "capacity", "routes"]) {
    assert.equal(invoke({ ...input, tasks: [{ ...unit("one"), [field]: [] }] }).reason, "invalid-request");
  }
  input.host.sources[0].complete = false;
  assert.equal(invoke(input).action, "metadata");
  input.host.checked = true;
  assert.equal(invoke(input).decisions[0].action, "blocked");
  input.host.sources[0].complete = true;
  input.host.sources[0].models.push({ slug: astra, enabled: false, levels });
  assert.equal(invoke(input).decisions[0].qualified, 4);
});

test("permission, trust, destination, tools and public-only limits are per route", () => {
  const input = request();
  const [a,b,c,d] = input.host.routes;
  a.tenant = "other";
  b.tools = [];
  c.trust = "opaque";
  Object.assign(d, { transport: "cli", tool: "opencode", publicOnly: true });
  assert.equal(invoke(input).decisions[0].qualified, 1);
  input.tasks[0].data = "public";
  assert.equal(invoke(input).decisions[0].qualified, 2);
});

const one = (input, options) => {
  const result = invoke(input, "select", options);
  return result.decisions?.[0] ?? result;
};
const recovery = ({ client, host: { revision, routes }, quota }) => ({ client, host: { revision, routes }, quota });
const failed = (id, conflict) => ({ id, check: "evidence", status: "failed", conflict });
const window = (remaining, hours = 1) => ({ remaining, reset: now + hours * 3600 });
const reading = (windows, account = "a0", observedAt = now) => ({
  account, allowance: "pool", observedAt, source: "meter", windows,
});

test("the unit hash spreads equivalent allowances independently of ordering or native aliases", () => {
  const input = request(Array.from({ length: 50 }, (_, i) => unit("item" + i, "integration")));
  for (const r of input.host.routes.slice(1)) Object.assign(r, { tool: "claude", transport: "cli" });
  const first = invoke(input).decisions;
  input.host.routes.push(...Array(20).fill(input.host.routes[0]));
  input.host.routes.reverse();
  input.tasks.reverse();
  assert.deepEqual(invoke(input).decisions, first);
  for (const model of models) assert.equal(first.filter(d => d.model === model && d.effort === "low").length, 10);
});

test("binding exclusions outlast ordinary pressure and missing telemetry stays neutral", () => {
  const input = request(undefined, [astra]);
  for (const snapshot of [reading({ weekly: window(2) }), reading({ weekly: window(95), short: { remaining: 0 } }),
    reading({ weekly: window(0, 0) }, "a0", now - 301), reading({ unavailable: true }),
    reading({ monthly: {} }), reading({ paused: true })]) {
    input.quota.readings = [snapshot];
    assert.equal(one(input).action, "blocked");
  }
  for (const snapshot of [reading({ weekly: window(2) }, "a0", now - 300), reading({ weekly: null }),
    reading({ weekly: window(0) }, "a1"), reading({ weekly: window(2, 0) })]) {
    input.quota.readings = [snapshot];
    assert.equal(one(input).action, "assign");
  }
  input.host.routes[0].provider = "gemini";
  input.quota.readings = [reading({ weekly: window(90), "5h": window(0) })];
  assert.equal(one(input).action, "blocked");
});

test("a metered grant is an exclusive shared retry-inclusive envelope", () => {
  const input = request([unit("a"), unit("b")], [astra]);
  Object.assign(input.host.routes[0], { billing: "metered", budget: "wallet", maximum: 6 });
  const budget = { id: "wallet", exclusive: true, limit: 10, committed: 2, reserved: 2 };
  for (const limits of [undefined, { ...budget, exclusive: false }, { ...budget, limit: 9 }, { ...budget, reserved: null }]) {
    input.budgets = limits ? [limits] : [];
    assert.equal(one(input).action, "blocked");
  }
  input.budgets = [budget];
  assert.deepEqual(invoke(input).decisions.map(d => d.action), ["assign", "blocked"]);
});

test("retained bindings protect the budget until release and credit only the matching reservation", () => {
  const input = request([unit("edit"), unit("extra", "tests")], [astra]);
  Object.assign(input.host.routes[0], { billing: "metered", budget: "cap", maximum: 5 });
  const budget = { id: "cap", limit: 5, reserved: 0, committed: 0, exclusive: true };
  input.budgets = [budget];
  const { route, effort, model, provider } = one(input);
  const owner = { worker: "live", route, effort, verified: true };
  input.constraints = [{ id: "edit", owner, pin: { effort: "high" } }];
  const actions = () => invoke(input).decisions.map(d => d.action);
  assert.deepEqual(actions(), ["blocked", "blocked"]);
  delete input.constraints[0].pin;
  budget.reserved = 5;
  budget.reservations = [{ ids: ["edit"], worker: owner.worker, model, provider, effort, amount: 5 }];
  assert.deepEqual(actions(), ["retain", "blocked"]);
  assert.equal(one(input).reserve, 0);
  budget.reservations[0].provider = "other";
  assert.deepEqual(actions(), ["blocked", "blocked"]);
});

test("bound receipts and retained workers match the effective serving effort", () => {
  const input = request(undefined, ["deepseek-flash"]);
  input.host.routes[0].provider = "deepseek";
  const decision = one(input);
  const { model, route, revision, expectedEffort: effort } = decision;
  assert.deepEqual([decision.args.reasoning_effort, effort], ["medium", "high"]);
  const worker = "worker";
  const receipt = { id: "one", origin: "runtime", model, worker, route, effort };
  const verify = () => invoke({ decision, revision, worker, receipt }, "verify").reason;
  assert.equal(verify(), "runtime-unverified");
  receipt.effort = "medium";
  assert.equal(verify(), "reconnect-by-id");
  input.constraints = [{ id: "one", owner: { worker, route, verified: true, effort } }];
  assert.equal(one(input).step, "continue");
});

test("a bound CLI observes its own history hold", () => {
  const input = request([{ ...unit("edit"), checks: ["suite-v1"] }], [astra]);
  Object.assign(input.host.routes[0], { transport: "cli", tool: "claude" });
  const jobs = { held: q => q.route === "cli", estimate: () => {}, jobs: [] };
  const snapshot = { mode: () => "balanced", windows: () => ({}) };
  const choose = () => selectBatch(input, { snapshot, adaptive: { jobs } }).decisions[0];
  assert.equal(choose().action, "blocked");
  jobs.held = () => false;
  assert.equal(choose().tool, "claude");
});

test("a verified snapshot is private and reused locally without polling", t => {
  const dir = home(t);
  const input = request(undefined, [astra]);
  input.quota.readings = [reading({ weekly: window(15) })];
  assert.equal(one(input, { dir }).action, "blocked");
  delete input.quota.readings;
  assert.equal(one(input, { dir, time: now + 299 }).action, "blocked");
  assert.equal(one(input, { dir, time: now + 300 }).action, "assign");
});

test("resets trigger leased checks, not permission, and only newer refills clear each window", t => {
  const dir = home(t);
  const input = request(undefined, [astra]);
  const at = (seconds, windows) => {
    input.quota.readings = windows ? [reading(windows, "a0", now + seconds)] : [];
    return invoke(input, "select", { dir, time: now + seconds });
  };
  const check = seconds => invoke(recovery(input), "due", { dir, time: now + seconds });
  const weekly = window(0, 96);
  assert.equal(at(0, { weekly, "5h": window(0, 2) }).next, now + 7200);
  input.quota.readings = [];
  assert.equal(check(7199).due.length, 0);
  assert.equal(check(7201).due.length, 1);
  assert.equal(check(7201).due.length, 0);
  assert.equal(at(7202).decisions[0].action, "blocked");
  assert.equal(at(7203, { "5h": window(95, 4) }).next, now + 43200);
  assert.equal(at(7204, { weekly: window(70, 96) }).decisions[0].action, "assign");
  input.quota.readings = [reading({ weekly })];
  assert.equal(one(input, { dir, time: now + 7205 }).action, "assign");
  assert.equal(at(7300, { weekly: { remaining: 0 } }).next, now + 50500);
  assert.equal(at(7400, { weekly: window(0, 3) }).next, now + 10800);
  assert.equal(check(10900).due.length, 1);
  assert.equal(at(10901, { weekly: window(0, 3) }).next, now + 10901 + 43200);
});

function publication() {
  const input = request([unit("p", "publish")], [astra]);
  input.tasks[0].endpoint = "external";
  input.host.grants[0].endpoints.push("external");
  input.host.grants[0].publication = true;
  return input;
}

test("publication cannot inherit higher effort", () => {
  const input = publication();
  const r = input.host.routes[0];
  assert.equal(one(input).args.fork_turns, "none");
  Object.assign(r, { mode: "inherit", original: true, inherited: "high" });
  assert.equal(one(input).action, "blocked");
  r.inherited = "low";
  const action = one(input);
  assert.deepEqual(action.args, { fork_turns: "all" });
  assert.equal(action.effort, "low");
  input.results = [failed(input.tasks[0].id, "semantic")];
  assert.equal(one(input).action, "blocked");
  r.inherited = "high";
  assert.equal(one(input).effort, "high");
  delete input.results;
  input.constraints = [{ id: "p", owner: { worker: "w", route: action.route, effort: "high", verified: true } }];
  const retained = one(input);
  assert.equal(retained.action, "retain");
  assert.equal(retained.step, "direct");
  input.constraints[0].pin = { effort: "low" };
  assert.equal(one(input).action, "blocked");
});

test("receipt verification binds the native ID, assignment, revision and applied settings", () => {
  const input = request(undefined, [astra]);
  const decision = one(input);
  assert.deepEqual(decision.args, { model: astra, reasoning_effort: "medium", fork_turns: "none" });
  const receipt = { origin: "runtime", worker: "w", id: "one", model: astra, effort: "medium", route: decision.route };
  const check = fields => invoke({ decision, revision: "r1", worker: "w", receipt: { ...receipt, ...fields } }, "verify");
  assert.equal(check({}).reason, "runtime-unverified");
  for (const fields of [{ origin: "echo" }, { worker: "x" }, { model: "other" }, { effort: "high" }, { id: "x" }]) {
    assert.equal(check(fields).reason, "reconnect-by-id");
  }
});

test("fallback needs proof of no start and respects locks", () => {
  const input = request();
  const prior = one(input);
  input.constraints = [{ id: "one", attempts: [{ route: prior.route, outcome: "not-started" }] }];
  const after = one(input);
  assert.notEqual(after.route, prior.route);
  assert.equal(after.fallback, true);
  input.constraints[0].pin = { model: prior.model };
  assert.equal(one(input).action, "blocked");
  for (const outcome of ["unknown", "refusal", "withdrawn", "possible-effects", "checkpoint-released"]) {
    input.constraints[0].attempts[0].outcome = outcome;
    assert.equal(one(input).action, "blocked");
  }
});

test("same-client CLI routes cannot take assignments, retries or retained work", () => {
  for (const [client, tool, native] of [["codex", "codex", "spawn_agent"], ["claude", "claude", "Agent"],
    ["antigravity", "agy", "swarm"]]) {
    const input = request(undefined, [astra]);
    const { host } = input;
    input.client = client;
    host.authorizedSwarm = true;
    const [r] = host.routes;
    Object.assign(r, { tool: native, mode: "fixed", levels: ["medium"], engine: "locked" });
    const shell = { ...r, tool, transport: "cli", host: "remote", costMicros: 0 };
    host.routes.push(shell);
    input.constraints = [{ id: "one", pin: { model: astra }, engine: "locked" }];
    const decision = one(input);
    assert.equal(decision.tool, native);
    assert.equal(decision.qualified, 1);
    input.constraints[0].attempts = [{ route: decision.route, outcome: "not-started" }];
    assert.equal(one(input).reason, "attempted,same-client-cli");
    delete input.constraints[0].attempts;
    host.routes = [shell];
    const owner = { worker: "w", verified: true, effort: "medium", route: routeHash(shell) };
    input.constraints[0].owner = owner;
    assert.equal(one(input).reason, "same-client-cli");
    input.tasks[0] = { ...unit("one", "publish"), endpoint: "external" };
    shell.original = true;
    Object.assign(host.grants[0], { endpoints: ["external"], publication: true });
    assert.equal(one(input).reason, "same-client-cli");
    delete input.constraints[0].owner;
    input.tasks[0] = unit("one", "finding");
    Object.assign(shell, { host: "local", mode: "explicit", levels, independent: true });
    host.grants[0].endpoints = ["local"];
    assert.equal(one(input).reason, "same-client-cli");
  }
});

test("CE needs the actual launcher and keeps the lock on authorized cross-client routes", () => {
  const input = request(undefined, [astra]);
  const { host } = input;
  const [r] = host.routes;
  Object.assign(r, { transport: "ce", tool: "ce-work", engine: "locked" });
  input.constraints = [{ id: "one", engine: "locked" }];
  assert.equal(one(input).reason, "unverified-ce-launcher");
  Object.assign(r, { transport: "cli", tool: "codex" });
  assert.equal(one(input).reason, "same-client-cli");
  input.client = "claude";
  assert.equal(one(input).tool, "codex");
  r.engine = "other";
  assert.equal(one(input).reason, "role-or-pin");
});

test("rank exact fit before pressure, then compare known costs without penalizing missing meters", () => {
  const input = request([unit("one", "check")], [astra, "other"]);
  const [a, b] = input.host.routes;
  b.mode = "fixed";
  b.levels = ["medium"];
  input.quota.readings = [reading({ weekly: window(40) })];
  assert.equal(one(input).model, astra);
  a.levels = [];
  assert.equal(invoke(input).action, "metadata");
  input.host.checked = true;
  assert.equal(one(input).effort, "medium");
  a.levels = levels;
  b.levels = ["low"];
  assert.equal(one(input).model, "other");
  input.quota.readings = [];
  const winner = one(input).model;
  input.quota.readings = [reading({ weekly: window(90) }, winner === astra ? "a1" : "a0")];
  assert.equal(one(input).model, winner);
  a.costMicros = 2;
  b.costMicros = 1;
  assert.equal(one(input).model, "other");
  a.costMicros = 0;
  assert.equal(one(input).model, astra);
});

test("publication requires shared trust, an explicit grant and a valid receipt", () => {
  const input = publication();
  const [r] = input.host.routes;
  Object.assign(r, { trust: "plaintext", transportVerified: true });
  input.host.grants[0].crossProvider = true;
  assert.equal(one(input).reason, "publication-authority");
  Object.assign(r, { trust: "shared", original: true });
  delete input.host.grants[0].publication;
  assert.equal(one(input).reason, "publication-authority");
  const invalid = { decision: { action: "assign" }, worker: "w", receipt: { origin: "runtime", worker: "w" } };
  assert.equal(invoke(invalid, "verify").reason, "reconnect-by-id");
});

test("the leased timer leaves an unavailable reader due and releases its claim on a failed reading", t => {
  const dir = home(t);
  const input = request(undefined, [astra]);
  input.quota.readings = [reading({ weekly: window(0) })];
  one(input, { dir });
  input.quota.readings = [];
  input.quota.readers = [];
  const at = now + 3600;
  assert.equal(invoke(recovery(input), "due", { dir, time: at }).missing, 1);
  input.quota.readers.push({ account: "a0", allowance: "pool" });
  assert.equal(invoke(recovery(input), "due", { dir, time: at }).due.length, 1);
  assert.equal(invoke(recovery(input), "due", { dir, time: at + 1 }).next, at + 43200);
  assert.equal(one(input, { dir, time: at + 1 }).reason, "exhausted");
});

test("a fresh meter cannot erase a manual pause or an unresolved limit", t => {
  const dir = home(t);
  const input = request(undefined, [astra]);
  input.quota.readings = [reading({ paused: true, weekly: window(0) })];
  one(input, { dir });
  input.quota.readings = [reading({ weekly: window(80) }, "a0", now + 1)];
  assert.equal(one(input, { dir, time: now + 1 }).action, "blocked");
});

test("role locks, independent review, engine constraints and safe owner switches survive every phase", () => {
  const input = request(["plan", "architecture", "finding", "adversarial-finding"].map(op => unit(op, op)));
  input.host.routes[0].independent = true;
  input.host.routes[0].costMicros = 10;
  for (const r of input.host.routes.slice(1)) r.costMicros = 0;
  for (const d of invoke(input).decisions) {
    assert.deepEqual([d.model, d.effort], [astra, d.ids[0] === "finding" ? "medium" : "high"]);
  }
  input.host.routes[0].independent = false;
  assert.equal(one(input).action, "blocked");
  input.tasks = [unit("one")];
  input.constraints = [{ id: "one", engine: "bound" }];
  assert.equal(one(input).action, "blocked");
  input.host.routes[0].engine = "bound";
  const selection = one(input);
  const owner = { worker: "w", route: selection.route, effort: "high", verified: true };
  input.constraints[0].owner = owner;
  assert.equal(one(input).action, "blocked");
  owner.switchable = true;
  assert.equal(one(input).step, "switch");
  owner.effort = "medium";
  assert.equal(one(input).step, "continue");
});

test("the earlier six launches and placement results remain separate observations", () => {
  const requests = Array.from({ length: 6 }, () => ({
    task: "implementation", independent: true, checkable: true, complex: true,
    eligible: ["openai"], capacity: [], observedAt: now,
  }));
  const legacy = { file: join(import.meta.dirname, "quota.mjs") };
  for (const req of requests) assert.equal(invoke(req, "place", legacy).action, "retain");
  const observed = { retain: 4, missingModule: 2 };
  const modes = ["explicit", "explicit", "explicit", "inherit", "inherit", "inherit"];
  assert.equal(modes.length, observed.retain + observed.missingModule);
  for (const mode of modes) {
    const input = request(undefined, [astra]);
    input.results = [failed("one", "dependency")];
    Object.assign(input.host.routes[0], { mode, inherited: "high" });
    const args = one(input).args;
    assert.equal(args.fork_turns === "all" ? input.host.routes[0].inherited : args.reasoning_effort, "high");
  }
});

function routeHash(surface, ...access) {
  const identity = [surface.provider, surface.account, surface.host, surface.ocxPool ?? surface.tenant, surface.audience,
    surface.transport, surface.model, surface.tool, surface.mode, [...surface.tools].sort(), ...access, surface.permission, surface.engine ?? null];
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

function recordingHost(client, tasks, slugs = models) {
  const input = request(tasks, slugs);
  input.client = client;
  for (const r of input.host.routes) {
    if (client === "claude") r.tool = "Agent";
    r.independent = true;
  }
  const calls = [];
  function dispatch(decision) {
    assert.equal(decision.action, "assign");
    const { tool, args, ids: [id] } = decision;
    const worker = "w" + calls.length;
    calls.push({ tool, args, id });
    const inherited = args.fork_turns === "all";
    const binding = decision.binding;
    const matches = input.host.routes.filter(r => r.host === binding.host && r.account === binding.account &&
      r.provider === binding.provider && r.tenant === binding.tenant && r.audience === binding.audience &&
      r.permission === binding.permission && r.engine === binding.engine && r.transport === binding.transport &&
      r.mode === binding.mode && r.tool === tool && r.model === decision.model &&
      r.tools.length === binding.tools.length && r.tools.every(t => binding.tools.includes(t)) &&
      (inherited || r.model === args.model));
    assert.equal(matches.length, 1);
    const [surface] = matches;
    const route = routeHash(surface);
    const applied = inherited ? surface.inherited : client === "codex" ? args.reasoning_effort : args.effort;
    const receipt = { origin: "runtime", worker, id, model: surface.model, effort: applied, route };
    assert.equal(invoke({ decision, revision: "r1", worker, receipt }, "verify").reason, "runtime-unverified");
    assert.equal(tool, client === "codex" ? "spawn_agent" : "Agent");
    return [surface.model, applied];
  }
  return { input, calls, dispatch };
}

test("six delivery roles use separate task facts at the host boundary", () => {
  const tasks = [
    unit("a"), unit("b"), unit("c"), unit("d", "integration"),
    unit("e", "fact"), publication().tasks[0],
  ];
  const recorder = recordingHost("codex", tasks, [astra]);
  const { host } = recorder.input;
  recorder.input.results = [failed("a", "semantic")];
  host.routes.push({ ...host.routes[0], mode: "inherit", inherited: "low", original: true, permission: "external" });
  host.grants.push({ ...host.grants[0], endpoints: ["external"], permission: "external", publication: true });
  const calls = invoke(recorder.input).decisions.map(recorder.dispatch);
  assert.deepEqual(calls.map(([,effort]) => effort), ["high", "medium", "medium", "low", "low", "low"]);
  assert.equal(recorder.calls.length, 6);
});

test("workload matrix records verified host calls separately for open and pinned tasks", t => {
  const rows = [
    ["documentation", "medium"], ["fact", "low"], ["check", "low"], ["tests", "medium"],
    ["code", "medium"], ["repair", "high", "semantic"], ["integration", "low"],
    ["diagnosis", "high", "reasoning"], ["repair", "medium"], ["finding", "medium"], ["plan", "high"],
  ];
  const tasks = rows.map(([output], i) => unit("u" + String(i).padStart(2, "0"), output));
  const counts = {};
  for (const client of ["codex", "claude"]) {
    const recorder = recordingHost(client, tasks);
    recorder.input.results = rows.flatMap(([, , conflict], i) => conflict ? [failed(tasks[i].id, conflict)] : []);
    recorder.input.constraints = [{ id: "u04", pin: { model: astra } }];
    const { decisions } = invoke(recorder.input);
    assert.equal(decisions.length, rows.length);
    for (const [i, decision] of decisions.entries()) {
      const [model, effort] = recorder.dispatch(decision);
      assert.equal(effort, rows[i][1]);
      const locked = [4, 9, 10].includes(i);
      if (locked) assert.equal(model, astra);
      const key = [locked ? "pinned" : "open", rows[i][0], model, effort].join("/");
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  assert.ok(Object.keys(counts).some(k => k.startsWith("open/") && !k.includes(astra)));
  t.diagnostic(JSON.stringify(counts));
});

test("clean and upgraded packages resolve only their active helper, and reject stale requests", t => {
  for (const client of ["codex", "claude"]) {
    const dir = home(t);
    const input = request(undefined, [astra]);
    input.client = client;
    if (client === "claude") input.host.routes[0].tool = "Agent";
    const root = join(import.meta.dirname, "../../..");
    const { version } = JSON.parse(readFileSync(join(root, "." + client + "-plugin", "plugin.json")));
    const active = join(dir, version);
    const file = join(active, "skills/orchestrate/scripts/route.mjs");
    const before = join(dir, "0.31.0");
    for (const upgrade of [false, true]) {
      if (upgrade) {
        mkdirSync(before);
        rmSync(active, { recursive: true });
        rmSync(before, { recursive: true });
      }
      cpSync(root, active, { recursive: true });
      assert.equal(one(input, { dir, file }).action, "assign");
    }
    input.quota.readings = [reading({ weekly: { ...window(20), email: "private@example" } })];
    one(input, { dir, file });
    assert.ok(!readFileSync(join(dir, "windows.db")).includes("private@example"));
    rmSync(join(active, "skills/orchestrate/scripts/recovery.mjs"));
    const missing = spawnSync(process.execPath, [file], { input: JSON.stringify(input), cwd: dir });
    assert.notEqual(missing.status, 0);
    assert.equal(missing.stdout.length, 0);
  }
});

test("a verified service binding expands a complete host catalog without hand-picked routes", () => {
  const input = request();
  const binding = input.host.routes[0];
  delete binding.model;
  input.host.routes = [binding];
  input.host.sources[0].models = models.map(model => ({
    model, enabled: true, provider: "openai", supported_reasoning_levels: levels.map(effort => ({ effort })),
  }));
  input.host.sources[0].models.push({ model: "wrong-provider", provider: "another", enabled: true, levels });
  assert.equal(invoke(input).action, "metadata");
  input.host.checked = true;
  assert.equal(invoke(input).gaps, 1);
  assert.equal(one(input).qualified, 5);
  delete input.host.checked;
  binding.proof = "delegated";
  assert.equal(invoke(input).action, "metadata");
});

const gateway = { ocxPool: "gateway", provider: "openai", allowance: "pool" };
function pooled(input) {
  const { host } = input;
  const [source] = host.sources;
  const [route] = host.routes;
  const [grant] = host.grants;
  const { provider, ocxPool } = gateway;
  source.provider = provider;
  if (source.runtime) Object.assign(source.runtime, { account: undefined, ocxPool });
  Object.assign(route, { account: undefined, tenant: undefined, ocxPool });
  Object.assign(grant, { tenant: undefined, ocxPool, provider });
  input.quota.readers = [{ ...gateway, adapter: "ocx", until: now + 7200 }];
  return input;
}

const iso = seconds => new Date(seconds * 1000).toISOString();
const aggregate = (...windows) => ({
  schema: "ocx.quota-pool/1", providers: [{ provider: "openai", pooled: { windows } }],
});
const refill = at => aggregate({ id: "weekly", kind: "weekly", usedPercent: 20,
  observedAt: iso(at), resetsAt: iso(at + 60000) });
const exhausted = { ...gateway, source: "ocx", observedAt: now, windows: { weekly: window(0) } };

test("OCX cache entries cannot restore legacy direct account routes or subscription selectors", t => {
  const dir = home(t);
  mkdirSync(join(dir, ".codex"));
  const input = pooled(request(undefined, [astra]));
  const { host } = input;
  host.checked = true;
  const source = { name: "native", revision: "r1", complete: true, cache: "ocx", provider: "openai", ocxPool: gateway.ocxPool };
  host.sources = [source];
  const rows = [astra, "selector/" + astra].map(slug => ({
    slug, visibility: "list", supported_reasoning_levels: levels.map(effort => ({ effort })),
  }));
  writeFileSync(join(dir, ".codex", "opencodex-catalog.json"), JSON.stringify({ models: rows }));
  delete host.routes[0].model;
  assert.equal(one(input, { dir }).qualified, 1);
  assert.equal(one(input, { dir }).model, astra);
  for (const ocxPool of [undefined, "wrong"]) {
    host.sources = [{ ...source, ocxPool }];
    assert.equal(one(input, { dir }).action, "blocked");
  }
  host.sources = [source];
  const legacy = request(undefined, [astra]).host;
  host.routes = legacy.routes;
  host.grants = legacy.grants;
  assert.equal(one(input, { dir }).action, "blocked");
});

test("OCX filters the live listing before display and binds each routed slug to its provider", () => {
  const file = join(import.meta.dirname, "catalog.mjs");
  const live = provider => invoke([
    { provider: "openai", native: true, id: "member/model", namespaced: "member/model", disabled: false },
    { provider: "openai", native: true, id: "hidden", namespaced: "hidden", disabled: true },
    { provider: "openai", native: false, id: "alias", namespaced: "alias", disabled: false },
    { provider: "openai", native: true, id: "model", namespaced: "model", disabled: false, reasoningEfforts: levels,
      available_access_programs: { cyber: ["daybreak_blue", "other"], daybreak_availability: "available" } },
    { provider: "openai", native: true, id: "plain", namespaced: "plain", disabled: false, reasoningEfforts: levels },
    { provider: "future", id: "raw/name", namespaced: "future/raw-name", disabled: false, reasoningEfforts: levels,
      available_access_programs: { cyber: ["daybreak_blue"] } },
    { provider: "future", id: "wrong", namespaced: "member/wrong", disabled: false },
    { provider: "future", id: "off", namespaced: "future/off", disabled: true },
    { provider: "future", id: "nested", namespaced: "future/member/nested", disabled: false },
  ], "ocx", { file, args: [provider] }).models;
  assert.deepEqual(live("openai"), [{ provider: "openai", slug: "model", enabled: true, levels, programs: ["daybreak_blue"] },
    { provider: "openai", slug: "plain", enabled: true, levels }]);
  assert.deepEqual(live("future"), [{ provider: "future", slug: "future/raw-name", enabled: true, levels }]);
  for (const [provider, model] of [["openai", "member/model"], ["openai", "openai/model"],
    ["future", "raw"], ["future", "member/raw"], ["future", "future/member/raw"]]) {
    const input = pooled(request(undefined, [model]));
    input.host.checked = true;
    input.host.grants[0].provider = input.host.routes[0].provider = input.host.sources[0].provider = provider;
    assert.equal(one(input).action, "blocked");
  }
});

test("OCX demand and a newly observed zero survive a binding refresh", t => {
  const dir = home(t);
  const prior = process.env.RAILYARD_ROUTING_HOME;
  process.env.RAILYARD_ROUTING_HOME = dir;
  t.after(() => {
    if (prior === undefined) delete process.env.RAILYARD_ROUTING_HOME;
    else process.env.RAILYARD_ROUTING_HOME = prior;
  });
  const input = pooled(request([unit("a"), unit("b", "tests")], [astra]));
  input.quota.readings = [{ ...exhausted, windows: { weekly: window(80) } }];
  const selection = selectBatch(input, { now, lookup: () => ({ demand: { weekly: 45 } }) });
  assert.deepEqual(selection.decisions.map(d => d.action), ["assign", "blocked"]);
  input.host.sources[0].models.push({ slug: "gap", enabled: true, levels });
  input.quota.readings = [exhausted];
  assert.equal(one(input, { dir }).action, "metadata");
  input.host.checked = true;
  delete input.quota.readings;
  assert.equal(one(input, { dir }).action, "blocked");
});

test("finish mode holds optional work across clients and reserve protects the pool from fan-out", () => {
  const tasks = [unit("a"), unit("b", "tests")];
  const bound = pooled(request(tasks, [astra]));
  const listing = { client: "codex", batch: "b", tasks, models: [{ model: astra, levels }],
    quota: { associations: [{ ...gateway, model: astra }] },
    access: [{ scope: "project", data: ["private"], tools: ["repo"] }] };
  for (const input of [bound, listing]) {
    const check = remaining => {
      input.quota.readings = [{ ...exhausted, windows: { weekly: window(remaining) } }];
      return invoke(input).decisions.map(d => d.action);
    };
    assert.deepEqual(check(5), ["blocked", "blocked"]);
    assert.deepEqual(check(20), ["assign", "blocked"]);
    assert.deepEqual(check(80), ["assign", "assign"]);
  }
});

test("one logical allowance per provider survives repeated model names and aliases", () => {
  const input = pooled(request(undefined, ["same"]));
  const { host } = input;
  const [source] = host.sources;
  const [row] = source.models;
  const [route] = host.routes;
  const [grant] = host.grants;
  for (const provider of ["anthropic", "cursor", "antigravity", "future"]) {
    const model = provider + "/same";
    source.models.push({ ...row, provider, slug: model });
    host.routes.push({ ...route, provider, model, permission: provider });
    host.grants.push({ ...grant, provider, permission: provider });
  }
  host.routes.push({ ...route, label: "alias" });
  assert.equal(one(input).qualified, 5);
  input.quota.readings = [exhausted];
  assert.equal(one(input).qualified, 4);
  input.constraints = [{ id: "one", pin: { provider: "openai" } }];
  assert.equal(one(input).action, "blocked");
  input.constraints[0].pin.provider = "cursor";
  assert.equal(one(input).action, "assign");
});

test("a fresh burst exhaustion supersedes prior headroom despite an older weekly window", t => {
  const input = pooled(request(undefined, [astra]));
  const dir = home(t);
  input.quota.readings = [{ ...exhausted, observedAt: now - 20, windows: { "5h": window(90) } }];
  assert.equal(one(input, { dir }).action, "assign");
  const meter = refill(now - 60);
  meter.providers[0].pooled.windows.push({ id: "5h", kind: "burst_5h", exhausted: true, observedAt: iso(now - 1) });
  const result = spawnSync(process.execPath, ["--import", "data:text/javascript,Date.now=()=>" + now * 1000,
    join(import.meta.dirname, "quota.mjs"), "reading", "openai"], { input: JSON.stringify(meter), encoding: "utf8" });
  input.quota.readings = [{ ...exhausted, observedAt: now - 60, windows: JSON.parse(result.stdout) }];
  assert.equal(one(input, { dir }).reason, "exhausted");
});

test("pool-wide holds survive missing evidence and clear only after aggregate recovery", t => {
  const dir = home(t);
  const input = pooled(request(undefined, [astra]));
  const { host } = input;
  input.quota.readings = [{ ...exhausted, windows: { availability: window(0) } }];
  assert.equal(invoke(input, "select", { dir }).next, now + 3600);
  const [reader] = input.quota.readers;
  input.quota.readers.push({ ...reader, ocxPool: "different" });
  assert.equal(invoke(input, "select", { dir }).missing, 1);
  input.quota.readers = [gateway];
  delete input.quota.readings;
  assert.deepEqual(invoke(recovery(input), "due", { dir, time: now + 3600 }).due, [["gateway", "openai", "pool"]]);
  input.quota.readings = [{ ...exhausted, observedAt: now + 3600, windows: { weekly: window(95, 2) } }];
  assert.equal(one(input, { dir, time: now + 3600 }).action, "blocked");
  input.quota.readings[0].windows.availability = { remaining: 1, reset: null };
  assert.equal(one(input, { dir, time: now + 3600 }).mode, "balanced");
});

test("a due background timer runs an authorized aggregate reader once, off the selection path", t => {
  const dir = home(t);
  const input = pooled(request(undefined, [astra]));
  input.quota.readings = [exhausted];
  const meter = join(dir, "meter");
  writeFileSync(meter, `#!/bin/sh
[ "$#" = 0 ] || exit 1
echo read >> counter
echo '${JSON.stringify(refill(now + 3600))}'
`, { mode: 0o700 });
  const options = { dir, meter, time: now + 3600 };
  const selection = invoke(input, "select", { dir, time: now });
  assert.equal(selection.decisions[0].action, "blocked");
  assert.equal(selection.next, now + 3600);
  assert.equal(selection.missing, 0);
  delete input.quota.readings;
  assert.equal(invoke(recovery(input), "watch", options).recovered, 1);
  assert.equal(one(input, options).action, "assign");
  assert.equal(readFileSync(join(dir, "counter"), "utf8"), "read\n");
});

test("one surface can have scoped grants, while conflicting proofs fail closed", () => {
  const recorder = recordingHost("codex", [unit("first"), { ...unit("second"), scope: "other" }], [astra]);
  const { input } = recorder;
  const { host } = input;
  const [surface] = host.routes;
  host.grants.push({ ...host.grants[0], scope: "other", permission: "other" });
  host.routes.push({ ...surface, permission: "other", engine: "second" });
  input.constraints = [{ id: "second", engine: "second" }];
  const { decisions } = invoke(input);
  assert.deepEqual(decisions.map(d => d.binding.permission), ["p", "other"]);
  decisions.forEach(recorder.dispatch);
  host.routes.push({ ...surface, trust: "opaque" });
  host.checked = true;
  assert.equal(one(input).action, "blocked");
});

test("unbound models stay visible after one discovery pass", () => {
  const input = request(undefined, [astra, "unbound"]);
  input.host.routes.pop();
  assert.equal(invoke(input).action, "metadata");
  input.host.checked = true;
  const result = invoke(input);
  assert.equal(result.gaps, 1);
  assert.equal(result.decisions[0].model, astra);
});

test("same slug on two different hosts dispatches to the chosen binding", () => {
  const recorder = recordingHost("codex", [unit("one")], [astra]);
  const [a] = recorder.input.host.routes;
  a.costMicros = 10;
  recorder.input.host.routes.push({ ...a, account: "a2", host: "two", costMicros: 1 });
  const decision = one(recorder.input);
  assert.equal(decision.binding.host, "two");
  assert.equal(decision.binding.account, "a2");
  recorder.dispatch(decision);
  recorder.input.host.routes[1] = { ...a, host: "two" };
  const chosen = one(recorder.input);
  recorder.input.host.routes.reverse();
  assert.deepEqual(one(recorder.input), chosen);
});

test("a concurrent writer cannot stall the group or erase a newly observed hold", t => {
  const dir = home(t);
  const input = request(undefined, [astra, "other"]);
  input.quota.readings = [reading({ weekly: window(0) })];
  assert.equal(one(input, { dir }).model, "other");
  const db = new DatabaseSync(join(dir, "windows.db"));
  try {
    db.exec("BEGIN IMMEDIATE");
    input.quota.readings = [reading({ weekly: window(0) }, "a1")];
    const result = invoke(input, "select", { dir });
    assert.equal(result.decisions[0].action, "blocked");
    assert.equal(result.retryReadings, true);
  } finally {
    db.close();
  }
  assert.equal(invoke(input, "select", { dir }).cached, true);
  delete input.quota.readings;
  assert.equal(one(input, { dir }).action, "blocked");
});

test("a read-only quota cache still applies fresh readings and stored holds", {
  skip: process.platform === "win32" || process.getuid?.() === 0,
}, t => {
  const dir = home(t);
  const input = request(undefined, [astra, "other"]);
  input.quota.readings = [reading({ weekly: window(0) })];
  assert.equal(one(input, { dir }).model, "other");
  chmodSync(join(dir, "windows.db"), 0o400);
  input.quota.readings = [reading({ weekly: window(0) }, "a1")];
  const result = invoke(input, "select", { dir });
  assert.equal(result.decisions[0].action, "blocked");
  assert.equal(result.retryReadings, true);
  assert.equal(result.cached, false);
  delete input.quota.readings;
  assert.equal(one(input, { dir }).model, "other");
});

test("confirmed zero survives malformed meter dates and missing short-window duration", t => {
  const openai = aggregate({ id: "short", kind: "custom", usedPercent: 100, observedAt: iso(now) });
  const gemini = { status: "SUCCESS", command: { name: "usage", data: { groups: [
    { name: "Gemini Models", buckets: [{ window: "5h", remaining_fraction: 0, reset_time: "2030-01-01T00:00:00+01:00" }] },
  ] } } };
  for (const [provider, value, key] of [["openai", openai, "short"], ["gemini", gemini, "5h"]]) {
    const meter = spawnSync(process.execPath, ["--import", "data:text/javascript,Date.now=()=>" + now * 1000,
      join(import.meta.dirname, "quota.mjs"), "reading", provider], { input: JSON.stringify(value), encoding: "utf8" });
    const windows = JSON.parse(meter.stdout);
    assert.deepEqual(windows[key], { remaining: 0, reset: null, ...(provider === "openai" && { observedAt: now }) });
    const input = request(undefined, [astra]);
    input.host.routes[0].provider = provider;
    input.quota.readings = [reading(windows)];
    const result = invoke(input, "select", { dir: home(t) });
    assert.equal(result.decisions[0].reason, "exhausted");
    assert.equal(result.next, now + 43200);
  }
});

test("original context never crosses trust domains, including Claude preserved mode", () => {
  for (const trust of ["plaintext", "near"]) {
    const { input } = recordingHost("claude", [unit("one")], ["example"]);
    const [r] = input.host.routes;
    Object.assign(input.host.grants[0], { crossProvider: true, near: true });
    Object.assign(r, { trust, tee: true, transportVerified: true, original: true, mode: "preserved" });
    assert.equal(one(input).action, "blocked");
    Object.assign(r, { original: false, mode: "explicit" });
    assert.equal(one(input).action, "assign");
  }
});

test("a new grant and CE lock invalidate prior ownership and applied receipts", () => {
  const recorder = recordingHost("codex", [unit("one")], [astra]);
  const { host } = recorder.input;
  const [r] = host.routes;
  r.engine = "ce1";
  host.grants.push({ ...host.grants[0], permission: "p2" });
  host.routes.push({ ...r, engine: "ce2", permission: "p2" });
  function choose(engine) {
    recorder.input.constraints[0] = { ...recorder.input.constraints[0], id: "one", engine };
    return one(recorder.input);
  }
  const first = choose("ce1");
  const second = choose("ce2");
  assert.notEqual(first.route, second.route);
  recorder.dispatch(second);
  recorder.input.constraints[0].owner = { worker: "w", route: first.route, effort: "medium", verified: true };
  assert.equal(choose("ce2").action, "blocked");
  const receipt = { worker: "w", origin: "runtime", id: "one", model: astra, effort: "medium", route: first.route };
  assert.equal(invoke({ decision: second, worker: "w", revision: "r1", receipt }, "verify").reason, "reconnect-by-id");
});

test("a refill blocked after meter execution stays pending until durably saved", { skip: process.platform === "win32" }, async t => {
  const dir = home(t);
  const input = pooled(request(undefined, [astra]));
  const at = now + 3600;
  input.quota.readings = [exhausted];
  assert.equal(one(input, { dir }).action, "blocked");
  delete input.quota.readings;
  const meter = join(dir, "meter");
  writeFileSync(meter, '#!/bin/sh\n: > ready\nwhile [ ! -f proceed ]; do /bin/sleep 0.02; done\necho \'' +
    JSON.stringify(refill(at)) + '\'\n', { mode: 0o700 });
  const child = spawn(process.execPath, ["--import", "data:text/javascript,Date.now=()=>" + at * 1000, helper, "due"], {
    env: { PATH: "", HOME: dir, RAILYARD_ROUTING_HOME: dir, RAILYARD_OCX_READER: meter }, timeout: 5000,
  });
  child.stdin.end(JSON.stringify(recovery(input)));
  let output = "";
  child.stdout.on("data", chunk => output += chunk);
  const done = new Promise(resolve => child.once("close", resolve));
  const deadline = Date.now() + 3000;
  while (!existsSync(join(dir, "ready")) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
  const db = new DatabaseSync(join(dir, "windows.db"));
  try {
    db.exec("BEGIN IMMEDIATE");
    writeFileSync(join(dir, "proceed"), "");
    assert.equal(await done, 0);
  } finally { db.close(); }
  assert.doesNotMatch(output, /private@example/);
  const result = JSON.parse(output);
  assert.equal(result.recovered, 0);
  assert.equal(result.next, at + 43200);
  assert.equal(result.retryReadings, true);
  assert.equal(one(input, { dir, time: at }).action, "blocked");
  input.quota.readings = result.pending;
  assert.equal(one(input, { dir, time: at }).action, "assign");
  delete input.quota.readings;
  assert.equal(one(input, { dir, time: at }).action, "assign");
});
test("model choice can run without Astra while combined planning keeps its lock", () => {
  const input = request([unit("choose", "model-choice")], ["neon-high"]);
  assert.equal(one(input).model, "neon-high");
  input.tasks[0].outputs.push("plan");
  assert.equal(one(input).reason, "role");
});

test("Antigravity can route a rebase separately from planning, acceptance and review", () => {
  const input = request([unit("rebase", "integration")], [astra, "neon-medium"]);
  input.client = "antigravity";
  input.host.authorizedSwarm = true;
  const [worker, swarm] = input.host.routes;
  Object.assign(worker, { tool: "codex", transport: "cli", independent: true, levels: ["high"] });
  Object.assign(swarm, { tool: "swarm", mode: "fixed", levels: ["medium"] });
  assert.equal(one(input).model, "neon-medium");
  for (const op of ["plan", "acceptance", "finding"]) {
    input.tasks = [unit(op, op)];
    assert.equal(one(input).model, astra);
  }
  worker.independent = false;
  assert.equal(one(input).action, "blocked");
});

test("an authorized Swarm shares task selection and verifies the fixed serving mode", () => {
  const input = request(undefined, ["example-medium"]);
  input.client = "antigravity";
  const [r] = input.host.routes;
  Object.assign(r, { tool: "swarm", mode: "fixed", levels: ["medium"] });
  input.host.checked = true;
  assert.equal(one(input).action, "blocked");
  input.host.authorizedSwarm = true;
  const d = one(input);
  assert.equal(d.tool, "swarm");
  assert.deepEqual(d.args, { action: "add", model: "example-medium" });
  assert.equal(d.effort, "medium");
  const decision = { ...d, revision: input.host.revision };
  const receipt = { worker: "s1", origin: "runtime", id: "one", model: "example-medium", effort: "high", route: d.route };
  const evidence = { revision: input.host.revision, decision, receipt, worker: "s1" };
  assert.equal(invoke(evidence, "verify").reason, "reconnect-by-id");
  receipt.effort = "medium";
  assert.equal(invoke(evidence, "verify").reason, "runtime-unverified");
});

function investigation(program = "daybreak_blue") {
  const input = request([unit("one", "diagnosis")], ["new-model"]);
  const { host } = input;
  input.client = "claude";
  host.checked = true;
  host.session = "s1";
  input.constraints = [{ id: "one", pin: { program } }];
  Object.assign(host.routes[0], { transport: "cli", tool: "codex" });
  Object.assign(host.sources[0], { provider: "openai", runtime: {
    session: "s1", account: "a0", observedAt: now, programs: ["daybreak_blue", "daybreak_red"],
  } });
  Object.assign(host.sources[0].models[0], { visibility: "list",
    available_access_programs: { cyber: ["daybreak_blue"], daybreak_availability: "available" } });
  return input;
}

test("a Codex caller never drops a requested Daybreak program or sends it to spawn_agent", () => {
  const input = namedReview();
  const { host } = input;
  input.client = "codex";
  const [route] = host.routes;
  assert.equal(one(input).reason, "same-client-cli");
  Object.assign(route, { tool: "spawn_agent", transport: "native" });
  delete host.sources[0].runtime;
  assert.equal(one(input).reason, "unsupported-native-program");
  delete input.constraints[0].pin.program;
  assert.deepEqual(one(input).args, { model: route.model, fork_turns: "none", reasoning_effort: "medium" });
});

test("a program pin alone cannot replace the required reviewer or act as a model alias", () => {
  const input = investigation();
  const { host } = input;
  const [source] = host.sources;
  const [row] = source.models;
  const pin = input.constraints[0].pin;
  assert.deepEqual(one(input).args, { model: row.slug, effort: "medium", program: pin.program });
  pin.model = row.slug;
  input.tasks[0].outputs = ["finding"];
  assert.equal(one(input).reason, "role-conflict");
  input.tasks[0].outputs = ["diagnosis"];
  for (const model of ["other", "gpt-daybreak-blue-latest", "daybreak_red"]) {
    pin.model = model;
    assert.equal(one(input).action, "blocked");
  }
  pin.model = row.slug;
  const [binding] = host.routes;
  for (const change of [{ tool: "spawn_agent", transport: "native" }, { proof: "delegated" },
    { provider: "other" }, { account: "other" }, { permission: "other" }]) {
    host.routes = [{ ...binding, ...change }];
    assert.equal(one(input).action, "blocked");
  }
  host.routes = [binding];
  for (const change of [{ disabled: true }, { visibility: "none" }, { visibility: undefined },
    { alias: true }, { nativeAlias: true }, { enabled: false }]) {
    for (const hidden of [undefined, true]) {
      source.models = [{ ...row, hidden, ...change }];
      assert.equal(one(input).action, "blocked");
    }
  }
  // A picker-hidden row still serves an exact pin.
  for (const change of [{ hidden: true }, { visibility: "hide" }]) {
    source.models = [{ ...row, ...change }];
    assert.equal(one(input).model, row.slug);
  }
  source.models = [row];
  delete pin.program;
  assert.deepEqual(one(input).args, { model: row.slug, effort: "medium" });
  delete source.runtime;
  assert.equal(one(input).action, "assign");
  pin.program = "daybreak_blue";
  assert.deepEqual(one(input).args, { model: row.slug, effort: "medium", program: pin.program });
});

function namedReview() {
  const input = pooled(investigation());
  const { host } = input;
  input.tasks[0].outputs = ["finding"];
  const [route] = host.routes;
  route.independent = true;
  Object.assign(input.constraints[0].pin, { originalUser: true, provider: "openai", model: route.model });
  host.sources[0].models[0].available_access_programs.daybreak_availability = "unknown";
  return input;
}

test("only a trusted named reviewer can replace Astra for its own review", () => {
  const input = namedReview();
  const { host } = input;
  input.client = "antigravity";
  const [blueRoute] = host.routes;
  const [grant] = host.grants;
  // A second independent reviewer uses an ordinary Anthropic model on the same gateway.
  const model = "anthropic/example-mythos", provider = "anthropic";
  host.sources.push({ name: "other", revision: host.revision, complete: true, provider, models: [
    { slug: model, enabled: true, levels },
  ] });
  const other = { ...blueRoute, source: "other", provider, model, tool: "claude", permission: "other" };
  host.routes.push(other);
  host.grants.push({ ...grant, permission: "other", provider });
  input.constraints.push({ id: "two", pin: { originalUser: true, provider, model } });
  input.tasks.push(unit("two", "adversarial-finding"), unit("three", "finding"));
  const ordinary = request(undefined, [astra]).host;
  host.routes.push({ ...ordinary.routes[0], permission: "regular", independent: true, source: "direct", transport: "cli", tool: "codex" });
  host.grants.push({ ...ordinary.grants[0], permission: "regular" });
  host.sources.push({ ...ordinary.sources[0], name: "direct" });
  const [blue, regular, anthropic] = invoke(input).decisions;
  assert.deepEqual(blue.args, { model: blueRoute.model, effort: "high", program: "daybreak_blue" });
  assert.equal(blue.route, routeHash(blueRoute, "daybreak_blue", host.session));
  assert.deepEqual(anthropic.args, { model, effort: "high" });
  assert.equal(anthropic.program, undefined);
  assert.equal(regular.model, astra);
  assert.equal(regular.namedReview, undefined);
  assert.ok([blue, anthropic].every(d => d.namedReview === true && d.qualified === 1));
  input.quota.readings = [exhausted];
  const limited = invoke(input).decisions;
  assert.deepEqual(limited.map(d => d.action), ["blocked", "assign", "assign"]);
  assert.equal(limited[2].route, anthropic.route);
  input.constraints[1].attempts = [{ route: anthropic.route, outcome: "refusal" }];
  assert.equal(invoke(input).decisions[2].action, "blocked");
});

test("named reviewers cannot take over design or acceptance decisions", () => {
  const input = namedReview();
  for (const judgment of ["design", "acceptance"]) {
    input.tasks[0].outputs = ["finding", judgment];
    assert.equal(one(input).reason, "independent-review");
  }
  input.tasks[0].outputs = ["adversarial-finding"];
  assert.equal(one(input).effort, "high");
});

test("named reviews preserve authorization, independence, effort and program checks", () => {
  const input = namedReview();
  const { host } = input;
  const [route] = host.routes, { pin } = input.constraints[0], [grant] = host.grants;
  assert.equal(one(input).action, "assign");
  for (const changes of [{ originalUser: undefined }, { originalUser: "true" }, { model: undefined, program: undefined },
    { provider: undefined }, { provider: "anthropic" }, { model: "other" }, { effort: "medium" }, { program: "daybreak_red" }]) {
    input.constraints[0].pin = { ...pin, ...changes };
    assert.equal(one(input).action, "blocked");
  }
  input.constraints[0].pin = pin;
  // An exact Blue model can take any task the user names, as other named workers do.
  for (const [operation, effort] of [["plan", "high"], ["acceptance", "high"], ["code", "medium"], ["tests", "medium"]]) {
    input.tasks = [unit("one", operation)];
    const { action, args, namedWorker } = one(input);
    assert.deepEqual([action, args, namedWorker], ["assign", { model: route.model, effort, program: "daybreak_blue" }, true]);
    // An open request never replaces Astra for a decision.
    input.constraints[0].pin = { ...pin, model: undefined };
    assert.equal(one(input).action, effort === "high" ? "blocked" : "assign");
    input.constraints[0].pin = pin;
  }
  input.tasks = [{ ...unit("one", "finding"), originalUser: true }];
  assert.equal(invoke(input).reason, "invalid-request");
  input.tasks = [unit("one", "finding")];
  for (const changes of [{ independent: false }, { mode: "inherit" }, { proof: "delegated" }, { ocxPool: "other" },
    { account: "other" }, { tenant: "other" }, { tool: "claude" }, { levels: ["medium"] }, { paused: true }]) {
    host.routes = [{ ...route, ...changes }];
    assert.equal(one(input).action, "blocked");
  }
  host.routes = [route];
  for (const changes of [{ provider: undefined }, { provider: "other" }, { ocxPool: undefined }, { ocxPool: "other" },
    { tenant: "other" }, { account: "other" }, { data: ["public"] }, { scope: "other" }]) {
    host.grants = [{ ...grant, ...changes }];
    assert.equal(one(input).action, "blocked");
  }
  host.grants = [grant];
  const [source] = host.sources;
  source.runtime.blueModels = ["other"];
  source.runtime.programs = [];
  source.models[0].available_access_programs = { daybreak_availability: "unavailableForModel", cyber: [] };
  assert.equal(one(input).args.program, "daybreak_blue");
  // Without an exact model the advertised program is the only evidence of access.
  input.constraints[0].pin = { ...pin, model: undefined };
  assert.equal(one(input).reason, "catalog-unconfirmed");
  const unpinned = pooled(investigation());
  assert.equal(one(unpinned).reason, "catalog-unconfirmed");
});

test("an open Blue review takes the strongest live model that advertises the program", t => {
  const pin = { originalUser: true, provider: "openai", program: "daybreak_blue", transport: "responses" };
  function blue(rows, change = {}) {
    const input = namedReview();
    const { host, tasks: [task] } = input;
    const [route] = host.routes, [source] = host.sources;
    input.client = "codex";
    delete source.runtime;
    task.tools = [];
    host.grants[0].tools = [];
    input.constraints[0].pin = { ...pin, ...change };
    source.models = rows.map(([slug, cyber, key = "available_access_programs"]) =>
      ({ slug, enabled: true, levels, ...(cyber && { [key]: { cyber } }) }));
    host.routes = rows.map(([model]) => ({ ...route, model, transport: "responses", tool: "ocx", tools: [] }));
    return input;
  }
  const open = ["daybreak_blue"];
  const pick = (...slugs) => one(blue(slugs.map(slug => [slug, open]))).model;
  for (const [slugs, expected] of [
    [["gpt-6-sol", "gpt-6.1-sol", "gpt-6-astra"], "gpt-6-astra"], [["gpt-6-sol", "gpt-6.1-sol"], "gpt-6.1-sol"],
    [["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.1-sol"], "gpt-6.3-astra"], [["gpt-6.9-sol", "gpt-6.10-sol", "gpt-7-luna"], "gpt-6.10-sol"],
    [["gpt-9-codex", "gpt-6-luna", "gpt-6-terra"], "gpt-6-terra"],
    // Versions compare as numbers at any size. An unfamiliar family ranks last, then by version.
    [["gpt-6.1001-sol", "gpt-7-sol", "gpt-6.9999999-sol"], "gpt-7-sol"], [["gpt-5000-sol", "gpt-6-astra", "gpt-5001.2-sol"], "gpt-6-astra"],
    [["gpt-99-nova", "gpt-6-luna", "gpt-100.1-nova"], "gpt-6-luna"], [["gpt-9.2-nova", "gpt-9.10-codex", "o9-pro"], "gpt-9.10-codex"],
  ]) for (const order of [slugs, slugs.toReversed()]) assert.equal(pick(...order), expected);
  const decision = one(blue([["gpt-6-sol", open], ["gpt-6-astra", ["daybreakBlue"], "availableAccessPrograms"]]));
  assert.deepEqual([decision.args, decision.program, decision.namedReview],
    [{ model: "gpt-6-astra", effort: "high", program: "daybreak_blue" }, "daybreak_blue", true]);
  // A stronger model that does not advertise the program is never a fallback.
  const standard = ["standard"], both = ["standard", "daybreak_blue"];
  const mixed = [["gpt-6.3-astra", standard], ["gpt-6.2-sol", standard], ["gpt-6.1-sol", both], ["gpt-6-astra", both], ["gpt-6-sol", both]];
  assert.equal(one(blue(mixed)).model, "gpt-6-astra");
  assert.equal(one(blue(mixed.filter(([slug]) => slug !== "gpt-6-astra"))).model, "gpt-6.1-sol");
  assert.equal(one(blue([["gpt-6.3-astra"], ["gpt-6.2-astra", ["daybreak_red"]], ["gpt-6-sol", open]])).model, "gpt-6-sol");
  assert.equal(one(blue([["gpt-6.3-astra"], ["gpt-6-sol", []]])).reason, "catalog-unconfirmed");
  assert.equal(one(blue([["gpt-6.3-astra"], ["gpt-6-sol", open]], { model: "gpt-6.3-astra" })).model, "gpt-6.3-astra");
  // The OCX projection carries only the normalized names, and the trace names the rule.
  const projected = blue([["gpt-6.1-sol"], ["gpt-6-astra"]]);
  for (const row of projected.host.sources[0].models) row.programs = open;
  const traces = [];
  const prepared = fixture(projected);
  const { decisions } = selectBatch(prepared.input, { now, resolveChoice: prepared.resolveChoice, trace: row => traces.push(row) });
  assert.deepEqual([decisions[0].model, traces[0].factor], ["gpt-6-astra", "daybreak-fit"]);
  // Contradictory advice on one listing cannot disqualify an exact model.
  assert.equal(one(blue([["gpt-6-sol", open], ["gpt-6-sol", []]], { model: "gpt-6-sol" })).model, "gpt-6-sol");
  for (const change of [{ program: "daybreak_red" }, { program: undefined }, { provider: undefined }, { provider: "anthropic" }]) {
    assert.equal(one(blue([["gpt-6-sol", open]], change)).reason, "invalid-pin");
  }
  assert.equal(one({ ...native(fact("one", "finding")), constraints: [{ id: "one", pin: { originalUser: true, provider: "openai" } }] }).reason,
    "invalid-pin");
  const cached = blue([["gpt-6-sol", open]]);
  const dir = home(t);
  mkdirSync(join(dir, ".codex"));
  writeFileSync(join(dir, ".codex", "opencodex-catalog.json"), JSON.stringify({ models: [{ slug: "gpt-6-sol", visibility: "list",
    supported_reasoning_levels: [{ effort: "high" }], available_access_programs: { cyber: open } }] }));
  Object.assign(cached.host.sources[0], { cache: "ocx", ocxPool: gateway.ocxPool });
  assert.equal(one(cached, { dir }).reason, "catalog-unconfirmed");
});

test("duplicate live listings advertise Blue only when every equal source agrees", () => {
  const slug = "gpt-6.3-astra", stable = "gpt-6.1-sol", yes = ["standard", "daybreak_blue"], no = [];
  function select(advice, { split, pin, fallback } = {}) {
    const input = namedReview();
    const { host, tasks: [task] } = input;
    const [route] = host.routes, [source] = host.sources;
    input.client = "codex";
    task.tools = [];
    host.grants[0].tools = [];
    input.constraints[0].pin = { originalUser: true, provider: "openai", program: "daybreak_blue", transport: "responses", ...pin };
    const row = (slug, cyber) => ({ slug, enabled: true, levels, ...(cyber && { available_access_programs: { cyber } }) });
    const base = { name: source.name, provider: "openai", complete: true, revision: host.revision };
    const bind = (model, source) => ({ ...route, model, source, transport: "responses", tool: "ocx", tools: [] });
    const extra = fallback ? [row(stable, yes)] : [];
    host.sources = split ? advice.map((cyber, i) => ({ ...base, name: "s" + i, models: [row(slug, cyber), ...extra] }))
      : [{ ...base, name: "s0", models: [...advice.map(cyber => row(slug, cyber)), ...extra] }];
    host.routes = host.sources.flatMap(({ name }) => [bind(slug, name), ...(fallback ? [bind(stable, name)] : [])]);
    return one(input);
  }
  for (const split of [false, true]) {
    for (const advice of [[yes, no], [yes, undefined], [yes, ["standard"]]]) for (const order of [advice, advice.toReversed()]) {
      assert.equal(select(order, { split }).reason, "catalog-unconfirmed");
      assert.equal(select(order, { split, fallback: true }).model, stable);
      // The server still decides an exact enabled model.
      assert.equal(select(order, { split, pin: { model: slug } }).model, slug);
    }
    assert.equal(select([yes, yes], { split, fallback: true }).model, slug);
  }
});

test("a supplied window the snapshot could not keep never confirms spare headroom", t => {
  const dir = home(t), prior = process.env.RAILYARD_ROUTING_HOME;
  t.after(() => {
    if (prior === undefined) delete process.env.RAILYARD_ROUTING_HOME;
    else process.env.RAILYARD_ROUTING_HOME = prior;
  });
  const opus = "claude-opus-5-6", sonnet = "claude-sonnet-5-6", at = Math.floor(Date.now() / 1000);
  const shared = { ocxPool: "gateway", provider: "anthropic", allowance: "main" };
  const weekly = { id: "weekly", kind: "weekly", usedPercent: 10, observedAt: iso(at - 5), resetsAt: iso(at + 6 * 86400) };
  const burst = { id: "5h", kind: "burst_5h", usedPercent: 2, observedAt: iso(at - 5), resetsAt: iso(at + 17000) };
  const project = (...windows) => pooledReading({ schema: "ocx.quota-pool/1", providers: [{ provider: "anthropic", pooled: { windows } }] }, "anthropic");
  let count = 0;
  function choose(rows, policy) {
    process.env.RAILYARD_ROUTING_HOME = join(dir, "case" + count++);
    const input = { ...native(fact("one", "code")), models: [sonnet, opus].map(model => ({ model, provider: "anthropic", levels })),
      quota: { associations: [sonnet, opus].map(model => ({ ...shared, model })),
        readings: rows.map(row => ({ ...shared, source: "ocx", ...row })) } };
    return selectBatch(input, { now: at, lookup: () => undefined, adaptive: { ...policy, jobs: jobHistory([]) } }).decisions[0].model;
  }
  const drained = { ...burst, usedPercent: 100, exhausted: false }, stale = { ...burst, observedAt: iso(at - 400) };
  assert.equal(project(weekly, drained).windows["5h"], null);
  assert.ok(!("5h" in project(weekly, stale).windows));
  const plain = { weekly: { remaining: 90, reset: at + 6 * 86400 } };
  const five = { remaining: 98, reset: at + 17000 };
  for (const policy of policies) {
    for (const rows of [[project(weekly)], [project(weekly, burst)], [{ observedAt: at, windows: plain }],
      [{ observedAt: at, windows: { ...plain, "5h": five } }]]) assert.equal(choose(rows, policy), opus);
    for (const rows of [[project(weekly, drained)], [project(weekly, stale)], [{ observedAt: at, windows: { ...plain, "5h": null } }],
      [{ observedAt: at, windows: { ...plain, "5h": { ...five, observedAt: at - 400 } } }],
      [{ observedAt: at, windows: { ...plain, "family:opus": null } }],
      [{ observedAt: at, windows: { ...plain, ["meter:" + "a".repeat(64)]: null } }]]) {
      assert.equal(choose(rows, policy), sonnet, JSON.stringify([policy, rows]));
    }
  }
  // A family limit on another model does not apply to Opus.
  assert.equal(choose([{ observedAt: at, windows: { ...plain, "family:fable": null } }], {}), opus);
  // A later request that supplies no reading cannot know what an earlier one dropped.
  choose([{ observedAt: at, windows: { ...plain, "5h": null } }], {});
  count--;
  assert.equal(choose([], {}), sonnet);
  // A balance that survives from a fuller reading cannot stand in for a newer incomplete one.
  const family = (usedPercent, age) => ({ id: "custom:opus", kind: "custom", scopeModel: "family:opus", usedPercent, exhausted: false,
    windowSeconds: 604800, observedAt: iso(at - age), resetsAt: iso(at + 6 * 86400) });
  const full = project({ ...weekly, observedAt: iso(at - 9) }, family(5, 9)), partial = project(weekly, family(100, 5));
  assert.deepEqual([partial.windows["family:opus"], partial.windows.availability.remaining], [null, 1]);
  // The projection dates a row by its oldest window and drops the time of a null one,
  // so two updates that share an old weekly reading cannot be put in order.
  const good = project({ ...weekly, observedAt: iso(at - 10) }, family(5, 5));
  const lost = project({ ...weekly, observedAt: iso(at - 10) }, family(100, 1));
  assert.deepEqual([good.observedAt, lost.observedAt, lost.windows["family:opus"]], [at - 10, at - 10, null]);
  const bare = (windows, age = 1) => ({ observedAt: at - age, windows });
  for (const policy of policies) {
    for (const [later, expected] of [[[full], opus], [[partial], sonnet], [[], sonnet], [[full, partial], sonnet], [[partial, full], sonnet],
      [[good], opus], [[good, lost], sonnet], [[lost, good], sonnet],
      [[bare({ "family:fable": five })], sonnet], [[bare({ ["meter:" + "b".repeat(64)]: { remaining: 98, reset: null } })], sonnet],
      [[bare({ ...plain, "5h": five })], opus], [[bare({ "5h": null }, 2), bare({ ...plain, "5h": five })], opus],
      [[bare({ ...plain, "5h": five }, 2), bare({ "5h": null })], sonnet], [[bare(plain, -5)], sonnet]]) {
      assert.equal(choose([full], policy), opus);
      count--;
      assert.equal(choose(later, policy), expected, JSON.stringify([policy, later]));
    }
  }
});

test("bound Claude launches follow verified direct headroom and job fit", () => {
  const opus = "claude-opus-5-6", sonnet = "claude-sonnet-5-6";
  for (const names of [[sonnet, opus], ["sonnet", "opus", "haiku"]]) {
    const input = request([unit("one")], names);
    input.client = "claude";
    for (const r of input.host.routes) Object.assign(r, { tool: "Agent", provider: "anthropic", account: "a0" });
    const run = (output, readings) => one({ ...input, tasks: [unit("one", output)], quota: { ...input.quota, readings } }).model;
    const [light, strong] = names;
    const fresh = [reading({ weekly: window(90, 100) })];
    assert.deepEqual([run("code", fresh), run("code", []), run("code", [reading({ weekly: window(40) })])], [strong, light, light]);
    assert.equal(run("code", [reading({ weekly: window(90, 100) }, "a0", now - 300)]), light);
    assert.equal(run("code", [reading({ weekly: window(90, 100), "5h": null })]), light);
    assert.equal(run("code", [reading({ weekly: window(90, 100), "5h": window(90) })]), strong);
    assert.deepEqual([run("repair", []), run("repair", [reading({ weekly: window(40) })])], [strong, light]);
    assert.equal(run("documentation", fresh), light);
    for (const r of input.host.routes) Object.assign(r, { billing: "metered", budget: "cap", maximum: 1 });
    input.budgets = [{ id: "cap", limit: 9, reserved: 0, committed: 0, exclusive: true }];
    assert.equal(run("code", fresh), light);
  }
});

test("retired Claude models take no new assignment on any route and report one reason", () => {
  const old = ["claude-opus-5-5", "anthropic/claude-sonnet-5-5", "cursor/claude-opus-5.5", "antigravity-acp/claude-sonnet-5-5-20260928"];
  assert.ok(retired("claude-opus-5-5@20260928"));
  const current = { model: "claude-opus-5-6", provider: "anthropic", levels: [...levels, "max", "ultra"] };
  const row = model => ({ model, provider: model.includes("/") ? model.split("/")[0] : "anthropic", levels });
  const run = (models, rule, policy = {}) => hostSelect({ ...native(fact("one", "code")), models,
    ...(rule && { constraints: [{ id: "one", ...rule }] }) }, { ...policy, jobs: jobHistory([]) }).decisions[0];
  for (const model of old) {
    const stale = row(model);
    for (const policy of policies) {
      for (const models of [[stale, current], [current, stale]]) {
        assert.deepEqual([run(models, undefined, policy).model, run(models, undefined, policy).effort], [current.model, "medium"]);
        // A pin to another model reports only its own exclusions.
        assert.equal(run(models, { pin: { model: "absent" } }, policy).reason, "pin");
      }
      assert.equal(run([stale], undefined, policy).reason, "retired-model");
      for (const models of [[], [stale], [stale, current], [current, stale]]) {
        assert.equal(run(models, { pin: { model } }, policy).reason, "retired-model");
        assert.equal(run(models, { pin: { model, provider: stale.provider, originalUser: true } }, policy).reason, "retired-model");
        assert.equal(run(models, { history: { model, provider: stale.provider, effort: "medium" } }, policy).reason, "retired-model");
      }
    }
    const bound = request([unit("one")], [model, "claude-opus-5-6"]);
    for (const r of bound.host.routes) Object.assign(r, { tool: "claude", transport: "cli" });
    for (const routes of [bound.host.routes, bound.host.routes.toReversed()]) {
      assert.equal(one({ ...bound, host: { ...bound.host, routes } }).model, "claude-opus-5-6");
    }
    assert.equal(one({ ...bound, constraints: [{ id: "one", pin: { model } }] }).reason, "retired-model");
    const only = request([unit("one")], [model]);
    assert.equal(one(only).reason, "retired-model");
    // The current owner continues on its own route. A missing route needs reconciliation.
    const [route] = only.host.routes;
    only.constraints = [{ id: "one", owner: { worker: "current", route: routeHash(route), effort: "medium", verified: true } }];
    assert.deepEqual([one(only).action, one(only).step], ["retain", "continue"]);
    const gone = { ...bound, constraints: only.constraints };
    gone.host = { ...bound.host, routes: bound.host.routes.slice(1), checked: true };
    assert.equal(one(gone).reason, "release-owner");
    // Separately offered tools follow the same rule.
    const attest = { authorized: true, verified: true, unattended: true, included: true, publicBrief: true, independent: true, toolsRestricted: true };
    const open = native({ ...fact("one", "comparison"), data: "public", tools: [] });
    open.access[0].data.push("public");
    const offer = routes => hostSelect(open, { routes: [{ id: "one", native: [], ...routes }], jobs: jobHistory([]) }).decisions[0].reason;
    assert.match(offer({ cli: { model, provider: "anthropic", effort: "medium", tool: "claude", ...attest } }), /retired-model/);
    const usage = { observedAt: now, pools: { "third-party": { weekly: window(90, 100), "5h": window(90) } }, models: { [model]: "third-party" } };
    if (/^claude-/.test(model)) assert.match(offer({ gateway: { tool: "antigravity", offers: [{ model, effort: "medium" }], usage, ...attest } }), /retired-model/);
  }
  for (const model of ["claude-haiku-5-5", "claude-fable-5-2", "claude-opus-5-50", "claude-sonnet-5-6", "claude-opus-5", "example/other-5-5"]) {
    assert.equal(run([row(model)]).model, model);
  }
  // A runtime that still serves the retired model cannot pass as its replacement.
  const input = request([unit("one")], ["claude-opus-5-6"]);
  const decision = one(input);
  const receipt = { origin: "runtime", worker: "w", id: "one", model: decision.model, effort: decision.effort, route: decision.route };
  const check = model => invoke({ decision, revision: "r1", worker: "w", receipt: { ...receipt, model } }, "verify").reason;
  assert.deepEqual([check("claude-opus-5-6"), check("claude-opus-5-5")], ["runtime-unverified", "reconnect-by-id"]);
});

test("OCX Responses only accepts an explicit, tool-free, authorized Blue review", () => {
  const input = namedReview();
  const { host, tasks: [task] } = input;
  const [route] = host.routes, { pin } = input.constraints[0], [source] = host.sources;
  input.client = "codex";
  delete source.runtime;
  delete host.session;
  const model = "gpt-6-sol";
  source.models = [{ slug: model, enabled: true, levels }];
  pin.model = model;
  task.tools = [];
  host.grants[0].tools = [];
  Object.assign(route, { transport: "responses", tool: "ocx", tools: [], model });
  assert.equal(one(input).reason, "ocx-not-requested");
  pin.transport = "other";
  assert.equal(invoke(input).reason, "invalid-constraint");
  pin.transport = "responses";
  const decision = one(input);
  assert.equal(decision.tool, "ocx");
  assert.deepEqual(decision.args, { model, effort: "high", program: "daybreak_blue" });
  assert.equal(decision.route, routeHash(route, pin.program, null));
  const { ids: [id], effort, provider, revision } = decision;
  const receipt = { origin: "runtime", worker: "w", id, effort, provider, model, route: decision.route, ocxPool: route.ocxPool };
  assert.equal(invoke({ decision, revision, worker: "w", receipt }, "verify").reason, "runtime-unverified");
  task.outputs = ["adversarial-finding"];
  assert.equal(one(input).args.effort, "high");
  for (const change of [{ program: undefined }, { program: "daybreak_red" }, { originalUser: undefined },
      { model: undefined }, { provider: undefined }]) {
    input.constraints[0].pin = { ...pin, ...change };
    assert.equal(one(input).action, "blocked");
  }
  input.constraints[0].pin = pin;
  for (const change of [{ tools: ["repo"] }, { independent: false }, { mode: "fixed", levels: ["xhigh"] },
      { tool: "codex" }, { proof: "delegated" }]) {
    host.routes = [{ ...route, ...change }];
    assert.equal(one(input).action, "blocked");
  }
  host.routes = [route];
  task.tools = ["repo"];
  assert.equal(one(input).action, "blocked");
  task.tools = [];
  task.data = "regulated";
  assert.equal(one(input).action, "blocked");
  task.data = "private";
  Object.assign(route, { ocxPool: undefined, account: "a0", tenant: "t" });
  Object.assign(host.grants[0], { ocxPool: undefined, tenant: "t" });
  assert.equal(one(input).action, "blocked");
});

const blueRoutes = {
  native: { transport: "native", tool: "spawn_agent" },
  proven: { transport: "native", tool: "spawn_agent", program: "daybreak_blue", sandbox: "read-only" },
  exec: { transport: "cli", tool: "codex", program: "daybreak_blue", sandbox: "workspace-write" },
  ocx: { transport: "responses", tool: "ocx", tools: [], ocxPool: "gateway", account: undefined, tenant: undefined },
};
// Rows are [slug, launchers, listing changes]. Every launcher name comes from blueRoutes.
function blueRequest(rows, output = "finding", change = {}) {
  const input = request([unit("one", output)], ["placeholder"]);
  const { host } = input, [route] = host.routes;
  input.constraints = [{ id: "one", pin: { originalUser: true, provider: "openai", program: "daybreak_blue", ...change } }];
  Object.assign(host.sources[0], { provider: "openai", models: rows.map(([slug, , listing]) =>
    ({ slug, enabled: true, levels, programs: ["daybreak_blue"], ...listing })) });
  host.routes = rows.flatMap(([model, launchers]) => launchers.map(name => ({ ...route, model, independent: true, ...blueRoutes[name] })));
  return input;
}

test("latest Astra Blue checks the exact live version before launch eligibility or program advertising", () => {
  const old = "gpt-6.9-astra", model = "gpt-6.10-astra";
  const rows = [[old, ["proven"]], [model, ["proven"], { programs: [] }]];
  const latest = { model, latestAstra: true };
  assert.equal(one(blueRequest(rows)).model, old);
  assert.equal(one(blueRequest(rows, "finding", { model: old })).model, old);
  const d = one(blueRequest(rows, "finding", latest));
  assert.deepEqual([d.args.model, d.program], [model, "daybreak_blue"]);
  const stale = { ...latest, model: old };
  assert.equal(one(blueRequest(rows, "finding", stale)).reason, "latest-astra-unconfirmed");
  assert.equal(one(blueRequest(rows.slice(0, 1), "finding", latest)).reason, "latest-astra-unconfirmed");
  assert.equal(one(blueRequest(rows, "finding", { ...latest, program: undefined })).reason, "invalid-pin");
  rows[1][1] = ["native"];
  const held = one(blueRequest(rows, "finding", latest));
  assert.equal(held.args, undefined);
  assert.deepEqual(held.handoff, { model, effort: "high", program: "daybreak_blue" });
});

test("Codex runs Blue on a proven subagent, then its own CLI, and never on OCX by default", () => {
  const model = "gpt-6-sol", program = "daybreak_blue";
  const launch = (...names) => one(blueRequest([[model, names]]));
  for (const names of [["native", "proven", "exec", "ocx"], ["ocx", "exec", "proven", "native"]]) {
    const decision = launch(...names);
    // spawn_agent has no program parameter, so its arguments must not invent one.
    assert.deepEqual([decision.tool, decision.args, decision.program],
      ["spawn_agent", { model, fork_turns: "none", reasoning_effort: "high" }, program]);
  }
  for (const names of [["exec"], ["native", "exec", "ocx"]]) {
    const { tool, args } = launch(...names);
    assert.deepEqual([tool, args], ["codex", { model, effort: "high", program, sandbox: "read-only" }]);
  }
  assert.equal(launch("ocx").reason, "ocx-not-requested");
  // Price and earlier starts in the batch never reorder the model or the launcher.
  const busy = blueRequest([["gpt-6-sol", ["proven", "exec"]], ["gpt-6-astra", ["proven", "exec"]]]);
  for (const r of busy.host.routes) r.costMicros = (r.model === "gpt-6-astra" ? 10 : 0) + (r.tool === "codex" ? 0 : 5);
  busy.tasks.push(unit("two", "finding"), unit("three", "finding"));
  for (const id of ["two", "three"]) busy.constraints.push({ ...busy.constraints[0], id });
  for (const pinned of [undefined, "gpt-6-sol"]) {
    for (const c of busy.constraints) c.pin = { ...c.pin, model: pinned };
    assert.deepEqual(invoke(busy).decisions.map(d => [d.model, d.tool]), Array(3).fill([pinned ?? "gpt-6-astra", "spawn_agent"]));
  }
  // An unaffordable stronger model still leaves the weaker one.
  for (const c of busy.constraints) delete c.pin.model;
  for (const r of busy.host.routes) if (r.model === "gpt-6-astra") Object.assign(r, { billing: "metered", budget: "x", maximum: 2 });
  busy.budgets = [{ id: "x", limit: 1, reserved: 0, committed: 0, exclusive: true }];
  assert.ok(invoke(busy).decisions.every(d => d.model === "gpt-6-sol" && d.tool === "spawn_agent"));
  // The strongest model wins before the launcher does.
  const open = blueRequest([["gpt-6-sol", ["proven", "exec"]], ["gpt-6-astra", ["exec"]]]);
  assert.deepEqual([one(open).model, one(open).tool], ["gpt-6-astra", "codex"]);
  open.host.routes.reverse();
  assert.deepEqual([one(open).model, one(open).tool], ["gpt-6-astra", "codex"]);
  // A proven non-start moves on once. A refusal or unknown outcome stops everything.
  const input = blueRequest([[model, ["proven", "exec"]]]);
  const first = one(input);
  input.constraints[0].attempts = [{ route: first.route, outcome: "not-started" }];
  const second = one(input);
  assert.equal(second.tool, "codex");
  input.constraints[0].attempts.push({ route: second.route, outcome: "not-started" });
  assert.equal(one(input).reason, "attempted");
  // Confirmed non-starts keep the handoff. They never prove the unproven launch.
  input.host.routes.push({ ...input.host.routes[0], ...blueRoutes.native, program: undefined, sandbox: undefined });
  assert.deepEqual(one(input).handoff, { model, effort: "high", program });
  for (const outcome of ["refusal", "unknown"]) {
    input.constraints[0].attempts = [{ route: first.route, outcome }];
    assert.equal(one(input).reason, "reconcile-attempt");
  }
});

test("a native Blue reviewer needs a read-only session or its own copy", () => {
  const model = "gpt-6-sol";
  const review = (names, facts) => {
    const input = blueRequest([[model, names]]);
    Object.assign(input.host.routes[0], facts);
    return one(input);
  };
  for (const sandbox of [undefined, "workspace-write"]) {
    assert.equal(review(["proven"], { sandbox }).reason, "review-isolation");
    assert.deepEqual([review(["proven", "exec"], { sandbox }).tool, review(["proven", "exec"], { sandbox }).args.sandbox], ["codex", "read-only"]);
    assert.equal(review(["proven", "exec"], { sandbox, isolated: true }).tool, "spawn_agent");
  }
  const write = blueRequest([[model, ["proven"]]], "code");
  write.tasks[0].effects = ["write"];
  assert.equal(one(write).reason, "sandbox");
  write.host.routes[0].sandbox = "workspace-write";
  assert.deepEqual([one(write).tool, one(write).sandbox], ["spawn_agent", "workspace-write"]);
});

test("records of one launcher share its limits, and grants cannot contradict a route", () => {
  const model = "gpt-6-sol";
  for (const [client, name] of [["claude", "exec"], ["codex", "proven"], ["codex", "exec"]]) {
    for (const facts of [{ billing: "metered", budget: "none", maximum: 5 }, { paused: true }, { overage: true }]) {
      const input = blueRequest([[model, [name]]], "code");
      input.client = client;
      const [route] = input.host.routes;
      assert.equal(one(input).action, "assign");
      input.host.routes.push({ ...route, program: undefined });
      input.host.checked = true;
      assert.equal(one(input).action, "assign");
      assert.equal(one(input).qualified, 1);
      Object.assign(input.host.routes[1], facts);
      for (const routes of [input.host.routes, input.host.routes.toReversed()]) {
        assert.equal(one({ ...input, host: { ...input.host, routes } }).action, "blocked");
      }
    }
  }
  const sandboxes = blueRequest([[model, ["exec", "exec"]]], "code");
  sandboxes.host.routes[1].sandbox = "read-only";
  sandboxes.host.checked = true;
  assert.equal(one(sandboxes).action, "blocked");
  const input = blueRequest([[model, ["exec"]]], "code");
  const [route] = input.host.routes, [grant] = input.host.grants;
  Object.assign(grant, { provider: "openai", account: route.account, host: route.host });
  assert.equal(one(input).action, "assign");
  for (const change of [{ provider: "anthropic" }, { account: "other" }, { host: "other" }, { model: "gpt-6-astra" }, { tool: "claude" }]) {
    input.host.grants = [{ ...grant, ...change }];
    assert.equal(one(input).reason, "permission");
  }
});

test("a Blue request without a proven launcher returns a handoff and never a Standard launch", () => {
  const program = "daybreak_blue";
  const rows = [["gpt-6-sol", ["native"]], ["gpt-6.1-sol", ["native"], { hidden: true }], ["gpt-6.3-astra", ["native"], { programs: [] }]];
  const decision = one(blueRequest(rows));
  assert.deepEqual([decision.action, decision.reason, decision.args], ["blocked", "unsupported-native-program", undefined]);
  assert.deepEqual(decision.handoff, { model: "gpt-6.1-sol", effort: "high", program, hidden: true });
  assert.deepEqual(one(blueRequest(rows, "code", { model: "gpt-6-sol" })).handoff, { model: "gpt-6-sol", effort: "medium", program });
  // The same limits apply as for a launch, and a handoff reserves nothing.
  const metered = blueRequest([["gpt-6-sol", ["native"]]]);
  Object.assign(metered.host.routes[0], { billing: "metered", budget: "x", maximum: 2 });
  metered.budgets = [{ id: "x", limit: 1, reserved: 0, committed: 0, exclusive: true }];
  assert.deepEqual([one(metered).reason, one(metered).handoff], ["capacity", undefined]);
  metered.budgets[0].limit = 2;
  metered.tasks.push(unit("two", "finding"));
  metered.constraints.push({ ...metered.constraints[0], id: "two" });
  assert.deepEqual(invoke(metered).decisions.map(d => d.handoff?.model ?? d.reason), ["gpt-6-sol", "capacity"]);
  // A review waiting on the user holds the work that needs it.
  metered.tasks = [unit("code"), { ...unit("one", "finding"), dependencies: ["code"] }];
  metered.constraints.pop();
  assert.deepEqual(invoke(metered).decisions.map(d => [d.reason, d.handoff]), [["required-check-unavailable", undefined], ["unsupported-native-program", undefined]]);
  // A handoff still needs permission for the data.
  const denied = blueRequest(rows);
  denied.host.grants[0].data = ["public"];
  assert.equal(one(denied).handoff, undefined);
  assert.equal(one(blueRequest(rows, "finding", { program: "daybreak_red", model: "gpt-6-sol" })).handoff, undefined);
});

test("Blue tasks keep their own effort, sandbox and tools on the Codex CLI", () => {
  const model = "gpt-6-sol", program = "daybreak_blue";
  const write = blueRequest([[model, ["exec"]]], "code");
  write.tasks[0].effects = ["write"];
  assert.deepEqual(one(write).args, { model, effort: "medium", program, sandbox: "workspace-write" });
  // Route capacity never widens a task that declares no writes.
  for (const output of ["diagnosis", "comparison", "finding"]) {
    assert.equal(one(blueRequest([[model, ["exec"]]], output)).args.sandbox, "read-only");
  }
  write.host.routes[0].sandbox = "read-only";
  assert.equal(one(write).reason, "sandbox");
  write.host.routes.push({ ...write.host.routes[0], ...blueRoutes.native, program: undefined, sandbox: undefined });
  assert.deepEqual([one(write).reason, one(write).handoff], ["sandbox", undefined]);
  write.host.routes.pop();
  write.tasks[0].effects = [];
  assert.equal(one(write).args.sandbox, "read-only");
  for (const sandbox of [undefined, "danger-full-access"]) {
    write.host.routes[0].sandbox = sandbox;
    assert.equal(one(write).reason, "sandbox");
  }
  const review = blueRequest([[model, ["exec"]]]);
  review.host.routes[0].independent = false;
  assert.equal(one(review).reason, "independent-review");
});

test("only an original-user Blue request reaches the client's own CLI", () => {
  const model = "gpt-6-sol";
  const reason = (change, route = {}, client = "codex") => {
    const input = blueRequest([[model, ["exec"]]], "diagnosis", { model, ...change });
    input.client = client;
    Object.assign(input.host.routes[0], route);
    return one(input).reason;
  };
  assert.equal(reason({}), "pin");
  assert.equal(reason({ originalUser: undefined }), "same-client-cli");
  assert.equal(reason({}, { program: undefined }), "same-client-cli");
  const red = { program: "daybreak_red" };
  assert.equal(reason(red, red), "invalid-pin");
  assert.equal(reason({ ...red, originalUser: undefined }, red), "same-client-cli");
  assert.equal(reason({}, { proof: "delegated" }), "unsupported-launch");
  assert.equal(reason({}, { mode: "fixed", levels: ["medium"] }), "unsupported-launch");
  assert.equal(reason({}, { tool: "claude" }, "claude"), "same-client-cli");
  // A route proven for Blue never serves ordinary work, and an ordinary twin still does.
  for (const name of ["proven", "exec"]) {
    const input = blueRequest([[model, [name]]], "diagnosis");
    delete input.constraints;
    assert.equal(one(input).reason, "program-bound");
    input.host.routes.push({ ...input.host.routes[0], ...blueRoutes.native, program: undefined, sandbox: undefined });
    assert.deepEqual(one(input).args, { model, fork_turns: "none", reasoning_effort: "medium" });
    assert.equal(one(input).program, undefined);
  }
});

test("named Red and CVP work stays limited to reviews while an unnamed Red route still runs", () => {
  const model = "gpt-6-sol", program = "daybreak_red";
  const red = blueRequest([[model, ["exec"]]], "code", { model, program });
  red.client = "claude";
  red.host.routes[0].program = undefined;
  assert.equal(one(red).reason, "invalid-pin");
  red.constraints[0].pin.originalUser = undefined;
  assert.equal(one(red).args.program, program);
  const cvp = defenseRequest();
  assert.equal(one(cvp).action, "assign");
  Object.assign(cvp.constraints[0].pin, { originalUser: true, provider: "anthropic", model: "new-model" });
  assert.equal(one(cvp).reason, "invalid-pin");
});

test("Blue receipts bind the launcher and hold on an observed Standard run", () => {
  const model = "gpt-6-sol", program = "daybreak_blue";
  for (const name of ["proven", "exec"]) {
    const input = blueRequest([[model, [name]]]);
    const decision = one(input), [route] = input.host.routes;
    const observed = { ...route, program, sandbox: "read-only", tools: ["repo"] };
    assert.equal(decision.route, routeKey(observed));
    const receipt = { origin: "runtime", worker: "w", id: "one", model, effort: "high", provider: "openai", sandbox: "read-only", route: decision.route };
    const check = change => invoke({ decision, revision: "r1", worker: "w", receipt: { ...receipt, ...change } }, "verify").reason;
    assert.equal(check({ program }), "runtime-unverified");
    assert.equal(check({}), "runtime-unverified");
    for (const change of [{ program: "standard" }, { program: "daybreak_red" }, { model: "gpt-6-astra" }, { effort: "medium" },
      { route: routeHash(route) }, { sandbox: "workspace-write" }, { sandbox: undefined },
      { sandbox: "workspace-write", route: routeKey({ ...observed, sandbox: "workspace-write" }) }]) assert.equal(check(change), "reconnect-by-id");
  }
});

test("an owner or an unresolved launch never turns into a handoff", () => {
  const model = "gpt-6-sol";
  const input = blueRequest([[model, ["native", "exec"]]], "code");
  const [rule] = input.constraints;
  const exec = one(input);
  assert.equal(exec.tool, "codex");
  const ordinary = one({ ...input, constraints: [] });
  assert.equal(ordinary.tool, "spawn_agent");
  const owner = { worker: "w", route: ordinary.route, effort: ordinary.effort, verified: true };
  for (const routes of [input.host.routes, input.host.routes.toReversed(), [input.host.routes[0]]]) {
    const host = { ...input.host, routes };
    for (const outcome of ["refusal", "denied", "unknown"]) {
      for (const holder of [owner, undefined]) {
        const { action, reason, handoff } = one({ ...input, host, constraints: [{ ...rule, owner: holder, attempts: [{ route: exec.route, outcome }] }] });
        assert.deepEqual([action, reason, handoff], ["blocked", "reconcile-attempt", undefined]);
      }
    }
    const kept = one({ ...input, host, constraints: [{ ...rule, owner }] });
    assert.deepEqual([kept.action, kept.handoff], ["blocked", undefined]);
  }
  // The blocked owner still holds its own reservation and nothing more.
  const [native] = input.host.routes;
  Object.assign(native, { billing: "metered", budget: "x", maximum: 5 });
  input.host.routes = [native];
  input.constraints = [{ ...rule, owner }];
  input.tasks.push(unit("two"));
  const reservations = [{ ids: ["one"], amount: 5, worker: "w", model, effort: owner.effort, provider: "openai" }];
  for (const [limit, action] of [[10, "assign"], [9, "blocked"]]) {
    input.budgets = [{ id: "x", limit, reserved: 5, committed: 0, exclusive: true, reservations }];
    assert.deepEqual(invoke(input).decisions.map(d => d.action), ["blocked", action]);
  }
});

test("duplicate launcher records settle on the narrowest known access in any order", () => {
  const model = "gpt-6-sol";
  const each = (input, change, check) => {
    change.forEach((facts, i) => Object.assign(input.host.routes[i], facts));
    // A second grant for the same launcher must not widen it either.
    for (const permission of ["p", "p2"]) {
      input.host.routes[1].permission = permission;
      input.host.grants = [input.host.grants[0], { ...input.host.grants[0], permission: "p2" }];
      for (const routes of [input.host.routes, input.host.routes.toReversed()]) check(one({ ...input, host: { ...input.host, routes, checked: true } }));
    }
  };
  for (const isolated of [false, undefined]) {
    each(blueRequest([[model, ["proven", "proven", "exec"]]]), [{ sandbox: "workspace-write", isolated }, { sandbox: "workspace-write", isolated: true }],
      d => assert.deepEqual([d.tool, d.sandbox], ["codex", "read-only"]));
  }
  each(blueRequest([[model, ["proven", "proven", "exec"]]]), [{ sandbox: undefined, isolated: true }, { sandbox: "workspace-write", isolated: true }],
    d => assert.deepEqual([d.tool, d.sandbox], ["spawn_agent", "workspace-write"]));
  const write = names => {
    const input = blueRequest([[model, names]], "code");
    input.tasks[0].effects = ["write"];
    return input;
  };
  each(write(["proven", "proven"]), [{ sandbox: "read-only" }, { sandbox: undefined }],
    d => assert.deepEqual([d.action, d.reason, d.handoff], ["blocked", "sandbox", undefined]));
  each(write(["proven", "native"]), [{ sandbox: "read-only" }, {}],
    d => assert.deepEqual([d.action, d.reason, d.handoff], ["blocked", "sandbox", undefined]));
  // Ordinary work cannot write in a session known to be read-only. Its reads keep the plain route.
  const mixed = write(["proven", "native"]);
  mixed.constraints = [];
  each(mixed, [{ sandbox: "read-only" }, {}], d => assert.match(d.reason, /sandbox/));
  mixed.tasks[0].effects = [];
  each(mixed, [{ sandbox: "read-only" }, {}], d => assert.deepEqual([d.tool, d.sandbox, d.program], ["spawn_agent", undefined, undefined]));
});

test("a handoff never holds a writer slot and waits for real writers, inputs and checks", () => {
  const model = "gpt-6-sol";
  const batch = (names, ids = ["one", "two"]) => {
    const input = blueRequest([[model, names]], "code");
    input.tasks = ids.map(id => ({ ...unit(id), effects: ["write"] }));
    return input;
  };
  const seen = input => Object.fromEntries(invoke(input).decisions.map(d => [d.ids[0], d.handoff ? "handoff" : d.action === "assign" ? d.tool : d.reason]));
  // The Blue write is "one". It sorts before "two" and after "a".
  assert.deepEqual(seen(batch(["native"])), { one: "writer-in-scope", two: "spawn_agent" });
  assert.deepEqual(seen(batch(["native"], ["one", "a"])), { one: "writer-in-scope", a: "spawn_agent" });
  assert.deepEqual(seen(batch(["native"], ["one"])), { one: "handoff" });
  const apart = batch(["native"]);
  apart.tasks[0].resources = ["x"];
  apart.tasks[1].resources = ["y"];
  assert.deepEqual(seen(apart), { one: "handoff", two: "spawn_agent" });
  // The user should not get two overlapping writes at once.
  const both = batch(["native"]);
  both.constraints.push({ ...both.constraints[0], id: "two" });
  assert.deepEqual(seen(both), { one: "handoff", two: "writer-in-scope" });
  // A handoff waits for its inputs and for any required check that cannot run.
  const waiting = batch(["native"]);
  waiting.tasks[0].dependencies = ["two"];
  assert.deepEqual(seen(waiting), { one: "dependency", two: "spawn_agent" });
  const review = batch(["native"]);
  review.tasks[0] = { ...unit("one", "finding"), dependencies: ["two"] };
  assert.deepEqual(seen(review), { one: "unsupported-native-program", two: "required-check-unavailable" });
  review.results = [{ id: "two", check: "evidence", status: "passed" }];
  assert.equal(seen(review).one, "handoff");
  const gated = batch(["native"], ["one"]);
  gated.tasks.push({ ...unit("check", "acceptance"), dependencies: ["one"] });
  assert.deepEqual(seen(gated).one, "required-check-unavailable");
  // A real Blue write still launches and holds the scope as any writer does.
  assert.deepEqual(seen(batch(["native", "exec"])), { one: "codex", two: "writer-in-scope" });
});

test("the packet helper stays closed for sandboxed launches that route.mjs verifies", () => {
  const input = blueRequest([["gpt-6-sol", ["exec"]]]);
  const decision = one(input), [route] = input.host.routes;
  const { provider, account, host, tenant, audience, transport, tool, mode, tools, permission } = route;
  const observed = { origin: "runtime", id: "one", worker: "w", model: "gpt-6-sol", effort: "high", program: "daybreak_blue",
    provider, account, host, tenant, audience, transport, tool, mode, tools, permission };
  const packet = change => expandVerify({ decision, revision: "r1", worker: "w", observed: { ...observed, ...change } });
  assert.equal(packet({ sandbox: "read-only" }).reason, "invalid-receipt");
  const receipt = { ...packet({}).receipt };
  assert.equal(invoke({ decision, revision: "r1", worker: "w", receipt }, "verify").reason, "reconnect-by-id");
  Object.assign(receipt, { sandbox: "read-only", route: routeKey({ ...observed, sandbox: "read-only" }) });
  assert.equal(invoke({ decision, revision: "r1", worker: "w", receipt }, "verify").reason, "runtime-unverified");
});

test("a Blue owner is kept only while its task needs the same sandbox", () => {
  const model = "gpt-6-sol";
  for (const [before, after] of [[["write"], []], [[], ["write"]]]) {
    const input = blueRequest([[model, ["exec"]]], "code");
    input.tasks[0].effects = before;
    const { route, effort } = one(input);
    input.constraints[0].owner = { worker: "w", route, effort, verified: true };
    assert.deepEqual([one(input).action, one(input).sandbox], ["retain", before.length ? "workspace-write" : "read-only"]);
    input.tasks[0].effects = after;
    assert.equal(one(input).reason, "release-owner");
    // The running owner keeps its own reservation and releases nothing else.
    Object.assign(input.host.routes[0], { billing: "metered", budget: "x", maximum: 5 });
    const ledger = { id: "x", limit: 10, reserved: 5, committed: 0, exclusive: true,
      reservations: [{ ids: ["one"], amount: 5, worker: "w", model, effort, provider: "openai" }] };
    input.tasks.push({ ...unit("two"), scope: "project", effects: [] });
    input.constraints.push({ id: "two", pin: input.constraints[0].pin });
    for (const [limit, action] of [[10, "assign"], [9, "blocked"]]) {
      input.budgets = [{ ...ledger, limit }];
      assert.deepEqual(invoke(input).decisions.map(d => d.action), ["blocked", action]);
    }
  }
  // Launchers without sandbox evidence keep their existing keys and receipts.
  const plain = request([unit("one")], [model]);
  const decision = one(plain);
  assert.equal(decision.sandbox, undefined);
  assert.equal(decision.route, routeHash(plain.host.routes[0]));
});

test("hidden catalog rows need an exact pin or an open Blue request, and reserved rows always need a pin", () => {
  const hidden = { hidden: true };
  const reserved = [["codex-auto-review", ["exec"], hidden], ["gpt-reserve", ["exec"], hidden]];
  assert.equal(one(blueRequest([...reserved, ["gpt-6.1-sol", ["exec"], hidden], ["gpt-6-sol", ["exec"]]])).model, "gpt-6.1-sol");
  assert.equal(one(blueRequest(reserved)).reason, "needs-exact-pin");
  assert.equal(one(blueRequest(reserved, "code", { model: "gpt-reserve" })).model, "gpt-reserve");
  const future = ["gpt-6-orion", ["exec"], hidden];
  assert.equal(one(blueRequest([...reserved, future])).model, "gpt-6-orion");
  assert.equal(one(blueRequest([future, ["gpt-5.6-luna", ["exec"], hidden]])).model, "gpt-5.6-luna");
  const bound = blueRequest([["gpt-6.1-sol", ["native"], hidden], ["gpt-6-sol", ["native"]]], "code");
  delete bound.constraints;
  assert.deepEqual([one(bound).model, one(bound).qualified], ["gpt-6-sol", 1]);
  // An unbound hidden row is not a gap in the listing.
  bound.host.routes.shift();
  assert.equal(invoke(bound).gaps, 0);
  const listed = native(fact("one", "code"));
  listed.models = [{ model: "new/model", provider: "new", levels, hidden: true }, { model: "other/model", provider: "other", levels }];
  assert.equal(selected(listed)[0].model, "other/model");
  listed.constraints = [{ id: "one", pin: { model: "new/model" } }];
  assert.deepEqual(selected(listed)[0].args, { fork_turns: "none", model: "new/model", reasoning_effort: "medium" });
  // Multi-agent support limits only native workers.
  const model = "gpt-6-sol", off = { multi_agent_version: "disabled" };
  const mixed = blueRequest([[model, ["proven", "exec"], off]]);
  mixed.host.checked = true;
  assert.equal(one(mixed).tool, "codex");
  const nativeOnly = blueRequest([[model, ["native"], off]], "code");
  delete nativeOnly.constraints;
  nativeOnly.host.checked = true;
  assert.equal(one(nativeOnly).action, "blocked");
});

test("the full Codex catalog projects hidden rows, splits providers and starts no CLI", () => {
  const file = join(import.meta.dirname, "catalog.mjs");
  const row = (slug, visibility, extra) => ({ slug, visibility, supported_reasoning_levels: [{ effort: "high" }, { effort: "ultra" }], ...extra });
  const blue = { available_access_programs: { cyber: ["standard", "daybreak_blue"] } };
  const catalog = { models: [row("gpt-6-astra", "list", blue), row("gpt-6.1-sol", "hide", blue), row("solo", "list", { multi_agent_version: "disabled" }),
    row("off", "list", { enabled: false }), row("gone", "list", { disabled: true }), row("unknown", "none"), row("missing"),
    row("bad", "list", { disabled: "false" }), row("bad-levels", "list", { enabled: false, supported_reasoning_levels: "none" }),
    row("alias", "list", { disabled: true, nativeAlias: true }), row("invalid", "unknown", { disabled: true }),
    row("nick", "list", { alias: "gpt-6-astra" }), row("foreign", "list", { owned_by: "other" }), row("routed", "list", { provider: "other" }), row("near/model", "hide", blue)] };
  const project = provider => invoke(catalog, "codex", { file, args: [provider] }).models;
  const enabled = { enabled: true, levels: ["high"] };
  assert.deepEqual(project("openai"), [
    { provider: "openai", slug: "gpt-6-astra", ...enabled, programs: ["daybreak_blue"] },
    { provider: "openai", slug: "gpt-6.1-sol", ...enabled, hidden: true, programs: ["daybreak_blue"] },
    { provider: "openai", slug: "solo", ...enabled, spawn: false },
    { provider: "openai", slug: "off", ...enabled, enabled: false },
    { provider: "openai", slug: "gone", ...enabled, enabled: false }]);
  assert.deepEqual(project("near"), [{ provider: "near", slug: "near/model", ...enabled, hidden: true }]);
  assert.equal(invoke({}, "codex", { file, args: ["openai"] }).reason, "catalog-unconfirmed");
  // A contradictory duplicate disqualifies the model. Advice about programs does not.
  const [first] = catalog.models;
  for (const [change, count] of [[{ disabled: true }, 0], [{ enabled: false }, 0], [{ visibility: "none" }, 0], [{ visibility: "hide" }, 0],
    [{ supported_reasoning_levels: [] }, 0], [{ available_access_programs: undefined }, 2], [{ provider: "other", disabled: true }, 1]]) {
    for (const models of [[first, { ...first, ...change }], [{ ...first, ...change }, first]]) {
      assert.equal(invoke({ models }, "codex", { file, args: ["openai"] }).models.filter(m => m.enabled).length, count);
    }
  }
  const input = blueRequest([["gpt-6.1-sol", ["exec"]]]);
  input.host.sources[0].models = project("openai");
  input.host.checked = true;
  assert.equal(one(input).model, "gpt-6.1-sol");
});

test("the documented Codex command carries the selected model, effort, program and sandbox", t => {
  const dir = home(t);
  writeFileSync(join(dir, "codex"), ["#!/bin/sh", "printf '%s\\n' \"$@\"", "cat"].join("\n"), { mode: 0o700 });
  const guide = readFileSync(join(import.meta.dirname, "../references/cli-workers-and-lanes.md"), "utf8");
  const [command] = /^codex exec --cyber-access-program .*$/m.exec(guide);
  for (const [output, sandbox, effort] of [["finding", "read-only", "high"], ["code", "workspace-write", "medium"]]) {
    const input = blueRequest([["gpt-6-sol", ["exec"]]], output);
    if (sandbox === "workspace-write") input.tasks[0].effects = ["write"];
    const { args } = one(input);
    const values = { program: args.program, slug: args.model, effort: args.effort, sandbox: args.sandbox, worktree: dir, brief: "brief" };
    writeFileSync(join(dir, "brief"), "review this");
    const line = command.replace(/<(\w+)>/g, (_, name) => values[name]);
    const run = spawnSync("/bin/sh", ["-c", line], { cwd: dir, encoding: "utf8", env: { PATH: dir + ":/usr/bin:/bin" } });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(run.stdout.split("\n"), ["exec", "--cyber-access-program", "daybreak_blue", "-m", "gpt-6-sol",
      "-c", 'model_reasoning_effort="' + effort + '"', "-s", sandbox, "-C", dir, "-", "review this"]);
  }
});

test("pooled receipts may omit the program but must match the binding", () => {
  const input = namedReview();
  const decision = one(input);
  const { ids: [id], model, program, effort, route, provider, session, revision, binding } = decision;
  assert.ok(!("account" in binding) && !("tenant" in binding));
  const receipt = { origin: "runtime", worker: "w", id, model, program, effort, route, provider, session, ocxPool: binding.ocxPool };
  const check = (changes, time = now) => invoke({ worker: "w", decision, revision, session,
    receipt: { ...receipt, ...changes } }, "verify", { time }).reason;
  assert.equal(check({}), "runtime-unverified");
  for (const changes of [{ origin: "worker" }, { worker: "other" }, { provider: undefined }, { provider: "anthropic" },
    { program: "daybreak_red" }, { model: astra }, { effort: "medium" }, { session: "s2" },
    { route: "other" }, { ocxPool: undefined }, { ocxPool: "other" }, { account: "other" }, { tenant: "other" }]) {
    assert.equal(check(changes), "reconnect-by-id");
  }
  assert.equal(check({}, now + 60), "reconnect-by-id");
  assert.equal(check({ startedAt: now + 10 }, now + 300), "runtime-unverified");
});

test("mixed ordinary and program tasks share one live CLI binding without suppressing conflicts", () => {
  const input = investigation();
  input.tasks.push(unit("two", "diagnosis"));
  const { host } = input;
  const live = host.sources[0];
  const check = () => {
    const { decisions } = invoke(input);
    assert.deepEqual(decisions.map(d => d.action), ["assign", "assign"]);
    assert.deepEqual(decisions.map(d => d.args.program), ["daybreak_blue", undefined]);
    assert.ok(decisions.every(d => d.session === "s1" && d.qualified === 1));
  };
  check();
  host.sources.push({ ...live, name: "ordinary", runtime: undefined });
  host.routes.push({ ...host.routes[0], source: "ordinary" });
  check();
  host.routes.reverse();
  check();
  host.routes[0].billing = "metered";
  assert.ok(invoke(input).decisions.every(d => d.action === "blocked"));
  host.routes[0].billing = "included";
  host.sources[1].runtime = { ...live.runtime, session: "different" };
  assert.ok(invoke(input).decisions.every(d => d.action === "blocked"));
});

test("live CLI identity and freshness still bind an explicit program request", t => {
  const input = investigation("daybreak_red");
  const opts = { dir: home(t) };
  const { host } = input;
  const { runtime } = host.sources[0];
  assert.equal(one(input, opts).args.program, "daybreak_red");
  host.session = "s2";
  host.routes[0].account = "a1";
  assert.equal(one(input, opts).reason, "catalog-unconfirmed");
  runtime.account = "a1";
  assert.equal(one(input, opts).reason, "catalog-unconfirmed");
  runtime.session = "s2";
  assert.equal(one(input, opts).args.program, "daybreak_red");
  for (const time of [now + 60, now - 1]) assert.equal(one(input, { ...opts, time }).reason, "catalog-unconfirmed");
});

test("effective program, session, account and fresh evidence bind the dispatch and receipt", () => {
  const input = investigation();
  const decision = one(input);
  const { ids: [id], model, effort, route, program, session } = decision;
  const receipt = { origin: "runtime", id, worker: "w", model, effort, route, program, session, account: "a0" };
  const check = (fields, current = session, time = now) => invoke({
    decision, revision: "r1", worker: "w", session: current, receipt: { ...receipt, ...fields },
  }, "verify", { time });
  assert.equal(check({}).reason, "runtime-unverified");
  assert.equal(check({ program: undefined }).reason, "runtime-unverified");
  for (const fields of [{ program: "daybreak_red" }, { account: "a1" },
    { session: "s2" }, { provider: "anthropic" }, { tenant: "other" }]) {
    assert.equal(check(fields).reason, "reconnect-by-id");
  }
  assert.equal(check({}, "s2").action, "hold");
  assert.equal(check({}, session, now + 60).action, "hold");
  assert.equal(check({ startedAt: now + 10 }, session, now + 3600).reason, "runtime-unverified");
  assert.equal(check({ startedAt: now + 60 }, session, now + 3600).action, "hold");
  input.host.sources[0].models[0].available_access_programs.cyber.push("daybreak_red");
  input.constraints[0].pin.program = "daybreak_red";
  const red = one(input);
  assert.notEqual(red.route, route);
  input.host.session = input.host.sources[0].runtime.session = "s2";
  assert.notEqual(one(input).route, red.route);
});

function defenseRequest() {
  const input = request([unit("one", "diagnosis")], ["new-model"]);
  const { host } = input;
  host.checked = true;
  input.client = "claude";
  host.session = "s1";
  host.sources[0].provider = "anthropic";
  Object.assign(host.routes[0], { provider: "anthropic", tool: "Agent" });
  input.constraints = [{ id: "one", pin: { program: "cvp_defense" } }];
  return input;
}

test("programs require the catalog to identify the provider even for explicit model bindings", () => {
  for (const input of [defenseRequest(), investigation()]) {
    const [source] = input.host.sources;
    source.models[0].provider = "";
    assert.equal(one(input).action, "blocked");
    delete source.models[0].provider;
    delete source.provider;
    assert.equal(one(input).action, "blocked");
  }
  const ordinary = defenseRequest();
  delete ordinary.host.sources[0].provider;
  delete ordinary.constraints;
  assert.equal(one(ordinary).action, "assign");
});

test("CVP uses the ordinary Claude binding without access evidence or extra arguments", () => {
  const input = defenseRequest();
  const { host } = input;
  const [r] = host.routes;
  input.tasks.push(unit("two", "diagnosis"));
  for (const [transport, tool] of [["native", "Agent"], ["cli", "claude"]]) {
    input.client = transport === "native" ? "claude" : "codex";
    Object.assign(r, { transport, tool });
    const [defense, ordinary] = invoke(input).decisions;
    assert.equal(defense.tool, tool);
    assert.deepEqual(defense.args, { model: r.model, effort: "medium" });
    assert.deepEqual(ordinary.args, defense.args);
    assert.equal(ordinary.program, undefined);
    assert.equal(ordinary.route, routeHash(r));
    assert.equal(defense.route, ordinary.route);
    assert.equal(defense.program, undefined);
  }
  input.tasks[0].outputs = ["finding"];
  assert.equal(one(input).action, "blocked");
  input.tasks[0].outputs = ["diagnosis"];
  input.constraints[0].attempts = [{ route: "other", outcome: "refusal" }];
  assert.equal(one(input).action, "blocked");
});

test("CVP preserves explicit constraints, provider identity and caller boundaries", () => {
  const input = defenseRequest();
  const { host } = input;
  const { pin } = input.constraints[0];
  for (const change of [{ account: "a1" }, { tenant: "t2" },
    { program: "daybreak_blue", account: undefined, tenant: undefined }]) {
    input.constraints[0].pin = { ...pin, ...change };
    assert.equal(one(input).action, "blocked");
  }
  input.constraints[0].pin = pin;
  const [r] = host.routes;
  host.routes = [{ ...r, proof: "delegated" }];
  assert.equal(one(input).action, "blocked");
  host.routes = [{ ...r, tool: "claude", transport: "cli" }];
  assert.equal(one(input).action, "blocked");
  const openai = investigation();
  openai.constraints = [{ id: "one", pin }];
  assert.equal(one(openai).action, "blocked");
});

test("catalog discovery requires a known different caller before any Codex invocation", t => {
  const dir = home(t);
  const options = { dir, path: dir, file: join(import.meta.dirname, "catalog.mjs") };
  writeFileSync(join(dir, "codex"), `#!${process.execPath}
require("node:fs").writeFileSync("invoked", "unexpected");
`, { mode: 0o700 });
  const probe = client => invoke({ client, revision: "r1", session: "s1" }, "select", options);
  assert.deepEqual(probe("codex"), { action: "metadata", source: "list_agent_models", projection: "sources-and-routes" });
  for (const client of [undefined, "unknown", ["claude"]]) assert.equal(probe(client).reason, "invalid-request");
  assert.equal(existsSync(join(dir, "invoked")), false);
});

test("the opt-in catalog adapter pages one authenticated CLI and never returns raw identity", t => {
  const dir = home(t);
  const cli = join(dir, "codex");
  const options = { dir, path: dir, file: join(import.meta.dirname, "catalog.mjs") };
  const probe = (mode, config = {}) => {
    writeFileSync(cli, `#!${process.execPath}
const mode = "${mode}";
if (process.argv.slice(2).join(" ") !== "app-server --stdio") process.exit(1);
let reads = 0;
require("node:readline").createInterface({input:process.stdin}).on("line", line => {
  const {method, id, params} = JSON.parse(line);
  let result = {};
  if (method === "initialized") console.log(JSON.stringify({method:"account/updated"}));
  if (method === "account/read" && mode === "loopback") process.exit(1);
  if (method === "account/read") result = { userId: mode === "switch" ? String(++reads) : "u",
    account: { type:"chatgpt", email:"private@example" } };
  if (method === "modelProvider/list") result = { defaultProviderId:"openai",
    data: [{id:"openai", settings:{type:"openai"}, baseUrl:mode === "proxy" ? "http://example" :
      mode === "spoof" ? "http://127.0.0.1:43210@example/v1" :
      mode === "loopback" ? "http://127.0.0.1:43210/v1" : null}] };
  if (method === "model/list") result = { data: mode === "bad" ? null : [{ model:params.cursor || !params.includeHidden ? "new-model" : "hidden-model", hidden:!params.cursor,
    supportedReasoningEfforts:[{reasoningEffort:"medium"}],
    availableAccessPrograms:{cyber:["daybreakBlue", "daybreakRed"], daybreakAvailability:"available"} }],
    nextCursor:params.cursor ? null : "second" };
  if (method === "model/list" && mode === "loopback") {
    delete result.data[0].availableAccessPrograms;
    result.data.push({ ...result.data[0], model:"member/selector" });
  }
  if (id) console.log(JSON.stringify({id, result}));
});
`, { mode: 0o700 });
    return invoke({ client: "claude", revision: "r1", session: "s1", ...config }, "select", options);
  };
  assert.equal(probe("switch").reason, "catalog-unconfirmed");
  assert.equal(probe("bad").reason, "catalog-unconfirmed");
  assert.equal(probe("proxy").reason, "provider-unconfirmed");
  assert.equal(probe("spoof").reason, "provider-unconfirmed");
  assert.deepEqual(probe("loopback"), {
    action: "display-only", callerAccess: "unknown",
    candidates: [{ model: "new-model", levels: ["medium"] }],
  });
  const config = { ocxPool: gateway.ocxPool, ocxBaseUrl: "http://127.0.0.1:43210/v1", ocxModels: ["new-model"] };
  assert.equal(probe("loopback", { ...config, ocxModels: ["member/selector"] }).reason, "invalid-request");
  assert.equal(probe("ok", { ocxDaybreak: {} }).reason, "invalid-request");
  assert.equal(probe("ok", config).reason, "provider-unconfirmed");
  assert.equal(probe("loopback", { ...config, ocxBaseUrl: "http://127.0.0.1:123/v1" }).reason, "provider-unconfirmed");
  assert.equal(probe("loopback", { ...config, ocxModels: ["another"] }).reason, "catalog-unconfirmed");
  const live = probe("loopback", config);
  assert.equal(live.action, "catalog");
  assert.equal(live.callerAccess, "unknown");
  assert.equal(live.source.runtime.account, undefined);
  assert.equal(live.source.models[0].available_access_programs, undefined);
  assert.equal(live.source.models.length, 1);
  const poolInput = pooled(investigation());
  poolInput.host.sources = [live.source];
  poolInput.constraints[0].pin.model = config.ocxModels[0];
  Object.assign(poolInput.host.routes[0], { source: live.source.name, model: config.ocxModels[0] });
  assert.deepEqual(one(poolInput).args, { model: config.ocxModels[0], program: "daybreak_blue", effort: "medium" });
  poolInput.constraints[0].pin.program = "daybreak_red";
  live.source.models[0].available_access_programs = { cyber: ["daybreak_red"], daybreak_availability: "available" };
  assert.equal(one(poolInput).reason, "catalog-unconfirmed");
  const { source } = probe("ok", { client: "antigravity" });
  assert.deepEqual(source.models.map(m => [m.slug, m.visibility]), [["hidden-model", "hide"], ["new-model", "list"]]);
  source.models.shift();
  assert.deepEqual(source.models[0].programs, ["daybreak_blue", "daybreak_red"]);
  assert.equal(source.models[0].availableAccessPrograms, undefined);
  const input = investigation("daybreak_red");
  input.host.sources = [source];
  Object.assign(input.host.routes[0], { account: source.runtime.account, source: source.name });
  assert.equal(one(input).args.program, "daybreak_red");
});

const fact = (id, ...outputs) => ({
  id, outputs: outputs.length ? outputs : ["fact"], checks: ["evidence"],
  dependencies: [], effects: [], scope: "shared", data: "private", tools: ["repo"], endpoint: "local",
});
const native = (...tasks) => ({
  client: "codex", batch: "batch", tasks,
  models: [{ model: "new/model", provider: "new", levels, default: "medium" },
    { model: astra, levels: [...levels, "max", "ultra", "persistent"] }],
  access: [{ scope: "shared", data: ["private"], tools: ["repo"] }],
});
const selected = input => invoke(input).decisions;

test("execution gates cover Claude and Codex before assigning and resuming work", () => {
  const brief = { longExecution: true, authorized: true, unblocked: true, objective: "Migrate reader",
    scope: "reader", done: "verified read", quality: "contracts", measure: "fixture",
    deadline: now + 3600, checks: ["read"], maxAttempts: 4, maxStalled: 2, trials: [], next: "fix" };
  const claude = request();
  claude.client = "claude";
  for (const r of claude.host.routes) r.tool = "Agent";
  const codex = native(fact("one", "code"));
  for (const input of [claude, codex]) {
    const route = (changes, evidence = {}) => invoke({ ...input, execution: {
      brief: { ...brief, ...changes }, evidence } });
    const start = route({}, { deadline: now + 30 });
    assert.equal(start.deadline, now + 30);
    const [choice] = start.decisions;
    assert.equal(choice.action, "assign");
    assert.equal(route({}, { deadline: now }).reason, "deadline");
    if (input === codex) {
      assert.equal(invoke({ ...input, execution: { brief }, deadlineSeconds: "99999" }).reason, "invalid-request");
    }
    const owner = { worker: "same", effort: choice.effort };
    if (input === claude) input.constraints = [{ id: "one", owner: { ...owner, route: choice.route, verified: true } }];
    else input.constraints = [{ id: "one", owner: { ...owner, model: choice.model } }];
    const [retained] = route({}).decisions;
    assert.equal(retained.action, "retain");
    assert.equal(route({ deadline: now }).reason, "deadline");
    assert.equal(route({ checks: undefined }).reason, "invalid-execution");
    const trials = ["extend corpus", "more cases"].map(change => ({ change, passed: true, outcome: "progress" }));
    assert.equal(route({ trials }).reason, "stalled");
    const caps = { limits: { requests: 5 } };
    const usage = [{ id: "lead", requests: 2 }, { id: "same", requests: 3 }];
    assert.equal(route(caps, { usage, reserved: { requests: 1 } }).reason, "budget");
    for (const row of usage) {
      assert.equal(route(caps, { usage: [row], reserved: { requests: 1 } }).reason, "unknown-usage");
    }
    assert.equal(route({ limits: { requests: 6 } }, { usage, reserved: { requests: 1 } }).decisions[0].action, "retain");
    assert.equal(route(caps).reason, "unknown-usage");
  }
  assert.equal(invoke({ ...codex, deadlineSeconds: 0 }).reason, "deadline");
  const batch = { ...request([unit("a"), unit("b")]), execution: {
    brief: { ...brief, limits: { requests: 4 } },
    evidence: { usage: [{ id: "lead", requests: 3 }], reserved: { requests: 1 } } } };
  assert.equal(invoke(batch).reason, "budget");
});

test("tracked owners require a verified destination and an ordinary first measurement", () => {
  const brief = { longOptimization: true, authorized: true, unblocked: true,
    metric: "cost", direction: "decrease", target: 5, baseline: null,
    scope: "reader", quality: "contracts", measure: "fixture", deadline: now + 300,
    maxAttempts: 4, maxStalled: 2, trials: [], next: "measure" };
  const destination = { enforcesDeadline: true, verifiedAstraPersistent: true };
  const execution = { brief, role: "owner", destination };
  const input = request([unit("one")], [astra]);
  input.execution = execution;
  assert.equal(one(input).effort, "medium");
  const batch = request([unit("one"), unit("two")], [astra]);
  assert.equal(invoke({ ...batch, execution }).reason, "measure-once");
  const supported = [...levels, "persistent"];
  input.host.sources[0].models[0].levels = supported;
  input.host.routes[0].levels = supported;
  input.host.grants[0].persistentPreflight = true;
  input.constraints = [{ id: "one", pin: { effort: "persistent" } }];
  assert.equal(invoke(input).reason, "persistent-preflight");
  brief.baseline = 10;
  const selection = one(input);
  assert.equal(selection.effort, "persistent");
  destination.enforcesDeadline = false;
  assert.equal(invoke(input).reason, "route-or-timeout");
  execution.intake = { reasoningEffort: "persistent" };
  execution.humanSelected = true;
  assert.equal(invoke(input).reason, "persistent-preflight");
  const owner = { worker: "active", route: selection.route,
    verified: true, effort: "persistent", switchable: true };
  input.constraints[0].owner = owner;
  assert.equal(invoke(input).reason, "persistent-preflight");
  execution.intake.worker = "other";
  assert.equal(invoke(input).reason, "persistent-preflight");
  execution.intake.worker = owner.worker;
  assert.equal(one(input).step, "continue");
  owner.effort = "medium";
  assert.equal(invoke(input).reason, "persistent-preflight");
  execution.hardCancellation = true;
  destination.enforcesDeadline = true;
  assert.equal(one(input).step, "switch");
  destination.verifiedAstraPersistent = false;
  assert.equal(invoke(input).reason, "route-or-timeout");
});

test("settled design does not lock new coding work or displace its live owner", () => {
  const mixed = fact("edit", "design", "code", "tests");
  mixed.checks.push("contract");
  const bundle = native(mixed);
  assert.equal(one(bundle).reason, "separate-design");
  mixed.designCheck = "contract";
  assert.equal(one(bundle).model, astra);
  bundle.results = [{ id: "edit", check: "contract", status: "passed" }];
  assert.equal(one(bundle).reason, "separate-design");
  const split = native(fact("decision", "design"), { ...fact("edit", "code", "tests"), dependencies: ["decision"] });
  const edit = () => selected(split).find(d => d.ids.includes("edit"));
  assert.equal(edit().reason, "dependency");
  split.results = [{ id: "decision", check: "evidence", status: "passed" }];
  split.models = split.models.filter(m => m.model !== astra);
  assert.equal(edit().model, "new/model");
  split.constraints = [{ id: "edit", owner: { worker: "writer", model: "new/model", effort: "medium" } }];
  assert.equal(edit().action, "retain");
});

test("bound and native launches honor named workers only on the assigned task and keep review effort usable", () => {
  const model = "new/model", provider = "new";
  const pin = { model, provider, originalUser: true };
  const bound = request([unit("one", "brainstorm")], [model]);
  const { host } = bound;
  host.sources[0].provider = provider;
  Object.assign(host.routes[0], { provider, independent: true });
  bound.constraints = [{ id: "one", pin }];
  const decision = one(bound);
  const { ids: [id], effort, route, revision } = decision;
  const verify = provider => invoke({ decision, revision, worker: "w",
    receipt: { origin: "runtime", worker: "w", id, effort, route, model, provider } }, "verify").reason;
  assert.deepEqual([verify(provider), verify("other"), verify()], ["runtime-unverified", "reconnect-by-id", "reconnect-by-id"]);
  const listed = native(fact("one", "brainstorm"));
  listed.constraints = [{ id: "one", pin }];
  const both = () => [one(bound), selected(listed)[0]];
  for (const [output, effort] of [["brainstorm", "high"], ["plan", "high"], ["code", "medium"], ["finding", "medium"]]) {
    bound.tasks[0].outputs = listed.tasks[0].outputs = [output];
    for (const d of both()) assert.deepEqual([d.action, d.model, d.effort], ["assign", model, effort]);
  }
  host.routes[0].levels = listed.models[0].levels = ["high"];
  listed.models[0].default = "high";
  assert.deepEqual(both().map(d => d.effort), ["high", "high"]);
  pin.effort = "medium";
  assert.ok(both().every(d => d.action === "blocked"));
});

test("bound and native launches keep named Fable 5.2 reviews independent and respect the requested effort", () => {
  const provider = "anthropic";
  for (const model of ["claude-fable-5-2", "anthropic/claude-fable-5-2"]) {
    const pin = { originalUser: true, provider, model };
    const bound = request([unit("one", "adversarial-finding")], [model]);
    const { host } = bound;
    const supported = [...levels, "max"];
    host.sources[0].provider = provider;
    host.sources[0].models[0].levels = supported;
    Object.assign(host.routes[0], { provider, levels: supported, independent: true });
    bound.constraints = [{ id: "one", pin }];
    const listed = native(fact("one", "adversarial-finding"));
    listed.models = [{ model, provider, levels: supported }];
    listed.constraints = [{ id: "one", pin }];
    const both = () => [one(bound), selected(listed)[0]];
    for (const effort of [undefined, "medium", "high", "xhigh", "max", "low"]) {
      pin.effort = effort;
      for (const d of both()) {
        if (effort === "low") assert.equal(d.action, "blocked");
        else assert.deepEqual([d.action, d.model, d.effort], ["assign", model, effort ?? "high"]);
      }
    }
    delete pin.effort;
    bound.tasks[0].outputs = listed.tasks[0].outputs = ["finding"];
    assert.deepEqual(both().map(d => d.effort), ["medium", "medium"]);
    bound.results = listed.results = [failed("one", "reasoning")];
    assert.deepEqual(both().map(d => d.effort), ["high", "high"]);
    pin.effort = "medium";
    assert.ok(both().every(d => d.action === "blocked"));
    delete bound.results;
    delete listed.results;
    host.routes[0].independent = false;
    listed.tasks[0].effects = ["write"];
    assert.ok(both().every(d => d.action === "blocked"));
  }
});

test("native groups related evidence, keeps each requested decision and independent review", () => {
  const topics = ["migration", "hosting", "identity"];
  const evidence = topics.map(id => fact(id, "comparison"));
  const design = { ...fact("design", "architecture"), dependencies: topics };
  const reviews = ["first", "second"].map(id => ({ ...fact(id, "adversarial-finding"), dependencies: ["design"] }));
  const input = native(...reviews, design, ...evidence);
  const [group, ...pending] = selected(input);
  assert.deepEqual(group.ids, ["hosting", "identity", "migration"]);
  assert.equal(group.operation, "research");
  assert.equal(group.effort, "medium");
  assert.equal(group.model, "new/model");
  assert.equal(group.action, "assign");
  input.constraints = topics.map(id => ({ id, engine: "codex" }));
  assert.deepEqual(selected(input)[0].ids, group.ids);
  assert.ok(pending.length === 3 && pending.every(d => d.action === "defer"));
  const passed = id => ({ id, check: "evidence", status: "passed" });
  input.results = topics.map(passed);
  input.constraints = [{ id: "design", owner: { worker: "lead", model: astra, effort: "xhigh" } }];
  const choice = selected(input);
  assert.ok(choice.slice(0, 3).every(d => d.action === "reuse"));
  assert.equal(choice[3].action, "retain");
  assert.equal(choice[3].worker, "lead");
  input.results.push(passed("design"));
  const ready = selected(input);
  assert.deepEqual(ready.filter(d => d.action === "assign").map(d => [d.ids, d.model, d.effort]),
    [[["first"], astra, "high"], [["second"], astra, "high"]]);
  const decisions = selected(native(...topics.map(id => fact(id, "comparison", "recommendation"))));
  assert.equal(decisions.length, 3);
  assert.ok(decisions.every(d => d.model === astra && d.effort === "high" && d.operation === "design"));
});

test("native derives role from outputs and raises effort only for unresolved failed checks", () => {
  const input = native(fact("a"), fact("b"), fact("c", "comparison"), fact("d", "comparison", "architecture"),
    fact("e", "code"), fact("f", "acceptance"), fact("g", "substantial-plan"));
  const failed = { id: "a", check: "evidence", status: "failed", conflict: "contradiction" };
  input.results = [failed, { id: "b", check: "evidence", status: "failed" }];
  assert.deepEqual(selected(input).map(d => [d.operation, d.target]), [
    ["lookup", "high"], ["lookup", "low"], ["research", "medium"], ["architecture", "high"],
    ["implementation", "medium"], ["acceptance", "high"], ["planning", "high"],
  ]);
  input.tasks[0].checks.push("remaining");
  input.results = [{ id: "a", check: "evidence", status: "passed" }];
  const [ordinary] = selected(input);
  assert.equal(ordinary.target, "low");
  assert.deepEqual(ordinary.ids, ["a", "b"]);
  for (const changes of [{ check: "unknown" }, { status: "passed" }, { conflict: "timeout" }]) {
    assert.equal(invoke({ ...input, results: [{ ...failed, ...changes }] }).action, "blocked");
  }
});

test("native catalog preserves exact IDs, matches supported settings and ignores conflicting rows", () => {
  const input = native(fact("a"));
  const alternative = { model: "next/unknown", levels: ["medium"] };
  const best = { model: "new/unseen", levels, default: "low" };
  const other = { model: "old", levels };
  for (const models of [[alternative, other, best], [best, other, alternative, best]]) {
    assert.equal(selected({ ...input, models })[0].model, best.model);
  }
  input.models = [best, { ...best, levels: ["high"] }, alternative];
  const [fallback] = selected(input);
  assert.deepEqual([fallback.model, fallback.target, fallback.effort], [alternative.model, "low", "medium"]);
  input.constraints = [{ id: "a", pin: { model: best.model } }];
  assert.equal(selected(input)[0].action, "blocked");
  for (const levels of [null, [], "low", ["made-up"], ["low", "low"]]) {
    assert.equal(selected({ ...input, models: [{ model: best.model, levels }] })[0].action, "blocked");
  }
});

test("native keeps active owners, exact pins and protected roles without a listing prerequisite for reuse", () => {
  const input = native(fact("a"), fact("b"), fact("c", "architecture"), fact("d", "finding"));
  input.constraints = [
    { id: "a", owner: { worker: "same", model: "new/model", effort: "medium" } },
    { id: "b", pin: { model: astra, effort: "medium" } },
    { id: "c", pin: { model: "new/model" } },
    { id: "d", pin: { model: "new/model", provider: "new", originalUser: true } },
  ];
  const [active, explicit, conflict, exception] = selected(input);
  assert.equal(active.action, "retain");
  assert.deepEqual([explicit.model, explicit.effort], [astra, "medium"]);
  assert.equal(conflict.action, "blocked");
  assert.deepEqual([exception.model, exception.effort], ["new/model", "medium"]);
  input.models = undefined;
  input.results = [{ id: "b", check: "evidence", status: "passed" }];
  assert.deepEqual(selected(input).map(d => d.action), ["retain", "reuse", "blocked", "blocked"]);
});

test("native blocks unsafe disclosure, publication, unrelated engines, and role downgrades", () => {
  const input = native(fact("a", "recommendation"));
  for (const changes of [{ data: "regulated" }, { scope: "other" }, { tools: ["other"] }, { endpoint: "external" }]) {
    assert.equal(selected(native({ ...input.tasks[0], ...changes }))[0].action, "blocked");
  }
  for (const constraint of [
    { engine: "claude" }, { pin: { effort: "low" } }, { history: { model: astra, effort: "medium" } },
    { owner: { worker: "stale", model: "new/model", effort: "high" } },
    { pin: { model: "new/model", provider: "new", originalUser: "true" } },
  ]) {
    const result = invoke({ ...input, constraints: [{ id: "a", ...constraint }] });
    assert.equal(result.decisions?.[0].action ?? result.action, "blocked");
  }
  input.access[0].providers = ["new"];
  assert.equal(selected(input)[0].action, "blocked");
  input.tasks = [fact("a")];
  assert.equal(selected(input)[0].model, "new/model");
});

test("native rejects routing hints, missing dependencies, duplicate IDs, cycles and foreign clients", () => {
  const a = fact("a");
  const input = native(a);
  for (const key of ["operation", "judgment", "model", "effort", "candidates", "pin"]) {
    assert.equal(invoke(native({ ...a, [key]: "architecture" })).action, "blocked");
  }
  for (const invalid of [{ client: "claude" }, { host: { routes: [] } }, { tasks: [a, a] },
    { tasks: [{ ...a, dependencies: ["missing"] }] },
    { tasks: [{ ...a, dependencies: ["b"] }, { ...fact("b"), dependencies: ["a"] }] }]) {
    assert.equal(invoke({ ...input, ...invalid }).action, "blocked");
  }
  assert.equal(invoke(input, "verify").action, "blocked");
});

test("native protects required reviewers and active writers through checkpoints", () => {
  const review = fact("review", "finding");
  const implementation = { ...fact("build", "code"), effects: ["write"] };
  const repair = { ...fact("fix", "repair"), effects: ["write"] };
  const input = native(review, implementation, repair);
  const owner = { worker: "same", model: astra, effort: "xhigh" };
  input.constraints = [{ id: "review", review: "adversarial", owner: { ...owner, independent: true } },
    { id: "fix", owner }];
  const [held, active, invalid] = selected(input);
  assert.equal(held.action, "defer");
  assert.equal(active.action, "retain");
  assert.equal(invalid.action, "blocked");
  const pair = native(review, fact("second", "adversarial-finding"));
  pair.constraints = [input.constraints[0], { ...input.constraints[0], id: "second" }];
  assert.ok(selected(pair).every(d => d.action === "blocked"));
  pair.results = pair.tasks.map(t => ({ id: t.id, check: "evidence", status: "passed" }));
  assert.ok(selected(pair).every(d => d.action === "blocked"));
  pair.constraints[1].owner = { ...owner, independent: true, worker: "other", effort: "medium" };
  assert.deepEqual(selected(pair).map(d => d.action), ["reuse", "blocked"]);
  input.results = [{ id: "fix", check: "evidence", status: "passed" }];
  assert.equal(selected(input)[0].action, "defer");
  input.constraints.pop();
  assert.equal(selected(input)[0].action, "assign");
  input.constraints[0].owner.worker = "separate";
  const retained = selected(input)[2];
  assert.deepEqual([retained.action, retained.operation, retained.target], ["retain", "adversarial", "high"]);
  input.constraints.shift();
  input.results = [{ id: "review", check: "evidence", status: "failed", conflict: "reasoning" }];
  assert.equal(selected(input)[2].target, "high");
});

test("native selects only inherited settings that meet the work and honors scoped non-starts", () => {
  const input = native(fact("a"), fact("b"), fact("c"), fact("d"));
  const attempt = { model: "new/model", outcome: "not-started" };
  input.constraints = [
    { id: "a", history: { model: astra, effort: "xhigh" } },
    { id: "b", attempts: [attempt] },
    { id: "c", attempts: [{ ...attempt, outcome: "timeout" }] },
    { id: "d", pin: { model: attempt.model }, attempts: [attempt] },
  ];
  const [inherited, alternative, ambiguous, pinned] = selected(input);
  assert.deepEqual([inherited.model, inherited.effort], [astra, "xhigh"]);
  assert.equal(alternative.model, astra);
  assert.equal(ambiguous.action, "blocked");
  assert.equal(pinned.action, "blocked");
});

test("one assignment format works without configuration and honors repository off", t => {
  const dir = home(t);
  const inputs = [native(fact("a", "plan")), request([unit("a", "plan")])];
  const git = join(dir, ".git");
  for (const input of inputs) {
    const result = invoke(input, "select", { dir });
    const [d] = result.decisions;
    assert.deepEqual([d.ids, d.operation, d.target, d.model], [["a"], "planning", "high", astra]);
    assert.equal("version" in result, false);
    assert.equal(JSON.stringify(result).includes("ponytail"), false);
    for (const extra of [{ version: 1 }, { version: 2 }, { ponytail: "ultra" }]) {
      assert.equal(invoke({ ...input, ...extra }, "select", { dir }).reason, "invalid-request");
    }
  }
  assert.equal(invoke({}, "protocol", { dir }).action, "blocked");
  mkdirSync(git);
  writeFileSync(join(git, "railyard-off"), git);
  for (const input of inputs) assert.equal(invoke(input, "select", { dir }).reason, "repository-off");
});

test("native host applies exact spawn_agent arguments, keeps owners and reassesses changed work", () => {
  const input = native(fact("a", "comparison"));
  const [fresh] = selected(input);
  assert.deepEqual(fresh.args, { fork_turns: "none", model: "new/model", reasoning_effort: "medium" });
  const owner = { worker: "w", model: fresh.model, effort: fresh.effort };
  input.constraints = [{ id: "a", owner }];
  const [active] = selected(input);
  assert.equal(active.worker, owner.worker);
  assert.ok(!("args" in active));
  input.tasks[0].outputs.push("design");
  assert.equal(selected(input)[0].reason, "checkpoint-owner");
  input.constraints = [];
  assert.deepEqual(selected(input)[0].args, { fork_turns: "none", model: astra, reasoning_effort: "high" });
  input.constraints = [{ id: "a", history: { model: astra, effort: "high" } }];
  assert.deepEqual(selected(input)[0].args, { fork_turns: "all" });
  // A passing output check needs no launch receipt or observed settings.
  input.results = [{ id: "a", check: "evidence", status: "passed" }];
  assert.equal(selected(input)[0].action, "reuse");
});

test("native host preserves attempts and authority across a stale listing refresh", () => {
  const input = native(fact("a", "comparison"));
  const [{ model }] = selected(input);
  const attempt = { model, outcome: "not-started" };
  const rule = { id: "a", attempts: [attempt] };
  input.constraints = [rule];
  input.models[1] = { model: "replacement", levels };
  assert.equal(selected(input)[0].args.model, "replacement");
  rule.pin = { model };
  assert.equal(selected(input)[0].action, "blocked");
  delete rule.pin;
  for (const outcome of ["refusal", "denied", "timeout", "infrastructure"]) {
    attempt.outcome = outcome;
    const [held] = selected(input);
    assert.equal(held.action, "blocked");
    assert.ok(!("args" in held));
  }
  attempt.outcome = "not-started";
  rule.attempts.push({ model: "replacement", outcome: "not-started" });
  assert.equal(selected(input)[0].action, "blocked");
});

test("aggregate recovery rejects route injection and missing associations for quota recovery", () => {
  for (const command of ["due", "watch"]) {
    for (const quota of [{ associations: [], routes: [] }, { readers: [{ account: "direct" }] }]) {
      const input = { client: "codex", quota };
      assert.equal(invoke(input, command).reason, "invalid-request");
    }
  }
});

test("native due leaves an overdue aggregate hold untouched with only a direct reader", t => {
  const dir = home(t);
  const meter = join(dir, "meter");
  writeFileSync(meter, "#!/bin/sh\necho read >> counter\n", { mode: 0o700 });
  const input = native(fact("a", "code"));
  input.constraints = [{ id: "a", pin: { model: astra } }];
  input.quota = { associations: [{ ...gateway, model: astra }], readings: [exhausted],
    readers: [{ account: "direct", allowance: gateway.allowance }] };
  assert.equal(invoke(input, "select", { dir, meter }).decisions[0].action, "blocked");
  delete input.quota.readings;
  const options = { dir, meter, time: now + 3601 };
  const due = invoke({ client: "codex", quota: input.quota }, "due", options);
  assert.deepEqual([due.overdue, due.missing, due.due, due.recovered], [1, 1, [], 0]);
  const held = invoke(input, "select", options);
  assert.deepEqual([held.overdue, held.decisions[0].action], [1, "blocked"]);
  assert.equal(existsSync(join(dir, "counter")), false);
});

test("native host withholds replacement until checkpoint release in either direction", () => {
  const input = native(fact("a", "code"));
  input.tasks[0].effects = ["write"];
  input.tasks[0].checks.push("remaining");
  input.results = [{ id: "a", check: "evidence", status: "passed" }];
  const [{ model, effort }] = selected(input);
  const rule = { id: "a", engine: "codex", owner: { worker: "first", model, effort } };
  input.constraints = [rule];
  input.tasks[0].outputs = ["architecture"];
  const [held] = selected(input);
  assert.equal(held.reason, "checkpoint-owner");
  assert.ok(!held.args);
  // After the native interrupt, keep ownership until outstanding effects are reconciled.
  assert.equal(selected(input)[0].action, "blocked");
  delete rule.owner;
  const [up] = selected(input);
  assert.deepEqual(up.args, { fork_turns: "none", model: astra, reasoning_effort: "high" });
  rule.owner = { worker: "second", model: up.model, effort: up.effort };
  input.tasks[0].outputs = ["tests"];
  const [pending] = selected(input);
  assert.equal(pending.action, "retain");
  assert.ok(!pending.args);
  delete rule.owner;
  assert.deepEqual(selected(input)[0].args, { fork_turns: "none", model, reasoning_effort: "medium" });
  rule.pin = { model: astra, effort: "xhigh" };
  assert.deepEqual(selected(input)[0].args, { ...up.args, reasoning_effort: "xhigh" });
});

test("native selection uses observed complete outcomes and ignores unreported settings", t => {
  const dir = home(t);
  const input = native(fact("a", "code"));
  input.models.reverse();
  delete input.models[1].default;
  const choose = () => invoke(input, "select", { dir }).decisions[0];
  assert.equal(choose().model, astra);
  function record(id, model, work, effort) {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, "selection-data.mjs"), "merge"], {
      env: { RAILYARD_ROUTING_HOME: dir }, encoding: "utf8", timeout: 5000,
      input: JSON.stringify({ id, kind: "job", workload: "implementation", check: "evidence",
        harness: "codex", observed: { model, effort }, accepted: true, repaired: false, work, elapsed: 5 }),
    });
    assert.equal(result.status, 0, result.stderr);
  }
  record("first", astra, 20, "medium");
  record("unknown", "new/model", 1);
  assert.equal(choose().model, astra);
  record("second", "new/model", 10, "medium");
  assert.equal(choose().args.model, "new/model");
  assert.doesNotMatch(JSON.stringify(choose()), /elapsed|work|demand|price|cost|proxy|savings/);
  input.models[1] = { provider: "deepseek", model: "deepseek-flash", levels: ["medium"] };
  record("intended-only", "deepseek-flash", 1, "medium");
  assert.equal(choose().model, astra);
  record("effective", "deepseek-flash", 8, "high");
  assert.deepEqual(choose().args, { fork_turns: "none", model: "deepseek-flash", reasoning_effort: "medium" });
});

test("native due and watch share cached holds and call the aggregate reader only at recovery", t => {
  for (const command of ["due", "watch"]) {
    const dir = home(t);
    const input = native(fact("a", "code"));
    input.constraints = [{ id: "a", pin: { model: astra } }];
    input.quota = { associations: [{ ...gateway, model: astra }], readings: [exhausted],
      readers: [{ ...gateway, adapter: "ocx", until: now + 7200 }] };
    const meter = join(dir, "meter");
    writeFileSync(meter, `#!/bin/sh
echo read >> counter
echo '${JSON.stringify(refill(now + 3600))}'
`, { mode: 0o700 });
    const options = { dir, meter, time: now + 3600 };
    const first = invoke(input, "select", { dir, meter });
    assert.equal(first.decisions[0].action, "blocked");
    assert.equal(first.next, options.time);
    delete input.quota.readings;
    input.quota.associations[0].metadata = "optional";
    assert.equal(invoke(input, "select", options).decisions[0].action, "blocked");
    assert.ok(!existsSync(join(dir, "counter")));
    const recovery = { client: "codex", quota: input.quota };
    assert.equal(invoke(recovery, command, options).recovered, 1);
    assert.equal(invoke(input, "select", options).decisions[0].args.model, astra);
    assert.equal(readFileSync(join(dir, "counter"), "utf8"), "read\n");
  }
});

test("Claude documentation uses the same tasks, dependencies and review gates as Codex", () => {
  const guide = readFileSync(join(import.meta.dirname, "../../../references/worker-inputs.md"), "utf8");
  const input = JSON.parse(guide.split("```json\n")[1].split("\n```")[0]);
  const [task] = input.tasks;
  const d = one(input);
  assert.deepEqual([d.tool, d.args.effort, d.ids], ["Agent", "medium", [task.id]]);
  input.tasks.push({ ...task, id: "review", outputs: ["finding"], dependencies: [task.id] });
  assert.deepEqual(selected(input).map(d => d.action), ["blocked", "blocked"]);
  input.results = [{ id: task.id, check: task.checks[0], status: "passed" }];
  assert.deepEqual(selected(input).map(d => d.action), ["reuse", "blocked"]);
});

function nativeExamples() {
  const guide = readFileSync(join(import.meta.dirname, "../../../references/native-selection.md"), "utf8");
  return [...guide.matchAll(/```json\n([\s\S]*?)\n *```/g)].map(m => JSON.parse(m[1]));
}

test("the documented delegated Blue review constraint selects a fresh reviewer and rejects an object", () => {
  const [, constraint] = nativeExamples();
  const input = blueRequest([["gpt-6-astra", ["proven"]]]);
  input.tasks[0].id = "review";
  input.constraints = [constraint];
  const [decision] = invoke(input).decisions;
  assert.deepEqual([decision.action, decision.tool, decision.args, decision.program], ["assign", "spawn_agent",
    { model: "gpt-6-astra", fork_turns: "none", reasoning_effort: "high" }, "daybreak_blue"]);
  assert.equal(constraint.review, "independent");
  constraint.review = { independent: true };
  assert.deepEqual(invoke(input), { action: "blocked", reason: "invalid-constraint" });
});

test("routine Blue review defaults agree with direct intake even when Medium is available", () => {
  const input = blueRequest([["gpt-6-astra", ["proven"]]], "finding", { model: "gpt-6-astra" });
  assert.equal(one(input).args.reasoning_effort, "high");
  input.host.sources[0].models[0].levels = ["medium"];
  assert.equal(one(input).action, "blocked");
});

test("native documentation example reserves checker and review before applying the actual call", () => {
  const [input, , call] = nativeExamples();
  const [selected, ...checks] = invoke(input).decisions;
  const { task_name, message, ...args } = call;
  assert.equal(task_name, selected.ids[0]);
  assert.deepEqual(selected.args, args);
  assert.deepEqual(checks.map(c => c.action), ["defer", "defer"]);
});

test("native quota stop requires release and reconciliation before continuing outstanding work", () => {
  const input = native(fact("done"), { ...fact("remaining", "code"), effects: ["write"], dependencies: ["done"] });
  input.results = [{ id: "done", check: "evidence", status: "passed" }];
  const model = "new/model";
  const rule = { id: "remaining", owner: { worker: "warm", model, effort: "medium" } };
  input.constraints = [rule];
  const next = () => selected(input)[1];
  assert.equal(next().worker, "warm");
  const stop = { model, outcome: "quota-stopped", released: true, reconciled: true };
  rule.attempts = [stop];
  assert.equal(next().action, "blocked");
  delete rule.owner;
  for (const change of [{ released: false }, { reconciled: false }, { released: "yes" }, { reconciled: undefined }]) {
    rule.attempts = [{ ...stop, ...change }];
    assert.equal(next().action, "blocked");
  }
  for (const outcome of ["429", "refusal", "denied", "timeout", "unknown"]) {
    rule.attempts = [stop, { model: "other", outcome }];
    assert.equal(next().action, "blocked");
  }
  rule.attempts = [stop];
  const [done, replacement] = selected(input);
  assert.equal(done.action, "reuse");
  assert.deepEqual(replacement.args, { fork_turns: "none", model: astra, reasoning_effort: "medium" });
  rule.owner = { worker: "successor", model: astra, effort: "medium" };
  assert.equal(next().worker, "successor");
  delete rule.owner;
  rule.pin = { model };
  assert.equal(next().action, "blocked");
  delete rule.pin;
  rule.engine = "claude";
  assert.equal(next().action, "blocked");
  delete rule.engine;
  input.tasks[1].endpoint = "external";
  assert.equal(next().action, "blocked");
  input.tasks[1].endpoint = "local";
  Object.assign(input.access[0], { billing: "metered", budget: "b", maximum: 5 });
  input.budgets = [{ id: "b", exclusive: true, limit: 10, committed: 6, reserved: 0 }];
  assert.equal(next().action, "blocked");
  Object.assign(input.budgets[0], { committed: 2, reserved: 5,
    reservations: [{ ids: ["remaining"], worker: "warm", model, effort: "medium", amount: 5 }] });
  assert.equal(next().action, "blocked");
  Object.assign(input.budgets[0], { reserved: 0, reservations: [] });
  assert.equal(next().args.model, astra);
});

test("native quota stop preserves shared pool and family holds across aliases", t => {
  for (const key of ["weekly", "family:astra"]) {
    const dir = home(t);
    const input = native(fact("a", "code"));
    input.models = [{ model: astra, levels }, { model: "other/astra", levels }];
    input.quota = { associations: input.models.map(({ model }) => ({ ...gateway, model })),
      readings: [{ ...exhausted, windows: { [key]: window(0) } }] };
    input.constraints = [{ id: "a", attempts: [{ model: astra, outcome: "quota-stopped", released: true, reconciled: true }] }];
    const next = () => invoke(input, "select", { dir }).decisions[0];
    assert.equal(next().action, "blocked");
    delete input.quota.readings;
    input.models.push({ model: "new/model", provider: "new", levels });
    input.quota.associations.push({ ...gateway, provider: "new", allowance: "elsewhere", model: "new/model" });
    assert.equal(next().args.model, "new/model");
  }
});

test("native keeps requested DeepSeek arguments and never launches an unadjustable row", () => {
  const input = native(fact("edit", "code"));
  const row = { provider: "deepseek", model: "deepseek-flash", levels: ["medium", "high"] };
  input.models = [row];
  const [choice] = selected(input);
  assert.deepEqual(choice.args, { fork_turns: "none", model: row.model, reasoning_effort: "medium" });
  assert.equal(choice.expectedEffort, "high");
  for (const levels of [[], ["ultra"]]) {
    input.models = [{ ...row, levels }];
    const [blocked] = selected(input);
    assert.equal(blocked.action, "blocked");
    assert.equal("args" in blocked, false);
    if (!levels.length) assert.equal(blocked.reason, "no-adjustable-effort");
  }
});

const policies = [{}, { mode: "baseline" }, { mode: "observe" }, { mode: "rollback" },
  ...["A", "B", "C"].map(policy => ({ mode: "trial", policy, probability: 0.5 }))];
function hostSelect(input, adaptive, extra) {
  const prepared = fixture(input);
  return selectBatch(prepared.input, { now, lookup: () => undefined, adaptive, resolveChoice: prepared.resolveChoice, ...extra });
}

test("guarded native modes protect transitive prerequisites before combining related tasks", async t => {
  const input = native(fact("edit", "code"), fact("free", "code"),
    { ...fact("tests", "tests"), dependencies: ["edit"] },
    { ...fact("review", "finding"), dependencies: ["tests"] });
  const pin = { model: "missing", provider: "new", originalUser: true };
  input.constraints = [{ id: "review", pin }];
  for (const policy of policies) {
    const adaptive = { ...policy, jobs: jobHistory([]) };
    const run = async () => {
      const prepared = fixture(input);
      return (await hostRoute(prepared.input, "select", { now, adaptive, lookup: () => undefined, resolveChoice: prepared.resolveChoice })).decisions;
    };
    const [edit, free, waiting, review] = await run();
    assert.equal(edit.reason, "required-check-unavailable");
    assert.equal(review.action, "blocked");
    for (const d of [edit, waiting, review]) assert.ok(!d.args);
    assert.deepEqual(free.ids, ["free"]);
    assert.ok(free.args);
    pin.model = "new/model";
    const available = await run();
    assert.deepEqual(available[0].ids, ["edit", "free"]);
    assert.ok(available[0].args);
    assert.equal(available.at(-1).action, "defer");
    pin.model = "missing";
  }
});

test("guarded capacity failure preserves the current writer and unrelated assignments", () => {
  const input = native(fact("active", "code"), fact("edit", "code"), fact("free", "code"),
    { ...fact("check", "acceptance"), dependencies: ["edit", "active"] });
  input.constraints = [{ id: "active", owner: { worker: "existing", model: "new/model", effort: "medium" } }];
  input.quota = { associations: [{ model: astra, ...gateway }] };
  const snapshot = { mode: () => "balanced", windows: () => ({ weekly: { remaining: 1 } }) };
  const lookup = () => ({ demand: { weekly: 2 } });
  for (const adaptive of policies) {
    const [active, edit, free, check] = hostSelect(input, adaptive, { snapshot, lookup }).decisions;
    assert.equal(active.worker, "existing");
    assert.equal(edit.action, "blocked");
    assert.equal(free.action, "assign");
    assert.equal(check.reason, "capacity");
  }
});

test("guarded native evidence can stop a misleading green edit, never authorize it", () => {
  const task = { ...fact("edit", "code"), effects: ["write"] };
  const input = native(task);
  input.results = [{ id: "edit", check: "evidence", status: "passed" }];
  const settled = { id: "edit", settled: "owner", check: "detecting", independent: true,
    consequence: "silent", reversible: false, context: "unknown" };
  for (const policy of policies) {
    const choose = row => hostSelect(input, { ...policy, evidence: [row] }).decisions[0];
    assert.equal(choose(settled).action, "reuse");
    assert.equal(choose({ ...settled, settled: "open" }).reason, "decision-required");
    assert.equal(choose({ ...settled, check: "weak" }).reason, "detecting-check-required");
    assert.equal(choose({ ...settled, change: "conflict" }).action, "defer");
  }
  const c = { mode: "trial", policy: "C", probability: 1 };
  const choose = (primary, answer) => hostSelect(input, { ...c, evidence: [primary], advice: [answer] }).decisions[0];
  assert.equal(choose({ ...settled, settled: "open" }, settled).action, "defer");
  assert.equal(choose(settled, { id: "edit", check: "weak" }).action, "defer");
  assert.equal(choose(settled, { id: "edit", refused: true }).action, "blocked");
  assert.equal(choose(settled, { id: "edit", model: astra }).action, "reuse");
  for (const evidence of [[settled, settled], [{ id: "alien" }], [{ ...settled, policy: "A" }]]) {
    assert.equal(hostSelect(input, { evidence }).action, "blocked");
  }
  for (const injected of [{ adaptive: c }, { policy: "A" }, { evidence: [settled] },
    { tasks: [{ ...task, evidence: settled }] }, { constraints: [{ id: "edit", mode: "trial" }] }]) {
    assert.equal(hostSelect({ ...input, ...injected }, {}).action, "blocked");
  }
});

test("guarded native routes intersect each member and reject interactive or conflicting proof", () => {
  const input = native(fact("a", "code"), fact("b", "code"));
  input.models[1].provider = "openai";
  const proof = { model: astra, provider: "openai", operations: ["implementation"], unattended: true, verified: true };
  const select = rows => hostSelect(input, { routes: [{ id: "b", native: rows }] }).decisions;
  assert.deepEqual(select([proof]).map(d => [d.ids, d.model]), [[["a", "b"], astra]]);
  const other = { ...proof, model: "new/model", provider: "new" };
  const routes = [{ id: "a", native: [proof] }, { id: "b", native: [other] }];
  assert.equal(hostSelect(input, { routes }).decisions[0].reason, "no-common-setting");
  for (const rows of [[], [proof, proof], [{ ...proof, unattended: false }], [{ ...proof, operations: [] }],
    [{ ...proof, provider: "new" }], [{ ...proof, verified: false }]]) {
    const [allowed, blocked] = select(rows);
    assert.equal(allowed.action, "assign");
    assert.equal(blocked.action, "blocked");
  }
  input.constraints = [{ id: "b", owner: { model: astra, provider: "other", effort: "medium", worker: "active" } }];
  assert.equal(hostSelect(input, {}).decisions[1].reason, "checkpoint-owner");
});

test("guarded host-only CLI is an independent public offer with no native launch arguments", async t => {
  const task = { ...fact("research", "comparison"), data: "public", tools: [] };
  const input = native(task);
  input.access[0].data.push("public");
  const cli = { model: "neon", provider: "example", effort: "medium", tool: "agy", authorized: true,
    verified: true, unattended: true, included: true, publicBrief: true, independent: true, toolsRestricted: true };
  const select = async (changes = {}, fields = {}) => {
    const adaptive = { routes: [{ id: task.id, native: [], cli, ...changes }], jobs: jobHistory([]) };
    const result = await hostRoute({ ...input, tasks: [{ ...task, ...fields }] }, "select", { adaptive });
    return result.decisions[0];
  };
  const offer = await select();
  assert.equal(offer.reason, "host-cli");
  assert.equal(offer.route, "cli");
  assert.equal(offer.args, undefined);
  for (const changes of [{ refused: true, native: undefined }, { requireMcp: true }, { cli: { ...cli, tool: "codex" } },
    { cli: { ...cli, verified: false } }, { cli: { ...cli, authorized: false } }]) {
    assert.equal((await select(changes)).action, "blocked");
  }
  for (const change of [{ data: "private" }, { effects: ["write"] }, { tools: ["repo"] }, { outputs: ["code"] }]) {
    assert.equal((await select({}, change)).action, "blocked");
  }
});

test("guarded observation stays private and a recorded trial cannot silently change allocation", () => {
  const task = { ...fact("edit", "code"), checks: ["suite-v1"] };
  const input = native(task);
  const evidence = [{ id: task.id, job: "job", consequence: "visible" }];
  const requested = { model: "new/model", provider: "new", route: "native", effort: "medium" };
  const start = { id: "start", job: "job", at: now, kind: "start", policy: "B", probability: 0.5,
    workload: "implementation", check: "suite-v1", harness: "codex", consequence: "visible", requested, observed: requested };
  const jobs = jobHistory([start]);
  let observed;
  const baseline = hostSelect(input, { evidence, jobs });
  const result = hostSelect(input, { mode: "observe", evidence, jobs }, { observe: row => { observed = row; } });
  assert.deepEqual(result, baseline);
  assert.equal(observed.decisions[0].action, "assign");
  assert.ok(!observed.decisions[0].args);
  const trial = { mode: "trial", evidence, jobs, policy: "B", probability: 0.5 };
  assert.equal(hostSelect(input, trial).decisions[0].action, "assign");
  for (const change of [{ policy: "A" }, { probability: 1 }]) {
    assert.equal(hostSelect(input, { ...trial, ...change }).decisions[0].reason, "assignment-changed");
  }
  const unrelated = jobHistory([{ ...start, task: "unrelated" }]);
  assert.equal(hostSelect(input, { ...trial, jobs: unrelated }).decisions[0].reason, "assignment-changed");
  const second = { ...input, tasks: [task, { ...task, id: "other" }] };
  assert.equal(hostSelect(second, { ...trial, evidence: [...evidence, { id: "other", job: "job" }] }).action, "blocked");
  const hold = jobHistory([start, { id: "done", job: "job", at: now, kind: "close", status: "accepted" },
    { id: "defect", job: "job", at: now, kind: "followup", defect: "serious" }]);
  input.constraints = [{ id: "edit", pin: { model: requested.model } }];
  for (const policy of policies) {
    assert.equal(hostSelect(input, { ...policy, evidence, jobs: hold }).decisions[0].action, "blocked");
  }
});

test("guarded host distinguishes an absent private history from an unreadable hold", t => {
  const dir = home(t);
  const input = native(fact("edit", "code"));
  assert.equal(invoke(input, "select", { dir }).decisions[0].action, "assign");
  writeFileSync(join(dir, "jobs-v1.json"), "{", { mode: 0o600 });
  assert.deepEqual(invoke(input, "select", { dir }), { action: "blocked", reason: "job-history-unavailable" });
});

test("guarded native held owner still reserves funds until a confirmed stop", () => {
  const input = native(fact("active", "code"), fact("extra", "tests"));
  input.constraints = [{ id: "active", owner: { worker: "worker", model: "new/model", effort: "medium" } }];
  Object.assign(input.access[0], { billing: "metered", budget: "cap", maximum: 5 });
  input.budgets = [{ id: "cap", limit: 5, committed: 0, reserved: 0, exclusive: true }];
  const [active, extra] = hostSelect(input, { routes: [{ id: "active", refused: true }] }).decisions;
  assert.equal(active.reason, "refusal");
  assert.equal(active.action, "blocked");
  assert.equal(extra.reason, "capacity");
});

test("guarded consequential edits require renewed judgment after a contradictory result", () => {
  const input = native({ ...fact("sync", "code"), effects: ["write"], checks: ["update-interleaving"] });
  input.results = [{ id: "sync", check: "update-interleaving", status: "failed", conflict: "contradiction" }];
  for (const mode of policies) {
    const choose = changes => hostSelect(input, { ...mode, evidence: [{ id: "sync", settled: "owner",
      check: "detecting", consequence: "silent", ...changes }] }).decisions[0];
    for (const changes of [{}, { change: "resolved" }, { reversible: false, consequence: "visible" }]) {
      const held = choose(changes);
      assert.equal(held.action, "defer");
      assert.equal(held.reason, "decision-required");
      assert.ok(!held.model && !held.args);
    }
    input.tasks[0].checks.push("earlier");
    input.results.unshift({ id: "sync", check: "earlier", status: "failed", conflict: "reasoning" });
    assert.equal(choose({}).reason, "decision-required");
    input.tasks[0].checks.pop();
    input.results.shift();
    const routine = choose({ reversible: true, consequence: "visible" });
    assert.deepEqual([routine.action, routine.effort], ["assign", "high"]);
  }
});
test("direct Antigravity gateway offers follow each model's own pool without a native launch", () => {
  const task = { ...fact("research", "comparison"), data: "public", tools: [] };
  const input = native(task);
  input.access[0].data.push("public");
  const fresh = { weekly: window(80, 100), "5h": window(90, 4) };
  const pressed = { ...fresh, weekly: window(30, 100) };
  const empty = { ...fresh, "5h": { remaining: 0, reset: null } };
  const neon = { model: "gemini-4-neon", effort: "medium" }, opus = { model: "claude-opus-5-6", effort: "medium" };
  const catalog = ["gemini-4-neon", "gemini-4-carbon", "gemini-4-hydrogen", "gemini-pro-orchestrator-neon",
    "gemini-pro-orchestrator-carbon", "gemini-pro-orchestrator-argon", "claude-opus-5-6", "claude-sonnet-5-6"]
    .flatMap(model => ["low", "medium", "high"].map(effort => ({ model, effort })));
  const gateway = { tool: "antigravity", offers: [neon, opus], authorized: true,
    verified: true, unattended: true, included: true, publicBrief: true, independent: true, toolsRestricted: true };
  const usage = (gemini, third, observedAt = now - 10) => ({ observedAt, pools: { gemini, "third-party": third },
    models: Object.fromEntries(catalog.map(({ model }) => [model, model.startsWith("gemini-") ? "gemini" : "third-party"])) });
  let mode = {};
  const select = (changes, row = {}, request = {}) => hostSelect({ ...input, ...request },
    { ...mode, routes: [{ id: task.id, native: [], gateway: { ...gateway, ...changes }, ...row }], jobs: jobHistory([]) }).decisions[0];
  const chosen = (...pools) => select({ usage: usage(...pools) });

  // Trial ranking sees the same per-pool exhaustion and pressure, with every advertised pair offered.
  for (mode of [{}, { mode: "trial", policy: "B", probability: 1 }]) {
    for (const [pools, family] of [[[empty, fresh], /^claude-/], [[fresh, empty], /^gemini-/],
      [[pressed, fresh], /^claude-/], [[fresh, pressed], /^gemini-/]]) {
      const wide = select({ usage: usage(...pools), offers: catalog });
      assert.deepEqual([wide.action, wide.route, wide.args], ["defer", "gateway", undefined]);
      assert.match(wide.model, family);
      assert.equal(chosen(...pools).model, family.test(opus.model) ? opus.model : neon.model);
    }
    assert.equal(chosen(empty, empty).action, "blocked");
  }
  mode = {};
  const traces = [];
  hostSelect(input, { routes: [{ id: task.id, native: [], gateway: { ...gateway, usage: usage(empty, fresh) } }],
    jobs: jobHistory([]) }, { trace: row => traces.push(row) });
  assert.deepEqual(traces[0].eligible, [{ route: "gateway", provider: "antigravity", ...opus }]);
  assert.deepEqual(traces[0].excluded.filter(row => row.pair.route === "gateway"),
    [{ pair: { route: "gateway", provider: "antigravity", ...neon }, reason: "exhausted" }]);

  const offer = chosen(empty, fresh);
  assert.deepEqual([offer.action, offer.reason, offer.route, offer.model, offer.effort, offer.args],
    ["defer", "host-gateway", "gateway", opus.model, "medium", undefined]);
  assert.equal(chosen(fresh, empty).model, neon.model);
  assert.equal(chosen(fresh, { ...fresh, weekly: window(0, 100) }).model, neon.model);
  assert.equal(chosen(pressed, fresh).model, opus.model);
  assert.equal(chosen(fresh, pressed).model, neon.model);
  const unstarted = { remaining: 100, reset: null, unstarted: true };
  assert.equal(chosen({ ...fresh, "5h": unstarted }, empty).model, neon.model);
  assert.equal(chosen({ ...fresh, "5h": { remaining: 100, reset: null } }, empty).action, "blocked");
  const pin = { constraints: [{ id: task.id, pin: { model: neon.model } }] };
  assert.equal(select({ usage: usage(pressed, fresh) }, {}, pin).model, neon.model);
  assert.equal(select({ usage: usage(empty, fresh) }, {}, pin).action, "blocked");

  // Required MCP admits only the gateway. A usable CLI or native listing never substitutes.
  const cli = { ...gateway, model: "neon", provider: "example", effort: "medium", tool: "agy" };
  delete cli.offers;
  assert.equal(select({ usage: usage(fresh, fresh) }, { requireMcp: true, native: undefined }).reason, "host-gateway");
  assert.equal(select({ usage: usage(empty, empty) }, { requireMcp: true, native: undefined, cli }).action, "blocked");
  assert.equal(select({ usage: usage(empty, empty) }, { cli }).reason, "host-cli");

  for (const changes of [{}, { usage: usage(empty, empty) }, { usage: usage(fresh, fresh, now - 300) },
    { usage: usage(fresh, fresh, now + 1) }, { usage: usage(null, { ...fresh, unavailable: true }) },
    { usage: usage({ weekly: fresh.weekly }, { ...fresh, weekly: window(80, 200) }) },
    { usage: usage(fresh, fresh), offers: [{ model: "gpt-6", effort: "medium" }] },
    { usage: usage(fresh, fresh), offers: [{ model: neon.model, effort: "turbo" }] },
    { usage: usage(fresh, fresh), tool: "other" }, { usage: usage(fresh, fresh), verified: false },
    { usage: usage(fresh, fresh), authorized: false }]) {
    assert.equal(select(changes).action, "blocked");
  }
  assert.equal(select({ usage: usage(fresh, fresh) }, { refused: true }).action, "blocked");
  for (const change of [{ data: "private" }, { effects: ["write"] }, { tools: ["repo"] }, { outputs: ["code"] }]) {
    assert.equal(select({ usage: usage(fresh, fresh) }, {}, { tasks: [{ ...task, ...change }] }).action, "blocked");
  }
  for (const changes of [{ offers: [neon, neon] }, { offers: [] }, { usage: [] }, { provider: "anthropic" }]) {
    assert.equal(hostSelect(input, { routes: [{ id: task.id, gateway: { ...gateway, ...changes } }] }).reason, "invalid-host");
  }

  // The helper's lookup must agree for the offered ID. Explicit dependence closes the shared gate.
  for (const models of [undefined, {}, { [neon.model]: null, [opus.model]: null },
    { [neon.model]: "third-party", [opus.model]: "gemini" }]) {
    assert.equal(select({ usage: { ...usage(fresh, fresh), models } }).action, "blocked");
  }
  const dependent = [{ id: task.id, independent: false }];
  const guarded = extra => hostSelect(input, { ...extra, jobs: jobHistory([]),
    routes: [{ id: task.id, native: [], gateway: { ...gateway, usage: usage(fresh, fresh) } }] }).decisions[0];
  assert.equal(guarded({}).reason, "host-gateway");
  assert.equal(guarded({ evidence: dependent }).action, "blocked");
  assert.equal(guarded({ mode: "trial", policy: "C", probability: 1, advice: dependent }).action, "blocked");

  // An unmetered CLI peer has unknown pressure. It must not hide a nearly empty direct pool.
  mode = { mode: "trial", policy: "B", probability: 1 };
  const nearlyEmpty = usage({ ...fresh, weekly: window(90, 100) }, { ...fresh, weekly: window(3, 100) });
  assert.equal(select({ usage: nearlyEmpty }).model, neon.model);
  assert.notEqual(select({ usage: nearlyEmpty }, { cli: { ...cli, model: "zz-cli" } }).model, opus.model);
  mode = {};

  // Equal pools share a batch by pool, so six Gemini IDs cannot crowd out two Claude IDs.
  const carbon = { model: "gemini-4-carbon", effort: "medium" };
  const spread = hostSelect({ ...input, tasks: [task, { ...task, id: "second" }] }, { jobs: jobHistory([]),
    routes: [task.id, "second"].map(id => ({ id, native: [],
      gateway: { ...gateway, offers: [neon, carbon, opus], usage: usage(fresh, fresh) } })) }).decisions;
  // Which task gets which pool is a stable per-batch draw.
  assert.deepEqual(spread.map(d => d.model).toSorted(), [opus.model, neon.model].toSorted());

  // Each offered task stays its own job and never borrows the other's native listing.
  const other = { ...task, id: "second" };
  const both = hostSelect({ ...input, tasks: [task, other] }, { jobs: jobHistory([]), routes: [task, other].map(({ id }) =>
    ({ id, native: [], gateway: { ...gateway, usage: usage(fresh, empty) } })) }).decisions;
  assert.deepEqual(both.map(d => [d.ids, d.action, d.route, d.model]),
    [[[task.id], "defer", "gateway", neon.model], [["second"], "defer", "gateway", neon.model]]);
});

test("a known native forecast shortfall ranks behind a healthy direct gateway pool in trial", () => {
  const task = { ...fact("research", "comparison"), data: "public", tools: [] };
  const primary = { ocxPool: "one", provider: "openai", allowance: "common" };
  const input = { ...native(task), models: [{ model: astra, provider: "openai", levels: ["medium"] }],
    access: [{ scope: "shared", data: ["public"], tools: [] }], quota: { associations: [{ ...primary, model: astra }] } };
  const healthy = { weekly: window(90, 100), "5h": window(90, 4) };
  const gateway = { tool: "antigravity", offers: [{ model: "gemini-4-neon", effort: "medium" }],
    usage: { observedAt: now - 10, pools: { gemini: healthy }, models: { "gemini-4-neon": "gemini" } },
    authorized: true, verified: true, unattended: true, included: true, publicBrief: true, independent: true, toolsRestricted: true };
  const snapshot = { mode: () => "balanced",
    windows: () => ({ weekly: { remaining: 90, observedAt: now - 1, reset: now + 3000, seconds: 604800 } }) };
  const select = forecast => selectBatch(input, { now, snapshot, lookup: () => ({ demand: { weekly: 2 } }),
    adaptive: { mode: "trial", policy: "B", probability: 1, jobs: jobHistory([]), forecast,
      routes: [{ id: task.id, gateway }] } }).decisions[0];
  const row = { ...primary, window: "weekly", observedAt: now - 1, reset: now + 3000, refill: "fixed" };
  assert.equal(select([{ ...row, upcoming: 0 }]).action, "assign");
  const pressed = select([{ ...row, upcoming: 90 }]);
  assert.deepEqual([pressed.action, pressed.route, pressed.model], ["defer", "gateway", "gemini-4-neon"]);
});

const mediaWork = ["3d-modeling", "video-processing", "audio-processing"];

test("bound media processing outputs require Astra at the routine effort without fallback", () => {
  for (const operation of mediaWork) {
    const input = request([unit("one", operation)]);
    const routine = one(input);
    assert.deepEqual([routine.action, routine.model, routine.effort], ["assign", astra, "medium"]);
    input.results = [failed(input.tasks[0].id, "semantic")];
    assert.deepEqual([one(input).model, one(input).effort], [astra, "high"]);
    delete input.results;
    input.constraints = [{ id: "one", pin: { model: astra, effort: "xhigh" } }];
    assert.deepEqual([one(input).model, one(input).effort], [astra, "xhigh"]);
    input.constraints = [{ id: "one", pin: { model: "opus" } }];
    assert.deepEqual([one(input).action, one(input).reason], ["blocked", "role-conflict"]);
    input.constraints = [{ id: "one", pin: { model: "opus", provider: "opus", originalUser: true } }];
    assert.equal(one(input).reason, "catalog-unconfirmed");
    // The original user can name any live confirmed model. The role floor still applies.
    const named = structuredClone(input);
    named.host.sources[0].models[1].provider = "opus";
    const chosen = one(named);
    assert.deepEqual([chosen.action, chosen.model, chosen.effort, chosen.namedWorker], ["assign", "opus", "medium", true]);
    const receipt = { origin: "runtime", worker: "w", id: "one", model: "opus", effort: "medium", route: chosen.route, provider: "opus" };
    const check = changes => invoke({ decision: chosen, revision: "r1", worker: "w", receipt: { ...receipt, ...changes } }, "verify").reason;
    assert.deepEqual([check({}), check({ provider: undefined })], ["runtime-unverified", "reconnect-by-id"]);
    named.host.routes[1].proof = "delegated";
    assert.match(one(named).reason, /unsupported-launch/);
    named.host.routes[1].proof = "guarantee";
    named.constraints[0].pin.effort = "low";
    assert.equal(one(named).action, "blocked");
    delete named.constraints[0].pin.effort;
    named.quota.readings = [reading({ weekly: window(26, 96) }, "a1")];
    assert.equal(one(named).action, "assign");
    named.quota.readings = [reading({ weekly: window(0) }, "a1")];
    assert.equal(one(named).action, "blocked");
    delete named.constraints[0].pin.provider;
    assert.equal(one(named).reason, "invalid-pin");
    delete input.constraints;
    input.quota.readings = [reading({ weekly: window(0) })];
    const held = one(input);
    assert.equal(held.action, "blocked");
    assert.ok(!held.model && !held.args);
    // A reserve hold defers routine work while required media work proceeds.
    input.quota.readings = [reading({ weekly: window(26, 96) })];
    const reserved = one(input);
    assert.deepEqual([reserved.action, reserved.model, reserved.effort], ["assign", astra, "medium"]);
    const routineOnly = request([unit("one")], models.slice(0, 1));
    routineOnly.quota.readings = input.quota.readings;
    assert.match(one(routineOnly).reason, /reserve/);
    const missing = one(request([unit("one", operation)], models.slice(1)));
    assert.equal(missing.action, "blocked");
    assert.ok(!missing.model && !missing.args);
    const mixed = invoke(request([unit("media", operation), unit("plain"), unit("design", "design")])).decisions;
    const setting = id => { const d = mixed.find(d => d.ids.includes(id)); return [d.model, d.effort]; };
    assert.deepEqual([setting("media"), setting("design"), setting("plain")[1]],
      [[astra, "medium"], [astra, "high"], "medium"]);
  }
  for (const operation of ["video", "media", "render.mp4", "3d"]) {
    assert.equal(invoke(request([unit("one", operation)])).reason, "invalid-request");
  }
});

test("native media outputs lock Astra independently of the role floor", async () => {
  const pick = input => { const [d] = selected(input); return [d.action, d.operation, d.model, d.effort]; };
  for (const output of mediaWork) {
    assert.deepEqual(pick(native(fact("one", output))), ["assign", "implementation", astra, "medium"]);
    for (const weaker of ["documentation", "integration", "fact", "tests", "code"]) {
      assert.deepEqual(pick(native(fact("one", weaker, output))), ["assign", "implementation", astra, "medium"]);
    }
    assert.deepEqual(pick(native(fact("one", output, "design"))).slice(2), [astra, "high"]);
    assert.deepEqual(pick(native(fact("one", output, "architecture"))).slice(2), [astra, "high"]);
    const conflict = native(fact("one", output));
    conflict.results = [{ id: "one", check: "evidence", status: "failed", conflict: "reasoning" }];
    assert.deepEqual(pick(conflict).slice(2), [astra, "high"]);
    const pinned = native(fact("one", output));
    pinned.constraints = [{ id: "one", pin: { effort: "xhigh" } }];
    assert.deepEqual(pick(pinned).slice(2), [astra, "xhigh"]);
    pinned.constraints = [{ id: "one", pin: { model: "new/model" } }];
    assert.deepEqual(selected(pinned).map(d => [d.action, d.reason]), [["blocked", "role-conflict"]]);
    pinned.constraints = [{ id: "one", pin: { model: "new/model", provider: "new", originalUser: true } }];
    assert.deepEqual(pick(pinned), ["assign", "implementation", "new/model", "medium"]);
    pinned.constraints = [{ id: "one", pin: { model: "new/model", originalUser: true } }];
    assert.equal(one(pinned).reason, "invalid-pin");
    const missing = native(fact("one", output));
    missing.models.pop();
    const unauthorized = native(fact("one", output));
    unauthorized.access[0].providers = ["new"];
    unauthorized.models[1].provider = "openai";
    for (const input of [missing, unauthorized]) {
      const [d] = selected(input);
      assert.equal(d.action, "blocked");
      assert.ok(!d.model && !d.args);
    }
    const grouped = native(fact("media", output), fact("plain", "code"), fact("other", "code"));
    for (const policy of policies) {
      const { decisions } = await hostSelect(grouped, { ...policy, jobs: jobHistory([]) });
      const media = decisions.find(d => d.ids.includes("media"));
      assert.deepEqual([media.ids, media.model, media.effort], [["media"], astra, "medium"]);
    }
    const task = { ...fact("one", output), checks: ["case-v1"] };
    const open = { settled: "open", reversible: true, independent: true, check: "detecting", consequence: "visible" };
    assert.deepEqual(guardDecision({ task, evidence: open }), { action: "defer", reason: "decision-required" });
    assert.equal(guardDecision({ task: fact("one", "fact"), evidence: open }), undefined);
  }
  for (const output of ["video", "media", "clip.mp4", "3d"]) {
    assert.equal(invoke(native(fact("one", output))).reason, "invalid-request");
  }
});

test("T3 and native callers share grants and capacity while a missing required route stays blocked", () => {
  const data = request([unit("native")], [astra]);
  const snapshot = { mode: () => "balanced", windows: () => ({}) };
  const select = () => selectBatch(data, { now, snapshot, lookup: () => undefined, authorizeT3: () => true }).decisions;
  const baseline = select()[0];
  data.host.checked = true;
  data.host.session = "parent";
  const provider = { providerInstanceId: "main", driverKind: "codex",
    canRunChildTask: true, canRunCrossProviderChildTask: true, constraints: [],
    models: [{ id: astra, options: [{ id: "reasoningEffort", values: levels }] }] };
  const capabilities = { parentThreadId: "parent", inheritedProviderInstanceId: "main",
    interactionMode: "default", runtimeMode: "full-access",
    features: { appOwnedSubagents: true, asyncPolling: true, cancellation: true,
      threadManagement: true, incrementalThreadRead: true },
    providers: [provider, { ...provider, providerInstanceId: "secondary" }] };
  const t3 = data.host.t3 = { environmentId: "local", projectId: "demo", revision: "r1", checkedAt: now,
    base: "a".repeat(40), workspace: "b".repeat(64), capabilities, requests: [] };
  const grant = { permission: "child", transport: "t3", host: "local", projectId: "demo", scope: "project",
    providerInstanceIds: ["main", "secondary"], tools: ["repo"], data: ["private"], effects: [],
    endpoints: ["local"], billing: "included" };
  data.host.grants.push(grant);
  assert.equal(select()[0].route, baseline.route);
  data.tasks.push(unit("delegate"));
  const assignment = { id: "delegate", attempt: "one", purpose: "work", permission: "child",
    providerInstanceId: "secondary", isolation: "shared" };
  t3.requests.push(assignment);
  data.constraints.push({ id: assignment.id, pin: { model: astra, transport: "t3" }, source: { id: assignment.id, ref: "request" } });
  const second = () => select().find(d => d.ids.includes("delegate"));
  const bound = second();
  assert.equal(bound.args.target.providerInstanceId, "secondary");
  assignment.providerInstanceId = "main";
  assert.notEqual(second().route, bound.route);
  assignment.providerInstanceId = "secondary";
  grant.providerInstanceIds = ["secondary"];
  Object.assign(grant, { provider: "openai", model: astra, capacity: { account: "a0", allowance: "pool" } });
  snapshot.mode = r => r.account === "a0" && r.allowance === "pool" ? "exhausted" : "balanced";
  assert.ok(select().every(d => d.action === "blocked" && d.reason.includes("exhausted")));
  snapshot.mode = () => "balanced";
  delete data.host.t3;
  assert.equal(second().action, "blocked");
  assert.equal(select().find(d => d.ids.includes("native")).route, baseline.route);
});
