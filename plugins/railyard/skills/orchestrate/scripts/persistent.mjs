// Validate a structured Persistent brief locally. Never execute prompt text.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const present = value => typeof value === "string" && value.trim().length > 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const key = change => change.trim().toLowerCase();

const optimizationFields = ["metric", "direction", "target", "baseline"];
const executionFields = ["objective", "done"];

function assess(brief) {
  if (brief?.authorized !== true || brief.unblocked !== true) {
    return { decision: "blocked", reason: "authority-or-blocker" };
  }
  const execution = brief.longExecution === true;
  if (execution && (brief.longOptimization === true || optimizationFields.some(field => field in brief))) {
    return { decision: "blocked", reason: "mixed-task" };
  }
  if (!execution && brief.longOptimization !== true) return { decision: "bounded", reason: "task" };

  const { baseline, direction, target, maxAttempts, maxStalled, trials, next } = brief;
  const required = execution ? executionFields : ["metric", ...executionFields.filter(field => field in brief)];
  const missing = ["scope", "measure", "quality", ...required].filter(field => !present(brief[field]));
  if (!execution) {
    if (!["increase", "decrease"].includes(direction)) missing.push("direction");
    if (!Number.isFinite(target)) missing.push("target");
  }
  if (execution || brief.deadline !== undefined) {
    const { deadline } = brief;
    if (!positive(deadline) || deadline > 9_999_999_999) missing.push("deadline");
    else if (deadline <= Date.now() / 1000) return { decision: "stop", reason: "deadline" };
  }
  if (!positive(maxAttempts)) missing.push("maxAttempts");
  if (!positive(maxStalled) || maxStalled > maxAttempts) missing.push("maxStalled");
  if (!Array.isArray(trials)) missing.push("trials");
  if (missing.length) return { decision: "bounded", missing };

  if (!execution && baseline === null && !trials.length) {
    if (next !== undefined && !present(next)) return { decision: "bounded", missing: ["next"] };
    return { decision: "measure-once" };
  }
  if (!execution && !Number.isFinite(baseline)) return { decision: "bounded", missing: ["baseline"] };

  const sign = direction === "increase" ? 1 : -1;
  let best = execution ? undefined : baseline;
  let stalled = 0;
  const seen = new Set();
  if (!execution && sign * best >= sign * target) return { decision: "stop", reason: "target" };

  for (const trial of trials) {
    const verified = execution ? ["progress", "stalled", "done"].includes(trial?.outcome)
      : Number.isFinite(trial?.value);
    if (!present(trial?.change) || !verified) {
      return { decision: "blocked", reason: "unverified" };
    }
    if (trial.passed !== true) return { decision: "stop", reason: "quality" };
    if (seen.has(key(trial.change))) return { decision: "stop", reason: "repeat" };
    seen.add(key(trial.change));
    if (execution) {
      if (trial.outcome === "done") return { decision: "stop", reason: "done" };
      stalled = trial.outcome === "progress" ? 0 : stalled + 1;
    } else {
      if (sign * trial.value >= sign * target) return { decision: "stop", reason: "target" };
      if (sign * trial.value > sign * best) {
        best = trial.value;
        stalled = 0;
      } else stalled++;
    }
    if (stalled >= maxStalled) return { decision: "stop", reason: "stalled" };
    if (seen.size >= maxAttempts) return { decision: "stop", reason: "budget" };
  }

  if (!present(next)) return { decision: "bounded", missing: ["next"] };
  if (seen.has(key(next))) return { decision: "stop", reason: "repeat" };
  return { decision: "persistent", best, attemptsLeft: maxAttempts - trials.length, stalled };
}


