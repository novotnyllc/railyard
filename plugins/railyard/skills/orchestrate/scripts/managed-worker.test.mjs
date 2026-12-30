import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { selectBatch } from "./route.mjs";

const scripts = import.meta.dirname;
const root = resolve(scripts, "../../..");
const { hooks } = JSON.parse(readFileSync(join(root, "hooks/hooks.json")));
const astra = "gpt-6.3-astra", neon = "antigravity-acp/gemini-4-neon";
const models = [astra, "gpt-6.1-sol", neon, "antigravity-acp/gemini-helium",
  "anthropic/claude-opus-5-6", "anthropic/claude-sonnet-5-6"].map(model =>
  ({ model, provider: model.includes("/") ? model.split("/")[0] : "openai", levels: ["medium", "high"] }));
const task = { id: "cards", outputs: ["code"], checks: ["suite"], dependencies: [], effects: ["write"],
  resources: ["ui"], tools: ["repo"], scope: "app", data: "private", endpoint: "local" };
const access = [{ scope: "app", data: ["private"], tools: ["repo"], providers: ["openai", "antigravity-acp", "anthropic"] }];
const batch = { client: "codex", batch: "work", tasks: [task], models, access };
const marker = "Railyard-Managed: v1; assignment=";

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "managed-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dir = join(cwd, "private");
  const env = { HOME: cwd, PATH: cwd + ":" + process.env.PATH, GIT_CONFIG_NOSYSTEM: "1",
    CODEX_THREAD_ID: randomUUID(), CLAUDE_CODE_SESSION_ID: randomUUID(), CLAUDE_PLUGIN_ROOT: root, RAILYARD_ROUTING_HOME: dir };
  writeFileSync(join(cwd, "codex"), '#!/bin/sh\n[ "$*" = "debug models" ] && cat "$HOME/models.json"\n', { mode: 0o700 });
  function list(rows, disabled) {
    writeFileSync(join(cwd, "models.json"), JSON.stringify({ models: rows.map(slug => ({ slug, visibility: "list",
      multi_agent_version: slug === disabled ? "disabled" : "v2", supported_reasoning_levels: [{ effort: "medium" }, { effort: "high" }] })) }));
  }
  list([neon]);
  function run(cmd, args, input, opts = {}) {
    const proc = spawnSync(cmd, args, { cwd, env, input: JSON.stringify(input), timeout: 5000, encoding: "utf8", ...opts });
    assert.equal(proc.status, 0, proc.stderr);
    return proc;
  }
  function hook(event) {
    const stage = event.hook_event_name ?? event.hookEventName;
    const item = hooks[stage].find(h => new RegExp(h.matcher).test(event.tool_name ?? event.toolCall.name));
    const result = run("/bin/sh", ["-c", item.hooks[0].command], event);
    assert.equal(result.stderr, "");
    return result.stdout && JSON.parse(result.stdout);
  }
  const cli = (packet, name = "route.mjs", ...args) => JSON.parse(run(process.execPath,
    [join(scripts, name), ...args.length ? args : ["dispatch"]], packet).stdout);
  const event = (d, tool_name = "spawn_agent") => {
    const claude = ["Agent", "Task"].includes(tool_name);
    return { cwd, session_id: claude ? env.CLAUDE_CODE_SESSION_ID : env.CODEX_THREAD_ID,
      hook_event_name: "PreToolUse", tool_name, tool_use_id: randomUUID(),
      tool_input: { ...d.args, [claude ? "prompt" : "message"]: d.marker + "\nDo the work" } };
  };
  return { cwd, dir, env, list, run, hook, cli, event };
}

const denied = output => assert.equal(output?.hookSpecificOutput?.permissionDecision, "deny");
const post = (event, tool_response) => ({ ...event, hook_event_name: "PostToolUse", tool_response });

