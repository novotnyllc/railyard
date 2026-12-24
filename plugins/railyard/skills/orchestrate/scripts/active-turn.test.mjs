import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const id = randomUUID(), turn = randomUUID(), next = randomUUID();
const meta = { type: "session_meta", payload: { id, model_provider: "openai" } };
const event = (type, turn_id = turn) => ({ type: "event_msg", payload: { type, turn_id } });
const start = event("task_started");
const context = (fields = {}) => ({ type: "turn_context", payload: {
  turn_id: turn, model: "gpt-6-astra", effort: "high", cyber_access_program: "daybreak_blue", ...fields,
} });
const blue = { provider: "openai", model: "gpt-6-astra", effort: "high", program: "daybreak_blue" };
const path = join(import.meta.dirname, "active-turn.mjs");

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "active-turn-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const dir = join(home, "sessions", "2026", "01", "02");
  mkdirSync(dir, { recursive: true });
  const file = (thread = id, time = "00-00-00") => join(dir, `rollout-2026-01-02T${time}-${thread}.jsonl`);
  function read(records, status = 0, thread = id) {
    if (records) writeFileSync(file(), records.map(r => typeof r === "string" ? r : JSON.stringify(r)).join("\n") + "\n");
    const run = spawnSync(process.execPath, [path], {
      env: { CODEX_HOME: home, CODEX_THREAD_ID: thread }, encoding: "utf8", timeout: 5000,
    });
    assert.equal(run.status, status);
    assert.equal(run.stderr, "");
    return JSON.parse(run.stdout);
  }
  return { file, read };
}

test("active turn reads only the current session and projects settings without transcript text", t => {
  const { read, file } = fixture(t);
  writeFileSync(file(randomUUID()), "unrelated");
  const text = JSON.stringify(context({ cyber_access_program: "standard" }));
  const message = { type: "response_item", payload: { type: "message", content: text } };
  assert.deepEqual(read([meta, start, message]), {});
  assert.deepEqual(read([meta, start, context({ instructions: "private" }), message]), blue);
  assert.deepEqual(read([meta, start, context(), event("task_complete"), event("task_started", next),
    context({ turn_id: next, cyber_access_program: "standard" })]), { ...blue, program: "standard" });
  assert.deepEqual(read([meta, start, context(), context({ model: "other" }), event("turn_aborted"),
    event("task_started", next), context({ turn_id: next })]), blue);
});

test("active turn rejects stale, ended or incomplete metadata", t => {
  const { read } = fixture(t);
  for (const records of [
    [start, context()], [meta, context()],
    [meta, start, context(), event("task_started", next)], [meta, start, context(), event("task_complete")],
    [meta, start, context(), event("turn_aborted")], [meta, start, context(), '{"type":"event_msg"'],
    [meta, start, context({ cyber_access_program: undefined })], [meta, start, context({ effort: undefined })],
    [meta, start, context({ model: "private text" })],
  ]) assert.deepEqual(read(records), {});
});

test("active turn distinguishes conflicts from a missing program", t => {
  const { read } = fixture(t);
  for (const records of [
    [meta, start, context({ turn_id: next })], [meta, start, context(), event("task_complete"), start, context()],
    [meta, start, context(), context({ cyber_access_program: "standard" })],
    [meta, start, context({ effort: undefined, cyber_access_program: "standard" }), context()],
    [meta, start, context(), context({ model: "other" })], [meta, start, context({ model_provider: "other" })],
    [{ type: "session_meta", payload: { ...meta.payload, id: next } }, start, context()],
  ]) assert.deepEqual(read(records, 2), {});
});

test("active turn rejects ambiguous files, symlinks and non-UUID thread selectors", t => {
  const { read, file } = fixture(t);
  assert.deepEqual(read(), {});
  assert.deepEqual(read([meta, start, context()], 0, "*"), {});
  const duplicate = file(id, "00-00-01");
  writeFileSync(duplicate, [meta, start, context()].map(r => JSON.stringify(r)).join("\n") + "\n");
  assert.deepEqual(read(undefined, 2), {});
  if (process.platform !== "win32") {
    const target = file(randomUUID());
    renameSync(duplicate, target);
    rmSync(file());
    symlinkSync(target, file());
    assert.deepEqual(read(), {});
  }
});
