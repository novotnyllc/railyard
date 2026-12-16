// Host-only discovery. Never invoke a CLI from the selector or start a turn.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { canonical, opaque } from "./recovery.mjs";

const programs = ["daybreak_blue", "daybreak_red"];
const unconfirmed = { action: "blocked", reason: "catalog-unconfirmed" };

async function catalog({ revision, session }) {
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
    account = await identity();
    const { data, defaultProviderId } = await read("modelProvider/list", {});
    const provider = data.find(p => p.id === "openai");
    const port = /^http:\/\/(?:127\.0\.0\.1|\[::1\]):([1-9]\d{0,4})\/v1\/?$/.exec(provider?.baseUrl)?.[1];
    const loopback = Number(port) <= 65535;
    // A gateway's pooled catalog cannot identify the account serving a turn.
    if (defaultProviderId !== "openai" || provider?.settings?.type !== "openai" ||
        (!loopback && provider.baseUrl !== null && !/^https:\/\/(chatgpt\.com\/backend-api\/codex|api\.openai\.com\/v1)\/?$/.test(provider.baseUrl))) {
      return { action: "blocked", reason: "provider-unconfirmed" };
    }
    const models = [];
    const cursors = new Set();
    let cursor = null;
    do {
      const page = await read("model/list", { modelProvider: "openai", includeHidden: false, cursor });
      for (const m of page.data) {
        if (m.hidden !== false || m.disabled || m.enabled === false) continue;
        if (!canonical(m.model) || m.alias || m.model !== (m.id ?? m.model)) continue;
        if (!loopback && !opaque(m.model)) return unconfirmed;
        const access = m.availableAccessPrograms;
        models.push({
          slug: m.model, visibility: "list", enabled: true,
          levels: m.supportedReasoningEfforts.map(l => l.reasoningEffort),
          available_access_programs: {
            cyber: access?.cyber?.map(p => p === "daybreakBlue" ? "daybreak_blue" : p === "daybreakRed" ? "daybreak_red" : p),
            daybreak_availability: access?.daybreakAvailability,
          },
        });
      }
      cursor = page.nextCursor;
      if (cursor !== null && (typeof cursor !== "string" || !cursor || cursors.has(cursor))) return unconfirmed;
      cursors.add(cursor);
    } while (cursor);
    if (!models.length || account !== await identity()) return unconfirmed;
    if (loopback) return {
      action: "display-only", callerAccess: "unknown",
      candidates: models.map(m => ({ model: m.slug, levels: m.levels, programs: m.available_access_programs.cyber ?? [] })),
    };
    return { action: "catalog", source: { name: "codex-live", provider: "openai", complete: true, revision, models,
      runtime: { account, session, observedAt, programs: programs.filter(p => choices?.includes(p)) } } };
  } finally {
    lines.close();
    cli.kill("SIGKILL");
  }
}

try {
  console.log(JSON.stringify(await catalog(JSON.parse(readFileSync(0, "utf8")))));
} catch {
  console.log(JSON.stringify(unconfirmed));
}
