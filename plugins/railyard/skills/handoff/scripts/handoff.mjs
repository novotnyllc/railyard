#!/usr/bin/env node
// Private thread handoffs. Cooperative coordination, not authentication.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync,
  realpathSync as realpathJs, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { repoConfig } from "../../../hooks/repo-config.js";

const contract = "railyard-handoff/v1";
const required = ["contract", "created_at", "title", "summary", "keywords", "role", "transfer_state", "endpoint", "source_harness", "cwd"];
const slugPattern = /^[a-z0-9][a-z0-9-]*$/;
const idPattern = /^[a-zA-Z0-9][\w.-]*$/;
const headerBytes = 16 * 1024;
const headerLines = 64;
const lockWait = 5000;
// The native call also canonicalizes case on case-insensitive filesystems.
const realpathSync = realpathJs.native;
const requireThat = (condition, reason) => { if (!condition) throw Error(reason); };
const exists = file => lstatSync(file, { throwIfNoEntry: false }) !== undefined;
// A line cut off by the size limit could look like a closing delimiter.
const wholeLines = text => text.slice(0, text.lastIndexOf("\n") + 1);
const git = (args, cwd) => execFileSync("git", args,
  { cwd, encoding: "utf8", env: { ...process.env, LC_ALL: "C" }, stdio: ["ignore", "pipe", "pipe"] }).trim();

function defaultStore() {
  let common;
  try { common = git(["rev-parse", "--path-format=absolute", "--git-common-dir"]); }
  catch (error) {
    // Any other Git failure must not silently open a second store.
    requireThat(/not a git repository \(or any/.test(error.stderr ?? ""), "Check Git access. Do not create a second store.");
    const cwd = realpathSync(process.cwd());
    const name = basename(cwd).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "root";
    return [homedir(), ".railyard", "handoffs", name + "-" + createHash("sha256").update(cwd).digest("hex").slice(0, 12)];
  }
  requireThat(isAbsolute(common), "Missing Git common directory");
  return [common, "railyard", "handoffs"];
}

function directory(explicit, create = false) {
  requireThat(explicit === undefined || isAbsolute(explicit), "Expected absolute private directory");
  const [root, ...names] = explicit === undefined ? defaultStore() : [explicit];
  let dir = root;
  for (const name of names) {
    dir = join(dir, name);
    if (create) {
      try { mkdirSync(dir, { mode: 0o700 }); }
      catch (error) { if (error.code !== "EEXIST") throw error; }
    }
    const parent = lstatSync(dir);
    requireThat(parent.isDirectory() && parent.uid === process.getuid() && !(parent.mode & 0o022),
      "Expected owned directory without shared write access");
  }
  const info = lstatSync(dir);
  requireThat(info.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o077),
    "Expected an owned private directory (0700)");
  return realpathSync(dir);
}

// Check the open descriptor so the file cannot be swapped after the check.
function readPrivate(file, { managed = true, limit } = {}) {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    requireThat(info.isFile(), "Expected a regular file");
    requireThat(!managed || (info.uid === process.getuid() && !(info.mode & 0o077)), "Expected an owned private file (0600)");
    if (limit === undefined) return readFileSync(fd, "utf8");
    const buffer = Buffer.alloc(limit);
    const text = buffer.toString("utf8", 0, readSync(fd, buffer, 0, limit, 0));
    return info.size > limit ? wholeLines(text) : text;
  } finally { closeSync(fd); }
}

