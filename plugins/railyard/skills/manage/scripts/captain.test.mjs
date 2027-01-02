import assert from "node:assert/strict";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { astra, neon, opus, capabilities, packet, options, setup } from "../../orchestrate/scripts/test/t3-fixture.mjs";
import { runTeam } from "./team.mjs";

const role = (team, name) => team.roles.find(r => r.role === name);
const lead = { model: astra, provider: "openai", effort: "medium" };
const capabilityRequest = { refresh: true };

test("a project thread can list the current templates before a captain selects one, without a catalog or save", t => {
  const { dir, project, preview, call } = setup(t);
  const other = setup(t);
  const list = () => preview(undefined, "list");
  const empty = list();
  assert.equal(empty.action, "list");
  assert.equal(empty.scope, "clone");
  assert.equal(empty.revision, "absent");
  assert.equal(empty.savedTemplate, null);
  assert.match(empty.templates.small, /PM covering architecture/);
  assert.match(empty.templates.product, /separate leads/);
  const models = capabilities(), lead = { model: astra, provider: "openai", effort: "high" };
  const roles = { "engineer.webhook": { model: "opus", effort: "medium", only: true } };
  const saved = project("update", { revision: empty.revision, models, patch: { template: "product", roles } });
  const before = readFileSync(join(dir, ".git", "config"));
  assert.deepEqual(list(), { ...empty, revision: saved.revision, savedTemplate: "product" });
  assert.deepEqual(other.preview({}, "list"), empty);
  assert.deepEqual(preview({ nonGit: true }, "list"), {
    action: "list", templates: empty.templates, scope: "initiative-only", savedTemplate: null,
  });
  const lookup = template => preview({ models, lead, initiative: { template } }, "captain");
  for (const name of Object.keys(empty.templates)) {
    const result = lookup(name);
    assert.equal(result.action, "preview");
    assert.equal(result.template, name);
    assert.equal(result.revision, saved.revision);
    assert.equal(result.roles.find(r => r.role === "engineer.webhook").selection, "only");
  }
  for (const name of ["unknown", "constructor", ["small", "product"]]) {
    assert.throws(() => lookup(name), error => JSON.parse(error.stdout).reason === "invalid-team");
  }
  assert.throws(() => preview({ packet: packet() }, "list"), error => JSON.parse(error.stdout).reason === "invalid-request");
  assert.deepEqual(readFileSync(join(dir, ".git", "config")), before);
  assert.equal(existsSync(join(dir, "routing")), false);
  const overrides = project("update", { revision: saved.revision, patch: { template: null } });
  assert.deepEqual(list(), { ...empty, revision: overrides.revision });
  assert.notEqual(overrides.revision, "absent");
  call(process.execPath, [join(import.meta.dirname, "../../config/scripts/config.mjs"), "off"]);
  assert.deepEqual(list(), { action: "blocked", reason: "repository-off" });
});

test("a captain's team lookup uses saved roles and exact T3 targets without starting or claiming work", t => {
  const { dir, project, preview } = setup(t);
  const models = capabilities();
  delete models.providers[0].omittedModels;
  const outputs = { engineer: ["code"], architect: ["architecture"], review: ["finding"], "engineer.web": ["tests"] };
  const lookup = initiative => preview({ models, lead, initiative, outputs, capabilityRequest }, "captain");
  const small = lookup();
  assert.equal(small.action, "preview");
  assert.equal(small.template, "small");
  assert.equal(small.modes.launcher, "t3");
  assert.equal(small.modes.persistentStatus, "unsupported-launcher");
  assert.equal(role(small, "pm").target, undefined);
  assert.equal(role(small, "architect").coverage, "pm");
  assert.equal(role(small, "architect").target, undefined);
  assert.deepEqual(role(small, "engineer").target, {
    driverKind: "claudeAgent", providerInstanceId: "vendor", model: opus, options: { effort: "medium", ultracode: false }
  });
  assert.equal(role(preview({ models, lead }), "engineer").target, undefined);
  const patch = { template: "product", roles: {
    "engineer.web": { model: "neon", effort: "high", backup: { model: "astra", effort: "medium" } }
  } };
  const saved = project("update", { revision: "absent", models, patch });
  const product = lookup();
  assert.equal(product.revision, saved.revision);
  assert.equal(role(product, "architect").target.model, astra);
  const web = role(product, "engineer.web");
  assert.deepEqual(web.specialists, ["engineer"]);
  assert.deepEqual(web.target, { driverKind: "antigravity", providerInstanceId: "direct",
    model: neon, options: { thought_level: "high" } });
  assert.equal(web.selection, "ordered-pair");
  assert.deepEqual(web.backup.target.options, { reasoningEffort: "medium" });
  assert.deepEqual(role(product, "review").specialists, ["quality-lead"]);
  assert.deepEqual(role(product, "review").target.options, { reasoningEffort: "high" });
  const override = lookup({ roles: { "engineer.web": { model: astra, effort: "high", only: true } } });
  assert.equal(role(override, "engineer.web").target.model, astra);
  assert.equal(role(override, "engineer.web").backup, null);
  assert.deepEqual(project("show"), saved);
  assert.equal(existsSync(join(dir, ".git", "railyard")), false);
  assert.equal(existsSync(join(dir, "routing")), false);
  assert.doesNotMatch(JSON.stringify(product), /"tool"|"args"|"clientRequestId"|"taskId"|"verified"/);
});

