// Validate trusted launcher metadata and translate a selected setting to tool arguments.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { accessPrograms, pooledSlug } from "./catalog.mjs";
import { canonical, opaque, bound } from "./recovery.mjs";
import { readyT3, verifyT3 } from "./t3-observation.mjs";
import { t3Assignment, t3Failure, t3ForUnit, t3Inventory, t3Request } from "./t3.mjs";

const daybreak = ["daybreak_blue", "daybreak_red"];
const defense = "cvp_defense"; // Railyard constraint, never a launch argument.
export const clientCli = { codex: "codex", claude: "claude", antigravity: "agy" };
const levels = ["low", "medium", "high", "xhigh", "max", "persistent"];
const sandboxModes = ["read-only", "workspace-write"];
// A picker hides some usable models. Any other visibility is unconfirmed.
const listed = ["list", "hide"];
const list = a => Array.isArray(a) && a.every(opaque);
const hash = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const current = (at, start = Math.floor(Date.now() / 1000)) => Number.isSafeInteger(at) && at > 0 &&
  Number.isSafeInteger(start) && at <= start && start <= Date.now() / 1000 && start - at < 60;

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

export function discover(host) {
  // A mixed gateway may list the same slug on independent providers.
  const modelKey = (provider, slug) => JSON.stringify([provider, slug]);
  const sources = new Map(), disputed = new Map();
  const dispute = (provider, model) => disputed.set(modelKey(provider, model), { provider, model, disputed: true });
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
        enabled: raw?.enabled === true && !raw.disabled && !raw.alias && !raw.nativeAlias && listed.includes(raw.visibility ?? "list"),
        hidden: !!raw?.hidden || raw?.visibility === "hide", spawn: raw?.spawn !== false && raw?.multi_agent_version !== "disabled",
        cached: !!s.cache, cachePool: s.cache === "ocx" ? s.ocxPool : undefined, runtime: s.runtime,
        programs: list(raw?.programs) ? raw.programs : accessPrograms(raw).programs,
      };
      if (!canonical(m.slug) || (!m.provider && qualified.has(m.slug))) { gaps++; continue; }
      if (s.runtime && (s.cache || s.provider !== "openai" || !listed.includes(raw?.visibility) || !opaque(m.slug))) m.enabled = false;
      const key = modelKey(m.provider, m.slug);
      // Contradictory advice about programs must not disqualify the model itself,
      // and only a program every duplicate advertises counts.
      const prior = models.get(key);
      const conflict = models.has(key) && !isDeepStrictEqual({ ...prior, programs: m.programs }, m);
      if (conflict) {
        gaps++;
        dispute(m.provider, m.slug);
      } else if (prior) m.programs = agreed(prior.programs, m.programs);
      models.set(key, conflict ? null : m);
    }
    sources.set(s.name, models);
  }
  const unbound = new Set();
  for (const models of sources.values()) {
    if (models) for (const m of models.values()) if (m?.enabled && !m.hidden && m.spawn) unbound.add(m);
  }
  const routes = new Map();
  const conflicts = new Set();
  const capabilities = new Map();
  const observations = new Map();
  const advice = new Map();
  const sandboxes = new Map(), isolations = new Map();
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
        if (row?.enabled && row.provider === binding.provider && (row.spawn || binding.tool !== "spawn_agent")) yield { ...binding, model: row.slug };
      }
    }
  }
  for (const r of expand()) {
    if (r.transport === "t3" || r.tool === "delegate_task" || r.tool === "t3_thread_send") { gaps++; continue; }
    const rows = sources.get(r.source);
    const model = rows?.get(modelKey(r.provider, r.model)) ?? rows?.get(modelKey(undefined, r.model));
    if (model?.enabled !== true || (model.provider && model.provider !== r.provider) || (!model.spawn && r.tool === "spawn_agent") || !list(model.levels) || !list(r.levels) ||
        !list(r.tools) || ![r.host, r.provider, r.audience, r.permission].every(opaque) || !bound(r) ||
        (model.cachePool !== undefined && model.cachePool !== r.ocxPool) ||
        (r.ocxPool === undefined ? !opaque(r.tenant) : model.provider !== r.provider || !pooledSlug(r.provider, r.model)) ||
        (r.engine !== undefined && !opaque(r.engine)) || !["guarantee", "delegated"].includes(r.proof)) {
      gaps++;
      continue;
    }
    const identity = [r.provider, r.account, r.host, r.ocxPool ?? r.tenant, r.audience, r.transport, r.model, r.tool, r.mode, [...r.tools].sort()];
    const physical = hash(...identity);
    const route = { ...r, physical, hidden: model.hidden, cached: model.cached, runtime: model.runtime, programs: model.programs,
      levels: r.levels.filter(l => model.levels.includes(l) && levels.includes(l)) };
    delete route.label;
    delete route.source;
    if (!route.levels.length || !route.levels.some(level => launch(route, level, host))) {
      gaps++;
      continue;
    }
    unbound.delete(model);
    // Proof of a program or an isolated copy adds to a launcher without changing its limits.
    const { permission, engine, cached, runtime, programs, program, isolated, sandbox, ...capability } = route;
    // Separate authorization records may share a serving capability. They
    // cannot disagree about the actual service, billing or transport proof.
    if ((capabilities.has(physical) && !isDeepStrictEqual(capabilities.get(physical), capability)) ||
        (sandbox !== undefined && sandboxes.has(physical) && sandboxes.get(physical) !== sandbox) ||
        (runtime && observations.has(physical) && !isDeepStrictEqual(observations.get(physical), runtime))) {
      conflicts.add(physical);
      dispute(r.provider, r.model);
      continue;
    }
    capabilities.set(physical, capability);
    if (sandbox !== undefined) sandboxes.set(physical, sandbox);
    const isolationKey = physical + (program ?? "");
    isolations.set(isolationKey, isolated === true && isolations.get(isolationKey) !== false);
    if (runtime) observations.set(physical, runtime);
    // Caller-specific evidence outranks a listing, which outranks a cache. Equals must agree.
    const rank = runtime ? 2 : cached ? 0 : 1, known = advice.get(physical);
    if (!known || rank > known.rank) advice.set(physical, { rank, programs });
    else if (rank === known.rank) known.programs = agreed(known.programs, programs);
    route.key = hash(...identity, ...(program === undefined ? [] : [program, null]), permission, engine ?? null);
    // Prefer the same binding's caller-specific evidence, regardless of source order.
    const prior = routes.get(route.key);
    if (!runtime && prior && (prior.runtime || cached)) continue;
    route.catalogProvider = model.provider;
    route.identity = identity;
    routes.set(route.key, route);
  }
  const extra = host.t3 ? t3Inventory(host) : { gaps: 0, routes: [] };
  // A disputed primary cannot establish an outage for ordered team preferences.
  return { disputed: [...disputed.values()],
    gaps: gaps + unbound.size + conflicts.size + extra.gaps, routes: [...routes.values()].filter(r => !conflicts.has(r.physical))
    // Every record of a launcher shares its known sandbox and counts as isolated only if all agree.
    .map(r => ({ ...r, programs: advice.get(r.physical).programs, knownSandbox: sandboxes.get(r.physical), isolated: isolations.get(r.physical + (r.program ?? "")) }))
    .sort((a, b) => a.key.localeCompare(b.key)).concat(extra.routes) };
}

