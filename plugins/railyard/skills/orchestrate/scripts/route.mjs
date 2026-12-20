// This process consumes a trusted harness projection, never worker output.
// Only the harness can call its tools or attest to an effective launch.
import { createHash } from "node:crypto";
import { fstatSync, readFileSync } from "node:fs";
import { Socket } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { json as readJson } from "node:stream/consumers";
import { setTimeout as sleep } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { repoConfig } from "../../../hooks/repo-config.js";
import { reviewTarget, selectNative, supportedTarget } from "./native-selection.mjs";
import { preflight } from "./persistent.mjs";
import { jobHistory } from "./selection-data.mjs";
import { pooledSlug } from "./catalog.mjs";
import { canonical, opaque, pool, bound, snapshot, recover } from "./recovery.mjs";

const version = 1;
const daybreak = ["daybreak_blue", "daybreak_red"];
const defense = "cvp_defense"; // Railyard constraint, never a launch argument.
const astra = "gpt-6.3-astra";
const clientCli = { codex: "codex", claude: "claude", antigravity: "agy" };
const levels = ["low", "medium", "high", "xhigh", "max", "persistent"];
const mechanical = ["access", "check", "lookup", "merge", "integration", "publish"];
const required = ["selection", "brainstorm", "planning", "architecture", "design", "acceptance", "review", "adversarial"];
const media = ["3d-modeling", "video-processing", "audio-processing"];
const operations = [...mechanical, ...required, ...media, "implementation", "documentation", "tests", "repair", "debug", "adaptive"];
const taskFields = ["id", "operation", "scope", "tools", "data", "endpoint", "dependencies", "checks", "conflict", "judgment", "designCheck"];
const list = a => Array.isArray(a) && a.every(opaque);
const only = (obj, fields) => Object.keys(obj).every(k => fields.includes(k));
const hash = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const money = n => Number.isSafeInteger(n) && n >= 0;
const blocked = reason => ({ action: "blocked", reason });
const current = (at, start = Math.floor(Date.now() / 1000)) => Number.isSafeInteger(at) && at > 0 &&
  Number.isSafeInteger(start) && at <= start && start <= Date.now() / 1000 && start - at < 60;

function valid(t) {
  return only(t, taskFields) && opaque(t.id) && operations.includes(t.operation) &&
    ["public", "private", "regulated"].includes(t.data) && ["local", "external"].includes(t.endpoint) &&
    (t.operation !== "publish" || t.endpoint === "external") && opaque(t.scope) && list(t.tools) &&
    list(t.dependencies ?? []) && list(t.checks ?? []) &&
    (t.designCheck === undefined || (t.judgment === "design" && t.checks?.includes(t.designCheck))) &&
    [undefined, "semantic", "dependency", "contradiction", "reasoning"].includes(t.conflict) &&
    [undefined, "acceptance", "design", "substantial", "exceptional"].includes(t.judgment);
}

function classify(t, pin) {
  const op = t.operation;
  const review = ["review", "adversarial"].includes(op);
  const locked = required.includes(op) || !!t.judgment;
  if (op === "adaptive") return { target: "persistent", reason: op, locked: true };
  if (locked) {
    const floor = t.judgment === "exceptional" ? "max" : "high";
    return { locked, review, target: review && !t.conflict && !t.judgment ? reviewTarget(pin, op === "adversarial") : floor,
      reason: t.judgment ?? t.conflict ?? op };
  }
  // Typed media processing requires Astra without raising the effort floor.
  const lock = media.includes(op);
  if (t.conflict) return { target: "high", reason: t.conflict, locked: lock };
  return { target: mechanical.includes(op) ? "low" : "medium", reason: op, locked: lock };
}

function catalog(source) {
  if (!source.cache) return source.models;
  const ocx = source.cache === "ocx";
  if (ocx && (!opaque(source.ocxPool) || !opaque(source.provider))) return;
  const file = { codex: "models_cache.json", ocx: "opencodex-catalog.json" }[source.cache];
  if (typeof file !== "string") return;
  try {
    const dir = process.env.CODEX_HOME || join(homedir(), ".codex");
    const { models } = JSON.parse(readFileSync(join(dir, file), "utf8"));
    return models.filter(m => !ocx || (pooledSlug(source.provider, m.slug) &&
      (!m.owned_by || m.owned_by === source.provider) && !m.alias && !m.nativeAlias)).map(m => ({
      slug: m.slug, enabled: m.visibility === "list" && !m.disabled && !m.hidden && m.enabled !== false,
      levels: m.supported_reasoning_levels?.map(l => l.effort),
    }));
  } catch { return; }
}

