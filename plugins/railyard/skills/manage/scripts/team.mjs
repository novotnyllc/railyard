// A Manage conversation owns the claim, checkpoint and any real launch.
import { readFileSync } from "node:fs";
import { repoConfig } from "../../../hooks/repo-config.js";
import { teamConfig } from "../../config/scripts/team-config.mjs";
import { capabilityRows, t3Request } from "../../orchestrate/scripts/t3.mjs";
import { discover } from "../../orchestrate/scripts/bindings.mjs";
import { managedDispatch } from "../../orchestrate/scripts/managed-worker.mjs";
import { opaque } from "../../orchestrate/scripts/recovery.mjs";
import { bundledNeon, route, withoutClaimedModels } from "../../orchestrate/scripts/route.mjs";
import { expandSelect } from "../../orchestrate/scripts/select-packet.mjs";
import { fields, inventory, layered, primaryAllowed, resolveChoice, roles, sameSetting, settingFor, validRole, validateTeam } from "./preferences.mjs";

// Security advises on requirements and evidence. Assessment is a separate fresh pass.
const evidence = ["fact", "limit", "comparison", "diagnosis"];
const advice = ["design", "architecture", "plan", "substantial-plan", "recommendation", ...evidence];

export function evidenceOnly(task, defaults) {
  const effects = task?.effects ?? defaults?.effects;
  return effects?.length === 0 && Array.isArray(task?.outputs) && task.outputs.every(o => evidence.includes(o));
}

function describe(role, rows, layers, owner) {
  const choice = layered(role, ...layers);
  const primary = resolveChoice(choice, rows);
  const selection = choice.only ? "only" : choice.backup ? "ordered-pair" :
    choice.backup === null ? "no-backup" : "preference";
  return { role, ...primary, selection,
    backup: choice.backup ? resolveChoice(choice.backup, rows) : null,
    sources: choice.sources, coverage: choice.cover, owner: owner ?? null };
}

function modes(layers, rule, execution) {
  const policy = Object.assign({}, ...layers.map(layer => layer?.modes));
  const persistent = policy.persistent ?? "allow", ultracode = policy.ultracode ?? "exclude";
  const requested = rule.pin?.effort === "persistent";
  const hold = ultracode === "required" ? "ultracode-unverified" :
    (requested || rule.owner?.effort === "persistent") && persistent === "exclude" ? "persistent-excluded" :
    !requested && persistent === "required" ? "persistent-preflight" : undefined;
  return { persistent, ultracode, hold, owner: rule.owner?.worker ?? null,
    deadline: execution?.brief?.deadline ?? null, limits: execution?.brief?.limits ?? null,
    persistentStatus: persistent === "exclude" ? "excluded" : "requires-owner-preflight",
    ultracodeStatus: ultracode === "exclude" ? "excluded" : "disabled-unverified-launcher" };
}

// A backup narrows the first selection. Never retry a launch, change an owner,
// replace a hard instruction or infer that a restriction is an outage.
function preference(row, rule, grant, rows, mandatory) {
  if (row.modes.hold) return { hold: row.modes.hold };
  if (rule.owner && !mandatory) return;
  const required = row.selection !== "preference";
  const restrictions = [rule.pin, rule.history].filter(Boolean);
  if (!required && restrictions.length) return;
  const fits = setting => setting && restrictions.every(limit =>
    ["model", "provider", "effort"].every(key => !limit[key] || !setting[key] || limit[key] === setting[key]));
  const primary = settingFor(row, rule.owner);
  const alternative = row.selection === "ordered-pair" && !rule.attempts?.length && settingFor(row.backup, rule.owner);
  const backup = fits(alternative) && alternative;
  if (!required && row.status === "unsupported-effort" && row.requested.model !== "auto") {
    // The listing lacks this effort. Harder work can still raise it on the same model.
    const { model, provider, effort } = row.requested;
    const { effective } = resolveChoice({ model, provider }, rows);
    return effective && { ...effective, effort, required };
  }
  if (row.status === "automatic" && !primary.provider && !primary.effort) return;
  if (fits(primary)) return { ...primary, required, backup };
  if (!required) return;
  if (backup && primaryAllowed(row, grant?.providers, rows)) {
    return { ...backup, required: true, fallback: row.effective ? "constraint" : row.status };
  }
  if (rule.owner) return { hold: "checkpoint-owner" };
  return { hold: restrictions.length ? "conflicting-choice" : "required-" + row.status };
}