const agreed = (a, b) => a?.filter(program => b?.includes(program));

function allowed({ task: t, target, isolatedReview }, r, host) {
  const grant = host.grants?.filter(g => g.permission === r.permission);
  const g = grant?.length === 1 && grant[0];
  // A grant may omit these, but it never covers a route that contradicts one.
  if (["provider", "account", "host", "model", "transport", "tool", "mode", "engine"]
    .some(k => g?.[k] !== undefined && g[k] !== r[k])) return "permission";
  if (!g || g.scope !== t.scope || g.audience !== r.audience || g.ocxPool !== r.ocxPool ||
      (r.ocxPool ? g.provider !== r.provider || g.account !== undefined || g.tenant !== undefined : g.tenant !== r.tenant) ||
      !list(g.data) || !g.data.includes(t.data) || !list(g.endpoints) || !g.endpoints.includes(t.endpoint) ||
      !list(g.tools) || !t.tools.every(k => g.tools.includes(k) && r.tools.includes(k))) return "permission";
  if (isolatedReview && (r.original || ((g.tools.length || r.tools.length || r.sandbox === "workspace-write") &&
      r.sandbox !== "read-only" && !r.isolated))) return "review-isolation";
  if (!["shared", "plaintext", "near"].includes(r.trust) ||
      (r.trust !== "shared" && (r.original || ["inherit", "preserved"].includes(r.mode) || g.crossProvider !== true || r.transportVerified !== true)) ||
      ((r.trust === "near" || r.provider === "near") && (r.trust !== "near" || r.tee !== true || g.near !== true))) return "transport";
  if ((r.publicOnly || r.model.startsWith("google-ai-plan/")) && t.data !== "public") return "public-only";
  if (t.endpoint === "external" && (g.publication !== true || r.trust !== "shared")) return "publication-authority";
  if (target === "persistent" && g.persistentPreflight !== true) return "persistent-preflight";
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

// Bind the program and sandbox this task would really run with. An unproven
// native launch has no program, and a CLI task without writes stays read-only.
export function forUnit(r, unit, host) {
  if (r.transport === "t3") return t3ForUnit(r, unit, host);
  const { constraint: { pin }, task } = unit;
  const native = r.transport === "native";
  const program = daybreak.includes(pin?.program) && (!native || r.program) ? pin.program : null;
  const stated = r.sandbox ?? (program || unit.isolatedReview || unit.readOnlyAdvice ? r.knownSandbox : undefined);
  const sandbox = !native && stated === "workspace-write" && !task.effects.length ? "read-only" : stated;
  if (!program && !r.runtime && !sandbox) return r;
  return { ...r, sandbox, key: hash(...r.identity, ...(program || r.runtime ? [program, r.runtime?.session] : []),
    r.permission, r.engine ?? null, ...(sandbox ? [sandbox] : [])) };
}

const own = (obj, key) => Object.hasOwn(obj, key) ? obj[key] : undefined;
const ownList = a => Array.isArray(a) && Object.getPrototypeOf(a) === Array.prototype &&
  Object.getOwnPropertySymbols(a).length === 0 &&
  Object.getOwnPropertyNames(a).length === a.length + 1 &&
  Array.from({ length: a.length }, (_, i) => Object.getOwnPropertyDescriptor(a, String(i)))
    .every(d => d && d.enumerable && Object.hasOwn(d, "value") && opaque(d.value));

// Compute the canonical SHA-256 route key solely from independently observed own fields.
export function routeKey(r) {
  if (!r || typeof r !== "object" || Array.isArray(r) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(r))) {
    return null;
  }
  const model = own(r, "model"), tools = own(r, "tools"), provider = own(r, "provider"),
    host = own(r, "host"), audience = own(r, "audience"), transport = own(r, "transport"),
    tool = own(r, "tool"), mode = own(r, "mode"), permission = own(r, "permission"),
    engine = own(r, "engine"), ocxPool = own(r, "ocxPool"), account = own(r, "account"),
    tenant = own(r, "tenant"), program = own(r, "program"), session = own(r, "session"), sandbox = own(r, "sandbox");
  if (!canonical(model) || !ownList(tools) ||
      ![provider, host, audience, transport, tool, mode, permission].every(opaque) ||
      (engine != null && !opaque(engine)) || (sandbox != null && !sandboxModes.includes(sandbox)) ||
      (ocxPool === undefined
        ? !opaque(account) || !opaque(tenant)
        : !opaque(ocxPool) || !pooledSlug(provider, model) ||
          account !== undefined || tenant !== undefined)) {
    return null;
  }
  const hasProgram = program !== undefined && program !== null;
  const hasSession = session !== undefined && session !== null;
  if (hasProgram && !daybreak.includes(program)) return null;
  if (hasSession && !opaque(session)) return null;
  const identity = [provider, account, host, ocxPool ?? tenant, audience,
    transport, model, tool, mode, [...tools].sort()];
  return hash(...identity, ...(hasProgram || hasSession ? [hasProgram ? program : null, hasSession ? session : null] : []),
    permission, engine ?? null, ...(sandbox == null ? [] : [sandbox]));
}

