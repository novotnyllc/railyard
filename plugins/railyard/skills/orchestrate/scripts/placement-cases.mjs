// Regression scenarios reuse earlier work scopes. All allowance snapshots are fixtures.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { recover, snapshot } from "./recovery.mjs";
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
const neon = ["assign", "gemini", "neon", "high"];
const opus = ["assign", "anthropic", "opus", "high"];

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

test("required roles keep their model and minimum effort even under reserve pressure", () => {
  for (const task of ["integration", "review", "adversarial"]) {
    assert.deepEqual(place({ task, independent: false }), [
      "assign", "openai", "astra", task === "adversarial" ? "xhigh" : "high",
    ]);
    assert.deepEqual(place({ task, eligible: ["gemini", "anthropic"] }), blocked);
    assert.deepEqual(place({ task, capacity: [{ ...openai, weekly: window(0) }] }), blocked);
  }
});

test("a verified Astra review can proceed without telemetry but respects explicit unavailability", () => {
  const request = { task: "review", capacity: undefined };
  assert.deepEqual(place(request), ["assign", "openai", "astra", "high"]);
  assert.deepEqual(place({ ...request, eligible: ["gemini"] }), blocked);
  for (const status of [{ paused: true }, { unavailable: true }, { "5h": window(0) }, { monthly: window(0) }]) {
    assert.deepEqual(place({ ...request, capacity: [{ ...openai, ...status }, gemini] }), blocked);
  }
});

const flash = { provider: "flash", budgetFits: true };
const flashChoice = ["assign", "flash", "flash", "high"];

test("verified accounts support the same independent tasks with or without windows", () => {
  for (const task of ["implementation", "tests", "mechanical"]) {
    const bid = { task, eligible: ["flash", "anthropic"], capacity: [anthropic, flash] };
    assert.deepEqual(place(bid), flashChoice);
    assert.deepEqual(place({ ...bid, capacity: [{ provider: "flash", weekly: window(80) }] }), flashChoice);
    assert.deepEqual(place({ ...bid, capacity: [{ provider: "anthropic", budgetFits: true }] }), opus);
    assert.deepEqual(place({ ...bid, eligible: ["anthropic"] }), opus);
  }
  assert.deepEqual(place({ task: "review", eligible: ["flash"], capacity: [flash] }), blocked);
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
  assert.deepEqual(first.windows(sonnet), { weekly: { remaining: 80 }, [family]: { remaining: 12 },
    "5h": { remaining: 35 }, short: { remaining: 70 } });
  assert.deepEqual(view(at + 120).windows(opusModel), { weekly: { remaining: 80 } });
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

test("native family holds share v1 leases and survive expired headroom and failed recovery", t => {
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