test("a managed draw ignores labels even on the first comparison, with effort and guards intact", () => {
  const seen = new Set();
  for (let n = 0; n < 24; n++) {
    const pick = (patch = {}, constraints = [], name = "work") => {
      const item = { ...task, ...patch };
      const slots = new Map([[item.id, { id: "draw-" + n }]]);
      return selectBatch({ ...batch, tasks: [item], constraints, batch: name,
        access: [{ ...access[0], scope: item.scope }] }, { slots, lookup: () => undefined }).decisions[0];
    };
    const base = pick();
    assert.equal(base.action, "assign");
    assert.equal(base.effort, "medium");
    seen.add(base.model);
    for (const patch of [{}, { id: "different" }, { outputs: ["code", "architecture"] },
      { outputs: ["code", "design"], designCheck: "suite" }, { outputs: ["repair"] }, { outputs: ["code", "tests"] },
      { checks: ["layout"] }, { resources: ["other"] }, { scope: "other" }, { outputs: ["diagnosis"] }]) {
      const result = pick(patch, [], "renamed");
      assert.equal(result.model, base.model);
      if (patch.outputs?.includes("architecture")) assert.equal(result.effort, "high");
    }
    assert.equal(pick({ outputs: ["code", "design"] }).reason, "separate-design");
    assert.equal(pick({}, [{ id: task.id, review: "independent" }]).reason, "independent-review");
  }
  assert.deepEqual(seen, new Set([astra, neon, models[4].model]));
});

test("a full batch keeps substantive work on available peers before spreading to fallbacks", t => {
  const { cli, list, event, hook } = fixture(t);
  const opus = models[4].model, glm = "zai/glm-5.4", terra = "gpt-6.1-terra";
  const tasks = Array.from({ length: 8 }, (_, i) => ({ ...task, id: "t" + i, effects: [],
    outputs: [i < 3 ? "adversarial-finding" : "design"] }));
  const grant = { ...access[0], providers: [...access[0].providers, "zai"] };
  const observedAt = Math.floor(Date.now() / 1000);
  const associations = [models[0], models[2], models[4]].map(({ model, provider }) =>
    ({ model, provider, ocxPool: "test", allowance: "included" }));
  const quota = { associations, readings: associations.map(({ model, ...pool }) =>
    ({ ...pool, source: "ocx", observedAt,
      windows: { weekly: { remaining: model === astra ? 0 : 80, reset: observedAt + 86400 } } })) };
  list([...models.map(m => m.model), terra, glm]);
  const packet = { ...batch, tasks, access: [grant], quota };
  const { decisions } = cli(packet);
  assert.equal(decisions.length, tasks.length);
  assert.deepEqual(new Set(decisions.map(d => d.model)), new Set([opus, neon]));
  for (const d of decisions) {
    assert.equal(d.args.model, d.model);
    assert.equal(d.args.reasoning_effort, "high");
    const launch = event(d);
    assert.equal(hook(launch), "");
    hook(post(launch, { agent_id: randomUUID() }));
  }
  list([glm, terra]);
  assert.deepEqual(new Set(cli(packet).decisions.map(d => d.model)), new Set([terra]));
  const other = fixture(t);
  other.list([glm]);
  assert.deepEqual(new Set(other.cli(packet).decisions.map(d => d.model)), new Set([glm]));
});

test("a matching workload shifts a tie without fixing a winner or changing the required effort", () => {
  const opus = models[4].model;
  const review = { ...task, effects: [], outputs: ["adversarial-finding"] };
  const picks = (workload, check = "suite") => Array.from({ length: 96 }, (_, i) => {
    const standards = workload ? [{ ids: [task.id], workload, check }] : [];
    const slots = new Map([[task.id, { id: "fit-" + i }]]);
    const [d] = selectBatch({ ...batch, tasks: [review], standards }, { slots, lookup: () => undefined }).decisions;
    assert.equal(d.effort, "high");
    return d.model;
  });
  const general = picks(), creative = picks("creative"), physics = picks("physics");
  const count = (rows, model) => rows.filter(m => m === model).length;
  for (const rows of [general, creative, physics]) assert.deepEqual(new Set(rows), new Set([astra, neon, opus]));
  assert.ok(count(general, astra) > count(general, neon));
  assert.ok(count(creative, opus) > count(general, opus));
  assert.ok(count(physics, neon) > count(general, neon));
  for (const workload of ["gameplay", "coordination", "performance", "optimization"]) {
    assert.deepEqual(picks(workload), physics);
  }
  assert.deepEqual(picks("physics", "other"), general);
  assert.deepEqual(picks("unknown"), general);
});

