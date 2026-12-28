// Regression scenarios reuse earlier work scopes. All allowance snapshots are fixtures.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { agySource, recover, snapshot } from "./recovery.mjs";
import { forecastQuota } from "./quota-forecast.mjs";
import { allowance, pooledReading } from "./quota.mjs";

const helper = fileURLToPath(new URL("./quota.mjs", import.meta.url));
const now = Math.floor(Date.now() / 1000);
const window = (remaining, hours = 1) => ({ remaining, reset: now + hours * 3600 });
const openai = { provider: "openai", weekly: window(12) };
const anthropic = { provider: "anthropic", weekly: window(95) };
const gemini = { provider: "gemini", weekly: window(80), "5h": window(90) };
const capacity = [openai, anthropic, gemini];

function place(fields) {
  const request = {
    task: "implementation", independent: true, checkable: true,
    observedAt: now, eligible: ["gemini", "anthropic", "openai"], capacity, ...fields,
  };
  // A native host can supply the windows without installing any provider CLI.
  const result = JSON.parse(execFileSync(process.execPath, [helper, "place"], {
    env: { PATH: "" }, input: JSON.stringify(request), encoding: "utf8", timeout: 5000,
  }));
  return [result.action, result.provider, result.model, result.effort];
}

const retain = ["retain", null, null, null];
const blocked = ["blocked", null, null, null];
const neon = ["assign", "gemini", "neon", "medium"];
const opus = ["assign", "anthropic", "opus", "medium"];

test("#113 single Mergify instruction edit and #114 coupled cross-client policy stay with their owner", () => {
  assert.deepEqual(place({ task: "mechanical", small: true }), retain);
  assert.deepEqual(place({ complex: true, independent: false }), retain);
  assert.deepEqual(place({ checkable: false }), retain);
});

test("#115 independent Persistent deadline tests use qualified capacity after the contract is fixed", () => {
  assert.deepEqual(place({ task: "tests" }), neon);
  assert.deepEqual(place({ task: "tests", capacity: [...capacity].reverse() }), neon);
  assert.deepEqual(place({ task: "tests", eligible: ["openai", "anthropic"] }), opus);
  assert.deepEqual(place({ task: "tests", capacity: [anthropic, { ...gemini, "5h": window(0) }] }), opus);
});

test("reset pressure and both Gemini windows matter even with a healthy weekly balance", () => {
  assert.deepEqual(place({ capacity: [anthropic, { ...gemini, weekly: window(80, 160) }] }), opus);
  for (const provider of [openai, anthropic]) {
    const capped = { ...provider, weekly: window(90), "5h": window(0) };
    assert.deepEqual(place({ capacity: [capped] }), retain);
  }
  for (const short of [null, window(70, -1), window(100, 6)]) {
    assert.deepEqual(place({ capacity: [{ ...gemini, "5h": short }] }), retain);
  }
});

test("without OCX, native evidence still selects effort and ambiguous or stale evidence stays local", () => {
  const solo = [{ ...openai, weekly: window(95) }];
  assert.deepEqual(place({ capacity: solo }), ["assign", "openai", "astra", "medium"]);
  assert.deepEqual(place({ capacity: solo, complex: true }), ["assign", "openai", "astra", "high"]);
  for (const values of [undefined, [], [gemini, gemini], [{ ...openai, weekly: window(0) }]]) {
    assert.deepEqual(place({ capacity: values }), retain);
  }
  assert.deepEqual(place({ observedAt: now - 301 }), retain);
  assert.deepEqual(place({ eligible: [] }), retain);
});

test("required roles keep their minimum effort on any available model and prefer Astra on a tie", () => {
  for (const task of ["integration", "review", "adversarial"]) {
    const effort = task === "review" ? "medium" : "high";
    const roomy = [{ ...openai, weekly: window(95) }, anthropic, gemini];
    assert.deepEqual(place({ task, independent: false, capacity: roomy }), ["assign", "openai", "astra", effort]);
    assert.deepEqual(place({ task }), neon.with(3, effort));
    assert.deepEqual(place({ task, eligible: ["anthropic"] }), opus.with(3, effort));
    assert.deepEqual(place({ task, eligible: ["openai"], capacity: [{ ...openai, weekly: window(0) }] }), blocked);
  }
});

