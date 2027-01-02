// Manage and Config share this clone's sparse team choices across worktrees.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, closeSync, copyFileSync, lstatSync, openSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { repoConfig } from "../../../hooks/repo-config.js";
import { editTeam, validateTeam } from "../../manage/scripts/preferences.mjs";

const key = "railyard.team";
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function read(cwd, file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1) throw Error("unsafe-config");
  let raw;
  try {
    const values = git(cwd, "config", "--file", file, "--no-includes", "--null", "--get-all", key).split("\0");
    if (values.length !== 2 || values[1]) throw Error("duplicate-team");
    raw = values[0];
  } catch (error) {
    if (error.status !== 1) throw error;
  }
  if (raw === undefined) return { revision: "absent", team: {} };
  const team = JSON.parse(raw);
  validateTeam(team);
  return { revision: createHash("sha256").update(raw).digest("hex"), team };
}

export function teamConfig(cwd, action = "show", input) {
  if (!["show", "update", "reset"].includes(action) ||
      ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"].some(k => process.env[k]) ||
      git(cwd, "rev-parse", "--is-inside-work-tree").trim() !== "true") throw Error("invalid-checkout-or-action");
  const file = join(git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir").trimEnd(), "config");
  const current = () => {
    if (repoConfig(cwd, { strict: true }).off) throw Error("repository-off");
    return read(cwd, file);
  };
  if (action === "show") return current();
  const lock = file + ".lock";
  // Compete with Git itself across linked worktrees, including on first creation.
  try { closeSync(openSync(lock, "wx", 0o600)); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    return { action: "conflict", ...current() };
  }
  let committed = false;
  try {
    const before = current();
    if (before.revision !== input?.revision) return { action: "conflict", ...before };
    const team = action === "reset" ? {} : editTeam(before.team, input.patch, input.models);
    const value = Object.keys(team).length ? JSON.stringify(team) : undefined;
    if (value === undefined ? before.revision === "absent" : value === JSON.stringify(before.team)) return before;
    const { mode } = lstatSync(file);
    copyFileSync(file, lock);
    git(cwd, "config", "--file", lock, "--no-includes", ...(value ? [key, value] : ["--unset-all", key]));
    const after = read(cwd, lock);
    if (JSON.stringify(after.team) !== JSON.stringify(team)) throw Error("config-write-failed");
    chmodSync(lock, mode & 0o777);
    renameSync(lock, file);
    committed = true;
    return after;
  } finally {
    if (!committed) unlinkSync(lock);
  }
}