test("routine pressure sharing cannot promote a fallback past a healthy worker", () => {
  const glm = { model: "zai/glm-5.4", provider: "zai", levels: ["medium"] };
  const rows = [models[0], models[4], glm];
  const associations = rows.map(({ provider, model }) => ({ provider, model, ocxPool: "test", allowance: "included" }));
  const input = { ...batch, models: rows, quota: { associations },
    access: [{ ...access[0], providers: rows.map(m => m.provider) }] };
  const mode = b => b.provider === "openai" ? "prefer-alternates" : "balanced";
  const snapshot = { mode, windows: () => ({ weekly: { remaining: 70 } }),
    inspect: b => ({ mode: mode(b), balances: { weekly: 70 } }) };
  for (let i = 0; i < 12; i++) {
    const slots = new Map([[task.id, { id: "draw-" + i }]]);
    const [d] = selectBatch(input, { slots, snapshot, lookup: () => undefined }).decisions;
    assert.equal(d.model, models[4].model);
  }
});

test("the three live entry points share one reservation across narrowed packets, labels and effort", t => {
  const { cli, list, env, event, hook } = fixture(t);
  const packet = { ...batch, models: [models[0]] };
  const [ordinary] = cli(packet, "route.mjs", "select").decisions;
  assert.equal(ordinary.marker, undefined);
  assert.equal(ordinary.model, astra);
  const [d] = cli(packet).decisions;
  assert.equal(d.model, neon);
  assert.ok(d.marker.startsWith(marker));
  list([astra, neon]);
  const renamed = { ...packet, batch: "another", tasks: [{ ...task, id: "renamed", outputs: ["architecture"] }] };
  const [other] = cli(renamed, "select-packet.mjs", "dispatch", "--run").decisions;
  assert.deepEqual([other.model, other.effort, other.marker], [neon, "high", d.marker]);
  const managed = { nonGit: true, packet, assignments: [{ id: task.id, role: "engineer" }] };
  const selection = cli(managed, "../../manage/scripts/team.mjs", "dispatch");
  const [team] = selection.decisions;
  assert.deepEqual([team.model, team.marker], [neon, d.marker]);
  assert.equal(team.provider, "antigravity-acp");
  assert.equal(selection.assignments[0].effective.provider, "antigravity-acp");
  assert.equal(cli(managed, "../../manage/scripts/team.mjs", "preview").decisions[0].marker, undefined);
  for (const rule of [{ attempts: [{ model: neon, outcome: "not-started" }] },
    { owner: { model: astra, worker: "imaginary", effort: "medium" } }, { history: { model: astra, effort: "medium" } }]) {
    assert.equal(cli({ ...packet, constraints: [{ id: task.id, ...rule }] }).reason, "runtime-unverified");
  }
  const [ignored] = cli({ ...packet, constraints: [{ id: task.id, source: { id: task.id, ref: "fake" }, pin: { model: astra } }] }).decisions;
  assert.equal(ignored.marker, d.marker);
  assert.equal(ignored.model, neon);
  const narrowed = cli({ ...packet, access: [{ ...access[0], providers: ["openai"] }] });
  assert.equal(narrowed.decisions[0].action, "blocked");
  denied(hook(event(d)));
  assert.equal(cli(packet).decisions[0].marker, d.marker);
  list([astra]);
  assert.equal(cli(packet).decisions[0].action, "blocked");
  denied(hook(event(d)));
  list([neon]);
  assert.equal(cli(packet).decisions[0].marker, d.marker);
  const bigger = cli({ ...packet, tasks: [task, { ...task, id: "another" }],
    access: [{ ...access[0], providers: ["openai"] }] });
  assert.equal(bigger.reason, "pending-launch");
  denied(hook(event(d)));
  delete env.CODEX_THREAD_ID;
  assert.equal(cli(packet).reason, "managed-session-unavailable");
});

