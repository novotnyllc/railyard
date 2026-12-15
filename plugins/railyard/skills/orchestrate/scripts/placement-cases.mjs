// Regression scenarios reuse earlier work scopes. All allowance snapshots are fixtures.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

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
    observedAt: now, eligible: ["openai", "anthropic", "gemini"], capacity, ...fields,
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
  for (const status of [{ paused: true }, { unavailable: true }, { "5h": window(0) }]) {
    assert.deepEqual(place({ ...request, capacity: [{ ...openai, ...status }, gemini] }), blocked);
  }
});

test("Flash requires explicit spend permission, route eligibility and confirmed pressure", () => {
  const request = { task: "mechanical", eligible: ["openai", "flash"], capacity: [openai], paidFlash: true };
  assert.deepEqual(place(request), ["assign", "flash", "flash", "high"]);
  assert.deepEqual(place({ ...request, paidFlash: false }), retain);
  assert.deepEqual(place({ ...request, eligible: ["openai"] }), retain);
  assert.deepEqual(place({ ...request, capacity: [] }), retain);
  assert.deepEqual(place({ ...request, eligible: ["openai", "anthropic", "flash"] }), retain);
  assert.deepEqual(place({ ...request, task: "implementation" }), retain);
  assert.deepEqual(place({ ...request, capacity: [{ ...openai, weekly: window(90) }] }),
    ["assign", "openai", "astra", "low"]);
});
