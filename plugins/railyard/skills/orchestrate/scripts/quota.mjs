// Consume the shared OCX snapshot on stdin. Never log or persist the roster.
import { readFileSync } from "node:fs";

const checkpoints = new Map([
  ["inquiry", 20], ["mechanical", 40], ["routine", 75], ["complex", 150], ["review", 40],
]);

function pace(snapshot) {
  const { accounts, notes } = snapshot ?? {};
  const unknown = { mode: "unknown" };
  // Direct mode can report an active pool selection that does not serve requests.
  if (!Array.isArray(accounts) || !Array.isArray(notes) || notes.length) return unknown;
  const active = accounts.filter(row => row?.provider === "openai" && row.type === "codex" && row.active === true);
  if (active.length !== 1) return unknown;
  const [row] = active;
  if (row.health !== "Healthy" || row.paused || row.needsReauth || row.validationPending || row.selectionExcludedReason ||
      row.quotaUnavailable || row.weeklyQuotaConflicts?.length) return unknown;

  const { weeklyPercent: used, weeklyResetAt: reset } = row.quota ?? {};
  const week = 7 * 24 * 3600;
  if (!Number.isFinite(used) || used < 0 || used > 100 || !Number.isSafeInteger(reset)) return unknown;
  const seconds = reset - Math.floor(Date.now() / 1000);
  if (seconds <= 0 || seconds > week) return unknown;

  const remaining = 100 - used;
  const modes = ["balanced", "prefer-alternates", "reserve", "finish"];
  const band = remaining > 50 ? 0 : remaining >= 25 ? 1 : remaining >= 10 ? 2 : 3;
  const behind = remaining / 100 < seconds / week;
  return { mode: modes[Math.min(3, band + Number(behind))], remaining, reset, behind };
}

function perChange(cohort) {
  const { accepted, consumption } = cohort ?? {};
  if (Number.isSafeInteger(accepted) && accepted > 0 && Number.isFinite(consumption) && consumption >= 0) {
    return consumption / accepted;
  }
}

function compare(data) {
  const before = perChange(data?.baseline);
  const after = perChange(data?.current);
  const savings = 100 - (after / before) * 100;
  // Compare the same value we report, removing floating-point noise at the thresholds.
  const savingsPercent = Number.isFinite(savings) ? Number(savings.toFixed(12)) : null;
  const qualified = savingsPercent !== null && data?.qualityPreserved === true;
  return {
    savingsPercent,
    minimumMet: qualified && savingsPercent >= 50,
    targetMet: qualified && savingsPercent >= 70,
  };
}

const [work, count] = process.argv.slice(2);
let data;
try {
  data = JSON.parse(readFileSync(0, "utf8"));
} catch {
  // A failed producer or malformed snapshot carries no evidence.
}
if (work === "compare") {
  console.log(JSON.stringify(compare(data)));
} else if (checkpoints.has(work) && (count === undefined || /^\d+$/.test(count))) {
  const checkpoint = checkpoints.get(work);
  const reassess = count === undefined ? null : Number(count) >= checkpoint;
  console.log(JSON.stringify({ ...pace(data), checkpoint, reassess }));
} else {
  console.error("Expected inquiry|mechanical|routine|complex|review [requests], or compare");
  process.exitCode = 2;
}