export function bindingFailure(unit, r, host) {
  const { task, constraint, review } = unit;
  if (r.transport === "t3") {
    const failure = t3Failure(unit, r, host);
    if (failure) return failure;
    if (constraint.owner && !readyT3(constraint.owner, r.binding, host.observeLaunch)) return "recheck-owner";
    return;
  }
  if (constraint.pin?.transport === "t3" || t3Request(host, task.id)) return "t3-required";
  const { pin = {}, owner, engine, attempts = [] } = constraint;
  const named = pin.originalUser;
  const cvp = pin.program === defense;
  const program = cvp ? undefined : pin.program;
  if (program !== undefined && !daybreak.includes(program)) return "invalid-pin";
  if (!cvp && (pin.account !== undefined || pin.tenant !== undefined)) return "invalid-pin";
  // Only Blue covers named work beyond reviews.
  if (named && pin.program && pin.program !== "daybreak_blue" && !review) return "invalid-pin";
  if (r.transport === "ce") return "unverified-ce-launcher";
  // A route proven for a program never serves other work.
  if (r.program !== undefined && r.program !== program) return "program-bound";
  const blue = named && program === "daybreak_blue" && host.client === "codex";
  // An original-user Blue request is the only work a client may send to its own CLI.
  if (r.transport === "cli" && r.tool === clientCli[host.client] && !(blue && r.program)) return "same-client-cli";
  // Without host proof only new work can become a handoff. An owner keeps its launcher.
  if (r.transport === "native" && program && !(blue && r.tool === "spawn_agent" && (r.program || !owner))) return "unsupported-native-program";
  if (r.sandbox === undefined ? r.transport === "cli" && host.client === "codex" && program : !sandboxModes.includes(r.sandbox)) return "sandbox";
  if (task.effects.length && (r.sandbox ?? r.knownSandbox) === "read-only") return "sandbox";
  if (unit.readOnlyAdvice && r.sandbox === "workspace-write") return "review-isolation";
  // A child inherits the session's access, so a Blue reviewer needs a read-only session or its own copy.
  if (r.transport === "native" && r.program && review && r.sandbox !== "read-only" && !r.isolated) return "review-isolation";
  if (named && r.proof !== "guarantee") return "unsupported-launch";
  if ((named || pin.program) && r.catalogProvider !== r.provider) return "catalog-unconfirmed";
  const responses = r.transport === "responses";
  if (responses && (!named || !review || program !== "daybreak_blue")) return "unsupported-launch";
  if (responses !== (pin.transport === "responses")) return responses ? "ocx-not-requested" : "role-or-pin";
  if (cvp && (r.provider !== "anthropic" || r.proof !== "guarantee" || r.cached ||
      (pin.account !== undefined && pin.account !== r.account) ||
      (pin.tenant !== undefined && pin.tenant !== r.tenant))) return "role-or-pin";
  if ((program || r.runtime) && !responses && (r.provider !== "openai" ||
      (r.transport === "native" ? r.runtime : r.transport !== "cli" || r.tool !== "codex") || r.mode !== "explicit" || r.proof !== "guarantee")) return "unsupported-launch";
  if (program && r.ocxPool && (program !== "daybreak_blue" || !(pin.model || named))) return "catalog-unconfirmed";
  if (program === "daybreak_blue" && !pin.model && !(list(r.programs) && r.programs.includes(program))) return "catalog-unconfirmed";
  if ((pin.model || program) && r.cached) return "catalog-unconfirmed";
  if (r.runtime) {
    const { session, account, observedAt } = r.runtime;
    if (!opaque(session) || session !== host.session || !current(observedAt) ||
        r.ocxPool !== r.runtime.ocxPool ||
        (r.ocxPool ? account !== undefined || r.runtime.tenant !== undefined : r.account !== account)) return "catalog-unconfirmed";
  }
  if (attempts.some(a => a.route === r.key)) return "attempted";
  if ((engine !== undefined && engine !== r.engine) || (pin.route !== undefined && pin.route !== r.key)) return "role-or-pin";
  const same = owner?.route === r.key;
  const denial = allowed(unit, r, host);
  if (denial) return denial;
  if (owner && !same) return "release-owner";
  if (review && (owner || ["inherit", "preserved"].includes(r.mode) || r.independent !== true)) return "independent-review";
  if (!["included", "metered"].includes(r.billing)) return "spend";
}