function sidecar(file) {
  try { return JSON.parse(readPrivate(file)); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function utc(text) {
  const [, seconds] = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d+)?Z$/.exec(text) ?? [];
  const date = new Date(text);
  // Date rolls 2026-02-31 into March, so require a round trip.
  return seconds !== undefined && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(seconds);
}

function metadata(text) {
  const bytes = Buffer.from(text);
  const head = bytes.length > headerBytes ? wholeLines(bytes.toString("utf8", 0, headerBytes)) : text;
  const lines = head.replaceAll("\r\n", "\n").split("\n").slice(0, headerLines);
  const end = lines.indexOf("---", 1);
  requireThat(lines[0] === "---" && end > 0, "Expected frontmatter within 64 lines and 16 KiB");
  const fields = Object.create(null);
  for (const line of lines.slice(1, end)) {
    const [, key, raw] = /^([a-z_]+): (.+)$/.exec(line) ?? [];
    let value;
    try { value = JSON.parse(raw); } catch {}
    requireThat(key && !(key in fields) && (typeof value === "string" ||
      (Array.isArray(value) && value.every(v => typeof v === "string"))), "Expected flat JSON-quoted frontmatter: " + (key ?? "line"));
    fields[key] = value;
  }
  for (const key of required) {
    requireThat(key === "keywords" ? Array.isArray(fields[key]) : typeof fields[key] === "string" && fields[key].trim(),
      "Missing or invalid " + key);
  }
  requireThat(fields.contract === contract, "Expected contract " + contract);
  requireThat(utc(fields.created_at), "Invalid created_at");
  requireThat(["manage", "orchestrate", "deliver", "direct"].includes(fields.role), "Invalid role");
  requireThat(["quiesced", "unquiesced-held", "snapshot-only"].includes(fields.transfer_state), "Invalid transfer_state");
  requireThat(isAbsolute(fields.cwd), "Expected absolute cwd");
  requireThat(fields.source_thread_title === undefined ||
    (typeof fields.source_thread_title === "string" && fields.source_thread_title.trim() && !/\p{Cc}/u.test(fields.source_thread_title)),
    "Invalid source_thread_title");
  return { fields, end };
}

function validate(text) {
  const { end } = metadata(text);
  requireThat(text.split("\n").slice(end + 1).join("\n").trim(), "Expected a Markdown body");
  return text;
}

function stage(file, text) {
  const fd = openSync(file, "wx", 0o600);
  try { writeFileSync(fd, text); fsyncSync(fd); }
  catch (error) { unlinkSync(file); throw error; }
  finally { closeSync(fd); }
}

// Cleanup never changes the outcome of an operation that already took effect.
function tidy(file) {
  try { unlinkSync(file); }
  catch (error) { if (error.code !== "ENOENT") console.error("Could not remove " + file + ".", error.code); }
}

// Move a finished file into place so readers never see a partial one.
// Linking is exclusive. Renaming replaces a claim its lock holder has checked.
function publish(file, text, place = linkSync) {
  const temporary = join(dirname(file), "." + randomUUID() + ".tmp");
  stage(temporary, text);
  try { place(temporary, file); }
  finally { tidy(temporary); }
}
const publishJson = (file, value, place) => publish(file, JSON.stringify(value) + "\n", place);

function tryLock(path) {
  try { closeSync(openSync(path + ".lock", "wx", 0o600)); return true; }
  catch (error) { if (error.code === "EEXIST") return false; throw error; }
}

// One lock orders claim, recovery and supersession of a handoff.
// Wait briefly for a live holder. Never break an abandoned lock.
function withLock(path, action) {
  const deadline = Date.now() + lockWait;
  while (!tryLock(path)) {
    requireThat(Date.now() < deadline, "Locked by " + basename(path) + ".lock. Verify no live holder before moving it aside.");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
  try { return action(); }
  finally { tidy(path + ".lock"); }
}

// Hold the new name's lock while publishing, so its successor marker can be
// written first and nobody can take the name in between.
function publishNew(dir, slug, text, before = () => () => {}) {
  for (let n = 1; ; n++) {
    const path = join(dir, slug + (n === 1 ? "" : "-" + n) + ".md");
    if (!tryLock(path)) continue;
    try {
      // A leftover claim or marker would misreport a new handoff's state.
      if ([path, path + ".claim", path + ".superseded"].some(exists)) continue;
      const undo = before(basename(path, ".md"));
      try { publish(path, text); }
      catch (error) { undo(); throw error; }
      return path;
    } finally { tidy(path + ".lock"); }
  }
}

function locate(ref, explicit) {
  if (slugPattern.test(ref)) {
    const dir = directory(explicit);
    return { slug: ref, path: join(dir, ref + ".md"), managed: true };
  }
  requireThat(isAbsolute(ref) || /[/\\.]/.test(ref), "Expected a lowercase slug or a path");
  let dir;
  try { dir = directory(explicit); }
  catch (error) { if (explicit !== undefined || error.code !== "ENOENT") throw error; }
  const path = join(realpathSync(dirname(resolve(ref))), basename(ref));
  const slug = basename(path, ".md");
  const managed = dirname(path) === dir;
  requireThat(!managed || (path.endsWith(".md") && slugPattern.test(slug)), "Expected a handoff file");
  return { slug, path, managed };
}

// The marker is written before its successor. While the lock is held and the
// successor is missing, it can still be rolled back, so readers ignore it.
// Without a lock it is final, even if the successor was deleted later.
function successor(path, held) {
  let seen;
  for (;;) {
    const marker = sidecar(path + ".superseded");
    if (!marker) return null;
    const { supersededBy, supersededAt } = marker;
    if (held || supersededAt === seen || exists(join(dirname(path), supersededBy + ".md"))) return supersededBy;
    if (exists(path + ".lock")) return null;
    // The lock may have just been released. Confirm the marker outlived it.
    seen = supersededAt;
  }
}

function state(path, held = false) {
  const claim = sidecar(path + ".claim");
  const supersededBy = successor(path, held);
  return { status: supersededBy ? "superseded" : claim ? "claimed" : "available", claim, supersededBy };
}

function outside(out) {
  const store = join(...defaultStore());
  const parent = realpathSync(dirname(out));
  const path = exists(store) ? relative(realpathSync(store), parent) : "..";
  requireThat(path === ".." || path.startsWith("../"), "Expected --out outside the handoff store");
  return join(parent, basename(out));
}

function create(slug, { dir: explicit, out, supersedes, "expect-generation": expected }) {
  requireThat(slugPattern.test(slug), "Expected a lowercase slug");
  requireThat(out === undefined || (isAbsolute(out) && explicit === undefined && supersedes === undefined),
    "Expected an absolute --out without --dir or --supersedes");
  requireThat(supersedes === undefined ? expected === undefined : slugPattern.test(supersedes),
    "Expected --supersedes with a lowercase slug");
  const text = validate(readFileSync(0, "utf8"));
  if (out !== undefined) {
    const path = outside(out);
    publish(path, text);
    return { action: "created", slug, path, managed: false };
  }
  const dir = directory(explicit, true);
  const done = path => ({ action: "created", slug: basename(path, ".md"), path, managed: true, ...(supersedes && { supersedes }) });
  if (supersedes === undefined) return done(publishNew(dir, slug, text));
  const previous = join(dir, supersedes + ".md");
  readPrivate(previous, { limit: 1 });
  return withLock(previous, () => {
    const { claim, supersededBy } = state(previous, true);
    requireThat(!supersededBy, "Already superseded");
    // Replacing someone else's claimed handoff would create a second owner.
    requireThat(claim ? expected && claim.generation === expected : expected === undefined, "Claim generation conflict");
    return done(publishNew(dir, slug, text, created => {
      const marker = previous + ".superseded";
      publishJson(marker, { supersededBy: created, supersededAt: new Date().toISOString() });
      return () => unlinkSync(marker);
    }));
  });
}

function list({ dir: explicit, repo = process.cwd() }) {
  requireThat(isAbsolute(repo), "Expected absolute --repo");
  let dir;
  try { dir = directory(explicit); }
  catch (error) {
    if (explicit !== undefined || error.code !== "ENOENT") throw error;
    return { handoffs: [], skipped: [] };
  }
  let root = repo, roots = [];
  try {
    root = git(["rev-parse", "--show-toplevel"], repo);
    roots = git(["rev-list", "--max-parents=0", "HEAD"], repo).split("\n");
  } catch {}
  const inside = cwd => {
    const path = relative(root, cwd);
    return path !== ".." && !path.startsWith("../");
  };
  const handoffs = [], skipped = [];
  for (const name of readdirSync(dir)) {
    const slug = basename(name, ".md");
    if (!name.endsWith(".md") || !slugPattern.test(slug)) continue;
    const path = join(dir, name);
    try {
      // The bounded read can overlap the body. Only frontmatter is parsed or returned.
      const { fields } = metadata(readPrivate(path, { limit: headerBytes }));
      handoffs.push({ slug, path, ...state(path), repoMatch: inside(fields.cwd) || roots.includes(fields.repo_root_sha), metadata: fields });
    } catch { skipped.push(name); }
  }
  handoffs.sort((a, b) => (b.status === "available") - (a.status === "available") || b.repoMatch - a.repoMatch ||
    Date.parse(b.metadata.created_at) - Date.parse(a.metadata.created_at));
  return { handoffs, skipped };
}

function read(ref, { dir }) {
  const { slug, path, managed } = locate(ref, dir);
  const raw = readPrivate(path, { managed });
  if (!managed) return { slug, path, managed, status: "external", claim: null, supersededBy: null, raw };
  validate(raw);
  return { slug, path, managed, ...state(path), raw };
}

function claim(ref, resumer, { dir, harness = null, thread = null, "expect-generation": expected }, recover = false) {
  requireThat(idPattern.test(resumer) && (harness === null || idPattern.test(harness)), "Invalid resumer or harness ID");
  requireThat(thread === null || /^[^\s\p{Cc}]{1,1024}$/u.test(thread), "Invalid thread ID");
  requireThat(!recover || expected, "Expected --expect-generation from the claim you verified");
  const { slug, path, managed } = locate(ref, dir);
  requireThat(managed, "Only a stored handoff can be claimed");
  validate(readPrivate(path));
  return withLock(path, () => {
    const { claim: current, supersededBy } = state(path, true);
    if (supersededBy) return { action: "superseded", slug, supersededBy };
    if (!recover && current) return { action: "in-use", slug, claim: current };
    requireThat(!recover || current, "Nothing to recover. Use claim.");
    if (recover && current.generation !== expected) return { action: "stale", slug, claim: current };
    const record = { resumer, harness, threadId: thread, claimedAt: new Date().toISOString(), pid: process.pid,
      generation: randomUUID(), ...(recover && { recoveredFrom: current }) };
    publishJson(path + ".claim", record, recover ? renameSync : linkSync);
    return { action: recover ? "recovered" : "claimed", slug, path, claim: record };
  });
}

const commands = {
  create: { count: 1, options: ["dir", "out", "supersedes", "expect-generation"], run: ([slug], o) => create(slug, o) },
  list: { count: 0, options: ["dir", "repo"], run: (_, o) => list(o) },
  read: { count: 1, options: ["dir"], run: ([ref], o) => read(ref, o) },
  claim: { count: 2, options: ["dir", "harness", "thread"], run: ([ref, id], o) => claim(ref, id, o) },
  recover: { count: 2, options: ["dir", "harness", "thread", "expect-generation"], run: ([ref, id], o) => claim(ref, id, o, true) },
};

function main([name, ...args]) {
  requireThat(typeof process.getuid === "function", "Handoffs require POSIX getuid, private permissions and hard links.");
  requireThat(!repoConfig().off, "repository-off");
  requireThat(Object.hasOwn(commands, name ?? ""), "Expected create/list/read/claim/recover");
  const { count, options, run } = commands[name];
  const { positionals, values } = parseArgs({ args, allowPositionals: true,
    options: Object.fromEntries(options.map(key => [key, { type: "string" }])) });
  requireThat(positionals.length === count, "Expected " + count + " arguments for " + name);
  return run(positionals, values);
}

try {
  const result = main(process.argv.slice(2));
  console.log(JSON.stringify(result));
  if (["in-use", "stale", "superseded"].includes(result.action)) process.exitCode = 1;
} catch (error) {
  console.error("Handoff failed. Reconcile before retrying.", error.code ? error.code + " " + error.message : error.message);
  process.exitCode = 1;
}