test("only the selected launch can claim a slot and only a correlated start permits a new draw", t => {
  const { cli, cwd, dir, hook, event, list } = fixture(t);
  const [d] = cli(batch).decisions;
  const launch = event(d, "start_delegated_task");
  mkdirSync(join(cwd, "other"));
  for (const change of [{ session_id: randomUUID() }, { cwd: join(cwd, "other") }, { tool_use_id: "" },
    { tool_input: { ...launch.tool_input, model: astra } }, { tool_input: { ...launch.tool_input, reasoning_effort: "high" } },
    { tool_input: { ...launch.tool_input, fork_turns: "all" } }, { tool_input: { ...launch.tool_input, program: "extra" } },
    { tool_input: { ...launch.tool_input, message: marker + randomUUID() } }]) denied(hook({ ...launch, ...change }));
  assert.equal(hook(launch), "");
  denied(hook(launch));
  for (const receipt of [post({ ...launch, tool_use_id: "other" }, { agent_id: "fake" }), post(launch, "no proof")]) {
    assert.equal(hook(receipt), "");
    assert.equal(cli(batch).reason, "managed-launch-unavailable");
  }
  assert.equal(hook(post(launch, JSON.stringify({ agent_id: "observed" }))), "");
  denied(hook(launch));
  const [owner] = cli({ ...batch, constraints: [{ id: task.id, owner: { worker: "observed", effort: "medium", model: neon, provider: "antigravity-acp" } }] }).decisions;
  assert.equal(owner.action, "retain");
  assert.equal(owner.marker, undefined);
  const writer = { worker: "observed", effort: "medium", model: neon, provider: "antigravity-acp", independent: true };
  const promoted = cli({ ...batch, tasks: [{ ...task, effects: [], outputs: ["finding"] }],
    constraints: [{ id: task.id, review: "independent", owner: writer }] });
  assert.equal(promoted.reason, "runtime-unverified");
  list([astra]);
  const [next] = cli(batch).decisions;
  assert.equal(next.model, astra);
  assert.notEqual(next.marker, d.marker);
  const data = readFileSync(join(dir, "maintenance-v1.db")).toString();
  for (const value of [launch.session_id, launch.tool_use_id, "Do the work", "observed", cwd]) assert.ok(!data.includes(value));
});

test("a launch cannot outlive its deadline, including after a retry omits it", t => {
  const { cli, event, hook, env } = fixture(t);
  const [d] = cli({ ...batch, deadlineSeconds: 60 }).decisions;
  env.NODE_OPTIONS = "--import=data:text/javascript,Date.now=()=>" + (Date.now() + 120000);
  denied(hook(event(d)));
  assert.equal(cli(batch).reason, "deadline");
  const second = { ...task, id: "architecture", effects: [], outputs: ["architecture"] };
  const renewed = cli({ ...batch, batch: "later", deadlineSeconds: 120, tasks: [task, second] });
  assert.equal(renewed.decisions.length, 2);
  const next = renewed.decisions.find(row => row.ids.includes(task.id));
  assert.equal(next.model, d.model);
  assert.notEqual(next.marker, d.marker);
  denied(hook(event(d)));
  assert.equal(hook(event(next)), "");
});

test("renewal preserves known assignments across reordered, larger and smaller batches", t => {
  const { cli, env, list } = fixture(t);
  list([astra, neon]);
  const second = { ...task, id: "design", effects: [], outputs: ["architecture"] };
  const select = tasks => Object.fromEntries(cli({ ...batch, tasks, deadlineSeconds: 60 }).decisions
    .map(d => [d.ids[0], d]));
  const original = select([task, second]);
  assert.notEqual(original.cards.model, original.design.model);
  const now = Date.now();
  let tick = 0;
  for (const tasks of [[second, task], [second, task, { ...task, id: "scan", outputs: ["fact"], effects: [] }], [task]]) {
    env.NODE_OPTIONS = "--import=data:text/javascript,Date.now=()=>" + (now + (++tick * 120000));
    const next = select(tasks);
    assert.equal(next.cards.model, original.cards.model);
    assert.notEqual(next.cards.marker, original.cards.marker);
    if (next.design) assert.equal(next.design.model, original.design.model);
  }
});

test("an observed independent reviewer may resume", t => {
  const { cli, event, hook } = fixture(t);
  const review = { ...batch, tasks: [{ ...task, effects: [], outputs: ["finding"] }] };
  const [d] = cli(review).decisions;
  const launch = event(d);
  assert.equal(hook(launch), "");
  assert.equal(hook(post(launch, { agent_id: "inspector" })), "");
  const owner = { worker: "inspector", model: neon, effort: d.effort, provider: d.provider, independent: true };
  const [continued] = cli({ ...review, constraints: [{ id: task.id, review: "independent", owner }] }).decisions;
  assert.equal(continued.action, "retain");
});

