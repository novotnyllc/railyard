import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { featureStates } from "../skills/doctor/scripts/codex-features.mjs";

const hookDirectory = path.dirname(fileURLToPath(import.meta.url));
const pluginDirectory = path.resolve(hookDirectory, "..");
const repositoryDirectory = path.resolve(pluginDirectory, "../..");
test("both plugin manifests use the standard hook file, which registers only the startup guide", () => {
  for (const manifest of [".claude-plugin/plugin.json", ".codex-plugin/plugin.json"]) {
    assert.equal(JSON.parse(readFileSync(path.join(pluginDirectory, manifest), "utf8")).hooks, "./hooks/hooks.json", manifest);
  }
  const { hooks } = JSON.parse(readFileSync(path.join(hookDirectory, "hooks.json"), "utf8"));
  assert.deepEqual(Object.keys(hooks), ["SessionStart"]);
  assert.equal(hooks.SessionStart.length, 1);
  const entries = hooks.SessionStart[0].hooks;
  assert.equal(entries.length, 1);
  assert.match(entries[0].command, /routing-charter\.js/);
  assert.match(entries[0].commandWindows, /routing-charter\.js/);
});

test("documented suites match CI and cover hook retirement", () => {
  const files = ["AGENTS.md", ".github/workflows/validate.yml"];
  const suites = files.map(relative => {
    const source = readFileSync(path.join(repositoryDirectory, relative), "utf8");
    const paths = [...source.matchAll(/plugins\/railyard\/[\w./-]+\.test\.mjs/g)].map(match => match[0]);
    assert.equal(paths.length, new Set(paths).size, `${relative} repeats a test suite`);
    assert.ok(paths.includes("plugins/railyard/hooks/lean-hooks.test.mjs"), `${relative} omits retirement coverage`);
    for (const suite of paths) {
      assert.ok(existsSync(path.join(repositoryDirectory, suite)), `${relative} references missing ${suite}`);
    }
    return paths.sort();
  });
  assert.deepEqual(suites[0], suites[1]);
});

// Per-repository settings in git config (repo-config.js, railyard:config).
const configScript = path.join(pluginDirectory, "skills", "config", "scripts", "config.mjs");
// Inherited Git overrides can redirect even a fixture's local writes.
const isolatedEnv = (home) => ({
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
  HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: path.join(home, ".config"), GIT_CONFIG_NOSYSTEM: "1",
});

