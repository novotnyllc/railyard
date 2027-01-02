// Only the host supplies restrictions and observations. The work describes deliverables.
import { fstatSync, readFileSync } from "node:fs";
import { Socket } from "node:net";
import { json as readJson } from "node:stream/consumers";
import { setTimeout as sleep } from "node:timers/promises";
import { repoConfig } from "../../../hooks/repo-config.js";
import { t3Id, requiresT3 } from "./t3.mjs";
import { preflight } from "./persistent.mjs";
import { bindingFailure, boundAssignment, clientCli, forUnit, discover, verify } from "./bindings.mjs";
import { isDeepStrictEqual } from "node:util";
import { agySource, canonical, opaque, pool, bound, snapshot as aggregateSnapshot, recover } from "./recovery.mjs";
import { managedDispatch } from "./managed-worker.mjs";
import { jobHistory, selectionData } from "./selection-data.mjs";
import { hostEvidence, guardDecision, nativeRestriction, researchOffer, gatewayOffers } from "./adaptive-guards.mjs";
import { handoffFor, validAttempt, unresolved, attempted } from "./adaptive-handoff.mjs";
import { comparisonFacts, qualityRows, frontierRows, groupLoad, heldPath, meetsDeadline, pathEstimate, rankBy, rankChoices, planBatch, pressureShare, retired, siblingStarts, spread, workFit } from "./adaptive-comparison.mjs";
import { forecastQuota } from "./quota-forecast.mjs";
import { agyPool, agyProvider, agyReport, applies, availability, extraWindow } from "./quota.mjs";

const efforts = ["low", "medium", "high", "xhigh", "max"];
const dataClasses = ["public", "private", "regulated"];
const fields = (row, names) => row && typeof row === "object" && !Array.isArray(row) &&
  Object.keys(row).every(name => names.includes(name));
const unique = (values, valid = opaque) => Array.isArray(values) && values.every(valid) && new Set(values).size === values.length;
// Catalog rows with a fixed purpose. Only an exact pin can choose one.
const reserved = ["codex-auto-review", "gpt-reserve"];
const blocked = reason => ({ action: "blocked", reason });

const judge = "gpt-6.3-astra";
const media = ["3d-modeling", "video-processing", "audio-processing"];
// Strongest required role wins. A recommendation cannot be hidden by a lookup.
const roles = [
  ["adversarial", "high", ["adversarial-finding"]],
  ["architecture", "high", ["architecture"]],
  ["planning", "high", ["substantial-plan"]],
  ["review", "high", ["finding"]],
  ["acceptance", "high", ["acceptance"]],
  ["design", "high", ["design", "recommendation"]],
  ["planning", "high", ["plan"]],
  ["brainstorm", "high", ["brainstorm"]],
  ["selection", "high", ["model-choice"]],
  ["implementation", "medium", ["code", ...media]],
  ["repair", "medium", ["repair"]],
  ["tests", "medium", ["tests"]],
  ["documentation", "medium", ["documentation"]],
  ["debug", "medium", ["diagnosis"]],
  ["research", "medium", ["comparison"]],
  ["integration", "low", ["integration", "publish"]],
  ["lookup", "low", ["fact", "limit", "check"]],
];
const outputs = roles.flatMap(([, , names]) => names);
export const validOutputs = values => unique(values, v => outputs.includes(v)) && values.length > 0;
const validEndpoint = (outputs, endpoint) => !outputs.includes("publish") || endpoint === "external";

function validTask(t) {
  return fields(t, ["id", "outputs", "scope", "effects", "resources", "checks", "designCheck", "dependencies", "data", "tools", "endpoint"]) &&
    opaque(t.id) && opaque(t.scope) && validOutputs(t.outputs) &&
    validEndpoint(t.outputs, t.endpoint) &&
    unique(t.checks) && t.checks.length && (t.designCheck === undefined ||
      (t.outputs.includes("design") && t.checks.includes(t.designCheck))) &&
    unique(t.dependencies) && unique(t.effects, v => v === "write") &&
    (t.resources === undefined || unique(t.resources)) && dataClasses.includes(t.data) && unique(t.tools) && ["local", "external"].includes(t.endpoint);
}

function validConstraint(c, boundLaunch, t3) {
  const { pin, owner, history, engine, attempts = [] } = c;
  const setting = s => canonical(s.model) && (s.provider === undefined || opaque(s.provider)) &&
    (efforts.includes(s.effort) || (s === owner && s.model === "gpt-6.3-astra" && s.effort === "persistent"));
  if (![undefined, "independent", "adversarial"].includes(c.review) ||
      (engine !== undefined && !opaque(engine)) || !Array.isArray(attempts)) return false;
  if (pin !== undefined && !(fields(pin, ["model", "provider", "effort", "originalUser", "program", "transport", "latestAstra",
      ...(boundLaunch ? ["account", "tenant", "route"] : [])]) &&
      [null, Object.prototype].includes(Object.getPrototypeOf(pin)) &&
      Object.values(Object.getOwnPropertyDescriptors(pin)).every(d => d.enumerable && Object.hasOwn(d, "value")) &&
      (pin.model === undefined || canonical(pin.model)) && (pin.provider === undefined || opaque(pin.provider)) &&
      (pin.effort === undefined || efforts.includes(pin.effort) || pin.effort === "persistent") &&
      (pin.transport === undefined || pin.transport === "t3" || (boundLaunch && pin.transport === "responses")) &&
      [undefined, true].includes(pin.originalUser))) return false;
  if (boundLaunch) {
    return fields(c, ["id", "source", "pin", "owner", "review", "engine", "attempts"]) &&
      (owner === undefined || (fields(owner, ["worker", "route", "effort", "verified", "switchable"]) &&
        (t3 ? t3Id : opaque)(owner.worker) && opaque(owner.route) && owner.verified === true &&
        [undefined, false, true].includes(owner.switchable) && [...efforts, "persistent"].includes(owner.effort))) &&
      attempts.every(a => fields(a, ["route", "outcome"]) && opaque(a.route) && opaque(a.outcome));
  }
  return fields(c, ["id", "source", "pin", "owner", "history", "engine", "review", "attempts"]) &&
    (owner === undefined || (fields(owner, ["worker", "model", "provider", "effort", "independent", "reserved"]) &&
      [undefined, true].includes(owner.reserved) &&
      opaque(owner.worker) && setting(owner) && [undefined, true].includes(owner.independent))) &&
    (history === undefined || (fields(history, ["model", "provider", "effort"]) && setting(history) && !owner)) &&
    attempts.every(validAttempt);
}

// Resolve by task, never by the claimed settings. Only an independent host
// can establish an exception or detect a requirement omitted from the packet.
function checkChoice(input, task, rule, resolveChoice, now, prepared, { assignment, stated, unproven } = {}, { providers, narrowed, preview }) {
  const { id, scope, outputs } = task;
  const { source, pin, engine, review } = rule;
  const ref = opaque(source?.ref) ? source.ref : undefined;
  const oneOff = assignment?.source;
  const attribution = ref ?? (opaque(oneOff?.ref) ? oneOff.ref : undefined);
  const hold = reason => ({ source: attribution, verification: "unverified", failure: blocked(reason) });
  const claimed = pin !== undefined || engine !== undefined;
  // A preview reports missing proof. Selection holds on it.
  const missing = narrowed ? "access-unverified" : unproven;
  const required = claimed || !!assignment || (!preview && !!missing);
  if (assignment && (!fields(oneOff, ["id", "ref"]) || oneOff.id !== id || !opaque(oneOff.ref))) {
    return hold("missing-choice-source");
  }
  if ((pin?.effort === "persistent" && !prepared) ||
      (input.host && rule.owner?.effort === "persistent" && pin?.effort !== "persistent")) return hold("persistent-preflight");
  if (!input.host && (pin?.program !== undefined || pin?.effort === "persistent" || pin?.transport === "t3")) return hold("missing-binding");
  if (claimed || source !== undefined) {
    if (!fields(source, ["id", "ref"]) || source.id !== id || !ref || !claimed) return hold("missing-choice-source");
    if (pin && pin.transport !== "t3" && !["provider", "model", "effort", "program", "route"].some(k => pin[k] !== undefined)) return hold("invalid-pin");
    if (pin?.latestAstra !== undefined) {
      if (pin.latestAstra !== true || !pin.originalUser || pin.provider !== "openai" ||
          pin.program !== "daybreak_blue" || !pin.model) return hold("invalid-pin");
      // Resolve before checking Blue metadata, effort, launchers or available capacity.
      const models = (input.host.sources ?? []).flatMap(source => source?.complete === true && !source.cache &&
        source.revision === input.host.revision && Array.isArray(source.models) ? source.models
          .filter(row => (row?.provider ?? source.provider) === "openai" && !row?.alias && !row?.nativeAlias)
          .map(row => ({ model: row?.slug ?? row?.model })) : []);
      const latest = models.filter(row => /^gpt-\d+(?:\.\d+)?-astra$/.test(row.model)).sort(strongestBlue)[0];
      if (latest?.model !== pin.model) return hold("latest-astra-unconfirmed");
    }
    if (pin?.originalUser && (!pin.provider || (!pin.model &&
        !(pin.provider === "openai" && pin.program === "daybreak_blue")))) return hold("invalid-pin");
  }
  if (resolveChoice === undefined) {
    if (missing && !preview) return hold(missing);
    // Engine and transport locks alone need no worker override.
    if (pin?.originalUser || pin?.program || pin?.effort === "persistent" ||
        (!preview && (assignment || (pin && !fields(pin, ["transport"]))))) return hold("choice-unverified");
    return { source: attribution, verification: required ? "attributed" : "none", selectionHold: missing };
  }
  const { batch } = input, revision = input.host?.revision;
  let proof;
  try {
    proof = resolveChoice({ batch, revision, id, scope, outputs: [...outputs], review });
  } catch { return hold("choice-unverified"); }
  if (proof === null && !required) return { verification: "none", selectionHold: missing };
  // A proven provider scope must match the actual grant, in either direction.
  const scoped = proof?.providers !== undefined;
  if ((scoped || (narrowed && !preview)) &&
      !isDeepStrictEqual(sorted(proof?.providers), sorted(providers))) return hold("access-unverified");
  // A proven choice that restates the current setting needs no assignment.
  const agreed = !assignment && isDeepStrictEqual(proof?.assignment, stated);
  if (!proof || !(required || proof.providers || (stated && agreed)) ||
      !(agreed || isDeepStrictEqual(proof.assignment, assignment)) ||
      proof.batch !== batch || proof.revision !== revision || proof.id !== id ||
      proof.scope !== scope || proof.review !== review || !isDeepStrictEqual(proof.outputs, outputs) ||
      proof.ref !== ref || proof.engine !== engine || !isDeepStrictEqual(proof.pin, pin && { ...pin }) ||
      !["user", "policy"].includes(proof.origin) || proof.revoked !== false ||
      !Number.isSafeInteger(proof.expiresAt) || proof.expiresAt <= now ||
      (pin?.originalUser && (proof.origin !== "user" || proof.allowRoleOverride !== true))) return hold("choice-unverified");
  return { source: attribution, verification: "verified",
    selectionHold: narrowed && !scoped ? missing : assignment ? undefined : unproven };
}

