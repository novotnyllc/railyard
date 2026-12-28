// Validate a structured Persistent brief locally. Never execute prompt text.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { opaque } from "./recovery.mjs";
import { t3Id } from "./t3.mjs";
import { teamUsage } from "./quota.mjs";

const present = value => typeof value === "string" && value.trim().length > 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const unixTime = value => positive(value) && value <= 9_999_999_999;
const key = change => change.trim().toLowerCase();

const optimizationFields = ["metric", "direction", "target", "baseline"];
const executionFields = ["objective", "done"];

// The last agreed check verifies the endpoint. A reopened check needs fresh
// proof, but toggling the same result cannot repeatedly reset the stall limit.
function executionProgress(checks, open) {
  const required = new Set(checks);
  const credited = new Set();
  const observed = new Map();
  return trial => {
    const { results = [], outcome } = trial;
    if (!Array.isArray(results) || ![undefined, "progress", "stalled", "done"].includes(outcome)) return;
    const batch = new Set();
    let advanced = false;
    for (const result of results) {
      const { check, status, proof } = result ?? {};
      if (!required.has(check) || batch.has(check) || !opaque(proof) ||
          !["passed", "failed"].includes(status)) return;
      batch.add(check);
      const receipt = check + ":" + proof;
      if (observed.has(receipt) && (observed.get(receipt) !== status ||
          (status === "passed" && open.has(check)))) return;
      observed.set(receipt, status);
      if (status === "failed") open.add(check);
      else {
        if (!credited.has(check)) advanced = true;
        open.delete(check);
        credited.add(check);
      }
    }
    if (!open.size) return "done";
    if (!open.has(checks.at(-1)) || outcome === "done") return;
    return advanced ? "progress" : "stalled";
  };
}

