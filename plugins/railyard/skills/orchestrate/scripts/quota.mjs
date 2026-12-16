// Consume the provider snapshot on stdin. Never log or persist the roster.
import { readFileSync } from "node:fs";

const checkpoints = new Map([
  ["inquiry", 20], ["mechanical", 40], ["routine", 75], ["complex", 150], ["review", 40],
]);

const week = 7 * 24 * 3600;

function activeQuota(snapshot, provider, type) {
  const { accounts, notes } = snapshot ?? {};
  // Direct mode can report an active pool selection that does not serve requests.
  if (!Array.isArray(accounts) || !Array.isArray(notes) || notes.length) return;
  const active = accounts.filter(row => row?.provider === provider && row.type === type && row.active === true);
  if (active.length !== 1) return;
  const [row] = active;
  if (row.health !== "Healthy" || row.paused || row.needsReauth || row.validationPending || row.selectionExcludedReason ||
      row.quotaUnavailable || row.weeklyQuotaConflicts?.length) return;

  if (row.quota && typeof row.quota === "object" && !Array.isArray(row.quota)) return row.quota;
}

const modes = ["balanced", "prefer-alternates", "reserve", "finish"];

function pressure(remaining, seconds, duration) {
  const band = remaining > 50 ? 0 : remaining >= 25 ? 1 : remaining >= 10 ? 2 : 3;
  const behind = remaining / 100 < seconds / duration;
  return { index: Math.min(3, band + Number(behind)), behind };
}

function pace(snapshot) {
  const unknown = { mode: "unknown" };
  const { weeklyPercent: used, weeklyResetAt: reset } = activeQuota(snapshot, "openai", "codex") ?? {};
  if (!Number.isFinite(used) || used < 0 || used > 100 || !Number.isSafeInteger(reset)) return unknown;
  const seconds = reset - Math.floor(Date.now() / 1000);
  if (seconds <= 0 || seconds > week) return unknown;

  const remaining = 100 - used;
  const { index, behind } = pressure(remaining, seconds, week);
  return { mode: modes[index], remaining, reset, behind };
}

// Report independent windows only. A percentage cannot rank subscriptions.
export function capacity(snapshot, provider, recovery = false) {
  const now = Date.now();
  function window(remaining, resetMs, duration) {
    if (recovery && remaining === 0 && (!Number.isSafeInteger(resetMs) || resetMs <= now ||
        resetMs > now + duration * 1000)) return { remaining, reset: null };
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > 100 ||
        !Number.isSafeInteger(resetMs) || resetMs <= now || resetMs > now + duration * 1000) return null;
    return { remaining, reset: Math.floor(resetMs / 1000) };
  }

  if (provider === "gemini") {
    const { status, command } = snapshot ?? {};
    const groups = command?.data?.groups;
    const matches = status === "SUCCESS" && command?.name === "usage" && Array.isArray(groups)
      ? groups.filter(group => group?.name === "Gemini Models") : [];
    const buckets = matches.length === 1 && matches[0].buckets;
    function bucket(name, duration) {
      const rows = Array.isArray(buckets) ? buckets.filter(row => row?.window === name) : [];
      if (rows.length !== 1) return null;
      const { remaining_fraction: fraction, reset_time: reset } = rows[0];
      const unknownReset = recovery && fraction === 0 ? { remaining: 0, reset: null } : null;
      if (!Number.isFinite(fraction) || typeof reset !== "string" ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(reset)) return unknownReset;
      // Date.parse rolls impossible dates and 24:00 into the next day.
      const resetMs = Date.parse(reset);
      if (!Number.isFinite(resetMs) || new Date(resetMs).toISOString().slice(0, 19) !== reset.slice(0, 19)) return unknownReset;
      return window(fraction * 100, resetMs, duration);
    }
    const result = { provider, weekly: bucket("weekly", week), "5h": bucket("5h", 5 * 3600) };
    if (Array.isArray(buckets) && buckets.some(row => !["weekly", "5h"].includes(row?.window))) {
      result.unavailable = true;
    }
    return result;
  }

  const codex = provider === "openai";
  const quota = activeQuota(snapshot, provider, codex ? "codex" : "oauth") ?? {};
  const { updatedAt, customWindows = [], unknownBudgetWindows = [] } = quota;
  const fresh = (codex && updatedAt === undefined) ||
    (Number.isSafeInteger(updatedAt) && updatedAt <= now && now - updatedAt < 300_000);
  function read(prefix, seconds) {
    const used = quota[prefix + "Percent"];
    const reset = quota[prefix + "ResetAt"];
    if (recovery && fresh && used === 100 && !Number.isSafeInteger(reset)) return { remaining: 0, reset: null };
    if (!fresh || !Number.isFinite(used) || !Number.isSafeInteger(reset)) return null;
    return window(100 - used, codex ? reset * 1000 : reset, seconds);
  }
  const result = { provider, weekly: read("weekly", week) };
  if ("fiveHourPercent" in quota || "fiveHourResetAt" in quota) result["5h"] = read("fiveHour", 18000);
  if ("shortPercent" in quota || "shortResetAt" in quota || "shortWindowSeconds" in quota) {
    const seconds = quota.shortWindowSeconds;
    const short = Number.isSafeInteger(seconds) && seconds > 0 && seconds <= week && read("short", seconds);
    if (recovery && fresh && quota.shortPercent === 100 && !short) result.short = { remaining: 0, reset: null };
    else result.short = short ? { ...short, seconds } : null;
  }
  // A label alone does not narrow a provider-wide restriction to another model.
  if (!Array.isArray(unknownBudgetWindows) || unknownBudgetWindows.length ||
      "monthlyPercent" in quota || "monthlyResetAt" in quota ||
      !Array.isArray(customWindows) || customWindows.some(item =>
        codex || item?.scope !== "model" || !["Fable", "Sonnet"].includes(item.label))) {
    result.unavailable = true;
  }
  return result;
}