function discover(host) {
  // A mixed gateway may list the same slug on independent providers.
  const modelKey = (provider, slug) => JSON.stringify([provider, slug]);
  const sources = new Map();
  let gaps = 0;
  for (const s of host.sources ?? []) {
    const rows = s?.complete === true && s.revision === host.revision && catalog(s);
    if (!opaque(s?.name) || !Array.isArray(rows) || sources.has(s.name)) {
      gaps++;
      sources.set(s?.name, null);
      continue;
    }
    const models = new Map();
    const qualified = new Set(rows.filter(row => row?.provider).map(row => row.slug ?? row.model));
    for (const raw of rows) {
      const m = {
        slug: raw?.slug ?? raw?.model, provider: raw?.provider ?? s.provider,
        levels: raw?.levels ?? raw?.supported_reasoning_levels?.map?.(level => level?.effort),
        enabled: raw?.enabled === true && !raw.disabled && !raw.hidden && !raw.alias && !raw.nativeAlias && (raw.visibility ?? "list") === "list",
        cached: !!s.cache, cachePool: s.cache === "ocx" ? s.ocxPool : undefined, runtime: s.runtime,
      };
      if (!canonical(m.slug) || (!m.provider && qualified.has(m.slug))) { gaps++; continue; }
      if (s.runtime && (s.cache || s.provider !== "openai" || raw?.visibility !== "list" || !opaque(m.slug))) m.enabled = false;
      const key = modelKey(m.provider, m.slug);
      const conflict = models.has(key) && !isDeepStrictEqual(models.get(key), m);
      if (conflict) gaps++;
      models.set(key, conflict ? null : m);
    }
    sources.set(s.name, models);
  }
  const unbound = new Set();
  for (const models of sources.values()) {
    if (models) for (const m of models.values()) if (m?.enabled) unbound.add(m);
  }
  const routes = new Map();
  const conflicts = new Set();
  const capabilities = new Map();
  const observations = new Map();
  function* expand() {
    for (const binding of host.routes) {
      if (binding.model !== undefined) {
        yield binding;
        continue;
      }
      // Prior delegation and inherited settings are specific to one slug.
      const catalog = sources.get(binding.source);
      if (!catalog || binding.proof !== "guarantee" || binding.mode === "inherit") {
        gaps++;
        continue;
      }
      for (const row of catalog.values()) {
        if (row?.enabled && row.provider === binding.provider) yield { ...binding, model: row.slug };
      }
    }
  }
  for (const r of expand()) {
    const rows = sources.get(r.source);
    const model = rows?.get(modelKey(r.provider, r.model)) ?? rows?.get(modelKey(undefined, r.model));
    if (model?.enabled !== true || (model.provider && model.provider !== r.provider) || !list(model.levels) || !list(r.levels) ||
        !list(r.tools) || ![r.host, r.provider, r.audience, r.permission].every(opaque) || !bound(r) ||
        (model.cachePool !== undefined && model.cachePool !== r.ocxPool) ||
        (r.ocxPool === undefined ? !opaque(r.tenant) : model.provider !== r.provider || !pooledSlug(r.provider, r.model)) ||
        (r.engine !== undefined && !opaque(r.engine)) || !["guarantee", "delegated"].includes(r.proof)) {
      gaps++;
      continue;
    }
    const identity = [r.provider, r.account, r.host, r.ocxPool ?? r.tenant, r.audience, r.transport, r.model, r.tool, r.mode, [...r.tools].sort()];
    const physical = hash(...identity);
    const route = { ...r, physical, cached: model.cached, runtime: model.runtime,
      levels: r.levels.filter(l => model.levels.includes(l) && levels.includes(l)) };
    delete route.label;
    delete route.source;
    if (!route.levels.length || !route.levels.some(level => launch(route, level, host))) {
      gaps++;
      continue;
    }
    unbound.delete(model);
    const { permission, engine, cached, runtime, ...capability } = route;
    // Separate authorization records may share a serving capability. They
    // cannot disagree about the actual service, billing or transport proof.
    if ((capabilities.has(physical) && !isDeepStrictEqual(capabilities.get(physical), capability)) ||
        (runtime && observations.has(physical) && !isDeepStrictEqual(observations.get(physical), runtime))) {
      conflicts.add(physical);
      continue;
    }
    capabilities.set(physical, capability);
    if (runtime) observations.set(physical, runtime);
    route.key = hash(...identity, permission, engine ?? null);
    // Prefer the same binding's caller-specific evidence, regardless of source order.
    const prior = routes.get(route.key);
    if (!runtime && prior && (prior.runtime || cached)) continue;
    route.catalogProvider = model.provider;
    route.identity = identity;
    routes.set(route.key, route);
  }
  return { gaps: gaps + unbound.size + conflicts.size, routes: [...routes.values()].filter(r => !conflicts.has(r.physical)) };
}