const sorted = values => Array.isArray(values) ? values.toSorted() : values;

function validAccess(a) {
  return fields(a, ["scope", "data", "tools", "providers", "billing", "budget", "maximum"]) && opaque(a.scope) &&
    [undefined, "included", "metered"].includes(a.billing) &&
    (a.billing === "metered" || (a.budget === undefined && a.maximum === undefined)) &&
    unique(a.data, v => dataClasses.includes(v)) && unique(a.tools) &&
    (a.providers === undefined || unique(a.providers));
}

export const bundledNeon = model => /(?:^|\/)gemini-pro-orchestrator-neon$/i.test(model);

export function catalog(models) {
  const rows = new Map();
  for (const row of models) {
    if (!canonical(row?.model)) continue;
    const valid = fields(row, ["model", "provider", "levels", "default", "hidden", "spawn"]) &&
      [undefined, false].includes(row.spawn) &&
      [undefined, false, true].includes(row.hidden) &&
      (row.provider === undefined || opaque(row.provider)) &&
      unique(row.levels, level => [...efforts, "persistent", "ultra"].includes(level)) &&
      (row.default === undefined || row.levels.includes(row.default));
    const prior = rows.get(row.model);
    rows.set(row.model, valid && (!rows.has(row.model) || isDeepStrictEqual({ hidden: false, ...prior }, { hidden: false, ...row })) ? row : null);
  }
  return rows;
}

function supportedTarget(target, review, levels) {
  if (levels.includes(target)) return target;
  if (target === "low") return "medium";
  return review && target === "medium" ? "high" : target;
}

// Model-specific defaults never unlock the review role or resolve a conflict.
function reviewTarget(pin, adversarial) {
  if (!adversarial && !pin?.program) return "medium";
  const namedFable = pin?.originalUser === true && pin.provider === "anthropic" &&
    ["claude-fable-5-2", "anthropic/claude-fable-5-2"].includes(pin.model);
  return namedFable && (!adversarial || pin.effort === "medium") ? "medium" : "high";
}

function derive(task, constraint, results) {
  const requested = [...task.outputs];
  if (constraint.review) requested.push(constraint.review === "adversarial" ? "adversarial-finding" : "finding");
  const [operation, floor] = roles.find(([, , names]) => names.some(name => requested.includes(name)));
  const review = requested.some(name => name === "finding" || name === "adversarial-finding");
  const conflict = results.find(r => r.conflict)?.conflict;
  const persistent = constraint.pin?.effort === "persistent";
  const floored = persistent || floor === "high";
  // Required judgments keep their own group and capacity. Their model stays open.
  const locked = persistent || (floor === "high" && operation !== "selection");
  const target = persistent ? "persistent" : conflict ? "high" : review ? reviewTarget(constraint.pin, operation === "adversarial") : floor;
  return { task, constraint, operation, target, review, locked, floored,
    conflict, satisfied: results.length === task.checks.length && results.every(r => r.status === "passed") };
}

function preferredEffort(effort, required, target, floor) {
  return !effort || (!required && efforts.indexOf(effort) < efforts.indexOf(target)) ? floor : effort;
}

function mixedDesign(outputs) {
  return outputs.includes("design") && outputs.some(name => ["code", "tests", "repair", "documentation"].includes(name));
}

// A new T3 assignment is local and has no prior design check, owner or launch authority.
export function previewAssignment(outputs, requiresReview) {
  if (!validEndpoint(outputs, "local")) return blocked("invalid-request");
  if (mixedDesign(outputs)) return blocked("separate-design");
  const unit = derive({ outputs, checks: [], effects: [] }, requiresReview ? { review: "independent" } : {}, []);
  if (unit.review && !independent(unit)) return blocked("independent-review");
  return unit;
}

export function previewEffort({ target, review }, levels, effort, required) {
  const wanted = preferredEffort(effort, required, target, supportedTarget(target, review, levels));
  if (levels.includes(wanted) && efforts.indexOf(wanted) >= efforts.indexOf(target)) return wanted;
}

function independent({ task, constraint, isolatedReview }, constraints, tasksById) {
  const { history, owner } = constraint;
  if (history || task.effects.length || task.outputs.some(name => !["finding", "adversarial-finding"].includes(name))) return false;
  if (!owner) return true;
  if (isolatedReview || !owner.independent || constraints.some(c => c.id !== task.id && c.owner?.worker === owner.worker)) return false;
  // Transferring a lane does not erase authorship of the work under review.
  const inputs = prerequisites(task, tasksById);
  return !constraints.some(c => inputs.has(c.id) && tasksById.get(c.id).effects.length &&
    c.attempts?.some(a => a.outcome !== "not-started" && a.worker === owner.worker));
}

// Exact serving contracts only. This predicts effort, never a runtime observation.
function expectedEffort({ provider, model }, effort) {
  if (provider === "Abliterator" && model === "Abliterator/deepseek-v4.1-flash-abliterated") {
    return effort === "xhigh" ? "high" : effort;
  }
  if (provider === "deepseek" && (model === "deepseek-flash" || model === "deepseek-v4-pro")) {
    return ["medium", "xhigh"].includes(effort) ? "high" : effort;
  }
}

const matches = (row, setting) => setting && (!setting.model || setting.model === row.model) &&
  (!setting.provider || setting.provider === row.provider);

