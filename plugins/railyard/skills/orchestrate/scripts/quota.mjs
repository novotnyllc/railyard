// Read only aggregate provider windows. Never log or persist the input.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const checkpoints = new Map([
  ["inquiry", 20], ["mechanical", 40], ["routine", 75], ["complex", 150], ["review", 40],
]);

// A complete cumulative snapshot, one row per thread including retired owners.
// Missing counters stay unknown. Neither a repeated snapshot nor a cache hit
// adds a second charge.
export function teamUsage(rows, previous = [], additionalId) {
  if (!Array.isArray(rows) || !Array.isArray(previous)) return;
  const counters = ["requests", "input", "cached", "output"];
  const total = { requests: 0, input: 0, cached: 0, output: 0 };
  const seen = new Map();
  for (const row of rows) {
    if (typeof row?.id !== "string" || (!/^[a-zA-Z0-9_.-]{1,128}$/.test(row.id) && !additionalId?.(row.id)) ||
        Object.keys(row).some(k => k !== "id" && !counters.includes(k)) ||
        seen.has(row.id) || (row.input != null && row.cached > row.input)) return;
    seen.set(row.id, row);
    for (const k of counters) {
      const n = row[k];
      if (n != null && (!Number.isSafeInteger(n) || n < 0)) return;
      total[k] = total[k] === null || n == null ? null : total[k] + n;
      if (total[k] !== null && !Number.isSafeInteger(total[k])) return;
    }
  }
  for (const old of previous) {
    const row = seen.get(old?.id);
    if (!row || counters.some(k => old[k] != null && (row[k] == null || row[k] < old[k]))) return;
    if (old.input != null && old.cached != null && row.input - row.cached < old.input - old.cached) return;
  }
  if (!seen.size) return;
  const { input, cached, output } = total;
  total.uncached = input === null || cached === null ? null : input - cached;
  total.tokens = input === null || output === null ? null : input + output;
  if (total.tokens !== null && !Number.isSafeInteger(total.tokens)) return;
  return total;
}

const week = 7 * 24 * 3600;

const modes = ["balanced", "prefer-alternates", "reserve", "finish"];

function pressure(remaining, seconds, duration) {
  const band = remaining > 50 ? 0 : remaining >= 25 ? 1 : remaining >= 10 ? 2 : 3;
  const behind = remaining / 100 < seconds / duration;
  return { index: Math.min(3, band + Number(behind)), behind };
}

function pace(snapshot) {
  const unknown = { mode: "unknown" };
  const windows = capacity(snapshot, "openai");
  if (Object.entries(windows).some(([key, value]) => key !== "weekly" && value?.remaining === 0 && applies(key, "astra"))) {
    return { mode: "finish" };
  }
  if (windows.unavailable || !windows.weekly) return unknown;
  const { remaining, reset } = windows.weekly;
  if (!reset) return { mode: "finish", remaining };
  const seconds = reset - Math.floor(Date.now() / 1000);
  const { index, behind } = pressure(remaining, seconds, week);
  return { mode: modes[index], remaining, reset, behind };
}

function utc(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) return;
  // Date.parse rolls impossible dates and 24:00 into the next day.
  const time = Date.parse(value);
  if (Number.isFinite(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19)) return time;
}

function window(remaining, resetMs, duration, now, keepZero) {
  if (!Number.isFinite(remaining) || remaining < 0 || remaining > 100) return null;
  if (!Number.isSafeInteger(duration) || duration <= 0 || duration > week ||
      !Number.isSafeInteger(resetMs) || resetMs <= now || resetMs > now + duration * 1000) {
    return keepZero && remaining === 0 ? { remaining, reset: null } : null;
  }
  return { remaining, reset: Math.floor(resetMs / 1000) };
}

