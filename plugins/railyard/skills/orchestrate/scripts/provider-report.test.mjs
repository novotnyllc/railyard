import { test } from "node:test";
import assert from "node:assert/strict";
import { selectBatch } from "./route.mjs";
import { pressureShare } from "./adaptive-comparison.mjs";
import { agyReport } from "./quota.mjs";
import { jobHistory } from "./selection-data.mjs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { closeSync, existsSync, mkdtempSync, openSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const now = 2_000_000;
const agy = "antigravity-acp";
const astra = "gpt-6.3-astra", neon = agy + "/gemini-4-neon", opus = agy + "/claude-opus-5-6";
const window = (label, percent, hours = 2) => ({ label, percent, resetAt: (now + hours * 3600) * 1000 });
const windows = (gem, cla = 10) => [window("Gem", gem), window("Gem (Weekly)", 10, 100),
  window("Cla", cla), window("Cla (Weekly)", 10, 100)];
const report = (customWindows, extra = {}) => ({ reports: [{ provider: agy, source: "agy-acp:usage",
  updatedAt: now * 1000, quota: { updatedAt: now * 1000, customWindows }, ...extra }] });
const batches = Array.from({ length: 40 }, (_, i) => "batch-" + i);

function request(batch, { peer = neon, peerProvider = agy, only } = {}) {
    const names = only ? [peer] : [astra, peer];
    return {
      client: "codex", batch,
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
    const [decision] = selectBatch(input, options).decisions;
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
    bind([{ ...rows[0], resetAt: { toString: null } }, ...rows.slice(1)]),
    bind([{ ...rows[0], percent: 101 }, ...rows.slice(1)]),
    { ocxPool: "gateway", report: { reports: [...report(rows).reports, ...report(rows).reports] } },
    { ocxPool: "other", report: report(rows) },
    { report: report(rows) },
  ]) assert.deepEqual(picks(quota), baseline);
  assert.equal(agyReport(report(rows), now).get("gemini"), 3);
});

