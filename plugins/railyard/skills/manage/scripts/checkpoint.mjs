#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { closeSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { repoConfig } from "../../../hooks/repo-config.js";

const requirements = "Local checkpoints require POSIX getuid, private permissions, hard links and atomic rename. Reconcile before using a conditional tracker.";

function directory(explicit, create) {
  if (explicit !== undefined && !isAbsolute(explicit)) throw Error("Expected absolute private directory");
  let dir = explicit;
  if (!dir) {
    let common;
    try {
      common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).replace(/\n$/, "");
    } catch {
      throw Error("Check Git access. For known non-Git projects supply the agreed --dir. Do not create a second store.");
    }
    if (!isAbsolute(common)) throw Error("Missing Git common directory");
    dir = common;
    for (const name of ["railyard", "manage"]) {
      dir = join(dir, name);
      if (create) {
        try { mkdirSync(dir, { mode: 0o700 }); }
        catch (error) { if (error.code !== "EEXIST") throw error; }
      }
      const parent = lstatSync(dir);
      if (!parent.isDirectory() || parent.uid !== process.getuid() || (parent.mode & 0o022))
        throw Error("Expected owned directory without shared write access");
    }
  }
  const info = lstatSync(dir);
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077))
    throw Error("Expected an owned private directory (0700)");
  return dir;
}

function read(file) {
  const info = lstatSync(file);
  if (!info.isFile() || info.uid !== process.getuid() || (info.mode & 0o077))
    throw Error("Expected an owned private checkpoint (0600)");
  const raw = readFileSync(file, "utf8");
  const match = /^Revision: ([a-f0-9-]{36})\nOwner: ([\w.-]+@[a-f0-9-]{36}|released)\n\n([\s\S]+)$/.exec(raw);
  if (!match || !match[3].trim()) throw Error("Malformed checkpoint");
  return { raw, revision: match[1], owner: match[2], body: match[3] };
}

function main(args) {
  if (typeof process.getuid !== "function") throw Error(requirements);
  if (repoConfig().off) throw Error("repository-off");
  const explicit = args.at(-2) === "--dir" ? args.splice(-2)[1] : undefined;
  const [action, slug, value, actor] = args;
  const count = new Map([["init", 3], ["read", 2], ["write", 4], ["release", 4], ["claim", 4], ["recover", 4]]);
  if (args.length !== count.get(action) || !/^[a-z0-9][a-z0-9-]*$/.test(slug))
    throw Error("Expected init/read/write/release/claim/recover, lowercase initiative slug and matching arguments");

  const init = action === "init";
  const changeOwner = action === "claim" || action === "recover";
  const pm = init ? value : actor;
  if ((init || changeOwner) && !/^[a-zA-Z0-9][\w.-]*$/.test(pm)) throw Error("Invalid PM ID");
  const body = init || action === "write" ? readFileSync(0, "utf8") : undefined;
  if (body !== undefined && !body.trim()) throw Error("Expected Markdown body on stdin");

  const file = join(directory(explicit, init), slug + ".md");
  if (action === "read") return process.stdout.write(read(file).raw);

  // The exclusive lock doubles as the staging file. Never break it on a timer.
  const lock = file + ".lock";
  const fd = openSync(lock, "wx", 0o600);
  let renamed = false;
  try {
    const old = init ? undefined : read(file);
    if (old && old.revision !== value) throw Error("Revision conflict");
    if (changeOwner) {
      if ((action === "claim") !== (old.owner === "released")) throw Error("Check release or recovery");
    } else if (!init && (actor !== old.owner || actor === "released")) {
      throw Error("Ownership conflict");
    }
    const owner = init || changeOwner ? pm + "@" + randomUUID() : action === "release" ? "released" : actor;
    const header = "Revision: " + randomUUID() + "\nOwner: " + owner + "\n\n";
    writeFileSync(fd, header + (body ?? old.body));
    fsyncSync(fd);
    if (init) linkSync(lock, file);
    else {
      renameSync(lock, file);
      renamed = true;
    }
    process.stdout.write(header);
  } finally {
    closeSync(fd);
    if (!renamed) unlinkSync(lock);
  }
}

try { main(process.argv.slice(2)); }
catch (error) {
  console.error("Checkpoint failed. Reconcile before retrying.", error.code ?? error.message);
  if (["link", "rename"].includes(error.syscall) && error.code !== "EEXIST") console.error(requirements);
  process.exitCode = 1;
}
