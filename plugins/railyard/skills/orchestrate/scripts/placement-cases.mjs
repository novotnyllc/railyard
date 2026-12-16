// Regression scenarios reuse earlier work scopes. All allowance snapshots are fixtures.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { snapshot } from "./recovery.mjs";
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

test("explicit pool and family blocks outrank newer inferred headroom until a fresh refill", t => {
  const dir = mkdtempSync(join(tmpdir(), "railyard-verdict-"));
  const prior = process.env.RAILYARD_ROUTING_HOME;
  process.env.RAILYARD_ROUTING_HOME = dir;
  t.after(() => {
    if (prior === undefined) delete process.env.RAILYARD_ROUTING_HOME;
    else process.env.RAILYARD_ROUTING_HOME = prior;
    rmSync(dir, { recursive: true, force: true });
  });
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