function allowed(t, r, host, same) {
  const grant = host.grants?.filter(g => g.permission === r.permission);
  const g = grant?.length === 1 && grant[0];
  if (!g || g.scope !== t.scope || g.audience !== r.audience || g.ocxPool !== r.ocxPool ||
      (r.ocxPool ? g.provider !== r.provider || g.account !== undefined || g.tenant !== undefined : g.tenant !== r.tenant) ||
      !list(g.data) || !g.data.includes(t.data) || !list(g.endpoints) || !g.endpoints.includes(t.endpoint) ||
      !list(g.tools) || !t.tools.every(k => g.tools.includes(k) && r.tools.includes(k))) return "permission";
  if (!["shared", "plaintext", "near"].includes(r.trust) ||
      (r.trust !== "shared" && (r.original || ["inherit", "preserved"].includes(r.mode) || g.crossProvider !== true || r.transportVerified !== true)) ||
      ((r.trust === "near" || r.provider === "near") && (r.trust !== "near" || r.tee !== true || g.near !== true))) return "transport";
  if ((r.publicOnly || r.model.startsWith("google-ai-plan/")) && t.data !== "public") return "public-only";
  if (t.endpoint === "external" && (g.publication !== true || r.original !== true || r.trust !== "shared" || (!same && r.mode !== "inherit" && r.mode !== "preserved"))) return "publication-authority";
  if (t.operation === "adaptive" && g.persistentPreflight !== true) return "persistent-preflight";
  if (r.paused || r.unresolved || r.overage) return "binding-limit";
}

// This checks schema only. Qualification enforces the caller boundary even
// when an existing owner needs no launch arguments.
function launch(r, effort, host) {
  const { client } = host;
  const fixed = r.mode === "fixed";
  const model = r.model;
  if (fixed && r.levels.length !== 1) return;
  if (r.mode === "inherit") {
    if (r.transport === "native" && r.tool === "spawn_agent" && client === "codex" && r.inherited === effort) return { fork_turns: "all" };
    return;
  }
  if (r.mode === "preserved") {
    if (client === "claude" && r.transport === "native" && r.tool === "Agent" && r.original === true &&
        r.proof === "guarantee") return { model, effort };
    return;
  }
  if (!fixed && r.mode !== "explicit") return;
  if (r.transport === "responses") {
    if (r.tool === "ocx" && r.ocxPool && r.provider === "openai" && !fixed && !r.tools.length) return { model, effort };
    return;
  }
  if (r.transport === "native") {
    if (client === "codex" && r.tool === "spawn_agent") {
      return { model, fork_turns: "none", ...(!fixed && { reasoning_effort: effort }) };
    }
    if (client === "antigravity" && host.authorizedSwarm === true && r.tool === "swarm" && fixed) {
      return { action: "add", model };
    }
    if (client !== "claude" || r.tool !== "Agent") return;
  } else if (!(r.transport === "cli" && ["codex", "claude", "opencode", "agy"].includes(r.tool)) &&
             !(r.transport === "ce" && r.tool === "ce-work")) return;
  return { model, ...(!fixed && { effort }) };
}

