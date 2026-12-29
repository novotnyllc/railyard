// Host-only discovery. Never invoke a CLI from the selector or start a turn.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { isDeepStrictEqual } from "node:util";
import { canonical, opaque } from "./recovery.mjs";

const efforts = ["low", "medium", "high", "xhigh", "max", "persistent"];
const unconfirmed = { action: "blocked", reason: "catalog-unconfirmed" };

// A slash on native OpenAI rows can select a subscription. Routed models
// instead have exactly one slash and must name the authorized provider.
export function pooledSlug(provider, slug) {
  if (!opaque(provider) || !canonical(slug)) return false;
  if (provider === "openai") return opaque(slug);
  const [prefix, model, extra] = slug.split("/");
  return prefix === provider && canonical(model) && extra === undefined;
}

// Advisory only. The server decides access, so an exact model pin never needs this.
export function accessPrograms(row) {
  const cyber = (row?.available_access_programs ?? row?.availableAccessPrograms)?.cyber;
  const programs = Array.isArray(cyber) ? [["daybreak_blue", "daybreakBlue"], ["daybreak_red", "daybreakRed"]]
    .filter(names => names.some(name => cyber.includes(name))).map(([name]) => name) : [];
  return programs.length ? { programs } : {};
}

function project(rows, provider) {
  if (!opaque(provider) || !Array.isArray(rows)) return unconfirmed;
  const models = [];
  for (const row of rows) {
    if (row?.provider !== provider || row.disabled !== false || row.enabled === false || row.hidden || row.initialSelectionPending ||
        row.quotaInactiveReason || row.nativeAlias || row.alias || !pooledSlug(provider, row.namespaced)) continue;
    if (provider === "openai" ? row.native !== true || row.id !== row.namespaced : row.native) continue;
    const levels = row.reasoningEfforts?.filter(level => efforts.includes(level));
    models.push({ provider, slug: row.namespaced, enabled: true, levels, ...(provider === "openai" && accessPrograms(row)) });
  }
  return { models };
}

// Native selection has one identity per model. Preserve conflicting rows as
// invalid entries so they cannot qualify through a duplicate or an owner.
export function nativeModel(row) {
  if (row?.slug === undefined || ![null, Object.prototype].includes(Object.getPrototypeOf(row))) return row;
  const { slug, provider, levels, hidden, enabled, spawn, visibility } = row;
  const keys = ["slug", "provider", "levels", "default", "hidden", "enabled", "spawn", "visibility", "programs"];
  if (!Object.getOwnPropertyNames(row).every(k => keys.includes(k)) ||
      !pooledSlug(provider, slug) || ![true, false].includes(enabled) || ![undefined, true, false].includes(spawn) ||
      ![undefined, "list", "hide"].includes(visibility) || ![undefined, false, true].includes(hidden)) {
    return { model: slug };
  }
  // A known disabled deployment still identifies an owner. A conflicting
  // duplicate stays visible to catalog() and fails its equality check.
  const unavailable = !enabled || spawn === false;
  if (unavailable && levels === undefined) return { model: slug, provider, levels: [], spawn: false };
  return { model: slug, provider, levels, ...(unavailable && { spawn: false }),
    ...(row.default !== undefined && { default: row.default }),
    ...((hidden || visibility === "hide") && { hidden: true }) };
}

