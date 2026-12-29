// Local state contains only opaque bindings and derived window values.
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { lstatSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { agyPool, allowance, applies, availability, extraWindow, pooledReading } from "./quota.mjs";

const horizon = 12 * 3600;
const windows = ["weekly", "5h", "short", "availability"];
const keys = obj => Object.keys(obj).filter(key => windows.includes(key) || extraWindow(key));
const timestamp = n => Number.isSafeInteger(n) && n > 0;
export const opaque = s => typeof s === "string" && /^[a-zA-Z0-9_.-]{1,128}$/.test(s);
export const canonical = model => typeof model === "string" && /^[A-Za-z0-9][A-Za-z0-9._/+:-]{0,127}$/.test(model) &&
  !/(^|\/)(gpt-)?daybreak([_-](blue|red))?([_-]latest)?$/i.test(model);
export const pool = row => JSON.stringify(row.ocxPool === undefined
  ? [row.account, row.allowance] : [row.ocxPool, row.provider, row.allowance]);
export const bound = row => opaque(row?.allowance) && (row.ocxPool === undefined
  ? opaque(row.account)
  : opaque(row.ocxPool) && opaque(row.provider) && row.account === undefined && row.tenant === undefined);

export const routingHome = () => process.env.RAILYARD_ROUTING_HOME ?? join(homedir(), ".railyard", "routing");

// Without a UID we cannot verify ownership. Probe only for absence, never read the contents.
export function absentSnapshot(name) {
  const dir = routingHome();
  if (!isAbsolute(dir)) return false;
  try {
    const stat = lstatSync(dir, { throwIfNoEntry: false });
    return !stat || (stat.isDirectory() && !lstatSync(join(dir, name), { throwIfNoEntry: false }));
  } catch { return false; }
}

function open(preview, write) {
  // Undefined permits in-memory readings. Null means a stored hold cannot be ruled out.
  if (!Number.isInteger(process.getuid?.())) return absentSnapshot("windows.db") ? undefined : null;
  const dir = routingHome();
  if (!dir || !isAbsolute(dir)) return;
  try {
    if (!write && absentSnapshot("windows.db")) return;
    if (!preview) mkdirSync(dir, { recursive: true, mode: 0o700 });
    const stat = lstatSync(dir);
    if (!stat.isDirectory() || (stat.mode & 0o077) || stat.uid !== process.getuid?.()) return;
  } catch { return; }
  if (preview) return new DatabaseSync(join(dir, "windows.db"), { timeout: 250, readOnly: true });
  // Concurrent cold starts wait briefly for the first one to create the table.
  const db = new DatabaseSync(join(dir, "windows.db"), { timeout: 250 });
  try {
    db.exec("CREATE TABLE IF NOT EXISTS snapshots (binding TEXT PRIMARY KEY, value TEXT NOT NULL)");
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

// Only this reader of a direct Antigravity route may report a full window with no reset.
export const agySource = "antigravity-usage";
const agyRoutes = routes => routes?.length > 0 && routes.every(r => !r.ocxPool && ["agy", "swarm"].includes(r.tool) &&
  typeof r.model === "string" && agyPool(r.model)) && new Set(routes.map(r => agyPool(r.model))).size === 1;

function update(row, state, now, routes) {
  const { windows: values, source, observedAt } = row;
  const direct = !row.ocxPool && source === agySource && agyRoutes(routes);
  if (!values || typeof values !== "object" || !timestamp(observedAt) || observedAt > now || !opaque(source)) return;
  if (row.ocxPool && values.provider !== undefined && values.provider !== row.provider) return;
  const blocked = !!(values.paused || values.unavailable ||
    Object.keys(values).some(k => ![...windows, "provider", "paused", "unavailable"].includes(k) && !(row.ocxPool && extraWindow(k))));
  const explicitClear = values.paused === false && values.unavailable === false &&
    (!row.ocxPool || now - observedAt < 300);
  if ((blocked || explicitClear) && (!state.limit || observedAt > state.limit.observedAt)) {
    state.limit = { observedAt, blocked };
  } else if (blocked && observedAt === state.limit?.observedAt) state.limit.blocked = true;
  for (const key of keys(values)) {
    const old = state[key];
    const { remaining, reset, seconds, refill, observedAt = row.observedAt } = values[key] ?? {};
    if (!timestamp(observedAt) || observedAt > now) continue;
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > 100) continue;
    // Expired headroom cannot release an existing aggregate hold.
    if (row.ocxPool && remaining && (now - observedAt >= 300 || (reset != null && reset <= now))) continue;
    // A pool verdict dates back to its oldest contributor. Even an older
    // explicit block overrides inferred headroom, but never a newer block.
    const verdict = availability(key);
    let inferredAt;
    if (verdict && !remaining) {
      // Never let delayed headroom clear a block that was reported alongside
      // newer positive usage estimates, even when a hold repeats unchanged.
      inferredAt = Math.max(old?.inferredAt ?? 0, old?.remaining ? old.observedAt : 0);
      for (const other of keys(values)) {
        if (availability(other) || (other.startsWith("family:") && key !== "availability:" + other)) continue;
        const value = values[other];
        const time = value?.observedAt ?? row.observedAt;
        if (value?.remaining > 0 && timestamp(time) && time <= now) inferredAt = Math.max(inferredAt, time);
      }
      if (old?.remaining === 0) old.inferredAt = inferredAt;
    }
    if (observedAt < old?.observedAt && !(verdict && !remaining && old.remaining)) continue;
    if (verdict && remaining && observedAt <= old?.inferredAt) continue;
    const duration = key === "weekly" || key === "availability" ? 604800 : key === "5h" ? 18000 : seconds;
    const valid = extraWindow(key) ? timestamp(reset) && reset > observedAt : timestamp(duration) && duration <= 604800 &&
      timestamp(reset) && reset > observedAt && reset <= observedAt + duration;
    // Pool availability is a binary hold. Only a newer affirmative reading clears it.
    // A fresh full window that has not started has no reset. Never invent one.
    const unstarted = direct && ["weekly", "5h"].includes(key) && remaining === 100 && reset == null &&
      now - observedAt < 300 && [undefined, true].includes(values[key].unstarted);
    if (verdict ? remaining !== 0 && remaining !== 1 : remaining && !valid &&
        !(unstarted || (extraWindow(key) && reset === null))) continue;
    const cadence = row.ocxPool && ["fixed", "rolling"].includes(refill) ? refill : undefined;
    const span = valid && (!extraWindow(key) || (key.startsWith("family:") &&
      timestamp(duration) && duration <= 604800 && reset <= observedAt + duration)) ? duration : undefined;
    if (observedAt === old?.observedAt) {
      if (!old.remaining) continue;
      if (remaining) {
        if (old.remaining !== remaining || old.reset !== reset) old.conflict = true;
        // A duplicate without optional metadata must not erase a hard balance.
        if (row.ocxPool) {
          if ((old.seconds && span && old.seconds !== span) ||
              (old.refill && cadence && old.refill !== cadence)) old.uncertain = true;
          old.seconds ??= span;
          old.refill ??= cadence;
        }
        continue;
      }
    }
    const record = { source, observedAt, remaining, seconds: span, refill: cadence, reset: valid ? reset : null,
      ...(unstarted && { unstarted }) };
    if (!remaining) {
      if (verdict) record.inferredAt = inferredAt;
      record.last = observedAt;
      record.next = Math.min(observedAt + horizon, record.reset ?? Infinity);
    }
    state[key] = record;
  }
}

function inspect(state, { provider, model }, now, aggregate) {
  if (state.limit?.blocked) return { mode: "unresolved-limit" };
  const fresh = { provider };
  const balances = {}, meters = {};
  let incomplete = false;
  for (const key of keys(state)) {
    if (!applies(key, model)) continue;
    const record = state[key];
    if (record?.remaining === 0) return { mode: "exhausted" };
    if (availability(key)) continue;
    if (!record || record.conflict || now - record.observedAt >= 300 ||
        (aggregate && (record.observedAt > now || (record.reset !== null && record.reset <= now)))) {
      incomplete = true;
      continue;
    }
    if (aggregate) {
      // Meter readings indicate pressure without authorizing a spendable balance.
      if (key.startsWith("meter:")) meters[key] = record;
      else {
        const { remaining, observedAt, reset, seconds, refill } = record;
        if (record.uncertain) incomplete = true;
        balances[key] = record.uncertain ? { remaining, observedAt, reset } : { remaining, observedAt, reset, seconds, refill };
      }
    }
    fresh[key] = record;
  }
  return { mode: allowance(fresh, now, true, model) ?? "unknown", balances, incomplete,
    meterMode: allowance(meters, now, true, model) };
}

export function snapshot(host, now, claim = false, preview = false) {
  if (!host.routes) {
    // A native listing has no serving routes. Accept only already associated pools.
    const associations = Array.isArray(host.associations)
      ? host.associations.filter(row => row?.ocxPool && bound(row) && canonical(row.model)) : [];
    const known = new Set(associations.map(pool));
    const readings = Array.isArray(host.readings) ? host.readings.filter(row =>
      row?.source === "ocx" && bound(row) && known.has(pool(row)) && !Array.isArray(row.windows)) : [];
    host = { associations, readings, readers: Array.isArray(host.readers) ? host.readers : [] };
  }
  try {
    return transaction(host, now, claim, false, preview);
  } catch (error) {
    // SQLITE_BUSY, or SQLITE_READONLY and its extended codes (e.g. a sandboxed
    // caller). Merge the current readings with the committed state without
    // acquiring a write lease or discarding a newly observed hold.
    if ((error.errcode !== 5 && (error.errcode & 0xff) !== 8) || preview || claim || !host.readings?.length) throw error;
    return transaction(host, now, false, true);
  }
}

function transaction(host, now, claim, retryReadings, preview) {
  // Readers must not race to create a quota cache on a cold start.
  const write = !preview && !retryReadings && (claim || host.readings?.length);
  const db = host.routes || host.associations.length ? open(preview, write) : undefined;
  try {
    const bindings = new Set([...(host.routes ?? host.associations), ...(host.readings ?? [])].filter(bound).map(pool));
    const states = new Map();
    if (db) {
      db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
      const get = db.prepare("SELECT value FROM snapshots WHERE binding=?");
      for (const key of bindings) states.set(key, JSON.parse(get.get(key)?.value ?? "{}"));
    }
    for (const row of host.readings ?? []) {
      if (!bound(row)) continue;
      const key = pool(row);
      if (!states.has(key)) states.set(key, {});
      update(row, states.get(key), now, host.routes?.filter(route => bound(route) && pool(route) === key));
    }
    const due = [];
    let next = Infinity;
    let overdue = 0;
    let missing = 0;
    for (const [key, state] of states) {
      const holds = keys(state).map(w => state[w]).filter(w => w?.remaining === 0);
      const wake = Math.min(...holds.map(w => w.next));
      const readable = readerFor(host, key, now, claim);
      if (wake <= now) {
        overdue++;
        if (claim && db && readable) {
          due.push(JSON.parse(key));
          for (const record of holds) {
            if (record.next > now) continue;
            record.last = now;
            // Reserve the next attempt before invoking the reader. Even a crashed
            // reader cannot release the hold or cause a retry storm.
            record.next = Math.min(now + horizon, record.reset > now ? record.reset : Infinity);
          }
        }
      }
      if (holds.length && !readable) missing++;
      if (readable) for (const record of holds) next = Math.min(next, record.next);
    }
    if (db) {
      if (write) {
        const put = db.prepare("INSERT OR REPLACE INTO snapshots VALUES (?,?)");
        for (const [key, state] of states) put.run(key, JSON.stringify(state));
      }
      db.exec("COMMIT");
    }
    function view(binding) {
      if (!bound(binding)) return { mode: "unknown" };
      if (db === null) return { mode: "unresolved-limit" };
      const key = pool(binding);
      if (!host.routes && binding.model !== undefined &&
          !host.associations.some(row => row.model === binding.model && pool(row) === key)) return { mode: "unknown" };
      return inspect(states.get(key) ?? {}, binding, now, !!binding.ocxPool);
    }
    return {
      info: { next: Number.isFinite(next) ? next : null, overdue, missing, cached: !!db && !retryReadings, retryReadings, due },
      inspect: view,
      mode: binding => view(binding).mode,
      windows: binding => view(binding).balances ?? {},
    };
  } finally {
    db?.close();
  }
}

function readerFor(host, key, now, claim = true) {
  const matches = host.readers?.filter(r => bound(r) && pool(r) === key);
  if (matches?.length !== 1) return;
  const r = matches[0];
  if (r.adapter === undefined) return r;
  if (r.adapter === "ocx" && r.ocxPool &&
      timestamp(r.until) && r.until > now && (!claim || isAbsolute(process.env.RAILYARD_OCX_READER ?? "")) &&
      // A single executable cannot attest to multiple gateways or provider allowances.
      !host.readers.some(other => other?.adapter === "ocx" && (other.ocxPool !== r.ocxPool ||
        (other.provider === r.provider && other.allowance !== r.allowance))) &&
      (host.routes ?? host.associations).some(row => bound(row) && pool(row) === key)) return r;
}

function readMeter(reader, now) {
  const { provider, ocxPool, allowance, until } = reader;
  const remaining = until - now();
  if (remaining <= 0) return;
  const env = { ...process.env, NO_PROXY: "127.0.0.1,localhost" };
  for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"]) delete env[key];
  // The authorized reader emits the aggregate projection for this gateway.
  const result = spawnSync(process.env.RAILYARD_OCX_READER, [], {
    timeout: Math.min(15000, remaining * 1000), killSignal: "SIGKILL", encoding: "utf8", env,
    stdio: ["ignore", "pipe", "ignore"], cwd: homedir(),
  });
  if (result.status !== 0 || now() >= until) return;
  const reading = pooledReading(JSON.parse(result.stdout), provider);
  if (reading) return { ocxPool, provider, allowance, source: "ocx", ...reading };
}

export function recover(host, now) {
  const info = snapshot(host, now(), true).info;
  const due = [], readings = [];
  let failed = 0;
  for (const pair of info.due) {
    const reader = readerFor(host, JSON.stringify(pair), now());
    if (reader?.adapter !== "ocx") {
      due.push(pair);
      continue;
    }
    let result;
    try { result = readMeter(reader, now); } catch { /* Reader failure preserves the hold. */ }
    if (result) readings.push(result);
    else failed++;
  }
  if (!readings.length) return { ...info, due, failed, recovered: 0 };
  const updated = snapshot({ ...host, readings }, now());
  if (!updated.info.cached) {
    const durable = snapshot({ ...host, readings: [] }, now()).info;
    return { ...durable, cached: false, retryReadings: true, pending: readings, due, failed, recovered: 0 };
  }
  const recovered = readings.filter(row => !["exhausted", "unresolved-limit"].includes(updated.mode(row))).length;
  return { ...updated.info, due, failed, recovered };
}
