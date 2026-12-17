// Pure, batch-local accounting over the host's trusted aggregate snapshot.
import { applies, extraWindow } from "./quota.mjs";
import { bound, opaque, pool } from "./recovery.mjs";

const amount = n => Number.isFinite(n) && n >= 0;
const time = n => Number.isSafeInteger(n) && n > 0;
const aggregate = row => bound(row) && row.ocxPool !== undefined;
const spendable = name => ["weekly", "5h", "short"].includes(name) ||
  (typeof name === "string" && name.startsWith("family:") && extraWindow(name));
const pressure = mode => Math.max(0, ["balanced", "prefer-alternates", "reserve", "finish"].indexOf(mode));
const held = mode => ["exhausted", "unresolved-limit"].includes(mode);
const key = (binding, name) => pool(binding) + ":" + name;

// Each interval reports ALL already-accounted use. Unknown attribution,
// overlapping observations or a refill in the interval invalidate the rate.
function background(samples, { observedAt, seconds, reset, remaining }) {
  if (samples === undefined) return 0;
  if (!Array.isArray(samples) || !samples.length || !time(seconds)) return;
  let end = reset - seconds, last = 100, burn = 0, duration = 0;
  for (const s of samples) {
    if (!time(s?.from) || !time(s.to) || s.reset !== reset || s.from < end ||
        s.from >= s.to || s.to > observedAt || !amount(s.accounted) ||
        !amount(s.before) || !amount(s.after) || s.before > last || s.after < remaining ||
        s.after > s.before - s.accounted || (s.to === observedAt && s.after !== remaining)) return;
    burn += s.before - s.after - s.accounted;
    duration += s.to - s.from;
    end = s.to;
    last = s.after;
  }
  return burn / duration;
}

// Project the lowest point, including the instant BEFORE each documented
// release. Only the observed balance ever reaches the admission check.
function project(row, window, now, available) {
  const { observedAt, reset, seconds, refill } = window;
  if (!row || !time(now) || !time(observedAt) || observedAt > now || now - observedAt >= 300 ||
      !time(reset) || reset <= now || row.observedAt !== observedAt || row.reset !== reset ||
      !["fixed", "rolling"].includes(row.refill) || (refill && row.refill !== refill)) return;
  const rate = background(row.samples, window);
  if (!amount(rate)) return;
  const events = [];
  if (amount(row.upcoming)) available -= row.upcoming;
  else if (Array.isArray(row.upcoming)) {
    for (const use of row.upcoming) {
      if (!time(use?.at) || use.at < now || use.at >= reset || !amount(use.amount)) return;
      events.push({ at: use.at, delta: -use.amount });
    }
  } else return;
  if (row.refill === "rolling") {
    if (!Array.isArray(row.releases)) return;
    const seen = new Set();
    for (const release of row.releases) {
      if (!time(release?.at) || release.at <= now || release.at >= reset ||
          !amount(release.amount) || release.amount > 100 || seen.has(release.at)) return;
      seen.add(release.at);
      events.push({ at: release.at, delta: release.amount });
    }
  } else if (row.releases !== undefined) return;
  events.sort((a, b) => a.at - b.at || a.delta - b.delta);
  events.push({ at: reset, delta: 0 });
  let low = available, previous = observedAt;
  for (const { at, delta } of events) {
    available -= rate * (at - previous);
    low = Math.min(low, available, available + delta);
    available = Math.min(100, available + delta);
    previous = at;
  }
  return { low, expiring: row.refill === "fixed" && time(seconds) && low / 100 > (reset - now) / seconds };
}

// Debit the largest outstanding amount per ID once. The batch map stores
// only the incremental reservation above what the host already carried.
function reserve(item, rows, balance, charges, commitment) {
  const carried = new Map(), proposed = new Map();
  let known = true, used = 0;
  for (const row of rows) {
    if (row.commitments === undefined) continue;
    if (!Array.isArray(row.commitments)) { known = false; continue; }
    for (const c of row.commitments) {
      if (!opaque(c?.id) || !amount(c.amount)) { known = false; continue; }
      if (carried.has(c.id) && carried.get(c.id) !== c.amount) known = false;
      carried.set(c.id, Math.max(carried.get(c.id) ?? 0, c.amount));
    }
  }
  const markerFor = id => "commitment:" + item.key + ":" + id;
  for (const { commitment: id, amount, pending } of item.costs) {
    // Historical labels describe past work. Only an explicit current
    // obligation can create a reservation or use one from this batch.
    if (id && (id === commitment || pending || carried.has(id) || balance.has(markerFor(id)))) {
      proposed.set(id, Math.max(proposed.get(id) ?? 0, amount));
    } else used += amount;
  }
  for (const [id, total] of proposed) {
    const marker = markerFor(id);
    const extra = total - (carried.get(id) ?? 0) - (balance.get(marker) ?? 0);
    if (extra > 0) {
      charges.push([marker, extra, Infinity]);
      used += extra;
    }
  }
  const limit = item.window.remaining - [...carried.values()].reduce((sum, n) => sum + n, 0);
  const available = limit - (balance.get(item.key) ?? 0);
  // An exact inherited check can use its own reservation even when the
  // estimate is missing. Never infer spare capacity from that reservation.
  if (!item.costs.length) {
    used = known && carried.get(commitment) > 0 ? 0 : null;
    known = false;
  }
  charges.push([item.key, used, limit]);
  return { used, available, known, blocked: used === null ? available <= 0 : used > available };
}

