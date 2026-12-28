// Local evidence only. This file cannot grant access, propose tools or start work.
import { createHash, randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readSync,
  renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { frontierRows, qualityRows } from "./adaptive-comparison.mjs";
import { canonical, opaque } from "./recovery.mjs";
import { repoConfig } from "../../../hooks/repo-config.js";

const maximum = 128 * 1024, fresh = 30 * 86400;
const fields = (value, keys) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).every(k => keys.includes(k));
const list = (a, max, valid) => Array.isArray(a) && a.length <= max && a.every(valid);
const distinct = a => new Set(a).size === a.length;
const token = s => opaque(s) && /^[A-Za-z0-9]/.test(s) && s.length <= 64;
const version = s => token(s) && /\d/.test(s);
const kinds = ["release", "practitioner", "benchmark", "local"];
const caveats = ["exposure", "promotion", "small-sample", "early", "indirect", "uncertain"];
const dimensions = ["acceptance", "elapsed", "work", "costMicros", "pressure"];
const scope = ["client", "workload", "check", "output"];
const key = row => JSON.stringify(scope.map(k => row?.[k]));
const setting = ({ model, provider, version, effort }) => ({ model, provider, version, effort });
const identity = r => canonical(r.model) && !r.model.includes("..") && !r.model.includes("//") &&
  !r.model.includes(":") && !/(^|\/)gemini-pro-orchestrator-neon$/i.test(r.model) && token(r.provider) && version(r.version);
const same = (a, b) => a.model === b.model && a.provider === b.provider;
const comparable = (e, r) => r.workload === e.workload && r.check === e.check && r.output === e.output;
const check = s => token(s) && /-v\d+$/.test(s);
const link = s => typeof s === "string" && s.length <= 240 &&
  /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[A-Za-z0-9._~/-]*)?$/.test(s);
function measurement(m) {
  return fields(m, [...dimensions, "method", "runs", "whole"]) && check(m.method) && m.whole === true &&
    Number.isSafeInteger(m.runs) && m.runs > 0 && dimensions.some(k => m[k] !== undefined) &&
    dimensions.every(k => m[k] === undefined || (Number.isFinite(m[k]) && m[k] >= 0 &&
      m[k] <= (k === "acceptance" || k === "pressure" ? 1 : Number.MAX_SAFE_INTEGER)));
}

function valid(entry, now) {
  return fields(entry, [...scope, "harness", "roles", "reports"]) &&
    ["codex", "claude", "antigravity"].includes(entry.client) && version(entry.harness) &&
    token(entry.workload) && token(entry.output) && check(entry.check) &&
    list(entry.roles, 16, token) && entry.roles.length && distinct(entry.roles) &&
    list(entry.reports, 32, r => fields(r, ["workload", "check", "output", "model", "provider", "version", "effort",
      "observedAt", "kind", "origin", "ref", "finding", "caveats", "metrics", "dimension"]) &&
      token(r.workload) && token(r.output) && check(r.check) && identity(r) &&
      ["low", "medium", "high", "xhigh", "max"].includes(r.effort) &&
      Number.isSafeInteger(r.observedAt) && r.observedAt > 0 && r.observedAt <= now &&
      kinds.includes(r.kind) && token(r.origin) && (r.kind === "local" ? token(r.ref) : link(r.ref)) &&
      ["supports", "against", "mixed", "available"].includes(r.finding) &&
      (r.dimension === undefined || [...dimensions, "fidelity", "intent", "rebuild", "resumption", "requirements",
        "workers", "interventions"].includes(r.dimension)) &&
      (r.caveats === undefined || list(r.caveats, 6, x => caveats.includes(x))) &&
      (["local", "benchmark"].includes(r.kind) ? measurement(r.metrics) : r.metrics === undefined)) &&
    entry.reports.length > 0;
}

// Count a connected set of original sources and links once. A single
// study can measure several settings, and report both wins and failures.
function studies(reports) {
  const pending = new Set(reports.toSorted((a, b) => a.observedAt - b.observedAt ||
    a.origin.localeCompare(b.origin) || a.ref.localeCompare(b.ref) || bySetting(a).localeCompare(bySetting(b)) || a.kind.localeCompare(b.kind)));
  const groups = [];
  for (const r of pending) {
    const group = new Set([r]);
    for (const member of group) {
      pending.delete(member);
      for (const copy of pending) {
        if (member.origin === copy.origin || member.ref === copy.ref) group.add(copy);
      }
    }
    groups.push([...group]);
  }
  return groups;
}