const git = (cwd, ...args) => {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], {
    cwd, encoding: "utf8", env: isolatedEnv(cwd),
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

function realRepo(t) {
  const root = mkdtempSync(path.join(tmpdir(), "railyard-config-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = path.join(root, "main");
  git(root, "init", "-q", "main");
  git(main, "commit", "-q", "--allow-empty", "-m", "init");
  mkdirSync(path.join(main, "src"));
  return { root, main, home: root };
}

const configure = (cwd, home, ...args) =>
  spawnSync(process.execPath, [configScript, ...args], { cwd, encoding: "utf8", env: isolatedEnv(home) });
const charter = (cwd, home, payload) => {
  const result = spawnSync(process.execPath, [path.join(hookDirectory, "routing-charter.js")], {
    cwd, encoding: "utf8", timeout: 5000, env: isolatedEnv(home), input: payload && JSON.stringify(payload),
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

test("railyard.off disables startup guidance in the repository and its worktrees only", (t) => {
  const { root, main, home } = realRepo(t);
  assert.match(configure(main, home, "off").stdout, /railyard: off/);
  git(main, "worktree", "add", "-q", path.join(root, "feature"), "-b", "feature");
  git(root, "clone", "-q", "main", "cloned");
  cpSync(main, path.join(root, "copied"), { recursive: true });

  for (const dir of [main, path.join(main, "src"), path.join(root, "feature")]) {
    assert.match(charter(dir, home), /^Railyard is off in this repository/, dir);
  }
  for (const dir of [path.join(root, "cloned"), path.join(root, "copied")]) {
    assert.match(charter(dir, home), /^Railyard routing and publishing:/, dir);
  }

  assert.match(configure(main, home, "on").stdout, /railyard: on/);
  assert.match(charter(main, home), /^Railyard routing and publishing:/);
});

test("review level changes the publishing requirement", (t) => {
  const { main, home } = realRepo(t);
  assert.match(configure(main, home).stdout, /review: light/);
  const light = charter(main, home);
  assert.match(light, /apply light per references\/whole-candidate-review\.md/);
  assert.match(light, /Independently review the whole change before first push/);
  assert.match(light, /and affected behavior for routine repairs/);

  configure(main, home, "review", "checks");
  const checks = charter(main, home);
  assert.match(checks, /run the repository's checks; no review passes/);

  assert.match(configure(main, home, "review", "full").stdout, /review: full/);
  const full = charter(main, home);
  assert.match(full, /whole-candidate-review\.md gate/);
  for (const guide of [light, checks, full]) {
    assert.match(guide, /Ready PRs only, never drafts/);
    assert.match(guide, /Run required and affected checks only/);
  }
  assert.match(configure(main, home, "review", "light").stdout, /review: light/);
  assert.equal(charter(main, home), light);
});

test("Antigravity settings come from the workspace in the payload, not the hook's directory", (t) => {
  const { root, main, home } = realRepo(t);
  const pluginRoot = path.join(root, "plugin");
  git(root, "init", "-q", "plugin");
  const message = (payload) =>
    JSON.parse(charter(pluginRoot, home, { conversationId: "c1", ...payload })).injectSteps[0].systemMessage.systemMessage;
  const targets = [{ cwd: main }, { workspacePaths: [main] }, { cwd: "main", workspacePaths: [main] }];

  for (const [level, expected] of [
    ["full", /whole-candidate-review\.md gate \(full\)/],
    ["checks", /run the repository's checks; no review passes/],
    ["light", /apply light per/],
  ]) {
    // The hook's own directory gets a different level so a wrong lookup fails.
    configure(pluginRoot, home, "review", level === "checks" ? "full" : "checks");
    configure(main, home, "review", level);
    for (const target of targets) assert.match(message(target), expected);
  }

  configure(main, home, "off");
  for (const target of targets) assert.match(message(target), /^Railyard is off in this repository/);
  // The payload's cwd wins over the first workspace.
  assert.match(message({ cwd: pluginRoot, workspacePaths: [main] }), /^Railyard routing and publishing:/);

  // Unusable paths fall back to the hook's directory without being echoed.
  const file = path.join(root, "private-file");
  writeFileSync(file, "");
  const fallback = message({});
  assert.match(fallback, /^Railyard routing and publishing:/);
  for (const bad of ["../main", "", ` ${main}`, `${main}\n`, `${main}\0`, path.join(root, "private-missing"), file, 7, null, {}]) {
    assert.equal(message({ cwd: bad }), fallback);
    assert.equal(message({ workspacePaths: [bad] }), fallback);
  }
});

test("Claude Code and Codex settings ignore a different directory in the payload", (t) => {
  const { root, main, home } = realRepo(t);
  configure(main, home, "off");
  assert.match(charter(main, home, { hook_event_name: "SessionStart", cwd: root }), /^Railyard is off in this repository/);
  assert.match(charter(root, home, { hook_event_name: "SessionStart", cwd: main }), /^Railyard routing and publishing:/);
});

test("the config script rejects unknown values and non-repositories", (t) => {
  const { root, main, home } = realRepo(t);
  assert.equal(configure(main, home, "review", "fast").status, 2);
  assert.equal(configure(main, home, "unknown").status, 2);
  const outside = mkdtempSync(path.join(tmpdir(), "railyard-outside-"));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  assert.equal(configure(outside, home, "off").status, 2);
  assert.match(configure(root, home, "--repo", main).stdout, /railyard: on/);
});

test("explicit repository values beat personal global defaults", (t) => {
  const { main, home } = realRepo(t);
  mkdirSync(path.join(home, ".config", "git"), { recursive: true });
  writeFileSync(path.join(home, ".config", "git", "config"), "[railyard]\n\treview = checks\n");
  assert.match(configure(main, home).stdout, /review: checks/);
  assert.match(configure(main, home, "review", "full").stdout, /review: full/);
});

test("personal global defaults apply outside a repository", (t) => {
  const { home } = realRepo(t);
  mkdirSync(path.join(home, ".config", "git"), { recursive: true });
  writeFileSync(path.join(home, ".config", "git", "config"), "[railyard]\n\treview = checks\n");
  const outside = mkdtempSync(path.join(tmpdir(), "railyard-outside-"));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  assert.match(charter(outside, home), /run the repository's checks/);
});

test("a repository switched off with the 0.13 marker file stays off until switched on", (t) => {
  const { main, home } = realRepo(t);
  const common = git(main, "rev-parse", "--path-format=absolute", "--git-common-dir");
  writeFileSync(path.join(common, "railyard-off"), common + "\n");
  assert.match(charter(main, home), /^Railyard is off in this repository/);
  assert.match(configure(main, home, "on").stdout, /railyard: on/);
  assert.match(charter(main, home), /^Railyard routing and publishing:/);
});

test("fixture Git writes stay local despite caller configuration", (t) => {
  const { main, home } = realRepo(t);
  const sentinel = path.join(home, "caller.gitconfig");
  writeFileSync(sentinel, "# untouched\n");
  const saved = process.env.GIT_CONFIG;
  try {
    process.env.GIT_CONFIG = sentinel;
    git(main, "config", "url.https://other.invalid/.pushInsteadOf", "https://example.invalid/");
    assert.equal(readFileSync(sentinel, "utf8"), "# untouched\n");
  } finally {
    if (saved === undefined) delete process.env.GIT_CONFIG;
    else process.env.GIT_CONFIG = saved;
  }
});

test("the private-origin check compares every target without logging URLs or errors", (t) => {
  const { main, home } = realRepo(t);
  const script = path.join(pluginDirectory, "skills/deliver/scripts/check-push-origin.mjs");
  const expected = "https://example.invalid/team/private.git";
  const other = "https://other.invalid/team/private.git";
  const run = (...args) => spawnSync(process.execPath, [script, ...args], {
    cwd: main, env: isolatedEnv(home), encoding: "utf8",
  });
  const check = (matches, url = expected) => {
    const result = run(url);
    assert.equal(result.status, matches ? 0 : 1);
    assert.equal(result.stdout, matches + "\n");
    assert.equal(result.stderr, "");
  };
  check(false); // No origin.
  git(main, "remote", "add", "origin", expected);
  check(true);
  check(false, other);

  const credentialed = new URL(expected);
  credentialed.username = "fixture";
  credentialed.password = "synthetic";
  git(main, "remote", "set-url", "origin", credentialed.href);
  check(false);
  git(main, "remote", "set-url", "origin", expected);

  git(main, "config", "url.https://other.invalid/.pushInsteadOf", "https://example.invalid/");
  assert.equal(git(main, "remote", "get-url", "origin"), expected);
  check(false);
  check(true, other);

  git(main, "remote", "set-url", "--add", "--push", "origin", expected);
  git(main, "remote", "set-url", "--add", "--push", "origin", other);
  check(false);
  check(false, other);
  assert.equal(run(expected, other).status, 2);
  assert.equal(run(expected + "\n" + other).status, 2);
  writeFileSync(path.join(main, ".git", "config"), "[broken synthetic-secret\n");
  check(false); // Git fails while reading the configuration.
});

test("Setup and Doctor check effective Codex features without inferring turn controls", () => {
  for (const skill of ["setup", "doctor"]) {
    const dir = path.join(pluginDirectory, "skills", skill);
    const guide = readFileSync(path.join(dir, "SKILL.md"), "utf8");
    const link = guide.match(/\(([^()]*references\/codex-features\.md)\)/)?.[1];
    assert.ok(link);
    const detail = readFileSync(path.resolve(dir, link), "utf8");
    assert.match(detail, /compress_skill_paths[\s\S]*step_model_switching[\s\S]*turn exposes a switching control/);
  }
  const check = (stdout, status = 0) => featureStates({ status, stdout });
  const off = "compress_skill_paths under development false";
  assert.deepEqual(check(off), { compress_skill_paths: "disabled", step_model_switching: "unsupported" });
  assert.deepEqual(check(off + "\nstep_model_switching removed false"), check(off));
  assert.deepEqual(check(off + "\nstep_model_switching stable ?"), {
    compress_skill_paths: "disabled", step_model_switching: "unknown",
  });
  for (const result of [check(""), check("unrecognized output"), check(off, 1), check(off, null)]) {
    assert.deepEqual(result, { compress_skill_paths: "unknown", step_model_switching: "unknown" });
  }
});

test("Codex probe reads only selected effective states in an isolated home", t => {
  const home = mkdtempSync(path.join(tmpdir(), "railyard-features-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const opts = { cwd: home, encoding: "utf8", timeout: 15000,
    env: { ...isolatedEnv(home), CODEX_HOME: home, NO_PROXY: "127.0.0.1,localhost" } };
  const cli = spawnSync("codex", ["features", "list"], opts);
  if (cli.error?.code === "ENOENT") return t.skip("Codex CLI unavailable");
  assert.equal(cli.status, 0);
  if (Object.values(featureStates(cli)).includes("unsupported")) return t.skip("Codex lacks a selected feature");
  const script = path.join(pluginDirectory, "skills/doctor/scripts/codex-features.mjs");
  for (const enabled of [true, false]) {
    const config = path.join(home, "config.toml");
    const content = `[features]\ncompress_skill_paths = ${enabled}\nstep_model_switching = ${!enabled}\n`;
    writeFileSync(config, content);
    const probe = spawnSync(process.execPath, [script], opts);
    assert.equal(probe.status, 0);
    assert.deepEqual(JSON.parse(probe.stdout), {
      compress_skill_paths: enabled ? "enabled" : "disabled",
      step_model_switching: enabled ? "disabled" : "enabled",
    });
    assert.equal(readFileSync(config, "utf8"), content);
  }
});
