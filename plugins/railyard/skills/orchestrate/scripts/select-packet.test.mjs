import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { expandSelect, expandVerify, routeKey, runPacket } from "./select-packet.mjs";
import { route as hostRoute } from "./route.mjs";
import { approve } from "./test/host-record.mjs";

const helper = join(import.meta.dirname, "select-packet.mjs");
const now = 1800000000;
const astra = "gpt-6.3-astra";
const levels = ["low", "medium", "high", "xhigh"];

// Deterministic in-process host options so unit tests never touch live routing state.
const isolatedOptions = () => ({
  snapshot: { mode: () => "balanced", windows: () => ({}) },
  adaptive: { jobs: { held: () => false, estimate: () => undefined, jobs: [] } },
});

function home(t) {
  const dir = mkdtempSync(join(tmpdir(), "select-packet-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function invoke(input, args = ["--run"], { dir, time = now, raw } = {}) {
  const scratch = !dir && mkdtempSync(join(tmpdir(), "select-packet-state-"));
  let run;
  try {
    run = spawnSync(process.execPath, [
      "--import", "data:text/javascript,Date.now=()=>" + time * 1000,
      helper, ...args,
    ], {
      input: raw ?? JSON.stringify(input), encoding: "utf8", timeout: 5000, cwd: dir,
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
      effects: [],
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
        host: "local",
        audience: "team",
        transport: "native",
        tool: "spawn_agent",
        mode: "explicit",
        tools: ["repo", "git"],
        levels,
      },
      routes: [
        {
          model: astra, provider: "openai", account: "a0", allowance: "pool0",
          tenant: "t1", proof: "guarantee", trust: "shared", permission: "p-openai", billing: "included",
        },
        {
          model: "opus", provider: "anthropic", account: "a1", allowance: "pool1",
          tenant: "t2", proof: "guarantee", trust: "shared", permission: "p-anthropic", billing: "included",
        },
      ],
      grants: [
        {
          permission: "p-openai", tenant: "t1", audience: "team",
          data: ["private", "public"], endpoints: ["local"], scope: "project", tools: ["repo", "git"],
        },
        {
          permission: "p-anthropic", tenant: "t2", audience: "team",
          data: ["private", "public"], endpoints: ["local"], scope: "project", tools: ["repo", "git"],
        },
      ],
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
  const opts = isolatedOptions();
  const spec = compactBoundSpec({
    tasks: [
      { id: "impl", outputs: ["code"] },
      { id: "tests", outputs: ["tests"], dependencies: ["impl"] },
    ],
    constraints: [{ id: "impl", source: { id: "impl", ref: "policy" }, pin: { model: astra } }],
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
  assert.deepEqual(JSON.parse(JSON.stringify(expanded.constraints)), [{ id: "impl", source: { id: "impl", ref: "policy" }, pin: { model: astra } }]);

  const viaPacket = await runPacket(spec, "select", opts);
  const viaRoute = await hostRoute(expanded, "select", opts);
  assert.deepEqual(viaPacket, viaRoute);
  const first = viaPacket.decisions[0];
  assert.equal(first.action, "assign");
  assert.equal(first.model, astra);

  // Bound continuation still routes through route.mjs select and returns retain/continue.
  const followUp = compactBoundSpec({
    tasks: [{ id: "impl", outputs: ["code"] }],
    constraints: [{
      id: "impl",
      owner: { worker: "w1", route: first.route, effort: first.effort, verified: true },
    }],
  });
  const retained = (await runPacket(followUp, "select", opts)).decisions[0];
  assert.equal(retained.action, "retain");
  assert.equal(retained.step, "continue");
  assert.equal(retained.worker, "w1");
});

test("select-packet preserves all route.mjs authorization, separation, review, and #148 execution blocks", async () => {
  const opts = isolatedOptions();

  // 1. External writes need a matching publication grant, even on a fresh fork.
  const pubSpec = compactBoundSpec({
    tasks: [{ id: "ship", outputs: ["publish"], endpoint: "external", effects: ["write"] }],
  });
  for (const grant of pubSpec.host.grants) grant.endpoints.push("external");
  assert.equal(invoke(pubSpec).decisions[0].reason, "publication-authority");
  pubSpec.host.grants[0].publication = true;
  const publisher = invoke(pubSpec).decisions[0];
  assert.equal(publisher.action, "assign");
  assert.equal(publisher.args.fork_turns, "none");
  assert.equal(publisher.prepareOnly, false);
  assert.equal(publisher.binding.permission, "p-openai");
  pubSpec.host.grants[0].audience = "other";
  assert.equal(invoke(pubSpec).decisions[0].action, "blocked");

  // 2. separate-design block
  const designSpec = compactBoundSpec({
    tasks: [{ id: "mix", outputs: ["design", "code"] }],
  });
  assert.equal((await runPacket(designSpec, "select", opts)).decisions[0].reason, "separate-design");

  // 3. independent-review block (route lacks independent: true)
  const reviewSpec = compactBoundSpec({
    tasks: [{ id: "rev", outputs: ["finding"] }],
    constraints: [{ id: "rev", review: "independent" }],
  });
  assert.equal((await runPacket(reviewSpec, "select", opts)).decisions[0].reason, "independent-review");

  // 4. metered budget block
  const meteredSpec = compactBoundSpec();
  meteredSpec.host.routes[0].billing = "metered";
  meteredSpec.host.routes[0].budget = "wallet";
  meteredSpec.host.routes[0].maximum = 10;
  meteredSpec.host.routes.pop();
  meteredSpec.host.sources[0].models.pop();
  meteredSpec.budgets = [{ id: "wallet", exclusive: true, limit: 10, committed: 6, reserved: 0 }];
  assert.equal((await runPacket(meteredSpec, "select", opts)).decisions[0].action, "blocked");

  // 5. deadlineSeconds: 0 block
  assert.deepEqual(await runPacket(compactBoundSpec({ deadlineSeconds: 0 }), "select", opts), {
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
  assert.deepEqual(await runPacket(compactBoundSpec({ execution: expiredExecution }), "select", opts), {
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
  assert.deepEqual(await runPacket(compactBoundSpec({ execution: budgetExhaustedExecution }), "select", opts), {
    action: "blocked",
    reason: "budget",
  });

  // 7. persistent-preflight block when execution is omitted
  const persistentSpec = compactBoundSpec({
    tasks: [{ id: "long", outputs: ["code"] }],
    constraints: [{ id: "long", pin: { effort: "persistent" } }],
  });
  persistentSpec.tasks.push({ id: "other", outputs: ["tests"] });
  const [held, other] = (await runPacket(persistentSpec, "select", opts)).decisions;
  assert.deepEqual([held.action, held.reason, other.action], ["blocked", "persistent-preflight", "assign"]);
});

test("select-packet verify computes route keys strictly from observed runtime fields and never copies decision fields", async () => {
  const opts = isolatedOptions();
  const spec = compactBoundSpec({
    tasks: [{ id: "impl", outputs: ["code"] }],
    constraints: [{ id: "impl", source: { id: "impl", ref: "policy" }, pin: { model: astra } }],
  });
  const decision = (await runPacket(spec, "select", opts)).decisions[0];
  assert.equal(decision.action, "assign");

  const observed = observedFromDirect(decision, { tools: ["git", "repo"] });
  // Unsorted tools still produce the exact canonical hash.
  assert.equal(routeKey({ ...observed, tools: ["repo", "git"] }), decision.route);

  const evidence = { decision, revision: "r1", worker: "w1", observed };
  assert.deepEqual(await runPacket(evidence, "verify"), { action: "hold", reason: "runtime-unverified", consistent: true });
  const actual = { id: "impl", worker: "w1", model: astra, effort: "medium", revision: "r1",
    provider: "openai", account: "a0", host: "local", tenant: "t1", audience: "team",
    transport: "native", tool: "spawn_agent", mode: "explicit", tools: ["repo", "git"], permission: "p-openai" };
  const observedHost = { observeLaunch: worker => worker === "w1" ? actual : null };
  const verified = await runPacket(evidence, "verify", observedHost);
  assert.deepEqual(verified, { action: "verified", id: "impl", route: decision.route, worker: "w1" });

  // Tampering with any observed runtime field must hold (never silently copied from decision).
  for (const patch of [
    { revision: "r2" },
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
    const changed = patch.revision ? { ...evidence, ...patch } : { ...evidence, observed: { ...observed, ...patch } };
    assert.equal((await runPacket(changed, "verify", observedHost)).action, "hold", JSON.stringify(patch));
    const drift = { observeLaunch: () => ({ ...actual, ...patch }) };
    assert.equal((await runPacket(evidence, "verify", drift)).action, "hold", JSON.stringify(patch));
  }

  // Attempting to copy decision.route, forge origin, or pass removed runtime boolean is rejected fail-closed.
  for (const bad of [{ route: decision.route }, { origin: "decision" }, { runtime: false }]) {
    assert.equal(expandVerify({
      decision, revision: "r1", worker: "w1", observed: { ...observed, ...bad },
    }).reason, "invalid-receipt", JSON.stringify(bad));
  }
});

test("read-only review receipts bind the observed sandbox through independent verification", async () => {
  const spec = compactBoundSpec({ tasks: [{ id: "review", outputs: ["finding"] }] });
  Object.assign(spec.host.routes[0], { independent: true, sandbox: "read-only" });
  const [decision] = (await runPacket(spec, "select", isolatedOptions())).decisions;
  const observed = observedFromDirect(decision, { sandbox: "read-only" });
  const input = { decision, revision: "r1", worker: "w1", observed };
  const host = { observeLaunch: () => ({ ...observed, revision: "r1" }) };
  assert.equal((await runPacket(input, "verify", host)).action, "verified");
  for (const sandbox of [undefined, "workspace-write"]) {
    assert.equal((await runPacket({ ...input, observed: { ...observed, sandbox } }, "verify", host)).action, "hold");
    assert.equal((await runPacket(input, "verify", { observeLaunch: () => ({ ...host.observeLaunch(), sandbox }) })).action, "hold");
  }
  assert.equal(expandVerify({ ...input, observed: { ...observed, sandbox: "other" } }).reason, "invalid-receipt");
});

test("select-packet verify handles OCX pooled routes and Daybreak sessions while direct route.mjs keeps optional program", async () => {
  const opts = isolatedOptions();
  const at = Math.floor(Date.now() / 1000);
  const spec = {
    client: "claude",
    batch: "b2",
    defaults: { scope: "project", data: "private", endpoint: "local", effects: [], tools: ["repo"], checks: ["rev"] },
    tasks: [{ id: "rev1", outputs: ["finding"] }],
    constraints: [{
      id: "rev1", source: { id: "rev1", ref: "choice" },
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
  opts.resolveChoice = () => ({ id: "rev1", batch: "b2", scope: "project", outputs: ["finding"], revision: "r2",
    review: "independent", ref: "choice", origin: "user", expiresAt: at + 60, revoked: false, allowRoleOverride: true,
    pin: { originalUser: true, provider: "openai", model: "gpt-6-sol", program: "daybreak_blue" } });
  const decision = (await runPacket(spec, "select", opts)).decisions[0];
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

  opts.observeLaunch = () => ({ ...observed, revision: "r2" });
  const ok = await runPacket({ decision, revision: "r2", session: "s2", worker: "w-ocx", observed }, "verify", opts);
  assert.equal(ok.action, "verified");

  // Direct route.mjs verify preserves the optional-program receipt contract when program is omitted on the wire.
  const { program: _omitted, ...wireReceipt } = packet.receipt;
  assert.equal((await hostRoute({
    decision, revision: "r2", session: "s2", worker: "w-ocx", receipt: wireReceipt,
  }, "verify", opts)).action, "verified");

  // Omitting observed session or program in select-packet must NOT copy them from decision -> verify holds.
  for (const omit of [{ session: undefined }, { program: undefined }]) {
    const res = await runPacket({
      decision, revision: "r2", session: "s2", worker: "w-ocx", observed: { ...observed, ...omit },
    }, "verify", opts);
    assert.equal(res.action, "hold");
  }
});

test("select-packet rejects prototype tricks, inherited limits bypass, privilege defaults, missing effects, and inline constraints", async () => {
  const opts = isolatedOptions();

  // 1. Inherited execution properties on non-plain objects must be rejected (never silently dropped).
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
  const withInherited = Object.assign(Object.create({ execution: expiredExecution }), expandSelect(compactBoundSpec()));
  assert.equal((await runPacket(withInherited, "select", opts)).reason, "invalid-request");

  // 2. JSON __proto__ keys must be rejected fail-closed.
  const protoSpec = JSON.parse(JSON.stringify(compactBoundSpec()));
  delete protoSpec.host.routes[0].account;
  const rawWithProto = JSON.stringify(protoSpec).replace(
    '"provider":"openai"',
    '"provider":"openai","__proto__":{"account":"a0"}',
  );
  assert.equal(invoke(null, ["select", "--run"], { raw: rawWithProto }).reason, "invalid-request");
  assert.equal(routeKey(Object.assign(Object.create({ account: "a0" }), {
    provider: "openai", host: "local", tenant: "t1", audience: "team",
    transport: "native", model: astra, tool: "spawn_agent", mode: "explicit",
    tools: ["repo"], permission: "p1",
  })), null);

  // 3. Unsupported command (e.g. a hypothetical "continue" bypass path)
  assert.deepEqual(await runPacket(compactBoundSpec(), "continue", opts), {
    action: "blocked",
    reason: "invalid-request",
  });

  // 4. Unknown top-level fields (e.g. hostFile/stateFile)
  for (const bad of [{ hostFile: "/tmp/h.json" }, { stateFile: "/tmp/s.json" }, { bypass: true }]) {
    assert.equal(expandSelect(compactBoundSpec(bad)).reason, "invalid-request");
  }

  // 5. Missing effects must NOT default to [] (would silently disable writer isolation).
  const noEffects = compactBoundSpec({
    tasks: [
      { id: "w1", outputs: ["code"], resources: ["repo"] },
      { id: "w2", outputs: ["repair"], resources: ["repo"] },
    ],
  });
  delete noEffects.defaults.effects;
  assert.equal((await runPacket(noEffects, "select", opts)).reason, "invalid-request");

  // 6. Inline authority-bearing constraint fields on tasks are rejected (must stay in top-level constraints).
  for (const inline of [
    { history: { model: astra, provider: "openai", effort: "medium" } },
    { pin: { originalUser: true, model: "opus", provider: "anthropic" } },
    { owner: { worker: "w1", route: "a".repeat(64), effort: "medium", verified: true } },
    { review: "independent" },
    { engine: "ce" },
  ]) {
    assert.equal(expandSelect(compactBoundSpec({
      tasks: [{ id: "impl", outputs: ["code"], ...inline }],
    })).reason, "invalid-request", JSON.stringify(inline));
  }

  // 7. Disallowed trust/authority fields inside defaults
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

  // 8. Binding-specific authorization/trust/proof/billing/identity flags forbidden inside host.routeDefaults
  for (const badRouteDefault of [
    { permission: "p-openai" },
    { trust: "shared" },
    { proof: "guarantee" },
    { billing: "included" },
    { provider: "openai" },
    { account: "a0" },
    { tenant: "t1" },
    { ocxPool: "gw1" },
    { allowance: "pool0" },
    { original: true },
    { independent: true },
    { publication: true },
    { tee: true },
    { transportVerified: true },
    { publicOnly: true },
    { engine: "ce" },
    { budget: "wallet" },
    { maximum: 5 },
  ]) {
    const spec = compactBoundSpec();
    spec.host.routeDefaults = { ...spec.host.routeDefaults, ...badRouteDefault };
    assert.equal(expandSelect(spec).reason, "invalid-request", JSON.stringify(badRouteDefault));
  }

  // 9. Budget/maximum on a route without explicit billing:"metered" is rejected.
  const badBudgetRoute = compactBoundSpec();
  badBudgetRoute.host.routes[0].budget = "wallet";
  badBudgetRoute.host.routes[0].maximum = 10;
  assert.equal(expandSelect(badBudgetRoute).reason, "invalid-request");

  // 10. Stale explicit source revision is preserved (never overwritten with host.revision).
  const stale = compactBoundSpec();
  stale.host.sources[0].revision = "r0";
  const expanded = expandSelect(stale);
  assert.equal(expanded.host.sources[0].revision, "r0");
  assert.equal((await runPacket(stale, "select", opts)).action, "metadata");

  // 11. Duplicate constraint IDs fail closed even in expand-only mode.
  assert.equal(expandSelect(compactBoundSpec({
    constraints: [{ id: "impl" }, { id: "impl" }],
  })).reason, "invalid-constraint");

  // 12. Non-enumerable constraints/limits fail closed (never silently discarded).
  const hiddenDeadline = compactBoundSpec();
  Object.defineProperty(hiddenDeadline, "deadlineSeconds", { value: 0 });
  assert.equal((await runPacket(hiddenDeadline, "select", opts)).reason, "invalid-request");
  const hiddenPin = compactBoundSpec({ constraints: [{ id: "impl" }] });
  Object.defineProperty(hiddenPin.constraints[0], "pin", { value: { model: "opus" } });
  assert.equal((await runPacket(hiddenPin, "select", opts)).reason, "invalid-request");

  // 13. Custom array prototypes, sparse arrays, and Object.prototype pollution cannot satisfy verification.
  const decision = (await runPacket(compactBoundSpec({
    constraints: [{ id: "impl", source: { id: "impl", ref: "policy" }, pin: { model: astra } }],
  }), "select", opts)).decisions[0];
  const baseObserved = observedFromDirect(decision);
  const forgedTools = Object.setPrototypeOf(Array(2), Object.assign(Object.create(Array.prototype), { 0: "git", 1: "repo" }));
  assert.equal((await runPacket({
    decision, revision: "r1", worker: "w1", observed: { ...baseObserved, tools: forgedTools },
  }, "verify")).reason, "invalid-request");
  assert.equal(routeKey({ ...baseObserved, tools: forgedTools }), null);

  const missingAccount = { ...baseObserved };
  delete missingAccount.account;
  Object.defineProperty(Object.prototype, "account", { value: "a0", configurable: true, writable: true });
  try {
    assert.equal(routeKey(missingAccount), null);
    assert.equal((await runPacket({
      decision, revision: "r1", worker: "w1", observed: missingAccount,
    }, "verify")).reason, "invalid-receipt");
  } finally {
    delete Object.prototype.account;
  }

  // 14. Object.prototype pollution (effects, route, setter on deadlineSeconds, descriptor value) cannot bypass checks.
  const specNoEffects = compactBoundSpec();
  delete specNoEffects.defaults.effects;
  Object.defineProperty(Object.prototype, "effects", { value: [], configurable: true, writable: true });
  try {
    assert.equal((await runPacket(specNoEffects, "select", opts)).reason, "invalid-request");
  } finally {
    delete Object.prototype.effects;
  }

  const decisionNoRoute = { ...decision };
  delete decisionNoRoute.route;
  Object.defineProperty(Object.prototype, "route", { value: decision.route, configurable: true, writable: true });
  try {
    assert.equal((await runPacket({
      decision: decisionNoRoute, revision: "r1", worker: "w1", observed: baseObserved,
    }, "verify")).action, "hold");
  } finally {
    delete Object.prototype.route;
  }

  Object.defineProperty(Object.prototype, "deadlineSeconds", { set() {}, configurable: true });
  try {
    assert.equal((await runPacket(compactBoundSpec({ deadlineSeconds: 0 }), "select", opts)).reason, "deadline");
  } finally {
    delete Object.prototype.deadlineSeconds;
  }

  const getterObserved = { ...baseObserved };
  Object.defineProperty(getterObserved, "id", { enumerable: true, get: () => decision.ids[0] });
  Object.defineProperty(Object.prototype, "value", { value: "default", configurable: true, writable: true });
  try {
    assert.equal((await runPacket({
      decision, revision: "r1", worker: "w1", observed: getterObserved,
    }, "verify")).action, "blocked");
  } finally {
    delete Object.prototype.value;
  }
});

test("select-packet CLI stays stateless and supports expand-only and --run for select and verify", t => {
  const dir = home(t);
  const spec = compactBoundSpec({
    tasks: [{ id: "impl", outputs: ["code"] }],
    constraints: [{ id: "impl", source: { id: "impl", ref: "policy" }, pin: { model: astra } }],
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
  assert.deepEqual(verified, { action: "hold", reason: "runtime-unverified", consistent: true });

  // Reject invalid CLI combinations including option-shaped --ocx-pool values
  for (const args of [
    ["verify", "--ocx-pool", "gw1", "--run"],
    ["select", "--ocx-pool", "gw1"],
    ["select", "--run", "--ocx-pool", "--run"],
    ["select", "--run", "--ocx-pool", "--unknown"],
    ["continue", "--run"],
    ["--unknown"],
  ]) {
    assert.equal(invoke(spec, args, { dir }).reason, "invalid-request", JSON.stringify(args));
  }
});

test("compact native and bound selection accept catalog rows and hold unsupported claims before ranking", async t => {
  const row = (slug, extra) => ({ slug, visibility: "list", supported_reasoning_levels: levels.map(effort => ({ effort })), ...extra });
  const catalog = JSON.stringify({ models: [row(astra, { default_reasoning_level: "medium" }), row("gpt-6.1-sol"), row("anthropic/claude-opus-5-6"), row("future/model"),
    row("member/" + astra), row("openai/other")] });
  const project = (...args) => JSON.parse(spawnSync(process.execPath, [join(import.meta.dirname, "catalog.mjs"), "codex", ...args],
    { input: catalog, encoding: "utf8" }).stdout).models;
  const models = project();
  // A prefixed native ID can select an account, so it never becomes another provider.
  assert.deepEqual(models.map(m => [m.provider, m.slug]), [["openai", astra], ["openai", "gpt-6.1-sol"],
    ["anthropic", "anthropic/claude-opus-5-6"], ["future", "future/model"]]);
  assert.deepEqual(project("openai"), models.slice(0, 2));
  // A stated provider settles identity, and rows that disagree about it leave none.
  const slugs = (...rows) => JSON.parse(spawnSync(process.execPath, [join(import.meta.dirname, "catalog.mjs"), "codex"],
    { input: JSON.stringify({ models: rows }), encoding: "utf8" }).stdout).models.filter(m => m.enabled).map(m => m.slug);
  assert.deepEqual(slugs(row(astra), row("future/" + astra, { provider: "future" })), [astra, "future/" + astra]);
  assert.deepEqual(slugs(row("member/" + astra, { provider: "openai" }), null, row(undefined), row("a/b/c")), []);
  assert.deepEqual(slugs(row("future/model"), row("future/model", { provider: "other", disabled: true })), []);
  assert.deepEqual(slugs(row(astra), row("future/" + astra, { provider: "future" }), row("future/" + astra, { disabled: true })), [astra]);

  // The raw CLI cannot turn a copied lead setting into authority.
  const native = JSON.parse(spawnSync(process.execPath, [join(import.meta.dirname, "route.mjs"), "select"], {
    encoding: "utf8", env: { PATH: "", HOME: home(t), RAILYARD_ROUTING_HOME: home(t) }, input: JSON.stringify({ client: "codex", batch: "b1",
      tasks: [{ id: "fix", scope: "project", data: "public", outputs: ["code"], effects: ["write"], tools: ["repo"], checks: ["suite"],
        dependencies: [], endpoint: "local" }],
      constraints: [{ id: "fix", pin: { model: astra, provider: "openai", effort: "high" } }],
      models: models.map(({ slug, provider, levels, hidden }) => ({ model: slug, provider, levels, ...(hidden && { hidden }) })),
      access: [{ scope: "project", data: ["public"], tools: ["repo"] }] }),
  }).stdout).decisions[0];
  assert.deepEqual([native.action, native.reason, native.args], ["blocked", "missing-choice-source", undefined]);
  const packet = {
    client: "codex", batch: "mixed", models,
    defaults: { scope: "project", data: "public", endpoint: "local", effects: [], tools: [], checks: ["suite"] },
    tasks: [{ id: "fix", outputs: ["code"] }, { id: "review", outputs: ["finding"] }],
    access: [{ scope: "project", data: ["public"], tools: [] }],
  };
  const normalized = models.map(({ slug, levels, provider }) => ({ model: slug, levels, provider }));
  normalized[0].default = "medium";
  const excluded = [{ ...models[0], enabled: false }, { ...models[1], spawn: false }];
  assert.deepEqual(expandSelect({ ...packet, models: excluded }).models,
    normalized.slice(0, 2).map(row => ({ ...row, spawn: false })));
  const raw = { ...expandSelect(packet), models: normalized };
  assert.deepEqual(expandSelect(packet).models, normalized);
  const opts = isolatedOptions();
  const mixed = await runPacket(packet, "select", opts);
  assert.deepEqual(mixed, await hostRoute(raw, "select", opts));
  assert.deepEqual(mixed.decisions.map(d => d.qualified), [4, 4]);
  assert.deepEqual(invoke(packet), mixed);
  const [first] = models;
  for (const bad of [{ enabled: false }, { spawn: false }, { levels: ["unknown"] }, { default: "unknown" },
    { provider: "another" }, { visibility: "unknown" }, { hidden: "false" }, { model: "other" }]) {
    const disputed = await runPacket({ ...packet, models: [...models, { ...first, ...bad }] }, "select", opts);
    assert.deepEqual(disputed.decisions.map(d => d.qualified), [3, 3], JSON.stringify(bad));
  }
  const projected = project();
  projected[0].default = "medium";
  projected[0].visibility = "hide";
  const hidden = { ...packet, models: projected };
  assert.deepEqual(expandSelect(hidden).models[0], { ...normalized[0], default: "medium", hidden: true });
  assert.deepEqual((await runPacket(hidden, "select", opts)).decisions.map(d => d.qualified), [3, 3]);

  const spec = ({ outputs = ["code", "tests", "publish"], served = ["openai", "anthropic", "future"], ...rule } = {}) => ({
    client: "codex", batch: "b1",
    tasks: [{ id: "fix", scope: "project", data: "public", outputs, effects: ["write"], tools: ["repo"], checks: ["suite"],
      endpoint: outputs.includes("publish") ? "external" : "local" }],
    constraints: [{ id: "fix", ...rule }],
    host: { revision: "r1", sources: [{ name: "live", complete: true, models }],
      routes: served.map(provider => ({ source: "live", provider, ocxPool: "pool", allowance: provider, host: "local", audience: "team",
        transport: "native", tool: "spawn_agent", mode: "explicit", tools: ["repo"], levels, proof: "guarantee", trust: "shared",
        permission: provider, billing: "included" })),
      grants: served.map(provider => ({ permission: provider, provider, ocxPool: "pool", audience: "team", data: ["public"],
        endpoints: ["local", "external"], scope: "project", tools: ["repo"], publication: true })) },
  });
  const pick = options => invoke(spec(options)).decisions[0];

  // The full listing exposes a provider the caller left out. A listing filtered beforehand cannot.
  assert.equal(invoke(spec({ served: ["openai"] })).action, "metadata");
  assert.equal(pick({ outputs: ["code", "tests", "publish", "design"] }).reason, "separate-design");
  const open = pick();
  assert.deepEqual([open.action, open.reason, open.effort, open.qualified], ["assign", "implementation", "medium", 4]);

  const lead = { model: astra, provider: "openai", effort: "high" };
  const source = { id: "fix", ref: "policy" };
  const copied = pick({ pin: lead });
  assert.deepEqual([copied.action, copied.args, copied.qualified], ["blocked", undefined, 0]);
  const opus = { model: "anthropic/claude-opus-5-6", provider: "anthropic", effort: "medium" };
  // A sourced claim selects exactly what an unclaimed request selects.
  for (const claim of [{ pin: opus }, { pin: { model: astra } }, { pin: { provider: "future" } }, { pin: { effort: "high" } }]) {
    assert.deepEqual(pick({ ...claim, source }), open, JSON.stringify(claim));
  }
  assert.deepEqual(pick({ outputs: ["design"], pin: lead, source }), pick({ outputs: ["design"] }));
  const missing = spec({ pin: opus, source, served: ["openai"] });
  missing.host.checked = true;
  assert.equal(invoke(missing).decisions[0].provider, "openai");
  const owner = { worker: "w1", route: open.route, effort: open.effort, verified: true };
  assert.deepEqual([pick({ owner }).action, pick({ owner }).model], ["retain", open.model]);

  const providers = new Set(Array.from({ length: 12 }, (_, i) => invoke({ ...spec({ outputs: ["code"] }), batch: "b" + i }).decisions[0].provider));
  assert.ok(providers.size > 1, "open work spreads across eligible providers");
});

const opus = "anthropic/claude-opus-5-6";
function ordinary(ids) {
  return {
    client: "codex", batch: "work",
    defaults: { scope: "project", data: "public", endpoint: "local", effects: [], tools: [], checks: ["suite"] },
    tasks: ids.map(id => ({ id, outputs: ["code"] })),
    models: [{ slug: astra, provider: "openai", levels, enabled: true },
      { slug: opus, provider: "anthropic", levels, enabled: true }],
    access: [{ scope: "project", data: ["public"], tools: [] }],
  };
}
const source = id => ({ id, ref: "instruction" });
const approved = id => ({
  id, ref: "instruction", batch: "work", scope: "project", outputs: ["code"], origin: "user",
  expiresAt: now + 1, revoked: false, allowRoleOverride: true,
  pin: { model: astra, provider: "openai", originalUser: true },
});

test("22 tasks across 27 packets require a scoped choice and preserve legitimate uniform outcomes", async () => {
  const ids = Array.from({ length: 22 }, (_, i) => "task" + i);
  const packets = [...ids, ...ids.slice(0, 5)].map(id => ordinary([id]));
  const approvals = new Map(ids.map(id => [id, approved(id)]));
  const opts = { ...isolatedOptions(), now, resolveChoice: ({ id }) => approvals.get(id) ?? null };
  const named = { provider: "openai", model: astra, originalUser: true };
  for (const packet of packets) {
    const [{ id }] = packet.tasks;
    for (const pin of [{ model: astra }, { model: astra, originalUser: true }, named]) {
      const spec = { ...packet, constraints: [{ id, pin }] };
      const result = await runPacket(spec, "select", opts);
      assert.deepEqual(result, await hostRoute(expandSelect(spec), "select", opts));
      const [d] = result.decisions;
      assert.deepEqual([d.action, d.reason, d.qualified, d.args], ["blocked", "missing-choice-source", 0, undefined]);
    }
    const spec = { ...packet, constraints: [{ id, source: source(id), pin: named }] };
    const [d] = (await runPacket(spec, "select", opts)).decisions;
    assert.deepEqual([d.model, d.effort, d.source, d.verification, d.qualified], [astra, "medium", "instruction", "verified", 1]);
    assert.deepEqual(d.args, { fork_turns: "none", model: astra, reasoning_effort: "medium" });
    assert.equal(d.launch, "requested, not observed");
  }
  const batch = ordinary(ids);
  const [one, open] = (await runPacket({ ...batch, constraints: [{ id: ids[0], pin: named, source: source(ids[0]) }] },
    "select", { ...opts, resolveChoice: ({ id }) => id === ids[0] ? approved(id) : null })).decisions;
  assert.deepEqual([one.model, one.qualified, open.ids.length, open.qualified, open.source], [astra, 1, 21, 2, null]);
  batch.access[0].providers = ["openai"];
  const [limited] = (await runPacket(batch, "select", isolatedOptions())).decisions;
  assert.deepEqual([limited.ids.length, limited.model, limited.qualified, limited.exclusions], [22, astra, 1, ["data"]]);
  delete batch.access[0].providers;
  batch.models.pop();
  const [single] = (await runPacket(batch, "select", isolatedOptions())).decisions;
  assert.deepEqual([single.model, single.qualified, single.listing, single.exclusions], [astra, 1, "unattested", undefined]);
});

test("origin, complete requirements and applicability are verified before role selection and on retries", async () => {
  const spec = ordinary(["a", "b"]);
  spec.tasks[0].outputs = ["design"];
  const pin = { provider: "anthropic", model: opus, originalUser: true };
  spec.constraints = [{ id: "a", source: source("a"), pin, engine: "codex" }];
  const authority = { ...approved("a"), outputs: ["design"], engine: "codex",
    pin: { provider: "anthropic", model: opus, originalUser: true } };
  const select = async (proof, packet = spec) => {
    const options = { ...isolatedOptions(), now, resolveChoice: ({ id }) => id === "a" ? proof : null };
    const result = await runPacket(packet, "select", options);
    assert.deepEqual(result, await hostRoute(expandSelect(packet), "select", options));
    const [a, b] = result.decisions;
    assert.equal(b.action, "assign");
    return a;
  };
  assert.equal(invoke(spec).decisions[0].reason, "choice-unverified");
  for (const resolveChoice of [authority, () => { throw Error("unavailable"); }]) {
    const result = await runPacket(spec, "select", { ...isolatedOptions(), now, resolveChoice });
    assert.equal(result.decisions[0].action, "blocked");
  }
  assert.equal((await select(authority)).args.model, opus);
  for (const change of [{ id: "b" }, { batch: "other" }, { scope: "other" }, { outputs: ["code"] },
    { review: "independent" }, { origin: "policy" }, { ref: "other" }, { revoked: true }, { revoked: undefined },
    { expiresAt: now }, { pin: { ...pin, effort: "high" } }, { engine: undefined }, { allowRoleOverride: false }]) {
    const held = await select({ ...authority, ...change });
    assert.deepEqual([held.reason, held.qualified, held.args], ["choice-unverified", 0, undefined]);
  }
  assert.equal((await select(authority, { ...spec, constraints: [] })).reason, "choice-unverified");
  assert.equal((await select(authority, { ...spec, constraints: [{ ...spec.constraints[0], source: source("b") }] })).reason,
    "missing-choice-source");
  spec.constraints[0].attempts = [{ model: opus, outcome: "not-started" }];
  assert.equal((await select(authority)).action, "blocked");
  delete spec.constraints[0].attempts;
  spec.constraints[0].owner = { worker: "w", model: opus, provider: "anthropic", effort: "high" };
  assert.equal((await select(authority)).action, "retain");
  assert.equal((await select(null)).action, "blocked");
  delete spec.constraints[0].owner;
  const execution = { brief: { longExecution: true, authorized: true, unblocked: true, objective: "build",
    scope: "project", done: "tested", quality: "contracts", measure: "suite", deadline: Math.floor(Date.now() / 1000) + 600,
    checks: ["suite"], maxAttempts: 4, maxStalled: 2, trials: [], next: "test" } };
  assert.equal((await select(authority, { ...spec, execution })).model, opus);
  assert.equal((await select(null, { ...spec, execution })).action, "blocked");
  const options = { ...isolatedOptions(), now, resolveChoice: ({ id }) => id === "a" ? authority : null };
  options.adaptive.mode = "observe";
  let shadow;
  options.observe = result => { shadow = result.decisions[0]; };
  assert.equal((await runPacket(spec, "select", options)).decisions[0].model, opus);
  assert.deepEqual([shadow.model, shadow.verification], [opus, "verified"]);
});

test("partial restrictions keep other dimensions open and a held owner or required review protects its lane", async () => {
  const spec = ordinary(["a", "b"]);
  const pick = async rule => (await runPacket({ ...spec, constraints: [{ id: "a", ...rule }] }, "select", isolatedOptions())).decisions[0];
  const [open] = (await runPacket(spec, "select", isolatedOptions())).decisions;
  for (const pin of [{ model: opus }, { provider: "openai" }, { effort: "high" }]) {
    assert.equal((await pick({ pin })).reason, "missing-choice-source");
    assert.deepEqual(await pick({ pin, source: source("a") }), open);
    const host = { ...isolatedOptions(), resolveChoice: approve({ id: "a", ref: "instruction", pin }) };
    const [d] = (await runPacket({ ...spec, constraints: [{ id: "a", pin, source: source("a") }] }, "select", host)).decisions;
    assert.deepEqual([d.action, d.qualified, d.effort, d.verification], ["assign", pin.effort ? 2 : 1, pin.effort ?? "medium", "verified"]);
  }
  const locked = await pick({ engine: "codex", source: source("a") });
  assert.deepEqual([locked.action, locked.qualified], ["assign", 2]);
  for (const rule of [{ engine: "codex" }, { engine: "codex", pin: { model: astra } }]) {
    assert.equal((await pick(rule)).reason, "missing-choice-source");
    assert.deepEqual(await pick({ ...rule, source: source("a") }), locked);
  }
  assert.equal((await pick({ engine: "other", source: source("a") })).reason, "engine-lock");
  assert.deepEqual(await pick({ source: source("a"), pin: { model: "missing" } }), open);
  assert.equal((await pick({ source: source("a"), pin: { program: "daybreak_blue" } })).reason, "missing-binding");
  const history = await pick({ history: { model: opus, effort: "medium" } });
  assert.deepEqual([history.reason, history.args], ["history", { fork_turns: "all" }]);
  const owner = { worker: "active", model: astra, effort: "medium" };
  spec.defaults.effects = ["write"];
  spec.constraints = [{ id: "a", owner, pin: { model: astra } }];
  const decisions = async () => (await runPacket(spec, "select", isolatedOptions())).decisions;
  assert.deepEqual((await decisions()).map(d => d.reason), ["missing-choice-source", "writer-in-scope"]);
  spec.tasks[0] = { id: "a", outputs: ["finding"], dependencies: ["b"], effects: [] };
  delete spec.constraints[0].owner;
  assert.deepEqual((await decisions()).map(d => d.reason), ["required-check-unavailable", "missing-choice-source"]);
});

test("independent references preserve one verified writer and its carried reservation", async () => {
  const ids = ["a", "b"], spec = ordinary(ids);
  spec.defaults.effects = ["write"];
  const owner = { worker: "active", model: astra, provider: "openai", effort: "medium" };
  spec.constraints = ids.map(id => ({ id, owner, engine: "codex", source: { id, ref: "policy-" + id } }));
  const options = { ...isolatedOptions(), now, resolveChoice: facts => ({ ...facts, origin: "policy", engine: "codex",
    ref: "policy-" + facts.id, revoked: false, expiresAt: now + 1 }) };
  const check = async () => {
    const { decisions } = await runPacket(spec, "select", options);
    assert.deepEqual(decisions.map(d => [d.action, d.ids, d.verification, d.sources]),
      [["retain", ids, "verified", { a: "policy-a", b: "policy-b" }]]);
  };
  await check();
  Object.assign(spec.access[0], { billing: "metered", budget: "one", maximum: 1 });
  spec.budgets = [{ id: "one", exclusive: true, reserved: 1, limit: 1, committed: 0,
    reservations: [{ ...owner, amount: 1, ids }] }];
  await check();
  spec.budgets[0].limit = 2;
  spec.tasks.push({ id: "extra", outputs: ["code"], effects: [] });
  const resolve = options.resolveChoice;
  options.resolveChoice = facts => facts.id === "extra" ? null : { ...resolve(facts), expiresAt: now + Number(facts.id === "a") };
  assert.deepEqual((await runPacket(spec, "select", options)).decisions.map(d => [d.action, d.reason]),
    [["retain", "existing-owner"], ["blocked", "choice-unverified"], ["assign", "implementation"]]);
});

test("disabled native settings cannot launch even with an exact pin, but identify compatible owners", async () => {
  const spec = ordinary(["a"]);
  const identity = { model: astra, provider: "openai", effort: "medium" };
  const [listing] = spec.models;
  for (const flag of [{ enabled: false }, { spawn: false }]) {
    const disabled = { ...listing, ...flag };
    spec.models = [disabled, { ...disabled }];
    spec.constraints = [{ id: "a", source: source("a"), pin: identity }];
    assert.equal((await runPacket(spec, "select", isolatedOptions())).decisions[0].action, "blocked");
    spec.constraints = [{ id: "a", owner: { worker: "w", ...identity } }];
    assert.equal((await runPacket(spec, "select", isolatedOptions())).decisions[0].action, "retain");
    spec.models.push(listing);
    assert.equal((await runPacket(spec, "select", isolatedOptions())).decisions[0].action, "blocked");
  }
});

test("disabled duplicates cannot hide a conflicting provider from an owner", async () => {
  const spec = ordinary(["a"]);
  spec.constraints = [{ id: "a", owner: { worker: "w", model: astra, provider: "openai", effort: "medium" } }];
  const [listing] = spec.models;
  spec.models = [{ model: astra, provider: "other", levels }];
  for (const row of [undefined, { spawn: false }, { enabled: false }]) {
    const models = row ? [...spec.models, { ...listing, ...row }] : spec.models;
    assert.equal((await runPacket({ ...spec, models }, "select", isolatedOptions())).decisions[0].action, "blocked");
  }
});

test("identical raw and catalog rows agree before and after JSON serialization", async () => {
  const spec = ordinary(["a"]);
  spec.models = [spec.models[0], { model: astra, provider: "openai", levels }];
  for (const hidden of [undefined, false]) {
    if (hidden === false) for (const row of spec.models) row.hidden = false;
    for (const models of [spec.models, spec.models.toReversed()]) {
      const input = { ...spec, models };
      const raw = await hostRoute(JSON.parse(JSON.stringify(expandSelect(input))), "select", isolatedOptions());
      assert.equal(raw.decisions[0].action, "assign");
      assert.deepEqual(await runPacket(input, "select", isolatedOptions()), raw);
    }
  }
});

test("qualified counts follow capability, effort and deadline exclusions, even for pending checks", async () => {
  const spec = ordinary(["a", "b"]);
  const options = { ...isolatedOptions(), lookup: ({ model }) => ({ basis: "local-v1", count: 100,
    capability: model === astra ? 1 : 0 }) };
  const decisions = async () => (await runPacket(spec, "select", options)).decisions;
  spec.tasks[1] = { id: "b", outputs: ["acceptance"], dependencies: ["a"] };
  assert.deepEqual((await decisions()).map(d => [d.action, d.qualified]), [["assign", 1], ["defer", 1]]);
  spec.tasks.pop();
  spec.deadlineSeconds = 4;
  Object.assign(options.adaptive, { mode: "trial", policy: "B", probability: 1 });
  options.lookup = ({ model }) => ({ basis: "local-v1", elapsed: model === astra ? 5 : 2 });
  const [choice] = await decisions();
  assert.deepEqual([choice.model, choice.effort, choice.qualified], [opus, "medium", 1]);
});

test("the Codex projector distinguishes disputed identities from missing and filtered deployments", async () => {
  const spec = ordinary(["a"]);
  spec.constraints = [{ id: "a", owner: { worker: "w", model: astra, provider: "other", effort: "medium" } }];
  const row = { slug: astra, visibility: "list", supported_reasoning_levels: levels.map(effort => ({ effort })) };
  const project = async (models, ...args) => {
    const file = join(import.meta.dirname, "catalog.mjs");
    const listed = JSON.parse(spawnSync(process.execPath, [file, "codex", ...args],
      { input: JSON.stringify({ models }), encoding: "utf8" }).stdout).models;
    return (await runPacket({ ...spec, models: listed }, "select", isolatedOptions())).decisions[0].action;
  };
  assert.equal(await project([]), "retain");
  assert.equal(await project([row], "some-provider"), "retain");
  assert.equal(await project([row]), "blocked");
  for (const change of [{ disabled: true }, { multi_agent_version: "disabled" }, { provider: "other" }]) {
    assert.equal(await project([row, { ...row, ...change }]), "blocked");
  }
  spec.constraints[0].owner.provider = "openai";
  for (const change of [{ provider: "other" }, { owned_by: "other" }, { provider: "openai", owned_by: "other" }]) {
    assert.equal(await project([{ ...row, ...change }]), "blocked");
    assert.equal(await project([{ ...row, ...change }], "openai"), "retain");
  }
  assert.equal(await project([row]), "retain");
});

test("an unreadable listing row cannot break selection under a restricted grant", async () => {
  const packet = { client: "codex", batch: "mixed",
    defaults: { scope: "project", data: "public", endpoint: "local", effects: [], tools: [], checks: ["suite"] },
    tasks: [{ id: "fix", outputs: ["code"] }],
    models: [null, { model: "opus", provider: "anthropic", levels: ["medium"] }],
    access: [{ scope: "project", data: ["public"], tools: [], providers: ["anthropic"] }] };
  const select = async () => (await runPacket(packet, "select", isolatedOptions())).decisions[0];
  const chosen = await select();
  assert.deepEqual([chosen.action, chosen.args], ["assign", { fork_turns: "none", model: "opus", reasoning_effort: "medium" }]);
  packet.access[0].providers = ["openai"];
  const held = await select();
  assert.deepEqual([held.action, held.reason, held.args], ["blocked", "access-unverified", undefined]);
});
