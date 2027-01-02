import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "t3-settle-check.mjs");
const THREAD_ID = "thread-root-1";
const SQLITE_WARNING = /^\(node:\d+\) ExperimentalWarning: SQLite is an experimental feature[\s\S]*?\n/;

function makeFixture(t, setup) {
  const home = mkdtempSync(path.join(tmpdir(), "t3-settle-check-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const userData = path.join(home, "userdata");
  mkdirSync(userData, { recursive: true });
  const dbPath = path.join(userData, "statev2.sqlite");
  if (setup) {
    const db = new DatabaseSync(dbPath);
    try {
      db.exec(`
        CREATE TABLE orchestration_v2_projection_threads (
          thread_id TEXT NOT NULL,
          archived_at TEXT,
          deleted_at TEXT,
          payload_json TEXT NOT NULL
        );
      `);
      setup(db);
    } finally {
      db.close();
    }
  }
  return { home, dbPath };
}

function rootPayload(overrides = {}) {
  return {
    id: THREAD_ID,
    lineage: {
      parentThreadId: null,
      relationshipToParent: null,
      rootThreadId: THREAD_ID,
    },
    ...overrides,
  };
}

function insertRow(db, { threadId = THREAD_ID, archivedAt = null, deletedAt = null, payload }) {
  db.prepare(
    "INSERT INTO orchestration_v2_projection_threads (thread_id, archived_at, deleted_at, payload_json) VALUES (?, ?, ?, ?)"
  ).run(threadId, archivedAt, deletedAt, typeof payload === "string" ? payload : JSON.stringify(payload));
}

function runCheck(envOverrides = {}, args = []) {
  const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", script, ...args], {
    encoding: "utf8",
    timeout: 5000,
    env: {
      ...process.env,
      T3CODE_HOME: "",
      T3CODE_THREAD_ID: THREAD_ID,
      ...envOverrides,
    },
  });
  assert.ifError(r.error);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr.replace(SQLITE_WARNING, ""), "");
  return r.stdout;
}

test("evaluates payload flags, lineage, identity and row state", (t) => {
  const cases = [
    ["omitted optional flags", { payload: rootPayload() }, "clear\n"],
    ["explicit null optional flags", {
      payload: rootPayload({
        captain: null,
        delegatedFrom: null,
        autoSettleDisabledAt: null,
        pinnedAt: null,
        snoozedAt: null,
        snoozedUntil: null,
        settledOverride: null,
      }),
    }, "clear\n"],
    ["active captain", { payload: rootPayload({ captain: { promotedAt: "2027-01-01T00:00:00Z" } }) }, "hold\n"],
    ["former captain", { payload: rootPayload({ captain: null, captainEndedAt: "2027-01-02T00:00:00Z" }) }, "clear\n"],
    ["linked worker with local root lineage", { payload: rootPayload({ delegatedFrom: { environmentId: "remote", threadId: "parent", title: "Work" } }) }, "hold\n"],
    ["autoSettleDisabledAt (Never)", { payload: rootPayload({ autoSettleDisabledAt: "2026-01-01T00:00:00.000Z" }) }, "hold\n"],
    ["pinnedAt", { payload: rootPayload({ pinnedAt: "2026-01-01T00:00:00.000Z" }) }, "hold\n"],
    ["snoozedAt", { payload: rootPayload({ snoozedAt: "2026-01-01T00:00:00.000Z" }) }, "hold\n"],
    ["snoozedUntil", { payload: rootPayload({ snoozedUntil: "2026-01-02T00:00:00.000Z" }) }, "hold\n"],
    ["settledOverride", { payload: rootPayload({ settledOverride: "keep_open" }) }, "hold\n"],
    ["child thread", { payload: rootPayload({ lineage: { parentThreadId: "parent-1", relationshipToParent: "subagent", rootThreadId: "parent-1" } }) }, "hold\n"],
    ["non-null relationship", { payload: rootPayload({ lineage: { parentThreadId: null, relationshipToParent: "subagent", rootThreadId: THREAD_ID } }) }, "hold\n"],
    ["mismatched rootThreadId", { payload: rootPayload({ lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: "other-root" } }) }, "hold\n"],
    ["missing parentThreadId", { payload: rootPayload({ lineage: { relationshipToParent: null, rootThreadId: THREAD_ID } }) }, "hold\n"],
    ["null lineage", { payload: rootPayload({ lineage: null }) }, "hold\n"],
    ["wrong payload id", { payload: rootPayload({ id: "different-id" }) }, "hold\n"],
    ["archived row", { archivedAt: "2026-01-01T00:00:00.000Z", payload: rootPayload() }, "hold\n"],
    ["deleted row", { deletedAt: "2026-01-01T00:00:00.000Z", payload: rootPayload() }, "hold\n"],
    ["malformed json", { payload: "{broken" }, "hold\n"],
  ];
  for (const [label, row, expected] of cases) {
    const { home, dbPath } = makeFixture(t, (db) => insertRow(db, row));
    const before = readFileSync(dbPath);
    assert.equal(runCheck({ T3CODE_HOME: home }), expected, label);
    assert.deepEqual(readFileSync(dbPath), before, `${label} must not write`);
  }
});

test("holds on duplicate rows, missing or corrupt db, legacy schema, bad env, or extra args", (t) => {
  const duplicate = makeFixture(t, (db) => {
    insertRow(db, { payload: rootPayload() });
    insertRow(db, { payload: rootPayload() });
  });
  assert.equal(runCheck({ T3CODE_HOME: duplicate.home }), "hold\n");

  const empty = makeFixture(t);
  assert.equal(runCheck({ T3CODE_HOME: empty.home }), "hold\n");

  const corrupt = makeFixture(t);
  writeFileSync(corrupt.dbPath, "not a sqlite database");
  assert.equal(runCheck({ T3CODE_HOME: corrupt.home }), "hold\n");

  const legacyOnly = mkdtempSync(path.join(tmpdir(), "t3-settle-legacy-"));
  t.after(() => rmSync(legacyOnly, { recursive: true, force: true }));
  mkdirSync(path.join(legacyOnly, "userdata"), { recursive: true });
  const ldb = new DatabaseSync(path.join(legacyOnly, "userdata", "statev2.sqlite"));
  ldb.exec("CREATE TABLE projection_threads (thread_id TEXT, payload_json TEXT);");
  ldb.prepare("INSERT INTO projection_threads VALUES (?, ?)").run(THREAD_ID, JSON.stringify(rootPayload()));
  ldb.close();
  assert.equal(runCheck({ T3CODE_HOME: legacyOnly }), "hold\n");

  const valid = makeFixture(t, (db) => insertRow(db, { payload: rootPayload() }));
  assert.equal(runCheck({ T3CODE_HOME: valid.home, T3CODE_THREAD_ID: "" }), "hold\n");
  assert.equal(runCheck({ T3CODE_HOME: "relative/path" }), "hold\n");
  assert.equal(runCheck({ T3CODE_HOME: valid.home }, ["other-thread-id"]), "hold\n");
});
