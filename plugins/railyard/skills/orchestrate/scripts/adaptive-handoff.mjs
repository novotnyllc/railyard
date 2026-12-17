// Only the host observes stops and owns claims. Selection never releases a worker.
import { canonical, opaque } from "./recovery.mjs";
import { compareRemaining } from "./adaptive-comparison.mjs";

const fields = (row, names) => row && typeof row === "object" && !Array.isArray(row) &&
  Object.keys(row).every(key => names.includes(key));
const efforts = ["low", "medium", "high", "xhigh", "max"];
const checkpoint = ["job", "worker", "revision", "checkpoint", "change"];
const lane = ["worktree", "branch", "base", "tip", "edits"];
const binding = [...checkpoint, "grant"];
const voluntary = a => a.outcome === "checkpoint-released";
const quota = a => a.outcome === "quota-stopped";
const lastStop = attempts => attempts.findLast(a => voluntary(a) || quota(a));
const block = reason => ({ action: "blocked", reason });
const defer = reason => ({ action: "defer", reason });

export function validAttempt(a) {
  if (!canonical(a?.model) || !opaque(a.outcome)) return false;
  const keys = ["model", "outcome"];
  if (quota(a)) keys.push("released", "reconciled");
  // Legacy quota stops don't have a checkpoint identity. Adaptive recovery does.
  if (!voluntary(a) && !(quota(a) && a.job !== undefined)) return fields(a, keys);
  return fields(a, [...keys, ...checkpoint, "effort"]) &&
    checkpoint.every(k => opaque(a[k])) && efforts.includes(a.effort);
}

export function unresolved({ attempts = [], owner }, result) {
  if (attempts.some(a => a.outcome !== "not-started" && !voluntary(a) &&
      !(quota(a) && a.released === true && a.reconciled === true))) return true;
  const prior = lastStop(attempts);
  if (!prior?.job) return false;
  return owner ? owner.worker === prior.worker : !result?.released;
}

// Preserve permanent model exclusions even after more recent changes of owner.
export function attempted(attempts, model, effective) {
  if (attempts.some(a => !voluntary(a) && a.model === model)) return true;
  const prior = lastStop(attempts);
  return prior?.model === model && prior.effort === effective;
}

function confirmed(h, stop, keys) {
  const { proof } = h;
  return stop && stop.outcome === (h.event === "quota" ? "quota-stopped" : "checkpoint-released") &&
    (!quota(stop) || (stop.released === true && stop.reconciled === true)) &&
    checkpoint.every(key => stop[key] === h[key]) &&
    fields(proof, [...keys, "model", "effort", "terminal", "tools", "jobs", "writes", "effects", "exclusive", "authorized"]) &&
    keys.every(key => proof[key] === h[key]) && proof.model === stop.model && proof.effort === stop.effort &&
    proof.terminal === stop.outcome && proof.exclusive === true && proof.authorized === true &&
    ["tools", "jobs", "writes", "effects"].every(key => proof[key] === "settled");
}

function comparisonValid(c) {
  const metrics = ["work", "elapsed", "demand"];
  return fields(c, ["owner", "replacement", "handoff", "next"]) &&
    fields(c.next, ["model", "effort"]) && canonical(c.next.model) && efforts.includes(c.next.effort) &&
    [c.owner, c.replacement].every(path => fields(path, [...metrics, "capability"])) &&
    fields(c.handoff, [...metrics, "reuse"]);
}

export function handoffFor(unit, h, context) {
  const { task, constraint, evidence } = unit;
  const { attempts = [], owner } = constraint;
  const prior = lastStop(attempts);
  const changes = new Set();
  const checkpoints = new Set();
  for (const a of attempts) {
    if (!a.job) continue;
    if (a.job !== evidence.job || checkpoints.has(a.checkpoint) || owner?.worker === a.worker ||
        (voluntary(a) && changes.has(a.change))) return block("stale-checkpoint");
    checkpoints.add(a.checkpoint);
    if (voluntary(a)) changes.add(a.change);
  }
  if (h === undefined) {
    if (!owner && prior && (prior.job || evidence.job)) return block("reconcile-attempt");
    return;
  }
  const writing = task.effects.length > 0;
  const keys = writing ? [...binding, ...lane] : binding;
  if (!fields(h, [...keys, "id", "event", "assessed", "proof", "comparison"]) || h.id !== task.id ||
      !keys.every(key => opaque(h[key])) || h.job !== evidence.job ||
      (h.assessed !== undefined && !opaque(h.assessed)) ||
      (h.comparison !== undefined && !comparisonValid(h.comparison)) ||
      constraint.history || owner?.reserved || owner?.effort === "persistent") return block("invalid-handoff");
  if (writing && context.adaptive.handoffs.some(other => other.id !== task.id &&
      (other.worktree === h.worktree || other.branch === h.branch))) return block("writer-in-scope");

  if (h.event === "refusal") return block("refusal");
  if (!["fact", "conflict", "local", "difficulty", "resolved", "queue", "scope", "pressure", "quota"]
    .includes(h.event)) return block("reconcile-attempt");
  if (unit.conflict || evidence.change === "conflict" || h.event === "conflict") return defer("resolve-decision");
  if (h.event === "fact") return defer("gather-evidence");

  if (!owner) {
    if (h.event === "local" || !confirmed(h, prior, keys) ||
        context.input.constraints.some(c => c.owner?.worker === h.worker)) return block("reconcile-attempt");
    const exclude = { model: prior.model };
    if (voluntary(prior)) exclude.effort = prior.effort;
    return { released: true, exclude };
  }
  if (h.worker !== owner.worker || h.proof !== undefined || h.event === "quota") return block("reconcile-owner");
  if (h.change === h.assessed || changes.has(h.change)) return defer("await-evidence");
  if (h.event === "local" || !h.comparison) return;

  // A checkpoint request conveys no launch settings. The host must reselect
  // after reconciliation, with the remaining budget and current constraints.
  const { adaptive, input, eligibleAlternative } = context;
  if (adaptive.mode !== "trial" || !["B", "C"].includes(adaptive.policy)) return;
  const { next, ...paths } = h.comparison;
  // A successor already claimed the lane. A fresh change may justify going
  // back to earlier settings. Only the outgoing pair is barred on this switch.
  const preview = { ...unit, constraint: { ...constraint, attempts: attempts.filter(a => !voluntary(a)) } };
  if (eligibleAlternative(preview, next) &&
      compareRemaining({ ...paths, context: evidence.context, deadlineSeconds: input.deadlineSeconds })) {
    return defer("checkpoint-release");
  }
}

// Apply separately to each worktree and branch immediately before cleanup.
// The host verifies Git ancestry and, for a squash, the merged PR's head.
export function retentionReason(lane) {
  if (lane?.taskCreated !== true) return "ownership";
  for (const state of ["active", "shared", "userOwned", "protected", "dirty", "untracked", "ignored"]) {
    if (lane[state] !== false) return state;
  }
  const { tip, recheckedTip, target, integration } = lane;
  if (!opaque(tip) || tip !== recheckedTip) return "changed-tip";
  if (!opaque(target) || integration?.target !== target || integration.onBase !== true ||
      integration.head !== tip || !opaque(integration.commit)) return "unintegrated";
  if (integration.commit !== tip && integration.mergedHead !== tip) return "squash-head";
}
