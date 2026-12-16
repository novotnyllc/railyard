// Launch in the authorized tmux shell. Keep the same terminal session as op.
import { spawn } from "node:child_process";
import { mkdirSync, rmdirSync } from "node:fs";
import { isAbsolute } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [account, vault, start, end] = process.argv.slice(2);
const socket = process.env.TMUX?.split(",")[0];
const authorized = Number(start) * 1000;
const deadline = Math.min(Number(end) * 1000, authorized + 12 * 3600_000);
const owner = process.ppid;
const interval = 8 * 60_000;
const idle = 10 * 60_000;

if (!["darwin", "linux"].includes(process.platform) || !socket || !isAbsolute(socket) ||
    ![account, vault].every(id => id && /^[a-zA-Z0-9]{26}$/.test(id)) ||
    ![start, end].every(time => time && /^\d{10}$/.test(time)) ||
    authorized > Date.now() || deadline <= Date.now() ||
    Object.keys(process.env).some(key => /^OP_(SERVICE_ACCOUNT_TOKEN|CONNECT_|SESSION)/.test(key))) {
  console.error("Expected a desktop tmux session, account and vault IDs, authorization and cutoff Unix seconds.");
  process.exit(2);
}

const lock = socket + ".op-refresh";
try {
  mkdirSync(lock, { mode: 0o700 });
} catch {
  console.error("Cannot claim this private tmux server for refresh. Check for an existing timer.");
  process.exit(2);
}

const controller = new AbortController();
const { signal } = controller;
for (const event of ["SIGHUP", "SIGINT", "SIGTERM"]) {
  process.on(event, () => controller.abort());
}

function refresh(timeout) {
  return new Promise(resolve => {
    const child = spawn("op", ["vault", "get", vault, "--account", account], {
      stdio: "ignore", signal, timeout, killSignal: "SIGKILL",
    });
    child.on("error", () => resolve(false));
    child.on("close", code => resolve(code === 0));
  });
}

try {
  let last = authorized;
  while (!signal.aborted && last + interval < deadline) {
    await sleep(last + interval - Date.now(), undefined, { signal });
    const now = Date.now();
    if (signal.aborted || now >= deadline || process.ppid !== owner) break;
    if (now < last || now - last >= idle || !await refresh(Math.min(15_000, deadline - now))) {
      if (!signal.aborted) {
        console.error("1Password refresh stopped. Verify access before the next use.");
        process.exitCode = 1;
      }
      break;
    }
    last = now;
  }
} catch (error) {
  if (!signal.aborted) throw error;
} finally {
  rmdirSync(lock);
}