function assess(brief, reserved, previous, additionalId) {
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
    if (!unixTime(deadline)) missing.push("deadline");
    else if (deadline <= Date.now() / 1000) return { decision: "stop", reason: "deadline" };
  }
  if (brief.timebox !== undefined && typeof brief.timebox !== "boolean") missing.push("timebox");
  if (brief.estimateMinutes !== undefined && !positive(brief.estimateMinutes)) missing.push("estimateMinutes");
  if (!positive(maxAttempts)) missing.push("maxAttempts");
  if (!positive(maxStalled) || maxStalled > maxAttempts) missing.push("maxStalled");
  if (!Array.isArray(trials)) missing.push("trials");
  if (execution && (!Array.isArray(brief.checks) || !brief.checks.length ||
      !brief.checks.every(opaque) || new Set(brief.checks).size !== brief.checks.length)) missing.push("checks");
  if (missing.length) return { decision: "bounded", missing };

  const { limits, usage } = brief;
  const team = usage === undefined ? undefined : teamUsage(usage, previous, additionalId);
  if (usage !== undefined && !team) return { decision: "blocked", reason: "invalid-usage" };
  if (limits !== undefined) {
    if (!validLimits(limits)) return { decision: "blocked", reason: "invalid-limits" };
    if (!usage?.some(row => row.id === "lead")) return { decision: "blocked", reason: "unknown-usage" };
    for (const [unit, cap] of Object.entries(limits)) {
      const used = team?.[unit], reserve = reserved?.[unit];
      if (used == null) return { decision: "blocked", reason: "unknown-usage" };
      if (used >= cap) return { decision: "stop", reason: "budget" };
      if (!positive(reserve)) return { decision: "blocked", reason: "missing-reservation" };
      if (reserve > cap - used) return { decision: "stop", reason: "budget" };
    }
  }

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

  const open = execution && new Set(brief.checks);
  const progress = execution && executionProgress(brief.checks, open);
  for (const trial of trials) {
    if (!present(trial?.change)) return { decision: "blocked", reason: "unverified" };
    if (trial.passed !== true) return { decision: "stop", reason: "quality" };
    const outcome = execution && progress(trial);
    if (!(execution ? outcome : Number.isFinite(trial.value))) {
      return { decision: "blocked", reason: "unverified" };
    }
    if (seen.has(key(trial.change))) return { decision: "stop", reason: "repeat" };
    seen.add(key(trial.change));
    if (execution) {
      if (outcome === "done") return seen.size === trials.length ? { decision: "stop", reason: "done" }
        : { decision: "blocked", reason: "reconcile-completion" };
      stalled = outcome === "progress" ? 0 : stalled + 1;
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
  if (execution && brief.nextCheck !== undefined && !open.has(brief.nextCheck)) {
    return { decision: "blocked", reason: "outside-open-checks" };
  }
  return { decision: "persistent", best, attemptsLeft: maxAttempts - trials.length, stalled,
    ...(team && { team }), ...(execution && { open: [...open], nextCheck: brief.nextCheck ?? open.values().next().value }) };
}

function validLimits(limits) {
  return limits && typeof limits === "object" && !Array.isArray(limits) && Object.keys(limits).length > 0 &&
    Object.entries(limits).every(([k, n]) =>
      ["requests", "input", "cached", "uncached", "output", "tokens"].includes(k) && positive(n));
}

// Only the caller can attest to authority and the actual execution history.
function repair({ brief, evidence, role }, t3Owners) {
  const execution = brief?.longExecution === true;
  if (brief?.authorized !== true || brief.unblocked !== true || (!execution && brief.longOptimization !== true)) {
    return assess(brief);
  }
  const repaired = {};
  for (const field of ["authorized", "unblocked", "longOptimization", "longExecution", "trials", "scope",
    "measure", "quality", "deadline", "timebox", "estimateMinutes", "maxAttempts", "maxStalled", "next", ...optimizationFields,
    "checks", "nextCheck", ...executionFields]) {
    let known = evidence?.[field];
    const absent = (field === "baseline" && brief[field] === null) ||
      (field === "deadline" && brief[field] === null && known !== undefined) ||
      (field !== "deadline" && typeof brief[field] === "string" && !brief[field].trim());
    let original = absent ? undefined : brief[field];
    // A fresh working estimate replaces the previous one.
    if (field === "estimateMinutes" && known !== undefined) original = known;
    // A user cap stays once given. The deadline merge above already keeps the tightest time.
    if (field === "timebox" && typeof original === "boolean" && typeof known === "boolean") original = known ||= original;
    // A shorter user cap binds the whole job. Keep the earliest valid cutoff, even if it has passed.
    if (field === "deadline" && unixTime(original) && unixTime(known)) original = Math.min(original, known);
    else if (known !== undefined && original !== undefined && !isDeepStrictEqual(original, known)) {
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

  for (const caps of [brief.limits, evidence?.limits]) {
    if (caps === undefined) continue;
    if (!validLimits(caps)) return { decision: "blocked", reason: "invalid-limits" };
    repaired.limits ??= {};
    for (const [unit, cap] of Object.entries(caps)) {
      repaired.limits[unit] = Math.min(repaired.limits[unit] ?? cap, cap);
    }
  }
  // Both standalone commands and routed turns keep retired workers.
  // Only the router can identify a newly active T3 owner.
  const roster = new Set(t3Owners);
  if (Array.isArray(brief.usage)) for (const row of brief.usage) roster.add(row?.id);
  const additionalId = id => roster.has(id) && /^thread:delegated-task:[a-zA-Z0-9_.-]/.test(id) && t3Id(id);
  if (evidence?.usage !== undefined) {
    if (brief.usage !== undefined && !teamUsage(brief.usage, [], additionalId)) return { decision: "blocked", reason: "invalid-usage" };
    repaired.usage = evidence.usage;
  } else if (repaired.limits) return { decision: "blocked", reason: "unknown-usage" };
  else if (brief.usage !== undefined) repaired.usage = brief.usage;

  const result = assess(repaired, evidence?.reserved, brief.usage, additionalId);
  if (!["persistent", "measure-once"].includes(result.decision)) return result;
  // Keep the full history local. Send only the remaining budget and current experiment.
  const { trials, checks, usage, ...plan } = repaired;
  repaired.trials = trials.map(({ change, value, results = [], passed }) =>
    execution ? { change, passed, results: results.map(({ check, status, proof }) => ({ check, status, proof })) }
      : { change, value, passed });
  const instruction = role === "coordinator"
    ? "Delegate the next step within the shared limits. Choose worker effort independently. " +
      "Check remaining work and team spend before dispatch or resume. Reserve time for verification and handoff. " +
      "Report blockers and completion once. Do not implement."
    : execution
    ? "Perform only the next required step. Return proof or a blocker once."
    : result.decision === "measure-once"
    ? "Measure and verify baseline once at ordinary effort. Stop before making changes."
    : "Run only the next experiment in scope. Verify quality, measure by the protocol and compare with the best verified value. " +
      "Stop on target, failed checks, limits, stalled progress or blockers. Never repeat completed proof. " +
      "Return evidence and recheck before continuing.";
  const { best, attemptsLeft, stalled } = result;
  const left = Math.max(0, Math.floor(plan.deadline - Date.now() / 1000));
  const stopBy = unixTime(plan.deadline) && new Date(plan.deadline * 1000).toISOString();
  const estimate = left >= 60 && plan.estimateMinutes && Math.min(plan.estimateMinutes, Math.floor(left / 60));
  if (estimate) plan.estimateMinutes = estimate;
  else delete plan.estimateMinutes;
  // Only a user timebox is a budget. A host-only deadline is a ceiling and never sets the estimate.
  const time = !stopBy ? ""
    : (plan.timebox === true
      ? ` About ${left < 60 ? `${left} s` : `${Math.floor(left / 60)} min`} left in the time cap for all remaining work, checks and handoff. Stop by ${stopBy}.`
      : ` Host limit ${stopBy}. Use only the time the work needs.`) +
      (estimate ? ` Working estimate ${estimate} min. Reassess it from current work and stop early when done.`
        : " Estimate from current work and stop when done.");
  const bounds = execution
    ? " Keep agreed scope and checks fixed unless the user changes them. Treat plan assumptions as proposals. Work only on the selected open check. " +
      "Reopen only affected checks on new evidence. Defer optional improvements. " +
      "Stop on completion, deadline, budget, stalls, failed quality or blockers."
    : role === "coordinator" ? " Keep the target and workload fixed. Stop at the target, stalls, failed checks or limits." : "";
  const prompt = instruction + bounds + time + "\n" +
    JSON.stringify({ ...plan, nextCheck: result.nextCheck, best, attemptsLeft, stalled, team: result.team });
  return { ...result, repaired, prompt };
}

// Use only the host selection projected by the caller. Prompt text is never a selector.
export function preflight(input, t3Owners) {
  if (input?.role !== undefined || input?.destination !== undefined) return select(input, t3Owners);
  if (input?.intake === undefined && !input?.brief) return assess(input);
  const result = repair(input, t3Owners);
  if (input.intake === undefined || input.intake?.reasoningEffort === "persistent" ||
      !result.prompt) return result;
  return { decision: "bounded", reason: "verify-selection", repaired: result.repaired };
}

// Only the coordinator follows the current picker. Verify each worker separately.
// A human-selected, already active Persistent session may honor an ordinary user cap cooperatively.
// New autonomous launches and explicit hard-cancellation requirements need host-enforced cutoffs.
function select(input, t3Owners) {
  const { role, destination } = input ?? {};
  const coordinator = role === "coordinator";
  // Attests only the current session. Any set hardCancellation other than false fails closed.
  const cooperative = input?.intake?.reasoningEffort === "persistent" && input.humanSelected === true &&
    [undefined, false].includes(input.hardCancellation);
  const ordinary = { decision: "bounded", reason: "coordination" };
  if (coordinator && input.brief === undefined) return ordinary;
  if ((!coordinator && role !== "owner") || !input.brief) return { decision: "blocked", reason: "assignment" };

  const result = repair(input, t3Owners);
  if (coordinator) {
    if (result.decision === "stop" || result.decision === "blocked") return result;
    if (input.intake?.reasoningEffort !== "persistent" || input.workerFeedback !== true ||
        result.reason === "task") return ordinary;
    if (result.decision === "measure-once") return { decision: "bounded", reason: "delegate-baseline" };
    if (result.decision === "persistent" && !cooperative && destination?.enforcesTreeDeadline !== true) {
      return { decision: "bounded", reason: "tree-deadline" };
    }
  }
  const baseline = result.decision === "measure-once";
  if (!baseline && result.decision !== "persistent") return result;
  const { deadline } = result.repaired;
  if (!positive(deadline)) return { decision: "bounded", reason: "deadline" };
  // A baseline is a new ordinary launch, so the active session's attestation does not transfer.
  if (((baseline || !cooperative) && destination?.enforcesDeadline !== true) ||
      (!baseline && destination?.verifiedAstraPersistent !== true)) {
    return { decision: "bounded", reason: "route-or-timeout" };
  }
  const remainingMs = deadline * 1000 - Date.now();
  if (remainingMs <= 0) return { decision: "stop", reason: "deadline" };
  return { ...result, effort: baseline ? "ordinary" : "persistent", deadline, remainingMs,
    cutoff: cooperative && !baseline ? "cooperative" : "enforced" };
}

if (import.meta.main) {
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
}
