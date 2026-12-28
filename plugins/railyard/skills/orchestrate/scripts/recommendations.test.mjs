import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { summarize } from "./recommendations.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const now = Math.floor(Date.now() / 1000);
const baseline = "antigravity-acp/gemini-helium", next = "example/next-2", effort = "medium";
const release = model => ({ model, provider: model.split("/")[0], version: "2.0" });
const versions = { harness: "0.180", models: [baseline, next].map(release) };
const scope = { workload: "cad-concept", check: "concept-v1", output: "comparison" };
const report = (model = next, change = {}) => ({ ...scope, ...release(model), effort, observedAt: now - 10,
  kind: "practitioner", origin: "study-1", ref: "https://example.org/report", finding: "supports", ...change });
const entry = (reports = [report()], context = {}) => ({ ...scope, roles: ["research"], client: "codex",
  harness: versions.harness, reports, ...context });
function packet() {
  return { batch: "concept", client: "codex", versions,
    models: versions.models.map(({ model, provider }) => ({ model, provider, levels: [effort] })),
    tasks: [{ id: "a", outputs: ["comparison"], scope: "app", effects: [], data: "public", endpoint: "local",
      checks: [scope.check], tools: [], dependencies: [] }],
    standards: [{ ids: ["a"], workload: scope.workload, check: scope.check }],
    access: [{ scope: "app", tools: [], data: ["public"] }] };
}
function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "advice-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const file = join(home, ".config", "railyard", "recommendations.json");
  const env = { HOME: home, PATH: "", RAILYARD_ROUTING_HOME: join(home, "routing") };
  const program = name => join(import.meta.dirname, name + ".mjs");
  const invoke = (name, args, input) => JSON.parse(execFileSync(process.execPath, [program(name), ...args],
    { env, cwd: home, input: JSON.stringify(input), encoding: "utf8" }));
  const advice = (action, body = {}) => invoke("recommendations", [action], body);
  const team = (command, packet, assignment = {}) => invoke("../../manage/scripts/team", [command],
    { nonGit: true, packet, assignments: [{ id: "a", role: "research", ...assignment }] });
  return { env, home, file, program, invoke, advice, team };
}

test("an exact eligible concept tie changes only after save, including preview, selection and rollback", t => {
  const { advice, team, invoke, file, home } = fixture(t);
  const input = packet();
  const preview = () => team("preview", input).decisions[0];
  assert.equal(preview().model, baseline);
  const updates = [entry()];
  assert.equal(existsSync(join(home, "routing")), false);
  const proposed = advice("preview", { updates });
  assert.equal(proposed.changes[0].after.suggestion.model, next);
  assert.equal(proposed.revision, "absent");
  assert.equal(existsSync(join(home, ".config")), false);
  assert.equal(preview().model, baseline);
  const saved = advice("save", { revision: proposed.revision, updates });
  assert.ok(existsSync(file));
  assert.equal(advice("inspect").entries[0].reports[0].ref, report().ref);
  assert.equal(preview().args, undefined);
  for (const result of [team("preview", input), team("select", input),
    invoke("route", ["select"], input), invoke("select-packet", ["--run"], input)]) {
    const [d] = result.decisions;
    assert.equal(d.model, next);
    assert.equal(d.recommendation.suggestion.model, next);
    if (d.args) assert.equal(d.args.model, next);
  }
  advice("rollback", { revision: saved.revision });
  assert.equal(preview().model, baseline);
  assert.equal(advice("inspect").entries.length, 0);
});

const metrics = { whole: true, runs: 20, method: "rebuild-v1", acceptance: 1, work: 8, elapsed: 60, pressure: .1 };
const measured = (model, change = {}) => report(model, { kind: "local", ref: "job-1", metrics: { ...metrics, ...change } });
const check = (...reports) => summarize(entry(reports), now);

