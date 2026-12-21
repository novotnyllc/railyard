import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { expandSelect, expandVerify, routeKey, runPacket } from "./select-packet.mjs";
import { route as hostRoute } from "./route.mjs";

const helper = join(import.meta.dirname, "select-packet.mjs");
const now = 1800000000;
const astra = "gpt-6.3-astra";
const levels = ["low", "medium", "high", "xhigh"];

function home(t) {
  const dir = mkdtempSync(join(tmpdir(), "select-packet-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function invoke(input, args = ["--run"], { dir, time = now } = {}) {
  const scratch = !dir && mkdtempSync(join(tmpdir(), "select-packet-state-"));
  let run;
  try {
    run = spawnSync(process.execPath, [
      "--import", "data:text/javascript,Date.now=()=>" + time * 1000,
      helper, ...args,
    ], {
      input: JSON.stringify(input), encoding: "utf8", timeout: 5000, cwd: dir,
      env: { PATH: "", HOME: dir ?? tmpdir(), RAILYARD_ROUTING_HOME: dir ?? (scratch || "") },
    });
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

function compactBoundSpec(overrides = {}) {
  return {
    client: "codex",
    batch: "b1",
    defaults: {
      scope: "project",
      data: "private",
      endpoint: "local",
      tools: ["repo", "git"],
      checks: ["suite", "lint"],
    },
    tasks: [
      { id: "impl", outputs: ["code"] },
    ],
    host: {
      revision: "r1",
      sources: [{
        name: "native",
        complete: true,
        models: [
          { slug: astra, enabled: true, levels },
          { slug: "opus", enabled: true, levels },
        ],
      }],
      routeDefaults: {
        source: "native",
        allowance: "pool",
        host: "local",
        tenant: "t1",
        audience: "team",
        transport: "native",
        tool: "spawn_agent",
        mode: "explicit",
        proof: "guarantee",
        trust: "shared",
        tools: ["repo", "git"],
        permission: "p1",
        billing: "included",
        levels,
      },
      routes: [
        { model: astra, provider: "openai", account: "a0" },
        { model: "opus", provider: "anthropic", account: "a1" },
      ],
      grants: [{
        permission: "p1",
        tenant: "t1",
        audience: "team",
        data: ["private", "public"],
        endpoints: ["local"],
        scope: "project",
        tools: ["repo", "git"],
      }],
    },
    ...overrides,
  };
}

function observedFromDirect(decision, extra = {}) {
  const { binding } = decision;
  return {
    id: decision.ids[0],
    worker: "w1",
    model: decision.model,
    effort: decision.expectedEffort ?? decision.effort,
    provider: binding.provider,
    account: binding.account,
    host: binding.host,
    tenant: binding.tenant,
    audience: binding.audience,
    transport: binding.transport,
    tool: decision.tool ?? "spawn_agent",
    mode: binding.mode,
    tools: ["repo", "git"],
    permission: binding.permission,
    ...(binding.engine !== undefined && { engine: binding.engine }),
    ...extra,
  };
}

test("select-packet expands compact specs cleanly and matches route.mjs select and bound retain", async () => {
  const spec = compactBoundSpec({
    tasks: [
      { id: "impl", outputs: ["code"], pin: { model: astra } },
      { id: "tests", outputs: ["tests"], dependencies: ["impl"] },
    ],
  });
  const expanded = expandSelect(spec);
  assert.equal(expanded.action, undefined);
  assert.equal(expanded.defaults, undefined);
  assert.equal(expanded.host.routeDefaults, undefined);
  assert.equal(expanded.host.sources[0].revision, "r1");
  // Unordered sets are sorted; checks keep their declared order.
  assert.deepEqual(expanded.tasks[0].tools, ["git", "repo"]);
  assert.deepEqual(expanded.tasks[0].checks, ["suite", "lint"]);
  assert.deepEqual(expanded.host.routes[0].tools, ["git", "repo"]);
  assert.deepEqual(expanded.constraints, [{ id: "impl", pin: { model: astra } }]);

  const viaPacket = await runPacket(spec, "select");
  const viaRoute = await hostRoute(expanded, "select");
  assert.deepEqual(viaPacket, viaRoute);
  const first = viaPacket.decisions[0];
  assert.equal(first.action, "assign");
  assert.equal(first.model, astra);

  // Bound continuation still routes through route.mjs select and returns retain/continue.
  const followUp = compactBoundSpec({
    tasks: [{
      id: "impl",
      outputs: ["code"],
      owner: { worker: "w1", route: first.route, effort: first.effort, verified: true },
    }],
  });
  const retained = (await runPacket(followUp, "select")).decisions[0];
  assert.equal(retained.action, "retain");
  assert.equal(retained.step, "continue");
  assert.equal(retained.worker, "w1");
});

test("select-packet preserves all route.mjs authorization, separation, review, and #148 execution blocks", async () => {
  // 1. publication-authority block
  const pubSpec = compactBoundSpec({
    tasks: [{ id: "ship", outputs: ["publish"], endpoint: "external" }],
  });
  pubSpec.host.grants[0].endpoints.push("external");
  pubSpec.host.grants[0].publication = true;
  assert.equal((await runPacket(pubSpec, "select")).decisions[0].reason, "publication-authority");

  // 2. separate-design block
  const designSpec = compactBoundSpec({
    tasks: [{ id: "mix", outputs: ["design", "code"] }],
  });
  assert.equal((await runPacket(designSpec, "select")).decisions[0].reason, "separate-design");

  // 3. independent-review block (route lacks independent: true)
  const reviewSpec = compactBoundSpec({
    tasks: [{ id: "rev", outputs: ["finding"], review: "independent" }],
  });
  assert.equal((await runPacket(reviewSpec, "select")).decisions[0].reason, "independent-review");

  // 4. metered budget block
  const meteredSpec = compactBoundSpec();
  meteredSpec.host.routes[0].billing = "metered";
  meteredSpec.host.routes[0].budget = "wallet";
  meteredSpec.host.routes[0].maximum = 10;
  meteredSpec.host.routes.pop();
  meteredSpec.host.sources[0].models.pop();
  meteredSpec.budgets = [{ id: "wallet", exclusive: true, limit: 10, committed: 6, reserved: 0 }];
  assert.equal((await runPacket(meteredSpec, "select")).decisions[0].action, "blocked");

  // 5. deadlineSeconds: 0 block
  assert.deepEqual(await runPacket(compactBoundSpec({ deadlineSeconds: 0 }), "select"), {
    action: "blocked",
    reason: "deadline",
  });

  // 6. #148 execution deadline and budget blocks
  const expiredExecution = {
    role: "owner",
    destination: { verifiedAstraPersistent: true, enforcesDeadline: true },
    brief: {
      authorized: true, unblocked: true, longExecution: true,
      objective: "finish", done: "all green", scope: "project",
      measure: "tests", quality: "suite", checks: ["suite"],
      deadline: 1, maxAttempts: 3, maxStalled: 2, trials: [], next: "step-1",
    },
  };
  assert.deepEqual(await runPacket(compactBoundSpec({ execution: expiredExecution }), "select"), {
    action: "blocked",
    reason: "deadline",
  });

  const liveDeadline = Math.floor(Date.now() / 1000) + 600;
  const budgetExhaustedExecution = {
    role: "owner",
    destination: { verifiedAstraPersistent: true, enforcesDeadline: true },
    brief: {
      authorized: true, unblocked: true, longExecution: true,
      objective: "finish", done: "all green", scope: "project",
      measure: "tests", quality: "suite", checks: ["suite"],
      deadline: liveDeadline, maxAttempts: 3, maxStalled: 2, trials: [], next: "step-1",
      limits: { requests: 5 },
    },
    evidence: {
      usage: [{ id: "lead", requests: 5, input: 100, output: 10 }],
      reserved: { requests: 1 },
    },
  };
  assert.deepEqual(await runPacket(compactBoundSpec({ execution: budgetExhaustedExecution }), "select"), {
    action: "blocked",
    reason: "budget",
  });

  // 7. persistent-preflight block when execution is omitted
  const persistentSpec = compactBoundSpec({
    tasks: [{ id: "long", outputs: ["code"], pin: { effort: "persistent" } }],
  });
  assert.deepEqual(await runPacket(persistentSpec, "select"), {
    action: "blocked",
    reason: "persistent-preflight",
  });
});

test("select-packet verify computes route keys strictly from observed runtime fields and never copies decision fields", async () => {
  const spec = compactBoundSpec({
    tasks: [{ id: "impl", outputs: ["code"], pin: { model: astra } }],
  });
  const decision = (await runPacket(spec, "select")).decisions[0];
  assert.equal(decision.action, "assign");

  const observed = observedFromDirect(decision, { tools: ["git", "repo"] });
  // Unsorted tools still produce the exact canonical hash.
  assert.equal(routeKey({ ...observed, tools: ["repo", "git"] }), decision.route);

  const verified = await runPacket({ decision, revision: "r1", worker: "w1", observed }, "verify");
  assert.deepEqual(verified, { action: "verified", id: "impl", route: decision.route, worker: "w1" });

  // Tampering with any observed runtime field must hold (never silently copied from decision).
  for (const patch of [
    { model: "opus" },
    { effort: "high" },
    { provider: "anthropic" },
    { account: "a9" },
    { tenant: "t9" },
    { permission: "p9" },
    { engine: "ce" },
    { worker: "w2" },
    { id: "other" },
    { tools: ["repo"] },
  ]) {
    const res = await runPacket({
      decision, revision: "r1", worker: "w1", observed: { ...observed, ...patch },
    }, "verify");
    assert.equal(res.action, "hold", JSON.stringify(patch));
  }

  // Attempting to copy decision.route or forge origin is rejected fail-closed.
  assert.equal(expandVerify({
    decision, revision: "r1", worker: "w1", observed: { ...observed, route: decision.route },
  }).reason, "invalid-receipt");
  assert.equal(expandVerify({
    decision, revision: "r1", worker: "w1", observed: { ...observed, origin: "decision" },
  }).reason, "invalid-receipt");
});

test("select-packet verify handles OCX pooled routes and runtime/Daybreak sessions without reading decision", async () => {
  const at = Math.floor(Date.now() / 1000);
  const spec = {
    client: "claude",
    batch: "b2",
    defaults: { scope: "project", data: "private", endpoint: "local", tools: ["repo"], checks: ["rev"] },
    tasks: [{
      id: "rev1",
      outputs: ["finding"],
      review: "independent",
      pin: { originalUser: true, provider: "openai", model: "gpt-6-sol", program: "daybreak_blue" },
    }],
    host: {
      revision: "r2",
      session: "s2",
      sources: [{
        name: "ocx-live",
        provider: "openai",
        complete: true,
        models: [{ slug: "gpt-6-sol", visibility: "list", enabled: true, levels: ["high"] }],
        runtime: { ocxPool: "gw1", session: "s2", observedAt: at },
      }],
      routes: [{
        source: "ocx-live",
        model: "gpt-6-sol",
        provider: "openai",
        ocxPool: "gw1",
        allowance: "pool1",
        host: "local",
        audience: "team",
        transport: "cli",
        tool: "codex",
        mode: "explicit",
        proof: "guarantee",
        trust: "shared",
        tools: ["repo"],
        permission: "p-ocx",
        billing: "included",
        levels: ["high"],
        independent: true,
      }],
      grants: [{
        permission: "p-ocx",
        provider: "openai",
        ocxPool: "gw1",
        audience: "team",
        data: ["private"],
        endpoints: ["local"],
        scope: "project",
        tools: ["repo"],
      }],
    },
  };
  const decision = (await runPacket(spec, "select")).decisions[0];
  assert.equal(decision.action, "assign");
  assert.equal(decision.program, "daybreak_blue");
  assert.equal(decision.session, "s2");

  const observed = {
    id: "rev1",
    worker: "w-ocx",
    model: "gpt-6-sol",
    effort: "high",
    provider: "openai",
    ocxPool: "gw1",
    host: "local",
    audience: "team",
    transport: "cli",
    tool: "codex",
    mode: "explicit",
    tools: ["repo"],
    permission: "p-ocx",
    program: "daybreak_blue",
    session: "s2",
    startedAt: at,
  };
  const packet = expandVerify({ decision, revision: "r2", session: "s2", worker: "w-ocx", observed });
  assert.equal(packet.receipt.account, undefined);
  assert.equal(packet.receipt.tenant, undefined);
  assert.equal(packet.receipt.ocxPool, "gw1");
  assert.equal(packet.receipt.route, decision.route);

  const ok = await runPacket({ decision, revision: "r2", session: "s2", worker: "w-ocx", observed }, "verify");
  assert.equal(ok.action, "verified");

  // Omitting observed session or program must NOT borrow them from decision -> verify holds.
  for (const omit of [{ session: undefined }, { program: undefined }]) {
    const res = await runPacket({
      decision, revision: "r2", session: "s2", worker: "w-ocx", observed: { ...observed, ...omit },
    }, "verify");
    assert.equal(res.action, "hold");
  }
});

test("select-packet rejects invalid overrides, duplicate constraints, stale sources, and unsupported commands", async () => {
  // Unsupported command (e.g. a hypothetical "continue" bypass path)
  assert.deepEqual(await runPacket(compactBoundSpec(), "continue"), {
    action: "blocked",
    reason: "invalid-request",
  });

  // Unknown top-level fields (e.g. hostFile/stateFile)
  for (const bad of [{ hostFile: "/tmp/h.json" }, { stateFile: "/tmp/s.json" }, { bypass: true }]) {
    assert.equal(expandSelect(compactBoundSpec(bad)).reason, "invalid-request");
  }

  // Disallowed trust/authority fields inside defaults
  for (const badDefault of [
    { pin: { model: astra } },
    { owner: { worker: "w1" } },
    { publication: true },
    { grants: [] },
  ]) {
    const spec = compactBoundSpec();
    spec.defaults = { ...spec.defaults, ...badDefault };
    assert.equal(expandSelect(spec).reason, "invalid-request", JSON.stringify(badDefault));
  }

  // Privileged/capability/budget flags forbidden inside host.routeDefaults
  for (const badRouteDefault of [
    { original: true },
    { independent: true },
    { publication: true },
    { tee: true },
    { transportVerified: true },
    { publicOnly: true },
    { engine: "ce" },
    { budget: "wallet" },
    { maximum: 5 },
    { ocxPool: "gw1", account: "a0" },
  ]) {
    const spec = compactBoundSpec();
    spec.host.routeDefaults = { ...spec.host.routeDefaults, ...badRouteDefault };
    assert.equal(expandSelect(spec).reason, "invalid-request", JSON.stringify(badRouteDefault));
  }

  // Contradictory OCX row with direct routeDefaults rejected
  const mixed = compactBoundSpec();
  mixed.host.routes.push({ model: "openai/gpt-6-sol", provider: "openai", ocxPool: "gw1" });
  assert.equal(expandSelect(mixed).reason, "invalid-request");

  // Duplicate constraint ID across top-level constraints and inline task constraint rejected
  const dup = compactBoundSpec({
    tasks: [{ id: "impl", outputs: ["code"], pin: { model: astra } }],
    constraints: [{ id: "impl", pin: { model: "opus" } }],
  });
  assert.equal(expandSelect(dup).reason, "invalid-constraint");

  // Stale explicit source revision is preserved (never overwritten with host.revision)
  const stale = compactBoundSpec();
  stale.host.sources[0].revision = "r0";
  const expanded = expandSelect(stale);
  assert.equal(expanded.host.sources[0].revision, "r0");
  assert.equal((await runPacket(stale, "select")).action, "metadata");
});

test("select-packet CLI stays stateless and supports expand-only and --run for select and verify", t => {
  const dir = home(t);
  const spec = compactBoundSpec({
    tasks: [{ id: "impl", outputs: ["code"], pin: { model: astra } }],
  });

  // Expand-only mode writes no files and returns expanded packet
  const expanded = invoke(spec, ["select"], { dir });
  assert.equal(expanded.host.routeDefaults, undefined);
  assert.equal(expanded.tasks[0].id, "impl");
  assert.deepEqual(readdirSync(dir), []);

  // --run select
  const selected = invoke(spec, ["select", "--run"], { dir });
  const decision = selected.decisions[0];
  assert.equal(decision.action, "assign");

  // --run verify
  const verified = invoke({
    decision, revision: "r1", worker: "w1", observed: observedFromDirect(decision),
  }, ["verify", "--run"], { dir });
  assert.equal(verified.action, "verified");

  // Reject invalid CLI combinations
  assert.equal(invoke(spec, ["verify", "--ocx-pool", "gw1", "--run"], { dir }).reason, "invalid-request");
  assert.equal(invoke(spec, ["select", "--ocx-pool", "gw1"], { dir }).reason, "invalid-request");
  assert.equal(invoke(spec, ["continue", "--run"], { dir }).reason, "invalid-request");
  assert.equal(invoke(spec, ["--unknown"], { dir }).reason, "invalid-request");
});
