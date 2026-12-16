import { spawnSync } from "node:child_process";

const keys = ["compress_skill_paths", "step_model_switching"];

export function featureStates({ status, stdout }) {
  const rows = status === 0 && stdout ? stdout.trim().split(/\r?\n/).map(line => line.trim().split(/\s+/)) : [];
  const valid = row => row.length >= 3 && ["true", "false"].includes(row.at(-1));
  function state(key) {
    const matches = rows.filter(row => row[0] === key);
    if (!matches.length && rows.length && rows.every(valid)) return "unsupported";
    if (matches.length !== 1 || !valid(matches[0])) return "unknown";
    if (matches[0][1] === "removed") return "unsupported";
    return matches[0].at(-1) === "true" ? "enabled" : "disabled";
  }
  return Object.fromEntries(keys.map(key => [key, state(key)]));
}

if (import.meta.main) {
  const probe = spawnSync("codex", ["features", "list"], {
    encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "pipe"],
  });
  console.log(JSON.stringify(featureStates(probe)));
}
