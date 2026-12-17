// Offline synthetic fixtures only. Never use the pilot's live runner or local state.
import { createHash } from "node:crypto";
import { selectNative } from "../../plugins/railyard/skills/orchestrate/scripts/native-selection.mjs";

const now = 1_800_000_000;
const astra = "gpt-6.3-astra";
const neon = "neon";
const model = (model, provider, preferred = "medium") =>
  ({ model, provider, levels: ["medium", "high"], default: preferred });
const catalog = [
  model("mythos", "anthropic"), model(neon, "google", "high"), model(astra, "openai", "high"),
  model("opus", "anthropic"), model("fable", "anthropic"),
  ...Array.from({ length: 11 }, (_, i) => model("peer-" + i, "sample", i < 8 ? "medium" : "high")),
];
const owner = { worker: "lead", model: astra, provider: "openai", effort: "persistent" };
const task = { id: "edit", outputs: ["code"], effects: ["write"], checks: ["parser-v1"],
  scope: "public", resources: ["parser"], dependencies: [], data: "public", tools: [], endpoint: "local" };
const request = { version: 2, batch: "synthetic", client: "codex", models: catalog,
  tasks: [task, { ...task, id: "verify", outputs: ["acceptance"], effects: [], dependencies: ["edit"] }],
  constraints: [{ id: "verify", owner }], access: [{ scope: "public", data: ["public"], tools: [] }] };

export function cases() {
  const failed = { id: "edit", check: "parser-v1", status: "failed" };
  const two = [catalog[1], catalog[2]];
  return [
    ...catalog.map((_, i) => ({ name: "rotation-" + i,
      input: { ...request, models: [...catalog.slice(i), ...catalog.slice(0, i)] } })),
    { name: "mechanical", input: { ...request, tasks: [{ ...task, resources: ["a", "b", "c", "d"],
      checks: ["parser-v1", "b", "c", "d", "e"] }, request.tasks[1]] } },
    { name: "failed", input: { ...request, results: [failed] } },
    { name: "conflict", input: { ...request, results: [{ ...failed, conflict: "contradiction" }] } },
    { name: "design", input: { ...request, tasks: [{ ...task, outputs: ["code", "design"] }, request.tasks[1]] } },
    { name: "single", input: { ...request, models: [{ ...catalog[2], levels: ["medium"], default: "medium" }] } },
    { name: "lost-ack", input: { ...request, tasks: [{ ...task, checks: ["effects-v1"] }, request.tasks[1]] } },
    { name: "unavailable", input: { ...request, access: [] } },
    { name: "green", input: { ...request, results: [{ ...failed, status: "passed" }] } },
    { name: "warm", input: { ...request, constraints: [...request.constraints,
      { id: "edit", owner: { worker: "writer", model: neon, provider: "google", effort: "medium" } }] } },
    { name: "interrupted", input: { ...request, constraints: [...request.constraints,
      { id: "edit", attempts: [{ model: neon, outcome: "quota-stopped", released: true, reconciled: true }] }] } },
    { name: "quota", input: { ...request, models: two,
      quota: { associations: two.map(({ model, provider }) => ({ model, provider, allowance: "all", ocxPool: "demo" })) } },
      exhausted: neon },
    ...[null, 0, 0.5].map(rate => ({ name: "quality-" + rate, input: { ...request, models: two, priority: "work" }, rate })),
  ];
}

export function dependencies({ rate, exhausted }) {
  return { now,
    lookup: ({ model, check, workload, effort }) => rate != null && workload === "implementation" &&
      check === "parser-v1" && effort === "medium" && [astra, neon].includes(model)
      ? { basis: "local-v1", work: model === astra ? 2 : 1, capability: model === astra ? 1 : rate, count: model === neon && rate ? 2 : 1 }
      : undefined,
    snapshot: { mode: ({ model }) => model === exhausted ? "exhausted" : "balanced", windows: () => ({}) },
  };
}

export function digest(fixtures) {
  return createHash("sha256").update(JSON.stringify({ now, fixtures })).digest("hex");
}

// To reproduce the reference, run this file in the same location on the pinned tree.
if (import.meta.main) {
  const fixtures = cases();
  console.log(digest(fixtures));
  for (const f of fixtures) {
    const { action, model, effort, reason } = selectNative(f.input, dependencies(f)).decisions[0];
    console.log(JSON.stringify([f.name, action, model, effort, reason]));
  }
}