test("a verified Astra review can proceed without telemetry but respects explicit unavailability", () => {
  const request = { task: "review", capacity: undefined };
  assert.deepEqual(place(request), ["assign", "openai", "astra", "medium"]);
  assert.deepEqual(place({ ...request, eligible: ["gemini"] }), neon);
  for (const status of [{ paused: true }, { unavailable: true }, { "5h": window(0) }, { monthly: window(0) }]) {
    assert.deepEqual(place({ ...request, eligible: ["openai"], capacity: [{ ...openai, ...status }, gemini] }), blocked);
  }
});

const flash = { provider: "flash", budgetFits: true };
const flashChoice = ["assign", "flash", "flash", "medium"];

test("verified accounts support the same independent tasks with or without windows", () => {
  for (const task of ["implementation", "tests", "mechanical"]) {
    const bid = { task, eligible: ["flash", "anthropic"], capacity: [anthropic, flash] };
    // Every provider gets Low for mechanical checks, Medium for routine work and High only for complex work.
    const fit = choice => choice.with(3, task === "mechanical" ? "low" : "medium");
    assert.deepEqual(place(bid), fit(flashChoice));
    assert.deepEqual(place({ ...bid, complex: true }), flashChoice.with(3, "high"));
    assert.deepEqual(place({ ...bid, capacity: [{ provider: "flash", weekly: window(80) }] }), fit(flashChoice));
    assert.deepEqual(place({ ...bid, capacity: [{ provider: "anthropic", budgetFits: true }] }), fit(opus));
    assert.deepEqual(place({ ...bid, eligible: ["anthropic"], complex: true }), opus.with(3, "high"));
    assert.deepEqual(place({ ...bid, eligible: ["anthropic"] }), fit(opus));
  }
  assert.deepEqual(place({ task: "review", eligible: ["flash"], capacity: [flash] }), flashChoice);
});

test("a budget cannot replace route checks, freshness or applicable limits", () => {
  const bid = { eligible: ["flash"], capacity: [flash] };
  for (const fields of [
    { paused: true }, { unavailable: true }, { budgetFits: false }, { budgetFits: "yes" },
    { weekly: null }, { weekly: window(0) }, { "5h": window(0) },
    { monthly: window(0) }, { unknownBudgetWindows: ["month"] }, { weekly: window(80), daily: window(0) },
  ]) {
    assert.deepEqual(place({ ...bid, capacity: [{ ...flash, ...fields }] }), retain);
  }
  assert.deepEqual(place({ ...bid, capacity: [flash, flash] }), retain);
  assert.deepEqual(place({ ...bid, observedAt: now - 301 }), retain);
  assert.deepEqual(place({ ...bid, capacity: [] }), retain);
  assert.deepEqual(place({ ...bid, small: true }), retain);
});

test("within a pressure band, prefer lower comparable incremental cost then stable fit order", () => {
  const bid = (a, f, weekly = anthropic.weekly) => place({
    eligible: ["anthropic", "flash"], capacity: [
      { ...flash, incrementalCostUsd: f }, { ...anthropic, weekly, incrementalCostUsd: a },
    ],
  });
  assert.deepEqual(bid(0.2, 0.01), flashChoice);
  assert.deepEqual(bid(0, 0.01), opus);
  assert.deepEqual(bid(0, 0.01, window(35)), flashChoice);
  for (const price of [null, undefined, -1, "0", 0.2]) assert.deepEqual(bid(0.2, price), opus);
});