export async function runTeam(input, command = "preview", options = {}) {
  if (!fields(input, ["models", "leadModels", "initiative", "lead", "assignments", "packet", "nonGit"]) ||
      !["preview", "select", "dispatch"].includes(command)) throw Error("invalid-request");
  if (repoConfig().off) return { action: "blocked", reason: "repository-off" };
  if (command === "dispatch") {
    const packet = expandSelect(input.packet);
    if (packet.action) return packet;
    // Resolve saved roles and backups against the same inventory the router will see.
    return managedDispatch(packet, options, (packet, command, options) => runTeam({ ...input, packet }, command, options));
  }
  const { initiative = {}, lead, nonGit, assignments = [] } = input;
  if (![undefined, true, false].includes(nonGit) || !Array.isArray(assignments)) throw Error("invalid-request");
  if (lead !== undefined && (!fields(lead, ["model", "effort", "provider"]) || !lead.model ||
      Object.values(lead).some(value => typeof value !== "string" || !value.trim()))) {
    return { action: "blocked", reason: "invalid-lead", hint: "Use lead.model and optional lead.provider and lead.effort strings." };
  }
  validateTeam(initiative);
  const { team, revision } = nonGit === true ? { team: {} } : teamConfig(process.cwd());
  const layers = [team, initiative];
  const expanded = input.packet && expandSelect(input.packet);
  if (expanded?.action) return expanded;
  // Drop unverified claims before they can displace a saved or template setting.
  const packet = expanded && withoutClaimedModels(expanded, { ...options, preview: command === "preview" });
  if (packet && input.models) throw Error("duplicate-catalog");
  const bound = packet?.host && discover({ ...packet.host, client: packet.client });
  const rows = bound ? bound.routes.concat(bound.disputed).filter(r => !r.hidden && !bundledNeon(r.model))
    : inventory(packet?.models ?? input.models);
  const leadRows = input.leadModels ? inventory(input.leadModels) : rows;
  const names = new Set([...roles, ...Object.keys(team.roles ?? {}), ...Object.keys(initiative.roles ?? {})]);
  const table = [...names].map(role => role === "pm" ? describe(role, leadRows, layers, lead) : describe(role, rows, layers));
  const pm = table[0];
  const summary = { template: initiative.template ?? team.template ?? "small", revision, roles: table,
    scope: nonGit ? "initiative-only" : "clone", modes: modes(layers, {}, packet?.execution) };
  const required = pm.selection !== "preference" || Object.values(pm.sources).some(scope => scope !== "template");
  const match = pm.effective && ["model", "provider", "effort"].every(k => !pm.effective[k] || pm.effective[k] === lead?.[k]);
  const bundled = bundledNeon(lead?.model) || bundledNeon((packet?.host?.t3?.capabilities ?? input.models)?.inheritedModel);
  if (bundled || (required && !match)) {
    const picker = bundled ? resolveChoice({ model: "neon", effort: "high" }, leadRows) : pm;
    return { ...summary, action: "blocked", reason: "lead-selection", picker: picker.effective ??
      (bundled ? { model: "gemini-4-neon", effort: "high" } : picker.requested),
      continuation: "Resume this initiative with the current PM claim and approved scope. Recheck the team before starting work." };
  }
  if (lead?.model) {
    pm.effective = lead;
    pm.status = match ? "current" : "current-unverified";
    for (const row of table) {
      if (row.coverage === "pm") Object.assign(row, { owner: lead, effective: lead, status: pm.status });
    }
  }
  if (!packet) {
    if (command !== "preview" || assignments.length) throw Error("missing-packet");
    return summary;
  }
  const preferences = new Map(), resolved = [];
  const capabilities = packet.host?.t3?.capabilities;
  const deployments = capabilityRows(capabilities);
  if (assignments.length !== packet.tasks.length) throw Error("missing-assignment");
  for (const assignment of assignments) {
    const { id, role, choice = {}, modes: policy = {} } = assignment;
    const task = packet.tasks.find(t => t.id === id);
    if (!task || preferences.has(id) || !fields(assignment, ["id", "role", "choice", "source", "modes"]) ||
        !validRole(role) || role === "pm") throw Error("invalid-assignment");
    const once = { roles: { [role]: choice }, modes: policy };
    validateTeam(once);
    const rule = packet.constraints?.find(c => c.id === id) ?? { id };
    const assessment = role === "security" && (!!rule.review || task.effects?.length > 0 ||
      !Array.isArray(task.outputs) || task.outputs.some(output => !advice.includes(output)));
    if ((role === "review" || assessment) && !rule.review) {
      if (!packet.constraints?.includes(rule)) (packet.constraints ??= []).push(rule);
      rule.review = "independent";
    }
    const scopes = [...layers, once];
    const t3 = packet.host && t3Request(packet.host, id);
    const eligible = !packet.host?.t3 ? rows : rows.filter(r => t3 ? r.transport === "t3" &&
      r.permission === t3.permission && (!t3.providerInstanceId || t3.providerInstanceId === r.providerInstanceId)
      : r.transport !== "t3");
    // Preserve conflicts on permitted deployments before comparing either
    // member of a pair. A different explicit instance isolates its own rows.
    if (t3 && eligible.length) {
      const allowed = eligible[0].grant.providerInstanceIds;
      eligible.push(...deployments.filter(r => r.disputed && allowed.includes(r.providerInstanceId) &&
        (!t3.providerInstanceId || t3.providerInstanceId === r.providerInstanceId)));
    }
    const row = { id, ...describe(role, eligible, scopes, rule.owner?.worker), modes: modes(scopes, rule, packet.execution) };
    if (t3) {
      row.modes.launcher = "t3";
      if (row.modes.persistent !== "exclude") row.modes.persistentStatus = "unsupported-launcher";
      if (rule.pin?.effort === "persistent") row.modes.hold ??= "persistent-preflight";
    }
    // Project and template settings stand until the host proves a change to them.
    const standing = layered(role, team, { template: initiative.template });
    const final = layered(role, ...scopes);
    const strict = s => s.only || s.backup !== undefined;
    const unused = rule.owner || ((rule.pin || rule.history) && !strict(standing) && !strict(final));
    const same = (a, b) => sameSetting(a, b, eligible);
    const differs = !same(standing, final);
    const mandatory = differs && strict(final) && Object.keys(choice).length > 0;
    const changed = differs && !unused;
    // A changed initiative role is part of the choice this task must prove.
    const proven = same(standing, layered(role, ...layers)) ? choice :
      Object.fromEntries(["model", "provider", "effort", "only", "backup"].filter(k => final[k] !== undefined).map(k => [k, final[k]]));
    const claimed = mandatory || (changed && (command === "select" || strict(final) || assignment.source));
    const grant = t3 ? eligible[0]?.grant : packet.access?.find(a => a.scope === task.scope);
    const access = t3 && grant?.provider ? { providers: [grant.provider] } : grant;
    const setting = preference(row, rule, access, eligible, mandatory);
    if (t3 && setting?.fallback === "unavailable") {
      // An omitted or out-of-scope deployment is not a proven outage.
      const full = resolveChoice(row.requested, deployments);
      if (grant?.model || full.status !== "unavailable" || capabilities.providers.some(p => p.omittedModels > 0)) {
        setting.hold = "t3-primary-unconfirmed";
      }
    }
    const automatic = Object.values(row.sources).every(scope => scope === "template");
    const nearEvidence = ["security", "investigation"].includes(role) ? evidenceOnly(task) : undefined;
    preferences.set(id, { setting, role, automatic, isolatedReview: assessment, nearEvidence,
      readOnlyAdvice: role === "security" && !assessment,
      unproven: changed ? "choice-unverified" : undefined,
      stated: !claimed && assignment.source ? { source: assignment.source, choice: proven } : undefined,
      assignment: claimed ? { source: assignment.source, choice: proven } : undefined });
    resolved.push(row);
  }
  const preview = command === "preview";
  const result = await route(packet, "select", { ...options, preferences, preview });
  for (const decision of result.decisions ?? []) {
    for (const row of resolved.filter(r => decision.ids.includes(r.id))) {
      const { setting, assignment } = preferences.get(row.id);
      if (assignment) {
        row.source = opaque(assignment.source?.ref) ? assignment.source.ref : null;
        row.verification = decision.verifications?.[row.id] ?? decision.verification;
      }
      if (decision.action === "assign" && setting?.required && row.backup?.effective?.model === decision.model) {
        row.fallback = setting.fallback ?? (row.effective?.model !== decision.model ? "exhausted" : undefined);
      }
      row.effective = decision.model && { model: decision.model, effort: decision.expectedEffort ?? decision.effort,
        provider: decision.provider ?? rows.find(r => r.model === decision.model)?.provider };
      row.outcome = decision.reason;
    }
  }
  return { ...summary, assignments: resolved, ...result };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await runTeam(JSON.parse(readFileSync(0, "utf8")), process.argv[2])));
  } catch (error) {
    console.log(JSON.stringify({ action: "blocked", reason: /^[a-z-]+$/.test(error.message) ? error.message : "invalid-team-request" }));
    process.exitCode = 1;
  }
}