test("captain previews hold ambiguous or unsupported settings and cannot authorize a managed assignment", async () => {
  const lookup = (models, extra) => runTeam({ nonGit: true, lead, models, outputs: { engineer: ["code"] }, ...extra }, "captain");
  const engineer = async c => (await lookup(c)).roles.find(r => r.role === "engineer");
  const duplicate = capabilities();
  duplicate.providers.push({ ...duplicate.providers[1], providerInstanceId: "other" });
  assert.equal((await engineer(duplicate)).target, undefined);
  const mixed = capabilities();
  mixed.providers[0].models.push({ ...mixed.providers[0].models[0], id: "anthropic/" + opus });
  assert.equal((await engineer(mixed)).status, "ambiguous");
  assert.equal((await engineer(mixed)).target, undefined);
  const restricted = capabilities();
  restricted.providers[1].canRunCrossProviderChildTask = false;
  assert.equal((await engineer(restricted)).hold, "t3-instance");
  const pair = { initiative: { roles: { engineer: { model: "opus", backup: { model: astra, effort: "high" } } } } };
  const missing = capabilities();
  missing.providers.splice(1, 1);
  for (const models of [duplicate, mixed, restricted, missing]) {
    const row = (await lookup(models, pair)).roles.find(r => r.role === "engineer");
    assert.equal(row.target, undefined);
    assert.equal(row.backup.target, undefined);
    assert.ok(row.hold || row.status === "ambiguous");
  }
  missing.providers[0].omittedModels = 0;
  const absent = await lookup(missing, { ...pair, capabilityRequest });
  assert.equal(absent.roles.find(r => r.role === "engineer").backup.target.model, astra);
  const conflict = capabilities();
  conflict.inheritedOptions = [{ id: "reasoningEffort", value: "high" }];
  for (const query of [{ models: [] }, { packet: packet() }, { assignments: [{ id: "one", role: "review" }] },
    { models: conflict }, { models: { ...capabilities(), inheritedModel: neon } },
    { lead: { model: astra, provider: "antigravity" } },
    { initiative: { modes: { persistent: "required" } } }, { initiative: { roles: { pm: { model: "neon" } } } }]) {
    const result = await lookup(capabilities(), query);
    assert.equal(result.action, "blocked");
    assert.ok(!result.roles?.some(role => role.target));
  }
});

test("a captain accepts absent T3 options but rejects duplicate or foreign effort controls", async () => {
  const lead = { model: astra, provider: "openai", effort: "high" };
  const lookup = inheritedOptions => runTeam({ nonGit: true, lead, models: { ...capabilities(), inheritedOptions } }, "captain");
  const option = { id: "reasoningEffort", value: "high" };
  assert.equal((await lookup(null)).action, "preview");
  assert.equal((await lookup([option])).action, "preview");
  for (const invalid of [[option, option], [{ id: "effort", value: "high" }], [null], {}]) {
    assert.equal((await lookup(invalid)).reason, "captain-context");
  }
});

