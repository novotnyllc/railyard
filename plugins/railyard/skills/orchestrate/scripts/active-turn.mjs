// Read only the host's current rollout. Never print thread IDs, text or parse errors.
import { constants, globSync, lstatSync, realpathSync } from "node:fs";
import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

const uuid = id => typeof id === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
const slug = s => typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._/+:-]{0,127}$/.test(s);

function conflict() {
  process.exitCode = 2;
}

async function activeTurn() {
  const { CODEX_THREAD_ID: id, CODEX_HOME: home = join(homedir(), ".codex") } = process.env;
  if (!uuid(id) || !isAbsolute(home) || process.argv.length !== 2) return;
  const root = realpathSync(home);
  const pattern = `sessions/????/??/??/rollout-????-??-??T??-??-??-${id}.jsonl`;
  const files = globSync(pattern.replaceAll("?", "[0-9]"), { cwd: root });
  if (files.length > 1) return conflict();
  if (!files.length) return;
  const path = join(root, files[0]);
  if (realpathSync(path) !== path || !lstatSync(path).isFile()) return;
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || !stat.size || stat.nlink !== 1 || (process.getuid && stat.uid !== process.getuid())) return;
    let provider, turn, settings, conflicting;
    const started = new Set();
    for await (const line of file.readLines({ end: stat.size - 1, autoClose: false })) {
      const { type, payload } = JSON.parse(line);
      if (type === "session_meta") {
        if (provider || payload.id !== id) return conflict();
        if (!slug(payload.model_provider)) return;
        provider = payload.model_provider;
        continue;
      }
      if (!provider) return;
      if (type === "event_msg") {
        if (payload.type === "task_started") {
          turn = payload.turn_id;
          if (!uuid(turn) || started.has(turn)) return conflict();
          started.add(turn);
          conflicting = false;
          settings = undefined;
        } else if (["task_complete", "turn_complete", "turn_aborted", "task_aborted"].includes(payload.type)) {
          conflicting = false;
          turn = settings = undefined;
        }
      } else if (type === "turn_context") {
        const { model, effort, cyber_access_program: program } = payload;
        if (!turn) continue;
        if (payload.turn_id !== turn ||
            (payload.model_provider !== undefined && payload.model_provider !== provider) ||
            (settings && (settings.model !== model || settings.effort !== effort || settings.program !== program))) {
          conflicting = true;
        }
        settings = { provider, model, effort, program };
      }
    }
    const current = lstatSync(path);
    if (stat.dev !== current.dev || stat.ino !== current.ino || stat.size !== current.size ||
        stat.mtimeMs !== current.mtimeMs) return;
    if (conflicting) return conflict();
    if (settings && slug(settings.model) &&
        ["minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"].includes(settings.effort) &&
        ["standard", "daybreak_blue", "daybreak_red"].includes(settings.program)) return settings;
  } finally {
    await file.close();
  }
}

console.log(JSON.stringify(await activeTurn().catch(() => undefined) ?? {}));
