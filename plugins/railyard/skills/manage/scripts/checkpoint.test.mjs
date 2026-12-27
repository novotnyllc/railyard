import test from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), "manage-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args) => execFileSync("git", args, { cwd, env, stdio: "pipe" });
  function run(args, input = "", dir = cwd) {
    const [command, store] = args.split(" --dir ");
    const options = store ? ["--dir", store] : [];
    const result = promisify(execFile)(process.execPath,
      [join(import.meta.dirname, "checkpoint.mjs"), ...command.split(" "), ...options], { cwd: dir, env });
    result.child.stdin.end(input);
    return result.then(({ stdout }) => {
      const [revision, owner, , ...body] = stdout.split("\n");
      return { revision: revision.slice(10), owner: owner.slice(7), body: body.join("\n") };
    });
  }
  git("init", "-q");
  return { cwd, git, run };
}

test("linked worktrees share one initiative, exclusive init and one successor", async (t) => {
  const { git, cwd, run } = project(t);
  git("-c", "user.name=Fixture", "-c", "user.email=fixture", "commit", "--no-gpg-sign", "--allow-empty", "-m", "base");
  const other = join(cwd, "linked");
  git("worktree", "add", "--detach", other);
  const body = "# Hold delivery\nA1 reserved, writer w, launch unknown, 2 units left\n";
  const first = await run("init app pm", body);
  await assert.rejects(run("init app duplicate", "other", other), /EEXIST/);
  assert.deepEqual(await run("read app", "", other), { ...first, body });
  await assert.rejects(run("claim app " + first.revision + " pm2"), /release/);
  const release = await run(`release app ${first.revision} ${first.owner}`);
  await assert.rejects(run(`write app ${release.revision} released`, "late"), /Ownership/);
  await assert.rejects(run(`recover app ${release.revision} pm`), /recovery/);
  const race = await Promise.allSettled([run(`claim app ${release.revision} pm`),
    run(`claim app ${release.revision} next`, "", other)]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  const now = await run("read app");
  assert.equal(now.body, body);
  assert.notEqual(now.owner, first.owner);
  await assert.rejects(run(`write app ${now.revision} ${first.owner}`, "late"), /Ownership/);
  git("config", "railyard.off", join(cwd, ".git"));
  await assert.rejects(run("read app", "", other), /repository-off/);
});

test("reserve once, preserve a pause on late completion and fence a lost PM", async (t) => {
  const { run } = project(t);
  const start = await run("init app pm", "ready");
  const write = (snapshot, body) => run(`write app ${snapshot.revision} ${snapshot.owner}`, body);
  const race = await Promise.allSettled(["A", "B"].map(id => write(start, "reserved " + id)));
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  const reserved = await run("read app");
  const pause = await write(reserved, "paused\n" + reserved.body);
  await assert.rejects(write(reserved, "complete"), /Revision/);
  const restored = await run(`recover app ${pause.revision} pm`);
  await assert.rejects(write({ ...pause, revision: restored.revision }, "complete"), /Ownership/);
  assert.equal((await run("read app")).body, "paused\n" + reserved.body);
  await assert.rejects(write(restored, "  "), /Markdown/);
  await write(restored, "A1 stopped, A2 reserved");
  await assert.rejects(write(restored, "A1 complete"), /Revision/);
  assert.equal((await run("read app")).body, "A1 stopped, A2 reserved");
});

test("interrupted staging never replaces a checkpoint or silently forks a store", async (t) => {
  const { cwd, run } = project(t);
  const dir = join(cwd, "outside");
  await assert.rejects(run("init app pm --dir " + dir, "new"), /ENOENT/);
  await assert.rejects(run("read app"), /ENOENT/);
  const first = await run("init app pm", "original");
  const file = join(cwd, ".git/railyard/manage/app.md");
  writeFileSync(file + ".lock", "incomplete");
  await assert.rejects(run(`write app ${first.revision} ${first.owner}`, "new"), /EEXIST/);
  assert.equal((await run("read app")).body, "original");
  symlinkSync(file, join(cwd, ".git/railyard/manage/other.md"));
  await assert.rejects(run("read other"), /private checkpoint/);
  chmodSync(file, 0o644);
  await assert.rejects(run("read app"), /private checkpoint/);
});

test("non-Git projects require an explicit private store", async (t) => {
  const { run } = project(t);
  const dir = mkdtempSync(join(tmpdir(), "manage-store-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await assert.rejects(run("init app pm", "brief", dir), /Check Git access.*--dir.*second store/);
  await run("init app pm --dir " + dir, "brief", dir);
  assert.equal((await run("read app --dir " + dir, "", dir)).body, "brief");
  await assert.rejects(run("read ../app --dir " + dir, "", dir), /slug/);
});
