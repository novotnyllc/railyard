// Local state contains only opaque bindings and derived window values.
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { lstatSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { allowance, capacity } from "./quota.mjs";

const horizon = 12 * 3600;
const windows = ["weekly", "5h", "short"];
const timestamp = n => Number.isSafeInteger(n) && n > 0;
export const opaque = s => typeof s === "string" && /^[a-zA-Z0-9_.-]{1,128}$/.test(s);
export const canonical = model => typeof model === "string" && /^[A-Za-z0-9][A-Za-z0-9._/+:-]{0,127}$/.test(model) &&
  !/(^|\/)(gpt-)?daybreak([_-](blue|red))?([_-]latest)?$/i.test(model);
export const pool = row => JSON.stringify([row.account, row.allowance]);
const bound = row => opaque(row?.account) && opaque(row.allowance);

function open() {
  const dir = process.env.RAILYARD_ROUTING_HOME ?? join(homedir(), ".railyard", "routing");
  if (!dir || !isAbsolute(dir)) return;
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const stat = lstatSync(dir);
    if (!stat.isDirectory() || (stat.mode & 0o077) || stat.uid !== process.getuid?.()) return;
  } catch { return; }
  const db = new DatabaseSync(join(dir, "windows.db"));
  db.exec("CREATE TABLE IF NOT EXISTS snapshots (binding TEXT PRIMARY KEY, value TEXT NOT NULL)");
  return db;
}

function update(row, state, now) {
  const { windows: values, source, observedAt } = row;
  if (!values || typeof values !== "object" || !timestamp(observedAt) || observedAt > now || !opaque(source)) return;
  const blocked = !!(values.paused || values.unavailable ||
    Object.keys(values).some(k => ![...windows, "provider", "paused", "unavailable"].includes(k)));
  const explicitClear = values.paused === false && values.unavailable === false;
  if ((blocked || explicitClear) && (!state.limit || observedAt > state.limit.observedAt)) {
    state.limit = { observedAt, blocked };
  } else if (blocked && observedAt === state.limit?.observedAt) state.limit.blocked = true;
  for (const key of windows) {
    const old = state[key];
    const { remaining, reset, seconds } = values[key] ?? {};
    if (!Number.isFinite(remaining) || remaining < 0 || remaining > 100 || observedAt < old?.observedAt) continue;
    const duration = key === "weekly" ? 604800 : key === "5h" ? 18000 : seconds;
    const valid = timestamp(duration) && duration <= 604800 &&
      timestamp(reset) && reset > observedAt && reset <= observedAt + duration;
    if (remaining && !valid) continue;
    if (observedAt === old?.observedAt) {
      if (!old.remaining) continue;
      if (remaining) {
        if (old.remaining !== remaining || old.reset !== reset) old.conflict = true;
        continue;
      }
    }
    const record = { source, observedAt, remaining, seconds: valid ? duration : undefined, reset: valid ? reset : null };
    if (!remaining) {
      record.last = observedAt;
      record.next = Math.min(observedAt + horizon, record.reset ?? Infinity);
    }
    state[key] = record;
  }
}

function band(state, provider, now) {
  if (state.limit?.blocked) return "unresolved-limit";
  const fresh = { provider };
  for (const key of windows) {
    const record = state[key];
    if (record?.remaining === 0) return "exhausted";
    if (record && !record.conflict && now - record.observedAt < 300) fresh[key] = record;
  }
  return allowance(fresh, now, true) ?? "unknown";
}

export function snapshot(host, now, claim = false) {
  try {
    return transaction(host, now, claim, false);
  } catch (error) {
    if (error.errcode !== 5 || claim || !host.readings?.length) throw error;
    // SQLITE_BUSY. Merge the current readings with the committed state
    // without acquiring a write lease or discarding a newly observed hold.
    return transaction(host, now, false, true);
  }
}

function transaction(host, now, claim, retryReadings) {
  const db = open();
  try {
    const write = !retryReadings && (claim || host.readings?.length);
    const bindings = new Set([...host.routes, ...(host.readings ?? [])].filter(bound).map(pool));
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
      update(row, states.get(key), now);
    }
    const due = [];
    let next = Infinity;
    let overdue = 0;
    let missing = 0;
    for (const [key, state] of states) {
      const holds = windows.map(w => state[w]).filter(w => w?.remaining === 0);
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
    return {
      info: { next: Number.isFinite(next) ? next : null, overdue, missing, cached: !!db && !retryReadings, retryReadings, due },
      mode: route => band(states.get(pool(route)) ?? {}, route.provider, now),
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
  if (r.adapter === "ocx" && ["openai", "anthropic"].includes(r.provider) &&
      timestamp(r.until) && r.until > now && (!claim || isAbsolute(process.env.RAILYARD_OCX_READER ?? "")) &&
      host.routes.some(route => pool(route) === key && route.provider === r.provider)) return r;
}

function readMeter(reader, now) {
  const { provider, account, allowance, until } = reader;
  function ocx(...args) {
    const remaining = until - now();
    if (remaining <= 0) return;
    const env = { ...process.env, NO_PROXY: "127.0.0.1,localhost" };
    for (const key of ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"]) delete env[key];
    const result = spawnSync(process.env.RAILYARD_OCX_READER, ["account", ...args, "--json"], {
      timeout: Math.min(15000, remaining * 1000), killSignal: "SIGKILL", encoding: "utf8", env,
      stdio: ["ignore", "pipe", "ignore"], cwd: homedir(),
    });
    if (result.status === 0) return JSON.parse(result.stdout);
  }
  const data = ocx("list", provider, "--quota");
  const active = data.accounts.filter(r => r.provider === provider && r.active === true);
  if (active.length !== 1 || (active[0].upstreamAccountKey ?? active[0].id) !== account) return;
  const row = active[0];
  const windows = capacity(data, provider, true);
  if (!windows.weekly && !windows.short && !windows["5h"]) return;
  let measured = row.quota.updatedAt;
  if (provider === "openai" && !measured && opaque(row.id)) {
    // Some versions omit the timestamp from list. Require matching cached
    // observations rather than refreshing the age of the list on every read.
    const [latest] = ocx("history", provider, row.id, "--limit", "1").observations;
    for (const key of ["weekly", "short", "5h"]) {
      if (!windows[key]) continue;
      const matches = latest.windows.filter(w => w.family === "account" && w.window === key);
      if (matches.length !== 1 || matches[0].usedPercent !== 100 - windows[key].remaining ||
          matches[0].resetAtMs !== windows[key].reset * 1000) return;
    }
    measured = latest.observedAt;
  }
  const observedAt = Math.floor(measured / 1000);
  if (!timestamp(measured) || observedAt > now() || now() - observedAt >= 300) return;
  return { account, allowance, observedAt, source: "ocx", windows };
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