test("Antigravity families stay separate and never weight another provider", () => {
  const baseline = picks();
  const helium = agy + "/gemini-helium";
  assert.ok(share(picks(bind(windows(5, 95)), { peer: helium }), helium) > 0);
  assert.equal(share(picks(bind(windows(95, 5)), { peer: helium }), helium), 0);
  // Pressure on the Claude window leaves Gemini weighted only by its own window.
  assert.deepEqual(picks(bind(windows(5, 95))), picks(bind(windows(5, 5))));
  assert.equal(share(picks(bind(windows(5, 95)), { peer: opus }), opus), 0);
  assert.equal(share(picks(bind(windows(5, 95)), { peer: agy + "/claude-sonnet-5" }), agy + "/claude-sonnet-5"), 0);
  const direct = { peer: "claude-opus-5-6", peerProvider: "anthropic" };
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
  const direct = { peer: "claude-opus-5-6", peerProvider: "anthropic",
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
  script, "select", ...args], { cwd: dir, env: { ...process.env, RAILYARD_ROUTING_HOME: dir } }];
const outcome = stdout => {
  const result = JSON.parse(stdout);
  return result.decisions?.[0].model ?? result.reason ?? result.decisions?.[0].action;
};

const claude = "claude-opus-5-6";
const trio = { [astra]: "openai", [neon]: agy, [claude]: "anthropic" };
const unstarted = [{ label: "Gem", percent: 0 }, { label: "Gem (Weekly)", percent: 0 }];
// One pool reports 26% weekly remaining four days out. Its peers are measured healthy.
function trioShares(pressed, mode, policy, view = {}, { quota = unstarted, levels = ["medium"], lookup = () => undefined } = {}) {
  const count = Object.fromEntries(Object.values(trio).map(provider => [provider, 0]));
  for (let i = 0; i < 120; i++) {
    const input = { ...request("trio-" + i),
      models: Object.keys(trio).map(model => ({ model, provider: trio[model], levels })),
      quota: { associations: Object.keys(trio).map(model =>
        ({ model, provider: trio[model], allowance: trio[model], ocxPool: "gateway" })) } };
    const of = b => b.provider === agy ? undefined : b.provider === pressed ? mode : "balanced";
    const snapshot = { mode: of, windows: () => ({}),
      inspect: b => b.provider === agy ? { balances: {} } : { mode: of(b), incomplete: false, balances: { weekly: {
        remaining: b.provider === pressed ? 26 : 90, observedAt: now, reset: now + 4 * 86400 } },
      ...(b.provider === pressed && view) } };
    if (view === null) delete snapshot.inspect;
    const options = { lookup, snapshot, now, providerQuota: bind(quota) };
    if (policy !== "A") options.adaptive = { mode: "trial", policy, probability: 0.5, jobs: jobHistory([]),
      evidence: [{ id: "edit", consequence: "visible" }] };
    const [decision] = selectBatch(input, options).decisions;
    assert.equal(decision.action, "assign");
    count[trio[decision.model]]++;
  }
  return count;
}

test("a pressed pool keeps a weighted minority among otherwise identical measured peers", () => {
  for (const pressed of ["openai", "anthropic"]) {
    for (const policy of ["A", "B", "C"]) {
      const light = trioShares(pressed, "prefer-alternates", policy);
      const heavy = trioShares(pressed, "reserve", policy);
      for (const shares of [light, heavy]) {
        const others = Object.keys(shares).filter(provider => provider !== pressed);
        assert.ok(shares[pressed] > 0, JSON.stringify([pressed, policy, shares]));
        for (const peer of others) assert.ok(shares[peer] > shares[pressed], JSON.stringify([pressed, policy, shares]));
      }
      assert.ok(heavy[pressed] < light[pressed]);
      // Finish, a missing or partial reading and meter-only pressure keep the strict order.
      assert.equal(trioShares(pressed, "finish", policy)[pressed], 0);
      for (const view of [null, { incomplete: true }, { meterMode: "prefer-alternates" }, { balances: {} }]) {
        assert.equal(trioShares(pressed, "prefer-alternates", policy, view)[pressed], 0, JSON.stringify(view));
      }
    }
  }
});

test("unsupported stronger readings leave the pressed pool its minority", () => {
  const levels = ["medium", "high", "xhigh"];
  const work = { basis: "local-v1", work: 1 };
  for (const policy of ["B", "C"]) {
    const unmatched = q => q.model === claude && q.effort === "xhigh" ? work : undefined;
    const dominated = q => ({ medium: work, high: { ...work, work: 3 }, xhigh: { ...work, work: 9 } })[q.effort];
    for (const lookup of [unmatched, dominated]) {
      const shares = trioShares("openai", "reserve", policy, {}, { levels, lookup });
      assert.ok(shares.openai > 0 && shares.openai < shares.anthropic, JSON.stringify([policy, shares]));
    }
  }
});

test("every policy weights a measured peer the same when a pressed report is in the comparison", () => {
  // The Antigravity report is near its limit, Anthropic is verified balanced and OpenAI is unread.
  const [a, b, c] = ["A", "B", "C"].map(policy => trioShares("openai", undefined, policy, null, { quota: windows(95) }));
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
  assert.equal(a[agy], 0);
  assert.ok(a.anthropic > a.openai && a.openai > 0, JSON.stringify(a));
});

test("sibling families on one allowance both win beside a single family reading", () => {
  const siblings = [neon, opus];
  const gem = bind([window("Gem", 5), window("Gem (Weekly)", 10, 100)]);
  for (const policy of ["A", "B"]) {
    const won = new Set(batches.map(batch => {
      const input = { ...request(batch),
        models: siblings.map(model => ({ model, provider: agy, levels: ["medium"] })),
        quota: { associations: siblings.map(model => ({ model, provider: agy, allowance: "agy", ocxPool: "gateway" })) } };
      const options = { lookup: () => undefined, snapshot: { mode: () => undefined, windows: () => ({}) }, now, providerQuota: gem };
      if (policy !== "A") options.adaptive = { mode: "trial", policy, probability: 0.5, jobs: jobHistory([]),
        evidence: [{ id: "edit", consequence: "visible" }] };
      return selectBatch(input, options).decisions[0].model;
    }));
    assert.deepEqual([...won].sort(), siblings.toSorted(), policy);
  }
});

test("pressure sharing applies only to otherwise identical measured native peers", () => {
  const unit = { task: { id: "edit" }, constraint: {} };
  const peer = (poolKey, pressure, extra = {}) => ({ route: "native", poolKey, poolLoad: 0, effort: "medium",
    pressure, actual: true, group: [unit], ...extra });
  const of = c => c.pressure;
  const pair = (first = {}, second = {}, level = 1) =>
    pressureShare([peer("one", 0, first), peer("two", level, second)], "batch", of);
  const key = pair();
  assert.equal(typeof key, "function");
  assert.equal(typeof pair({ effort: "low" }, { effort: "low" }), "function");
  assert.equal(typeof pair({}, {}, 2), "function");
  // Only a matched report verified unused joins as a balanced peer without a complete window.
  assert.equal(typeof pair({ actual: false, headroom: true, reported: 0 }), "function");
  assert.equal(pair({ actual: false, headroom: true }), undefined);
  assert.equal(pair({ actual: false }), undefined);
  assert.equal(pair({}, { actual: false }), undefined);
  assert.equal(pair({}, { actual: false, headroom: true, reported: 0 }), undefined);
  // Demand compares by window whatever the field order.
  assert.equal(typeof pair({ demand: { weekly: 1, "5h": 2 } }, { demand: { "5h": 2, weekly: 1 } }), "function");
  assert.equal(pair({ demand: { weekly: 1, "5h": 2 } }, { demand: { "5h": 1, weekly: 2 } }), undefined);
  // Reconciled use must match on each peer's own windows, with no charge elsewhere.
  const spent = (name, used, extra = []) => ({ poolKey: 'pool:["' + name + '"]',
    charges: [['["' + name + '"]:weekly', used, 100], ['["' + name + '"]:5h', null, 100], ...extra] });
  assert.equal(typeof pair(spent("one", 1), spent("two", 1)), "function");
  assert.equal(pair(spent("one", 1), spent("two", 30)), undefined);
  // A measured zero matches another zero and never an unread window.
  assert.equal(typeof pair(spent("one", 0), spent("two", 0)), "function");
  assert.equal(typeof pair(spent("one", null), spent("two", null)), "function");
  assert.equal(pair(spent("one", 0), spent("two", null)), undefined);
  assert.equal(pair(spent("one", null), spent("two", 0)), undefined);
  assert.equal(pair(spent("one", 0), spent("two", 1)), undefined);
  assert.equal(pair(spent("one", 15), spent("two", 15, [['["three"]:weekly', 15, 100]])), undefined);
  assert.equal(pair({}, {}, 3), undefined);
  assert.equal(pair({}, {}, 0), undefined);
  assert.equal(pair({ effort: "high" }, { effort: "high" }), undefined);
  assert.equal(pressureShare([peer("one", 1)], "batch", of), undefined);
  const pinned = { ...unit, constraint: { pin: { model: "m" } } };
  for (const change of [{ effort: "low" }, { costMicros: 1 }, { suggested: true },
    { basis: "local-v1", work: 2 }, { elapsed: 2 }, { capability: .9 },
    { count: 4 }, { demand: 1 }, { recent: 1 }, { forecast: { expiring: true } }, { forecast: { shortfall: 1 } },
    { mandatory: true }, { integration: true }, { route: "gateway" }, { poolKey: undefined }, { poolLoad: undefined },
    { group: [pinned] }, { group: [{ ...unit, constraint: { pin: { effort: "medium" } } }] },
    { group: [{ ...unit, constraint: { owner: {} } }] }, { group: [{ ...unit, constraint: { history: {} } }] },
    { group: [{ ...unit, locked: true }] }]) {
    assert.equal(pair(change), undefined, JSON.stringify(change));
    assert.equal(pair({}, change), undefined, JSON.stringify(change));
  }
  for (const both of [{ forecast: { shortfall: 1 } }, { mandatory: true }, { group: [pinned] }, { route: "gateway" }]) {
    assert.equal(pair(both, both), undefined, JSON.stringify(both));
  }
  // The same ticket costs twice as much at pressure 1, and batch load still orders first.
  assert.equal(key(peer("two", 1)), 2 * key(peer("two", 0)));
  assert.ok(key(peer("two", 0)) > 0 && key(peer("two", 1)) < 2);
  assert.ok(key(peer("one", 0, { poolLoad: 1 })) >= 1);
});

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

test("a stalled descriptor 3 stream falls back promptly to ordinary selection", async t => {
  const dir = home(t);
  const input = JSON.stringify(request(batches[picks().indexOf(neon)]));
  const [file, argv, options] = command(dir, ["--ocx-pool", "gateway"]);
  const child = spawn(file, argv, { ...options, stdio: ["pipe", "pipe", "pipe", "pipe"] });
  t.after(() => {
    try { child.stdio[3]?.destroy(); } catch {}
    try { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); } catch {}
  });
  let stdout = "";
  child.stdout.on("data", chunk => { stdout += chunk; });
  child.stdio[3].write('{"reports":');
  child.stdin.end(input);
  const started = Date.now();
  const code = await new Promise((resolve, reject) => {
    const killer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch {}
      reject(new Error("stalled fd3 exceeded deadline"));
    }, 3000);
    child.on("error", err => { clearTimeout(killer); reject(err); });
    child.on("close", c => { clearTimeout(killer); resolve(c); });
  });
  assert.equal(code, 0);
  assert.ok(Date.now() - started < 2500);
  assert.equal(outcome(stdout), neon);
  // Also verify a closed empty stream (EOF) falls back cleanly.
  assert.equal(outcome(spawnSync(file, argv, { ...options, input, encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe", "pipe"] }).stdout), neon);
  // Verify a normal piped report on fd 3 weights selection.
  const normal = spawn(file, argv, { ...options, stdio: ["pipe", "pipe", "pipe", "pipe"] });
  let normalOut = "";
  normal.stdout.on("data", chunk => { normalOut += chunk; });
  normal.stdio[3].end(JSON.stringify(report(windows(95))));
  normal.stdin.end(input);
  const normalCode = await new Promise((resolve, reject) => {
    normal.on("error", reject);
    normal.on("close", resolve);
  });
  assert.equal(normalCode, 0);
  assert.equal(outcome(normalOut), astra);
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
  assert.equal(existsSync(join(dir, "windows.db")), false, "readers must not contend to create the quota cache");
});

test("selection can finish initializing an interrupted quota cache", { skip: !process.getuid }, t => {
  const dir = home(t);
  writeFileSync(join(dir, "windows.db"), "", { mode: 0o600 });
  const [file, args, options] = command(dir);
  const { stdout } = spawnSync(file, args, { ...options, input: JSON.stringify(request("cold")), encoding: "utf8" });
  assert.ok([astra, neon].includes(outcome(stdout)), stdout);
});