const namedTools = ["start_delegated_task", "collaboration-optimizestart_delegated_task", "collaboration-optimizespawn_agent"];
for (const name of namedTools) test(`named Codex tasks require the matching canonical path for ${name}`, t => {
  const { cli, hook, event } = fixture(t);
  const [d] = cli(batch).decisions;
  const launch = event(d, name);
  launch.tool_input.task_name = "implementation";
  assert.equal(hook(launch), "");
  for (const result of [{ nickname: "implementation" }, { task_name: "/root/other" },
    { task_name: "/root/implementation", success: false }]) {
    assert.equal(hook(post(launch, result)), "");
    assert.equal(cli(batch).reason, "managed-launch-unavailable");
  }
  assert.equal(hook(post(launch, { task_name: "/root/implementation", nickname: "Worker" })), "");
  const owner = { worker: "implementation", model: neon, effort: d.effort, provider: d.provider };
  const [observed] = cli({ ...batch, constraints: [{ id: task.id, owner }] }).decisions;
  assert.equal(observed.action, "retain");
  denied(hook(launch));
  const next = cli({ ...batch, tasks: [task, { ...task, id: "second", effects: [], outputs: ["finding"] }] });
  assert.deepEqual(next.decisions.map(d => d.action), ["assign", "assign"]);
});

test("ordinary tools, role names and quoted examples are silent even with no state or client", t => {
  const { cwd, dir, event, hook } = fixture(t);
  const example = marker + randomUUID();
  const { tool_input, ...base } = event({ marker: example });
  for (const [tool_name, input] of [["spawn_agent", { message: "Review\n" + example, agent_type: "railyard-engineer" }],
    ["start_delegated_task", { message: marker + "example" }], ["Agent", { prompt: "Please explain " + example }],
    ["Task", { prompt: "Railyard", subagent_type: "railyard-engineer" }]]) {
    const launch = { ...base, session_id: undefined, tool_name, tool_input: input };
    assert.equal(hook(launch), "");
    assert.equal(hook(post(launch, { agent_id: "unrelated" })), "");
  }
  const agy = Prompt => ({ hookEventName: "PreToolUse", cwd, toolCall: { name: "invoke_subagent", args: { Subagents: [{ Prompt }] } } });
  assert.equal(hook(agy("Ordinary")), "");
  assert.equal(hook(agy(example)).decision, "deny");
  assert.ok(!readdirSync(cwd).includes("private"), dir);
});

test("a bound Claude Agent must use the selected model and effort, and repository off wins", t => {
  const { cli, run, event, hook, cwd } = fixture(t);
  const levels = ["medium", "high"];
  const packet = { client: "claude", batch: "claude", tasks: [task], host: { revision: "r",
    sources: [{ name: "src", revision: "r", complete: true, provider: "anthropic",
      models: ["opus", "sonnet"].map(model => ({ model, enabled: true, levels })) }],
    routes: [{ source: "src", provider: "anthropic", account: "a", allowance: "pool", host: "h", tenant: "t", audience: "team",
      transport: "native", tool: "Agent", mode: "explicit", proof: "guarantee", trust: "shared", tools: ["repo"],
      permission: "p", billing: "included", levels }],
    grants: [{ permission: "p", tenant: "t", audience: "team", data: ["private"], endpoints: ["local"], scope: "app", tools: ["repo"] }] } };
  const [d] = cli(packet).decisions;
  const launch = event(d, "Agent");
  denied(hook({ ...launch, tool_input: { ...launch.tool_input, model: "inherit" } }));
  denied(hook({ ...launch, tool_input: { ...launch.tool_input, effort: "high" } }));
  assert.equal(hook(launch), "");
  assert.equal(hook(post(launch, { status: "async_launched", agentId: "worker" })), "");
  denied(hook(launch));
  run("git", ["init", "--quiet"]);
  run("git", ["config", "railyard.off", join(cwd, ".git")]);
  assert.equal(cli(packet).reason, "repository-off");
  assert.equal(hook(launch), "");
});

test("parallel assignments survive reorder, partial rename and separate launch receipts", t => {
  const { cli, hook, event, list } = fixture(t);
  list([astra, neon]);
  const design = { ...task, id: "design", outputs: ["architecture"], effects: [] };
  const pair = tasks => cli({ ...batch, tasks }).decisions;
  const [edit, review] = pair([task, design]);
  assert.notEqual(edit.marker, review.marker);
  assert.equal(cli(batch).reason, "pending-launch");
  const temporary = { ...task, id: "temporary" };
  pair([temporary, design]);
  const swapped = cli({ ...batch, tasks: [temporary, { ...design, id: task.id }] });
  assert.equal(swapped.reason, "pending-launch");
  const reordered = pair([design, task]);
  assert.equal(reordered.find(d => d.ids.includes(task.id)).marker, edit.marker);
  assert.equal(reordered.find(d => d.ids.includes(design.id)).marker, review.marker);
  const renamed = pair([{ ...design, id: "new" }, task]);
  assert.equal(renamed.find(d => d.ids.includes("new")).marker, review.marker);
  const calls = [event(edit), event(review)];
  for (const call of calls) assert.equal(hook(call), "");
  for (const call of calls.toReversed()) {
    assert.equal(hook(post(call, { agent_id: randomUUID() })), "");
    denied(hook(call));
  }
  assert.ok(cli(batch).decisions[0].marker);
});

