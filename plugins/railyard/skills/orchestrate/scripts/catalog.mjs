// Host-only discovery. Never invoke a CLI from the selector or start a turn.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { canonical, opaque } from "./recovery.mjs";

const programs = ["daybreak_blue", "daybreak_red"];
const unconfirmed = { action: "blocked", reason: "catalog-unconfirmed" };

// A slash on native OpenAI rows can select a subscription. Routed models
// instead have exactly one slash and must name the authorized provider.
export function pooledSlug(provider, slug) {
  if (!opaque(provider) || !canonical(slug)) return false;
  if (provider === "openai") return opaque(slug);
  const [prefix, model, extra] = slug.split("/");
  return prefix === provider && canonical(model) && extra === undefined;
}

function project(rows, provider) {
  if (!opaque(provider) || !Array.isArray(rows)) return unconfirmed;
  const models = [];
  for (const row of rows) {
    if (row?.provider !== provider || row.disabled !== false || row.enabled === false || row.hidden || row.initialSelectionPending ||
        row.quotaInactiveReason || row.nativeAlias || row.alias || !pooledSlug(provider, row.namespaced)) continue;
    if (provider === "openai" ? row.native !== true || row.id !== row.namespaced : row.native) continue;
    const levels = row.reasoningEfforts?.filter(level => ["low", "medium", "high", "xhigh", "max", "persistent"].includes(level));
    models.push({ provider, slug: row.namespaced, enabled: true, levels });
  }
  return { models };
}

async function catalog({ client, revision, session, ocxPool, ocxBaseUrl, ocxModels, ocxDaybreak }) {
  // Only another known harness may probe the Codex CLI. Codex uses the
  // current host's own worker listing and launch schema, even for discovery.
  if (client === "codex") return { action: "metadata", source: "list_agent_models", projection: "sources-and-routes" };
  if (!["claude", "antigravity"].includes(client)) return { action: "blocked", reason: "invalid-request" };
  const pooled = [ocxPool, ocxBaseUrl, ocxModels, ocxDaybreak].some(value => value !== undefined);
  if (pooled && (!opaque(ocxPool) || !Array.isArray(ocxModels) || !ocxModels.length ||
      !ocxModels.every(slug => pooledSlug("openai", slug)) || typeof ocxBaseUrl !== "string" ||
      (ocxDaybreak !== undefined && (!Array.isArray(ocxDaybreak?.models) ||
        !ocxDaybreak.models.every(slug => pooledSlug("openai", slug)))))) {
    return { action: "blocked", reason: "invalid-request" };
  }
  if (!opaque(revision) || !opaque(session)) return { action: "blocked", reason: "invalid-request" };
  const help = execFileSync("codex", ["exec", "--help"], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] });
  if (!help.includes("--model")) return unconfirmed;
  const choices = help.match(/--cyber-access-program <[^>]+>[^[]*\[possible values: ([^\]]+)\]/)?.[1].split(/,\s*/);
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
      const page = await read("model/list", { modelProvider: "openai", includeHidden: false, cursor });
      for (const m of page.data) {
        if (m.hidden !== false || m.disabled || m.enabled === false) continue;
        if (!canonical(m.model) || m.alias || m.model !== (m.id ?? m.model)) continue;
        if (loopback && (!pooledSlug("openai", m.model) || m.native === false ||
            (m.provider !== undefined && m.provider !== "openai"))) continue;
        if (!loopback && !opaque(m.model)) return unconfirmed;
        // Mixed gateway listings need an independent provider mapping from the host.
        if (pooled && !ocxModels.includes(m.model)) continue;
        // Bare pooled rows can reflect just the primary credential. Blue
        // candidates come from the gateway's separate pool-wide projection.
        const access = loopback ? undefined : m.availableAccessPrograms;
        const cyber = access?.cyber?.map(p => p === "daybreakBlue" ? "daybreak_blue" : p === "daybreakRed" ? "daybreak_red" : p);
        models.push({
          slug: m.model, visibility: "list", enabled: true,
          levels: m.supportedReasoningEfforts.map(l => l.reasoningEffort),
          available_access_programs: loopback ? undefined : {
            cyber,
            daybreak_availability: access?.daybreakAvailability,
          },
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
    const blueModels = ocxDaybreak?.models.filter(slug => models.some(m => m.slug === slug));
    return { action: "catalog", ...(pooled && { callerAccess: "unknown" }),
      source: { name: pooled ? "ocx-live" : "codex-live", provider: "openai", complete: true, revision, models,
        runtime: { account, ocxPool, blueModels, session, observedAt, programs: programs.filter(p => choices?.includes(p)) } } };
  } finally {
    lines.close();
    cli.kill("SIGKILL");
  }
}

if (import.meta.main) {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    console.log(JSON.stringify(process.argv[2] === "ocx" ? project(input, process.argv[3]) : await catalog(input)));
  } catch {
    console.log(JSON.stringify(unconfirmed));
  }
}
