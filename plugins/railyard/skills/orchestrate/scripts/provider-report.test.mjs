import { test } from "node:test";
import assert from "node:assert/strict";
import { selectNative } from "./native-selection.mjs";
import { agyReport } from "./quota.mjs";
import { jobHistory } from "./selection-data.mjs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const now = 2_000_000;
const agy = "antigravity-acp";
const astra = "gpt-6.3-astra", neon = agy + "/gemini-4-neon", opus = agy + "/claude-opus-5-5";
const window = (label, percent, hours = 2) => ({ label, percent, resetAt: (now + hours * 3600) * 1000 });
const windows = (gem, cla = 10) => [window("Gem", gem), window("Gem (Weekly)", 10, 100),
  window("Cla", cla), window("Cla (Weekly)", 10, 100)];
const report = (customWindows, extra = {}) => ({ reports: [{ provider: agy, source: "agy-acp:usage",
  updatedAt: now * 1000, quota: { updatedAt: now * 1000, customWindows }, ...extra }] });
const batches = Array.from({ length: 40 }, (_, i) => "batch-" + i);

function request(batch, { peer = neon, peerProvider = agy, only } = {}) {
    const names = only ? [peer] : [astra, peer];
    return {
      version: 2, client: "codex", batch,
      tasks: [{ id: "edit", scope: "project", endpoint: "local", data: "private", tools: [], outputs: ["code"],
        dependencies: [], effects: [], checks: ["suite-v1"] }],
      access: [{ scope: "project", tools: [], data: ["private"] }],
      models: names.map(model => ({ model, provider: model === astra ? "openai" : peerProvider, levels: ["medium"] })),
      quota: { associations: names.map(model => model === astra
        ? { model, provider: "openai", allowance: "shared", ocxPool: "gateway" }
        : { model, provider: peerProvider, allowance: "agy", ocxPool: "gateway" }) },
    };
}
function picks(providerQuota, { snapshot, adaptive, ...shape } = {}) {
  return batches.map(batch => {
    const input = request(batch, shape);
    const options = { lookup: () => undefined, snapshot: snapshot ?? { mode: () => undefined, windows: () => ({}) }, now, providerQuota };
    if (adaptive) options.adaptive = { mode: "trial", policy: "B", probability: 0.5, jobs: jobHistory([]),
      evidence: [{ id: "edit", consequence: "visible" }] };
    const [decision] = selectNative(input, options).decisions;
    return decision.action === "assign" ? decision.model : decision.action;
  });
}
const share = (models, model = neon) => models.filter(m => m === model).length;
const bind = (customWindows, extra) => ({ ocxPool: "gateway", report: report(customWindows, extra) });

test("a fresh Antigravity report weights native choices by remaining capacity", () => {
  for (const adaptive of [false, true]) {
    const unknown = share(picks(undefined, { adaptive }));
    const low = share(picks(bind(windows(5)), { adaptive }));
    const high = share(picks(bind(windows(95)), { adaptive }));
    assert.equal(high, 0);
    // Measured headroom wins more ties than unknown capacity without taking them all.
    assert.ok(low > unknown && low < batches.length, [adaptive, unknown, low].join());
    assert.ok(unknown > 0);
    const full = [{ label: "Gem", percent: 0 }, { label: "Gem (Weekly)", percent: 0 }];
    assert.equal(share(picks(bind(full), { adaptive })), low);
  }
});

test("an unusable Antigravity report leaves selection unchanged", () => {
  const baseline = picks();
  const stamp = at => ({ updatedAt: at });
  const rows = windows(95);
  for (const quota of [
    { ocxPool: "gateway" },
    { ocxPool: "gateway", report: "{}" },
    bind(rows, stamp((now - 300) * 1000)),
    bind(rows, stamp((now + 1) * 1000)),
    bind(rows, { quota: { updatedAt: (now - 300) * 1000, customWindows: rows } }),
    bind(rows, { source: "agy-acp:estimate" }),
    bind(rows, { provider: "antigravity" }),
    bind([...rows, window("Gem", 5)]),
    bind(rows.slice(0, 1)),
    bind([{ ...rows[0], resetAt: (now - 1) * 1000 }, ...rows.slice(1)]),
    bind([{ ...rows[0], resetAt: (now + 6 * 3600) * 1000 }, ...rows.slice(1)]),
    bind([{ label: "Gem", percent: 95 }, ...rows.slice(1)]),
    bind([{ ...rows[0], percent: 101 }, ...rows.slice(1)]),
    { ocxPool: "gateway", report: { reports: [...report(rows).reports, ...report(rows).reports] } },
    { ocxPool: "other", report: report(rows) },
    { report: report(rows) },
  ]) assert.deepEqual(picks(quota), baseline);
  assert.equal(agyReport(report(rows), now).get("gemini"), 3);
});

test("Antigravity families stay separate and never weight another provider", () => {
  const baseline = picks();
  // Pressure on the Claude window leaves Gemini weighted only by its own window.
  assert.deepEqual(picks(bind(windows(5, 95))), picks(bind(windows(5, 5))));
  assert.equal(share(picks(bind(windows(5, 95)), { peer: opus }), opus), 0);
  assert.equal(share(picks(bind(windows(5, 95)), { peer: agy + "/claude-sonnet-5" }), agy + "/claude-sonnet-5"), 0);
  const direct = { peer: "claude-opus-5-5", peerProvider: "anthropic" };
  assert.deepEqual(picks(bind(windows(95, 95)), direct), picks(undefined, direct));
  const fable = { peer: agy + "/claude-fable-5" };
  assert.deepEqual(picks(bind(windows(95, 95)), fable), picks(undefined, fable));
  // A bare model name or another provider's prefix is not the Antigravity listing.
  for (const peer of ["gemini-4-neon", "google/gemini-4-neon"]) {
    assert.deepEqual(picks(bind(windows(95)), { peer }), picks(undefined, { peer }));
  }
  assert.ok(share(baseline) > 0);
});

