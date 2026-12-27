import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("native specialist releases and standalone Codex lifecycle", () => {
  const suite = fileURLToPath(new URL("./agents_test.py", import.meta.url));
  const run = spawnSync("python3", ["-B", suite], { encoding: "utf8", timeout: 90_000 });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});