// Callers provide normalized capacity for each verified eligible account.
const capacityFields = new Set(["provider", "paused", "unavailable", "budgetFits", "incrementalCostUsd", "weekly", "5h", "short"]);

export function allowance(row, now, partial = false) {
  // A verified budget can stand alone only on accounts without quota windows.
  if (row.budgetFits === true && !("weekly" in row || "5h" in row || "short" in row)) return "balanced";
  let index = 0;
  let unknown = false;
  const limits = [["weekly", week]];
  if (row.provider === "gemini" || "5h" in row) limits.push(["5h", 18000]);
  if ("short" in row) limits.push(["short", row.short?.seconds]);
  for (const [key, duration] of limits) {
    const { remaining, reset } = row[key] ?? {};
    if (!Number.isSafeInteger(duration) || duration <= 0 || duration > week ||
        !Number.isFinite(remaining) || remaining < 0 || remaining > 100 ||
        !Number.isSafeInteger(reset) || reset <= now || reset > now + duration) {
      unknown = true;
      continue;
    }
    if (remaining === 0) return "empty";
    index = Math.max(index, pressure(remaining, reset - now, duration).index);
  }
  return unknown && (!partial || !index) ? undefined : modes[index];
}

const families = new Map([
  ["openai", "astra"], ["gemini", "neon"], ["anthropic", "opus"], ["flash", "flash"],
]);

function place(input) {
  const { task, eligible, observedAt, capacity: rows } = input ?? {};
  const stop = (action, reason) => ({ action, reason, provider: null, model: null, effort: null });
  const assign = (provider, effort, reason) => ({
    action: "assign", provider, model: families.get(provider), effort, reason,
  });
  const required = ["review", "adversarial", "integration"].includes(task);
  const mechanical = task === "mechanical";
  if ((!required && !["implementation", "tests", "mechanical"].includes(task)) ||
      !Array.isArray(eligible) || eligible.some(p => !families.has(p)) ||
      new Set(eligible).size !== eligible.length) return stop("blocked", "invalid request");
  if (!required && (input.small === true || input.independent !== true || input.checkable !== true)) {
    return stop("retain", "keep one owner");
  }

  const now = Math.floor(Date.now() / 1000);
  const fresh = Number.isSafeInteger(observedAt) && observedAt <= now && now - observedAt < 300;
  const status = new Map();
  const costs = new Map();
  if (Array.isArray(rows)) {
    for (const provider of eligible) {
      const matches = rows.filter(row => row?.provider === provider);
      // Unknown fields may carry additional limits the selector cannot enforce.
      if (matches.some(row => row.paused || row.unavailable ||
          ("budgetFits" in row && row.budgetFits !== true) || Object.keys(row).some(key => !capacityFields.has(key)))) {
        status.set(provider, "unavailable");
      } else if (fresh && matches.length > 0) {
        const windows = matches.map(row => allowance(row, now));
        if (matches.length === 1) {
          status.set(provider, windows[0]);
          const cost = matches[0].incrementalCostUsd;
          if (Number.isFinite(cost) && cost >= 0) costs.set(provider, cost);
        } else if (required && windows.includes("empty")) status.set(provider, "empty");
      }
    }
  }
  if (required) {
    const mode = status.get("openai");
    if (!eligible.includes("openai") || mode === "empty" || mode === "unavailable") {
      return stop("blocked", "required Astra unavailable");
    }
    const effort = task === "adversarial" || (task === "review" && input.complex === true) ? "xhigh" : "high";
    return assign("openai", effort, "required role");
  }

  for (const mode of ["balanced", "prefer-alternates"]) {
    const peers = eligible.filter(p => status.get(p) === mode);
    if (!peers.length) continue;
    // Preserve fit order on equal prices or incomplete evidence.
    const priced = peers.length > 1 && peers.every(p => costs.has(p));
    const provider = priced
      ? peers.reduce((best, p) => costs.get(p) < costs.get(best) ? p : best)
      : peers[0];
    const effort = provider !== "openai" || input.complex === true ? "high" : mechanical ? "low" : "medium";
    return assign(provider, effort, priced ? mode + ", lowest incremental cost" : mode);
  }
  return stop("retain", "no verified headroom");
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

if (import.meta.main) {
  const [work, count] = process.argv.slice(2);
  let data;
  try {
    data = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    // A failed producer or malformed snapshot carries no evidence.
  }
  if (work === "place" && count === undefined) {
    console.log(JSON.stringify(place(data)));
  } else if (["capacity", "reading"].includes(work) && ["openai", "anthropic", "gemini"].includes(count)) {
    console.log(JSON.stringify(capacity(data, count, work === "reading")));
  } else if (work === "compare") {
    console.log(JSON.stringify(compare(data)));
  } else if (checkpoints.has(work) && (count === undefined || /^\d+$/.test(count))) {
    const checkpoint = checkpoints.get(work);
    const reassess = count === undefined ? null : Number(count) >= checkpoint;
    console.log(JSON.stringify({ ...pace(data), checkpoint, reassess }));
  } else {
    console.error("Expected inquiry|mechanical|routine|complex|review [requests], place, compare or capacity|reading openai|anthropic|gemini");
    process.exitCode = 2;
  }
}