test("a filtered primary in a complete T3 catalog cannot unlock a captain's component backup", t => {
  const { project, preview } = setup(t);
  const models = capabilities(), lead = { model: astra, provider: "openai", effort: "high" };
  delete models.providers[0].omittedModels;
  const roles = { "engineer.webhook": { model: "opus", provider: "anthropic", backup: { model: "astra" } },
    review: { model: astra, effort: "high", only: true } };
  const saved = project("update", { revision: "absent", models, patch: { template: "product", roles } });
  models.providers[1].constraints.push("approval-required");
  const product = preview({ models, lead, capabilityRequest, outputs: { "engineer.webhook": ["tests"], review: ["finding"] } }, "captain");
  const engineer = product.roles.find(r => r.role === "engineer.webhook");
  assert.equal(engineer.hold, "t3-primary-unconfirmed");
  assert.equal(engineer.backup.target, undefined);
  const review = product.roles.find(r => r.role === "review");
  assert.equal(review.selection, "only");
  assert.equal(review.target.model, astra);
  assert.deepEqual(review.target.options, { reasoningEffort: "high" });
  for (const name of new Set(product.roles.flatMap(role => role.specialists ?? []))) {
    const source = readFileSync(join(import.meta.dirname, "../../../agents", `railyard-${name}.md`), "utf8");
    assert.ok(source.startsWith(`---\nname: railyard-${name}\n`));
  }
  assert.deepEqual(project("show"), saved);
});

test("team lookup fails closed on redirected or failed config reads and ignores unrelated large values", t => {
  const { dir, env, preview, project, call } = setup(t);
  const models = capabilities();
  const input = { models, lead, outputs: { engineer: ["tests"] } };
  assert.equal(preview({}, "list").revision, "absent");
  project("update", { revision: "absent", patch: { template: "product" }, models });
  call("git", ["config", "railyard.off", join(dir, ".git")]);
  const check = reason => {
    for (const [command, query] of [["list", {}], ["captain", input], ["list", { nonGit: true }]]) {
      assert.deepEqual(preview(query, command), { action: "blocked", reason });
    }
  };
  for (const redirect of ["/dev/null", ""]) {
    env.GIT_CONFIG = redirect;
    check("repository-settings-unavailable");
    assert.throws(() => project("show"), /repository-settings-unavailable/);
  }
  delete env.GIT_CONFIG;
  appendFileSync(join(dir, ".git", "config"), '[railyard]\n\tnotes = ' + "x".repeat(1048576) + '\n');
  check("repository-off");
  call("git", ["config", "--unset", "railyard.off"]);
  const marker = join(dir, ".git", "railyard-off");
  mkdirSync(marker);
  check("repository-settings-unavailable");
  rmSync(marker, { recursive: true });
  writeFileSync(marker, join(dir, ".git"));
  if (process.getuid?.() !== 0) {
    chmodSync(marker, 0);
    check("repository-settings-unavailable");
    chmodSync(marker, 0o600);
  }
  check("repository-off");
  rmSync(marker);
  assert.equal(preview({}, "list").savedTemplate, "product");
  assert.equal(role(preview(input, "captain"), "engineer").target.model, opus);
  assert.equal(setup(t).preview({}, "list").revision, "absent");
  appendFileSync(join(dir, ".git", "config"), '[broken\n');
  check("repository-settings-unavailable");
});

test("PM-covered roles follow the lead picker only, while Product specialists use the worker picker", async () => {
  const full = capabilities(), missing = capabilities();
  missing.providers[0].models = [];
  const roles = { architect: { effort: "high", only: true }, experience: { effort: "high", only: true } };
  const outputs = { architect: ["architecture"], experience: ["recommendation"] };
  const lookup = (models, leadModels, template, settings = roles) => runTeam({ models, leadModels, outputs,
    nonGit: true, lead: { ...lead, effort: "high" }, initiative: { template, roles: settings } }, "captain");
  const covered = await lookup(missing, full, "small", { ...roles, pm: { model: "astra", effort: "high" } });
  const restricted = await lookup(full, missing, "small");
  const specialists = await lookup(full, missing, "product");
  const unavailable = await lookup(missing, full, "product");
  assert.equal(role(covered, "pm").status, "current");
  for (const name of Object.keys(roles)) {
    assert.deepEqual(role(covered, name).owner, { ...lead, effort: "high" });
    assert.equal(role(covered, name).hold, undefined);
    assert.equal(role(restricted, name).hold, "pm-coverage");
    assert.equal(role(restricted, name).owner, null);
    for (const team of [covered, restricted, unavailable]) assert.equal(role(team, name).target, undefined);
    assert.equal(role(specialists, name).target.model, astra);
  }
});