function qualify(unit, rows, grant, { aliases, adaptiveMode, now, launcher, snapshot, ranking }) {
  const { task, constraint, locked, review, target } = unit;
  const { owner, history, pin = {}, engine, attempts = [] } = constraint;
  if (!launcher) {
    if (unit.isolatedReview && (task.tools.length || grant?.tools.length)) return blocked("review-isolation");
    if (task.endpoint === "external") return blocked("publication-authority");
    if (engine && engine !== "codex") return blocked("engine-lock");
    if (!grant?.data.includes(task.data) || !task.tools.every(t => grant.tools.includes(t))) return blocked("permission");
  }
  if (target === "persistent" && (review || pin.originalUser)) return blocked("role-conflict");
  // Persistent and Daybreak judgments run on Astra. An open Blue request
  // names no model, so it replaces Astra only for its review.
  const astra = locked && (target === "persistent" || pin.program?.startsWith("daybreak_")) &&
    !(pin.originalUser && (pin.model || review));
  if (astra && ((pin.model && pin.model !== judge) || (pin.provider && pin.provider !== "openai"))) {
    return blocked("role-conflict");
  }

  // Account for an already active specialized checker without routing its continuation.
  const specialized = !launcher && owner?.effort === "persistent";
  if (specialized && (task.effects.length || task.outputs.length !== 1 || unit.operation !== "acceptance")) {
    return blocked("checkpoint-owner");
  }
  // Decide an exact setting here so the reason never depends on the catalog.
  if (!owner && [pin.model, history?.model].some(model => model && retired(model))) return blocked("retired-model");
  const { preference } = unit;
  const primaryFailures = preference?.backup && new Set();
  let candidates = [];
  const exclusions = unit.exclusions = new Set();
  if (unit.tracing) unit.rejected = [];
  function consider(row) {
    const reason = row ? eligible(row) : "conflicting-or-invalid-model";
    if (!reason) return;
    exclusions.add(reason);
    if (primaryFailures && row && matches(row, preference)) primaryFailures.add(reason);
    if (row && unit.rejected) {
      const { model, provider } = row;
      const route = launcher ? row.transport : row.route;
      for (const effort of row.levels ?? [row.effort]) unit.rejected.push([{ model, provider, route, effort }, reason]);
    }
  }
  function eligible(row) {
    const { model, provider } = row;
    const route = launcher ? row.transport : row.route ?? "native";
    if (unit.slot?.model && (model !== unit.slot.model || (row.key ?? null) !== unit.slot.route)) return "reserved-worker";
    if (bundledNeon(model)) return "bundled-neon";
    if (unit.nearEvidence !== undefined && (row.trust === "near" || provider === "near" ||
        provider === "near-private" || /^near(?:-private)?\//.test(model))) {
      if (!launcher || row.trust !== "near" || row.billing !== "metered" ||
          (model.startsWith("near-private/") && provider !== "near-private")) return "transport";
      if (review || !unit.nearEvidence) return "evidence-only";
    }
    if (row.unusable) return row.unusable;
    if (!owner && row.spawn === false) return "unavailable";
    // Automatic choice skips hidden rows unless an open request advertises Blue.
    if (!owner && !history && pin.model !== model &&
        (reserved.includes(model) || (row.hidden && pin.program !== "daybreak_blue"))) return "needs-exact-pin";
    // An absent listing does not invalidate an owner. Contradictory
    // provider identity on a listed deployment requires reconciliation.
    if (launcher) {
      const failure = bindingFailure(unit, row, launcher);
      if (failure) return failure;
    } else if (owner && !specialized && rows.has(model)) {
      const listed = rows.get(model);
      if (!listed || (listed.provider && provider && listed.provider !== provider) ||
          (astra && listed.provider && listed.provider !== "openai")) return "provider-conflict";
    }
    const restriction = route === "native" && nativeRestriction(unit, row);
    if (restriction) return restriction;
    const binding = route === "native" ? aliases.get(model) : undefined;
    if (binding === null || (binding && provider && binding.provider !== provider)) return "provider-conflict";
    if (astra && (model !== judge || (provider && provider !== "openai") ||
        (binding && binding.provider !== "openai"))) return "role";
    if ((pin.model && pin.model !== model) || (pin.provider && pin.provider !== provider)) return "pin";
    if (history && (history.model !== model || (history.provider && history.provider !== provider))) return "history";
    if (!owner && retired(model)) return "retired-model";
    if ((unit.slot && !launcher && optIn(row) && !grant?.providers?.includes(provider)) ||
        (grant?.providers && !grant.providers.includes(provider) && !(ranking && !optIn(row))) ||
        (model.startsWith("google-ai-plan/") && task.data !== "public")) return "data";
    if (!owner && !row.levels.length) return "no-adjustable-effort";
    if (primaryFailures && !launcher && binding && snapshot?.mode(binding) === "exhausted") return "exhausted";
    const mode = launcher && snapshot.mode(row);
    if (launcher && (["exhausted", "unresolved-limit"].includes(mode) ||
        (!row.ocxPool && !owner && !locked && ["reserve", "finish"].includes(mode)))) return mode;
    const direct = route !== "t3" && launcher && owner && target === "low" && task.endpoint === "external" && !pin.effort && owner.switchable !== true;
    // Check an explicit one-off against the current owner before any switch.
    if (unit.ownerChoice && (!matches(row, unit.ownerChoice) ||
        (unit.ownerChoice.effort && unit.ownerChoice.effort !== owner.effort))) return "checkpoint-owner";
    const exact = (direct || !launcher || route === "t3" || unit.ownerChoice ? owner?.effort : undefined) ?? history?.effort ?? pin.effort;
    const supported = launcher && row.mode === "inherit" ? [row.inherited] : row.levels;
    const floor = owner && !launcher ? target : supportedTarget(target, review, supported);
    const wanted = matches(row, preference) ? preference : primaryFailures && matches(row, preference.backup) && preference.backup;
    if (preference?.required && (!wanted || row.cached)) return "required-choice";
    const requested = [exact ?? floor];
    if (wanted?.effort && !exact) requested.unshift(wanted.effort);
    if (adaptiveMode && !unit.floored && !exact) {
      requested.push(...efforts.slice(efforts.indexOf(floor) + 1, efforts.indexOf("xhigh")));
    }
    const seen = new Set();
    let failure = "unsupported-effort";
    for (const effort of requested) {
      // A quota association may constrain a level, never authorize the provider.
      const expected = expectedEffort(binding ?? row, effort);
      const effective = expected ?? effort;
      // Harder work raises a preferred effort to the floor and keeps the preferred model.
      const suggested = !!wanted && (!wanted.effort ||
        (preferredEffort(wanted.effort, preference?.required, target, floor) === effort && effort === effective));
      if ((preference?.required && !suggested) || (pin.effort && (pin.effort !== effort || pin.effort !== effective)) ||
          (unit.ownerChoice && owner.effort !== effective) || (history && history.effort !== effective) ||
          (!specialized && efforts.indexOf(effective) < efforts.indexOf(target)) ||
          ((launcher || !owner) && !row.levels.includes(effort)) || seen.has(effective)) continue;
      if (launcher && owner && owner.effort !== effective && owner.switchable !== true) return "switch-or-handoff";
      if (effort === "persistent" && target !== "persistent" && !specialized) continue;
      if (attempted(attempts, model, effective)) {
        unit.rejected?.push([{ model, provider, effort, route }, "attempted"]);
        failure = "attempted";
        continue;
      }
      const assignment = launcher && boundAssignment(unit, row, effort, effective, mode, launcher, direct);
      if (launcher && !assignment) {
        if (route !== "t3") return "launch-schema";
        failure = "t3-advance-proof";
        continue;
      }
      seen.add(effective);
      candidates.push({ model, provider, effort, expected, route, preferred: row.default === effort,
        suggested, judge: !unit.slot && locked && model === judge, stronger: !exact && effort !== floor && !(suggested && wanted.effort), quotaMode: row.quotaMode,
        ...(launcher && { launcher: row, assignment }) });
    }
    if (!seen.size) return failure;
  }
  for (const row of owner && !launcher ? [owner] : rows.values()) consider(launcher ? forUnit(row, unit, launcher) : row);
  if (!launcher) {
    const offer = researchOffer(unit, grant);
    if (offer) consider(offer);
    for (const row of gatewayOffers(unit, grant, now)) consider(row);
  }
  if (primaryFailures) {
    // An unavailable primary permits one alternative before selection.
    // Conflicting identities, permissions and unresolved limits never do.
    const exhausted = primaryFailures.size === 1 && primaryFailures.has("exhausted") &&
      !candidates.some(c => matches(c, preference));
    candidates = candidates.filter(c => matches(c, exhausted ? preference.backup : preference));
  }
  const launchable = candidates.filter(c => !c.assignment?.handoff).filter((c, i, all) => !c.assignment ||
    i === all.findIndex(o => o.assignment.route === c.assignment.route && o.effort === c.effort));
  if (launchable.length) return { candidates: launchable };
  // A handoff cannot supply access that the session's own launcher lacks.
  if (!candidates.length || exclusions.has("sandbox")) return blocked(launcher ? [...exclusions].sort().join(",") || "missing-capability"
    : owner ? "checkpoint-owner" : [...exclusions].join(",") || "missing-listing");
  return { candidates };
}

const number = value => Number.isFinite(value) && value >= 0;
const money = value => Number.isSafeInteger(value) && value >= 0;
const checker = unit => unit.review || unit.task.outputs.includes("acceptance");
const keyFor = ids => JSON.stringify(ids.toSorted());
const idsOf = group => group.map(unit => unit.task.id);
const modes = ["balanced", "prefer-alternates", "reserve", "finish"];

function groupKey({ task, constraint, preference, boundLaunch, locked, conflict, operation, target, evidence, handoff, routes }) {
  const { pin, history, attempts, engine, owner } = constraint;
  if (boundLaunch || locked || (pin && !owner) || history || attempts?.length || conflict || handoff || evidence.commitment || routes?.cli || routes?.gateway || routes?.refused) return task.id;
  return JSON.stringify([task.scope, task.data, task.tools.toSorted(), task.effects, operation, target, owner ? undefined : engine, preference, owner ? undefined : evidence.job,
    owner?.worker, owner?.model, owner?.provider, owner?.effort]);
}

const qualityBasis = basis => /^(?:parts:)?(?:local|attempt)-v1\b/.exec(basis)?.[0] ?? basis;

// The strongest advertised family comes first, then its highest version.
function strongestBlue(a, b) {
  const [first, second] = [a, b].map(c => {
    const [, major = 0, minor = 0, family] = /^gpt-(\d+)(?:\.(\d+))?(?:-(.+?)(?:-\d+)*)?$/.exec(c.model) ?? [];
    return [["luna", "terra", "sol", "astra"].indexOf(family), Number(major), Number(minor)];
  });
  return second[0] - first[0] || second[1] - first[1] || second[2] - first[2];
}

// Among admitted Blue choices the model order and then the native launch are
// fixed. Price, load and pressure only separate what remains.
function blueFirst(choices, context) {
  const { pin } = choices[0].group[0].constraint;
  if (pin?.program !== "daybreak_blue") return choices;
  const timely = choices.filter(c => meetsDeadline(c, context));
  const admitted = timely.length ? timely : choices;
  const [best] = admitted.toSorted(strongestBlue);
  const models = pin.model ? admitted : admitted.filter(c => strongestBlue(c, best) === 0);
  const native = models.filter(c => c.assignment.binding.transport === "native");
  const kept = native.length ? native : models;
  if (best.trace && kept.length < admitted.length) {
    best.trace.decide = () => models.length < admitted.length ? "daybreak-fit" : "transport";
  }
  return kept;
}

function frontier(choices, context) {
  choices = blueFirst(choices, context);
  const { priority, deadlineSeconds, batch } = context.input;
  // A fixed launcher can require a higher level. Prefer exact fit and compare only known prices.
  if (choices[0].assignment && !choices.some(c => c.suggested)) {
    const fit = Math.min(...choices.map(c => efforts.indexOf(c.effort)));
    choices = choices.filter(c => efforts.indexOf(c.effort) === fit);
  }
  const dimensions = ["pressure", "work", "elapsed", "capability"];
  if (choices.every(c => money(c.costMicros))) dimensions.push("costMicros");
  // A fresh provider report weights pressure without changing the verified hold.
  const real = c => Math.max(c.pressure, c.reported ?? 0);
  const value = (c, k) => k === "pressure" ? (shared ?? real)(c) : c[k];
  const compare = (a, b, k) => k === "capability" ? b[k] - a[k] : value(a, k) - value(b, k);
  // Whole jobs, attempts and each benchmark index have different quality bases.
  const eligible = qualityRows(choices);
  for (const choice of eligible) choice.qualified = eligible.length;
  const fit = workFit(eligible, context);
  const shared = pressureShare(eligible, batch, real, fit.tier);
  // A noncompeting row with no readings cannot erase the active pools' comparable metrics.
  const active = shared ? eligible.filter(c => Number.isFinite(shared(c))) : eligible;
  const measured = active.some(c => c.reported !== undefined);
  const comparable = (a, b, k) => k === "pressure" || k === "costMicros" || a.basis === b.basis ||
    (k !== "work" && a.standard === b.standard);
  const peers = frontierRows(active, dimensions, compare, comparable);
  const metrics = dimensions.filter(k => peers.every(c => number(c[k]) && comparable(c, peers[0], k)));
  const first = priority === "time" ? "elapsed" : priority;
  if (metrics.includes(first)) metrics.unshift(metrics.splice(metrics.indexOf(first), 1)[0]);
  const trace = choices[0]?.trace;
  if (trace) {
    const qualified = new Set(eligible);
    for (const c of choices) if (!qualified.has(c)) trace.exclude(c, "capability");
    // A sole Pareto survivor wins before the priority sort. Report a
    // separating dimension only if it explains every eliminated peer.
    if (peers.length === 1 && eligible.length > 1) {
      const [winner] = peers;
      const factor = dimensions.find(k => eligible.every(c => c === winner ||
        (comparable(winner, c, k) && compare(winner, c, k) < 0)));
      trace.decide = () => factor ?? "dominance";
    }
  }
  const draws = spread(peers, batch, fit, measured);
  return rankBy(peers, [
    ["deadline", deadlineSeconds !== undefined && metrics.includes("elapsed") && (c => Number(!meetsDeadline(c, context)))],
    ...metrics.map(key => [key, c => key === "capability" ? -c[key] : value(c, key)]),
    ["preference", peers.some(c => c.suggested) && (c => -Number(c.suggested))],
    ["effort", c => efforts.indexOf(c.expected ?? c.effort)],
    ["model-fit", fit.tier],
    ["pool-load", groupLoad(peers)],
    ["judgment", fit.judgment],
    draws[0],
    ["transport", choices[0].assignment && (c => Number(c.assignment.binding.transport !== "native"))],
    ["model-load", c => c.modelLoad],
    draws[1],
    ["preferred", c => -Number(c.preferred)],
  ])[0];
}

// A budget or a window belongs to the whole batch, including future required checks.
function charges(input, grant, binding, snapshot, demand, group) {
  const items = [];
  if (grant.billing === "metered") {
    const matches = input.budgets?.filter(b => b?.id === grant.budget);
    const budget = matches?.length === 1 && matches[0];
    if (budget?.exclusive !== true || !opaque(grant.budget) ||
        ![budget.limit, budget.reserved, budget.committed, grant.maximum].every(money) || !grant.maximum) return;
    const owner = group?.[0].constraint.owner;
    const records = budget.reservations ?? [];
    if (!Array.isArray(records) || !records.every(r => money(r?.amount) && unique(r.ids)) ||
        records.reduce((n, r) => n + r.amount, 0) > budget.reserved) return;
    const identity = owner?.route ? binding : owner;
    const carried = identity && records.find(r => r.worker === owner.worker && r.model === identity.model &&
      r.effort === owner.effort && r.provider === identity.provider && keyFor(r.ids) === keyFor(idsOf(group)));
    items.push(["budget:" + grant.budget, Math.max(0, grant.maximum - (carried?.amount ?? 0)),
      budget.limit - budget.reserved - budget.committed]);
  }
  if (binding && snapshot) {
    const windows = snapshot.windows(binding);
    for (const [name, value] of Object.entries(windows)) {
      if (!applies(name, binding.model) || !number(value?.remaining)) continue;
      items.push([pool(binding) + ":" + name, number(demand?.[name]) ? demand[name] : null, value.remaining]);
    }
  }
  return items;
}

function commit(choice, balance) {
  for (const [key, used] of choice.charges) {
    if (used !== null) balance.set(key, (balance.get(key) ?? 0) + used);
  }
}

function estimateGroup(group, { standards, lookup }, settings, integration) {
  const standard = standards.get(keyFor(idsOf(group)));
  if (group.length === 1) {
    const { operation, task } = group[0];
    const check = standard?.check ?? (task.checks.length === 1 ? task.checks[0] : undefined);
    return check && lookup({ ...settings, workload: standard?.workload ?? operation, check });
  }
  if (integration) return standard && lookup({ ...settings, workload: "integration", check: standard.check });
  const whole = standard && lookup({ ...settings, workload: standard.workload, check: standard.check });
  // Use a whole observation or its parts for each window, never both.
  const parts = group.map(unit => estimateGroup([unit], { standards, lookup }, settings));
  const demand = {};
  for (const part of parts) {
    for (const [window, amount] of Object.entries(part?.demand ?? {})) {
      if (number(amount)) demand[window] = (demand[window] ?? 0) + amount;
    }
  }
  if (whole) return { ...whole, demand: { ...demand, ...whole.demand }, parts };
  const estimate = { demand, parts };
  const standardBasis = qualityBasis(parts[0]?.basis);
  if (standardBasis && parts.every(p => qualityBasis(p?.basis) === standardBasis)) {
    const sameUnits = parts.every(p => p.basis === parts[0].basis);
    estimate.basis = "parts:" + (sameUnits ? parts[0].basis : standardBasis);
    if (sameUnits && parts.every(p => number(p.work))) estimate.work = parts.reduce((sum, p) => sum + p.work, 0);
    if (parts.every(p => number(p.elapsed))) estimate.elapsed = parts.reduce((sum, p) => sum + p.elapsed, 0);
    if (parts.every(p => number(p.capability))) {
      const weakest = parts.reduce((a, b) => a.capability <= b.capability ? a : b);
      estimate.capability = weakest.capability;
      estimate.count = weakest.count;
    }
  }
  return estimate;
}

function intersect(group) {
  const key = c => JSON.stringify([c.route, c.provider, c.model, c.effort, c.expected]);
  const peers = group.slice(1).map(u => new Set(u.candidates.map(key)));
  return group[0].candidates.filter(c => peers.every(options => options.has(key(c))));
}

// One comparison per placement attempt. Only the committed choice (or
// final failed fit) reaches the host. Never copy a catalog or quota row.
function decisionTrace(group, aliases) {
  const admitted = new Map(), rejected = new Map();
  const key = c => JSON.stringify([c.route ?? "native", c.provider, c.model, c.effort]);
  function pair({ route = "native", model, provider, effort }) {
    provider ??= route === "native" ? aliases.get(model)?.provider : undefined;
    if (opaque(provider) && efforts.includes(effort) && canonical(model) &&
        !model.includes("..") && !model.includes("//") && !model.includes(":/") && !model.endsWith("/")) {
      return { route, provider, model, effort };
    }
  }
  function exclude(c, reason) {
    admitted.delete(key(c));
    const setting = pair(c);
    if (setting) rejected.set(key(c), { pair: setting, reason });
  }
  for (const unit of group) for (const [c, reason] of unit.rejected ?? []) exclude(c, reason);
  return {
    include(c) { admitted.set(key(c), pair(c)); },
    has(c) { return admitted.has(key(c)); },
    exclude,
    project() {
      const eligible = [...admitted.values()].filter(Boolean);
      const excluded = [...rejected.values()];
      const reasons = new Set(excluded.map(c => c.reason));
      const factor = this.decide?.() ?? (reasons.size === 1 ? excluded[0].reason : "unknown");
      return { eligible, excluded, factor };
    },
  };
}

// The snapshot silently drops a null, stale or invalid window. Compare what the
// host supplied with what survived, so a lost limit never reads as headroom.
const local = new WeakSet();
function completeReading({ input, snapshot, now }, binding, view) {
  const { readings } = input.quota ?? {};
  const rows = Array.isArray(readings) ? readings.filter(r => bound(r) && pool(r) === pool(binding)) : [];
  // Without a reading in this request an earlier dropped window is invisible. A
  // surviving balance cannot replace a newer observation that was incomplete.
  if (!rows.length) return !local.has(snapshot);
  const names = [...new Set(rows.flatMap(r => Object.keys(r.windows ?? {})))].filter(name =>
    (["weekly", "5h", "short"].includes(name) || (extraWindow(name) && !availability(name))) && applies(name, binding.model));
  const meter = name => name.startsWith("meter:");
  const at = (row, name) => row.windows[name]?.observedAt ?? row.observedAt;
  // The OCX projection names its provider. It dates a row by the oldest window
  // and keeps no time for a null one, so a null there stays unresolved.
  const projected = row => row.ocxPool !== undefined && row.windows?.provider !== undefined;
  const usable = (row, name) => {
    const { remaining, reset } = row.windows[name] ?? {}, age = now - at(row, name);
    return number(remaining) && age >= 0 && age < 300 && (reset > now || (reset == null &&
      (extraWindow(name) || (remaining === 100 && row.source === agySource))));
  };
  return names.some(name => !meter(name)) && names.every(name => {
    const seen = rows.filter(r => Object.hasOwn(r.windows ?? {}, name)), latest = Math.max(...seen.map(r => at(r, name)));
    return seen.every(r => usable(r, name) || (at(r, name) < latest && !(projected(r) && r.windows[name] === null))) &&
      (binding.ocxPool === undefined || meter(name) || Object.hasOwn(view.balances, name));
  }) &&
    // It also confirms availability only when every window was readable.
    rows.every(row => !projected(row) ||
      Object.entries(row.windows).some(([name, value]) => availability(name) && value?.remaining === 1));
}

function choicesFor(group, balance, context, integration, mandatory = false, claim) {
  const { input, snapshot, aliases, adaptiveMode, adaptive, now } = context;
  const { grant = {} } = group[0];
  const shortfalls = new Set();
  const candidates = claim ? [claim] : integration ? [integration] : intersect(group);
  const trace = group[0].tracing && !integration && !claim ? decisionTrace(group, aliases) : undefined;
  if (trace) for (const unit of group) unit.trace = trace;
  const choices = [];
  for (const candidate of candidates) {
    const { model, provider, effort, expected, preferred, route } = candidate;
    const binding = candidate.launcher ?? (route === "native" ? aliases.get(model) : undefined);
    trace?.include(candidate);
    if ((!claim && heldPath(group, context, candidate, binding)) ||
        (integration && group.some(u => nativeRestriction(u, candidate)))) {
      trace?.exclude(candidate, "held");
      continue;
    }
    const mode = route === "gateway" ? candidate.quotaMode : binding && snapshot?.mode(binding);
    const poolKey = route === "gateway" ? "pool:gateway:" + agyPool(model)
      : bound(binding) ? "pool:" + pool(binding) : undefined;
    const optional = !mandatory && !integration && !group[0].locked && !group[0].constraint.owner;
    if (!claim && (["exhausted", "unresolved-limit"].includes(mode) || (optional && mode === "finish"))) {
      trace?.exclude(candidate, mode);
      continue;
    }
    const pressure = Math.max(0, modes.indexOf(mode));
    const { reported: report } = context;
    // Only the confirmed association on the reporting gateway reads its family window.
    const family = binding && report && binding.provider === agyProvider && binding.ocxPool === report.ocxPool
      && model.startsWith(agyProvider + "/") ? agyPool(model.slice(agyProvider.length + 1)) : null;
    const reported = family ? report.pools.get(family) : undefined;
    // Every fresh balanced reading counts the same for any provider. The draw
    // applies it only when a peer in that comparison has a reported window.
    const headroom = Math.max(pressure, reported ?? 0) === 0 && (mode === "balanced" || reported === 0);
    // Complete actual windows only. Meter-only or partial pressure keeps strict ordering.
    const view = binding && snapshot?.inspect?.(binding);
    const actual = !!view && !view.incomplete && view.mode === mode && Object.keys(view.balances ?? {}).length > 0 &&
      (!pressure || (reported ?? 0) <= pressure && modes.indexOf(view.meterMode) < pressure);
    const step = route === "native" ? estimateGroup(group, context, {
      harness: input.client, model, effort: expected ?? effort, ...(binding && { pool: binding }),
    }, integration) : undefined;
    const estimate = adaptiveMode && !integration ? pathEstimate(group, context, candidate, binding, step) : step;
    if (candidate.stronger && !integration && !number(estimate?.work) && !number(estimate?.elapsed) &&
        !group.every(u => u.evidence.change === "harder" &&
          efforts.indexOf(effort) === efforts.indexOf(u.target) + 1)) {
      trace?.exclude(candidate, "effort-evidence");
      continue;
    }
    const demand = estimate?.demand;
    // Outstanding obligations constrain admission even when ranking with A.
    const useLedger = adaptiveMode || (Array.isArray(adaptive.forecast) &&
      adaptive.forecast.some(row => row?.commitments?.length));
    const items = charges(input, candidate.launcher ?? grant, binding, useLedger ? undefined : snapshot, demand, integration ? undefined : context.claim ?? group);
    if (!items) {
      trace?.exclude(candidate, "budget");
      continue;
    }
    const project = (estimate, admissionOnly) => {
      const { evidence } = group[0];
      const commitment = group.length === 1 && !integration ? evidence.commitment : undefined;
      // An active owner can pay for a dependent check before the checker
      // reaches the ledger. Require a current binding on this allowance.
      const pendingCheck = deposit => {
        if (!group[0].constraint.owner) return false;
        const row = adaptive.evidence?.find(e => e.commitment === deposit.commitment);
        if (!row) return false;
        const unit = context.units.find(u => u.task.id === row.id);
        // Any eligible model may run the check, so all of them must draw on this allowance.
        if (!checker(unit) || !unit.candidates?.length || !unit.candidates.every(({ model }) => {
          const check = aliases.get(model);
          return check && pool(check) === pool(deposit) && applies(deposit.window, model);
        })) return false;
        const inputs = prerequisites(unit.task, context.tasksById);
        return group.some(u => inputs.has(u.task.id));
      };
      return forecastQuota({ snapshot, binding, demand: estimate?.demand, balance, forecast: adaptive.forecast, now, aliases, pendingCheck,
        deposits: admissionOnly ? undefined : estimate?.deposits, commitment, admissionOnly });
    };
    const forecast = useLedger ? project(estimate, !adaptiveMode) : undefined;
    if (forecast) items.push(...forecast.charges);
    const modelKey = route + ":" + model;
    items.push([modelKey, 1, Infinity]);
    if (poolKey) items.push([poolKey, 1, Infinity]);
    // Required checks and active owners do not count as optional fan-out.
    if (optional && mode === "reserve" && poolKey) items.push(["optional:" + poolKey, 1, 1]);
    const providerKey = opaque(provider) && "provider:" + provider;
    if (providerKey) items.push([providerKey, 1, Infinity]);
    // A rejected active owner still consumes its existing reservation. A
    // debit has no settings and must never enter ranking or execution.
    if (claim) return [{ charges: items }];
    const deficits = items.filter(([key, used, limit]) => {
      const available = limit - (balance.get(key) ?? 0);
      return used === null ? available <= 0 : used > available;
    });
    if (deficits.length || forecast?.blocked) {
      trace?.exclude(candidate, deficits.some(([key]) => key.startsWith("budget:")) ? "budget" : "capacity");
      for (const [key] of deficits) shortfalls.add(key);
      continue;
    }
    const { basis, elapsed, work, capability, count } = estimate ?? {};
    // Confirmed headroom needs complete fresh included readings. A supplied
    // forecast must also resolve without a shortfall, for A as for its shadow.
    let verified = mode === "balanced" && !reported && !!view && !view.incomplete && view.mode === mode &&
      (actual || binding.ocxPool === undefined) && (candidate.launcher ?? grant).billing !== "metered" &&
      completeReading(context, binding, view);
    if (verified && adaptive.forecast !== undefined) {
      const { unknown, blocked, shortfall, pressure } = adaptiveMode ? forecast
        : project(integration ? step : pathEstimate(group, context, candidate, binding, step), false);
      verified = !unknown && !blocked && !shortfall && !pressure;
    }
    choices.push({ model, provider, effort, expected, preferred, pressure, reported, headroom, actual,
      verified, suggested: candidate.suggested, judge: candidate.judge, stronger: candidate.stronger === true,
      charges: items, group, trace,
      assignment: candidate.assignment, costMicros: candidate.launcher?.costMicros,
      binding, route, mandatory, integration: !!integration, demand, recent: estimate?.recent, forecast,
      starts: adaptiveMode && !integration ? siblingStarts(group, context, candidate, binding) : undefined,
      modelLoad: balance.get(modelKey) ?? 0, poolLoad: poolKey && (balance.get(poolKey) ?? 0), poolKey,
      providerLoad: providerKey && (balance.get(providerKey) ?? 0),
      basis, elapsed, work, capability, count, standard: qualityBasis(basis) });
  }
  if (choices.length) return adaptiveMode ? rankChoices(choices, { ...context, balance }) : [frontier(choices, context)];
  if (mandatory) for (const key of shortfalls) balance.set(key, Infinity);
  return [];
}

function selectGroup(...args) {
  return choicesFor(...args)[0];
}

// Ready pieces have no unresolved dependencies. Checks can depend on one another.
function planCost(pieces, integration, checks, slots) {
  const lane = Array(slots).fill(0);
  let work = 0;
  for (const piece of pieces) {
    lane[0] += piece.elapsed;
    lane.sort((a, b) => a - b);
    work += piece.work;
  }
  const ready = lane.at(-1) + (integration?.elapsed ?? 0);
  const finished = new Map(), workers = new Map();
  lane.fill(ready);
  for (const check of checks) {
    const { task, constraint } = check.group[0];
    const worker = constraint.owner?.worker;
    const start = Math.max(lane[0], workers.get(worker) ?? 0,
      ...task.dependencies.map(id => finished.get(id) ?? ready));
    const end = start + check.elapsed;
    lane[0] = end;
    lane.sort((a, b) => a - b);
    finished.set(task.id, end);
    if (worker) workers.set(worker, end);
    work += check.work;
  }
  return { work: work + (integration?.work ?? 0), elapsed: lane.at(-1) };
}

function prerequisites(task, tasksById) {
  const ids = new Set(task.dependencies);
  for (const id of ids) {
    for (const dep of tasksById.get(id).dependencies) ids.add(dep);
  }
  return ids;
}

function split(group, whole, balance, context, checks) {
  const { slots } = context.input;
  if (context.adaptiveMode && (whole.route !== "native" || whole.basis === "path-v1" ||
      group.some(u => u.evidence.context !== "cold" || u.evidence.commitment))) return;
  if (group.length < 2 || !slots || slots < 2 || !whole.basis || !number(whole.work)) return;
  const writes = group.filter(u => u.task.effects.length);
  if (writes.some(u => !u.task.resources?.length) || !unique(writes.flatMap(u => u.task.resources))) return;
  const owner = checks.find(c => {
    const { task, operation, constraint } = c.group[0];
    if (!constraint.owner || c.effort === "persistent") return false;
    if (operation !== "acceptance" || task.data !== group[0].task.data ||
        !group[0].task.tools.every(tool => task.tools.includes(tool))) return false;
    if (writes.length && !c.group[0].prerequisites) return false;
    const dependencies = c.group[0].prerequisites ?? prerequisites(task, context.tasksById);
    return group.every(u => dependencies.has(u.task.id));
  });
  if (!owner || !number(whole.capability)) return;
  const fits = choice => choice?.route === "native" && choice.pressure < 2 &&
    number(choice.capability) && choice.capability >= whole.capability;
  const proposed = new Map(balance);
  const pieces = [];
  for (const unit of group) {
    const part = selectGroup([unit], proposed, context);
    if (!fits(part)) return;
    commit(part, proposed);
    pieces.push(part);
  }
  const integration = selectGroup(group, proposed, context, owner);
  if (!fits(integration)) return;
  const all = [whole, ...pieces, integration, ...checks];
  if (context.adaptiveMode && all.some(c => c.pressure >= 2 || c.forecast?.pressure >= 2)) return;
  if (!all.every(c => c.basis === whole.basis && number(c.work) && number(c.elapsed) &&
      c.charges.every(([, used]) => used !== null))) return;
  const capacity = Math.min(slots, all.length);
  const base = planCost([whole], null, checks, capacity);
  const option = planCost(pieces, integration, checks, capacity);
  if (option.work > base.work || option.elapsed > base.elapsed ||
      (option.work === base.work && option.elapsed === base.elapsed)) return;
  commit(integration, balance);
  return pieces;
}

function decision(choice) {
  const { group, model, effort } = choice;
  if (choice.trace) for (const unit of group) unit.trace = choice.trace;
  const { constraint, target, conflict, operation } = group[0];
  const { owner } = constraint;
  const resolve = group.length === 1 && group[0].advice;
  const recommendation = choice.recommendation ?? (typeof resolve === "function" && resolve([choice]));
  return { ids: idsOf(group), operation, target, model, effort, ...(choice.expected && { expectedEffort: choice.expected }),
    ...(!choice.assignment && choice.route !== "native"
      ? { action: "defer", reason: "host-" + choice.route, route: choice.route }
      : { action: owner ? "retain" : "assign", ...(owner && { worker: owner.worker }),
          reason: owner ? "existing-owner" : constraint.history ? "history" : constraint.pin ? "pin" : conflict ?? choice.adaptiveReason ?? operation }),
    ...(recommendation && { recommendation }),
    qualified: choice.qualified,
    ...((group[0].preference || group[0].slot) && { provider: choice.provider }),
    ...(choice.assignment && { ...choice.assignment,
      reserve: choice.charges.find(([key]) => key.startsWith("budget:"))?.[1] ?? 0 }) };
}

function ownerDebit(group, balance, context) {
  const { constraint } = group[0], { owner } = constraint;
  // Changed effects end the continuation, but the running owner still holds its launch.
  const launcher = context.bindings?.find(r => [[], ["write"]].some(effects =>
    forUnit(r, { ...group[0], task: { id: group[0].task.id, effects } }, context.launcher).key === owner.route));
  if (context.launcher && !launcher) {
    // A missing binding cannot prove which budget is free.
    for (const budget of context.input.budgets ?? []) balance.set("budget:" + budget.id, Infinity);
    return;
  }
  const { model, provider } = launcher ?? owner;
  const { effort } = owner;
  const expected = expectedEffort(context.aliases.get(model) ?? { model, provider }, effort);
  return choicesFor(group, balance, context, undefined, true,
    { model, provider, effort, expected, launcher, route: launcher?.transport ?? "native" })[0];
}

function compare(units, context, writers) {
  const { tasksById, adaptiveMode } = context;
  const balance = new Map(), mandatory = new Map(), unavailable = new Set();
  const groups = new Map(), membership = new Map();
  function add(unit) {
    const key = groupKey(unit);
    if (!groups.has(key)) groups.set(key, []);
    const group = groups.get(key);
    group.push(unit);
    membership.set(unit, group);
  }
  function failCheck(unit) {
    if (!checker(unit)) return;
    for (const id of prerequisites(unit.task, tasksById)) unavailable.add(id);
  }
  // Reserve owners and future checks first. A qualified reviewer waiting for
  // input protects that work. An unavailable one holds only its prerequisites.
  for (const unit of units) {
    if (unit.result) {
      if (unit.result.action !== "reuse") failCheck(unit);
    } else if (unit.constraint.owner || checker(unit)) add(unit);
  }
  // A changed permission, conflicting result or serious defect stops
  // continuation without releasing the owner's already committed resources.
  // Keep full claim IDs for carried reservations even if a member is held.
  const active = Map.groupBy(units.filter(u => u.constraint.owner && !u.constraint.owner.reserved &&
    u.result?.action !== "reuse"), groupKey);
  const required = new Map([...groups, ...active]);
  const ordered = [...required].sort(([, a], [, b]) => Number(!!b[0].constraint.owner) - Number(!!a[0].constraint.owner));
  for (const [key, claim] of ordered) {
    const group = groups.get(key);
    const partial = group?.length !== claim.length;
    const choice = group && selectGroup(group, partial ? new Map(balance) : balance, partial ? { ...context, claim } : context, undefined, true);
    const debit = active.has(key) && (!choice || partial) ? ownerDebit(claim, balance, context) : choice;
    if (debit) commit(debit, balance);
    if (!group) continue;
    mandatory.set(group, choice);
    for (const unit of group) {
      if (!choice || (unit.defer && !["dependency", "specialized-owner"].includes(unit.defer))) failCheck(unit);
    }
  }
  const checks = [...groups.values()].filter(g => checker(g[0])).map(g => mandatory.get(g)).filter(Boolean);
  // Confirmed releases have already given up a worker. Requalify them as
  // normal assignments, then protect the admitted continuations before
  // proposing another release or starting unrelated optional work.
  const successors = new Set();
  for (const unit of units) {
    if (!unit.released || unit.result || membership.has(unit) || unavailable.has(unit.task.id)) continue;
    const { task } = unit;
    const key = groupKey(unit);
    if (task.effects.length && conflicts(writers, unit, key)) {
      unit.result = { action: "defer", reason: "writer-in-scope" };
      continue;
    }
    add(unit);
    const group = membership.get(unit);
    const [choice] = choicesFor(group, balance, { ...context, checks, admit(c) {
      if (meetsDeadline(c, { ...context, checks })) return true;
      c.trace?.exclude(c, "deadline");
      return false;
    } });
    mandatory.set(group, choice);
    if (!choice) continue;
    commit(choice, balance);
    successors.add(task.id);
    if (task.effects.length) writers.push({ key, task });
  }
  // Voluntary changes use the same ledger as optional work. Visit downstream
  // checks first so a checker awaiting release cannot protect a new start.
  for (const group of [...groups.values()].reverse()) {
    if (!mandatory.get(group)) continue;
    for (const unit of group) {
      if (!unit.constraint.owner || unit.defer || !unit.handoff?.comparison || unavailable.has(unit.task.id)) continue;
      if (checker(unit) && successors.size &&
          [...prerequisites(unit.task, tasksById)].some(id => successors.has(id))) continue;
      let replacement;
      const proposal = handoffFor(unit, unit.handoff, {
        ...context,
        eligibleAlternative(other, next) {
          replacement = context.preview(other, next, balance, checks);
          return !!replacement;
        },
      });
      if (proposal?.reason === "checkpoint-release" && replacement) {
        // Keep both the active owner and its proposed successor covered
        // through later previews and optional admissions in this batch.
        commit(replacement, balance);
        unit.defer = proposal.reason;
        failCheck(unit);
      }
    }
  }
  const optional = new Map();
  for (const unit of units) {
    const { task, constraint } = unit;
    if (unit.result || constraint.owner) continue;
    if (unavailable.has(task.id)) {
      unit.result = blocked("required-check-unavailable");
      continue;
    }
    if (membership.has(unit)) continue;
    // Only admitted starts can claim a lane or join an optional group.
    const key = groupKey(unit);
    if (task.effects.length) {
      if (conflicts(writers, unit, key)) {
        unit.result = { action: "defer", reason: "writer-in-scope" };
        continue;
      }
      writers.push({ key, task });
    }
    add(unit);
    optional.set(key, membership.get(unit));
  }
  const planned = adaptiveMode && planBatch(optional.values(), balance, { ...context, checks },
    (group, ledger, admit) => choicesFor(group, ledger, { ...context, checks, admit }));
  const decisions = units.flatMap(unit => {
    if (unit.result) return { ids: [unit.task.id], operation: unit.operation, target: unit.target, ...unit.result };
    const group = membership.get(unit);
    if (unit !== group[0]) return [];
    const held = mandatory.has(group);
    const choice = held ? mandatory.get(group) : planned ? planned.get(group) : selectGroup(group, balance, { ...context, checks });
    if (!choice) {
      const reason = group.length > 1 && !intersect(group).length ? "no-common-setting" : "capacity";
      return { ids: idsOf(group), operation: group[0].operation, target: group[0].target, ...blocked(reason) };
    }
    if (held) {
      // Reserve the whole assignment once, then report readiness for each subset.
      const fallback = !choice.assignment && choice.effort === "persistent" ? "specialized-owner" : undefined;
      // The comparison pass also needs the model reserved for a waiting check.
      const waits = u => context.ranking && !u.constraint.owner && u.defer === "dependency" ? undefined : u.defer ?? fallback;
      return Array.from(Map.groupBy(group, waits), ([reason, units]) =>
        reason ? { ids: idsOf(units), operation: units[0].operation, target: units[0].target,
          action: units[0].guard?.action ?? "defer", reason, qualified: choice.qualified }
          : decision({ ...choice, group: units }));
    }
    const scope = group[0].task.scope;
    const pieces = (!adaptiveMode || optional.size === 1) &&
      split(group, choice, balance, context, checks.filter(c => c.group[0].task.scope === scope));
    const selected = pieces || [choice];
    for (const part of selected) commit(part, balance);
    return selected.map(decision);
  });
  // The user starts these outside the batch, so they claim nothing from it and
  // are offered last, within whatever the real work left.
  for (const unit of units) {
    if (!unit.userOnly) continue;
    const { task } = unit, key = groupKey(unit);
    const [choice] = choicesFor([unit], balance, { ...context, checks }, undefined, checker(unit));
    let offer;
    if (unavailable.has(task.id)) offer = blocked("required-check-unavailable");
    else if (task.effects.length && conflicts(writers, unit, key)) offer = { action: "defer", reason: "writer-in-scope" };
    else if (!choice) offer = blocked("capacity");
    else {
      commit(choice, balance);
      if (task.effects.length) writers.push({ key, task });
      const { model, effort, assignment: { program }, binding: { hidden } } = choice;
      offer = { qualified: choice.qualified, handoff: { model, effort, program, ...(hidden && { hidden }) } };
    }
    Object.assign(decisions.find(d => d.ids[0] === task.id), offer);
  }
  return decisions;
}

function conflicts(writers, { task }, key) {
  return writers.some(w => w.task.scope === task.scope && w.key !== key && !w.prerequisites?.has(task.id) &&
    (!task.resources?.length || !w.task.resources?.length || task.resources.some(r => w.task.resources.includes(r))));
}

// Offline replay only. Live callers use route() for preflight, repository and history checks.
export function selectBatch(input, options = {}) {
  return evaluate(withoutClaimedModels(input, options), options, false);
}

function evaluate(input, { lookup, snapshot, now = Math.floor(Date.now() / 1000), adaptive = {}, observe, trace,
  providerQuota, resolveChoice, preferences, preview, advice, authorizeT3, observeLaunch, slots }, shadow, prepared = false, { hidden, ranking } = {}) {
  const { tasks, models = [], access = [], constraints = [], results = [] } = input;
  const launcher = input.host && { ...input.host, client: input.client, now, authorizeT3, observeLaunch };
  if (!opaque(input.client) || !Object.hasOwn(clientCli, input.client) || !opaque(input.batch) ||
      (input.host !== undefined ? (!fields(input.host, ["revision", "session", "sources", "routes", "grants", "checked", "authorizedSwarm", "t3"]) ||
        !opaque(launcher.revision) || !Array.isArray(launcher.routes) ||
        (launcher.t3 !== undefined && !Array.isArray(launcher.t3?.requests)) || input.models !== undefined || input.access !== undefined ||
        input.quota?.associations !== undefined || adaptive.handoffs?.length || adaptive.forecast?.length || adaptive.routes?.length || (adaptive.mode && adaptive.mode !== "baseline")) : input.client !== "codex") ||
      !fields(input, ["host", "batch", "client", "tasks", "models", "access", "constraints", "results",
        "quota", "budgets", "standards", "versions", "slots", "priority", "deadlineSeconds"]) ||
      !Array.isArray(tasks) || !tasks.length || !tasks.every(validTask) || !unique(tasks.map(t => t.id)) ||
      !Array.isArray(models) || !Array.isArray(access) || !access.every(validAccess) || !unique(access.map(a => a.scope)) ||
      !Array.isArray(constraints) || !Array.isArray(results)) return blocked("invalid-request");
  const tasksById = new Map(tasks.map(t => [t.id, t]));
  const host = hostEvidence(adaptive, tasksById, shadow);
  if (!host || !money(now)) return blocked("invalid-host");
  const standards = new Map(), aliases = new Map();
  if ((input.quota !== undefined && !fields(input.quota, ["associations", "readers", "readings"])) ||
      !Array.isArray(input.budgets ?? []) || ![undefined, "time", "capability", "work"].includes(input.priority) ||
      (input.slots !== undefined && (!money(input.slots) || !input.slots)) ||
      (input.deadlineSeconds !== undefined && !number(input.deadlineSeconds))) return blocked("invalid-request");
  if (input.deadlineSeconds === 0) return blocked("deadline");
  for (const s of Array.isArray(input.standards) ? input.standards : []) {
    if (!fields(s, ["ids", "workload", "check"]) || !opaque(s.workload) || !opaque(s.check) ||
        !unique(s.ids, id => tasksById.has(id)) || !s.ids.length || standards.has(keyFor(s.ids))) continue;
    standards.set(keyFor(s.ids), s);
  }
  for (const a of Array.isArray(input.quota?.associations) ? input.quota.associations : []) {
    if (!canonical(a?.model) || !a.ocxPool || !bound(a)) continue;
    const prior = aliases.get(a.model);
    const { model, provider, allowance, ocxPool } = a;
    aliases.set(model, prior === null || (prior && pool(prior) !== pool(a)) ? null : { model, provider, allowance, ocxPool });
  }
  const rules = new Map();
  for (const c of constraints) {
    if (!tasksById.has(c?.id) || rules.has(c.id) || !validConstraint(c, !!launcher, launcher && requiresT3(launcher, c))) return blocked("invalid-constraint");
    rules.set(c.id, c);
  }
  const observations = new Map(tasks.map(t => [t.id, []]));
  for (const r of results) {
    if (!fields(r, ["id", "check", "status", "conflict"]) || !tasksById.get(r.id)?.checks.includes(r.check) ||
        observations.get(r.id).some(v => v.check === r.check) || !["passed", "failed"].includes(r.status) ||
        (r.conflict !== undefined && (r.status !== "failed" || !["contradiction", "dependency", "reasoning", "semantic"].includes(r.conflict)))) {
      return blocked("invalid-result");
    }
    observations.get(r.id).push(r);
  }

  const pending = new Set([...tasksById.keys()].sort());
  const ordered = [];
  while (pending.size) {
    const ready = [...pending].filter(id => tasksById.get(id).dependencies.every(dep => tasksById.has(dep) && !pending.has(dep)));
    if (!ready.length) return blocked("invalid-dependencies");
    for (const id of ready) {
      pending.delete(id);
      const task = tasksById.get(id), rule = rules.get(id) ?? {};
      const request = preferences?.get(id);
      const providers = access.find(a => a.scope === task.scope)?.providers;
      const choice = ranking ? { verification: "none" } : checkChoice(input, task, rule, resolveChoice, now, prepared,
        request, { providers, narrowed: hidden?.has(id), preview });
      // A rejected claim must never influence role floors, reservations or ranking.
      if (choice.failure) rules.set(id, { ...rule, pin: undefined, engine: undefined, source: undefined });
      // Preferences narrow or rank ordinary options. They confer no exception,
      // replace no live owner and cannot change a prior instruction.
      const requested = request?.setting;
      if (requested?.hold && !choice.failure) choice.failure = blocked(requested.hold);
      const preference = rule.owner || (slots && request?.automatic && !requested?.required) ? undefined : requested;
      const ownerChoice = rule.owner && request?.assignment && requested;
      const unit = { ...derive(task, rules.get(id) ?? {}, observations.get(id)), choice, preference, ownerChoice, slot: slots?.get(id),
        isolatedReview: request?.isolatedReview, readOnlyAdvice: request?.readOnlyAdvice,
        nearEvidence: request?.nearEvidence, ...host.forTask(id) };
      if (advice) unit.advice = advice(unit, standards.get(keyFor([id])), request);
      ordered.push(unit);
    }
  }

  const tracing = typeof trace === "function";
  if (tracing) for (const unit of ordered) unit.tracing = true;
  const inventory = launcher && discover(launcher);
  if (!snapshot && (launcher || aliases.size)) {
    const routes = launcher?.t3 ? [...launcher.routes, ...inventory.routes.filter(r => r.transport === "t3")] : launcher?.routes;
    snapshot = aggregateSnapshot(launcher ? { ...input.quota, routes } : input.quota, now, false, preview);
    local.add(snapshot);
  }
  if (inventory && (inventory.gaps || !inventory.routes.length) && !launcher.checked && !launcher.t3?.requests.length) {
    return { action: "metadata", source: ({ codex: "list_agent_models", claude: "Agent",
      antigravity: launcher.authorizedSwarm === true ? "swarm" : "catalog" })[input.client], projection: "sources-and-routes",
      ...(snapshot.info?.retryReadings && { retryReadings: true }) };
  }
  const rows = inventory?.routes ?? catalog(models);
  const complete = new Set(), writers = [];
  lookup ??= selectionData(now);
  // Trusted host option. Never read from the request, the cache or the ledger.
  const reported = opaque(providerQuota?.ocxPool)
    ? { ocxPool: providerQuota.ocxPool, pools: agyReport(providerQuota.report, now) } : undefined;
  const context = { input, rules, units: ordered, ranking, launcher, bindings: inventory?.routes, tasksById, aliases, standards, snapshot, now, adaptive, adaptiveMode: host.adaptiveMode, reported,
    ...comparisonFacts(adaptive, lookup, expectedEffort, aliases) };
  const grantFor = task => access.find(a => a.scope === task.scope);
  context.preview = (unit, next, balance, checks) => {
    const { owner } = unit.constraint;
    if (!owner || unit.ownerChoice) return false;
    const current = expectedEffort(aliases.get(owner.model) ?? owner, owner.effort) ?? owner.effort;
    if (next.model === owner.model && next.effort === current) return false;
    const other = { ...unit, constraint: { ...unit.constraint, owner: undefined }, grant: grantFor(unit.task) };
    const result = qualify(other, rows, other.grant, context);
    if (!result.candidates) return false;
    return choicesFor([{ ...other, ...result }], balance, { ...context, checks }).find(c =>
      c.route === "native" && c.model === next.model && (c.expected ?? c.effort) === next.effort &&
      meetsDeadline(c, { ...context, checks }));
  };
  for (const unit of ordered) {
    const { task, constraint } = unit;
    if (unit.target !== "persistent" && (unit.evidence.change === "conflict" || unit.handoff?.event === "conflict")) {
      unit.target = "high";
    }
    unit.boundLaunch = !!launcher;
    unit.grant = grantFor(task);
    // Validate release and stop evidence now. Evaluate voluntary replacement
    // only once all mandatory reservations and dependent gates are known.
    const handoff = handoffFor(unit, unit.handoff, { ...context, eligibleAlternative: () => false });
    if (handoff?.released) {
      unit.satisfied = false;
      unit.released = true;
    }
    const unresolvedAttempt = launcher ? constraint.attempts?.some(a => a.outcome !== "not-started")
      : unresolved(constraint, handoff);
    // A settled design is an input. Never silently downgrade a genuine decision.
    const split = mixedDesign(task.outputs) && !unit.satisfied && (!task.designCheck ||
      observations.get(task.id).some(r => r.check === task.designCheck && r.status === "passed"));
    const decisionGuard = guardDecision(unit) ?? (split ? blocked("separate-design") : undefined);
    unit.guard = handoff?.action === "blocked" ? handoff : unresolvedAttempt ? blocked("reconcile-attempt") :
      decisionGuard ?? (handoff?.action ? handoff : undefined);
    if (!task.effects.length || (!constraint.owner && !unresolvedAttempt && !handoff?.action)) continue;
    unit.integrator = unit.operation === "acceptance" && task.outputs.includes("integration") && task.dependencies.length > 0;
    const reserved = constraint.owner?.reserved && unit.integrator &&
      !observations.get(task.id).length && !constraint.attempts?.length;
    // Only the future integrator's own prerequisites may use its reserved resources.
    if (reserved) unit.prerequisites = prerequisites(task, tasksById);
    writers.push({ key: groupKey(unit), task, prerequisites: unit.prerequisites });
  }
  for (const unit of ordered) {
    const { task, constraint, guard } = unit;
    const { id } = task;
    const { owner } = constraint;
    const waiting = !task.dependencies.every(dep => complete.has(dep));
    if (unit.choice.failure) {
      unit.result = unit.choice.failure;
      continue;
    }
    if (guard && !owner) {
      unit.result = guard;
      continue;
    }
    if (owner?.reserved && !unit.prerequisites) {
      unit.result = blocked("reconcile-owner");
      continue;
    }
    if (waiting && !checker(unit) && !owner) {
      unit.result = { action: "defer", reason: "dependency" };
      continue;
    }
    if (unit.review && !independent(unit, constraints, tasksById)) {
      unit.result = blocked("independent-review");
      continue;
    }
    // A passing result can neither predate its inputs nor override an invalid owner.
    const satisfied = unit.satisfied && !waiting && !guard;
    const result = satisfied && !owner ? null : qualify(unit, rows, unit.grant, context);
    if (result?.action === "blocked") {
      unit.result = guard?.action === "blocked" ? guard : result;
      continue;
    }
    if (satisfied) {
      complete.add(id);
      unit.result = { action: "reuse", reason: "checks-passed" };
      continue;
    }
    unit.candidates = result.candidates;
    if (unit.candidates[0].assignment?.handoff) {
      unit.result = blocked("unsupported-native-program");
      unit.userOnly = !waiting;
      continue;
    }
    // A held owner still consumes capacity until the host confirms release.
    if (guard) unit.defer = guard.reason;
    else if (waiting) unit.defer = unit.integrator && owner && !owner.reserved ? "active-integration-owner" : "dependency";
    else if (task.effects.length && conflicts(writers, unit, groupKey(unit))) {
      if (owner) unit.defer = "writer-in-scope";
      else unit.result = { action: "defer", reason: "writer-in-scope" };
    } else if (owner?.reserved) unit.defer = "confirm-integration-owner";
    else if (checker(unit) && task.effects.length && !owner) writers.push({ key: groupKey(unit), task });
  }
  const result = { batch: input.batch, ...(inventory && { gaps: inventory.gaps }), decisions: compare(ordered, context, writers) };
  const units = new Map(ordered.map(u => [u.task.id, u]));
  for (const decision of result.decisions) {
    const { ids } = decision, unit = units.get(ids[0]);
    const { source, verification } = unit.choice;
    decision.qualified ??= 0;
    if (ids.some(id => units.get(id).choice.source !== source)) {
      decision.sources = Object.fromEntries(ids.map(id => [id, units.get(id).choice.source ?? null]));
    } else decision.source = source ?? null;
    if (ids.some(id => units.get(id).choice.verification !== verification)) {
      decision.verifications = Object.fromEntries(ids.map(id => [id, units.get(id).choice.verification]));
    } else decision.verification = verification;
    const selectionHold = ids.map(id => units.get(id).choice.selectionHold).find(Boolean);
    if (selectionHold) decision.selectionHold = selectionHold;
    if (preview) {
      delete decision.args;
      delete decision.launch;
      delete decision.handoff;
    }
    if (unit.advice) {
      const summary = decision.recommendation ?? (typeof unit.advice === "function" ? unit.advice([]) : unit.advice);
      const { suggestion } = summary;
      const outcome = ids.length > 1 ? "grouped" : !suggestion ? "built-in" :
        decision.reason === "local-advice" ? "tie" :
        suggestion.model === decision.model && suggestion.effort === decision.effort ? "unchanged" : "ineligible-or-not-tied";
      decision.recommendation = { ...summary, outcome };
    }
    decision.listing = inventory?.gaps ? "gaps" : "unattested";
    const exclusions = new Set(ids.flatMap(id => [...(units.get(id).exclusions ?? [])]));
    if (exclusions.size) decision.exclusions = [...exclusions].sort();
    if (tracing) {
      const comparison = unit.trace ?? decisionTrace([unit], aliases);
      trace({ policy: adaptive.policy ?? "A", shadow, ids: [...ids], ...comparison.project() });
    }
  }
  if (adaptive.mode === "observe" && (tracing || typeof observe === "function")) {
    const other = evaluate(input, { lookup, snapshot, now, trace, providerQuota, resolveChoice, preferences, preview, advice, slots,
      adaptive: { ...adaptive, mode: "trial", policy: "B", probability: 1 } }, true, prepared, { hidden });
    if (typeof observe === "function") observe(other);
  }
  if (snapshot?.info) {
    const { next, overdue, missing, cached, retryReadings } = snapshot.info;
    Object.assign(result, { next, overdue, missing, cached, retryReadings });
  }
  return result;
}

const now = () => Math.floor(Date.now() / 1000);

async function recovery(host, command) {
  if (command === "watch") {
    const { next, cached } = aggregateSnapshot(host, now()).info;
    if (!cached || next === null) return blocked("no-timer");
    await sleep(Math.max(1, (next - now()) * 1000));
  }
  return recover(host, now);
}

export async function route(input, command = "select", options = {}) {
  if (command !== "verify" && repoConfig().off) return blocked("repository-off");
  if (!input) return blocked("invalid-request");
  if (command === "verify") {
    if (!fields(input, ["decision", "revision", "session", "worker", "receipt"])) return blocked("invalid-request");
    return verify(input, options.observeLaunch);
  }
  if (command === "watch" || command === "due") {
    const { client, host, quota } = input;
    if (!opaque(client) || !Object.hasOwn(clientCli, client) || !fields(input, ["client", "host", "quota"]) ||
        !fields(quota, ["associations", "readings", "readers"]) ||
        (host === undefined ? client !== "codex" || !Array.isArray(quota.associations)
          : !fields(host, ["revision", "routes"]) || !opaque(host.revision) || !Array.isArray(host.routes) || quota.associations !== undefined)) {
      return blocked("invalid-request");
    }
    return recovery({ ...quota, ...host }, command);
  }
  if (command === "dispatch") return managedDispatch(input, options, route);
  if (command !== "select") return blocked("invalid-request");
  // The offline replay path never consults the user's recommendation file.
  if (input.versions !== undefined && Array.isArray(input.standards)) {
    const { readAdvice, matchAdvice } = await import("./recommendations.mjs");
    const at = options.now ?? now(), state = readAdvice(at);
    options = { ...options, advice: (unit, standard, request) => matchAdvice(state, input, unit, standard, request, at) };
  }
  // Keep the host's job brief out of worker selection, traces and receipts.
  if (input.execution !== undefined) {
    const { execution, ...batch } = input;
    if (!execution?.brief) return blocked("invalid-execution");
    const t3Owners = batch.host && Array.isArray(batch.constraints)
      ? batch.constraints.filter(rule => requiresT3(batch.host, rule)).map(rule => rule?.owner?.worker) : [];
    const gate = preflight(execution, t3Owners);
    const baseline = gate.decision === "measure-once" && gate.effort === "ordinary";
    if ((!baseline && gate.decision !== "persistent") || !gate.repaired?.deadline) {
      return blocked(gate.reason ?? "invalid-execution");
    }
    const { deadline, limits, usage } = gate.repaired;
    if (limits) {
      const accounted = new Set(usage.map(row => row.id));
      if (batch.constraints !== undefined && !Array.isArray(batch.constraints)) return blocked("invalid-request");
      const owners = batch.constraints?.map(c => c?.owner);
      if (owners?.some(o => o && !accounted.has(o.worker))) return blocked("unknown-usage");
    }
    const seconds = deadline - Date.now() / 1000;
    if (batch.deadlineSeconds === undefined || (Number.isFinite(batch.deadlineSeconds) && batch.deadlineSeconds > seconds)) {
      batch.deadlineSeconds = seconds;
    }
    const result = dispatch(batch, options, true);
    if (Date.now() >= deadline * 1000) return blocked("deadline");
    if (!result.decisions) return result;
    const active = result.decisions.filter(d => d.action === "assign" || d.action === "retain");
    if (baseline && active.length > 1) return blocked("measure-once");
    if (active.some(d => d.effort === "persistent" && (execution.role !== "owner" ||
      gate.effort !== "persistent" || (gate.cutoff !== "enforced" &&
        (d.action !== "retain" || d.step === "switch" || d.worker !== execution.intake.worker))))) {
      return blocked("persistent-preflight");
    }
    if (limits?.requests && active.length > execution.evidence.reserved.requests) {
      return blocked("budget");
    }
    return { ...result, deadline };
  }
  return dispatch(input, options);
}

// Some listed routes need their own approval. Leaving them out of a grant is
// expected, so ranking still requires the task's own grant to name them.
const optIn = ({ provider, model } = {}) => [provider, model?.split?.("/")[0]]
  .some(name => /^(?:near(?:ai|-private)?|google-ai-plan)$/.test(name));

// Find work that a provider list moved away from the model it would otherwise
// use. This pass skips the provider list for ordinary rows and only ranks.
// Every real selection keeps the actual grant.
function hiddenByAccess(input, options, prepared) {
  const { models, access } = input;
  if (input.host || !Array.isArray(models) || !Array.isArray(access) || !access.every(validAccess)) return;
  const allows = (a, provider) => !a.providers || a.providers.includes(provider);
  if (access.every(a => models.every(m => allows(a, m?.provider)))) return;
  const { decisions = [] } = evaluate(input, { ...options, preview: true, resolveChoice: undefined,
    observe: undefined, trace: undefined }, false, prepared, { ranking: true });
  return new Set(decisions.filter(d => d.action === "assign").flatMap(({ ids, model }) => ids.filter(id => {
    const { scope } = input.tasks.find(t => t.id === id);
    return !allows(access.find(a => a.scope === scope), models.find(m => m?.model === model)?.provider);
  })));
}

// A reference in a packet can't establish who chose the worker. Keep the
// proposed settings for preview and preserve unrelated locks in selection.
export function withoutClaimedModels(input, { resolveChoice, preview }) {
  if (resolveChoice !== undefined || preview || !Array.isArray(input?.constraints)) return input;
  const constraints = input.constraints.map(rule => {
    if (!rule?.pin || !fields(rule.source, ["id", "ref"]) || rule.source.id !== rule.id || !opaque(rule.source.ref) ||
        !validConstraint(rule, !!input.host, input.host && requiresT3(input.host, rule)) ||
        !fields(rule.pin, ["model", "provider", "effort", "transport"]) || rule.pin.effort === "persistent" ||
        !["model", "provider", "effort"].some(k => rule.pin[k] !== undefined)) return rule;
    const { pin, source, ...rest } = rule;
    if (pin.transport) return { ...rest, source, pin: { transport: pin.transport } };
    return rest.engine ? { ...rest, source } : rest;
  });
  return { ...input, constraints };
}

function dispatch(input, options, prepared = false) {
  input = withoutClaimedModels(input, options);
  const adaptive = options.adaptive ?? {};
  const jobs = adaptive.jobs ?? jobHistory();
  if (jobs.unavailable) return blocked("job-history-unavailable");
  options = { ...options, adaptive: { ...adaptive, jobs } };
  const result = evaluate(input, options, false, prepared, { hidden: hiddenByAccess(input, options, prepared) });
  if (!result.decisions || options.preview) return result;
  const inherited = new Set(input.constraints?.filter(c => c.history).map(c => c.id));
  for (const decision of result.decisions) {
    if (decision.action !== "assign" || decision.binding || decision.selectionHold) continue;
    decision.launch = "requested, not observed";
    decision.args = inherited.has(decision.ids[0]) ? { fork_turns: "all" } :
      { fork_turns: "none", model: decision.model, reasoning_effort: decision.effort };
  }
  return result;
}

export async function readOptionalFd3(timeoutMs = 500) {
  const stat = fstatSync(3);
  if (stat.isFile()) return JSON.parse(readFileSync(3, "utf8"));
  if (!stat.isFIFO() && !stat.isSocket()) return undefined;
  const input = new Socket({ fd: 3, readable: true, writable: false });
  const timer = setTimeout(() => input.destroy(), timeoutMs);
  try {
    return await readJson(input);
  } finally {
    clearTimeout(timer);
    input.destroy();
  }
}

if (import.meta.main) {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    // select --ocx-pool <id> reads the same-gateway provider report the host pipes to descriptor 3.
    const [, flag, ocxPool] = process.argv.slice(2);
    if (flag !== undefined && (flag !== "--ocx-pool" || !ocxPool || process.argv.length > 5)) throw new Error("usage");
    let report;
    // A missing or unreadable report only loses the weighting.
    try { if (flag) report = await readOptionalFd3(); } catch {}
    console.log(JSON.stringify(await route(input, process.argv[2], flag ? { providerQuota: { ocxPool, report } } : {})));
  } catch (e) {
    console.log(JSON.stringify(blocked(e.code === "ERR_SQLITE_ERROR" ? "state-unavailable" : "invalid-request")));
  }
}