// Project the JSON of a full Codex catalog that the host already read. Keep every
// provider unless the host names one. A hidden row stays marked as hidden.
export function projectCodex(catalog, only) {
  if ((only !== undefined && !opaque(only)) || !Array.isArray(catalog?.models)) return unconfirmed;
  const native = new Set(catalog.models.map(m => m?.slug).filter(opaque));
  const stated = m => [m?.owned_by, m?.provider].filter(Boolean);
  const confirmed = new Set(catalog.models.filter(m => stated(m).some(name => String(m.slug).startsWith(name + "/"))).map(m => m.slug));
  function providerOf(m) {
    if (only || opaque(m?.slug)) return only ?? "openai";
    const [prefix, model] = String(m?.slug).split("/");
    // A prefix on a listed native ID can select an account unless a row for that slug states the provider.
    return native.has(model) && !confirmed.has(m.slug) ? undefined : prefix;
  }
  // A disabled listing still identifies a deployment. Ignore aliases and
  // malformed metadata unless they contradict a real row for the same ID.
  const listed = m => ["list", "hide"].includes(m?.visibility) && !m.alias && !m.nativeAlias &&
    [undefined, true, false].includes(m.enabled) && [undefined, true, false].includes(m.disabled) &&
    (m.supported_reasoning_levels == null || Array.isArray(m.supported_reasoning_levels));
  const agrees = ([m, provider]) => stated(m).every(name => name === provider);
  const all = catalog.models.map(m => [m, providerOf(m)]).filter(pair => !only || agrees(pair));
  const projectRow = ([m, provider]) => ({
    provider, slug: m.slug, enabled: !m.disabled && m.enabled !== false,
    ...((m.hidden || m.visibility === "hide") && { hidden: true }),
    ...(m.multi_agent_version === "disabled" && { spawn: false }),
    ...(m.default_reasoning_level != null && { default: m.default_reasoning_level }),
    levels: m.supported_reasoning_levels?.map(l => l?.effort).filter(level => efforts.includes(level)),
    ...(provider === "openai" && accessPrograms(m)),
  });
  // Duplicates may disagree about advertised programs only. The selector settles that.
  const same = (a, b) => isDeepStrictEqual({ ...a, programs: undefined }, { ...b, programs: undefined });
  const models = [];
  for (const [slug, group] of Map.groupBy(all, ([m]) => m?.slug)) {
    if (!canonical(slug) || !group.some(([m]) => listed(m))) continue;
    // Retain disputes before suppressing potential account aliases. Omission
    // would allow a conflicting owner or turn a dispute into an outage.
    if (!group.every(pair => listed(pair[0]) && agrees(pair))) {
      models.push({ slug, enabled: false });
      continue;
    }
    const rows = group.filter(([, provider]) => pooledSlug(provider, slug)).map(projectRow);
    if (!rows.every(row => same(rows[0], row))) models.push({ slug, enabled: false });
    else models.push(...rows);
  }
  return { models };
}