test("Small PM coverage respects sparse restrictions and never creates a PM claim", async () => {
  const models = capabilities();
  for (const name of ["architect", "experience"]) {
    const roles = { [name]: { effort: "high", only: true } };
    const lookup = lead => runTeam({ models, lead, nonGit: true, initiative: { roles } }, "captain");
    const held = role(await lookup(lead), name);
    assert.equal(held.hold, "pm-coverage");
    assert.equal(held.owner, null);
    assert.equal(held.target, undefined);
    const compatible = role(await lookup({ ...lead, effort: "high" }), name);
    assert.equal(compatible.owner.model, astra);
    assert.equal(compatible.effective.effort, "high");
    assert.equal(compatible.hold, undefined);
  }
  const blocked = await runTeam({ models, lead, nonGit: true, initiative: { roles: { pm: { model: "neon" } } } }, "captain");
  assert.equal(blocked.reason, "lead-selection");
  assert.doesNotMatch(blocked.continuation ?? "", /claim/i);
});

test("named captain deliverables match the Manage selector independently of provider defaults", async () => {
  for (const [name, outputs, expected] of [["architect", ["architecture"], "high"], ["designer", ["design"], "high"],
    ["engineering-lead", ["substantial-plan"], "high"], ["review", ["adversarial-finding"], "high"],
    ["review", ["finding"], "medium"], ["engineer.webhook", ["tests"], "medium"],
    ["engineer", ["architecture"], "high"], ["engineer", ["code", "architecture"], "high"],
    ["security", ["architecture"], "high"], ["security", ["finding"], "medium"],
    ["engineer", ["architecture", "finding"], "independent-review"], ["review", ["finding", "repair"], "independent-review"],
    ["review", ["finding", "code"], "independent-review"], ["security", ["code"], "independent-review"],
    ["engineer", ["design", "tests"], "separate-design"], ["engineer", ["publish"], "invalid-request"]]) {
    const initiative = { template: "product", roles: { [name]: { model: "astra", only: true } } };
    for (const value of ["low", "medium", undefined]) {
      const p = packet("main");
      Object.assign(p.host.t3.requests[0], { purpose: "work", isolation: "worktree" });
      const models = p.host.t3.capabilities;
      const option = models.providers[0].models[0].options[0];
      option.values.unshift("low");
      if (value === undefined) delete option.default;
      else option.default = value;
      const input = { nonGit: true, lead, initiative };
      const [task] = p.tasks;
      task.outputs = outputs;
      const source = { id: task.id, ref: "director" };
      const resolveChoice = facts => ({ ...facts, assignment: { source, choice: initiative.roles[name] },
        origin: "user", revoked: false, expiresAt: Number.MAX_SAFE_INTEGER });
      const result = await runTeam({ ...input, packet: p, assignments: [{ id: task.id, role: name, source }] },
        "preview", { ...options, resolveChoice, authorizeT3: () => true });
      const decision = result.decisions?.[0] ?? result;
      const preview = async () => role(await runTeam({ ...input, models, outputs: { [name]: outputs },
        capabilityRequest }, "captain"), name);
      if (decision.action === "blocked") {
        assert.equal(decision.reason, expected);
        const held = await preview();
        assert.equal(held.hold, decision.reason);
        assert.equal(held.target, undefined);
        delete models.providers[0].omittedModels;
        initiative.roles[name] = { model: "astra", backup: { model: "opus" } };
        const pair = await preview();
        assert.equal(pair.hold, decision.reason);
        assert.equal(pair.target, undefined);
        assert.equal(pair.backup.target, undefined);
        continue;
      }
      assert.equal(decision.action, "assign");
      assert.equal(decision.effort, expected, JSON.stringify(decision));
      const { target } = await preview();
      assert.equal(target.model, decision.model);
      assert.equal(target.options.reasoningEffort, decision.effort);
    }
  }
});