const bySetting = r => JSON.stringify(setting(r));
function combine(copies) {
  const [first] = copies;
  const inconsistent = copies.some(r => r.kind !== first.kind || !isDeepStrictEqual(r.metrics, first.metrics));
  const disagreement = inconsistent || copies.some(r => r.finding !== first.finding);
  return { ...first, inconsistent, finding: disagreement ? "mixed" : first.finding,
    caveats: [...new Set(copies.flatMap(r => r.caveats ?? []))].sort() };
}

// Each independent report gives per-run means under one method. One
// incomplete observation leaves the combined dimension unknown.
function average(rows) {
  const standard = rows[0].metrics.method;
  const count = rows.reduce((n, r) => n + r.metrics.runs, 0);
  const means = {};
  for (const k of dimensions) {
    if (Number.isSafeInteger(count) && rows.every(r => r.metrics[k] !== undefined)) {
      const first = rows[0].metrics[k];
      if (rows.every(r => r.metrics[k] === first)) {
        means[k] = first;
        continue;
      }
      // Compensate the sum so error does not grow with the sample count.
      let sum = 0, error = 0;
      for (const { metrics } of rows) {
        const term = metrics[k] * metrics.runs - error;
        const next = sum + term;
        error = next - sum - term;
        sum = next;
      }
      means[k] = sum / count;
    }
  }
  return { ...means, standard, count, capability: means.acceptance, rows };
}

function compareMean(a, b, k) {
  const delta = a[k] - b[k];
  // A pooled product, sum and division can move a mean by a few ulps.
  // Compare standalone costs exactly, including large integer micro-units.
  if ((a.rows.length > 1 || b.rows.length > 1) &&
      Math.abs(delta) <= 4 * Number.EPSILON * Math.max(a[k], b[k])) return 0;
  return k === "acceptance" ? -delta : delta;
}

export function summarize(entry, now, eligible = () => true) {
  const excluded = [], rows = [];
  const exclude = (r, reason) => excluded.push({ ...setting(r), origin: r.origin, reason });
  const relevant = entry.reports.filter(r => {
    if (comparable(entry, r)) return true;
    exclude(r, "different-standard");
    return false;
  });
  for (const group of studies(relevant)) {
    for (const copies of Object.values(Object.groupBy(group, bySetting))) {
      const [first, ...rest] = copies;
      const reason = now - group[0].observedAt >= fresh ? "stale" : !eligible(first) ? "not-current-or-eligible" : undefined;
      if (reason) exclude(first, reason);
      else rows.push({ ...combine(copies), group });
      for (const r of rest) exclude(r, reason ?? "same-source");
    }
  }
  const gaps = kinds.filter(k => !rows.some(r => r.kind === k));
  const early = rows.some(r => r.kind === "release" || r.caveats.includes("early"));
  const usable = rows.filter(r => r.kind !== "release" && r.finding !== "available" &&
    !r.caveats.some(c => ["promotion", "indirect"].includes(c)));
  const basis = ["local", "benchmark", "practitioner"].find(k => usable.some(r => r.kind === k));
  const peers = usable.filter(r => r.kind === basis);
  const measured = peers.filter(r => r.metrics);
  const samples = Object.values(Object.groupBy(measured, r => JSON.stringify([bySetting(r), r.metrics.method]))).map(average);
  const qualified = qualityRows(samples);
  const frontier = frontierRows(qualified, dimensions,
    compareMean, (a, b) => a.standard === b.standard);
  for (const sample of samples) {
    if (frontier.includes(sample)) continue;
    for (const r of sample.rows) exclude(r, qualified.includes(sample) ? "dominated" : "quality");
  }
  const remaining = measured.length ? frontier.flatMap(s => s.rows) : peers;
  const contrary = peers.some(r => r.inconsistent) || remaining.some(r => r.finding !== "supports") || frontier.some(s => s.acceptance === 0);
  const missing = frontier.some(m => [m.acceptance, m.elapsed, m.work].includes(undefined) ||
    (m.costMicros === undefined && m.pressure === undefined));
  const alternatives = [...new Map(remaining.map(r => [bySetting(r), setting(r)])).values()];
  const reason = !rows.length ? (excluded[0]?.reason ?? "no-match") : !basis ? "no-task-evidence" : contrary ? "conflict" :
    missing ? "missing-dimensions" : alternatives.length !== 1 ? "tradeoff" : basis;
  const suggestion = reason === basis ? alternatives[0] : undefined;
  return { reason, suggestion, alternatives, excluded, gaps,
    caveats: [...new Set(rows.flatMap(r => r.caveats))].sort(),
    independent: new Set(peers.map(r => r.group)).size,
    confidence: !suggestion ? "unresolved" : early || !measured.length || measured.some(r => r.metrics.runs < 5 ||
      r.caveats.length) ? "provisional" : "measured" };
}