async function catalog({ client, revision, session, ocxPool, ocxBaseUrl, ocxModels, ocxDaybreak }) {
  // Only another known harness may probe the Codex CLI. Codex uses the
  // current host's own worker listing and launch schema, even for discovery.
  if (client === "codex") return { action: "metadata", source: "list_agent_models", projection: "sources-and-routes" };
  if (!["claude", "antigravity"].includes(client)) return { action: "blocked", reason: "invalid-request" };
  // A legacy pool hint alone must never trigger direct account discovery.
  const pooled = [ocxPool, ocxBaseUrl, ocxModels, ocxDaybreak].some(value => value !== undefined);
  if (pooled && (!opaque(ocxPool) || !Array.isArray(ocxModels) || !ocxModels.length ||
      !ocxModels.every(slug => pooledSlug("openai", slug)) || typeof ocxBaseUrl !== "string")) {
    return { action: "blocked", reason: "invalid-request" };
  }
  if (!opaque(revision) || !opaque(session)) return { action: "blocked", reason: "invalid-request" };
  const observedAt = Math.floor(Date.now() / 1000);
  const cli = spawn("codex", ["app-server", "--stdio"], {
    stdio: ["pipe", "pipe", "ignore"], timeout: 15000, killSignal: "SIGKILL",
  });
  const lines = createInterface({ input: cli.stdout });
  cli.on("error", () => lines.close());
  cli.stdin.on("error", () => lines.close());
  const iterator = lines[Symbol.asyncIterator]();
  let id = 0;
  let account;
  const send = (method, params, id) => cli.stdin.write(JSON.stringify({ method, params, id }) + "\n");
  async function read(method, params) {
    send(method, params, ++id);
    while (true) {
      const { done, value: line } = await iterator.next();
      if (done) throw new Error();
      const msg = JSON.parse(line);
      if ((account && msg.method === "account/updated") || msg.error) throw new Error();
      if (msg.id === id) return msg.result;
    }
  }
  async function identity() {
    const { account, userId } = await read("account/read", { refreshToken: false });
    if (account?.type !== "chatgpt" || !userId) throw new Error();
    return createHash("sha256").update(JSON.stringify([userId, account.workspaceName])).digest("hex");
  }
  try {
    await read("initialize", { clientInfo: { name: "railyard", version: "1" }, capabilities: { experimentalApi: true } });
    send("initialized", {});
    const { data, defaultProviderId } = await read("modelProvider/list", {});
    const [provider, duplicate] = data.filter(p => p.id === "openai");
    const port = /^http:\/\/(?:127\.0\.0\.1|\[::1\]):([1-9]\d{0,4})\/v1\/?$/.exec(provider?.baseUrl)?.[1];
    const loopback = Number(port) <= 65535;
    // A gateway's pooled catalog cannot identify the account serving a turn.
    if (duplicate || defaultProviderId !== "openai" || provider?.settings?.type !== "openai" ||
        (pooled && (!loopback || provider.baseUrl !== ocxBaseUrl)) ||
        (!loopback && provider.baseUrl !== null && !/^https:\/\/(chatgpt\.com\/backend-api\/codex|api\.openai\.com\/v1)\/?$/.test(provider.baseUrl))) {
      return { action: "blocked", reason: "provider-unconfirmed" };
    }
    if (!loopback) account = await identity();
    const models = [];
    const cursors = new Set();
    let cursor = null;
    do {
      const page = await read("model/list", { modelProvider: "openai", includeHidden: !loopback, cursor });
      for (const m of page.data) {
        if (typeof m.hidden !== "boolean" || (loopback && m.hidden) || m.disabled || m.enabled === false) continue;
        if (!canonical(m.model) || m.alias || m.nativeAlias || m.model !== (m.id ?? m.model)) continue;
        if (loopback && (!pooledSlug("openai", m.model) || m.native === false ||
            (m.provider !== undefined && m.provider !== "openai"))) continue;
        if (!loopback && !opaque(m.model)) return unconfirmed;
        // Mixed gateway listings need an independent provider mapping from the host.
        if (pooled && !ocxModels.includes(m.model)) continue;
        models.push({
          slug: m.model, visibility: m.hidden ? "hide" : "list", enabled: true,
          levels: m.supportedReasoningEfforts.map(l => l.reasoningEffort),
          ...accessPrograms(m),
        });
      }
      cursor = page.nextCursor;
      if (cursor !== null && (typeof cursor !== "string" || !cursor || cursors.has(cursor))) return unconfirmed;
      cursors.add(cursor);
    } while (cursor);
    if (!models.length || (!loopback && account !== await identity())) return unconfirmed;
    if (loopback && !pooled) return {
      action: "display-only", callerAccess: "unknown",
      candidates: models.map(m => ({ model: m.slug, levels: m.levels })),
    };
    return { action: "catalog", ...(pooled && { callerAccess: "unknown" }),
      source: { name: pooled ? "ocx-live" : "codex-live", provider: "openai", complete: true, revision, models,
        runtime: { account, ocxPool, session, observedAt } } };
  } finally {
    lines.close();
    cli.kill("SIGKILL");
  }
}

if (import.meta.main) {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    const [, , source, provider] = process.argv;
    console.log(JSON.stringify(source === "ocx" ? project(input, provider)
      : source === "codex" ? projectCodex(input, provider) : await catalog(input)));
  } catch {
    console.log(JSON.stringify(unconfirmed));
  }
}