test("every qualified provider can win on price with windows or a verified standalone budget", () => {
  const candidates = [
    [{ ...openai, weekly: window(95) }, ["assign", "openai", "astra", "medium"]],
    [gemini, neon], [anthropic, opus], [{ provider: "flash", weekly: window(95) }, flashChoice],
  ];
  for (const [route, expected] of candidates) {
    const { provider } = route;
    const peer = provider === "anthropic" ? gemini : anthropic;
    const fallback = peer === gemini ? neon : opus;
    const eligible = [peer.provider, provider];
    const bid = row => [{ ...peer, incrementalCostUsd: 1 }, { ...row, incrementalCostUsd: 0.01 }];
    assert.deepEqual(place({ eligible, capacity: bid(route) }), expected);
    assert.deepEqual(place({ eligible, capacity: bid({ provider, budgetFits: true }) }), expected);
    assert.deepEqual(place({ eligible: [peer.provider], capacity: bid(route) }), fallback);
    assert.deepEqual(place({ eligible, capacity: bid({ ...route, unavailable: true }) }), fallback);
  }
});

test("recovery normalization preserves a confirmed zero even without a reset", () => {
  const windows = [{ id: "weekly", kind: "weekly", usedPercent: 100, observedAt: new Date().toISOString() }];
  const pool = { schema: "ocx.quota-pool/1", providers: [{ provider: "openai", pooled: { windows } }] };
  const result = JSON.parse(execFileSync(process.execPath, [helper, "reading", "openai"], {
    env: { PATH: "" }, input: JSON.stringify(pool), encoding: "utf8",
  }));
  assert.deepEqual(result.weekly, { remaining: 0, reset: null, observedAt: Math.floor(Date.parse(windows[0].observedAt) / 1000) });
});

test("pool recovery requires fresh evidence across all applicable windows", () => {
  const at = Date.now();
  const weekly = { id: "weekly", kind: "weekly", usedPercent: 50,
    observedAt: new Date(at).toISOString(), resetsAt: new Date(at + 600000).toISOString() };
  const burst = { ...weekly, id: "5h", kind: "burst_5h", observedAt: new Date(at - 40000).toISOString() };
  const read = (...windows) => pooledReading({
    schema: "ocx.quota-pool/1", providers: [{ provider: "openai", pooled: { windows },
      get accounts() { throw Error("individual rows cannot be inspected"); } }],
  }, "openai");
  const result = read(weekly, burst);
  assert.equal(result.observedAt, Math.floor((at - 40000) / 1000));
  assert.equal(result.windows.availability.remaining, 1);
  for (const observedAt of [undefined, new Date(at - 301000).toISOString(), new Date(at + 600000).toISOString()]) {
    assert.equal(read(weekly, { ...burst, observedAt }).windows.availability, undefined);
  }
  assert.equal(read({ ...weekly, usedPercent: 100, exhausted: false }), undefined);
  assert.equal(read(weekly, { ...burst, exhausted: true }).windows["5h"].remaining, 0);
});

test("scoped exhaustion gates only matching models on the provider", () => {
  const observedAt = new Date().toISOString();
  const scopeModel = "family:sonnet";
  const windows = [
    { id: "credits:usd", kind: "credits", usedPercent: 20, observedAt },
    { id: scopeModel, kind: "custom", scopeModel, usedPercent: 10, observedAt },
    { id: "availability:" + scopeModel, kind: "custom", scopeModel, exhausted: true, observedAt },
  ];
  const { windows: row } = pooledReading({
    schema: "ocx.quota-pool/1", providers: [{ provider: "cursor", pooled: { windows } }],
  }, "cursor");
  assert.equal(allowance(row, now, true, "cursor/claude-sonnet-4"), "empty");
  assert.equal(allowance(row, now, true, "cursor/claude-opus-4"), "balanced");
});

