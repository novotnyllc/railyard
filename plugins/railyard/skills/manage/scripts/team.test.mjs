import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, linkSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { editTeam, layered } from "./preferences.mjs";
import { runTeam } from "./team.mjs";
import { expandSelect, runPacket } from "../../orchestrate/scripts/select-packet.mjs";
import { route, selectBatch } from "../../orchestrate/scripts/route.mjs";

const astra = "gpt-6.3-astra", opus = "anthropic/claude-opus-5-6";
const neon = "antigravity-acp/gemini-4-neon", helium = "antigravity-acp/gemini-helium";
const preset = "antigravity-acp/gemini-pro-orchestrator-neon";
const models = [astra, opus, neon, helium].map(slug => ({ slug, enabled: true,
  provider: slug === astra ? "openai" : slug.split("/")[0], levels: ["medium", "high"] }));
const high = { model: "astra", effort: "high" }, medium = { model: "opus", effort: "medium" };
const regular = { model: "neon", effort: "high" };
const pair = { ...medium, backup: high };
const instruction = { id: "edit", ref: "user-edit" };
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
  git("config", "railyard.merge", "auto");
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
  assert.equal(git("config", "railyard.merge").trim(), "auto");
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
// Stands in for a trusted host that confirms exactly what the request states.
const authority = input => facts => {
  const { role: name, source, choice } = input.assignments.find(a => a.id === facts.id);
  const { pin, engine, source: rule } = input.packet.constraints?.find(c => c.id === facts.id) ?? {};
  if (!pin && !engine && !source) return null;
  return { ...facts, pin, engine, ref: rule?.ref, origin: "user", revoked: false, expiresAt: Number.MAX_SAFE_INTEGER,
    assignment: source && { source, choice: { ...input.initiative?.roles?.[name], ...choice } } };
};
const trusted = input => ({ ...isolated(), resolveChoice: authority(input) });
const dispatch = (input, opts = trusted(input)) => runTeam({ nonGit: true, ...input }, "select", opts);
const pick = async (input, opts) => (await dispatch(input, opts)).decisions[0];

test("both team templates expose on-demand specialists and keep engineering specializations", async t => {
  const { team, project } = checkout(t);
  for (const template of ["small", "product"]) {
    const preview = await team({ models, initiative: { template } });
    for (const name of ["security", "designer", "investigation"]) {
      const row = role(preview, name);
      assert.equal(row.coverage, "on-demand");
      assert.equal(row.effective.model, name === "investigation" ? neon : astra);
    }
  }
  const roles = { security: high, designer: high, investigation: regular, "engineer.ios": medium };
  const saved = await project("update", { revision: "absent", models, patch: { roles } });
  assert.deepEqual(saved.team.roles, roles);
  assert.equal(role(await team({ models }), "designer").coverage, "on-demand");
  const input = spec();
  input.assignments[0].role = "designer";
  input.packet.tasks[0].outputs = ["design"];
  assert.equal((await pick(input)).model, astra);
});

test("security assurance requires fresh findings and keeps advice separate from edits", async () => {
  const input = spec(), [task] = input.packet.tasks;
  input.assignments[0].role = "security";
  for (const output of ["design", "comparison", "diagnosis", "recommendation", "finding", "adversarial-finding"]) {
    task.outputs = [output];
    const d = await pick(input);
    assert.equal(d.args?.fork_turns, "none", output);
  }
  for (const outputs of [["finding", "design"], ["code"], ["repair"], ["acceptance"]]) {
    task.outputs = outputs;
    assert.equal((await pick(input)).reason, "independent-review");
  }
  task.outputs = ["design"];
  input.packet.defaults.effects = ["write"];
  assert.equal((await pick(input)).reason, "independent-review");
  task.outputs = ["finding"];
  task.effects = ["write"];
  assert.equal((await pick(input)).reason, "independent-review");
  task.effects = [];
  for (const constraint of [{ history: { model: astra, effort: "high" } },
    { owner: { model: astra, effort: "high", worker: "contributor", independent: true } }]) {
    input.packet.constraints = [{ id: "edit", ...constraint }];
    assert.equal((await pick(input)).reason, "independent-review");
  }
  delete input.packet.constraints;
  input.packet.access[0].tools = ["repo"];
  assert.equal((await pick(input)).reason, "review-isolation");
  task.tools = ["repo"];
  assert.equal((await pick(input)).reason, "review-isolation");
});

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
  input.assignments[0].source = instruction;
  input.assignments[0].choice = high;
  assert.equal((await pick(input)).model, astra);
  delete input.assignments[0].choice;
  assert.equal((await pick(input)).model, neon);
  input.packet.tasks[0].outputs = ["repair"];
  input.packet.constraints = [{ id: "edit", owner: { model: opus, provider: "anthropic", effort: "medium", worker: "owner" } }];
  assert.deepEqual((await pick(input)).worker, "owner");
  input.packet.tasks[0].outputs = ["architecture"];
  input.packet.constraints = [];
  input.assignments[0].source = instruction;
  input.assignments[0].choice = { ...regular, only: true };
  assert.deepEqual([(await pick(input)).model, (await pick(input)).effort], [neon, "high"]);
  input.packet.constraints = [{ id: "edit", pin: { model: neon, provider: "antigravity-acp", originalUser: true },
    source: { id: "edit", ref: "user" } }];
  assert.equal((await pick(input, isolated())).reason, "choice-unverified");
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
  input.assignments[0].source = instruction;
  input.assignments[0].choice = pair;
  options.resolveChoice = authority(input);
  assert.equal((await pick(input, options)).model, astra);
});

