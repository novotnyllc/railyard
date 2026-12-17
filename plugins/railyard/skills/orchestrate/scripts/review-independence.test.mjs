import assert from "node:assert/strict";
import { test } from "node:test";
import { selectNative } from "./native-selection.mjs";

function reviewAfterTransfer({ worker = "first", passed = false, indirect = false, unrelated = false, quota = false } = {}) {
  const task = (id, output, dependencies = []) => ({
    id, scope: "repo", data: "private", tools: ["git"], endpoint: "local", outputs: [output],
    checks: ["case-v1"], dependencies, effects: output === "code" ? ["write"] : [],
  });
  const tasks = [task("edit", "code")];
  if (indirect) tasks.push(task("check", "check", ["edit"]));
  tasks.push(task("review", "finding", unrelated ? [] : [indirect ? "check" : "edit"]));
  const astra = { model: "gpt-6.3-astra", provider: "openai", effort: "high" };
  const first = { model: astra.model, effort: astra.effort, worker: "first", job: "job", revision: "rev",
    checkpoint: "one", change: "change1", outcome: "checkpoint-released" };
  if (quota) Object.assign(first, { outcome: "quota-stopped", released: true, reconciled: true });
  const constraints = [
    { id: "edit", attempts: [first], owner: { worker: "second", model: "example/worker", effort: "medium" } },
    { id: "review", owner: { ...astra, worker, independent: true } },
  ];
  const results = tasks.filter(t => passed || t.id !== "review").map(({ id }) => ({ id, check: "case-v1", status: "passed" }));
  const input = { version: 2, client: "codex", batch: "batch", tasks, constraints, results,
    access: [{ scope: "repo", tools: ["git"], data: ["private"] }] };
  const adaptive = { evidence: [{ id: "edit", job: first.job }] };
  function run() {
    const { decisions } = selectNative(input, { adaptive, lookup: () => undefined });
    assert.equal(decisions.find(d => d.ids.includes("edit")).action, "reuse");
    return decisions.find(d => d.ids.includes("review"));
  }
  return { run, attempts: constraints[0].attempts };
}

for (const passed of [false, true]) {
  test(`reviewer independence precedes ${passed ? "reuse" : "retention"} after a writer transfer`, () => {
    for (const indirect of [false, true]) {
      for (const quota of [false, true]) {
        const { run, attempts } = reviewAfterTransfer({ passed, indirect, quota });
        const check = () => {
          const review = run();
          assert.equal(review.action, "blocked");
          assert.equal(review.reason, "independent-review");
          assert.equal(review.args, undefined);
        };
        check();
        // A subsequent handoff cannot erase an earlier contribution.
        attempts.push({ ...attempts[0], worker: "later", checkpoint: "two", change: "change2", model: "example/later" });
        check();
      }
    }
    assert.equal(reviewAfterTransfer({ passed, worker: "second" }).run().reason, "independent-review");
    for (const control of [{ worker: "independent" }, { unrelated: true }]) {
      assert.equal(reviewAfterTransfer({ passed, ...control }).run().action, passed ? "reuse" : "retain");
    }
  });
}