function privateCache(t) {
  const dir = mkdtempSync(join(tmpdir(), "railyard-verdict-"));
  const prior = process.env.RAILYARD_ROUTING_HOME;
  process.env.RAILYARD_ROUTING_HOME = dir;
  t.after(() => {
    if (prior === undefined) delete process.env.RAILYARD_ROUTING_HOME;
    else process.env.RAILYARD_ROUTING_HOME = prior;
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test("explicit pool and family blocks outrank newer inferred headroom until a fresh refill", t => {
  privateCache(t);
  const iso = age => new Date((now - age) * 1000).toISOString();
  for (const scopeModel of [undefined, "family:sonnet"]) {
    const route = { provider: "cursor", ocxPool: "gw", allowance: scopeModel ? "scoped" : "all",
      model: "cursor/claude-sonnet-4" };
    function read(age, blocked) {
      const windows = [{ id: scopeModel ?? "credits:usd", kind: scopeModel ? "custom" : "credits",
        scopeModel, usedPercent: 10, observedAt: iso(age) }];
      if (blocked) windows.push({ id: scopeModel ? "availability:" + scopeModel : "availability",
        kind: "custom", scopeModel, exhausted: true, observedAt: iso(340) });
      const reading = pooledReading({
        schema: "ocx.quota-pool/1", providers: [{ provider: "cursor", pooled: { windows } }],
      }, "cursor");
      const result = snapshot({ routes: [route], readings: [{ ...route, source: "ocx", ...reading }] }, now);
      if (scopeModel) assert.notEqual(result.mode({ ...route, model: "cursor/claude-opus-4" }), "exhausted");
      return result.mode(route);
    }
    assert.equal(read(20, false), "balanced");
    assert.equal(read(1, true), "exhausted");
    assert.equal(read(20, false), "exhausted");
    assert.equal(read(10, false), "exhausted");
    assert.equal(read(0, false), "balanced");
  }
});

const at = 1800000000;
const pool = { provider: "cursor", ocxPool: "gateway", allowance: "shared" };
const sonnet = { ...pool, model: "cursor/claude-sonnet-4" };
const opusModel = { ...pool, model: "cursor/claude-opus-4" };
const associations = [sonnet, opusModel];
const observed = (windows, observedAt = at) => ({ ...pool, windows, observedAt, source: "ocx" });

test("native selection exposes only applicable fresh aggregate balances, without routes", t => {
  privateCache(t);
  const view = (time, readings) => snapshot({ associations, readings }, time);
  const family = "family:sonnet";
  const weekly = { remaining: 80, reset: at + 3600 };
  const first = view(at, [observed({ weekly, [family]: { remaining: 12, reset: null },
    "5h": { remaining: 35, reset: at + 120 }, short: { remaining: 70, seconds: 600, reset: at + 60 },
    availability: { remaining: 1, reset: null } })]);
  assert.equal(first.mode(undefined), "unknown");
  assert.deepEqual(first.windows({ ...sonnet, model: "unassociated" }), {});
  assert.equal(first.mode(sonnet), "reserve");
  assert.equal(first.mode(opusModel), "prefer-alternates");
  const details = (remaining, reset, seconds) => ({ remaining, reset, seconds, observedAt: at, refill: undefined });
  assert.deepEqual(first.windows(sonnet), { weekly: details(80, weekly.reset, 604800), [family]: details(12, null),
    "5h": details(35, at + 120, 18000), short: details(70, at + 60, 600) });
  assert.deepEqual(view(at + 120).windows(opusModel), { weekly: details(80, weekly.reset, 604800) });
  assert.equal(view(at + 120).mode(opusModel), "balanced");
  assert.deepEqual(view(at + 120, [observed({ weekly: { ...weekly, remaining: 95 } })]).windows(opusModel), {});
  assert.equal(view(at + 120).mode(opusModel), "unknown");
  assert.deepEqual(view(at + 300).windows(sonnet), {});
  assert.equal(view(at + 300).mode(sonnet), "unknown");
  const other = { ...sonnet, ocxPool: "new" };
  assert.deepEqual(snapshot({ associations: [other] }, at).windows(other), {});
});

test("native credit meters preserve fresh aggregate pressure without adding a numeric balance", t => {
  privateCache(t);
  const meter = "meter:" + "a".repeat(64);
  const readings = [observed({ [meter]: { remaining: 1, reset: null } })];
  const view = snapshot({ associations, readings }, at);
  assert.equal(view.mode(sonnet), "finish");
  assert.equal(view.mode(sonnet), snapshot({ routes: associations }, at).mode(sonnet));
  assert.deepEqual(view.windows(sonnet), {});
  assert.equal(snapshot({ associations }, at + 300).mode(sonnet), "unknown");
});

test("native reads reject direct and unrelated data and retain known restrictions", t => {
  privateCache(t);
  const direct = { account: "direct", allowance: "shared", model: sonnet.model };
  const wrong = { ...sonnet, ocxPool: "other" };
  const held = observed({ weekly: { remaining: 0 } });
  const result = snapshot({ associations: [...associations, direct], readings: [
    { ...direct, windows: held.windows, observedAt: at, source: "meter" },
    { ...held, ocxPool: "other" }, { ...held, source: "other" }, { ...held, account: "direct" },
    null, observed({ weekly: null, short: { remaining: 75 } }),
  ] }, at);
  assert.equal(result.mode(sonnet), "unknown");
  assert.deepEqual(result.windows(sonnet), {});
  assert.equal(snapshot({ routes: [direct, wrong] }, at).mode(direct), "unknown");
  assert.equal(snapshot({ associations: [wrong] }, at).mode(wrong), "unknown");
  for (const [offset, key] of ["paused", "unavailable"].entries()) {
    const time = at + offset * 500;
    const limited = snapshot({ associations, readings: [
      observed({ [key]: true, weekly: { remaining: 90, reset: time + 60 } }, time),
    ] }, time);
    assert.equal(limited.mode(sonnet), "unresolved-limit");
    assert.deepEqual(limited.windows(sonnet), {});
    const clear = observed({ paused: false, unavailable: false }, time + 1);
    assert.equal(snapshot({ associations, readings: "bad" }, time + 1).mode(sonnet), "unresolved-limit");
    assert.equal(snapshot({ associations, readings: [clear] }, time + 301).mode(sonnet), "unresolved-limit");
    assert.equal(snapshot({ associations, readings: [{ ...clear, observedAt: time + 302 }] }, time + 302).mode(sonnet), "unknown");
  }
});

test("native family holds share recovery leases and survive expired headroom and failed recovery", t => {
  const dir = privateCache(t);
  const prior = process.env.RAILYARD_OCX_READER;
  process.env.RAILYARD_OCX_READER = join(dir, "missing-reader");
  t.after(() => {
    if (prior === undefined) delete process.env.RAILYARD_OCX_READER;
    else process.env.RAILYARD_OCX_READER = prior;
  });
  const host = { associations, readers: [{ ...pool, adapter: "ocx", until: at + 5000 }] };
  const family = "family:sonnet";
  const reading = (remaining, reset, time) => observed({ [family]: { remaining, reset } }, time);
  snapshot({ routes: associations, readings: [reading(0, at + 10, at)] }, at);
  assert.equal(snapshot(host, at + 10).info.next, at + 10);
  assert.equal(recover(host, () => at + 10).failed, 1);
  assert.equal(recover(host, () => at + 11).failed, 0);
  assert.equal(snapshot(host, at + 11).info.next, at + 10 + 43200);
  for (const row of [reading(90, at + 300, at + 299), reading(90, null, at + 1)]) {
    const view = snapshot({ ...host, readings: [row] }, at + 301);
    assert.equal(view.mode(sonnet), "exhausted");
    assert.equal(view.mode(opusModel), "unknown");
    assert.deepEqual(view.windows(sonnet), {});
  }
  const refill = reading(70, at + 600, at + 302);
  refill.windows[family].seconds = "private@example";
  const clear = snapshot({ ...host, readings: [refill] }, at + 302);
  assert.equal(readFileSync(join(dir, "windows.db")).includes("private@example"), false);
  assert.equal(clear.mode(sonnet), "balanced");
  assert.equal(snapshot({ routes: associations }, at + 302).mode(sonnet), "balanced");
});

const weekly = { remaining: 12, reset: at + 1200 };
const outlook = { ...pool, window: "weekly", observedAt: at, reset: weekly.reset, refill: "fixed", upcoming: 2 };

function project(windows, options = {}) {
  const view = snapshot({ associations, readings: [observed(windows)] }, at);
  return forecastQuota({ snapshot: view, binding: sonnet, now: at, forecast: [outlook], demand: { weekly: 3 }, ...options });
}

test("a confirmed near reset can favor an assignment, never fund one", t => {
  privateCache(t);
  const fit = project({ weekly });
  assert.equal(fit.expiring, true);
  assert.equal(fit.pressure, 0);
  assert.equal(fit.blocked, false);
  assert.equal(project({ weekly }, { demand: { weekly: 13 } }).blocked, true);
  assert.equal(project({ weekly }, { forecast: undefined }).pressure, 2);
  const short = project({ weekly, "5h": { remaining: 1, reset: at + 300 } }, { demand: { weekly: 3, "5h": 2 } });
  assert.equal(short.expiring, false);
  assert.equal(short.blocked, true);
});

test("two days of demand and other sessions can change pressure without a hard stop", t => {
  privateCache(t);
  const reset = at + 172800;
  const forecast = [{ ...outlook, reset, upcoming: 15 }];
  const result = project({ weekly: { ...weekly, reset } }, { forecast });
  assert.equal(result.expiring, false);
  assert.equal(result.pressure, 3);
  assert.equal(result.shortfall, 3);
  assert.equal(result.blocked, false);
  const snapshot2 = snapshot({ associations, readings: [observed({ weekly: { remaining: 2, reset } }, at + 1)] }, at + 1);
  const revised = forecastQuota({ snapshot: snapshot2, binding: sonnet, demand: { weekly: 3 }, now: at + 1, forecast });
  assert.equal(revised.blocked, true);
  assert.equal(revised.unknown, true);
});

test("rolling projections respect the low before each release and never lend future capacity", t => {
  privateCache(t);
  const rolling = { ...outlook, refill: "rolling", releases: [{ at: at + 40, amount: 10 }] };
  const run = (offset, cost = 3) => project({ weekly: { ...weekly, refill: "rolling" } },
    { demand: { weekly: cost }, forecast: [{ ...rolling, upcoming: [{ at: at + offset, amount: 12 }] }] });
  assert.equal(run(30).shortfall, 3);
  assert.equal(run(40).shortfall, 3);
  assert.equal(run(41).shortfall, 0);
  assert.equal(run(41).unknown, false);
  assert.equal(run(41).expiring, false);
  assert.equal(run(41, 15).blocked, true);
  assert.equal(project({ weekly: { ...weekly, refill: "rolling" } }).unknown, true);
});

test("only separable burn from disjoint intervals in this reset period affects the forecast", t => {
  privateCache(t);
  const first = { reset: weekly.reset, from: at - 200, to: at - 100, before: 16, after: 14, accounted: 2 };
  const last = { ...first, from: at - 100, to: at, before: 14, after: 12 };
  const run = samples => project({ weekly }, { forecast: [{ ...outlook, samples }] });
  assert.equal(run([first, last]).expiring, true);
  assert.equal(run([first, { ...last, accounted: 0 }]).shortfall, 3);
  for (const patch of [{ accounted: undefined }, { from: first.from }, { reset: at + 3600 }, { after: 15 }]) {
    const result = run([first, { ...last, ...patch }]);
    assert.equal(result.unknown, true);
    assert.equal(result.expiring, false);
  }
});

test("pressure-only meters, stale data and contradictory observations never create surplus", t => {
  privateCache(t);
  const meter = "meter:" + "a".repeat(64);
  const withMeter = project({ weekly, [meter]: { remaining: 1, reset: null } });
  assert.equal(withMeter.pressure, 3);
  assert.equal(withMeter.expiring, false);
  assert.equal(withMeter.charges.length, 1);
  const run = (now, readings) => forecastQuota({ binding: sonnet, snapshot: snapshot({ associations, readings }, now),
    now, demand: { weekly: 3 }, forecast: [outlook] });
  for (const result of [run(at + 300, []), run(at, [observed({ weekly: { ...weekly, remaining: 50 } })]),
    forecastQuota({ now: at, binding: sonnet, forecast: [outlook] }), forecastQuota({ now: at })]) {
    assert.equal(result.unknown, true);
    assert.equal(result.expiring, false);
    assert.deepEqual(result.charges, []);
  }
});

test("a carried review and its batch reservation debit each shared window only once", t => {
  privateCache(t);
  const balance = new Map();
  const inherited = { id: "review", amount: 4 };
  const forecast = [{ ...outlook, commitments: [inherited, inherited] }];
  const deferred = project({ weekly }, { forecast, balance, commitment: "review", demand: { weekly: 5 } });
  assert.equal(deferred.blocked, false);
  for (const [id, used] of deferred.charges) balance.set(id, used);
  const run = amount => project({ weekly }, { forecast, balance, binding: opusModel, demand: { weekly: 80 },
    deposits: [{ ...pool, window: "weekly", amount: 5, commitment: "review" }, { ...pool, window: "weekly", amount }] });
  assert.equal(run(7).blocked, false);
  assert.equal(run(8).blocked, true);
  assert.equal(run(7).charges.length, 1);
  assert.deepEqual(run(7).charges[0].slice(1), [7, 8]);
  assert.equal(project({ weekly }, { forecast, balance, commitment: "review",
    deposits: [{ ...pool, window: "weekly", amount: 5 }] }).charges[0][1], 0);
});

test("path costs use every exact associated allowance and its tightest window", t => {
  privateCache(t);
  const other = { ...opusModel, ocxPool: "other", model: "other/opus" };
  const aliases = new Map([sonnet, other].map(b => [b.model, b]));
  const view = snapshot({ associations: [...aliases.values()], readings: [observed({ weekly }),
    { ...observed({ weekly: { ...weekly, remaining: 6 }, "5h": { ...weekly, remaining: 1 } }), ...other }] }, at);
  const run = (amount, overrides = {}) => forecastQuota({ now: at, binding: sonnet, snapshot: view, aliases,
    demand: { weekly: 3 }, forecast: [outlook, { ...outlook, ...other, upcoming: 6 },
      { ...outlook, ...other, window: "5h", upcoming: 0 }],
    deposits: [{ ...other, window: "weekly", amount: 4 }, { ...other, window: "5h", amount, ...overrides }] });
  assert.equal(run(1).shortfall, 4);
  assert.equal(run(1).blocked, false);
  assert.equal(run(2).blocked, true);
  for (const field of ["provider", "ocxPool", "allowance"]) {
    const unrelated = run(20, { [field]: "unassociated" });
    assert.equal(unrelated.unknown, true);
    assert.equal(unrelated.blocked, false);
  }
});

test("forecasts cannot clear a family hold, a shared zero or a recovery lease", t => {
  privateCache(t);
  const family = "family:sonnet";
  const holds = { [family]: { remaining: 0, reset: at + 10 }, weekly: { remaining: 0, reset: at + 10 } };
  const run = (now, windows, binding = sonnet) => forecastQuota({ now, binding, forecast: [outlook],
    snapshot: snapshot({ associations, readings: [observed(windows, now)] }, now) });
  assert.equal(run(at, holds).blocked, true);
  assert.equal(run(at + 11, {}).blocked, true);
  assert.equal(run(at + 12, { weekly }).blocked, true);
  assert.equal(run(at + 12, {}, opusModel).blocked, false);
  assert.equal(run(at + 13, { [family]: { remaining: 30, reset: at + 300 } }).blocked, false);
});

test("a fully reserved check may use its own allowance while new work cannot", t => {
  privateCache(t);
  const forecast = [{ ...outlook, upcoming: 0, commitments: [{ id: "held", amount: 12 }] }];
  const carried = project({ weekly }, { forecast, demand: {}, commitment: "held" });
  assert.equal(carried.blocked, false);
  assert.equal(carried.unknown, true);
  assert.equal(carried.expiring, false);
  assert.deepEqual(carried.charges[0].slice(1), [0, 0]);
  assert.equal(project({ weekly }, { forecast, demand: {} }).blocked, true);
  assert.equal(project({ weekly }, { forecast, binding: opusModel }).blocked, true);
});

test("family durations survive aggregate projection only with a matching reset", () => {
  const now = Date.now();
  const read = windowSeconds => pooledReading({ schema: "ocx.quota-pool/1", providers: [{
    provider: "example", pooled: { windows: [{ id: "custom:family", kind: "custom", scopeModel: "family:opus",
      windowSeconds, observedAt: new Date(now - 1000).toISOString(), resetsAt: new Date(now + 60000).toISOString(),
      usedPercent: 80 }] },
  }] }, "example").windows["family:opus"];
  assert.equal(read(600).seconds, 600);
  assert.equal(read(30).seconds, undefined);
  assert.equal(read("600").seconds, undefined);
});

test("contradictory refill behavior preserves the measured ceiling without a preference", t => {
  privateCache(t);
  const readings = ["fixed", undefined, "rolling"].map(refill => observed({ weekly: { ...weekly, refill } }));
  const view = snapshot({ associations, readings }, at);
  assert.equal(view.windows(sonnet).weekly.remaining, 12);
  const result = forecastQuota({ snapshot: view, binding: sonnet, now: at, forecast: [outlook], demand: { weekly: 13 } });
  assert.equal(result.unknown, true);
  assert.equal(result.expiring, false);
  assert.equal(result.blocked, true);
});

test("only a fresh direct Antigravity usage reading releases a hold with an unstarted full window", t => {
  privateCache(t);
  const agy = { account: "agy", provider: "antigravity", model: "gemini-4-neon", tool: "agy" };
  const full = { remaining: 100, reset: null, unstarted: true };
  let count = 0;
  function mode(value = full, { routes = [agy], source = agySource, age = 10, key = "5h" } = {}) {
    const allowance = "pool" + count++;
    const bound = routes.map(route => ({ ...route, allowance }));
    const { account, ocxPool, provider } = bound[0];
    const read = (windows, observedAt) => snapshot({ routes: bound, readings: [{ allowance, source, observedAt, windows,
      ...(ocxPool ? { ocxPool, provider } : { account }) }] }, now).mode(bound[0]);
    assert.equal(read({ weekly: window(80, 100), [key]: { remaining: 0, reset: null } }, now - 600), "exhausted");
    return read({ weekly: window(80, 100), [key]: value }, now - age);
  }
  assert.equal(mode(), "balanced");
  assert.equal(mode({ remaining: 100 }), "balanced");
  assert.equal(mode(full, { routes: [{ ...agy, tool: "swarm", model: "claude-sonnet-5-6" }] }), "balanced");
  const held = [[full, { age: 500 }], [full, { source: "meter" }], [full, { key: "short" }],
    [full, { routes: [{ ...agy, model: "gpt-6.3-astra", tool: "spawn_agent", provider: "openai" }] }],
    [full, { routes: [{ ...agy, model: "claude-opus-5-6", tool: "claude", provider: "anthropic" }] }],
    [full, { routes: [{ ...agy, account: undefined, ocxPool: "gateway" }] }],
    [full, { routes: [agy, { ...agy, model: "claude-opus-5-6" }] }],
    [{ ...full, unstarted: false }], [{ ...full, reset: "soon" }], [{ ...full, remaining: 99 }], [{ ...full, remaining: "100" }]];
  for (const [value, options] of held) assert.equal(mode(value, options), "exhausted", JSON.stringify([value, options]));
});