// Keep arbitrary custom labels out of the durable snapshot. Model-family
// windows apply only to that family on the same provider route.
export const extraWindow = key => /^(?:meter:[a-f0-9]{64}|(?:availability:)?family:[a-z0-9_.-]{1,96})$/.test(key);
export const availability = key => key === "availability" || key.startsWith("availability:family:");
export function applies(key, model) {
  if (availability(key)) key = key.slice("availability:".length);
  if (!key.startsWith("family:") || !model) return true;
  const slug = model.toLowerCase().split("/").at(-1);
  return ("-" + slug + "-").includes("-" + key.slice(7) + "-");
}

// OCX owns eligibility, weighting and deduplication. Only its pooled windows
// describe the routable allowance. Never substitute a different provider.
export function pooledReading(snapshot, provider, recovery = true) {
  if (snapshot?.schema !== "ocx.quota-pool/1" || !Array.isArray(snapshot.providers)) return;
  const matches = snapshot.providers.filter(row => row?.provider === provider);
  const rows = matches.length === 1 && matches[0].pooled?.windows;
  if (!Array.isArray(rows)) return;
  const now = Date.now();
  const windows = { provider };
  const seen = new Set();
  let oldest = Infinity;
  let complete = true;
  for (const row of rows) {
    const { id, kind, windowSeconds, usedPercent, exhausted, resetsAt, scopeModel } = row ?? {};
    const time = utc(row?.observedAt);
    const resetMs = utc(resetsAt);
    // OCX retains confirmed routing blocks for up to 30 minutes. A
    // positive estimate must independently pass the shorter pressure TTL.
    if (time === undefined || time > now || (exhausted === true ? now - time > 1800000 : now - time >= 300000) ||
        (resetMs !== undefined && resetMs <= now)) {
      complete = false;
      continue;
    }
    oldest = Math.min(oldest, time);
    let key, duration;
    if (scopeModel !== undefined) {
      if (typeof scopeModel === "string" && scopeModel.startsWith("family:") && extraWindow(scopeModel)) {
        key = id === "availability:" + scopeModel && exhausted === true ? id : scopeModel;
      }
    } else if ((kind === "credits" && typeof id === "string" && id.startsWith("credits:")) || (kind === "monthly" && id === "monthly") ||
               (kind === "custom" && typeof id === "string" && id.startsWith("custom:"))) {
      key = "meter:" + createHash("sha256").update(id).digest("hex");
    } else if (kind === "weekly" && id === "weekly") [key, duration] = ["weekly", week];
    else if (kind === "burst_5h" && id === "5h" && (windowSeconds ?? 18000) === 18000) [key, duration] = ["5h", 18000];
    else if ((kind === "custom" && id === "short") || (kind === "daily" && id === "daily") ||
             (kind === "burst_5h" && id === "5h")) [key, duration] = ["short", windowSeconds];
    else if (kind === "custom" && id === "availability" && exhausted === true) [key, duration] = ["availability", week];
    if (!key || seen.has(key)) {
      windows.unavailable = true;
      if (seen.has(key)) windows[key] = null;
      continue;
    }
    seen.add(key);
    // 100% of the known readings need not mean every eligible route is empty.
    let remaining;
    if (exhausted === true) remaining = 0;
    else if ((exhausted === undefined || exhausted === false) && Number.isFinite(usedPercent) &&
        !(usedPercent === 100 && exhausted === false)) remaining = 100 - usedPercent;
    const value = extraWindow(key)
      ? (remaining >= 0 && remaining <= 100 ? { remaining, reset: resetMs ? Math.floor(resetMs / 1000) : null } : null)
      : window(remaining, resetMs, duration, now, true);
    if (value && recovery) {
      value.observedAt = Math.floor(time / 1000);
      if (key.startsWith("family:") && Number.isSafeInteger(windowSeconds) &&
          windowSeconds > 0 && windowSeconds <= week && value.reset > value.observedAt &&
          value.reset <= value.observedAt + windowSeconds) value.seconds = windowSeconds;
    }
    windows[key] = key === "short" && value?.reset ? { ...value, seconds: duration } : value;
  }
  if (!windows.unavailable && ![...seen].some(key => windows[key])) return;
  // Binary recovery marker only. OCX omits availability when the pool can run.
  const global = [...seen].filter(key => !key.includes("family:"));
  if (complete && !windows.unavailable && global.every(key => windows[key]?.remaining > 0)) {
    const marker = { remaining: 1, reset: null, observedAt: Math.floor(oldest / 1000) };
    if (global.length) windows.availability = marker;
    // A scoped block can coexist with a positive average for that family.
    for (const key of seen) {
      if (key.startsWith("family:") && windows[key]?.remaining > 0) windows["availability:" + key] ??= marker;
    }
  }
  return { observedAt: Math.floor(oldest / 1000), windows };
}