test("comparable outcomes leave a Pareto frontier and unknown measurements stay unknown", () => {
  const peers = [measured(next), measured(baseline, { work: 7, elapsed: 75 }), measured("third/v1", { elapsed: 70 })];
  const result = check(...peers);
  assert.equal(result.reason, "tradeoff");
  assert.deepEqual(result.alternatives.map(a => a.model).sort(), [baseline, next]);
  assert.equal(result.excluded[0].reason, "dominated");
  assert.equal(result.independent, 1);
  assert.equal(check(measured(next, { work: undefined }), peers[0]).suggestion, undefined);
  assert.equal(check(measured(next, { elapsed: undefined })).reason, "missing-dimensions");
  assert.equal(check(measured(next, { pressure: undefined, costMicros: 20 }), peers[1]).suggestion, undefined);
  assert.equal(check(measured(next, { method: "other-v1" }), peers[1]).suggestion, undefined);
  assert.equal(check(report(), measured(baseline)).suggestion.model, baseline);
  assert.equal(check(report(next, { kind: "benchmark", workload: "coding", metrics })).suggestion, undefined);
});

test("one claim stays one claim and a copied report cannot renew stale evidence", () => {
  const original = report(), copy = report(next, { ref: "https://example.org/repost" });
  const opposing = report(next, { origin: "other", ref: "https://example.org/undo", finding: "against" });
  const launch = report(next, { kind: "release", origin: "provider", ref: "https://example.org/new", finding: "available" });
  assert.equal(check(original, copy).independent, 1);
  assert.equal(check(original, opposing).reason, "conflict");
  assert.equal(check(launch, original).confidence, "provisional");
  assert.equal(check(launch).suggestion, undefined);
  assert.equal(check(report(next, { caveats: ["promotion"] })).suggestion, undefined);
  const expired = report(next, { observedAt: now - 30 * 86400 });
  for (const rows of [[expired, copy], [copy, expired]]) assert.equal(check(...rows).suggestion, undefined);
});

test("the selector never lets advice change protected work, unmatched checks, grants, versions or actual 3D modeling", t => {
  const { team, advice } = fixture(t);
  advice("save", { revision: "absent", updates: [entry()] });
  const decide = (input, choice) => team("select", input, { choice }).decisions[0];
  const input = packet();
  assert.equal(decide(input).reason, "local-advice");
  assert.equal(decide(input, { model: "helium" }).model, baseline);
  const pinned = { source: { id: "a", ref: "pin" }, pin: { model: baseline } };
  assert.equal(team("preview", { ...input, constraints: [{ id: "a", ...pinned }] }).decisions[0].model, baseline);
  assert.equal(decide({ ...input, constraints: [{ id: "a", ...pinned }] }).reason, "local-advice");
  for (const constraint of [{ owner: { worker: "worker", model: baseline, effort } }, { history: { model: baseline, effort } }]) {
    assert.equal(decide({ ...input, constraints: [{ id: "a", ...constraint }] }).model, baseline);
  }
  for (const changed of [
    { models: [input.models[0]] },
    { versions: { ...versions, harness: "0.181" } },
    { versions: { ...versions, models: [{ ...release(next), version: "2.1" }] } },
    { versions: { ...versions, models: [...versions.models, release(next)] } },
    { versions: undefined },
    { standards: [{ ...input.standards[0], workload: "cad-repair" }] },
    { tasks: [{ ...input.tasks[0], checks: ["other-v1"] }] },
  ]) assert.equal(decide({ ...input, ...changed }).model, baseline);
  // Dropping the recommended provider cannot quietly restore the template model.
  const narrowed = { ...input, access: [{ ...input.access[0], providers: ["antigravity-acp"] }] };
  assert.equal(decide(narrowed).reason, "access-unverified");
  const limited = { ...narrowed, constraints: [{ id: "a", source: { id: "a", ref: "user" }, pin: { provider: "antigravity-acp" } }] };
  assert.equal(decide(limited).reason, "access-unverified");
  assert.equal(team("preview", limited).decisions[0].model, baseline);
  assert.equal(decide({ ...input, tasks: [{ ...input.tasks[0], outputs: ["3d-modeling"] }] }).model, baseline);
});

