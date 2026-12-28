#!/usr/bin/env node
// Private thread handoffs. Cooperative coordination, not authentication.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync,
  realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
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
const requireThat = (condition, reason) => { if (!condition) throw Error(reason); };
const exists = file => lstatSync(file, { throwIfNoEntry: false }) !== undefined;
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
    return buffer.toString("utf8", 0, readSync(fd, buffer, 0, limit, 0));
  } finally { closeSync(fd); }
}

function sidecar(file) {
  try { return JSON.parse(readPrivate(file)); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function metadata(text) {
  const lines = Buffer.from(text).subarray(0, headerBytes).toString("utf8").split("\n").slice(0, headerLines);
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
  requireThat(/^\d{4}-\d\d-\d\dT/.test(fields.created_at) && !Number.isNaN(Date.parse(fields.created_at)), "Invalid created_at");
  requireThat(["manage", "orchestrate", "deliver", "direct"].includes(fields.role), "Invalid role");
  requireThat(["quiesced", "unquiesced-held", "snapshot-only"].includes(fields.transfer_state), "Invalid transfer_state");
  requireThat(isAbsolute(fields.cwd), "Expected absolute cwd");
  return { fields, body: text.split("\n").slice(end + 1).join("\n") };
}

function stage(file, text) {
  const fd = openSync(file, "wx", 0o600);
  try { writeFileSync(fd, text); fsyncSync(fd); }
  catch (error) { unlinkSync(file); throw error; }
  finally { closeSync(fd); }
}

// Link a finished file into place. It is exclusive like a direct "wx" create,
// and a losing reader never sees a partial claim.
function publish(targets, text) {
  const temporary = join(dirname(targets(1)), "." + randomUUID() + ".tmp");
  stage(temporary, text);
  try {
    for (let n = 1; ; n++) {
      const file = targets(n);
      if (!file) throw Object.assign(Error("Already exists"), { code: "EEXIST" });
      // A leftover claim or marker would misreport a new handoff's state.
      if (exists(file + ".claim") || exists(file + ".superseded")) continue;
      try { linkSync(temporary, file); return file; }
      catch (error) { if (error.code !== "EEXIST") throw error; }
    }
  } finally { unlinkSync(temporary); }
}
const publishOne = (file, text) => publish(n => n === 1 ? file : undefined, text);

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

function state(path) {
  const claim = sidecar(path + ".claim");
  const supersededBy = sidecar(path + ".superseded")?.supersededBy ?? null;
  return { status: supersededBy ? "superseded" : claim ? "claimed" : "available", claim, supersededBy };
}

function create(slug, { dir: explicit, out, supersedes }) {
  requireThat(slugPattern.test(slug), "Expected a lowercase slug");
  requireThat(out === undefined || (isAbsolute(out) && explicit === undefined && supersedes === undefined),
    "Expected an absolute --out without --dir or --supersedes");
  const text = readFileSync(0, "utf8");
  requireThat(metadata(text).body.trim(), "Expected a Markdown body on stdin");
  if (out !== undefined) return { action: "created", slug, path: publishOne(out, text), managed: false };
  const dir = directory(explicit, true);
  let previous;
  if (supersedes !== undefined) {
    requireThat(slugPattern.test(supersedes), "Expected a lowercase slug to supersede");
    previous = join(dir, supersedes + ".md");
    readPrivate(previous, { limit: 1 });
    requireThat(!exists(previous + ".superseded"), "Already superseded");
  }
  const path = publish(n => join(dir, slug + (n === 1 ? "" : "-" + n) + ".md"), text);
  const created = basename(path, ".md");
  if (previous) publishOne(previous + ".superseded",
    JSON.stringify({ supersededBy: created, supersededAt: new Date().toISOString() }) + "\n");
  return { action: "created", slug: created, path, managed: true, ...(previous && { supersedes }) };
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
  metadata(raw);
  return { slug, path, managed, ...state(path), raw };
}

function claim(ref, resumer, { dir, harness = null, thread = null }, recover = false) {
  requireThat(idPattern.test(resumer) && (harness === null || idPattern.test(harness)), "Invalid resumer or harness ID");
  requireThat(thread === null || /^[^\s\p{Cc}]{1,1024}$/u.test(thread), "Invalid thread ID");
  const { slug, path, managed } = locate(ref, dir);
  requireThat(managed, "Only a stored handoff can be claimed");
  metadata(readPrivate(path));
  const { supersededBy } = state(path);
  if (supersededBy) return { action: "superseded", slug, supersededBy };
  const file = path + ".claim";
  const record = { resumer, harness, threadId: thread, claimedAt: new Date().toISOString(), pid: process.pid };
  if (!recover) {
    try { publishOne(file, JSON.stringify(record) + "\n"); }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      return { action: "in-use", slug, claim: sidecar(file) };
    }
    return { action: "claimed", slug, path, claim: record };
  }
  requireThat(exists(file), "Nothing to recover. Use claim.");
  // Never break an abandoned lock on a timer.
  const lock = file + ".lock";
  const fd = openSync(lock, "wx", 0o600);
  let renamed = false;
  try {
    record.recoveredFrom = sidecar(file);
    writeFileSync(fd, JSON.stringify(record) + "\n");
    fsyncSync(fd);
    renameSync(lock, file);
    renamed = true;
  } finally {
    closeSync(fd);
    if (!renamed) unlinkSync(lock);
  }
  return { action: "recovered", slug, path, claim: record };
}

const commands = {
  create: { count: 1, options: ["dir", "out", "supersedes"], run: ([slug], o) => create(slug, o) },
  list: { count: 0, options: ["dir", "repo"], run: (_, o) => list(o) },
  read: { count: 1, options: ["dir"], run: ([ref], o) => read(ref, o) },
  claim: { count: 2, options: ["dir", "harness", "thread"], run: ([ref, id], o) => claim(ref, id, o) },
  recover: { count: 2, options: ["dir", "harness", "thread"], run: ([ref, id], o) => claim(ref, id, o, true) },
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
  if (["in-use", "superseded"].includes(result.action)) process.exitCode = 1;
} catch (error) {
  console.error("Handoff failed. Reconcile before retrying.", error.code ? error.code + " " + error.message : error.message);
  process.exitCode = 1;
}
