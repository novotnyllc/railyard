#!/usr/bin/env node
// Show or change this repository's Railyard settings in its git config.
//   config.mjs [show]                          print the effective settings
//   config.mjs off | on                        stand Railyard down here (and in every worktree) or back up
//   config.mjs review full|light|checks|reset  pre-push review level (reset removes local override)
//   config.mjs merge manual|auto|reset         PR merge policy (reset removes local override)
// Run it from inside the repository, or pass --repo <dir>.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { repoConfig, REVIEW_LEVELS, MERGE_MODES } = require("../../../hooks/repo-config.js");

const args = process.argv.slice(2);
const at = args.indexOf("--repo");
const cwd = at >= 0 ? args.splice(at, 2)[1] : process.cwd();
if (!cwd) { console.error("--repo needs a directory"); process.exit(2); }
const [action = "show", value] = args;

const git = (...gitArgs) => execFileSync("git", gitArgs, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
// `git config --unset` exits 5 when the key is absent; anything else is a real failure.
const unset = (key) => { try { git("config", "--unset-all", key); } catch (error) { if (error.status !== 5) throw error; } };
const fail = (message) => { console.error(message); process.exit(2); };
const usage = "usage: config.mjs [show | off | on | review full|light|checks|reset | merge manual|auto|reset | team [show|update|reset]] [--repo <dir>]";

try { git("rev-parse", "--git-dir"); } catch { fail(`not a git repository: ${cwd}`); }

if (action === "team") {
  const { teamConfig } = await import("./team-config.mjs");
  try {
    if (args.length > 2) fail("usage: config.mjs team [show|update|reset]");
    const state = teamConfig(cwd, value, !value || value === "show" ? undefined : JSON.parse(readFileSync(0, "utf8")));
    console.log(JSON.stringify(state));
    process.exit(state.action === "conflict" ? 1 : 0);
  } catch (error) { fail(/^[a-z-]+$/.test(error.message) ? error.message : "invalid-team-config"); }
}

if (action === "off") {
  if (args.length > 1) fail(usage);
  git("config", "railyard.off", git("rev-parse", "--path-format=absolute", "--git-common-dir"));
} else if (action === "on") {
  if (args.length > 1) fail(usage);
  unset("railyard.off");
  // Railyard 0.13 used a marker file instead.
  rmSync(`${git("rev-parse", "--path-format=absolute", "--git-common-dir")}/railyard-off`, { force: true });
} else if (action === "review") {
  if (args.length !== 2) fail(`review must be one of: ${REVIEW_LEVELS.join(", ")}, reset`);
  if (value === "reset") unset("railyard.review");
  else if (REVIEW_LEVELS.includes(value)) git("config", "railyard.review", value);
  else fail(`review must be one of: ${REVIEW_LEVELS.join(", ")}, reset`);
} else if (action === "merge") {
  if (args.length !== 2) fail(`merge must be one of: ${MERGE_MODES.join(", ")}, reset`);
  if (value === "reset") unset("railyard.merge");
  else if (MERGE_MODES.includes(value)) git("config", "railyard.merge", value);
  else fail(`merge must be one of: ${MERGE_MODES.join(", ")}, reset`);
} else if (action !== "show" || args.length > 1) fail(usage);

const { off, review, merge } = repoConfig(cwd);
console.log(`railyard: ${off ? "off" : "on"}  review: ${review}  merge: ${merge}`);