test("captain targets require actual work, preserve hard effort and raise soft preferences", async () => {
  const models = capabilities();
  const lookup = (outputs, only = true) => runTeam({ models, lead, nonGit: true, outputs,
    initiative: { roles: { engineer: { model: "astra", effort: "medium", only } } } }, "captain");
  assert.equal(role(await lookup(), "engineer").target, undefined);
  const outputs = { engineer: ["code", "architecture"] };
  const held = role(await lookup(outputs), "engineer");
  assert.equal(held.target, undefined);
  assert.equal(held.hold, "unsupported-effort");
  const raised = role(await lookup(outputs, false), "engineer");
  assert.equal(raised.target.options.reasoningEffort, "high");
  assert.equal(raised.effective.effort, "high");
  assert.equal(raised.requested.effort, "medium");
  for (const invalid of [{ engineer: [] }, { engineer: ["invented"] }, { pm: ["code"] }, { fake: ["code"] }]) {
    await assert.rejects(lookup(invalid), /invalid-outputs/);
  }
});

test("only a proven eligible primary failure permits previewing an ordered backup", async () => {
  const initiative = { roles: { engineer: { model: "opus", effort: "high", backup: { model: "astra" } } } };
  const lookup = async (models, capabilityRequest) => role(await runTeam({ lead, models, capabilityRequest, nonGit: true, initiative,
    outputs: { engineer: ["code"] } }, "captain"), "engineer");
  for (const change of [
    p => { p.models[0].options[0].values = ["medium"]; p.canRunCrossProviderChildTask = false; },
    p => { p.constraints = ["authentication-required"]; p.models = []; },
    p => { p.canRunChildTask = false; p.models = []; },
    p => { p.runtimeModes = ["approval-required"]; p.models = []; },
    p => { delete p.models; },
    p => { p.models = []; p.omittedModels = 1; },
  ]) {
    const models = capabilities();
    delete models.providers[0].omittedModels;
    change(models.providers[1]);
    const row = await lookup(models, capabilityRequest);
    assert.ok(row.hold, String(change));
    assert.equal(row.backup.target, undefined, String(change));
  }
  const eligible = capabilities();
  delete eligible.providers[0].omittedModels;
  const primary = await lookup(eligible);
  assert.equal(primary.target.model, opus);
  assert.equal(primary.backup.target, undefined);
  const restricted = { ...structuredClone(eligible.providers[1]), providerInstanceId: "second", canRunChildTask: false,
    constraints: ["authentication-required"] };
  eligible.providers[1].models[0].options[0].values = ["medium"];
  eligible.providers.push(restricted);
  const incomplete = await lookup(eligible, capabilityRequest);
  assert.equal(incomplete.hold, "t3-primary-unconfirmed");
  assert.equal(incomplete.backup.target, undefined);
  eligible.providers.pop();
  assert.equal((await lookup(eligible, capabilityRequest)).backup.target.model, astra);
  eligible.providers[0].omittedModels = 1;
  assert.equal((await lookup(eligible, capabilityRequest)).backup.target, undefined);
  // T3 search counts only matching models when computing omittedModels.
  delete eligible.providers[0].omittedModels;
  for (const p of eligible.providers) p.models = p.models.filter(m => m.id.includes("astra"));
  for (const request of [undefined, {}, { refresh: false }, { refresh: true, search: "astra" }]) {
    const row = await lookup(eligible, request);
    assert.equal(row.hold, "t3-primary-unconfirmed");
    assert.equal(row.target, undefined);
    assert.equal(row.backup.target, undefined);
  }
  const refreshed = capabilities();
  delete refreshed.providers[0].omittedModels;
  refreshed.providers[1].models = [];
  const confirmed = await lookup(refreshed, { ...capabilityRequest, environmentId: "here" });
  assert.equal(confirmed.backup.target.model, astra);
  assert.equal(confirmed.backup.target.options.reasoningEffort, "medium");
});

test("missing lead effort cannot bypass inherited option validation", async () => {
  const lookup = inheritedOptions => runTeam({ nonGit: true, lead: { model: astra },
    models: { ...capabilities(), inheritedOptions } }, "captain");
  const option = { id: "reasoningEffort", value: "high" };
  const tier = { id: "serviceTier", value: "priority" };
  for (const invalid of [[option, option], [tier, tier], [{ ...option, extra: true }], [{ ...option, id: "effort " }],
    [{ id: "effort", value: "high" }], [null], {},
    [{ id: "thought_level", value: "high" }], [{ ...option, value: "unknown" }], [{ ...option, value: true }]]) {
    assert.equal((await lookup(invalid)).reason, "captain-context");
  }
  for (const valid of [null, undefined, [], [option], [tier]]) {
    assert.equal((await lookup(valid)).action, "preview");
  }
});
