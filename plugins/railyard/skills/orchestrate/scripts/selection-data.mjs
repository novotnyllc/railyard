// Scoring reads private snapshots. Reservations and maintenance serialize their own writes.
import { createHash, randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, readSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { applies, availability, extraWindow } from "./quota.mjs";
import { absentSnapshot, canonical, opaque, routingHome } from "./recovery.mjs";
import { collectJobs, projectJobs } from "./job-history.mjs";

const day = 86400, limit = 8 * 1024 * 1024;
const seconds = () => Math.floor(Date.now() / 1000);
const positive = n => Number.isFinite(n) && n > 0;
const integer = n => Number.isSafeInteger(n) && n >= 0;
const digest = fields => createHash("sha256").update(JSON.stringify(fields)).digest("hex");
const object = x => x && typeof x === "object" && !Array.isArray(x);
const settings = s => canonical(s?.model) && ["low", "medium", "high", "xhigh", "max"].includes(s.effort);
const key = (kind, { workload, check, harness }, observed) =>
  digest([kind, workload, check, harness, observed?.model, observed?.effort]);
const binding = p => p && [p.ocxPool, p.provider, p.allowance].every(opaque)
  ? digest([p.ocxPool, p.provider, p.allowance]) : undefined;
const metric = (name, model) => ["weekly", "short", "5h"].includes(name) ||
  (extraWindow(name) && !availability(name) && applies(name, model));

function directory(create) {
  const dir = routingHome();
  if (!isAbsolute(dir) || !Number.isInteger(process.getuid?.())) throw Error();
  if (create) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stat = lstatSync(dir);
  if (!stat.isDirectory() || (stat.mode & 0o077) || stat.uid !== process.getuid?.()) throw Error();
  return dir;
}

function read(name, strict = false) {
  try {
    const path = join(directory(false), name + "-v1.json");
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit || (stat.mode & 0o077) || stat.uid !== process.getuid?.()) throw Error();
    const data = JSON.parse(readFileSync(path, "utf8"));
    if (data?.version !== 1) throw Error();
    return data;
  } catch (error) {
    if (strict && error.code !== "ENOENT") throw error;
  }
}

function save(dir, name, data) {
  const path = join(dir, name + "-v1.json"), tmp = path + "." + randomUUID();
  const json = JSON.stringify(data);
  if (Buffer.byteLength(json) > limit) throw Error();
  try {
    writeFileSync(tmp, json, { mode: 0o600, flag: "wx" });
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
}

// Serialize merges and stamp refresh attempts across processes, even after a crash.
export function transaction(fn) {
  const dir = directory(true);
  const file = join(dir, "maintenance-v1.db");
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    const stat = lstatSync(file + suffix, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid?.())) throw Error();
  }
  const db = new DatabaseSync(file, { timeout: 2000 });
  try {
    db.exec("BEGIN IMMEDIATE");
    const result = fn(dir, db);
    db.exec("COMMIT");
    return result;
  } finally {
    db.close();
  }
}

function benchmarks(now) {
  const data = read("benchmarks");
  if (data?.source === "aa" && integer(data.retrieved) && data.retrieved <= now &&
      now - data.retrieved <= 7 * day && Array.isArray(data.rows)) return data;
}

function unique(rows, match) {
  const found = rows.filter(row => object(row) && match(row));
  if (found.length === 1) return found[0];
}

function benchmark(data, task) {
  if (data?.feed !== "coding" || !opaque(data.index) || task.workload !== "implementation" ||
      task.check !== "aa-coding-" + data.index) return;
  const row = unique(data.rows, r => r.model === task.model && r.effort === task.effort && r.harness === task.harness);
  if (!row || !Number.isFinite(row.quality) || row.quality < 0 || row.quality > 100) return;
  const result = { basis: task.check, capability: row.quality / 100 };
  if (positive(row.usdPerTask)) result.work = row.usdPerTask;
  if (positive(row.seconds)) result.elapsed = row.seconds;
  return result;
}