function agyGroups(snapshot) {
  const { status, command } = snapshot ?? {};
  const groups = command?.data?.groups;
  return status === "SUCCESS" && command?.name === "usage" && Array.isArray(groups) ? groups : [];
}

function agyWindows(buckets, recovery, prefix) {
  function bucket(name, duration) {
    const rows = Array.isArray(buckets) ? buckets.filter(row => row?.window === name) : [];
    if (rows.length !== 1) return null;
    const { remaining_fraction: fraction, reset_time: reset } = rows[0];
    // An unused window reports no reset. Keep the full balance without inventing a schedule.
    if (fraction === 1 && reset == null) return { remaining: 100, reset: null, unstarted: true };
    return window(Number.isFinite(fraction) ? fraction * 100 : undefined, utc(reset), duration, Date.now(), recovery);
  }
  const result = { weekly: bucket("weekly", week), "5h": bucket("5h", 5 * 3600) };
  if (Array.isArray(buckets) && buckets.some(row => !["weekly", "5h"].includes(row?.window) ||
      (prefix && row.id !== prefix + "-" + row.window))) result.unavailable = true;
  return result;
}

// One direct Antigravity sign-in serves two aggregate pools. Provider bucket
// IDs identify each pool. Display names and descriptions are not evidence.
const agyPools = { gemini: "gemini", "third-party": "3p" };
export const agyPool = model => model.startsWith("gemini-") ? "gemini"
  : /^claude-(?:opus|sonnet)-/.test(model) ? "third-party" : null;

function agyPoolWindows(groups, prefix, recovery) {
  const matches = groups.filter(group => Array.isArray(group?.buckets) &&
    group.buckets.some(row => typeof row?.id === "string" && row.id.startsWith(prefix + "-")));
  return matches.length === 1 ? agyWindows(matches[0].buckets, recovery, prefix) : null;
}

export function antigravity(snapshot, models = []) {
  const groups = agyGroups(snapshot);
  const pools = {};
  for (const [pool, prefix] of Object.entries(agyPools)) pools[pool] = agyPoolWindows(groups, prefix, true);
  return { pools, models: Object.fromEntries(models.map(model => [model, agyPool(model)])) };
}

export function capacity(snapshot, provider, recovery = false) {
  if (provider === "gemini" && snapshot?.schema === undefined) {
    const groups = agyGroups(snapshot);
    // Bucket IDs outrank display names. Only a reading without any ID falls back to the name.
    if (groups.some(group => Array.isArray(group?.buckets) && group.buckets.some(row => row?.id !== undefined))) {
      return { provider, ...(agyPoolWindows(groups, "gemini", recovery) ?? { weekly: null, "5h": null }) };
    }
    const matches = groups.filter(group => group?.name === "Gemini Models");
    return { provider, ...agyWindows(matches.length === 1 && matches[0].buckets, recovery) };
  }

  const reading = pooledReading(snapshot, provider, recovery);
  if (!reading) return { provider, weekly: null };
  const { windows } = reading;
  if (!recovery) {
    for (const key of Object.keys(windows)) if (availability(key) && windows[key]?.remaining === 1) delete windows[key];
  }
  return windows;
}

// Callers provide normalized capacity once per verified provider allowance.
const capacityFields = new Set(["provider", "availability", "paused", "unavailable", "budgetFits", "incrementalCostUsd", "weekly", "5h", "short"]);

