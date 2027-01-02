// Per-repository Railyard settings, read from git config (set them with the
// railyard:config skill):
//
//   railyard.off     the repository's shared git directory, as an absolute path.
//                    Railyard stands down there and in every worktree. A clone,
//                    copy or move no longer matches the path, so it comes back on.
//   railyard.review  full | light | checks: the pre-push review level (default light).
//   railyard.merge   manual | auto: PR merge policy after checks and automated
//                    reviews settle (default manual).
//
// Repository git config lives in the shared git directory, so worktrees share
// it and it is never committed. A repository setting overrides the personal
// default in global git config.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const REVIEW_LEVELS = ["full", "light", "checks"];
const MERGE_MODES = ["manual", "auto"];
const DEFAULTS = Object.freeze({ review: "light", merge: "manual" });

function git(args, cwd, { trim = true } = {}) {
  const out = execFileSync("git", args, { cwd, encoding: "utf8", timeout: 1500, stdio: ["ignore", "pipe", "pipe"] });
  return trim ? out.trim() : out;
}

function samePath(a, b) {
  try { return fs.realpathSync.native(a) === fs.realpathSync.native(b); } catch { return false; }
}

// Railyard 0.13 switched a repository off with a `railyard-off` file in its
// shared git directory naming that directory. It still counts; found with
// plain file reads so the default path spawns no extra git process.
function gitDirFor(dir) {
  const dotGit = path.join(dir, ".git");
  let stat;
  try { stat = fs.statSync(dotGit); } catch { return undefined; }
  if (stat.isDirectory()) return dotGit;
  const match = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, "utf8"));
  return match ? path.resolve(dir, match[1].trim()) : undefined;
}

function optionalFile(file) {
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    return undefined;
  }
}

function markerOff(start) {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    const gitDir = gitDirFor(dir);
    if (gitDir) {
      const common = path.resolve(gitDir, optionalFile(path.join(gitDir, "commondir")) ?? ".");
      const marker = optionalFile(path.join(common, "railyard-off"));
      return marker !== undefined && samePath(marker, common);
    }
    if (path.dirname(dir) === dir) return false;
  }
}

function repoConfig(start) {
  const cwd = typeof start === "string" && start ? start : process.cwd();
  let raw = "";
  try {
    raw = git(["config", "--null", "--get-regexp", "^railyard\\.(off|review|merge)$"], cwd, { trim: false });
  } catch {}
  const values = {};
  for (const entry of raw.split("\0")) {
    if (!entry) continue;
    const nl = entry.indexOf("\n");
    const key = nl >= 0 ? entry.slice(0, nl) : entry;
    const value = nl >= 0 ? entry.slice(nl + 1) : "";
    if (key === "railyard.off" || key === "railyard.review" || key === "railyard.merge") values[key] = value;
  }
  let off = markerOff(cwd);
  if (!off && values["railyard.off"]) {
    try { off = samePath(values["railyard.off"].trim(), git(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd)); }
    catch {}
  }
  return {
    off,
    review: REVIEW_LEVELS.includes(values["railyard.review"]) ? values["railyard.review"] : DEFAULTS.review,
    merge: MERGE_MODES.includes(values["railyard.merge"]) ? values["railyard.merge"] : DEFAULTS.merge,
  };
}

module.exports = { repoConfig, REVIEW_LEVELS, MERGE_MODES };