test("retrying just the unstarted work after a partial launch keeps its assignment", t => {
  const { cli, hook, event, list } = fixture(t);
  list([astra, neon]);
  const design = { ...task, id: "design", outputs: ["architecture"], effects: [] };
  const [edit, review] = cli({ ...batch, tasks: [task, design] }).decisions;
  const started = event(edit);
  assert.equal(hook(started), "");
  assert.equal(hook(post(started, { agent_id: "editor" })), "");
  const remaining = { ...batch, tasks: [design] };
  const retry = cli(remaining);
  assert.equal(retry.decisions?.[0]?.marker, review.marker);
  assert.equal(retry.decisions[0].model, review.model);
  denied(hook(started));
  const [renamed] = cli({ ...remaining, tasks: [{ ...design, id: "other" }] }).decisions;
  assert.equal(renamed.marker, review.marker);
  const last = event(renamed);
  assert.equal(hook(last), "");
  assert.equal(hook(post(last, { agent_id: "reviewer" })), "");
  assert.notEqual(cli(batch).decisions[0].marker, edit.marker);
});

test("two simultaneous dispatches cannot publish competing choices or spend one marker twice", async t => {
  const { cwd, env, list, event } = fixture(t);
  list([neon, astra]);
  function run(file, args, payload) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [file, ...args], { cwd, env, timeout: 5000 });
      let out = "";
      child.stdout.on("data", chunk => out += chunk);
      child.stderr.resume();
      child.once("error", reject);
      child.once("close", code => code === 0 ? resolve(out && JSON.parse(out)) : reject(Error("child failed")));
      child.stdin.end(JSON.stringify(payload));
    });
  }
  const results = await Promise.all(["first", "second"].map(id =>
    run(join(scripts, "route.mjs"), ["dispatch"], { ...batch, batch: id })));
  const issued = results.flatMap(r => r.decisions ?? []);
  assert.ok(issued.length);
  assert.ok(issued.every(d => d.marker && d.marker === issued[0].marker && d.model === issued[0].model));
  const calls = await Promise.all([0, 1].map(() => run(join(root, "hooks/managed-worker-hook.js"), [], event(issued[0]))));
  assert.equal(calls.filter(Boolean).length, 1);
  denied(calls.find(Boolean));
});

test("a grouped launch keeps its reservation when renaming changes the sorted first task", t => {
  const { cli } = fixture(t);
  const grouped = id => cli({ ...batch, tasks: [task, { ...task, id, resources: ["other"] }] });
  const initial = grouped("second").decisions;
  assert.equal(initial.length, 1);
  assert.equal(initial[0].ids.length, 2);
  assert.ok(initial[0].marker);
  assert.equal(grouped("another").decisions[0].marker, initial[0].marker);
});

test("only a positive client withdrawal replaces an unused selection and invalidates its old marker", t => {
  const { cli, event, hook, list } = fixture(t);
  const [d] = cli(batch).decisions;
  list([astra, neon], neon);
  const [next] = cli(batch).decisions;
  assert.equal(next.model, astra);
  assert.notEqual(next.marker, d.marker);
  denied(hook(event(d)));
  assert.equal(hook(event(next)), "");
  list([astra, neon], astra);
  assert.equal(cli(batch).decisions[0].action, "blocked");
});

test("an incomplete catalog or missing opt-in cannot grant access", t => {
  const { cli, list, cwd } = fixture(t);
  list(["near-private/limited"]);
  const [held] = cli({ ...batch, access: [{ ...access[0], providers: undefined }] }).decisions;
  assert.equal(held.action, "blocked");
  writeFileSync(join(cwd, "models.json"), "malformed");
  assert.equal(cli(batch).reason, "catalog-unconfirmed");
  list([]);
  assert.equal(cli(batch).reason, "catalog-unconfirmed");
});