function local(row, task, kind) {
  const { count, accepted, work, rateVersion, workAccepted, elapsed, demand, pool, poolAccepted } = row ?? {};
  if (!integer(count) || !count || !integer(accepted) || accepted > count) return;
  const result = { basis: kind === "job" ? "local-v1" : "attempt-v1", count, accepted, capability: accepted / count };
  if (!accepted) return result;
  if (positive(work) && integer(workAccepted) && workAccepted && workAccepted <= accepted &&
      (rateVersion === undefined || opaque(rateVersion))) {
    if (rateVersion) result.basis += ":" + rateVersion;
    result.work = work / workAccepted;
  }
  if (positive(elapsed)) result.elapsed = elapsed / accepted;
  if (pool && pool === binding(task.pool) && integer(poolAccepted) && poolAccepted && poolAccepted <= accepted && object(demand)) {
    for (const [name, n] of Object.entries(demand)) {
      if (metric(name, task.model) && positive(n) && n <= 100 * count) (result.demand ??= {})[name] = n / poolAccepted;
    }
  }
  return result;
}

export function selectionData(now = seconds()) {
  const rows = read("outcomes")?.rows, aa = benchmarks(now);
  return task => {
    if (!settings(task) || ![task.workload, task.check, task.harness].every(opaque)) return;
    return local(rows?.[key("job", task, task)], task, "job") ??
      local(rows?.[key("attempt", task, task)], task, "attempt") ?? benchmark(aa, task);
  };
}

function cost(event, observed, now) {
  // A complete job already includes retries and repairs. An attempt reports repair separately.
  if (event.work !== undefined) {
    if (!positive(event.work)) return {};
    if (event.kind === "attempt" && event.repaired) {
      return positive(event.repairWork) ? { work: event.work + event.repairWork } : {};
    }
    return { work: event.work };
  }
  const { input, cached, output } = event.usage ?? {};
  if (!observed || ![input, cached, output].every(integer) || cached > input) return {};
  const aa = benchmarks(now);
  if (aa?.feed !== "free" || !positive(aa.index) || !opaque(aa.rateVersion)) return {};
  const rates = unique(aa.rows, row => row.model === observed.model)?.usdPerMillion;
  if (!positive(rates?.input) || !positive(rates.output) ||
      (cached && !(Number.isFinite(rates.cached) && rates.cached >= 0))) return {};
  const work = ((input - cached) * rates.input + (cached ? cached * rates.cached : 0) + output * rates.output) / 1e6;
  return { work, rateVersion: aa.rateVersion };
}

function addOutcome(data, group, event, observed, now) {
  const { accepted, repaired, demand } = event;
  const completion = digest(event.id);
  if (!object(data.seen) || !object(data.rows)) throw Error();
  if (Object.hasOwn(data.seen, completion)) return;
  const row = data.rows[group] ??= { count: 0, accepted: 0, repaired: 0 };
  if (![row.count, row.accepted, row.repaired].every(integer) ||
      row.accepted > row.count || row.repaired > row.count) throw Error();
  const { work, rateVersion } = cost(event, observed, now);
  const pool = binding(event.pool);
  // A partial sum is never a complete measurement through acceptance.
  const sum = (old, value) => positive(value) && (!row.count || positive(old)) ? (old ?? 0) + value : undefined;
  // Start a new denominator when the work unit or attributable pool changes.
  const sameUnit = row.rateVersion === rateVersion;
  row.work = sameUnit ? sum(row.work, work) : work;
  row.workAccepted = (sameUnit ? row.workAccepted ?? 0 : 0) + Number(accepted);
  row.rateVersion = rateVersion;
  row.elapsed = sum(row.elapsed, event.elapsed);
  const totals = {};
  if (pool && object(demand)) {
    for (const [name, n] of Object.entries(demand)) {
      if (metric(name, observed?.model) && positive(n) && n <= 100) {
        totals[name] = row.pool === pool ? sum(row.demand?.[name], n) : n;
      }
    }
  }
  row.poolAccepted = (row.pool === pool ? row.poolAccepted ?? 0 : 0) + Number(accepted);
  row.pool = pool;
  row.demand = totals;
  row.count++;
  row.accepted += Number(accepted);
  row.repaired += Number(repaired);
  data.seen[completion] = true;
  return true;
}

