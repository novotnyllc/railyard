// Validate a structured optimization brief locally. Never execute prompt text.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const present = value => typeof value === "string" && value.trim().length > 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const key = change => change.trim().toLowerCase();

function assess(brief) {
  if (brief?.authorized !== true || brief.unblocked !== true) {
    return { decision: "blocked", reason: "authority-or-blocker" };
  }
  if (brief.longOptimization !== true) return { decision: "bounded", reason: "task" };

  const { baseline, direction, target, maxAttempts, maxStalled, trials, next } = brief;
  const missing = ["scope", "metric", "measure", "quality"].filter(field => !present(brief[field]));
  if (!["increase", "decrease"].includes(direction)) missing.push("direction");
  if (!Number.isFinite(target)) missing.push("target");
  if (!positive(maxAttempts)) missing.push("maxAttempts");
  if (!positive(maxStalled) || maxStalled > maxAttempts) missing.push("maxStalled");
  if (!Array.isArray(trials)) missing.push("trials");
  if (missing.length) return { decision: "bounded", missing };

  if (baseline === null && !trials.length) {
    if (next !== undefined && !present(next)) return { decision: "bounded", missing: ["next"] };
    return { decision: "measure-once" };
  }
  if (!Number.isFinite(baseline)) return { decision: "bounded", missing: ["baseline"] };

  const sign = direction === "increase" ? 1 : -1;
  let best = baseline;
  let stalled = 0;
  const seen = new Set();
  if (sign * best >= sign * target) return { decision: "stop", reason: "target" };

  for (const trial of trials) {
    if (!present(trial?.change) || !Number.isFinite(trial.value)) {
      return { decision: "blocked", reason: "unverified" };
    }
    if (trial.passed !== true) return { decision: "stop", reason: "quality" };
    if (seen.has(key(trial.change))) return { decision: "stop", reason: "repeat" };
    seen.add(key(trial.change));
    if (sign * trial.value >= sign * target) return { decision: "stop", reason: "target" };
    if (sign * trial.value > sign * best) {
      best = trial.value;
      stalled = 0;
    } else if (++stalled >= maxStalled) {
      return { decision: "stop", reason: "stalled" };
    }
    if (seen.size >= maxAttempts) return { decision: "stop", reason: "budget" };
  }

  if (!present(next)) return { decision: "bounded", missing: ["next"] };
  if (seen.has(key(next))) return { decision: "stop", reason: "repeat" };
  return { decision: "persistent", best, attemptsLeft: maxAttempts - trials.length, stalled };
}


// Only the caller can attest to authority and the actual execution history.
function repair({ brief, evidence }) {
  if (brief?.authorized !== true || brief.unblocked !== true || brief.longOptimization !== true) {
    return assess(brief);
  }
  const repaired = {};
  for (const field of ["authorized", "unblocked", "longOptimization", "trials", "scope", "metric",
    "measure", "quality", "direction", "target", "maxAttempts", "maxStalled", "baseline", "next"]) {
    const known = evidence?.[field];
    const absent = (field === "baseline" && brief[field] === null) ||
      (typeof brief[field] === "string" && !brief[field].trim());
    const original = absent ? undefined : brief[field];
    if (known !== undefined && original !== undefined && !isDeepStrictEqual(original, known)) {
      return { decision: "blocked", conflict: field };
    }
    repaired[field] = original === undefined && field !== "trials" ? known : original;
  }
  if (repaired.maxStalled === undefined && positive(repaired.maxAttempts)) {
    repaired.maxStalled = Math.min(2, repaired.maxAttempts);
  }
  if (repaired.baseline === undefined) repaired.baseline = null;

  const result = assess(repaired);
  if (!["persistent", "measure-once"].includes(result.decision)) return result;
  // Keep the full history local. Send only the remaining budget and current experiment.
  const { trials, ...plan } = repaired;
  repaired.trials = trials.map(({ change, value, passed }) => ({ change, value, passed }));
  const instruction = result.decision === "measure-once"
    ? "Measure and verify baseline once at ordinary effort. Stop before making changes."
    : "Run only the next experiment in scope. Verify quality, measure by the protocol and compare with the best verified value. " +
      "Stop on target, failed checks, limits, stalled progress or blockers. Never repeat completed proof. " +
      "Return evidence and recheck before continuing.";
  const { best, attemptsLeft, stalled } = result;
  const prompt = instruction + "\n" + JSON.stringify({ ...plan, best, attemptsLeft, stalled });
  return { ...result, repaired, prompt };
}

// Use only the host selection projected by the caller. Prompt text is never a selector.
function preflight(input) {
  if (input?.intake === undefined && !input?.brief) return assess(input);
  const result = repair(input);
  if (input.intake === undefined || input.intake?.reasoningEffort === "persistent" ||
      !result.prompt) return result;
  return { decision: "bounded", reason: "verify-selection", repaired: result.repaired };
}

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  // Malformed input provides no evidence of permission.
}
console.log(JSON.stringify(preflight(input)));