function spend(r, host, committed) {
  if (r.billing === "included") return 0;
  const rows = host.budgets?.filter(b => b.id === r.budget);
  const b = rows?.length === 1 && rows[0];
  if (r.billing !== "metered" || !opaque(r.budget) || !b || b.exclusive !== true ||
      ![b.limit, b.committed, b.reserved, r.maximum].every(money) || !r.maximum ||
      r.maximum > b.limit - b.committed - b.reserved - (committed.get(r.budget) ?? 0)) return;
  return r.maximum;
}

function choose(t, host, inventory, cache, counts, committed) {
  if (t.judgment === "design" && ["implementation", "tests", "repair", "documentation"].includes(t.operation) &&
      !t.designCheck) return blocked("separate-design");
  const records = name => (host[name] ?? []).filter(v => v.id === t.id);
  const [pin = {}, extra] = records("pins");
  const { target, locked, review, reason } = classify(t, pin);
  const [owner, duplicate] = records("owners");
  const prior = records("attempts");
  if (pin.engine !== undefined && !opaque(pin.engine)) return blocked("invalid-pin");
  if (extra || duplicate || (owner && (!opaque(owner.worker) || owner.verified !== true || review || !levels.includes(owner.effort))) ||
      prior.some(a => a.outcome !== "not-started" || !opaque(a.route))) return blocked("reconcile-owner-or-attempt");
  const cvp = pin.program === defense;
  const program = cvp ? undefined : pin.program;
  // Only the trusted host can resolve a worker named for this assignment.
  const named = pin.originalUser === true && canonical(pin.model) && opaque(pin.provider) &&
    (review || (!pin.program && t.operation !== "adaptive" && !media.includes(t.operation)));
  const namedReview = review && named;
  if (namedReview && ["design", "acceptance"].includes(t.judgment)) return blocked("role-conflict");
  const requireAstra = locked && !named;
  const fields = ["id", "model", "provider", "effort", "engine", "route", "program"];
  if (named) fields.push("originalUser");
  if (cvp) fields.push("account", "tenant");
  if (!only(pin, fields) ||
      (!cvp && pin.program !== undefined && !daybreak.includes(pin.program)) ||
      (pin.model !== undefined && !canonical(pin.model)) ||
      (pin.effort !== undefined && !levels.includes(pin.effort))) return blocked("invalid-pin");
  if (requireAstra && ((pin.model && pin.model !== astra) || (pin.provider && pin.provider !== "openai"))) return blocked("role-conflict");
  const peers = [];
  const failures = new Set();
  function qualify(r) {
    // Bind to the actual launcher, regardless of model, provider or host.
    // Project CE's underlying native or CLI route with its engine lock.
    if (r.transport === "ce") return "unverified-ce-launcher";
    if (r.transport === "cli" && r.tool === clientCli[host.client]) return "same-client-cli";
    if (r.transport === "native" && daybreak.includes(pin.program)) return "unsupported-native-program";
    if (named && r.proof !== "guarantee") return "unsupported-launch";
    if ((named || pin.program) && r.catalogProvider !== r.provider) return "catalog-unconfirmed";
    const responses = r.transport === "responses";
    if (responses && (!namedReview || pin.program !== "daybreak_blue")) return "unsupported-launch";
    if (cvp && (r.provider !== "anthropic" || r.proof !== "guarantee" || r.cached ||
        (pin.account !== undefined && pin.account !== r.account) ||
        (pin.tenant !== undefined && pin.tenant !== r.tenant))) return "role-or-pin";
    if ((program || r.runtime) && !responses && (r.provider !== "openai" || r.transport !== "cli" ||
        r.tool !== "codex" || r.mode !== "explicit" || r.proof !== "guarantee")) return "unsupported-launch";
    if (program && r.ocxPool && (program !== "daybreak_blue" || !pin.model)) return "catalog-unconfirmed";
    if ((pin.model || program) && r.cached) return "catalog-unconfirmed";
    if (r.runtime) {
      const { session, account, observedAt } = r.runtime;
      if (!opaque(session) || session !== host.session || !current(observedAt) ||
          r.ocxPool !== r.runtime.ocxPool ||
          (r.ocxPool ? account !== undefined || r.runtime.tenant !== undefined : r.account !== account)) return "catalog-unconfirmed";
    }
    if (program || r.runtime) {
      r = { ...r, key: hash(...r.identity, program ?? null, r.runtime?.session, r.permission, r.engine ?? null) };
    }
    if (prior.some(a => a.route === r.key)) return "attempted";
    if (requireAstra && (r.model !== astra || r.provider !== "openai")) return "role-conflict";
    if ((pin.model !== undefined && pin.model !== r.model) || (pin.provider !== undefined && pin.provider !== r.provider) ||
        (pin.engine !== undefined && pin.engine !== r.engine) || (pin.route !== undefined && pin.route !== r.key)) return "role-or-pin";
    const same = owner?.route === r.key;
    const denial = allowed(t, r, host, same);
    if (denial) return denial;
    if (owner && !same) return "release-owner";
    if (review && (["inherit", "preserved"].includes(r.mode) || r.independent !== true)) return "independent-review";
    const mode = cache.mode(r);
    if (["exhausted", "unresolved-limit"].includes(mode) ||
        (!same && !locked && ["reserve", "finish"].includes(mode))) return mode;
    const reserve = spend(r, host, committed);
    if (reserve === undefined) return "spend";
    const direct = same && target === "low" && t.endpoint === "external" && !pin.effort && owner.switchable !== true;
    const supported = r.mode === "inherit" ? [r.inherited] : r.levels;
    const minimum = supportedTarget(target, review, supported);
    const effort = direct ? owner.effort : pin.effort ?? minimum;
    if (!r.levels.includes(effort) || levels.indexOf(effort) < levels.indexOf(target) ||
        (effort === "persistent" && target !== "persistent")) return "unsupported-effort";
    if (same && owner.effort !== effort && owner.switchable !== true) return "switch-or-handoff";
    const args = direct ? {} : launch(r, effort, host);
    if (!args) return "launch-schema";
    if (program) args.program = program;
    peers.push({ r, reserve, effort, mode, args, direct });
  }
  for (const route of inventory) {
    const failure = qualify(route);
    if (failure) failures.add(failure);
  }
  if (!peers.length) return blocked([...failures].sort().join(",") || "missing-capability");
  const pressure = p => Math.max(0, ["balanced", "prefer-alternates", "reserve", "finish"].indexOf(p.mode));
  const fit = Math.min(...peers.map(p => levels.indexOf(p.effort)));
  const fitted = peers.filter(p => levels.indexOf(p.effort) === fit);
  const minimum = Math.min(...fitted.map(pressure));
  const best = fitted.filter(p => pressure(p) === minimum);
  const priced = best.every(p => money(p.r.costMicros));
  const used = r => counts.get(pool(r)) ?? 0;
  const scores = new Map();
  function score(key) {
    if (!scores.has(key)) scores.set(key, hash(t.id, key));
    return scores.get(key);
  }
  const tie = (a, b) => order(score(b), score(a)) || order(a, b);
  best.sort(({ r: a }, { r: b }) =>
    (priced && a.costMicros - b.costMicros) || used(a) - used(b) ||
    tie(pool(a), pool(b)) || Number(b.transport === "native") - Number(a.transport === "native") || tie(a.key, b.key));
  const { r, reserve, effort, mode, args, direct } = best[0];
  const { host: destination, provider, account, tenant, audience, transport, mode: launchMode, tools, permission, engine } = r;
  const binding = { host: destination, provider, account, tenant, ocxPool: r.ocxPool, audience, transport,
    mode: launchMode, tools, permission, engine };
  if (reserve) committed.set(r.budget, (committed.get(r.budget) ?? 0) + reserve);
  if (!owner) counts.set(pool(r), used(r) + 1);
  return {
    action: owner ? "retain" : "assign", qualified: peers.length, target, effort, reason, mode,
    provider, model: r.model, route: r.key, revision: host.revision, binding,
    ...(namedReview && { namedReview }),
    ...(named && !review && { namedWorker: true }),
    ...(program && { program }),
    ...(r.runtime && { session: r.runtime.session, observedAt: r.runtime.observedAt }),
    fallback: prior.length > 0, reserve, fixed: r.mode === "fixed", prepareOnly: r.proof !== "guarantee",
    ...(owner ? { worker: owner.worker, step: direct ? "direct" : owner.effort === effort ? "continue" : "switch" }
      : { tool: r.tool, args }),
  };
}