// Only the caller can attest to authority and the actual execution history.
function repair({ brief, evidence, role }, change = false) {
  const execution = brief?.longExecution === true;
  if (brief?.authorized !== true || brief.unblocked !== true || (!execution && brief.longOptimization !== true)) {
    return assess(brief);
  }
  const repaired = {};
  for (const field of ["authorized", "unblocked", "longOptimization", "longExecution", "trials", "scope",
    "measure", "quality", "deadline", "maxAttempts", "maxStalled", "next", ...optimizationFields,
    ...executionFields]) {
    const known = evidence?.[field];
    const absent = (field === "baseline" && brief[field] === null) ||
      (field === "deadline" && brief[field] === null && known !== undefined) ||
      (field !== "deadline" && typeof brief[field] === "string" && !brief[field].trim());
    const original = absent ? undefined : brief[field];
    if (known !== undefined && original !== undefined && !isDeepStrictEqual(original, known)) {
      return { decision: "blocked", conflict: field };
    }
    const value = original === undefined && field !== "trials" ? known : original;
    if (value === undefined && !(field in brief)) continue;
    if (["longExecution", "longOptimization"].includes(field) && typeof value !== "boolean") {
      return { decision: "blocked", conflict: field };
    }
    repaired[field] = value;
  }
  if (repaired.maxStalled === undefined && positive(repaired.maxAttempts)) {
    repaired.maxStalled = Math.min(2, repaired.maxAttempts);
  }
  if (!execution && repaired.baseline === undefined) repaired.baseline = null;

  const result = assess(repaired);
  if (!["persistent", "measure-once"].includes(result.decision)) return result;
  // Keep the full history local. Send only the remaining budget and current experiment.
  const { trials, ...plan } = repaired;
  repaired.trials = trials.map(({ change, value, outcome, passed }) =>
    execution ? { change, outcome, passed } : { change, value, passed });
  const instruction = role === "coordinator"
    ? "Delegate the next step within the shared limits. Choose worker effort independently. " +
      "Recheck before every dispatch. Stop on completion, stalls, failed checks, blockers or limits. " +
      "Reserve time for handoff. Report verified results and gaps. Do not implement."
    : execution
    ? "Perform only the next step within the original scope and limits. Verify progress and quality. " +
      "Stop on completion, deadline, budget, stalls, failed checks or blockers. Return evidence and recheck before continuing."
    : result.decision === "measure-once"
    ? "Measure and verify baseline once at ordinary effort. Stop before making changes."
    : "Run only the next experiment in scope. Verify quality, measure by the protocol and compare with the best verified value. " +
      "Stop on target, failed checks, limits, stalled progress or blockers. Never repeat completed proof. " +
      "Return evidence and recheck before continuing.";
  const { best, attemptsLeft, stalled } = result;
  const directive = change ? "Hold dispatch. Verify active Persistent effort and rerun selection with remaining limits. Do not implement." : instruction;
  const prompt = directive + "\n" + JSON.stringify({ ...plan, best, attemptsLeft, stalled });
  return { ...result, repaired, prompt };
}

// Use only the host selection projected by the caller. Prompt text is never a selector.
function preflight(input) {
  if (input?.role === "coordinator") return select(input);
  if (input?.intake === undefined && !input?.brief) return assess(input);
  const result = repair(input);
  if (input.intake === undefined || input.intake?.reasoningEffort === "persistent" ||
      !result.prompt) return result;
  return { decision: "bounded", reason: "verify-selection", repaired: result.repaired };
}

// Only the coordinator follows the current picker. Verify each worker separately.
// The host must enforce the absolute deadline across all attempts and descendants.
function select(input) {
  const { role, destination } = input ?? {};
  const coordinator = role === "coordinator";
  const intake = input?.intake;
  const switched = intake?.changePending !== undefined && intake.changePending !== false;
  const active = switched ? intake.activeStepEffort : intake?.reasoningEffort;
  const supported = present(active) && active !== "unknown" &&
    Array.isArray(destination?.supportedEfforts) && destination.supportedEfforts.includes(active);
  const ordinary = { decision: "bounded", effort: supported && active !== "persistent" ? active : "high", reason: "coordination" };
  if (coordinator && input.brief === undefined) return ordinary;
  if ((!coordinator && role !== "owner") || !input.brief) return { decision: "blocked", reason: "assignment" };

  const canSwitch = supported && intake.verifiedActiveAstra === true &&
    destination.supportedEfforts.includes("persistent") && destination.canChangeEffort === true &&
    intake.allowEffortChange === true && intake.fixedEffort === false;
  const change = coordinator && !switched && canSwitch && active !== "persistent" &&
    intake.atCheckpoint === true;
  const result = repair(input, change);
  if (coordinator) {
    if (result.decision === "stop" || result.decision === "blocked") return result;
    if (switched && (intake.changePending !== true || !canSwitch || active !== "persistent")) return { decision: "bounded", reason: "unconfirmed-switch" };
    if ((intake?.verifiedActiveAstra !== undefined && intake.verifiedActiveAstra !== true) ||
        (destination?.supportedEfforts !== undefined && !supported)) {
      return { decision: "bounded", reason: "verify-selection" };
    }
    if ((!change && active !== "persistent") || input.workerFeedback !== true ||
        result.reason === "task") return ordinary;
    if (result.decision === "measure-once") return { decision: "bounded", reason: "delegate-baseline" };
    if (result.decision === "persistent" && destination?.enforcesTreeDeadline !== true) {
      return { decision: "bounded", reason: "tree-deadline" };
    }
  }
  const baseline = result.decision === "measure-once";
  if (!baseline && result.decision !== "persistent") return result;
  const { deadline } = result.repaired;
  if (!positive(deadline)) return { decision: "bounded", reason: "deadline" };
  if (destination?.enforcesDeadline !== true || (!baseline && destination.verifiedAstraPersistent !== true)) {
    return { decision: "bounded", reason: "route-or-timeout" };
  }
  const remainingMs = deadline * 1000 - Date.now();
  if (remainingMs <= 0) return { decision: "stop", reason: "deadline" };
  // An authorized host must apply the change and supply fresh metadata before dispatch.
  if (change) {
    return { decision: "change-effort", requestedEffort: "persistent", deadline, remainingMs, preparation: result.prompt };
  }
  return { ...result, effort: baseline ? "ordinary" : "persistent", deadline, remainingMs };
}

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  // Malformed input provides no evidence of permission.
}
const mode = process.argv[2];
const result = mode === "select" ? select(input) : mode === undefined ? preflight(input)
  : { decision: "blocked", reason: "unknown-mode" };
console.log(JSON.stringify(result));