export function boundAssignment(unit, r, effort, effective, mode, host, direct) {
  if (r.transport === "t3") return t3Assignment(unit, r, effort, effective, host);
  const { owner, pin = {} } = unit.constraint;
  const program = daybreak.includes(pin.program) ? pin.program : undefined;
  const args = direct ? {} : launch(r, effort, host);
  if (!args) return;
  const native = r.transport === "native";
  if (program && !native) args.program = program;
  if (r.sandbox && !native && !direct) args.sandbox = r.sandbox;
  const { host: destination, provider, account, tenant, audience, transport, mode: launchMode, tools, permission, engine } = r;
  const binding = { host: destination, provider, account, tenant, ocxPool: r.ocxPool, audience, transport,
    mode: launchMode, tools, permission, engine };
  return {
    mode, provider, route: r.key, revision: host.revision, binding,
    ...(pin.originalUser && (unit.review ? { namedReview: true } : { namedWorker: true })),
    ...(program && { program }),
    ...(r.sandbox && { sandbox: r.sandbox }),
    // Without host proof a native launch would run this request as Standard.
    ...(program && native && !r.program && { handoff: true }),
    ...(r.runtime && { session: r.runtime.session, observedAt: r.runtime.observedAt }),
    fallback: !!unit.constraint.attempts?.length,
    fixed: r.mode === "fixed", prepareOnly: r.proof !== "guarantee",
    ...(owner ? { step: direct ? "direct" : owner.effort === effective ? "continue" : "switch" }
      : { tool: r.tool, args }),
  };
}