const requireData = (ok, reason = "invalid-evidence") => { if (!ok) throw Error(reason); };
function directory(create) {
  let dir = homedir();
  requireData(isAbsolute(dir) && Number.isInteger(process.getuid?.()), "unsafe-directory");
  for (const name of [".config", "railyard"]) {
    dir = join(dir, name);
    if (create) {
      try { mkdirSync(dir, { mode: 0o700 }); }
      catch (e) { if (e.code !== "EEXIST") throw e; }
    }
    const stat = lstatSync(dir);
    requireData(stat.isDirectory() && stat.uid === process.getuid() && !(stat.mode & 0o022), "unsafe-directory");
  }
  return join(dir, "recommendations.json");
}
function parse(fd) {
  const bytes = Buffer.alloc(maximum + 1);
  let used = 0, n;
  while (used <= maximum && (n = readSync(fd, bytes, used, bytes.length - used, null))) used += n;
  requireData(used <= maximum, "too-large");
  const raw = bytes.toString("utf8", 0, used);
  return { raw, data: JSON.parse(raw) };
}
const digest = raw => createHash("sha256").update(raw).digest("hex");

// Preserve the assessment at refresh for inspection. Never route from
// the stored verdict. Re-evaluate age and eligibility at selection time.
function assessment(entry, now) {
  const { reason, confidence, alternatives } = summarize(entry, now);
  return { reason, confidence, alternatives };
}

function stored(record, now) {
  const { refreshedAt, assessment: prior, ...entry } = record ?? {};
  return Number.isSafeInteger(refreshedAt) && refreshedAt > 0 && refreshedAt <= now &&
    valid(entry, refreshedAt) && isDeepStrictEqual(prior, assessment(entry, refreshedAt));
}

