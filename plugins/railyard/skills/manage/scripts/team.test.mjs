import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, linkSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { editTeam, layered } from "./preferences.mjs";
import { runTeam } from "./team.mjs";
import { runPacket } from "../../orchestrate/scripts/select-packet.mjs";

const astra = "gpt-6.3-astra", opus = "anthropic/claude-opus-5-6";
const neon = "antigravity-acp/gemini-4-neon", helium = "antigravity-acp/gemini-helium";
const preset = "antigravity-acp/gemini-pro-orchestrator-neon";
const models = [astra, opus, neon, helium].map(slug => ({ slug, enabled: true,
  provider: slug === astra ? "openai" : slug.split("/")[0], levels: ["medium", "high"] }));
const high = { model: "astra", effort: "high" }, medium = { model: "opus", effort: "medium" };
const regular = { model: "neon", effort: "high" };
const pair = { ...medium, backup: high };
const plugin = join(import.meta.dirname, "../../..");
const config = join(plugin, "skills/config/scripts/config.mjs");

function checkout(t) {
  const cwd = mkdtempSync(join(tmpdir(), "team-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: "1", RAILYARD_ROUTING_HOME: join(cwd, "state") };
  const git = (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" });
  function cli(file, args, input, dir = cwd) {
    const result = promisify(execFile)(process.execPath, [file, ...args], { cwd: dir, env });
    result.child.stdin.end(JSON.stringify(input));
    return result.then(({ stdout }) => JSON.parse(stdout));
  }
  git("init", "-q");
  const project = (action, input, dir) => cli(config, ["team", action], input, dir);
  const team = (input, action = "preview") => cli(join(import.meta.dirname, "team.mjs"), [action], input);
  return { cwd, env, git, project, team, file: join(cwd, ".git", "config") };
}

function spec() {
  return { packet: { client: "codex", batch: "work", models,
    defaults: { scope: "app", data: "public", endpoint: "local", effects: [], tools: [], checks: ["suite"] },
    tasks: [{ id: "edit", outputs: ["code"] }],
    access: [{ scope: "app", data: ["public"], tools: [] }] },
    assignments: [{ id: "edit", role: "engineer" }] };
}
const role = (team, key) => team.roles.find(row => row.role === key);

test("preview accepts the catalog directly and selection uses the same choices, without setup effects", async t => {
  const { file, git, cwd, team, project, env } = checkout(t);
  const before = readFileSync(file);
  const small = await team({ models });
  assert.equal(role(small, "pm").effective.effort, "medium");
  assert.equal(role(small, "architect").coverage, "pm");
  assert.equal(role(small, "experience").coverage, "pm");
  assert.equal(role(small, "quality").coverage, "on-demand");
  assert.equal(role(small, "engineering-lead").effective.effort, "high");
  assert.equal(role(small, "research").effective.model, helium);
  assert.equal(role(small, "investigation").effective.model, neon);
  const input = spec();
  input.packet.quota = { associations: [{ model: astra, provider: "openai", allowance: "pool", ocxPool: "shared" }] };
  const preview = await team(input);
  assert.equal(preview.decisions[0].args, undefined);
  assert.equal(existsSync(env.RAILYARD_ROUTING_HOME), false);
  assert.deepEqual(readFileSync(file), before);
  assert.equal((await project("show")).revision, "absent");
  const patch = { template: "small", roles: { pm: regular, engineer: medium, review: high } };
  const saved = await project("update", { patch, revision: "absent", models });
  assert.deepEqual(saved.team, patch);
  assert.deepEqual(await project("update", { patch, revision: saved.revision, models }), saved);
  assert.equal(existsSync(env.RAILYARD_ROUTING_HOME), false);
  const bad = await team({ ...input, lead: { model: astra, reasoningEffort: "medium" } }, "select");
  assert.equal(bad.reason, "invalid-lead");
  assert.match(bad.hint, /lead.effort/);
  const picker = await team({ ...input, lead: { model: astra, effort: "medium" } }, "select");
  assert.deepEqual([picker.reason, picker.picker.model, picker.decisions], ["lead-selection", neon, undefined]);
  input.lead = picker.picker;
  const [selected] = (await team(input, "select")).decisions;
  assert.equal(selected.model, preview.decisions[0].model);
  assert.deepEqual(selected.args, { model: opus, reasoning_effort: "medium", fork_turns: "none" });
  assert.equal(git("config", "--get-all", "railyard.team").trim(), JSON.stringify(patch));
  git("config", "railyard.off", git("rev-parse", "--path-format=absolute", "--git-common-dir").trim());
  assert.equal((await team(input, "select")).reason, "repository-off");
  await assert.rejects(project("reset", { revision: saved.revision }), /repository-off/);
  assert.equal(existsSync(join(cwd, ".git", "config.lock")), false);
});

test("one shared Git revision protects linked worktrees, preserving unrelated values and other clones", async t => {
  const { cwd, git, project, file } = checkout(t);
  git("-c", "user.name=Fixture", "-c", "user.email=fixture", "commit", "--no-gpg-sign", "--allow-empty", "-m", "base");
  const other = join(cwd, "other"), clone = join(cwd, "clone");
  git("worktree", "add", "--detach", other);
  git("clone", "-q", cwd, clone);
  git("config", "railyard.review", "full");
  const include = join(cwd, "other-config");
  writeFileSync(include, '[railyard]\n\tteam = ignored\n');
  git("config", "include.path", include);
  chmodSync(file, 0o640);
  const prefix = readFileSync(file, "utf8");
  const changes = [{ template: "product" }, { roles: { "engineer.archive": pair } }];
  for (const [index, revision] of ["absent", "populated"].entries()) {
    const request = { revision: index ? (await project("show")).revision : revision, models };
    const results = await Promise.all(changes.map((patch, i) => project("update", { ...request, patch }, i ? other : cwd)
      .catch(error => JSON.parse(error.stdout))));
    assert.equal(results.filter(r => r.action === "conflict").length, 1);
    const fresh = await project("show", undefined, other);
    const stale = await project("reset", request).catch(error => JSON.parse(error.stdout));
    assert.deepEqual(stale, { action: "conflict", ...fresh });
    const patch = changes[results.findIndex(r => r.action === "conflict")];
    const after = await project("update", { ...request, revision: fresh.revision, patch });
    assert.deepEqual(after.team, { ...changes[0], ...changes[1] });
    changes[0] = { template: "small" };
    changes[1] = { roles: { "engineer.archive": { ...medium, backup: regular } } };
  }
  assert.equal((await project("show", undefined, clone)).revision, "absent");
  assert.deepEqual(await project("show"), await project("show", undefined, other));
  assert.equal(statSync(file).mode & 0o777, 0o640);
  assert.ok(readFileSync(file, "utf8").startsWith(prefix.replace(/\[railyard\][\s\S]*/, "")));
  assert.equal(git("config", "railyard.review").trim(), "full");
  const { revision } = await project("show");
  assert.equal((await project("reset", { revision }, other)).revision, "absent");
  assert.equal(git("config", "--get-all", "railyard.team").trim(), "ignored");
});

test("a bad choice, malformed or linked config and foreign locks cannot replace project settings", async t => {
  const { git, project, file } = checkout(t);
  const patch = { template: "product" };
  const { revision } = await project("update", { revision: "absent", patch });
  const before = readFileSync(file);
  for (const bad of [{ model: "unknown" }, { model: "opus", effort: "max" }, { provider: "other", model: opus },
    { model: preset }, { backup: { model: preset } }, { originalUser: true }, { prompt: "private" }]) {
    await assert.rejects(project("update", { revision, models, patch: { roles: { engineer: bad } } }));
  }
  writeFileSync(file + ".lock", "foreign");
  await assert.rejects(project("reset", { revision }), error => JSON.parse(error.stdout).action === "conflict");
  assert.equal(readFileSync(file + ".lock", "utf8"), "foreign");
  rmSync(file + ".lock");
  linkSync(file, file + ".hard");
  await assert.rejects(project("reset", { revision }), /unsafe-config/);
  rmSync(file + ".hard");
  renameSync(file, file + ".real");
  symlinkSync(file + ".real", file);
  await assert.rejects(project("reset", { revision }), /unsafe-config/);
  assert.deepEqual(readFileSync(file), before);
  rmSync(file);
  renameSync(file + ".real", file);
  git("config", "--add", "railyard.team", "{}");
  await assert.rejects(project("reset", { revision }), /duplicate-team/);
  git("config", "--replace-all", "railyard.team", "{");
  await assert.rejects(project("update", { revision, patch }), /invalid-team-config/);
  assert.equal(git("config", "--get", "railyard.team").trim(), "{");
  assert.equal(existsSync(file + ".lock"), false);
});

test("sparse component changes, backup clearing and reset preserve siblings and changes of template", () => {
  const key = "engineer.archive";
  const roles = { engineer: { backup: regular }, "engineer.sync": medium };
  let project = editTeam({}, { template: "product", roles: { ...roles, [key]: pair } }, models);
  const edit = value => { project = editTeam(project, { roles: { [key]: value } }, models); };
  edit({ backup: regular });
  assert.deepEqual(project.roles[key], { ...medium, backup: regular });
  edit({ backup: null });
  assert.equal(layered(key, project).backup, null);
  edit({ backup: "inherit" });
  assert.deepEqual(layered(key, project).backup, regular);
  project = editTeam(project, { template: "small", roles: { research: regular } }, models);
  assert.deepEqual(project.roles[key], medium);
  project = editTeam(project, { roles: { research: null } });
  edit(null);
  assert.deepEqual(project, { template: "small", roles });
  assert.equal(layered("research", project).model, "helium");
  assert.equal(layered("engineering-lead", project).model, "astra");
  const next = layered("engineer", { roles: { engineer: { model: opus, provider: "anthropic", effort: "high" } } },
    { roles: { engineer: { model: "neon" } } });
  assert.deepEqual([next.model, next.provider, next.effort], ["neon", undefined, undefined]);
});

// No host permissions, outcomes or live quota readings from the test runner.
const isolated = () => ({ lookup: () => undefined, snapshot: { mode: () => "balanced", windows: () => ({}) },
  adaptive: { jobs: { held: () => false, estimate: () => undefined, jobs: [] } } });
const dispatch = (input, opts = isolated()) => runTeam({ nonGit: true, ...input }, "select", opts);
const pick = async (input, opts) => (await dispatch(input, opts)).decisions[0];

test("a regular Neon or Astra PM can commission ordinary workers without a selection handoff", async () => {
  const input = spec();
  input.initiative = { template: "product" };
  input.packet.models = models.slice(1);
  for (const model of [neon, astra]) {
    input.lead = { model, effort: "high" };
    const selected = await dispatch(input);
    assert.equal(role(selected, "pm").owner.model, model);
    assert.equal(selected.decisions[0].model, opus);
    input.packet.constraints = [{ id: "edit", pin: { model: neon, effort: "high" }, source: { id: "edit", ref: "user" } }];
    const pinned = await pick(input);
    assert.deepEqual([pinned.model, pinned.effort, pinned.reason], [neon, "high", "pin"]);
    delete input.packet.constraints;
  }
  input.packet.models = models;
  input.packet.tasks.push({ id: "check", outputs: ["finding"] });
  input.assignments.push({ id: "check", role: "review" });
  const { decisions } = await dispatch(input);
  assert.deepEqual(decisions.map(d => [d.model, d.effort, d.args.fork_turns]), [[astra, "high", "none"], [opus, "medium", "none"]]);
  input.packet.constraints = [{ id: "check", history: { model: astra, effort: "high" } }];
  assert.equal((await pick(input)).reason, "independent-review");
  input.packet.constraints = [{ id: "check", owner: { model: astra, effort: "high", worker: "quality" } }];
  assert.equal((await pick(input)).reason, "independent-review");
});

test("one assignment expires, role choices never appoint a lead or unlock an exception, and the current writer stays", async () => {
  const input = spec();
  input.initiative = { roles: { engineer: regular } };
  input.assignments[0].choice = high;
  assert.equal((await pick(input)).model, astra);
  delete input.assignments[0].choice;
  assert.equal((await pick(input)).model, neon);
  input.packet.tasks[0].outputs = ["repair"];
  input.packet.constraints = [{ id: "edit", owner: { model: opus, provider: "anthropic", effort: "medium", worker: "owner" } }];
  assert.deepEqual((await pick(input)).worker, "owner");
  input.packet.tasks[0].outputs = ["architecture"];
  input.packet.constraints = [];
  input.assignments[0].choice = { ...regular, only: true };
  assert.equal((await pick(input)).action, "blocked");
  input.packet.constraints = [{ id: "edit", pin: { model: neon, provider: "antigravity-acp", originalUser: true },
    source: { id: "edit", ref: "user" } }];
  assert.equal((await pick(input)).reason, "choice-unverified");
  input.assignments[0].role = "pm";
  await assert.rejects(dispatch(input), /invalid-assignment/);
});

test("a preference steers ties in both policies and yields to measured quality and verified capacity", async () => {
  const input = spec();
  input.packet.models = models.slice(0, 2);
  const options = isolated();
  options.adaptive.mode = "observe";
  let shadow;
  options.observe = result => { shadow = result.decisions[0]; };
  assert.equal((await pick(input, options)).model, opus);
  assert.equal(shadow.model, opus);
  options.lookup = ({ model }) => ({ basis: "local-v1", count: 100, capability: model === astra ? 1 : 0 });
  assert.equal((await pick(input, options)).model, astra);
  assert.equal(shadow.model, astra);
  options.lookup = () => undefined;
  input.packet.quota = { associations: [{ model: opus, provider: "anthropic", ocxPool: "one", allowance: "shared" }] };
  options.snapshot.mode = () => "exhausted";
  assert.equal((await pick(input, options)).model, astra);
  input.assignments[0].choice = pair;
  assert.equal((await pick(input, options)).model, astra);
});

test("only, preference and ordered backup stay distinct across drift, refusal, hard pins and attempts", async () => {
  const input = spec();
  const assign = input.assignments[0];
  assign.choice = pair;
  assert.equal((await pick(input)).model, opus);
  input.packet.models = models.slice(0, 1);
  const fallback = await dispatch(input);
  assert.deepEqual([fallback.decisions[0].args.model, fallback.decisions[0].effort, fallback.assignments[0].fallback],
    [astra, "high", "unavailable"]);
  assign.choice = { ...medium, only: true };
  assert.equal((await pick(input)).action, "blocked");
  assign.choice = { ...medium, backup: null };
  assert.equal((await pick(input)).action, "blocked");
  assign.choice = medium;
  assert.equal((await pick(input)).model, astra);
  assign.choice = pair;
  const options = isolated();
  options.adaptive.routes = [{ id: "edit", refused: true }];
  assert.equal((await pick(input, options)).reason, "refusal");
  input.packet.access[0].providers = ["openai"];
  assert.equal((await pick(input)).action, "blocked");
  delete input.packet.access[0].providers;
  for (const rule of [{ pin: { model: opus }, source: { id: "edit", ref: "user" } },
    { attempts: [{ model: opus, outcome: "not-started" }] }, { attempts: [{ model: opus, outcome: "unknown" }] }]) {
    input.packet.constraints = [{ id: "edit", ...rule }];
    assert.equal((await pick(input)).action, "blocked");
  }
  input.packet.constraints = [{ id: "edit", source: { id: "edit", ref: "policy" }, pin: { provider: "openai" } }];
  assign.choice = { ...high, only: true };
  assert.equal((await pick(input)).effort, "high");
  assign.choice = { ...medium, only: true };
  assert.equal((await pick(input)).reason, "conflicting-choice");
  assign.choice = pair;
  input.packet.constraints = [];
  input.packet.models = [{ ...models[0], levels: ["medium"] }];
  assert.equal((await pick(input)).action, "blocked");
  input.packet.models = [{ model: astra, provider: "another", levels: ["high"] }];
  assign.choice = { ...pair, backup: { model: astra, provider: "openai", effort: "high" } };
  assert.equal((await pick(input)).action, "blocked");
});

test("bundled Neon never appears as a suggestion, explicit choice, backup, automatic or retained route", async () => {
  const input = spec();
  input.packet.models = [{ ...models[2], slug: preset }];
  const preview = await dispatch(input);
  assert.equal(role(preview, "investigation").status, "unavailable");
  assert.equal(preview.decisions[0].action, "blocked");
  for (const settings of [{ model: preset }, { ...medium, backup: { model: preset } }]) {
    input.assignments[0].choice = settings;
    await assert.rejects(dispatch(input), /invalid-team/);
  }
  input.assignments[0].choice = { model: "auto" };
  input.lead = { model: preset };
  assert.equal((await dispatch(input)).reason, "lead-selection");
  for (const rule of [{ owner: { model: preset, effort: "medium", worker: "w" } },
    { pin: { model: preset }, source: { id: "edit", ref: "user" } }, { history: { model: preset, effort: "medium" } }]) {
    input.packet.constraints = [{ id: "edit", ...rule }];
    assert.equal((await runPacket(input.packet, "select", isolated())).decisions[0].action, "blocked");
  }
});

test("independent mode scopes hold only unsupported assignments and keep the current checker gate", async () => {
  const input = spec();
  input.initiative = { modes: { persistent: "exclude", ultracode: "allow" } };
  input.packet.tasks.push({ id: "other", outputs: ["comparison"] });
  input.assignments.push({ id: "other", role: "research" });
  input.assignments[0].modes = { ultracode: "required" };
  const result = await dispatch(input);
  assert.equal(result.scope, "initiative-only");
  assert.equal(result.assignments[1].modes.ultracodeStatus, "disabled-unverified-launcher");
  assert.deepEqual(result.decisions.map(d => d.action), ["blocked", "assign"]);
  input.assignments[0].modes = { persistent: "required" };
  assert.equal((await pick(input)).reason, "persistent-preflight");
  input.packet.tasks.push({ id: "review", outputs: ["finding"], dependencies: ["other"] });
  input.assignments.push({ id: "review", role: "review", modes: { ultracode: "required" } });
  assert.equal((await dispatch(input)).decisions[1].reason, "required-check-unavailable");
});

test("ordinary selection never imports team modules or reads project team data", t => {
  const { cwd, env, git } = checkout(t);
  git("config", "railyard.team", "{");
  const loader = 'import { registerHooks } from "node:module"; registerHooks({resolve(s,c,n){if(/team|preferences/.test(s))throw Error("team import"); return n(s,c)}})';
  const stdout = execFileSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(loader),
    join(plugin, "skills/orchestrate/scripts/select-packet.mjs"), "--run"],
    { cwd, env, input: JSON.stringify(spec().packet), encoding: "utf8" });
  assert.equal(JSON.parse(stdout).decisions[0].action, "assign");
});

test("the composer and quickstart expose explicit setup requests without implicit ownership", () => {
  const read = name => readFileSync(join(plugin, name), "utf8");
  const entry = read("skills/manage/SKILL.md");
  for (const text of [entry, read("../../README.md")]) {
    for (const request of ["Show recommended teams", "Start a small team", "Use the product team here",
      "Set the archive engineer backup", "Change only research workers", "Remove the research worker override",
      "Use Astra High for this implementation only.", "Resume this initiative"]) {
      assert.ok(text.includes("$railyard:manage " + request), request);
    }
    assert.ok(text.includes("Clear that backup.") && text.includes("Remove the archive engineer from this project."));
  }
  assert.match(entry, /Only on explicit request/);
  assert.match(entry, /disable-model-invocation: true/);
  assert.doesNotMatch(read("skills/manage/agents/openai.yaml"), /allow_implicit_invocation: false/);
  assert.ok(read("skills/config/SKILL.md").includes("railyard.team"));
});

test("clearing an archive pair blocks substitution after drift until explicitly reset to inherit", async t => {
  const { team, project } = checkout(t);
  const key = "engineer.archive";
  let state = await project("update", { revision: "absent", models,
    patch: { roles: { engineer: { backup: regular }, [key]: pair } } });
  const edit = backup => project("update", { revision: state.revision, models, patch: { roles: { [key]: { backup } } } });
  const input = spec();
  input.assignments[0].role = key;
  input.packet.models = models.filter(row => row.slug !== opus);
  assert.equal((await team(input, "select")).decisions[0].model, astra);
  state = await edit(null);
  const cleared = await team(input, "select");
  assert.deepEqual([cleared.assignments[0].selection, cleared.decisions[0].action], ["no-backup", "blocked"]);
  await edit("inherit");
  const [restored] = (await team(input, "select")).decisions;
  assert.deepEqual([restored.model, restored.effort], [neon, "high"]);
});

test("a known non-Git project can preview initiative settings without creating a clone default", t => {
  const cwd = mkdtempSync(join(tmpdir(), "outside-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: "1", GIT_CEILING_DIRECTORIES: tmpdir() };
  const input = { nonGit: true, models, initiative: { template: "product", roles: { engineer: regular } } };
  const shown = JSON.parse(execFileSync(process.execPath, [join(import.meta.dirname, "team.mjs"), "preview"],
    { cwd, env, input: JSON.stringify(input) }));
  assert.deepEqual([shown.scope, shown.revision, role(shown, "engineer").effective.model], ["initiative-only", undefined, neon]);
  assert.throws(() => execFileSync(process.execPath, [config, "team", "update"], { cwd, env, stdio: "pipe", input: "{}" }));
  assert.equal(existsSync(join(cwd, ".git")), false);
  assert.equal(existsSync(join(cwd, ".gitconfig")), false);
});

test("an absent friendly primary uses its provider family for access checks only", async () => {
  const input = { ...spec(), nonGit: true };
  input.packet.models = [{ model: astra, provider: "openai", levels: ["high"] }];
  input.packet.access[0].providers = ["anthropic", "openai"];
  input.assignments[0].choice = pair;
  const run = command => runTeam(input, command, isolated());
  const results = await Promise.all(["preview", "select"].map(run));
  assert.deepEqual(results.map(r => [r.decisions[0].model, r.decisions[0].effort, r.assignments[0].fallback]),
    [[astra, "high", "unavailable"], [astra, "high", "unavailable"]]);
  assert.equal(results[0].decisions[0].args, undefined);
  assert.equal(results[1].decisions[0].args.model, astra);
  const refused = isolated();
  refused.adaptive.routes = [{ id: "edit", refused: true }];
  assert.equal((await pick(input, refused)).reason, "refusal");
  for (const choice of [{ ...pair, model: "unknown" }, { ...pair, provider: "another" }]) {
    input.assignments[0].choice = choice;
    assert.equal((await pick(input)).action, "blocked");
  }
  input.assignments[0].choice = pair;
  input.packet.models.push({ model: "opus", provider: "another", levels: ["high"] });
  assert.equal((await pick(input)).action, "blocked");
  input.packet.models.push({ model: opus, provider: "anthropic", levels: ["high"] });
  assert.equal((await pick(input)).action, "blocked");
  input.packet.models.splice(1, 1);
  input.packet.models.push({ ...input.packet.models[1], provider: "another" });
  assert.equal((await pick(input)).action, "blocked");
  input.packet.models.pop();
  assert.equal((await pick(input)).model, astra);
  input.packet.access[0].providers = ["anthropic"];
  assert.equal((await pick(input)).action, "blocked");
});