export function mergeOutcome(event, now = seconds()) {
  const { id, kind, workload, check, harness, mixed = false, accepted, repaired } = event;
  if (![id, workload, check, harness].every(opaque) || !["attempt", "job"].includes(kind) ||
      ![mixed, accepted, repaired].every(v => typeof v === "boolean")) throw Error();
  const observed = !mixed && settings(event.observed) ? event.observed : undefined;
  const group = key(kind, event, observed);
  transaction(dir => {
    const data = read("outcomes", true) ?? { version: 1, seen: {}, rows: {} };
    if (addOutcome(data, group, event, observed, now)) save(dir, "outcomes", data);
  });
}

function storedEvents() {
  if (!Number.isInteger(process.getuid?.()) && absentSnapshot("jobs-v1.json")) return [];
  const data = read("jobs", true);
  if (!data) return [];
  if (!Array.isArray(data.events) || Object.keys(data).length !== 2) throw Error();
  return data.events;
}

export function mergeJob(event) {
  transaction(dir => {
    const previous = storedEvents();
    // Give optional undefined fields the same representation as a retry from JSON stdin.
    const incoming = JSON.parse(JSON.stringify(structuredClone(event)));
    const { events } = collectJobs([...previous, incoming]);
    if (events.length !== previous.length || !previous.some(e => e.id === incoming.id)) {
      save(dir, "jobs", { version: 1, events });
    }
  });
}

// Explicit maintenance only, after the host's approved follow-up and analysis periods.
export function pruneJobs(before) {
  if (!integer(before) || before > seconds()) throw Error();
  transaction(dir => {
    const { events, jobs } = collectJobs(storedEvents());
    const expired = new Set(jobs.filter(j => j.close && (j.disposition ?? j.followup ?? j.close).at < before &&
      (j.followup?.defect !== "serious" || j.disposition)).map(j => j.start.job));
    if (expired.size) save(dir, "jobs", { version: 1, events: events.filter(e => !expired.has(e.job)) });
  });
}

// Replay and live selection share one projection. Never merge path evidence into unscoped v1 rows.
export function jobHistory(events) {
  if (events === undefined) {
    try {
      return jobHistory(storedEvents());
    } catch {
      // A broken snapshot may contain an unresolved safety hold. Missing history alone is a cold start.
      return { jobs: [], unavailable: true, held: () => true, estimate: () => undefined, model: () => undefined };
    }
  }
  const { jobs } = collectJobs(structuredClone(events));
  const data = { seen: {}, rows: {} };
  return projectJobs(jobs, (key, event) => addOutcome(data, key, event, event.observed),
    (key, task) => local(data.rows[key], task, "job"));
}

function project(row, feed) {
  if (feed === "free") {
    if (!canonical(row?.slug) || !object(row.evaluations) || !object(row.pricing)) return;
    const { price_1m_input_tokens: input, price_1m_cache_hit_tokens: cached, price_1m_output_tokens: output } = row.pricing;
    const quality = row.evaluations.artificial_analysis_intelligence_index;
    if (!positive(input) || !positive(output)) return;
    return { model: row.slug, quality: Number.isFinite(quality) ? quality : undefined,
      usdPerMillion: { input, cached: Number.isFinite(cached) && cached >= 0 ? cached : undefined, output } };
  }
  if (row?.is_router !== false || row.variant_of !== null || row.publicly_available !== true ||
      typeof row.agent?.name !== "string" || row.agent.name.toLowerCase() !== "codex" ||
      !canonical(row.model?.slug) || !opaque(row.model.effort)) return;
  const { coding_agent_index: quality, cost_per_task, time_per_task_seconds } = row;
  if (!Number.isFinite(quality) || quality < 0 || quality > 100) return;
  return { model: row.model.slug, effort: row.model.effort, harness: "codex", quality,
    usdPerTask: row.cost_caveat === null && positive(cost_per_task) ? cost_per_task : undefined,
    seconds: positive(time_per_task_seconds) ? time_per_task_seconds : undefined };
}