export function readAdvice(now) {
  let fd;
  try {
    fd = openSync(directory(false), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = fstatSync(fd);
    requireData(info.isFile() && info.uid === process.getuid() && info.nlink === 1 && !(info.mode & 0o077) &&
      info.size <= maximum, "unsafe-file");
    const { raw, data } = parse(fd);
    requireData(fields(data, ["schema", "id", "savedAt", "entries", "previous"]) && data.schema === 1 && token(data.id) &&
      Number.isSafeInteger(data.savedAt) && data.savedAt > 0 && data.savedAt <= now &&
      Array.isArray(data.entries) && data.entries.length <= 64 &&
      (data.previous === undefined || (Array.isArray(data.previous) && data.previous.length <= 64)));
    const keys = data.entries.map(key);
    const entries = data.entries.filter((e, i) => stored(e, data.savedAt) && keys.indexOf(keys[i]) === keys.lastIndexOf(keys[i]));
    const skipped = data.entries.length - entries.length;
    const prior = data.previous ?? [];
    const corrupt = skipped || !prior.every(e => stored(e, data.savedAt)) || !distinct(prior.map(key));
    return { revision: digest(raw), entries, previous: corrupt ? undefined : data.previous,
      savedAt: data.savedAt, status: corrupt ? "partial" : "ok", skipped };
  } catch (e) {
    if (e.code === "ENOENT") return { status: "absent", revision: "absent", entries: [] };
    return { status: "invalid-or-unsafe", entries: [] };
  } finally { if (fd !== undefined) closeSync(fd); }
}

// Match a single exact, versioned check. Never spread one member's advice
// over a larger assignment, or infer a model release from a moving alias.
export function matchAdvice(state, input, unit, standard, request, now) {
  if (!state || !standard) return;
  const { task, constraint } = unit;
  const { versions } = input;
  const skip = reason => ({ reason });
  if (!fields(versions, ["harness", "models"]) || !version(versions.harness) ||
      !list(versions.models, 512, m => fields(m, ["model", "provider", "version"]) && identity(m)) ||
      !distinct(versions.models.map(r => JSON.stringify([r.provider, r.model])))) return skip("unknown-version");
  if (task.outputs.length !== 1 || task.checks.length !== 1 || standard.check !== task.checks[0]) return skip("different-standard");
  const target = key({ ...standard, client: input.client, output: task.outputs[0] });
  const entry = state.entries.find(e => key(e) === target);
  if (!entry) return skip(state.status === "ok" ? "no-match" : state.status);
  if (entry.harness !== versions.harness) return skip("harness-changed");
  if (!entry.roles.includes(request ? request.role : unit.operation)) return skip("different-role");
  if (request && !request.automatic || unit.target === "persistent" || unit.conflict || unit.review ||
      constraint.pin || constraint.owner || constraint.history || constraint.engine || constraint.attempts?.length) return skip("protected");
  return peers => summarize(entry, now, r =>
    versions.models.some(m => same(m, r) && m.version === r.version) &&
    peers.some(c => same(c, r) && c.effort === r.effort && (!c.expected || c.expected === r.effort) &&
      c.route === "native" && !c.binding?.cached));
}

function refresh(command, input, now) {
  const current = readAdvice(now);
  const { entries, previous, revision, savedAt, status, skipped } = current;
  if (command === "inspect") return { revision, savedAt, status, skipped, canRollback: !!previous,
    entries: entries.map(e => ({ ...e, ...summarize(e, now) })) };
  requireData(["ok", "absent"].includes(status), "repair-file");
  const rollback = command === "rollback";
  requireData(rollback ? fields(input, ["revision"]) : ["preview", "save"].includes(command) &&
    fields(input, ["revision", "updates"]) && list(input.updates, 64, e => valid(e, now)) &&
    input.updates.length && distinct(input.updates.map(key)));
  if (rollback) requireData(previous, "no-prior-revision");
  const next = new Map(entries.map(e => [key(e), e]));
  const changes = (rollback ? [...new Set([...next.keys(), ...previous.map(key)])] : input.updates.map(key)).map(k => {
    const before = next.get(k), after = (rollback ? previous : input.updates).find(e => key(e) === k);
    const summary = e => e && summarize(e, now);
    const proposed = summary(after);
    if (!rollback) {
      if (command === "save") requireData(proposed.independent > 0, "no-fresh-evidence");
      next.set(k, { ...after, refreshedAt: now, assessment: assessment(after, now) });
    }
    return { scope: JSON.parse(k), roles: (after ?? before).roles, before: summary(before) ?? null, after: proposed ?? null };
  });
  if (command === "preview") return { revision, changes };
  requireData(input.revision === revision, "revision-conflict");
  requireData(next.size <= 64, "too-many-scopes");
  const raw = JSON.stringify({ schema: 1, id: randomUUID(), savedAt: now,
    entries: rollback ? previous : [...next.values()], previous: rollback ? undefined : entries }) + "\n";
  requireData(Buffer.byteLength(raw) <= maximum, "too-large");
  const file = directory(true), lock = file + ".lock";
  const fd = openSync(lock, "wx", 0o600);
  let committed = false;
  try {
    writeFileSync(fd, raw);
    fsyncSync(fd);
    requireData(readAdvice(now).revision === revision, "revision-conflict");
    renameSync(lock, file);
    committed = true;
  } finally {
    closeSync(fd);
    if (!committed) unlinkSync(lock);
  }
  return { revision: digest(raw), changes };
}

if (import.meta.main) {
  try {
    const command = process.argv[2];
    requireData(!repoConfig().off, "repository-off");
    const input = command === "inspect" ? {} : parse(0).data;
    console.log(JSON.stringify(refresh(command, input, Math.floor(Date.now() / 1000))));
  } catch (error) {
    const reason = error.code === "EEXIST" ? "revision-conflict" :
      /^[a-z-]+$/.test(error.message) ? error.message : "invalid-or-unavailable";
    console.log(JSON.stringify({ action: "blocked", reason }));
    process.exitCode = 1;
  }
}