test("an Antigravity report never clears a hold or blocks the only choice", () => {
  const held = { mode: b => b.provider === agy ? "exhausted" : "balanced", windows: () => ({}) };
  assert.equal(share(picks(bind(windows(0)), { snapshot: held })), 0);
  const reserve = { mode: b => b.provider === agy ? "reserve" : "balanced", windows: () => ({}) };
  assert.equal(share(picks(bind(windows(5)), { snapshot: reserve })), 0);
  for (const adaptive of [false, true]) {
    assert.equal(share(picks(bind(windows(100)), { only: true, adaptive })), batches.length);
  }
});

test("fresh balanced readings from any provider share the same bounded tie edge", () => {
  const measured = { mode: b => b.provider === "openai" ? "balanced" : undefined, windows: () => ({}) };
  const both = { mode: () => "balanced", windows: () => ({}) };
  // Without a usable report an ordinary balanced reading draws exactly as before.
  assert.deepEqual(picks(undefined, { snapshot: measured }), picks());
  assert.deepEqual(picks(bind(windows(95), { source: "other" }), { snapshot: measured }), picks());
  // Equal measured headroom on both sides restores the plain draw.
  assert.deepEqual(picks(bind(windows(5)), { snapshot: measured }), picks());
  assert.deepEqual(picks(bind(windows(5)), { snapshot: both }), picks());
});

test("a report that reaches no peer in the comparison leaves measured peers unweighted", () => {
  // Only the direct Anthropic allowance is measured and no listed model is an Antigravity one.
  const direct = { peer: "claude-opus-5-5", peerProvider: "anthropic",
    snapshot: { mode: b => b.provider === "anthropic" ? "balanced" : undefined, windows: () => ({}) } };
  const plain = picks(undefined, direct);
  assert.ok(share(plain, astra) > 0 && share(plain, astra) < batches.length);
  for (const quota of [bind(windows(5)), { ocxPool: "other", report: report(windows(5)) }, bind(windows(5).slice(2))]) {
    assert.deepEqual(picks(quota, direct), plain);
  }
  // A wrong pool or a report without the Gemini windows reaches no Gemini peer either.
  const measured = { snapshot: { mode: b => b.provider === "openai" ? "balanced" : undefined, windows: () => ({}) } };
  const unweighted = picks(undefined, measured);
  for (const quota of [{ ocxPool: "other", report: report(windows(5)) }, bind(windows(5).slice(2))]) {
    assert.deepEqual(picks(quota, measured), unweighted);
  }
});

const script = fileURLToPath(new URL("./route.mjs", import.meta.url));
const home = t => {
  const dir = mkdtempSync(join(tmpdir(), "provider-report-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const command = (dir, args = []) => [process.execPath, ["--import", "data:text/javascript,Date.now=()=>" + now * 1000,
  script, "select", ...args], { cwd: dir, env: { ...process.env, RAILYARD_CODEX_NATIVE: "1", RAILYARD_ROUTING_HOME: dir } }];
const outcome = stdout => {
  const result = JSON.parse(stdout);
  return result.decisions?.[0].model ?? result.reason ?? result.decisions?.[0].action;
};

test("the command line reads the provider report from descriptor 3", t => {
  const dir = home(t);
  // One batch whose plain draw picks the Antigravity model shows the report at work.
  const input = JSON.stringify(request(batches[picks().indexOf(neon)]));
  const run = (args, body) => {
    const path = join(dir, "report.json");
    if (body !== undefined) writeFileSync(path, body);
    const descriptor = body === undefined ? undefined : openSync(path, "r");
    try {
      const [file, argv, options] = command(dir, args);
      return outcome(spawnSync(file, argv, { ...options, input, encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe", ...(descriptor === undefined ? [] : [descriptor])] }).stdout);
    } finally {
      if (descriptor !== undefined) closeSync(descriptor);
    }
  };
  const flag = ["--ocx-pool", "gateway"], used = JSON.stringify(report(windows(95)));
  assert.equal(run([]), neon);
  assert.equal(run(flag, used), astra);
  assert.equal(run(["--ocx-pool", "other"], used), neon);
  // A missing or malformed report only loses the weighting.
  assert.equal(run(flag), neon);
  assert.equal(run(flag, "not json"), neon);
  for (const args of [["--report", "x"], ["--ocx-pool"], [...flag, "extra"]]) {
    assert.equal(run(args), "invalid-request", args.join());
  }
});

test("concurrent cold starts on a new private cache all select", async t => {
  const dir = home(t);
  const results = await Promise.all(batches.slice(0, 6).map(batch => new Promise((resolve, reject) => {
    const child = spawn(...command(dir));
    let stdout = "";
    child.stdout.on("data", chunk => stdout += chunk);
    child.on("error", reject);
    child.on("close", () => resolve(outcome(stdout)));
    child.stdin.end(JSON.stringify(request(batch)));
  })));
  for (const model of results) assert.ok([astra, neon].includes(model), results.join());
});
