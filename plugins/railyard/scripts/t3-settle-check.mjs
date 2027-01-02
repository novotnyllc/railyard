#!/usr/bin/env node
// Checks whether the current top-level T3 thread permits auto-settlement.
// Read-only single-row lookup in statev2.sqlite; outputs only "clear" or "hold".
import { statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

function isPlain(value) {
  return typeof value === "string" && value.length > 0 && value.trim() === value && !/[\u0000-\u001f\u007f]/.test(value);
}

function check() {
  if (process.argv.length > 2) return false;
  const threadId = process.env.T3CODE_THREAD_ID;
  if (!isPlain(threadId)) return false;

  const configuredHome = process.env.T3CODE_HOME;
  let t3Home;
  if (configuredHome !== undefined && configuredHome !== "") {
    if (!isPlain(configuredHome) || !path.isAbsolute(configuredHome)) return false;
    t3Home = configuredHome;
  } else {
    t3Home = path.join(homedir(), ".t3");
  }

  const dbPath = path.join(t3Home, "userdata", "statev2.sqlite");
  try {
    if (!statSync(dbPath).isFile()) return false;
  } catch {
    return false;
  }

  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const stmt = db.prepare(`
      SELECT
        json_type(payload_json) AS payload_type,
        json_extract(payload_json, '$.id') AS id,
        json_type(payload_json, '$.lineage') AS lineage_type,
        json_type(payload_json, '$.lineage.parentThreadId') AS parent_type,
        json_type(payload_json, '$.lineage.relationshipToParent') AS rel_type,
        json_extract(payload_json, '$.lineage.rootThreadId') AS root_id,
        json_extract(payload_json, '$.captain') IS NULL AND
          json_extract(payload_json, '$.delegatedFrom') IS NULL AS ordinary_root,
        json_extract(payload_json, '$.autoSettleDisabledAt') AS auto_settle_disabled_at,
        json_extract(payload_json, '$.pinnedAt') AS pinned_at,
        json_extract(payload_json, '$.snoozedAt') AS snoozed_at,
        json_extract(payload_json, '$.snoozedUntil') AS snoozed_until,
        json_extract(payload_json, '$.settledOverride') AS settled_override
      FROM orchestration_v2_projection_threads
      WHERE thread_id = ? AND archived_at IS NULL AND deleted_at IS NULL
      LIMIT 2
    `);
    const rows = stmt.all(threadId);
    if (rows.length !== 1) return false;
    const row = rows[0];
    return (
      row.payload_type === "object" &&
      row.id === threadId &&
      row.lineage_type === "object" &&
      row.parent_type === "null" &&
      row.rel_type === "null" &&
      row.root_id === threadId &&
      row.ordinary_root === 1 &&
      row.auto_settle_disabled_at === null &&
      row.pinned_at === null &&
      row.snoozed_at === null &&
      row.snoozed_until === null &&
      row.settled_override === null
    );
  } catch {
    return false;
  } finally {
    try {
      db?.close();
    } catch {}
  }
}

process.stdout.write(check() ? "clear\n" : "hold\n");