function matchesProgram(d, r) {
  if (r.program !== undefined && r.program !== d.program) return false;
  if (d.program === undefined) return true;
  if (d.binding?.provider !== d.provider || (!d.binding.ocxPool && !opaque(d.binding.tenant))) return false;
  return daybreak.includes(d.program) && d.provider === "openai" &&
    (d.action === "retain" || d.args?.program === d.program) &&
    (r.provider === undefined || r.provider === d.provider) &&
    (r.account === undefined || r.account === d.binding.account) &&
    (r.tenant === undefined || r.tenant === d.binding.tenant);
}

function verify({ decision: d, revision, session, worker, receipt: r }) {
  if (!["assign", "retain"].includes(d?.action) || !opaque(worker) || !opaque(revision) || d.revision !== revision ||
      !opaque(d.id) || !canonical(d.model) || !levels.includes(d.effort) || !/^[a-f0-9]{64}$/.test(d.route) ||
      (d.action === "retain" && d.worker !== worker) || r?.origin !== "runtime" || r.worker !== worker ||
      ((d.namedReview || d.namedWorker) && r.provider !== d.provider) ||
      d.binding?.ocxPool !== r.ocxPool ||
      (r.ocxPool !== undefined && (!opaque(r.ocxPool) || !pooledSlug(d.provider, d.model) ||
        r.provider !== d.provider || d.binding.provider !== d.provider ||
        r.account !== undefined || r.tenant !== undefined)) ||
      (d.session !== undefined && (!opaque(session) || session !== d.session || r.session !== session ||
        !current(d.observedAt, r.startedAt) ||
        (!r.ocxPool && (!opaque(r.account) || r.account !== d.binding?.account)))) ||
      !matchesProgram(d, r) ||
      !["id", "model", "effort", "route"].every(k => r[k] === d[k])) {
    return { action: "hold", reason: "reconnect-by-id" };
  }
  return { action: "verified", id: d.id, route: d.route, worker };
}