export function allowance(row, now, partial = false, model) {
  if (row.availability?.remaining === 0) return "empty";

  let index = 0;
  let unknown = false;
  const limits = [];
  let measured = false;
  for (const [key, value] of Object.entries(row)) {
    if (!extraWindow(key) || !applies(key, model)) continue;
    const { remaining, reset } = value ?? {};
    if (remaining === 0) return "empty";
    if (availability(key)) continue;
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > 100 ||
        (reset !== null && (!Number.isSafeInteger(reset) || reset <= now))) unknown = true;
    else {
      measured = true;
      // A credit balance has no known replenishment cadence.
      index = Math.max(index, pressure(remaining, 0, 1).index);
    }
  }
  if ("weekly" in row) limits.push(["weekly", week]);
  if ("5h" in row) limits.push(["5h", 18000]);
  if ("short" in row) limits.push(["short", row.short?.seconds]);
  if (!limits.length && !measured && !unknown) return row.budgetFits === true ? "balanced" : undefined;
  for (const [key, duration] of limits) {
    const { remaining, reset } = row[key] ?? {};
    if (remaining === 0) return "empty";
    // Only a trusted direct Antigravity reading marks a full window that has not started.
    if (remaining === 100 && reset === null && row[key].unstarted === true) continue;
    if (!Number.isSafeInteger(duration) || duration <= 0 || duration > week ||
        !Number.isFinite(remaining) || remaining < 0 || remaining > 100 ||
        !Number.isSafeInteger(reset) || reset <= now || reset > now + duration) {
      unknown = true;
      continue;
    }
    index = Math.max(index, pressure(remaining, reset - now, duration).index);
  }
  return unknown && (!partial || !index) ? undefined : modes[index];
}

// The same-gateway `ocx provider quota --json` report lists used percent per
// Antigravity family. It only weights ranking. A hold, a clearance or a
// stored reading never comes from it.
export const agyProvider = "antigravity-acp";
const agyLabels = { gemini: "Gem", "third-party": "Cla" };
export function agyReport(data, now) {
  const pools = new Map();
  const matches = Array.isArray(data?.reports) ? data.reports.filter(r => r?.provider === agyProvider) : [];
  const [report] = matches;
  const rows = report?.quota?.customWindows;
  const fresh = ms => Number.isSafeInteger(ms) && Math.floor(ms / 1000) <= now && now - Math.floor(ms / 1000) < 300;
  if (matches.length !== 1 || report.source !== "agy-acp:usage" || !Array.isArray(rows) ||
      !fresh(report.updatedAt) || !fresh(report.quota.updatedAt)) return pools;
  // shortcut: the unlabeled window is read as five hours like the direct reading, revisit if the report states a duration.
  for (const [family, label] of Object.entries(agyLabels)) {
    const row = {};
    const complete = [["5h", label, 18000], ["weekly", label + " (Weekly)", week]].every(([key, name, duration]) => {
      const found = rows.filter(w => w?.label === name);
      const { percent, resetAt } = found[0] ?? {};
      if (found.length !== 1 || !Number.isFinite(percent) || percent < 0 || percent > 100) return false;
      if (resetAt == null && percent === 0) {
        row[key] = { remaining: 100, reset: null, unstarted: true };
        return true;
      }
      if (!Number.isSafeInteger(resetAt)) return false;
      const reset = Math.floor(resetAt / 1000);
      if (reset <= now || reset > now + duration) return false;
      row[key] = { remaining: 100 - percent, reset };
      return true;
    });
    const mode = complete ? allowance(row, now) : undefined;
    if (mode) pools.set(family, mode === "empty" ? modes.length - 1 : modes.indexOf(mode));
  }
  return pools;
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
          ("budgetFits" in row && row.budgetFits !== true) || Object.keys(row).some(key => !capacityFields.has(key) && !extraWindow(key)))) {
        status.set(provider, "unavailable");
      } else if (fresh && matches.length > 0) {
        const windows = matches.map(row => allowance(row, now, false, families.get(provider)));
        if (matches.length === 1) {
          status.set(provider, windows[0]);
          const cost = matches[0].incrementalCostUsd;
          if (Number.isFinite(cost) && cost >= 0) costs.set(provider, cost);
        } else if (required && windows.includes("empty")) status.set(provider, "empty");
      }
    }
  }
  if (required) {
    const usable = eligible.filter(p => !["empty", "unavailable"].includes(status.get(p)));
    if (!usable.length) return stop("blocked", "no model available for required role");
    // Known headroom comes first. Astra breaks ties, including with no readings.
    const pressure = p => modes.includes(status.get(p)) ? modes.indexOf(status.get(p)) : modes.length;
    const [provider] = usable.toSorted((a, b) => pressure(a) - pressure(b) || Number(b === "openai") - Number(a === "openai"));
    const effort = task === "review" && input.complex !== true ? "medium" : "high";
    return assign(provider, effort, "required role");
  }

  for (const mode of ["balanced", "prefer-alternates"]) {
    const peers = eligible.filter(p => status.get(p) === mode);
    if (!peers.length) continue;
    // Preserve fit order on equal prices or incomplete evidence.
    const priced = peers.length > 1 && peers.every(p => costs.has(p));
    const provider = priced
      ? peers.reduce((best, p) => costs.get(p) < costs.get(best) ? p : best)
      : peers[0];
    const effort = input.complex === true ? "high" : mechanical ? "low" : "medium";
    return assign(provider, effort, priced ? mode + ", lowest incremental cost" : mode);
  }
  return stop("retain", "no verified headroom");
}