function matchesProgram(d, r) {
  if (r.program !== undefined && r.program !== d.program) return false;
  if (d.program === undefined) return true;
  if (d.binding?.provider !== d.provider || (!d.binding.ocxPool && !opaque(d.binding.tenant))) return false;
  return daybreak.includes(d.program) && d.provider === "openai" &&
    (d.action === "retain" || d.binding.transport === "native" || d.args?.program === d.program) &&
    (r.provider === undefined || r.provider === d.provider) &&
    (r.account === undefined || r.account === d.binding.account) &&
    (r.tenant === undefined || r.tenant === d.binding.tenant);
}

export function verify({ decision: d, revision, session, worker, receipt: r }, observeLaunch) {
  if (d?.binding?.transport === "t3") return verifyT3(d, revision, worker, r, observeLaunch);
  if (!["assign", "retain"].includes(d?.action) || !opaque(worker) || !opaque(revision) || d.revision !== revision ||
      d.ids?.length !== 1 || !opaque(d.ids[0]) || !canonical(d.model) || !levels.includes(d.effort) || !/^[a-f0-9]{64}$/.test(d.route) ||
      (d.action === "retain" && d.worker !== worker) || r?.origin !== "runtime" || r.worker !== worker ||
      ((d.namedReview || d.namedWorker) && r.provider !== d.provider) ||
      d.binding?.ocxPool !== r.ocxPool ||
      (r.ocxPool !== undefined && (!opaque(r.ocxPool) || !pooledSlug(d.provider, d.model) ||
        r.provider !== d.provider || d.binding.provider !== d.provider ||
        r.account !== undefined || r.tenant !== undefined)) ||
      (d.session !== undefined && (!opaque(session) || session !== d.session || r.session !== session ||
        !current(d.observedAt, r.startedAt) ||
        (!r.ocxPool && (!opaque(r.account) || r.account !== d.binding?.account)))) ||
      !matchesProgram(d, r) || (d.sandbox !== undefined && r.sandbox !== d.sandbox) ||
      r.id !== d.ids[0] || r.model !== d.model || r.route !== d.route || r.effort !== (d.expectedEffort ?? d.effort)) {
    return { action: "hold", reason: "reconnect-by-id" };
  }
  // A matching caller receipt proves consistency only. Reconstruct the
  // observed route from a separate host lookup, never the requested arguments.
  if (typeof observeLaunch !== "function") return { action: "hold", reason: "runtime-unverified", consistent: true };
  try {
    const actual = observeLaunch(worker);
    if (actual?.revision === revision && actual.worker === worker && actual.id === r.id &&
        [undefined, "runtime"].includes(actual.origin) && actual.model === r.model && actual.effort === r.effort &&
        actual.provider === d.provider && d.binding?.provider === d.provider &&
        ["provider", "account", "tenant", "session", "program", "sandbox"].every(key => r[key] === undefined || r[key] === actual[key]) &&
        routeKey(actual) === d.route && (!d.session || (actual.session === session && current(d.observedAt, actual.startedAt)))) {
      return { action: "verified", id: d.ids[0], route: d.route, worker };
    }
  } catch { /* Unavailable observation. */ }
  return { action: "hold", reason: "reconnect-by-id" };
}