const now = () => Math.floor(Date.now() / 1000);

async function recovery(host, command) {
  if (command === "watch") {
    const { next, cached } = snapshot(host, now()).info;
    if (!cached || next === null) return blocked("no-timer");
    await sleep(Math.max(1, (next - now()) * 1000));
  }
  return recover(host, now);
}

export async function route(input, command = "select", options = {}) {
  if (command !== "verify" && repoConfig().off) return blocked("repository-off");
  const native = process.env.RAILYARD_CODEX_NATIVE === "1";
  if (command === "protocol") return { version: native ? 2 : 1 };
  // Keep the host's job brief out of worker selection, traces and receipts.
  if (command === "select" && input?.execution !== undefined) {
    const { execution, ...batch } = input;
    if (!execution?.brief) return blocked("invalid-execution");
    const gate = preflight(execution);
    const baseline = gate.decision === "measure-once" && gate.effort === "ordinary";
    if ((!baseline && gate.decision !== "persistent") || !gate.repaired?.deadline) {
      return blocked(gate.reason ?? "invalid-execution");
    }
    const { deadline, limits, usage } = gate.repaired;
    if (limits) {
      const accounted = new Set(usage.map(row => row.id));
      const rows = batch.version === 2 ? batch.constraints : batch.host?.owners;
      if (rows !== undefined && !Array.isArray(rows)) return blocked("invalid-request");
      const owners = batch.version === 2 ? rows?.map(c => c?.owner) : rows;
      if (!accounted.has("lead") || owners?.some(o => o && !accounted.has(o.worker))) return blocked("unknown-usage");
    }
    if (batch.version === 2) {
      const seconds = deadline - Date.now() / 1000;
      if (batch.deadlineSeconds === undefined || (Number.isFinite(batch.deadlineSeconds) && batch.deadlineSeconds > seconds)) {
        batch.deadlineSeconds = seconds;
      }
    }
    const result = await selectBatch(batch, command, options, native);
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
  return selectBatch(input, command, options, native);
}

// Brief text only. Never switch model effort or a plugin's shared mode.
const scopeDecisions = ["brainstorm", "planning", "architecture", "design", "review", "adversarial", "acceptance"];
function addPonytail(decision, override, { operation, judgment } = decision) {
  if (decision.action !== "assign" && decision.action !== "retain") return;
  if (override === "off") {
    decision.ponytail = "Ponytail off. Skip activation and skill loading.";
    return;
  }
  const ultra = scopeDecisions.includes(operation) || scopeDecisions.includes(judgment);
  const level = override ? `${override} by request.` : ultra
    ? "Ultra. Challenge assumptions against the user's need. Full for agreed work."
    : "Full. Challenge new scope or design with Ultra.";
  decision.ponytail = `Ponytail ${level} If rules are missing, read the trusted enabled skill once. Respect opt-outs.`;
}

async function selectBatch(input, command, options, native) {
  const override = input?.ponytail;
  if (override !== undefined) {
    if (command !== "select" || !["off", "lite", "full", "ultra"].includes(override)) return blocked("invalid-request");
    input = { ...input };
    delete input.ponytail;
  }
  if (input?.version === 2) {
    if (!native) return blocked("native-disabled");
    if (command === "due" || command === "watch") {
      const { quota } = input;
      if (input.client !== "codex" || !only(input, ["version", "client", "quota"]) ||
          !Array.isArray(quota?.associations) || !only(quota, ["associations", "readings", "readers"])) {
        return blocked("invalid-request");
      }
      return recovery(quota, command);
    }
    if (command !== "select") return blocked("protocol-mismatch");
    // Only the local host can attach policy. A missing switch still honors
    // unresolved serious defects in the private job history.
    const adaptive = options.adaptive ?? {};
    const jobs = adaptive.jobs ?? jobHistory();
    if (jobs.unavailable) return blocked("job-history-unavailable");
    const result = selectNative(input, { ...options, adaptive: { ...adaptive, jobs } });
    if (!result.decisions) return result;
    const inherited = new Set(input.constraints?.filter(c => c.history).map(c => c.id));
    for (const decision of result.decisions) {
      addPonytail(decision, override);
      if (decision.action !== "assign") continue;
      decision.args = inherited.has(decision.ids[0]) ? { fork_turns: "all" } :
        { fork_turns: "none", model: decision.model, reasoning_effort: decision.effort };
    }
    return result;
  }
  if (input?.version !== version) return blocked("protocol-mismatch");
  if (command === "verify") return verify(input);
  const { tasks, host } = input;
  if (!only(input, ["tasks", "host", "version"]) || !Array.isArray(host?.routes) ||
      typeof host.client !== "string" || !Object.hasOwn(clientCli, host.client) || !opaque(host.revision)) return blocked("invalid-request");
  if (command === "due" || command === "watch") return recovery(host, command);
  if (command !== "select" || !Array.isArray(tasks) || !tasks.length || !tasks.every(valid) ||
      new Set(tasks.map(t => t.id)).size !== tasks.length) return blocked("invalid-request");
  const cache = snapshot(host, now());
  const { routes, gaps } = discover(host);
  if ((gaps || !routes.length) && !host.checked) {
    return { action: "metadata", source: ({ codex: "list_agent_models", claude: "Agent", antigravity: host.authorizedSwarm === true ? "swarm" : "catalog" })[host.client], projection: "sources-and-routes" };
  }
  const counts = new Map(), committed = new Map();
  const decisions = tasks.toSorted((a,b) => order(a.id, b.id)).map(t => {
    const decision = choose(t, host, routes, cache, counts, committed);
    addPonytail(decision, override, t);
    return { id: t.id, ...decision };
  });
  return { version, gaps, decisions, ...cache.info };
}

async function readOptionalFd3(timeoutMs = 500) {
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
    const input = process.argv[2] === "protocol" ? undefined : JSON.parse(readFileSync(0, "utf8"));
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