test("matching advice can win a judgment tie but never a review", t => {
  const { team, advice, invoke } = fixture(t);
  const astra = "gpt-6.3-astra", design = { workload: "import-design", check: "design-v1", output: "architecture" };
  const releases = [{ model: astra, provider: "openai", version: "6.3" }, release(next)];
  const suggestion = report(next, { ...design, effort: "high" });
  advice("save", { revision: "absent", updates: [entry([suggestion], { ...design, roles: ["architect", "architecture"] })] });
  const input = { ...packet(), versions: { ...versions, models: releases },
    models: releases.map(({ model, provider }) => ({ model, provider, levels: ["high"] })),
    standards: [{ ids: ["a"], workload: design.workload, check: design.check }] };
  Object.assign(input.tasks[0], { outputs: [design.output], checks: [design.check] });
  for (const [d] of [team("select", input, { role: "architect" }), invoke("route", ["select"], input)].map(r => r.decisions)) {
    assert.deepEqual([d.model, d.effort, d.reason], [next, "high", "local-advice"]);
  }
  const { versions: known, standards, ...plain } = input;
  assert.equal(invoke("route", ["select"], plain).decisions[0].model, astra);
  const reviewed = { ...input, constraints: [{ id: "a", review: "adversarial" }] };
  reviewed.tasks = [{ ...input.tasks[0], outputs: ["adversarial-finding"] }];
  assert.equal(invoke("route", ["select"], reviewed).decisions[0].model, astra);
});

test("scoped saves retain other specialties, reject empty or partial input, and rollback is one revision", t => {
  const { advice, file } = fixture(t);
  const repair = { workload: "cad-repair", output: "repair", check: "repair-v1" };
  const original = entry([report(baseline, repair)], { ...repair, roles: ["engineer"] });
  const prior = advice("save", { revision: "absent", updates: [original] });
  const saved = advice("save", { revision: prior.revision, updates: [entry()] });
  assert.equal(advice("inspect").entries.length, 2);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const intact = readFileSync(file);
  for (const updates of [[], [entry(), { ...original, command: "echo" }], [entry([])],
    [entry([report(next, { observedAt: now + 10000 })])], [entry([report(next, { observedAt: now - 31 * 86400 })])],
    [entry([report(next, { workload: "coding" })])], [entry([report(next, { ref: "file:///tmp/prompt" })])],
    [entry([report(next, { ref: "https://example.org/a?token=bad" })])], [entry(Array(33).fill(report()))]]) {
    assert.throws(() => advice("save", { revision: saved.revision, updates }));
    assert.deepEqual(readFileSync(file), intact);
  }
  assert.throws(() => advice("rollback", { revision: prior.revision }));
  assert.throws(() => advice("save", { revision: prior.revision, updates: [entry()] }));
  assert.deepEqual(readFileSync(file), intact);
  const restored = advice("rollback", { revision: saved.revision });
  assert.deepEqual(advice("inspect").entries.map(e => e.workload), [repair.workload]);
  assert.throws(() => advice("rollback", { revision: restored.revision }));
});

test("two writers cannot commit the same revision or remove a foreign lock", async t => {
  const { program, env, home, file, advice } = fixture(t);
  const change = { revision: "absent", updates: [entry()] };
  function write() {
    return new Promise(resolve => {
      const child = execFile(process.execPath, [program("recommendations"), "save"], { env, cwd: home },
        (err, stdout) => resolve(err ? JSON.parse(stdout).reason : "saved"));
      child.stdin.end(JSON.stringify(change));
    });
  }
  assert.deepEqual((await Promise.all([write(), write()])).sort(), ["revision-conflict", "saved"]);
  const lock = file + ".lock", before = readFileSync(file);
  writeFileSync(lock, "busy");
  assert.throws(() => advice("rollback", { revision: advice("inspect").revision }));
  assert.equal(readFileSync(lock, "utf8"), "busy");
  assert.deepEqual(readFileSync(file), before);
});