async function download(feed, key, request) {
  const endpoint = feed === "free" ? "models/free" : "agents/coding";
  const options = { headers: { "x-api-key": key }, redirect: "error", signal: AbortSignal.timeout(10000) };
  const rows = [];
  let index, pages;
  for (let page = 1; ; page++) {
    const response = await request("https://artificialanalysis.ai/api/v2/language/" + endpoint + "?page=" + page, options);
    if (!response.ok) throw Error();
    const body = await response.json();
    const { tier, pagination: p, data } = body;
    const version = feed === "free" ? body.intelligence_index_version : body.coding_agent_index_version;
    if (!(feed === "free" ? positive(version) : opaque(version)) ||
        !(["commercial", "pro"].includes(tier) || (feed === "free" && tier === "free")) ||
        p?.page !== page || !integer(p.total_pages) || p.total_pages < page || p.total_pages > 16 ||
        !integer(p.page_size) || p.page_size > 1000 || p.has_more !== (page < p.total_pages) ||
        !Array.isArray(data) || !data.length || data.length > p.page_size ||
        (page > 1 && (version !== index || p.total_pages !== pages))) throw Error();
    index = version;
    pages = p.total_pages;
    for (const item of data) {
      const row = project(item, feed);
      if (row) rows.push(row);
    }
    if (!p.has_more) break;
  }
  if (!rows.length) throw Error();
  const data = { version: 1, source: "aa", feed, index, rows };
  if (feed === "free") {
    const rates = rows.map(row => [row.model, row.usdPerMillion]).sort(([a], [b]) => a.localeCompare(b));
    data.rateVersion = "aa-free-" + digest(rates);
  }
  return data;
}

export async function refresh(now = seconds(), request = fetch) {
  const { RAILYARD_AA_FEED: feed, RAILYARD_AA_KEY: key } = process.env;
  if (!["free", "coding"].includes(feed) || !key?.trim()) return;
  try {
    const claimed = transaction((dir, db) => {
      db.exec("CREATE TABLE IF NOT EXISTS refresh (id INTEGER PRIMARY KEY, at INTEGER, delay INTEGER)");
      const last = db.prepare("SELECT at, delay FROM refresh WHERE id = 1").get();
      if (last && now < last.at + last.delay * day) return false;
      // Stamp before I/O. A crashed refresh backs off just like a failed one.
      const delay = last ? Math.min(7, last.delay * 2) : 1;
      db.prepare("INSERT OR REPLACE INTO refresh VALUES (1, ?, ?)").run(now, delay);
      return true;
    });
    if (!claimed) return;
    const data = await download(feed, key, request);
    transaction((dir, db) => {
      if (db.prepare("UPDATE refresh SET delay = 1 WHERE at = ?").run(now).changes) {
        save(dir, "benchmarks", { ...data, retrieved: now });
      }
    });
    return true;
  } catch {
    return false;
  }
}

function jobInput() {
  const data = Buffer.alloc(limit + 1);
  let size = 0;
  while (size <= limit) {
    const n = readSync(0, data, size, data.length - size);
    if (!n) return JSON.parse(data.toString("utf8", 0, size));
    size += n;
  }
  throw Error();
}

if (import.meta.main) {
  try {
    if (process.argv[2] === "merge") mergeOutcome(JSON.parse(readFileSync(0, "utf8")));
    else if (process.argv[2] === "job") mergeJob(jobInput());
    else if (process.argv[2] === "prune-jobs") pruneJobs(Number(process.argv[3]));
    else if (process.argv[2] !== "refresh" || await refresh() === false) process.exitCode = 1;
  } catch {
    // Never echo an event, credential, fetch error or internal estimate.
    process.exitCode = 1;
  }
}