test("only, preference and ordered backup stay distinct across drift, refusal, hard pins and attempts", async () => {
  const input = spec();
  const assign = input.assignments[0];
  assign.source = instruction;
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
  const options = trusted(input);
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
  input.assignments[0].source = instruction;
  input.assignments[0].choice = pair;
  const run = command => runTeam(input, command, trusted(input));
  const results = await Promise.all(["preview", "select"].map(run));
  assert.deepEqual(results.map(r => [r.decisions[0].model, r.decisions[0].effort, r.assignments[0].fallback]),
    [[astra, "high", "unavailable"], [astra, "high", "unavailable"]]);
  assert.equal(results[0].decisions[0].args, undefined);
  assert.equal(results[1].decisions[0].args.model, astra);
  const refused = trusted(input);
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

const both = (input, options = trusted(input)) => Promise.all(["preview", "select"].map(command =>
  runTeam({ ...input, nonGit: true }, command, options)));

test("one-off restrictions require scoped evidence before grouping, even with an empty host policy", async () => {
  const input = spec();
  input.packet.models = models.slice(0, 3);
  input.packet.tasks = Array.from({ length: 22 }, (_, i) => ({ id: "edit" + i, outputs: ["code"] }));
  const options = { ...isolated(), resolveChoice: () => null };
  for (const choice of [{ model: "astra", only: true }, pair, { ...medium, backup: null }]) {
    input.assignments = input.packet.tasks.map(({ id }) => ({ id, role: "engineer", choice }));
    for (const { decisions } of await both(input, options)) {
      assert.equal(decisions.length, 22);
      assert.ok(decisions.every(d => d.reason === "missing-choice-source" && d.qualified === 0 && !d.args));
    }
  }
});

test("a sourced partial pin intersects the ordered pair before comparing unrelated workers", async () => {
  const input = spec(), options = trusted(input);
  input.assignments[0].source = instruction;
  input.initiative = { roles: { engineer: pair } };
  input.packet.constraints = [{ id: "edit", source: { id: "edit", ref: "scope" }, pin: { effort: "medium" } }];
  options.lookup = ({ model }) => ({ basis: "local-v1", capability: model === neon ? 1 : 0.5, count: 100 });
  for (const result of await both(input, options)) assert.equal(result.decisions[0].model, opus);
  input.initiative.roles.engineer = { model: "opus", only: true };
  input.packet.models = models.filter(row => row.slug !== opus);
  for (const result of await both(input, options)) assert.equal(result.decisions[0].action, "blocked");
});

test("a required model cannot be discarded when a different setting would be inherited", async () => {
  const input = spec();
  input.initiative = { roles: { engineer: { model: "opus", only: true } } };
  input.assignments[0].source = instruction;
  input.packet.constraints = [{ id: "edit", history: { model: neon, effort: "high" } }];
  for (const result of await both(input)) assert.equal(result.decisions[0].action, "blocked");
});

test("a mandatory model-only alias and exact ID both leave effort to a sourced High pin", async () => {
  const input = spec();
  input.packet.constraints = [{ id: "edit", source: { id: "edit", ref: "scope" }, pin: { effort: "high" } }];
  input.assignments[0].source = instruction;
  for (const model of ["opus", opus]) {
    input.assignments[0].choice = { model, only: true };
    for (const result of await both(input)) {
      const [d] = result.decisions;
      assert.deepEqual([d.model, d.effort], [opus, "high"]);
    }
  }
});

function boundSpec() {
  const input = spec(), levels = ["medium", "high", "persistent"];
  delete input.packet.models;
  delete input.packet.access;
  input.packet.host = { revision: "r1",
    sources: [{ name: "native", complete: true, models: [{ slug: astra, enabled: true, levels }] }],
    routes: [{ model: astra, source: "native", provider: "openai", account: "a", allowance: "pool",
      host: "local", tenant: "t", audience: "team", transport: "native", tool: "spawn_agent",
      mode: "explicit", proof: "guarantee", trust: "shared", tools: [], permission: "p", billing: "included", levels }],
    grants: [{ permission: "p", tenant: "t", audience: "team", data: ["public"], endpoints: ["local"],
      scope: "app", tools: [], persistentPreflight: true }] };
  return input;
}

test("a disputed bound model holds only matching or unqualified provider choices", async () => {
  const input = boundSpec(), { host } = input.packet;
  host.checked = true;
  const rows = host.sources[0].models;
  rows[0].provider = "openai";
  rows.push({ ...rows[0], provider: "other" }, { ...rows[0], provider: "other", enabled: false });
  const choice = { model: astra, provider: "openai", only: true };
  input.assignments[0] = { id: "edit", role: "engineer", choice, source: instruction };
  for (const { decisions: [d] } of await both(input)) assert.deepEqual([d.action, d.provider], ["assign", "openai"]);
  delete choice.provider;
  assert.equal((await pick(input)).action, "blocked");
  choice.provider = "openai";
  rows.push({ ...rows[0], enabled: false });
  assert.equal((await pick(input)).action, "blocked");
});

test("security findings require a tool-free grant or confinement even on a tool-free route", async () => {
  const input = boundSpec(), { host, tasks } = input.packet;
  input.assignments[0].role = "security";
  tasks[0].outputs = ["finding"];
  host.routes[0].independent = true;
  assert.equal((await pick(input)).action, "assign");
  host.grants[0].tools = ["repo"];
  assert.equal((await pick(input)).reason, "review-isolation");
  host.routes[0].sandbox = "read-only";
  assert.equal((await pick(input)).action, "assign");
});

test("duplicate security launchers bind read-only evidence in either order and reject disagreement", async () => {
  for (const [transport, tool] of [["native", "spawn_agent"], ["cli", "codex"]]) {
    const input = boundSpec(), { host, tasks } = input.packet;
    if (transport === "cli") input.packet.client = "claude";
    input.assignments[0].role = "security";
    tasks[0].outputs = ["finding"];
    const [plain] = host.routes;
    tasks[0].tools = host.grants[0].tools = plain.tools = ["repo"];
    Object.assign(plain, { transport, tool, independent: true });
    const confined = { ...plain, sandbox: "read-only" };
    host.checked = true;
    for (const routes of [[confined, plain], [plain, confined]]) {
      host.routes = routes;
      const decision = await pick(input);
      assert.equal(decision.sandbox, "read-only");
      assert.equal(decision.args.sandbox, transport === "cli" ? "read-only" : undefined);
      const observed = { id: "edit", worker: "w", model: astra, effort: "high", provider: "openai", account: "a",
        host: "local", tenant: "t", audience: "team", transport, tool, mode: "explicit", tools: ["repo"], permission: "p" };
      const verify = (sandbox, actual) => runPacket({ decision, revision: "r1", worker: "w", observed: { ...observed, sandbox } },
        "verify", { observeLaunch: () => ({ ...observed, revision: "r1", sandbox: actual }) });
      assert.equal((await verify("read-only", "read-only")).action, "verified");
      assert.equal((await verify(undefined, "read-only")).action, "hold");
      assert.equal((await verify("read-only", undefined)).action, "hold");
      plain.sandbox = "workspace-write";
      assert.equal((await pick(input)).action, "blocked");
      delete plain.sandbox;
    }
  }
});

test("security assessments verify isolation, independence and exact provider choices", async () => {
  const input = boundSpec();
  input.assignments[0].role = "security";
  const { packet } = input, { sources: [source], routes: [r], grants: [g] } = packet.host;
  packet.tasks[0].outputs = ["finding"];
  packet.tasks[0].tools = g.tools = r.tools = ["repo"];
  r.independent = true;
  assert.equal((await pick(input)).reason, "review-isolation");
  r.sandbox = "workspace-write";
  assert.equal((await pick(input)).reason, "review-isolation");
  r.isolated = true;
  assert.equal((await pick(input)).args.fork_turns, "none");
  packet.host.routes.push({ ...r, isolated: false });
  assert.equal((await pick(input)).reason, "review-isolation");
  packet.host.routes.pop();
  delete r.isolated;
  r.sandbox = "read-only";
  assert.equal((await pick(input)).args.fork_turns, "none");
  r.original = true;
  assert.equal((await pick(input)).reason, "review-isolation");
  delete r.original;
  delete r.independent;
  assert.equal((await pick(input)).reason, "independent-review");
  r.independent = true;
  for (const model of [astra, opus, "anthropic/claude-mythos-5-2"]) {
    const provider = model === astra ? "openai" : "anthropic";
    r.provider = source.provider = provider;
    r.model = source.models[0].slug = model;
    const pin = { provider, model, originalUser: true };
    if (model === astra) {
      r.program = "daybreak_blue";
      Object.assign(pin, { latestAstra: true, program: r.program });
    } else delete r.program;
    packet.constraints = [{ id: "edit", source: instruction, pin }];
    assert.equal((await pick(input)).reason, "choice-unverified");
    const d = await pick(input, { ...isolated(), resolveChoice: facts => ({ ...facts, pin, ref: instruction.ref,
      origin: "user", allowRoleOverride: true, revoked: false, expiresAt: Math.floor(Date.now() / 1000) + 300 }) });
    assert.deepEqual([d.args?.model, d.args?.fork_turns, d.program, d.namedReview], [model, "none", pin.program, true]);
  }
});

test("security advice rejects known writable runtimes without blocking a parallel engineer", async () => {
  const input = boundSpec(), { packet } = input;
  input.assignments[0].role = "security";
  packet.tasks[0].outputs = ["design"];
  packet.deadlineSeconds = 45;
  packet.tasks.push({ id: "other", outputs: ["code"], effects: ["write"] });
  input.assignments.push({ id: "other", role: "engineer" });
  const [r] = packet.host.routes;
  r.sandbox = "workspace-write";
  const { decisions } = await dispatch(input);
  assert.equal(decisions.find(d => d.ids.includes("edit")).reason, "review-isolation");
  assert.equal(decisions.find(d => d.ids.includes("other")).action, "assign");
  r.sandbox = "read-only";
  const advice = (await dispatch(input)).decisions.find(d => d.ids.includes("edit"));
  assert.equal(advice.action, "assign");
});

test("NEAR trust and provider identifiers enforce metered evidence even for named choices", async () => {
  for (const provider of ["near", "gateway"]) {
    const input = boundSpec(), { packet } = input;
    input.assignments[0].role = "security";
    const { sources: [source], routes: [r], grants: [g] } = packet.host;
    const model = provider + "/model";
    source.models[0].slug = r.model = model;
    source.provider = r.provider = provider;
    Object.assign(r, { trust: "near", tee: true, transportVerified: true, independent: true });
    Object.assign(g, { near: true, crossProvider: true });
    packet.tasks[0].outputs = ["comparison"];
    const pin = { model, provider, originalUser: true, effort: "high" };
    packet.constraints = [{ id: "edit", source: instruction, pin }];
    const options = { ...isolated(), resolveChoice: facts => ({ ...facts, pin, ref: instruction.ref,
      origin: "user", allowRoleOverride: true, revoked: false, expiresAt: Math.floor(Date.now() / 1000) + 300 }) };
    assert.equal((await pick(input, options)).action, "blocked");
    Object.assign(r, { billing: "metered", budget: "cap", maximum: 1 });
    packet.budgets = [{ id: "cap", limit: 1, committed: 0, reserved: 0, exclusive: true }];
    assert.equal((await pick(input, options)).args.model, model);
    g.near = false;
    assert.equal((await pick(input, options)).action, "blocked");
    g.near = true;
    packet.tasks[0].outputs = ["finding"];
    assert.equal((await pick(input, options)).reason, "evidence-only");
  }
});

test("opted-in evidence uses a metered verified NEAR pair and cannot replace a reviewer", async () => {
  const input = boundSpec(), { packet } = input;
  const flash = "near-private/deepseek-ai-DeepSeek-V4.1-Flash-1214-abliterated";
  const kimi = "near-private/moonshotai-kimi-k3.1-pro-abliterated";
  const guide = readFileSync(join(plugin, "references/frontier-model-roles.md"), "utf8");
  const choice = JSON.parse(guide.split("## Security and reverse engineering")[1].split("```json")[1].split("```")[0]);
  assert.deepEqual(choice, { model: flash, effort: "high", backup: { model: kimi, effort: "high" } });
  const { sources: [source], routes: [r], grants: [g] } = packet.host;
  source.models = [kimi, flash].map(slug => ({ slug, enabled: true, levels: ["high"] }));
  delete r.model;
  source.provider = r.provider = "near-private";
  Object.assign(r, { trust: "near", tee: true, transportVerified: true, billing: "metered", budget: "cap", maximum: 5 });
  Object.assign(g, { near: true, crossProvider: true });
  packet.budgets = [{ id: "cap", limit: 5, committed: 0, reserved: 0, exclusive: true }];
  packet.tasks[0].outputs = ["comparison"];
  for (const role of ["investigation", "security"]) {
    input.assignments[0] = { id: "edit", role, source: instruction, choice };
    assert.equal((await pick(input)).args.model, flash);
  }
  for (const [obj, key] of [[r, "tee"], [r, "transportVerified"], [g, "near"], [g, "crossProvider"]]) {
    obj[key] = false;
    assert.equal((await pick(input)).action, "blocked");
    obj[key] = true;
  }
  r.trust = "shared";
  assert.equal((await pick(input)).action, "blocked");
  r.trust = "near";
  packet.budgets[0].limit = 4;
  assert.equal((await pick(input)).action, "blocked");
  packet.budgets[0].limit = 5;
  r.billing = "included";
  delete r.budget;
  delete r.maximum;
  assert.equal((await pick(input)).action, "blocked");
  input.assignments[0].role = "research";
  assert.equal((await pick(input)).args.model, flash);
  input.assignments[0].role = "security";
  Object.assign(r, { billing: "metered", budget: "cap", maximum: 5 });
  packet.host.checked = true;
  source.models.push({ slug: flash, enabled: false, levels: ["high"] });
  for (const result of await both(input)) {
    assert.equal(result.decisions[0].action, "blocked");
    assert.equal(result.assignments[0].status, "disputed");
  }
  source.models.splice(1);
  assert.equal((await pick(input)).args.model, kimi);
  packet.constraints = [{ id: "edit", attempts: [{ route: "prior", outcome: "refused" }] }];
  assert.equal((await pick(input)).action, "blocked");
  delete packet.constraints;
  packet.tasks[0].outputs = ["finding"];
  assert.equal((await pick(input)).action, "blocked");
});

test("a switchable Persistent owner cannot supply a current scoped request or preflight", async () => {
  const input = boundSpec();
  const { route } = await pick(input);
  assert.ok(route);
  const owner = { worker: "w", route, verified: true, effort: "high", switchable: true };
  input.packet.constraints = [{ id: "edit", owner }];
  input.assignments[0].source = instruction;
  input.assignments[0].choice = { model: "astra", only: true };
  for (const { decisions: [d] } of await both(input)) assert.deepEqual([d.step, d.effort], ["continue", "high"]);
  input.assignments[0].choice.effort = "medium";
  for (const { decisions: [d] } of await both(input)) assert.deepEqual([d.action, d.step], ["blocked", undefined]);
  delete input.assignments[0].choice;
  delete input.assignments[0].source;
  owner.effort = "persistent";
  for (const persistent of ["required", "allow", "exclude"]) {
    input.assignments[0].modes = { persistent };
    for (const result of await both(input)) {
      const [d] = result.decisions;
      assert.deepEqual([d.action, d.step, d.args], ["blocked", undefined, undefined]);
    }
  }
  const pin = { effort: "persistent" };
  Object.assign(input.packet.constraints[0], { pin, source: { id: "edit", ref: "current" } });
  input.assignments[0].modes = { persistent: "required" };
  assert.equal((await pick(input)).reason, "persistent-preflight");
  const now = Math.floor(Date.now() / 1000);
  input.packet.execution = { role: "owner", destination: { enforcesDeadline: true, verifiedAstraPersistent: true },
    brief: { longOptimization: true, authorized: true, unblocked: true, metric: "cost", direction: "decrease",
      target: 5, baseline: 10, scope: "app", quality: "contracts", measure: "fixture", deadline: now + 300,
      maxAttempts: 4, maxStalled: 2, trials: [], next: "measure" } };
  assert.equal((await pick(input, isolated())).reason, "choice-unverified");
  const options = { ...isolated(), resolveChoice: identity => ({ ...identity, ref: "current", pin,
    origin: "policy", expiresAt: now + 300, revoked: false }) };
  for (const { decisions: [d] } of await both(input, options)) {
    assert.deepEqual([d.step, d.effort, d.verification], ["continue", "persistent", "verified"]);
  }
  input.assignments[0].modes.persistent = "exclude";
  assert.equal((await pick(input, options)).reason, "persistent-excluded");
});

test("one-off and standing restrictions need distinct exact evidence from a configured host", async () => {
  const input = spec();
  input.packet.constraints = [{ id: "edit", source: { id: "edit", ref: "scope" }, pin: { effort: "medium" } }];
  input.assignments[0] = { id: "edit", role: "engineer", source: instruction, choice: pair };
  const assignment = { source: { id: "edit", ref: "user-edit" }, choice: { model: "opus", effort: "medium",
    backup: { model: "astra", effort: "high" } } };
  const proof = { batch: "work", id: "edit", outputs: ["code"], scope: "app", origin: "user",
    revoked: false, expiresAt: 501, pin: { effort: "medium" }, ref: "scope", assignment };
  const options = { ...isolated(), now: 500 };
  // A reference alone previews the change. Only host proof launches it.
  const [shown, unproven] = (await both(input, options)).map(r => r.decisions[0]);
  assert.deepEqual([shown.model, shown.verification, shown.selectionHold], [opus, "attributed", "choice-unverified"]);
  assert.deepEqual([unproven.action, unproven.reason, unproven.args], ["blocked", "choice-unverified", undefined]);
  for (const verification of ["verified"]) {
    options.resolveChoice = () => proof;
    for (const { decisions: [d], assignments: [row] } of await both(input, options)) {
      assert.deepEqual([d.model, d.effort, d.source, d.verification, row.source, row.verification],
        [opus, "medium", "scope", verification, "user-edit", verification]);
    }
  }
  for (const invalid of [null, undefined, { ...proof, assignment: undefined }, { ...proof, revoked: true },
    { ...proof, expiresAt: 500 }, { ...proof, pin: undefined }, { ...proof, assignment: { ...assignment, choice: medium } },
    { ...proof, assignment: { ...assignment, source: { id: "other", ref: "user-edit" } } }]) {
    options.resolveChoice = () => invalid;
    for (const { decisions: [d] } of await both(input, options)) {
      assert.deepEqual([d.reason, d.verification, d.args], ["choice-unverified", "unverified", undefined]);
    }
  }
  options.resolveChoice = () => proof;
  delete input.assignments[0].choice;
  assert.equal((await pick(input, options)).reason, "choice-unverified");
  delete input.assignments[0].source;
  delete input.packet.constraints;
  options.resolveChoice = () => null;
  input.initiative = { roles: { engineer: pair } };
  assert.equal((await pick(input, options)).reason, "missing-choice-source");
  input.assignments[0].source = instruction;
  assert.equal((await pick(input, options)).reason, "choice-unverified");
  assert.equal((await pick(input)).model, opus);
  input.packet.tasks[0].outputs = ["architecture"];
  assert.equal((await pick(input)).action, "blocked");
});

test("only an attributable, compatible one-off can inherit a required model", async () => {
  const input = spec();
  input.assignments[0].choice = { model: "opus", only: true };
  input.packet.constraints = [{ id: "edit", history: { model: opus, effort: "high" } }];
  input.assignments[0].source = { id: "elsewhere", ref: "copied" };
  assert.equal((await pick(input)).reason, "missing-choice-source");
  input.assignments[0].source = instruction;
  const [preview, selected] = await both(input);
  assert.deepEqual([preview.decisions[0].model, selected.decisions[0].args, selected.decisions[0].source],
    [opus, { fork_turns: "all" }, "user-edit"]);
  input.packet.constraints[0].history.model = neon;
  for (const { decisions: [d] } of await both(input)) assert.equal(d.reason, "conflicting-choice");
  input.packet.constraints = [{ id: "edit", owner: { worker: "current", model: neon, effort: "high" } }];
  for (const { decisions: [d] } of await both(input)) assert.deepEqual([d.action, d.reason], ["blocked", "checkpoint-owner"]);
});

test("a claimed model, provider or effort leaves automatic selection and saved settings unchanged", async () => {
  const opusRow = "anthropic/claude-opus-5-6";
  const listed = [{ model: opusRow, provider: "anthropic", levels: ["medium"] }, { model: astra, provider: "openai", levels: ["high"] }];
  const request = pin => ({ nonGit: true, initiative: { template: "product" },
    packet: { client: "codex", batch: "app", models: listed,
      defaults: { scope: "app", data: "public", effects: [], tools: [], checks: ["logic"], endpoint: "local" },
      tasks: [{ id: "edit", outputs: ["code"] }], access: [{ scope: "app", data: ["public"], tools: [] }],
      ...(pin && { constraints: [{ id: "edit", source: { id: "edit", ref: "no-such-message" }, pin }] }) },
    assignments: [{ id: "edit", role: "engineer" }] });
  const automatic = await runTeam(request(), "select", isolated());
  assert.deepEqual([automatic.decisions[0].model, automatic.decisions[0].effort], [opusRow, "medium"]);
  const named = { provider: "openai", model: astra, effort: "high" };
  for (const pin of [named, { model: astra }, { provider: "openai" }, { effort: "high" }]) {
    const input = request(pin), before = structuredClone(input);
    assert.deepEqual(await runTeam(input, "select", isolated()), automatic, JSON.stringify(pin));
    assert.deepEqual(input, before);
  }
  const [shown] = (await runTeam(request(named), "preview", isolated())).decisions;
  assert.deepEqual([shown.model, shown.selectionHold, shown.args], [astra, undefined, undefined]);
  const denied = await runTeam(request(named), "select", { ...isolated(), resolveChoice: () => null });
  assert.equal(denied.decisions[0].reason, "choice-unverified");
  for (const bad of [{ ...named, originalUser: true }, { transport: "t3" }, { model: "Not A Model" }]) {
    const result = await runTeam(request(bad), "select", isolated());
    assert.notEqual(result.decisions?.[0].action, "assign", JSON.stringify(bad));
    assert.equal(result.decisions?.[0].args, undefined, JSON.stringify(bad));
  }
  // A claim on a review drops only the model. The review rule stays.
  const review = request(named);
  review.packet.tasks[0].outputs = ["finding"];
  review.packet.constraints[0].review = "independent";
  review.assignments[0].role = "review";
  const unclaimed = structuredClone(review);
  delete unclaimed.packet.constraints[0].pin;
  delete unclaimed.packet.constraints[0].source;
  assert.deepEqual(await runTeam(review, "select", isolated()), await runTeam(unclaimed, "select", isolated()));
});

test("the CLI previews a named worker without changing automatic selection", async t => {
  const { team } = checkout(t);
  const guide = readFileSync(join(plugin, "skills/manage/references/team.md"), "utf8");
  const examples = [...guide.matchAll(/```json\n([\s\S]*?)\n```/g)].map(match => JSON.parse(match[1]));
  assert.equal(examples.length, 2);
  const [pinned, changed] = examples;
  const { decisions: [previewed] } = await team(pinned, "preview");
  assert.deepEqual([previewed.model, previewed.effort, previewed.source, previewed.verification, previewed.selectionHold, previewed.args],
    [astra, "high", "user-edit", "attributed", undefined, undefined]);
  const { decisions: [selected] } = await team(pinned, "select");
  assert.deepEqual([selected.model, selected.effort, selected.source, selected.verification],
    ["anthropic/claude-opus-5-6", "medium", null, "none"]);
  for (const command of ["preview", "select"]) {
    const unavailable = structuredClone(examples[1]);
    unavailable.packet.models.shift();
    assert.equal((await team(unavailable, command)).decisions[0].action, "blocked");
  }
  const { decisions: [shown], assignments: [row] } = await team(changed, "preview");
  assert.deepEqual([shown.model, shown.selectionHold, row.source], [opus, "choice-unverified", "user-edit"]);
  assert.equal((await team(changed, "select")).decisions[0].reason, "choice-unverified");
});

test("disputed primary identities hold an ordered pair before any grant or backup decision", async () => {
  const input = spec();
  const primary = { model: opus, provider: "anthropic", levels: ["medium"] };
  input.assignments[0].source = instruction;
  for (const [model, provider, providers] of [[opus, "anthropic"], ["opus", undefined], [opus, undefined],
    ["opus", "anthropic", ["anthropic", "openai"]], [opus, "anthropic", ["openai"]]]) {
    input.assignments[0].choice = { ...pair, model, ...(provider && { provider }) };
    input.packet.access[0].providers = providers;
    for (const bad of [{ ...primary, provider: "other" }, { ...primary, levels: ["high"] }, { model: opus }]) {
      input.packet.models = [models[0], primary, bad];
      for (const { decisions: [d], assignments: [a] } of await both(input)) {
        assert.deepEqual([d.action, d.args, a.status, a.fallback], ["blocked", undefined, "disputed", undefined]);
      }
    }
  }
});

test("known missing canonical IDs and aliases check the same grant without guessing foreign names", async () => {
  const input = spec();
  input.assignments[0].source = instruction;
  for (const [family, provider, backup, row] of [
    [["opus", opus, "claude-opus-5-6"], "anthropic", high, models[0]],
    [["astra", astra], "openai", medium, models[1]],
    [["neon", neon, "gemini-4-neon", "helium", helium, "gemini-helium"], "antigravity-acp", high, models[0]],
  ]) {
    input.packet.models = [row];
    for (const model of family) {
      input.assignments[0].choice = { model, backup };
      input.packet.access[0].providers = [row.provider, provider];
      for (const { decisions: [d] } of await both(input)) assert.equal(d.model, row.slug, model);
      input.packet.access[0].providers = [row.provider];
      assert.equal((await pick(input)).action, "blocked", model);
    }
  }
  input.packet.access[0].providers = ["anthropic", "openai"];
  input.assignments[0].choice = { model: "anthropic/unknown", backup: high };
  assert.equal((await pick(input)).action, "blocked");
});

test("PM aliases leave template effort advisory while explicit effort still requires the picker", async () => {
  const input = spec();
  input.lead = { model: astra, provider: "openai", effort: "high" };
  for (const pm of [{ model: "astra" }, { model: astra }, { model: "astra", only: true }]) {
    input.initiative = { template: "small", roles: { pm } };
    for (const result of await both(input)) {
      assert.equal(result.reason, undefined);
      assert.equal(role(result, "pm").effective.effort, "high");
    }
  }
  input.initiative.roles.pm = { model: "astra", effort: "medium" };
  for (const result of await both(input)) assert.equal(result.picker.effort, "medium");
});

test("partial or ambiguous live rows cannot borrow an absent primary's grant identity", async () => {
  const input = spec();
  input.assignments[0].source = instruction;
  input.assignments[0].choice = pair;
  input.packet.access[0].providers = ["anthropic", "openai"];
  input.packet.models = [models[0], { model: opus, levels: ["high"] }];
  assert.equal((await pick(input)).action, "blocked");
  delete input.packet.access[0].providers;
  input.packet.models.push({ model: "opus", provider: "another", levels: ["high"] });
  for (const result of await both(input)) assert.equal(result.decisions[0].action, "blocked");
  input.assignments[0].choice = { ...pair, model: opus, provider: "anthropic" };
  input.packet.models = [models[0], { model: opus, provider: "another", levels: ["medium"] }];
  assert.equal((await pick(input)).action, "blocked");
});

test("a task editing an inherited pair needs a source for that edit", async () => {
  const input = spec();
  input.initiative = { roles: { engineer: pair } };
  input.assignments[0].choice = { effort: "high" };
  assert.equal((await pick(input)).reason, "missing-choice-source");
  input.assignments[0].source = instruction;
  const { model, effort, verification } = await pick(input);
  assert.deepEqual([model, effort, verification], [opus, "high", "verified"]);
});

test("verified one-off conflicts preserve the active writer and its reservation without authorizing continuation", async () => {
  const input = spec();
  input.packet.tasks[0].effects = ["write"];
  input.packet.tasks.push({ id: "other", outputs: ["comparison"] }, { id: "writer", outputs: ["repair"], effects: ["write"] });
  input.assignments.push({ id: "other", role: "research" }, { id: "writer", role: "engineer" });
  const owner = { worker: "active", model: opus, provider: "anthropic", effort: "medium" };
  input.packet.constraints = [{ id: "edit", owner }];
  Object.assign(input.packet.access[0], { billing: "metered", budget: "one", maximum: 1 });
  input.packet.budgets = [{ id: "one", limit: 1, committed: 0, reserved: 0, exclusive: true }];
  const source = { id: "edit", ref: "owner-change" };
  const options = { ...isolated(), now: 500 };
  for (const choice of [{ model: "astra", only: true }, { ...high, backup: regular },
    { model: "opus", effort: "high", only: true }, { ...high, backup: null }]) {
    input.assignments[0] = { id: "edit", role: "engineer", choice, source };
    options.resolveChoice = facts => facts.id === "edit" ? { ...facts, assignment: { source, choice },
      origin: "user", revoked: false, expiresAt: 501 } : null;
    for (const { decisions: [held, extra, writer] } of await both(input, options)) {
      assert.deepEqual([held.reason, held.verification, held.args, extra.reason, writer.reason],
        ["checkpoint-owner", "verified", undefined, "capacity", "writer-in-scope"]);
    }
  }
  Object.assign(input.packet.constraints[0], { source: instruction, pin: { effort: "medium" } });
  input.assignments[0].choice = { ...high, backup: medium };
  for (const { decisions: [d] } of await both(input)) assert.equal(d.action, "retain");
  input.packet.constraints = [{ id: "edit", owner }];
  input.packet.models = [models[0]];
  for (const choice of [regular, { ...medium, only: true }]) {
    input.assignments[0] = { id: "edit", role: "engineer", choice, source };
    assert.equal((await pick(input)).action, "retain");
  }
});

const codexCatalog = (...rows) => JSON.parse(execFileSync(process.execPath,
  [join(plugin, "skills/orchestrate/scripts/catalog.mjs"), "codex"], { input: JSON.stringify({ models: rows }) })).models;
const listing = (slug, extra = {}) => ({ slug, visibility: "list",
  supported_reasoning_levels: [{ effort: "medium" }, { effort: "high" }], ...extra });

test("a contradictory qualified listing survives native alias suppression for owners and initial assignments", async () => {
  const input = spec();
  const bare = listing("claude-opus-5-6"), disputed = listing(opus, { provider: "another" });
  for (const rows of [[bare, disputed], [disputed, bare]]) {
    input.packet.models = codexCatalog(listing(astra), ...rows);
    for (const providers of [undefined, ["openai", "anthropic"]]) {
      input.packet.access[0].providers = providers;
      input.packet.constraints = [{ id: "edit", owner: { worker: "active", model: opus, provider: "anthropic", effort: "medium" } }];
      input.assignments[0] = { id: "edit", role: "engineer" };
      assert.equal((await pick(input)).action, "blocked");
      input.packet.constraints = [];
      for (const model of [opus, "opus"]) {
        input.assignments[0] = { id: "edit", role: "engineer", source: instruction, choice: { ...pair, model } };
        for (const result of await both(input)) assert.equal(result.decisions[0].action, "blocked");
      }
    }
  }
});

test("consistently disabled native deployments allow one eligible backup but cannot start, including duplicates", async () => {
  const input = spec();
  const disabled = listing(opus, { multi_agent_version: "disabled" });
  const active = listing(opus);
  input.packet.access[0].providers = ["openai", "anthropic"];
  for (const rows of [[disabled], [disabled, disabled], [listing(opus, { disabled: true })],
    [{ ...disabled, supported_reasoning_levels: undefined }]]) {
    input.packet.models = codexCatalog(listing(astra), ...rows);
    input.assignments[0] = { id: "edit", role: "engineer", source: instruction, choice: pair };
    for (const { decisions: [d], assignments: [a] } of await both(input)) {
      assert.deepEqual([d.model, d.effort, a.fallback], [astra, "high", "unavailable"]);
    }
    input.assignments[0].choice = { ...medium, only: true };
    assert.equal((await pick(input)).action, "blocked");
  }
  input.assignments[0].choice = pair;
  for (const rows of [[active, disabled], [disabled, active], [disabled, { ...disabled, provider: "another" }]]) {
    input.packet.models = codexCatalog(listing(astra), ...rows);
    assert.equal((await pick(input)).action, "blocked");
  }
});

test("a disabled exact deployment still identifies the grant and contradicts a stale owner", async () => {
  const model = "example/next", provider = "example";
  const input = spec();
  for (const flag of [{ disabled: true }, { enabled: false }, { multi_agent_version: "disabled" }]) {
    const row = listing(model, { provider, ...flag });
    input.packet.models = codexCatalog(listing(astra), row);
    input.packet.access[0].providers = [provider, "openai"];
    input.packet.constraints = [];
    input.assignments[0] = { id: "edit", role: "engineer", source: instruction, choice: { model, backup: high } };
    for (const { decisions: [d], assignments: [a] } of await both(input)) {
      assert.deepEqual([d.model, d.effort, a.fallback], [astra, "high", "unavailable"]);
    }
    input.packet.access[0].providers = ["openai"];
    assert.equal((await pick(input)).action, "blocked");
    delete input.packet.access[0].providers;
    input.assignments[0] = { id: "edit", role: "engineer" };
    const owner = { worker: "active", model, provider: "other", effort: "medium" };
    input.packet.constraints = [{ id: "edit", owner }];
    for (const { decisions: [d] } of await both(input)) assert.equal(d.action, "blocked");
    owner.provider = provider;
    assert.equal((await pick(input)).action, "retain");
    input.packet.constraints = [];
    input.packet.models = codexCatalog(row);
    assert.equal((await pick(input)).action, "blocked");
  }
});

test("a model-only one-off does not require an unstated provider on the running owner", async () => {
  const input = spec();
  const owner = { worker: "active", model: opus, effort: "medium" };
  input.packet.constraints = [{ id: "edit", owner }];
  const assignment = { source: instruction, choice: { model: opus, only: true } };
  const options = { ...isolated(), now: 500, resolveChoice: facts => ({ ...facts, assignment,
    origin: "user", revoked: false, expiresAt: 501 }) };
  async function check(action) {
    Object.assign(input.assignments[0], assignment);
    for (const { decisions: [d] } of await both(input, options)) assert.deepEqual([d.action, d.verification], [action, "verified"]);
  }
  for (const inventory of [[], [models[1]]]) {
    input.packet.models = inventory;
    for (const model of [opus, "opus"]) {
      assignment.choice = { model, only: true };
      await check("retain");
      input.packet.access[0].providers = ["anthropic"];
      await check("blocked");
      delete input.packet.access[0].providers;
      assignment.choice.provider = "anthropic";
      await check("blocked");
    }
  }
  assignment.choice = { model: opus, only: true };
  owner.provider = "other";
  await check("blocked");
});

const other = "other/unpinned";
const wide = () => {
  const input = spec();
  input.packet.models = [...models, { slug: other, provider: "other", enabled: true, levels: ["medium", "high"] }];
  input.packet.access[0].providers = ["openai", "anthropic", "antigravity-acp", "other"];
  return input;
};

test("resubmitting the same task cannot replace a saved or template setting", async t => {
  const { team, project } = checkout(t);
  const cli = spec();
  assert.deepEqual([(await team(cli, "select")).decisions[0].model], [opus]);
  // The same tests-only task came back with an unrequested stronger engineer.
  cli.packet.tasks[0].outputs = ["tests"];
  cli.initiative = { roles: { engineer: high } };
  assert.equal((await team(cli, "select")).decisions[0].reason, "missing-choice-source");
  const shown = (await team(cli)).decisions[0];
  assert.deepEqual([shown.model, shown.selectionHold, shown.args], [astra, "choice-unverified", undefined]);
  cli.assignments[0].source = instruction;
  for (const change of [{}, { only: true }, { backup: medium }, { backup: null }]) {
    cli.initiative.roles.engineer = { ...high, ...change };
    assert.equal((await team(cli, "select")).decisions[0].reason, "choice-unverified", JSON.stringify(change));
  }
  delete cli.initiative;
  await project("update", { revision: "absent", models, patch: { roles: { engineer: { model: "auto" } } } });
  cli.assignments[0].choice = high;
  const { decisions: [held] } = await team(cli, "select");
  assert.deepEqual([held.reason, held.args], ["choice-unverified", undefined]);
  delete cli.assignments[0].choice;
  delete cli.assignments[0].source;
  assert.equal((await team(cli, "select")).decisions[0].action, "assign");
  // A saved model from any provider survives a grant that drops only that provider.
  const zai = [...models, { slug: "zai/glm-5.4", provider: "zai", enabled: true, levels: ["medium", "high"] }];
  let { revision } = await project("show");
  ({ revision } = await project("update", { revision, models: zai, patch: { roles: { engineer: { model: "zai/glm-5.4", effort: "high" } } } }));
  cli.packet.models = zai;
  assert.equal((await team(cli, "select")).decisions[0].model, "zai/glm-5.4");
  cli.packet.access[0].providers = ["openai", "anthropic", "antigravity-acp"];
  assert.equal((await team(cli, "select")).decisions[0].reason, "access-unverified");
  delete cli.packet.access[0].providers;
  // A saved requirement cannot be loosened for one task either.
  await project("update", { revision, models, patch: { roles: { engineer: { ...medium, only: true } } } });
  cli.assignments[0].source = instruction;
  for (const choice of [{ only: false }, { model: "auto" }, high]) {
    cli.assignments[0].choice = choice;
    assert.equal((await team(cli, "select")).decisions[0].reason, "choice-unverified");
  }
});

test("restating the current setting needs no proof, with or without a host", async () => {
  const input = spec();
  for (const choice of [medium, { model: "opus" }, { ...medium, provider: "anthropic" }]) {
    input.assignments[0] = { id: "edit", role: "engineer", choice };
    assert.equal((await pick(input, isolated())).model, opus);
    input.initiative = { roles: { engineer: choice } };
    assert.equal((await pick(input, isolated())).model, opus);
    input.assignments[0].source = instruction;
    delete input.initiative;
    for (const options of [isolated(), trusted(input)]) assert.equal((await pick(input, options)).model, opus);
  }
});

test("a narrowed provider list cannot quietly replace the model the task would get", async () => {
  // Saved Opus, template Opus and a saved model from an unlisted family all count.
  const input = wide();
  assert.equal((await pick(input)).model, opus);
  input.packet.access[0].providers = ["openai"];
  let [shown, held] = (await both(input)).map(r => r.decisions[0]);
  assert.deepEqual([shown.model, shown.selectionHold, shown.args], [astra, "access-unverified", undefined]);
  assert.deepEqual([held.reason, held.args], ["access-unverified", undefined]);
  // An open choice is held whenever its winner was removed, whichever provider that is.
  input.initiative = { roles: { engineer: { model: "auto" } } };
  input.assignments[0].source = instruction;
  const all = wide().packet.access[0].providers;
  const winners = new Set();
  for (let i = 0; i < 24; i++) {
    input.packet.batch = "b" + i;
    input.packet.access[0].providers = all;
    const { model } = await pick(input);
    const { provider } = input.packet.models.find(m => m.slug === model);
    winners.add(provider);
    input.packet.access[0].providers = all.filter(p => p !== provider);
    const calls = [], base = authority(input);
    const options = { ...isolated(), resolveChoice: facts => { calls.push(facts.id); return base(facts); } };
    assert.equal((await pick(input, options)).reason, "access-unverified");
    assert.deepEqual(calls, ["edit"]);
    // Removing a provider that would not have won leaves the choice alone.
    input.packet.access[0].providers = [provider];
    assert.equal((await pick(input)).model, model);
  }
  assert.ok(winners.has("other") && winners.size > 1);
});

test("separately approved routes outside the grant never hold ordinary work", async () => {
  const input = spec();
  const routes = [["near-private/deepseek", "near-private"], ["near-private/deepseek-flash", "nearai"], ["nearai/kimi", "nearai"],
    ["near/qwen", "near"], ["google-ai-plan/gemini", "google-ai-plan"]];
  const separate = routes.map(([model, provider]) => ({ model, provider, levels: ["low", "medium", "high"] }));
  input.packet.models = [...models.map(({ slug, provider, levels }) => ({ model: slug, provider, levels })), ...separate];
  input.packet.access[0].providers = ["openai", "anthropic", "antigravity-acp"];
  input.initiative = { roles: { engineer: { model: "auto" } } };
  input.assignments[0].source = instruction;
  for (let i = 0; i < 24; i++) {
    input.packet.batch = "b" + i;
    const { action, model } = await pick(input);
    assert.equal(action, "assign");
    assert.ok(models.some(m => m.slug === model), model);
    // Another scope's approval of these routes says nothing about this task.
    input.packet.access.push({ scope: "different", data: ["public"], tools: [], providers: [...new Set(routes.map(([, provider]) => provider))] });
    assert.equal((await pick(input)).model, model);
    // Ordinary providers dropped from this scope still hold it.
    const { providers } = input.packet.access[0];
    const chosen = models.find(m => m.slug === model).provider;
    input.packet.access[0].providers = providers.filter(p => p !== chosen);
    assert.equal((await pick(input)).reason, "access-unverified");
    input.packet.access[0].providers = providers;
    input.packet.access.pop();
  }
});

test("host proof of a provider list must match the actual grant and never widens it", async () => {
  const input = wide();
  input.packet.access[0].providers = ["openai"];
  const proof = providers => ({ ...isolated(), resolveChoice: facts => ({ ...facts, providers, origin: "policy",
    revoked: false, expiresAt: Number.MAX_SAFE_INTEGER }) });
  const allowed = await pick(input, proof(["openai"]));
  assert.deepEqual([allowed.model, allowed.verification], [astra, "verified"]);
  for (const providers of [["anthropic"], ["openai", "anthropic"], undefined]) {
    assert.equal((await pick(input, proof(providers))).action, "blocked");
  }
  // A proven restriction missing from a wider request is a real rule that was dropped.
  for (const actual of [["anthropic"], ["openai", "anthropic"], undefined]) {
    input.packet.access[0].providers = actual;
    assert.equal((await pick(input, proof(["openai"]))).reason, "access-unverified");
  }
  // A claimed provider cannot resolve the narrower grant.
  input.packet.access[0].providers = ["openai"];
  input.packet.constraints = [{ id: "edit", source: { id: "edit", ref: "user" }, pin: { provider: "openai" } }];
  assert.equal((await pick(input, isolated())).reason, "access-unverified");
});

test("no caller option can turn the comparison pass into a dispatch beyond the grant", async () => {
  const input = spec();
  input.packet.models = models.slice(0, 2);
  for (const providers of [["openai"], ["antigravity-acp"]]) {
    input.packet.access[0].providers = providers;
    const packet = () => expandSelect(structuredClone(input.packet));
    for (let i = 0; i < 12; i++) {
      input.packet.batch = "b" + i;
      for (const flags of [{ ranking: true }, { hidden: new Set() }, { ranking: true, hidden: new Set(), preview: true }]) {
        const options = { ...isolated(), ...flags };
        for (const { decisions: [d] } of [selectBatch(packet(), options), await route(packet(), "select", options),
          await dispatch(input, options)]) {
          assert.ok(!d.args || providers.includes(models.find(m => m.slug === d.args.model).provider), JSON.stringify(d));
          if (d.model && !d.selectionHold) assert.ok(providers.includes(models.find(m => m.slug === d.model).provider));
        }
        assert.equal((await dispatch(input, options)).decisions[0].reason,
          "access-unverified");
      }
    }
  }
});

test("a role keeps its model at the effort harder work needs", async () => {
  const input = spec();
  input.packet.tasks[0].outputs = ["architecture", "code", "tests"];
  const result = await pick(input, isolated());
  assert.deepEqual([result.model, result.effort], [opus, "high"]);
  for (const outputs of [["finding"], ["acceptance"], ["recommendation"], ["plan"], ["video-processing"]]) {
    input.packet.tasks[0].outputs = outputs;
    input.packet.models = models.slice(1, 2);
    const only = await pick(input, isolated());
    assert.deepEqual([only.action, only.model], ["assign", opus], outputs[0]);
  }
});

test("a narrowed review holds its unfinished input before that work starts", async () => {
  const input = spec(), { packet } = input;
  packet.models = models.slice(0, 2);
  packet.access[0].providers = ["anthropic"];
  packet.tasks.push({ id: "check", outputs: ["finding"], dependencies: ["edit"] });
  input.assignments.push({ id: "check", role: "review" });
  const reasons = async () => (await dispatch(input, isolated())).decisions
    .map(d => [d.ids[0], d.action, d.reason]).sort();
  assert.deepEqual(await reasons(), [["check", "blocked", "access-unverified"], ["edit", "blocked", "required-check-unavailable"]]);
  packet.results = [{ id: "edit", check: "suite", status: "passed" }];
  assert.deepEqual(await reasons(), [["check", "blocked", "access-unverified"], ["edit", "reuse", "checks-passed"]]);
  // With its own provider allowed, the waiting review leaves the edit alone.
  delete packet.results;
  packet.access[0].providers = ["anthropic", "openai"];
  assert.deepEqual(await reasons(), [["check", "defer", "dependency"], ["edit", "assign", "implementation"]]);
});

test("a role keeps its model when only the harder effort is listed", async () => {
  const input = spec();
  input.packet.tasks[0].outputs = ["architecture"];
  for (const levels of [["high"], ["medium", "high"]]) {
    input.packet.models = [models[0], { ...models[1], levels }];
    const d = await pick(input, isolated());
    assert.deepEqual([d.model, d.effort], [opus, "high"], levels.join());
  }
  // An exact Medium requirement still cannot be raised.
  input.packet.models = [models[0], { ...models[1], levels: ["high"] }];
  input.assignments[0] = { id: "edit", role: "engineer", source: instruction, choice: { ...medium, only: true } };
  assert.equal((await pick(input)).action, "blocked");
});

test("a preview reports provider proof separately from assignment proof", async () => {
  const input = spec();
  input.packet.models = models.slice(0, 2);
  input.packet.access[0].providers = ["anthropic"];
  input.assignments[0] = { id: "edit", role: "engineer", source: instruction, choice: high };
  const [shown, held] = (await both(input)).map(r => r.decisions[0]);
  assert.deepEqual([shown.model, shown.selectionHold, held.reason], [opus, "access-unverified", "access-unverified"]);
  const base = authority(input);
  const options = { ...isolated(), resolveChoice: facts => ({ ...base(facts), providers: ["anthropic"] }) };
  for (const { decisions: [d] } of await both(input, options)) {
    assert.deepEqual([d.model, d.verification, d.selectionHold], [opus, "verified", undefined]);
  }
});

test("saved exact choices compare by deployment, and repeating one needs no proof", async t => {
  const { team, project } = checkout(t);
  const short = "claude-opus-5-6";
  const listed = [...models, { ...models[1], slug: short }].map(({ slug, ...row }) => ({ model: slug, provider: row.provider, levels: row.levels }));
  const input = spec();
  input.packet.models = listed;
  const save = async engineer => project("update", { revision: (await project("show")).revision, models: listed, patch: { roles: { engineer } } });
  const run = async () => (await team(input, "select")).decisions[0];
  await save({ model: opus, only: true });
  assert.equal((await run()).model, opus);
  input.initiative = { roles: { engineer: { model: short } } };
  assert.equal((await run()).reason, "missing-choice-source");
  delete input.initiative;
  input.assignments[0].choice = { model: opus, only: true };
  assert.equal((await run()).model, opus);
  // Backups are compared by deployment too.
  await save({ ...high, only: false, backup: { model: opus, effort: "medium" } });
  input.assignments[0].choice = { backup: { model: opus, effort: "medium" } };
  assert.equal((await run()).model, astra);
  input.assignments[0].choice = { backup: { model: short, effort: "medium" } };
  assert.equal((await run()).reason, "missing-choice-source");
  // A friendly name restates the exact ID only when the listing has one match.
  input.packet.models = models;
  input.assignments[0].choice = { backup: { model: "opus", effort: "medium" } };
  assert.equal((await run()).model, astra);
});