function observed(cohort) {
  const { accepted, observedQuotaPoints, elapsedSeconds, complete, attributable } = cohort ?? {};
  if (complete !== true || attributable !== true || !Number.isSafeInteger(accepted) || accepted <= 0 ||
      !Number.isFinite(observedQuotaPoints) || observedQuotaPoints < 0) return;
  const result = { accepted, observedQuotaPoints };
  if (Number.isFinite(elapsedSeconds) && elapsedSeconds >= 0) result.elapsedSeconds = elapsedSeconds;
  return result;
}

function compare(data) {
  const baseline = observed(data?.baseline);
  const current = observed(data?.current);
  const { allowance, window } = data?.baseline ?? {};
  if (!baseline || !current || data.comparable !== true || data.qualityPreserved !== true ||
      typeof allowance !== "string" || !allowance || allowance !== data.current.allowance ||
      window !== data.current.window || !(["weekly", "5h", "short"].includes(window) ||
        (typeof window === "string" && window.startsWith("family:") && extraWindow(window)))) {
    return { reason: "insufficient-evidence" };
  }
  const result = { baseline, current };
  const ratio = (current.observedQuotaPoints / current.accepted) / (baseline.observedQuotaPoints / baseline.accepted);
  const change = (ratio - 1) * 100;
  if (Number.isFinite(change)) result.quotaChangePercent = Number(change.toFixed(12));
  return result;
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
  } else if (["capacity", "reading"].includes(work) && typeof count === "string" && /^[a-zA-Z0-9_.-]{1,128}$/.test(count)) {
    console.log(JSON.stringify(capacity(data, count, work === "reading")));
  } else if (work === "antigravity" && process.argv.slice(3).every(model => /^[a-z0-9][a-z0-9.-]{0,127}$/.test(model))) {
    console.log(JSON.stringify(antigravity(data, process.argv.slice(3))));
  } else if (work === "compare") {
    console.log(JSON.stringify(compare(data)));
  } else if (checkpoints.has(work) && (count === undefined || /^\d+$/.test(count))) {
    const checkpoint = checkpoints.get(work);
    const reassess = count === undefined ? null : Number(count) >= checkpoint;
    console.log(JSON.stringify({ ...pace(data), checkpoint, reassess }));
  } else {
    console.error("Expected inquiry|mechanical|routine|complex|review [requests], place, compare, antigravity [model...] or capacity|reading <provider>");
    process.exitCode = 2;
  }
}
