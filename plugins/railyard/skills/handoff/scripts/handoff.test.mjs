import test from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync,
  writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dirname, "handoff.mjs");

function project(t, { repository = true } = {}) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "handoff-")));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, "app");
  mkdirSync(cwd);
  const env = { PATH: process.env.PATH, HOME: home, GIT_CONFIG_NOSYSTEM: "1", GIT_CEILING_DIRECTORIES: home };
  const git = (...args) => execFileSync("git", args, { cwd, env, stdio: "pipe", encoding: "utf8" }).trim();
  // A preload can delay or fail one filesystem call inside the real command.
  const run = (args, { input = "", from = cwd, preload } = {}) => new Promise(done => {
    const hook = preload && ["--import", "data:text/javascript," + encodeURIComponent(
      `import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module"; const { linkSync, unlinkSync, existsSync } = fs; ${preload}; syncBuiltinESMExports();`)];
    const child = execFile(process.execPath, [...(hook ?? []), script, ...args], { cwd: from, env }, (error, stdout, stderr) =>
      done({ code: error?.code ?? 0, stderr, ...(stdout && { out: JSON.parse(stdout) }) }));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
  const ok = async (...args) => {
    const result = await run(...args);
    assert.equal(result.code, 0, result.stderr);
    return result.out;
  };
  const fails = async (pattern, ...args) => {
    const result = await run(...args);
    assert.equal(result.code, 1);
    assert.equal(result.out, undefined);
    assert.match(result.stderr, pattern);
  };
  if (repository) {
    git("init", "-q");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture", "commit", "--no-gpg-sign", "--allow-empty", "-m", "base");
  }
  return { home, cwd, git, run, ok, fails, store: join(cwd, ".git/railyard/handoffs") };
}

function doc(cwd, extra = {}, body = "# Core\nNext: run the tests.\n") {
  const fields = { contract: "railyard-handoff/v1", created_at: "2026-01-02T03:04:05Z", title: "Imports", summary: "Resume: imports",
    keywords: ["csv"], role: "deliver", transfer_state: "quiesced", endpoint: "merge", source_harness: "codex", cwd, ...extra };
  return "---\n" + Object.entries(fields).filter(([, v]) => v !== undefined)
    .map(([k, v]) => k + ": " + JSON.stringify(v)).join("\n") + "\n---\n" + body;
}

test("concurrent creates keep every handoff private, whole and separately named", async t => {
  const { cwd, ok, store } = project(t);
  const made = await Promise.all(["one", "two", "three"].map(body => ok(["create", "imports"], { input: doc(cwd, {}, body) })));
  assert.deepEqual(made.map(r => r.slug).sort(), ["imports", "imports-2", "imports-3"]);
  assert.deepEqual(made.map(r => readFileSync(r.path, "utf8").split("---\n")[2]), ["one", "two", "three"]);
  assert.deepEqual(readdirSync(store).sort(), ["imports-2.md", "imports-3.md", "imports.md"]);
  assert.equal(statSync(store).mode & 0o777, 0o700);
  assert.equal(statSync(made[0].path).mode & 0o777, 0o600);
  // A leftover claim must not attach itself to a new handoff.
  writeFileSync(join(store, "orphan.md.claim"), "{}", { mode: 0o600 });
  assert.equal((await ok(["create", "orphan"], { input: doc(cwd) })).slug, "orphan-2");
});

test("create rejects incomplete, nested or oversized frontmatter and unsafe slugs", async t => {
  const { cwd, fails, store } = project(t);
  for (const key of ["contract", "created_at", "title", "summary", "keywords", "role", "transfer_state", "endpoint", "source_harness", "cwd"]) {
    await fails(new RegExp(key), ["create", "bad"], { input: doc(cwd, { [key]: undefined }) });
  }
  for (const [pattern, extra] of [[/contract/, { contract: "ce-handoff/v1" }], [/role/, { role: "boss" }],
    [/transfer_state/, { transfer_state: "done" }], [/created_at/, { created_at: "yesterday" }],
    [/created_at/, { created_at: "2026-02-31T03:04:05Z" }], [/created_at/, { created_at: "2026-01-02T24:00:00Z" }],
    [/created_at/, { created_at: "2026-01-02T03:04:05+01:00" }], [/cwd/, { cwd: "app" }],
    [/flat/, { team_runtime: { a: 1 } }], [/64 lines/, { summary: "x".repeat(17000) }]]) {
    await fails(pattern, ["create", "bad"], { input: doc(cwd, extra) });
  }
  await fails(/flat/, ["create", "bad"], { input: doc(cwd).replace('"Imports"', "Imports") });
  await fails(/flat/, ["create", "bad"], { input: doc(cwd).replace("role:", 'title: "again"\nrole:') });
  await fails(/body/, ["create", "bad"], { input: doc(cwd, {}, " \n") });
  await fails(/frontmatter/, ["create", "bad"], { input: "# Plain\n" });
  await fails(/slug/, ["create", "../escape"], { input: doc(cwd) });
  assert.equal(existsSync(store), false);
});

test("linked worktrees share one store and an off repository refuses every command", async t => {
  const { cwd, home, git, ok, fails } = project(t);
  const other = join(home, "linked");
  git("worktree", "add", "-q", "--detach", other);
  const { path } = await ok(["create", "imports"], { input: doc(cwd) });
  assert.equal((await ok(["read", "imports"], { from: other })).path, path);
  assert.equal((await ok(["read", path], { from: other })).managed, true);
  git("config", "railyard.off", join(cwd, ".git"));
  for (const args of [["create", "next"], ["list"], ["read", "imports"], ["claim", "imports", "a"], ["recover", "imports", "a"]]) {
    await fails(/repository-off/, args, { input: doc(cwd), from: other });
  }
});

test("projects outside Git use a private home store, an agreed directory or an explicit file", async t => {
  const { cwd, home, ok, fails } = project(t, { repository: false });
  assert.deepEqual(await ok(["list"]), { handoffs: [], skipped: [] });
  const { path } = await ok(["create", "notes"], { input: doc(cwd) });
  assert.ok(path.startsWith(join(home, ".railyard/handoffs/app-")));
  assert.equal((await ok(["claim", path, "next"])).action, "claimed");

  const dir = join(home, "agreed");
  await fails(/ENOENT/, ["create", "notes", "--dir", dir], { input: doc(cwd) });
  mkdirSync(dir, { mode: 0o700 });
  await ok(["create", "notes", "--dir", dir], { input: doc(cwd) });
  assert.equal((await ok(["list", "--dir", dir])).handoffs[0].status, "available");
  await fails(/absolute/, ["list", "--dir", "agreed"]);

  const out = join(home, "portable.md");
  await ok(["create", "notes", "--out", out], { input: doc(cwd) });
  assert.equal(statSync(out).mode & 0o777, 0o600);
  await fails(/EEXIST/, ["create", "notes", "--out", out], { input: doc(cwd) });
  await fails(/--out/, ["create", "notes", "--out", join(home, "b.md"), "--supersedes", "notes"], { input: doc(cwd) });
  const external = await ok(["read", out]);
  assert.equal(external.managed, false);
  assert.equal(external.status, "external");
  await fails(/stored handoff/, ["claim", out, "next"]);
  const plain = join(home, "plain.md");
  writeFileSync(plain, "# Other tool\n");
  assert.equal((await ok(["read", plain])).raw, "# Other tool\n");
});

test("a broken Git checkout never falls back to a second store", async t => {
  const { cwd, home, fails } = project(t, { repository: false });
  writeFileSync(join(cwd, ".git"), "gitdir: " + join(home, "missing") + "\n");
  await fails(/Check Git access/, ["create", "imports"], { input: doc(cwd) });
  assert.equal(existsSync(join(home, ".railyard")), false);
});

test("one resumer wins a race and the others see its claim", async t => {
  const { cwd, ok, run } = project(t);
  await ok(["create", "imports"], { input: doc(cwd) });
  const race = await Promise.all(["a", "b", "c", "d"].map(id =>
    run(["claim", "imports", id, "--harness", "codex", "--thread", "thread:" + id])));
  const [winner, ...extra] = race.filter(r => r.code === 0);
  assert.equal(extra.length, 0);
  const { claim } = winner.out;
  assert.equal(claim.harness, "codex");
  assert.equal(claim.threadId, "thread:" + claim.resumer);
  assert.ok(claim.claimedAt && claim.pid);
  assert.match(claim.generation, /^[a-f0-9-]{36}$/);
  for (const loser of race.filter(r => r !== winner)) {
    assert.equal(loser.code, 1);
    assert.equal(loser.out.action, "in-use");
    assert.deepEqual(loser.out.claim, claim);
  }
  assert.equal(statSync(winner.out.path + ".claim").mode & 0o777, 0o600);
  assert.deepEqual((await ok(["read", "imports"])).claim, claim);
});

test("recover needs the expected claim, keeps the previous one and respects a lock", async t => {
  const { cwd, ok, run, fails, store } = project(t);
  await ok(["create", "imports"], { input: doc(cwd) });
  const recover = (id, generation) => ["recover", "imports", id, "--expect-generation", generation];
  await fails(/expect-generation/, ["recover", "imports", "b"]);
  await fails(/Use claim/, recover("b", "unknown"));
  const { claim } = await ok(["claim", "imports", "a"]);
  const lock = join(store, "imports.md.lock");
  writeFileSync(lock, "");
  await fails(/imports\.md\.lock/, recover("b", claim.generation));
  assert.ok(existsSync(lock));
  assert.deepEqual((await ok(["read", "imports"])).claim, claim);
  rmSync(lock);
  const recovered = await ok(recover("b", claim.generation));
  assert.equal(recovered.claim.resumer, "b");
  assert.deepEqual(recovered.claim.recoveredFrom, claim);
  assert.deepEqual((await ok(["read", "imports"])).claim, recovered.claim);
  assert.equal(existsSync(lock), false);
  // C also verified A dead, but B already took over.
  const stale = await run(recover("c", claim.generation));
  assert.equal(stale.code, 1);
  assert.equal(stale.out.action, "stale");
  assert.deepEqual(stale.out.claim, recovered.claim);
  assert.deepEqual((await ok(["read", "imports"])).claim, recovered.claim);
  const race = await Promise.all(["d", "e", "f"].map(id => run(recover(id, recovered.claim.generation))));
  const winners = race.filter(r => r.code === 0);
  assert.equal(winners.length, 1);
  assert.deepEqual((await ok(["read", "imports"])).claim, winners[0].out.claim);
});

test("a superseded handoff points to its successor and cannot be claimed", async t => {
  const { cwd, ok, run, fails, store } = project(t);
  await ok(["create", "imports"], { input: doc(cwd) });
  await fails(/ENOENT/, ["create", "next", "--supersedes", "missing"], { input: doc(cwd) });
  assert.equal(existsSync(join(store, "next.md")), false);
  await ok(["create", "imports", "--supersedes", "imports"], { input: doc(cwd) });
  const old = await ok(["read", "imports"]);
  assert.equal(old.status, "superseded");
  assert.equal(old.supersededBy, "imports-2");
  const refused = await run(["claim", "imports", "a"]);
  assert.equal(refused.code, 1);
  assert.equal(refused.out.action, "superseded");
  await fails(/Already superseded/, ["create", "third", "--supersedes", "imports"], { input: doc(cwd) });
});

test("racing successors publish one claimable handoff and leave no debris", async t => {
  const { cwd, ok, run, store } = project(t);
  await ok(["create", "imports"], { input: doc(cwd) });
  const race = await Promise.all(["a", "b", "c"].map(slug =>
    run(["create", slug, "--supersedes", "imports"], { input: doc(cwd) })));
  const winners = race.filter(r => r.code === 0);
  assert.equal(winners.length, 1);
  const { slug } = winners[0].out;
  assert.deepEqual(readdirSync(store).sort(), [slug + ".md", "imports.md", "imports.md.superseded"].sort());
  assert.equal((await ok(["read", "imports"])).supersededBy, slug);
});

const fail = `throw Object.assign(Error("injected"), { code: "EIO" })`;

test("failed cleanup cannot undo a published successor", async t => {
  const { cwd, ok, run, store } = project(t);
  await ok(["create", "imports"], { input: doc(cwd) });
  const made = await run(["create", "next", "--supersedes", "imports"], { input: doc(cwd),
    preload: `fs.unlinkSync = file => { if (file.endsWith(".tmp")) ${fail}; unlinkSync(file); }` });
  assert.equal(made.code, 0);
  assert.equal(made.out.slug, "next");
  assert.match(made.stderr, /Could not remove .*EIO/);
  const old = await ok(["read", "imports"]);
  assert.equal(old.supersededBy, "next");
  assert.equal((await run(["claim", "imports", "a"])).out.action, "superseded");
  assert.equal((await ok(["claim", "next", "b"])).action, "claimed");
  assert.ok(existsSync(join(store, "next.md")));
});

test("readers see a supersession only once its successor exists", async t => {
  const { home, cwd, ok, run, store } = project(t);
  await ok(["create", "imports"], { input: doc(cwd) });
  const pause = join(home, "paused"), go = join(home, "go");
  const publish = end => run(["create", "next", "--supersedes", "imports"], { input: doc(cwd), preload:
    `fs.linkSync = (from, to) => { if (to.endsWith("/next.md")) { fs.writeFileSync(${JSON.stringify(pause)}, "");
      while (!existsSync(${JSON.stringify(go)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); ${end} }
      linkSync(from, to); }` });
  for (const end of [fail, ""]) {
    const publishing = publish(end);
    let ended = false;
    publishing.then(() => { ended = true; });
    while (!existsSync(pause) && !ended) await new Promise(done => setTimeout(done, 10));
    assert.ok(existsSync(join(store, "imports.md.superseded")));
    try {
      const during = await ok(["read", "imports"]);
      assert.equal(during.status, "available");
      assert.equal(during.supersededBy, null);
      assert.deepEqual((await ok(["list"])).handoffs.map(h => [h.slug, h.status]), [["imports", "available"]]);
    } finally {
      writeFileSync(go, "");
      await publishing;
    }
    assert.equal((await publishing).code, end ? 1 : 0);
    assert.equal((await ok(["read", "imports"])).supersededBy, end ? null : "next");
    if (end) assert.deepEqual(readdirSync(store), ["imports.md"]);
    rmSync(pause);
    rmSync(go);
  }
  // Deleting a finished successor must not revive the older handoff.
  rmSync(join(store, "next.md"));
  assert.equal((await ok(["read", "imports"])).status, "superseded");
  assert.equal((await run(["claim", "imports", "a"])).out.action, "superseded");
});

test("a closing delimiter cut off by the size limit is not accepted", async t => {
  const { cwd, ok, fails, store } = project(t);
  await ok(["create", "seed"], { input: doc(cwd) });
  // Pad so that byte 16384 falls right after the first three dashes.
  const sized = (tail, end) => {
    const base = doc(cwd, { summary: "" }, "").slice(0, -4);
    const padded = doc(cwd, { summary: "x".repeat(end - 3 - base.length) }, "").slice(0, -4);
    assert.equal(padded.length + 3, end);
    return padded + tail;
  };
  for (const [slug, tail] of [["glued", "---invalid\nbody\n"], ["cut", "---\nbody\n"], ["crlf", "---\r\nbody\n"]]) {
    writeFileSync(join(store, slug + ".md"), sized(tail, 16384), { mode: 0o600 });
    await fails(/frontmatter/, ["read", slug]);
    await fails(/frontmatter/, ["claim", slug, "a"]);
    await fails(/frontmatter/, ["create", "bad"], { input: sized(tail, 16384) });
  }
  const { handoffs, skipped } = await ok(["list"]);
  assert.deepEqual(handoffs.map(h => h.slug), ["seed"]);
  assert.deepEqual(skipped.sort(), ["crlf.md", "cut.md", "glued.md"]);
  // One byte earlier the whole delimiter line fits.
  await ok(["create", "fits"], { input: sized("---\nbody\n", 16383) });
  assert.ok((await ok(["list"])).handoffs.some(h => h.slug === "fits"));
});

test("a claim and a successor cannot both win the same handoff", async t => {
  const { cwd, ok, run, fails, store } = project(t);
  for (let round = 0; round < 6; round++) {
    const slug = "work-" + "abcdef"[round];
    await ok(["create", slug], { input: doc(cwd) });
    const [claimed, replaced] = await Promise.all([run(["claim", slug, "a"]),
      run(["create", "next-" + slug, "--supersedes", slug], { input: doc(cwd) })]);
    assert.equal([claimed, replaced].filter(r => r.code === 0).length, 1);
    assert.equal(existsSync(join(store, slug + ".md.claim")), claimed.code === 0);
    assert.equal(existsSync(join(store, "next-" + slug + ".md")), replaced.code === 0);
    assert.equal((await ok(["read", slug])).status, claimed.code === 0 ? "claimed" : "superseded");
  }
  await ok(["create", "mine"], { input: doc(cwd) });
  const { claim } = await ok(["claim", "mine", "a"]);
  const replace = generation => ["create", "later", "--supersedes", "mine", "--expect-generation", generation];
  await fails(/generation conflict/, ["create", "later", "--supersedes", "mine"], { input: doc(cwd) });
  await fails(/generation conflict/, replace("other"), { input: doc(cwd) });
  assert.equal(existsSync(join(store, "later.md")), false);
  assert.equal((await ok(replace(claim.generation), { input: doc(cwd) })).slug, "later");
});

test("an export cannot land inside the active store", async t => {
  const { home, cwd, ok, fails, store } = project(t);
  await ok(["create", "imports"], { input: doc(cwd) });
  mkdirSync(join(store, "nested"), { mode: 0o700 });
  symlinkSync(store, join(home, "alias"));
  for (const dir of [store, join(store, "nested"), join(home, "alias")]) {
    await fails(/outside the handoff store/, ["create", "copy", "--out", join(dir, "copy.md")], { input: doc(cwd) });
    assert.equal(existsSync(join(dir, "copy.md")), false);
  }
});

test("CRLF documents work and stored files need a body before use", async t => {
  const { cwd, ok, fails, store } = project(t);
  const crlf = doc(cwd).replaceAll("\n", "\r\n");
  const { path } = await ok(["create", "windows"], { input: crlf });
  assert.equal(readFileSync(path, "utf8"), crlf);
  assert.equal((await ok(["read", "windows"])).raw, crlf);
  assert.equal((await ok(["list"])).handoffs[0].metadata.title, "Imports");
  await ok(["claim", "windows", "a"]);
  for (const [slug, text] of [["header", doc(cwd, {}, "")], ["blank", doc(cwd, {}, "\n \n").replaceAll("\n", "\r\n")]]) {
    writeFileSync(join(store, slug + ".md"), text, { mode: 0o600 });
    await fails(/body/, ["read", slug]);
    await fails(/body/, ["claim", slug, "a"]);
    assert.equal(existsSync(join(store, slug + ".md.claim")), false);
  }
});

test("list ranks available work here first and never returns a body or follows links", async t => {
  const { home, cwd, git, ok, store } = project(t);
  const at = day => ({ created_at: `2026-01-0${day}T00:00:00Z` });
  const add = (slug, extra, body) => ok(["create", slug], { input: doc(cwd, extra, body) });
  await add("claimed", at(9));
  await ok(["claim", "claimed", "a"]);
  await add("older", at(1), "BODY-SECRET\n" + "x".repeat(300_000));
  await add("newer", at(2));
  await add("elsewhere", { ...at(8), cwd: "/elsewhere" });
  await add("moved", { ...at(3), cwd: "/moved", repo_root_sha: git("rev-list", "--max-parents=0", "HEAD") });
  const outside = join(home, "outside.md");
  writeFileSync(outside, doc(cwd), { mode: 0o600 });
  symlinkSync(outside, join(store, "linked.md"));
  writeFileSync(join(store, "loose.md"), doc(cwd));
  chmodSync(join(store, "loose.md"), 0o644);
  const result = await ok(["list"]);
  assert.deepEqual(result.handoffs.map(h => h.slug), ["moved", "newer", "older", "elsewhere", "claimed"]);
  assert.deepEqual(result.skipped.sort(), ["linked.md", "loose.md"]);
  assert.equal(result.handoffs.at(-1).claim.resumer, "a");
  assert.equal(result.handoffs[0].metadata.summary, "Resume: imports");
  assert.doesNotMatch(JSON.stringify(result), /BODY-SECRET/);
  assert.equal((await ok(["list", "--repo", "/elsewhere"])).handoffs[0].slug, "elsewhere");
});

test("shared permissions and symlinks stop reads, claims and stores", async t => {
  const { home, cwd, ok, fails, store } = project(t);
  const { path } = await ok(["create", "imports"], { input: doc(cwd) });
  chmodSync(path, 0o644);
  await fails(/0600/, ["read", "imports"]);
  await fails(/0600/, ["claim", "imports", "a"]);
  chmodSync(path, 0o600);
  symlinkSync(path, join(store, "linked.md"));
  await fails(/ELOOP/, ["read", "linked"]);
  await ok(["claim", "imports", "a"]);
  chmodSync(path + ".claim", 0o644);
  await fails(/0600/, ["claim", "imports", "b"]);
  chmodSync(store, 0o755);
  await fails(/0700/, ["list"]);
  chmodSync(store, 0o700);
  symlinkSync(store, join(home, "alias"));
  await fails(/0700/, ["list", "--dir", join(home, "alias")]);
});

test("source_thread_title is optional, exposed in list metadata and validated", async t => {
  const { cwd, ok, fails, store } = project(t);
  const title = "⏳ Fix OAuth refresh (PR #42)";
  await ok(["create", "titled"], { input: doc(cwd, { source_thread_title: title }) });
  assert.equal((await ok(["list"])).handoffs[0].metadata.source_thread_title, title);
  assert.match((await ok(["read", "titled"])).raw, /source_thread_title: "⏳ Fix OAuth refresh \(PR #42\)"/);
  for (const bad of ["", "   ", ["a"], "line1\nline2", "bad\tcontrol"]) {
    await fails(/source_thread_title/, ["create", "bad"], { input: doc(cwd, { source_thread_title: bad }) });
  }
  writeFileSync(join(store, "tampered.md"), doc(cwd, { source_thread_title: "   " }), { mode: 0o600 });
  await fails(/source_thread_title/, ["read", "tampered"]);
  await fails(/source_thread_title/, ["claim", "tampered", "a"]);
  const listed = await ok(["list"]);
  assert.deepEqual(listed.handoffs.map(h => h.slug), ["titled"]);
  assert.deepEqual(listed.skipped, ["tampered.md"]);
});