test("unsafe files, path aliases, incompatible schemas and stale reports fall back without writing", t => {
  const { file, team, advice, home } = fixture(t);
  const save = () => advice("save", { revision: "absent", updates: [entry()] });
  const select = () => team("preview", packet()).decisions[0];
  const elsewhere = join(home, "outside");
  mkdirSync(elsewhere);
  symlinkSync(elsewhere, join(home, ".config"));
  assert.throws(save);
  assert.equal(existsSync(join(elsewhere, "railyard")), false);
  rmSync(join(home, ".config"));
  save();
  const original = readFileSync(file), data = JSON.parse(original);
  function skipped() {
    const before = readFileSync(file);
    assert.equal(select().model, baseline);
    assert.deepEqual(readFileSync(file), before);
  }
  chmodSync(file, 0o644);
  skipped();
  chmodSync(file, 0o600);
  const extra = join(home, "alias");
  linkSync(file, extra);
  skipped();
  rmSync(extra);
  for (const text of ["{", "x".repeat(131073), JSON.stringify({ ...data, schema: 2 }),
    JSON.stringify({ ...data, entries: [{ ...entry(), command: "start" }] })]) {
    writeFileSync(file, text);
    skipped();
    assert.throws(save);
  }
  const expired = now - 31 * 86400;
  writeFileSync(file, JSON.stringify({ ...data, entries: [{ ...data.entries[0], refreshedAt: expired,
    reports: [report(next, { observedAt: expired })] }] }));
  assert.equal(select().recommendation.reason, "stale");
  skipped();
  writeFileSync(file, JSON.stringify({ ...data, entries: [...data.entries, { workload: "bad" }] }));
  assert.equal(select().model, next);
  assert.equal(advice("inspect").status, "partial");
  writeFileSync(file, original);
  rmSync(file);
  writeFileSync(extra, original, { mode: 0o600 });
  symlinkSync(extra, file);
  skipped();
  assert.throws(save);
});

// Use a child with isolated HOME even for in-process APIs. No private readings.
function host(fixture, input, mode = "baseline", role = "research", quality = "none") {
  const { home, env, program } = fixture;
  const setup = `
    import { readFileSync } from "node:fs";
    import { runTeam } from ${JSON.stringify(program("../../manage/scripts/team"))};
    import { selectBatch, route } from ${JSON.stringify(program("route"))};
    const { packet, mode, role, quality, next } = JSON.parse(readFileSync(0, "utf8"));
    const lookup = ({model}) => quality === "none" || quality === "quota" ? undefined :
      ({ basis: "local-v1", count: 100, capability: model === next ? .1 : 1, elapsed: 10, work: 2 });
    const traces = [];
    const options = { lookup, trace: row => traces.push(row.factor),
      snapshot: { mode: r => quality === "quota" && r.model === next ? "exhausted" : "balanced", windows: () => ({}) },
      adaptive: mode === "trial" ? { mode, policy: "B", probability: 1 } : { mode } };
    const team = await runTeam({ nonGit: true, packet, assignments: [{ id: "a", role }] }, "select", options);
    const offline = selectBatch(packet, { lookup }).decisions[0];
    const direct = (await route(packet, "select", options)).decisions[0];
    console.log(JSON.stringify({ team: team.decisions[0], offline, direct, traces }));
  `;
  return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", setup],
    { env, cwd: home, input: JSON.stringify({ packet: input, mode, role, quality, next }) }));
}

test("native and adaptive choices retain measured quality, capacity, trace and replay behavior", t => {
  const f = fixture(t);
  const input = packet();
  const before = host(f, input);
  f.advice("save", { revision: "absent", updates: [entry()] });
  for (const mode of ["baseline", "trial", "observe"]) {
    const { team, offline, direct, traces } = host(f, input, mode);
    assert.equal(team.model, next);
    assert.equal(direct.model, next);
    assert.equal(traces[0], "local-advice");
    assert.equal(offline.recommendation, undefined);
    assert.equal(offline.model, before.offline.model);
    const winner = host(f, input, mode, "research", "winner");
    assert.equal(winner.team.model, baseline);
    assert.equal(winner.direct.model, baseline);
    const quota = { associations: [{ model: next, provider: "example", allowance: "pool", ocxPool: "local" }] };
    assert.equal(host(f, { ...input, quota }, mode, "research", "quota").team.model, baseline);
  }
});