export function forecastQuota({ snapshot, binding, demand, balance = new Map(), forecast, now,
  aliases = new Map(), deposits, commitment, pendingCheck, admissionOnly = false }) {
  const charges = [], windows = new Map(), unused = new Set();
  const primary = aggregate(binding) ? pool(binding) : undefined;
  let blocked = false, unknown = !primary, expiring = false;
  let peak = 0, original = 0, shortfall = 0;
  const inspect = b => snapshot?.inspect?.(b) ??
    { mode: snapshot?.mode?.(b), balances: snapshot?.windows?.(b) };
  function include(b, view) {
    if (held(view.mode)) { blocked = true; return; }
    const entries = Object.entries(view.balances ?? {});
    if (view.incomplete || !entries.some(([name]) => spendable(name) && applies(name, b.model))) unknown = true;
    // A forecast cannot relax meter pressure or compensate for missing inputs.
    peak = Math.max(peak, pressure(view.meterMode));
    for (const [name, window] of entries) {
      if (!spendable(name) || !applies(name, b.model) || !amount(window?.remaining)) continue;
      const id = key(b, name);
      if (!windows.has(id)) windows.set(id, { key: id, name, window, costs: [] });
    }
    original = Math.max(original, pressure(view.mode));
  }
  if (primary) include(binding, inspect(binding));
  // Complete path history supersedes legacy demand per exact window.
  // A rescue can charge a different allowance from the starting model.
  for (const d of Array.isArray(deposits) ? deposits : []) {
    if (!aggregate(d) || !spendable(d.window) || !amount(d.amount) ||
        (d.commitment !== undefined && !opaque(d.commitment))) { unknown = true; continue; }
    const id = key(d, d.window);
    // Preserve a measured zero for an applicable window without consulting
    // holds or pressure on an unused fallback route.
    if (d.amount === 0) { unused.add(id); continue; }
    if (!windows.has(id)) {
      const matches = [...aliases.values()].filter(b => aggregate(b) && pool(b) === pool(d) && applies(d.window, b.model));
      matches.sort((a, b) => a.model < b.model ? -1 : a.model > b.model ? 1 : 0);
      const views = matches.map(b => [b, inspect(b)]);
      const match = views.find(([, view]) => !held(view.mode)) ?? views[0];
      if (match) include(...match);
    }
    const item = windows.get(id);
    if (!item) { unknown = true; continue; }
    const fallback = primary === pool(d) ? commitment : undefined;
    item.costs.push({ amount: d.amount, commitment: d.commitment ?? fallback,
      pending: d.commitment && pendingCheck?.(d) });
  }
  if (primary) {
    // Missing expected windows cannot produce an expiration preference.
    const names = [...Object.keys(demand ?? {}), ...(Array.isArray(forecast) ? forecast
      .filter(r => aggregate(r) && pool(r) === primary).map(r => r.window) : [])];
    if (names.some(name => spendable(name) && applies(name, binding.model) &&
        !windows.has(key(binding, name)))) unknown = true;
  }
  for (const item of windows.values()) {
    const { name, window } = item;
    const own = primary && item.key === key(binding, name);
    if (!item.costs.length) {
      if (unused.has(item.key)) item.costs.push({ amount: 0 });
      else if (own && amount(demand?.[name])) item.costs.push({ amount: demand[name], commitment });
    }
    const rows = Array.isArray(forecast) ? forecast.filter(row =>
      aggregate(row) && spendable(row.window) && key(row, row.window) === item.key) : [];
    const debit = reserve(item, rows, balance, charges, own ? commitment : undefined);
    blocked ||= debit.blocked;
    if (admissionOnly) continue;
    const projection = debit.known && debit.used !== null && rows.length === 1 &&
      project(rows[0], window, now, debit.available - debit.used);
    if (!projection) {
      if (forecast !== undefined || debit.used === null) unknown = true;
      continue;
    }
    if (projection.low < 0) {
      shortfall = Math.max(shortfall, Math.min(debit.used, -projection.low));
      peak = 3;
    } else if (projection.expiring && debit.used > 0) expiring = true;
  }
  if (unknown || forecast === undefined) peak = Math.max(peak, original);
  return { charges, pressure: peak, shortfall, expiring: expiring && !peak && !unknown && !blocked, unknown, blocked };
}