test("Recommend and Manage read the documented workload without writes or launch arguments", t => {
  const { file, advice, team, invoke } = fixture(t);
  const read = path => readFileSync(join(import.meta.dirname, path), "utf8");
  const guide = read("../../../references/recommendations.md");
  assert.match(read("../../recommend/SKILL.md"), /recommendations.md#apply-offline[\s\S]*read-only team preview[\s\S]*Never refresh or save/);
  const [proposal, workload] = [...guide.matchAll(/```json\n([^\n]+)\n```/g)].map(match => JSON.parse(match[1]));
  const input = { ...packet(), ...workload };
  const reports = proposal.updates[0].reports;
  assert.equal(advice("preview", proposal).changes[0].after.reason, "stale");
  reports[0].observedAt = now - 300;
  const revision = advice("preview", proposal).revision;
  advice("save", { ...proposal, revision });
  const before = readFileSync(file);
  assert.equal(advice("inspect").entries[0].confidence, "provisional");
  const preview = team("preview", input);
  assert.equal(preview.assignments[0].effective.model, next);
  assert.equal(preview.decisions[0].args, undefined);
  const fixed = invoke("../../manage/scripts/team", ["preview"], { nonGit: true, packet: input,
    assignments: [{ id: "a", role: "research" }], initiative: { roles: { research: { model: "helium" } } } });
  assert.equal(fixed.decisions[0].model, baseline);
  assert.equal(fixed.decisions[0].recommendation.reason, "protected");
  assert.deepEqual(readFileSync(file), before);
});

test("an actual recommendation refresh reverses one earlier suggestion without disturbing a different specialty", t => {
  const { advice, team } = fixture(t);
  const first = entry([report(baseline)]);
  const scope2 = { workload: "cad-repair", output: "repair", check: "repair-v1" };
  const repair = entry([report(next, scope2)], { ...scope2, roles: ["engineer"] });
  const input = packet();
  input.standards[0].workload = scope2.workload;
  input.standards[0].check = scope2.check;
  input.tasks[0].checks = [scope2.check];
  input.tasks[0].outputs = [scope2.output];
  const selected = () => [team("select", packet()), team("select", input, { role: "engineer" })].map(r => r.decisions[0].model);
  const old = advice("save", { revision: "absent", updates: [first, repair] });
  assert.deepEqual(selected(), [baseline, next]);
  const changed = advice("save", { revision: old.revision, updates: [entry()] });
  const [change] = changed.changes;
  assert.deepEqual([change.before.suggestion.model, change.after.suggestion.model], [baseline, next]);
  assert.deepEqual(selected(), [next, next]);
  advice("rollback", { revision: changed.revision });
  assert.deepEqual(selected(), [baseline, next]);
});

test("a new nomination cannot reverse a Claude sibling fit decision", t => {
  const f = fixture(t);
  const sonnet = "anthropic/claude-sonnet-5-6", opus = "anthropic/claude-opus-5-6";
  const input = packet();
  input.versions = { ...versions, models: [sonnet, opus].map(release) };
  input.models = [sonnet, opus].map(model => ({ model, provider: "anthropic", levels: [effort] }));
  assert.equal(host(f, input).team.model, sonnet);
  f.advice("save", { revision: "absent", updates: [entry([report(opus)])] });
  for (const mode of ["baseline", "trial"]) {
    const result = host(f, input, mode);
    assert.equal(result.team.model, sonnet);
    assert.equal(result.direct.model, sonnet);
  }
});

test("the same role scope protects all four automatic selection paths", t => {
  const { advice, team, invoke } = fixture(t), input = packet();
  advice("save", { revision: "absent", updates: [entry(undefined, { roles: ["engineer"] })] });
  for (const answer of [team("preview", input), team("select", input),
    invoke("route", ["select"], input), invoke("select-packet", ["--run"], input)]) {
    assert.equal(answer.decisions[0].model, baseline);
    assert.equal(answer.decisions[0].recommendation.reason, "different-role");
  }
  assert.equal(team("select", input, { role: "engineer" }).decisions[0].model, next);
});

test("same study findings, caveats and linked reposts do not depend on order", t => {
  const a = report(next, { dimension: "fidelity" });
  const b = report(next, { finding: "against", dimension: "intent" });
  const promo = report(next, { caveats: ["promotion"] });
  assert.equal(check(a, b).reason, "conflict");
  assert.deepEqual(check(a, b), check(b, a));
  assert.equal(check(a, promo).suggestion, undefined);
  assert.deepEqual(check(a, promo).caveats, ["promotion"]);
  assert.deepEqual(check(a, promo), check(promo, a));
  const stale = { ...a, observedAt: now - 31 * 86400 };
  const repost = { ...a, ref: "https://example.org/other" };
  const copy = { ...repost, origin: "different" };
  const { advice } = fixture(t);
  for (const rows of [[stale, repost, copy], [copy, stale, repost]]) {
    assert.equal(check(...rows).reason, "stale");
    assert.throws(() => advice("save", { revision: "absent", updates: [entry(rows)] }));
  }
});

test("common-method means and native quality eligibility precede the frontier", t => {
  const good = measured(next, { runs: 100, elapsed: 5 });
  const weak = measured(baseline, { runs: 100, acceptance: .1, elapsed: 4 });
  assert.equal(check(good, weak).suggestion?.model, next);
  assert.equal(check(good, { ...weak, finding: "against" }).suggestion?.model, next);
  const dominated = { ...measured(baseline, { elapsed: 6 }), finding: "against" };
  assert.equal(check(good, dominated).suggestion?.model, next);
  const steady = measured(baseline, { runs: 100, acceptance: .9, elapsed: 5, work: 5 });
  const poor = measured(next, { runs: 100, acceptance: .1, elapsed: 5, work: 10 });
  const lucky = { ...measured(next, { runs: 1, elapsed: 5, work: 1 }), ref: "job-2", origin: "study-2" };
  assert.equal(check(steady, poor, lucky).suggestion?.model, baseline);
  assert.equal(check(steady, poor, { ...lucky, metrics: { ...lucky.metrics, method: "another-v1" } }).reason, "tradeoff");
  assert.equal(check(good, { ...lucky, metrics: { ...lucky.metrics, elapsed: undefined } }).reason, "missing-dimensions");
  const { team, advice } = fixture(t);
  const first = advice("save", { revision: "absent", updates: [entry([good, weak])] });
  assert.equal(team("select", packet()).decisions[0].model, next);
  advice("save", { revision: first.revision, updates: [entry([steady, poor, lucky])] });
  assert.equal(team("select", packet()).decisions[0].model, baseline);
});

test("equal per-run costs and pooled roundoff never manufacture a Pareto winner", t => {
  const { team, advice, invoke } = fixture(t);
  const n = measured(next, { pressure: .1, runs: 100 });
  const h = measured(baseline, { pressure: .1, runs: 96 });
  const higher = { ...measured(baseline, { pressure: .2, runs: 1 }), ref: "other", origin: "other" };
  const parts = [measured(baseline, { pressure: .1, runs: 1 }), higher];
  const combined = measured(next, { pressure: .15, runs: 2 });
  for (const count of [3, 6, 12, 24, 48, 96]) {
    assert.equal(check(n, measured(baseline, { runs: count })).reason, "tradeoff");
  }
  assert.equal(check(...parts, combined).reason, "tradeoff");
  assert.equal(check(...parts, measured(next, { pressure: .15 + 1e-12 })).suggestion.model, baseline);
  const input = packet();
  let revision = "absent";
  for (const reports of [[n, h], [...parts, combined]]) {
    const updates = [entry(reports)];
    assert.equal(advice("preview", { updates }).changes[0].after.reason, "tradeoff");
    ({ revision } = advice("save", { revision, updates }));
    assert.equal(advice("inspect").entries[0].reason, "tradeoff");
    for (const result of [team("preview", input), team("select", input),
      invoke("route", ["select"], input), invoke("select-packet", ["--run"], input)]) {
      assert.equal(result.decisions[0].model, baseline);
      assert.equal(result.decisions[0].recommendation.reason, "tradeoff");
    }
  }
});
