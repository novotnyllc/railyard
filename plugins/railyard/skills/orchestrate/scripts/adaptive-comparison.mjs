// Private host evidence only. This layer cannot add a route or issue a launch.
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { pool } from "./recovery.mjs";

const number = n => Number.isFinite(n) && n >= 0;
const quality = n => number(n) && n <= 1;
const betterCapability = (a, b) => a.standard && a.standard === b.standard && quality(a.capability) &&
  quality(b.capability) && a.capability > b.capability;
const levels = ["low", "medium", "high", "xhigh", "max"];
const groupId = group => JSON.stringify(group.map(u => u.task.id).toSorted());
const identity = c => JSON.stringify([c.model, c.provider, c.route, c.expected ?? c.effort, c.effort]);
const lexical = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// A managed draw belongs to a host slot. Offline replays retain their recorded keys.
const drawKey = (c, batch) => c.group[0]?.slot ? [c.group[0].slot.id] : [batch, groupId(c.group)];

// Only an existing workload and matching check can refine the general preference.
export function workFit(peers, { standards }) {
  const { group } = peers[0];
  const standard = standards?.get(groupId(group));
  const workload = standard && group.every(u => u.task.checks.includes(standard.check)) && standard.workload;
  const performance = ["performance", "optimization", "physics", "gameplay", "coordination"].includes(workload);
  const creative = workload === "creative";
  const substantive = performance || creative || group.some(u => u.floored || u.conflict ||
    (u.slot && ["implementation", "debug", "repair", "tests"].includes(u.operation)));
  const preferred = new Set(), core = new Set();
  for (const c of peers) {
    const { model, provider } = c;
    const astra = provider === "openai" && model === "gpt-6.3-astra";
    const neon = ["antigravity-acp", "google", "antigravity"].includes(provider) &&
      ["antigravity-acp/gemini-4-neon", "gemini-4-neon"].includes(model);
    const claude = ["anthropic", "antigravity-acp", "antigravity"].includes(provider) && claudeModel(c);
    const opus = claude?.version === 506 && claude.family === "opus";
    if (astra || neon || opus) core.add(c);
    if (performance ? neon : creative ? astra || opus : astra) preferred.add(c);
    // An unrelated provider's index must not hide a stronger result on the same Claude allowance.
    if (opus && c.standard) for (const sibling of peers) {
      if (sibling.provider !== provider || sibling.poolKey !== c.poolKey || sibling.route !== c.route ||
          level(sibling) !== level(c) || !betterCapability(sibling, c) || !claudeModel(sibling)) continue;
      core.add(sibling);
      if (creative) preferred.add(sibling);
    }
  }
  // A fit preference ranks eligible peers only. A small catalog can still use every fallback.
  const tier = c => /(?:^|\/)glm(?:[-.]|$)/i.test(c.model) ? 2 : Number(substantive && !core.has(c));
  const judgment = !performance && !creative && peers.some(c => c.judge) && (c => -Number(c.judge));
  return { tier, judgment, preferred, substantive };
}

// Equivalent choices draw once per pool (or provider), then by model.
const draw = parts => Number.parseInt(createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 12), 16);
export function spread(peers, batch, { preferred, substantive }, measured = peers.some(c => c.reported !== undefined)) {
  const owner = peers.every(c => typeof c.poolKey === "string") ? c => c.poolKey :
    peers.every(c => typeof c.provider === "string" && c.provider) ? c => "provider:" + c.provider : undefined;
  if (!owner) return [["spread", false], ["spread", false]];
  // When this comparison includes a reported window, fresh measured headroom
  // halves its owner draw against unknown capacity. The bound keeps every peer
  // able to win, so one provider cannot take every tie. Each owner is weighted
  // once, so sibling families on one allowance still draw by model.
  const roomy = new Set(measured ? peers.filter(c => c.headroom === true).map(owner) : []);
  // The bonus uses the same owner key for aliases. Unrelated siblings cannot borrow it.
  const weighted = (key, bonus) => {
    const score = draw(key);
    return bonus ? Math.min(score, draw([...key, "preference"])) : score;
  };
  return [["spread", c => (roomy.has(owner(c)) ? .5 : 1) * weighted([...drawKey(c, batch), owner(c)], substantive && preferred.has(c))],
    ["spread", c => weighted([...drawKey(c, batch), owner(c), c.route, c.model], (substantive || c.group[0]?.slot) && preferred.has(c))]];
}

// Compare providers on every recent Claude start they served, listed today or not.
// One model's own count would change whenever a sibling joins or takes its place.
const rotation = c => c.starts ?? c.recent ?? 0;

// Otherwise equal routine peers on verified pools share work by real pressure,
// so a reserve band alone leaves the pressed pool a minority instead of none.
// The key orders this comparison only. Holds, ledgers, splits and fan-out keep
// the real pressure. Every participant needs complete actual windows, except one whose
// matched report is verified unused. Reconciled use must match per own window.
export function pressureShare(peers, batch, pressure, tier = () => 0) {
  if (peers.length < 2 || !pressure || new Set(peers.map(pressure)).size < 2) return;
  const usage = c => {
    const own = String(c.poolKey).slice(5) + ":";
    // A measured zero is a reading. An unread window is absent.
    const read = (c.charges ?? []).filter(([key, used]) => key.startsWith("[") && number(used));
    return read.every(([key, used]) => !used || key.startsWith(own)) &&
      Object.fromEntries(read.filter(([key]) => key.startsWith(own)).map(([key, used]) => [key.slice(own.length), used]));
  };
  const verified = c => typeof c.poolKey === "string" && number(c.poolLoad) &&
    !c.forecast?.shortfall && pressure(c) >= 0 && pressure(c) <= 2 &&
    (c.actual === true || (pressure(c) === 0 && c.reported === 0)) && usage(c);
  const best = Math.min(...peers.map(tier));
  const group = peers.filter(c => tier(c) === best);
  const effort = level(group[0]);
  const ready = c => level(c) === effort && verified(c);
  if (!["low", "medium"].includes(group[0].expected ?? group[0].effort) ||
      !group.every(ready) || peers.some(c => c.route !== "native" || fixed(c) ||
      c.group.some(u => u.constraint.pin) || level(c) < effort)) return;

  // A lone pressed allowance or a whole tier in reserve can use a healthier verified alternative.
  const low = Math.min(...group.map(pressure));
  if (low === 2 || (low > 0 && new Set(group.map(c => c.poolKey)).size === 1)) {
    const healthier = peers.filter(c => pressure(c) < low && verified(c));
    // Different efforts keep real pressure when no alternative can share the draw.
    const sameEffort = healthier.filter(c => level(c) === effort);
    const alternatives = sameEffort.length ? sameEffort : healthier;
    const next = Math.min(...alternatives.map(tier));
    group.push(...alternatives.filter(c => tier(c) === next));
  }

  // A fallback without a competing signal cannot acquire priority by omitting its readings.
  const record = c => [c.basis, c.work, c.elapsed, c.capability];
  const measured = c => record(c).some(value => value !== undefined);
  const idle = new Set(peers.filter(c => !group.includes(c) && !measured(c) && !c.suggested &&
    c.costMicros === undefined && !c.demand && !c.forecast?.expiring && isDeepStrictEqual(usage(c), {})));
  const active = peers.filter(c => !idle.has(c));
  const terms = c => [level(c), c.suggested, c.costMicros, c.demand, usage(c), rotation(c), !!c.forecast?.expiring];
  // Claude models on one allowance under the same pressure can stand in for each other.
  const stands = (c, test) => !!claudeModel(c) && active.some(s => s !== c && claudeModel(s) &&
    s.poolKey === c.poolKey && pressure(s) === pressure(c) && tier(s) <= tier(c) && test(s));
  // One without any record leaves the share to a measured sibling. Any other
  // difference in results or cost keeps the real pressure for every row.
  const rest = active.filter(c => measured(c) || !stands(c, measured));
  if (!active.every(c => ready(c) && isDeepStrictEqual(terms(c), terms(group[0]))) ||
      !rest.some(first => rest.every(c => isDeepStrictEqual(record(c), record(first)) &&
        (c.count === first.count || stands(c, s => s.count === first.count))))) {
    return idle.size ? c => idle.has(c) ? Infinity : pressure(c) : undefined;
  }
  const drawing = rest.filter(c => group.includes(c));
  const split = new Set(drawing.map(pressure)).size > 1;
  const behind = new Set(peers.filter(c => !drawing.includes(c)));
  return c => {
    if (behind.has(c)) return Infinity;
    return split ? (c.poolLoad + draw([...drawKey(c, batch), c.poolKey]) / 2 ** 48) * (1 + pressure(c)) : pressure(c);
  };
}

// Count batch assignments per verified pool, or per provider if any peer lacks one, before per model.
export const groupLoad = peers => peers.every(c => number(c.poolLoad)) ? c => c.poolLoad :
  peers.every(c => number(c.providerLoad)) && (c => c.providerLoad);

// A new cache belongs to each evaluation, including a fresh shadow evaluation.
// Only memoize lookups over fixed, selector-generated keys. Admission, quota
// and ranking still see the current ledger for every hypothetical move.
function oncePerSetting(read) {
  const cache = new Map();
  return query => {
    const key = JSON.stringify(query);
    if (!cache.has(key)) cache.set(key, read(query));
    return cache.get(key);
  };
}

export function comparisonFacts({ jobs, evidence }, lookup, expectedEffort, aliases) {
  const original = new Map(evidence?.map(row => [row.id, row.consequence ?? "unknown"]));
  return { original, expectedEffort, lookup: oncePerSetting(lookup),
    history: jobs && { unavailable: jobs.unavailable, held: oncePerSetting(key => jobs.held(key)),
      estimate: oncePerSetting(key => jobs.estimate(key)),
      // A model known to use another allowance spent nothing on this one.
      starts: oncePerSetting(({ poolKey, ...key }) => jobs.starts?.(key, model => {
        const known = aliases?.get(model);
        return !!claudeModel({ model, provider: key.provider }) && (!poolKey || !known || pool(known) === poolKey);
      })) } };
}

function stratum(group, context, candidate, binding, memberCheck) {
  const { task, operation, evidence } = group[0];
  const standard = !memberCheck && context.standards.get(groupId(group));
  const check = memberCheck ?? standard?.check ?? (group.length === 1 && task.checks.length === 1 ? task.checks[0] : undefined);
  const provider = candidate.provider ?? binding?.provider;
  if (!check || !/-v\d+$/.test(check)) return;
  const consequence = evidence?.consequence ?? "unknown";
  return { workload: standard?.workload ?? operation, check, provider, harness: context.input.client,
    route: candidate.route ?? "native", model: candidate.model, effort: candidate.expected ?? candidate.effort,
    consequence: group.every(u => u.evidence?.consequence === consequence) ? consequence : "unknown" };
}

export function heldPath(group, context, candidate, binding) {
  const { history: jobs, expectedEffort, original } = context;
  if (!jobs) return false;
  if (jobs.unavailable) return true;
  // Advice can tighten the assessment but cannot revoke the original hold.
  // A held request may predate observation of its effective serving level.
  function held(key) {
    if (!key) return false;
    const labels = new Set([key.consequence, ...group.map(u => original.get(u.task.id) ?? "unknown")]);
    const aliases = new Set([candidate.effort, key.effort]);
    for (const level of levels) if (expectedEffort(key, level) === key.effort) aliases.add(level);
    for (const consequence of labels) for (const effort of aliases) {
      if (jobs.held({ ...key, consequence, effort })) return true;
    }
    return false;
  }
  const key = stratum(group, context, candidate, binding);
  // A group must not conceal a suspended member. Missing labels cannot clear a known hold.
  if (held(key)) return true;
  if (group.length > 1) return group.some(u => heldPath([u], context, candidate, binding));
  if (key?.workload === group[0].operation && group[0].task.checks.length === 1 &&
      key.check === group[0].task.checks[0]) return false;
  return group[0].task.checks.some(check => {
    const member = stratum(group, context, candidate, binding, check);
    return held(member);
  });
}

export function pathEstimate(group, context, candidate, binding, fallback) {
  const jobs = context.history;
  if (!jobs) return fallback;
  function path(units) {
    const key = stratum(units, context, candidate, binding);
    if (key?.provider && ["visible", "silent"].includes(key.consequence)) return jobs.estimate(key);
  }
  const history = path(group);
  // Preserve admission evidence for every active or required reservation,
  // including future checkers that do not yet have a worker.
  const reserved = group.some(u => u.constraint.owner || u.review || u.operation === "acceptance" ||
    u.evidence?.commitment);
  if (!history) {
    if (group.length === 1) return fallback;
    // Retain known member charges as a lower bound. The forecast merges
    // repeated commitments. Member results cannot establish whole-group
    // quality or elapsed time, since coordination and checks can overlap.
    const parts = group.map(u => path([u]));
    if (!parts.some(Boolean)) return fallback;
    const deposits = parts.flatMap((part, i) => {
      // The grouped legacy sum would charge other members twice. Keep
      // each reservation for windows missing from that member’s path.
      const known = part?.charges ?? [];
      if (!binding || (part && !reserved)) return known;
      const { provider, ocxPool, allowance } = binding;
      const priced = new Set(known.filter(c => c.provider === provider && c.ocxPool === ocxPool &&
        c.allowance === allowance).map(c => c.window));
      const legacy = Object.entries(fallback?.parts?.[i]?.demand ?? {})
        .filter(([window, amount]) => !priced.has(window) && number(amount))
        .map(([window, amount]) => ({ provider, ocxPool, allowance, window, amount }));
      return [...known, ...legacy];
    });
    return { deposits };
  }
  // Whole path totals already include correction and fallback. Keep the exact
  // pool on every component, even if the first worker uses another allowance.
  // For an active reservation, forecastQuota uses legacy demand only
  // where no exact path charge exists. A measured zero still takes priority.
  return { ...history, deposits: history.charges, demand: reserved ? fallback?.demand : undefined };
}

export function siblingStarts(group, context, candidate, binding) {
  const key = context.history && claudeModel({ ...candidate, binding }) && stratum(group, context, candidate, binding);
  if (key?.provider && ["visible", "silent"].includes(key.consequence)) {
    return context.history.starts({ ...key, poolKey: binding && pool(binding) });
  }
}

// Wilson 95% bounds, on the same quality standard only.
function bound({ count: n, capability: p }, sign) {
  const z = 1.96;
  const offset = z * z / (4 * n);
  return (p + 2 * offset + sign * z * Math.sqrt((p * (1 - p) + offset) / n)) / (1 + 4 * offset);
}

// Baseline comparison and scoped advice use the same quality floor.
export function qualityRows(choices) {
  return choices.filter(b => !b.count || !choices.some(a =>
    a.standard === b.standard && a.count && a.capability > b.capability &&
    (!b.capability || bound(a, -1) > bound(b, 1))));
}

const sample = c => c.standard && Number.isSafeInteger(c.count) && c.count > 0 && quality(c.capability);
const required = c => c.integration || c.mandatory || c.group.some(({ constraint }) =>
  constraint.pin?.model || constraint.history || constraint.owner);
const fixed = c => required(c) || c.group.some(u => u.locked);
const canLearn = c => c.group.every(({ evidence: e }) => e?.reversible === true &&
  e.independent === true && e.check === "detecting" && e.consequence === "visible");

const level = c => levels.indexOf(c.expected ?? c.effort);

// Existing owners may finish on these models. New assignments never start on them.
export const retired = model => /(?:^|\/)claude-(?:opus|sonnet)-5[-.]5(?:$|[-@])/.test(model);

// Newest recognized version per family. A later or unfamiliar slug keeps its own place.
const claudeVersions = { opus: 506, sonnet: 506, haiku: 505, fable: 502, mythos: 502 };
function claudeModel({ model, provider, binding }) {
  if ((provider ?? binding?.provider) === "anthropic" && ["opus", "sonnet", "haiku", "fable"].includes(model)) {
    return { family: model, version: claudeVersions[model] };
  }
  const [, family, major, minor = 0] =
    /(?:^|\/)claude-(opus|sonnet|haiku|fable|mythos)-(\d+)(?:[-.](\d{1,2}))?(?:[-@]\d{8})?$/.exec(model) ?? [];
  const version = major * 100 + Number(minor);
  if (version <= claudeVersions[family]) return { family, version };
}

// Read every output and member. A group shares one derived operation, which can hide a stronger signal.
function prefersOpus(c) {
  const outputs = new Set(c.group.flatMap(u => u.task.outputs));
  if (level(c) >= levels.indexOf("high") || outputs.has("diagnosis") || c.group.some(({ evidence: e }) =>
    e?.change === "harder" || e?.consequence === "silent" || e?.reversible === false)) return true;
  if (outputs.has("repair")) return Math.max(c.pressure, c.reported ?? 0) === 0;
  return c.verified && (outputs.has("code") || outputs.has("tests"));
}

function claudeFit(peers) {
  const models = new Map(peers.map(c => [c, claudeModel(c)]).filter(([, m]) => m));
  const current = (c, family) => models.get(c)?.version === 506 && models.get(c).family === family;
  return { name: "claude-fit", has: c => models.has(c), order(rows) {
    const opus = rows.filter(c => current(c, "opus")).every(prefersOpus);
    const tier = c => current(c, opus ? "opus" : "sonnet") ? 0 :
      current(c, opus ? "sonnet" : "opus") ? (c.group[0]?.slot ? 0 : 1) : 2;
    return (a, b) => tier(a) - tier(b);
  } };
}

// Order recognized siblings that tie on every shared criterion, best sibling first.
// Removing the best undominated row each time keeps partial evidence free of cycles.
function orderSiblings(rows, fit) {
  const prefer = fit.order(rows);
  const left = rows.toSorted(prefer);
  const order = [];
  while (left.length) order.push(...left.splice(left.findIndex(b => !left.some(a => betterCapability(a, b))), 1));
  return { rows: order, decides: (a, b) => betterCapability(a, b) || prefer(a, b) !== 0 };
}

// A role floor, an exact setting and the next step for harder work are not
// optional. A media model lock or a model-only pin implies no effort.
const optional = c => c.stronger === true && !c.integration && !c.mandatory &&
  !c.group.some(({ floored, constraint }) => floored || constraint.history || constraint.owner) &&
  !c.group.every(u => u.evidence?.change === "harder" && levels.indexOf(c.effort) === levels.indexOf(u.target) + 1);
const readings = [["work", "basis", 1], ["elapsed", "standard", 1], ["capability", "standard", -1]];
// Judge each forecast on its own path. An unmeasured peer cannot discard another peer's projection.
const usable = c => (c.group.length === 1 || c.basis) && c.forecast && !c.forecast.unknown;

function eligible(choices, context) {
  const deadline = context.input.deadlineSeconds;
  const safe = choices.filter(c => !c.held && !c.forecast?.blocked);
  const late = c => !c.mandatory && number(c.elapsed) && c.elapsed > deadline;
  // Always compare quality before time. An inferior quick answer cannot
  // qualify by eliminating its stronger peer on the deadline.
  const superior = set => set.filter(b => !sample(b) || !set.some(a => sample(a) && a.standard === b.standard &&
    a.capability > b.capability && bound(a, -1) > bound(b, 1)));
  // An optional stronger effort stays only with a measured gain over the
  // lowest effort of its own setting that is neither inferior nor late. Lone,
  // unrelated, intermediate or dominated readings leave before any ranking.
  // A base that misses the deadline with its check tail is no comparison.
  const timely = superior(safe).filter(c => !late(c) && (c.mandatory || meetsDeadline(c, context)));
  // A lower measured debit also counts when it reduces a projected shortfall,
  // or when the base draws on a pressed window and no window draws more.
  // Both efforts must read the same windows. An unread debit is no comparison.
  const saves = (a, c) => {
    if (!usable(a) || !usable(c)) return false;
    const [low, high] = [a, c].map(x => new Map(x.charges.filter(([key, used]) => key.startsWith("[") && number(used))));
    const keys = [...low.keys()];
    if (!keys.length || keys.length !== high.size || !keys.every(k => high.has(k))) return false;
    return keys.some(k => high.get(k) < low.get(k)) && (c.forecast.shortfall < a.forecast.shortfall ||
      (a.forecast.pressure > 0 && keys.every(k => high.get(k) <= low.get(k))));
  };
  const bases = new Map(safe.filter(optional).map(c => {
    const lower = timely.filter(a => a.model === c.model && a.provider === c.provider &&
      a.route === c.route && level(a) < level(c));
    const floor = Math.min(...lower.map(level));
    return [c, lower.filter(a => level(a) === floor)];
  }));
  const base = c => bases.get(c) ?? [];
  const supported = safe.filter(c => !base(c).length || base(c).some(a => saves(a, c) || readings.some(([key, basis, sign]) =>
    number(a[key]) && number(c[key]) && a[basis] && a[basis] === c[basis] && sign * c[key] < sign * a[key])));
  const peers = superior(supported);
  const demonstrated = peers.some(c => sample(c) && c.capability > 0);
  if (choices[0]?.trace) {
    const qualified = new Set(peers);
    for (const c of choices) {
      if (!qualified.has(c)) c.trace.exclude(c, safe.includes(c) && !supported.includes(c) ? "effort-evidence" : "capability");
    }
  }
  return [peers.filter(c => {
    if (!late(c) && (fixed(c) || canLearn(c) || (sample(c) ? c.capability > 0 : !demonstrated))) return true;
    c.trace?.exclude(c, late(c) ? "deadline" : "evidence");
    return false;
  }), base];
}

// Compare a shared measured window only. Each alias spends the same
// balance. Never sum overlapping percentages or compare different units.
function sharedDemand(peers, balance) {
  const windows = peers.map(c => new Map(c.charges.filter(([key]) => key.startsWith("["))
    .map(([key, used, limit]) => [key, { used, remaining: limit - (balance.get(key) ?? 0) }])));
  const common = [...windows[0].keys()].filter(k => windows.every(w => number(w.get(k)?.used)));
  if (!common.length) return;
  const scarcity = key => Math.min(...windows.map(w => w.get(key).remaining));
  const [tightest] = common.sort((a, b) => scarcity(a) - scarcity(b) || lexical(a, b));
  const demand = new Map(peers.map((c, i) => [c, windows[i].get(tightest).used]));
  return c => demand.get(c);
}

// Missing observations never supply a win. Different measurement bases
// can restrict which of the remaining dimensions are comparable.
export function frontierRows(rows, dimensions, compare, comparable) {
  return rows.filter(b => !rows.some(a => {
    if (dimensions.some(k => number(a[k]) !== number(b[k]))) return false;
    const known = dimensions.filter(k => number(a[k]) && comparable(a, b, k));
    return known.every(k => compare(a, b, k) <= 0) && known.some(k => compare(a, b, k) < 0);
  }));
}

// Use the actual ordering for diagnostics, before any stable tie-break.
// Batch placement may remove contenders, so resolve the runner-up only at dispatch.
export function rankBy(peers, criteria, adaptive = false) {
  const order = criteria.filter(([, value]) => value);
  // A draw breaks a tie without becoming a reason for it.
  const decisive = rules => rules.filter(([name]) => name !== "spread");
  function compare(a, b, explain = false, rules = order) {
    for (const [name, value] of rules) {
      const diff = value(a) - value(b);
      if (diff) return explain ? (name === "spread" ? "tie" : name) : diff;
    }
    return explain ? "tie" : 0;
  }
  const sort = rules => peers.toSorted((a, b) => compare(a, b, false, rules) || (adaptive ? lexical(identity(a), identity(b)) : 0));
  if (peers.length < 2) return sort(order);
  const fit = claudeFit(peers);
  // Allowances rotate on shared counts. Inside one allowance each row keeps
  // the place its own count earns, and siblings trade only their own places.
  const across = order.map(([name, value]) => [name, name === "recent" ? rotation : value]);
  const unsampled = order.filter(([name]) => name !== "recent");
  const shared = unsampled.slice(0, unsampled.findIndex(([name]) => name === "model-load"));
  const calm = sort(unsampled), places = sort(across), before = [...places], ranked = [...places], tied = new Map();
  for (const rows of Map.groupBy(sort(order), c => {
    const owner = c.poolKey ?? c.provider;
    return owner ? JSON.stringify([owner, c.route, level(c), ...shared.map(([, value]) => String(value(c)))]) : c;
  }).values()) {
    const members = new Set(rows);
    const siblings = orderSiblings(calm.filter(c => members.has(c) && fit.has(c)), fit);
    for (const c of rows) tied.set(c, siblings);
    let place = 0, next = 0;
    places.forEach((c, i) => {
      if (!members.has(c)) return;
      const row = rows[place++];
      before[i] = row;
      ranked[i] = fit.has(row) ? siblings.rows[next++] : row;
    });
  }
  // Name what actually put the first row ahead. Equal siblings are drawn without
  // their own starts, and one that takes a place won it on the holder's terms.
  function verdict(first, second, prior, explain) {
    const { rows, decides } = tied.get(first), kin = c => rows.includes(c);
    const moved = kin(first) && kin(prior) && first !== prior, pair = kin(first) && kin(second);
    if ((moved && decides(first, prior)) || (pair && decides(first, second))) return explain ? fit.name : 1;
    const rules = pair ? unsampled : tied.get(first) === tied.get(second) ? order : across;
    return compare(moved && !pair ? prior : first, second, explain, explain ? rules : decisive(rules));
  }
  // Advisory evidence may replace a template or draw only after every
  // non-arbitrary criterion ties, including sibling fit and partial readings.
  const first = ranked[0];
  const resolve = first.group.length === 1 && first.group[0].advice;
  if (typeof resolve === "function") first.recommendation = resolve(ranked);
  const advice = first.recommendation?.suggestion;
  if (advice && !required(first) && !first.group[0].handoff && first.route === "native") {
    const candidate = ranked.find(c => c.route === "native" && c.model === advice.model && c.provider === advice.provider &&
      c.effort === advice.effort && (!c.expected || c.expected === c.effort));
    const tiedOn = ["basis", "count", "capability", "elapsed", "work", "demand", "costMicros", "pressure",
      "reported", "actual", "headroom", "verified", "poolLoad", "providerLoad", "modelLoad", "starts", "recent"];
    const tiedRules = order.filter(([name]) => !["spread", "preference", "judgment", "model-fit"].includes(name));
    if (candidate && candidate !== first && !candidate.binding?.cached &&
        tiedOn.every(k => isDeepStrictEqual(first[k], candidate[k])) &&
        !compare(first, candidate, false, tiedRules) &&
        (!fit.has(candidate) || orderSiblings(ranked.filter(c => fit.has(c) && c.provider === candidate.provider &&
          c.route === candidate.route && level(c) === level(candidate)), fit).rows[0] === candidate)) {
      ranked.splice(ranked.indexOf(candidate), 1);
      ranked.unshift({ ...candidate, recommendation: first.recommendation, adaptiveReason: "local-advice" });
      if (first.trace) first.trace.decide = () => "local-advice";
      return ranked;
    }
  }
  const { trace } = ranked[0];
  if (trace) trace.decide = () => {
    const [first, second] = ranked.filter(c => trace.has(c));
    return second && verdict(first, second, before.find(c => trace.has(c)), true);
  };
  if (adaptive && !verdict(ranked[0], ranked[1], before[0], false)) {
    return ranked.with(0, { ...ranked[0], adaptiveReason: "insufficient-evidence" });
  }
  return ranked;
}

export function rankChoices(choices, context) {
  const { input, balance = new Map() } = context;
  const { deadlineSeconds, priority } = input;
  const [candidates, lowest] = eligible(choices, context);
  // A tiny coding-index gain can survive Pareto pruning despite much higher cost and latency.
  const premium = (a, b) => a > 0 && b / a >= 1.5 - Number.EPSILON;
  // Quality is judged against every candidate, including one that is too slow.
  // The order then comes only from candidates the caller can still place.
  const peers = candidates.filter(b => {
    if (!/^(?:parts:)?aa-coding-/.test(b.basis) || b.group[0].operation !== "implementation") return true;
    const marginal = candidates.some(a => a.model === b.model && a.provider === b.provider &&
      a.route === b.route && a.basis === b.basis &&
      levels.indexOf(a.expected ?? a.effort) < levels.indexOf(b.expected ?? b.effort) &&
      b.capability > a.capability && b.capability - a.capability < .005 - Number.EPSILON &&
      premium(a.work, b.work) && premium(a.elapsed, b.elapsed));
    if (marginal) b.trace?.exclude(b, "diminishing-returns");
    return !marginal;
  }).filter(context.admit ?? (() => true));
  for (const choice of peers) choice.qualified = peers.length;
  if (peers.length < 2) return peers;
  // A surviving optional effort counts on a dimension only with a matching
  // reading on its base effort, including a base that lacks other evidence.
  const unproven = (c, key, basis) => lowest(c).length > 0 &&
    !lowest(c).some(a => number(a[key]) && a[basis] === c[basis]);
  const timed = c => number(c.elapsed) && !unproven(c, "elapsed", "standard");
  // Build one comparison order for the whole set. Pairwise skipping of
  // incomparable dimensions can cycle and reintroduce listing order.
  function metric(key, basis, sign = 1) {
    const observed = peers.filter(c => number(c[key]) && c[basis] && !unproven(c, key, basis));
    if (!observed.length || observed.some(c => c[basis] !== observed[0][basis])) return;
    // A lone observation is not a comparison. An explicit priority can
    // still prefer confirmed performance over a completely unknown one.
    if (observed.length < 2 && priority !== (key === "elapsed" ? "time" : key)) return;
    return c => observed.includes(c) ? sign * c[key] : Infinity;
  }
  const metrics = {
    work: metric("work", "basis"),
    time: metric("elapsed", "standard"),
    capability: metric("capability", "standard", -1),
  };
  const whole = peers.every(c => c.group.length === 1 || c.basis);
  const known = peers.every(usable);
  const demand = whole && sharedDemand(peers, balance);
  const fit = workFit(peers, context);
  // A gateway offer carries its own verified direct reading and has no ledger.
  // A peer with unknown pressure ties with the least pressed direct pool, so
  // it is treated as neither empty nor free and known pools keep their order.
  const direct = peers.filter(c => c.route === "gateway");
  const floor = Math.min(...direct.map(c => c.pressure));
  const metered = c => c.binding && c.charges.some(([key]) => key.startsWith("["));
  const pressure = known ? c => c.forecast.pressure :
    direct.length ? c => c.route === "gateway" ? c.pressure :
      usable(c) ? c.forecast.pressure : metered(c) ? c.pressure : floor :
    // Keep each usable forecast and reported pressure, including meter-only
    // readings. Only an unbound pool ranks as balanced. Admission and holds still apply.
    peers.some(c => c.binding) && (c => usable(c) ? c.forecast.pressure : c.binding ? c.pressure : 0);
  // A fresh provider report can only raise ranking pressure on its own path.
  const base = pressure;
  const weighted = peers.some(c => number(c.reported))
    ? c => Math.max(base ? base(c) : 0, c.reported ?? 0) : base;
  const shared = pressureShare(peers, input.batch, weighted, fit.tier);
  // An unbound fallback outside the draw cannot change its keys from pools to providers.
  const drawing = shared ? peers.filter(c => Number.isFinite(shared(c))) : peers;
  const draws = spread(drawing, input.batch, fit);
  return rankBy(peers, [
    ["deadline", number(deadlineSeconds) && (c => !timed(c) ? 1 : c.elapsed > deadlineSeconds ? 2 : 0)],
    [priority === "time" ? "elapsed" : priority, metrics[priority]],
    // An unread peer cannot hide another peer's projected shortfall.
    ["shortfall", peers.some(usable) && (c => usable(c) ? c.forecast.shortfall : 0)],
    ["pressure", shared ?? weighted],
    ["demand", weighted && peers.some(c => weighted(c) > 0) && demand],
    ["work", metrics.work], ["elapsed", metrics.time],
    ["expiring", known && (c => -Number(c.forecast.expiring))],
    ["preference", peers.some(c => c.suggested) && (c => -Number(c.suggested))],
    ["effort", c => levels.indexOf(c.expected ?? c.effort)],
    ["model-fit", fit.tier],
    ["route", c => Number(c.route !== "native")],
    ["demand", demand],
    ["pool-load", groupLoad(drawing)],
    ["recent", peers.every(canLearn) && (c => c.recent ?? 0)],
    ["judgment", fit.judgment],
    draws[0],
    ["model-load", c => c.modelLoad],
    draws[1],
  ], true);
}

// Only legacy step measurements need the separate check tail. A path
// measured through acceptance already includes its own wait and review.
// With missing timings this is only a lower bound for rejecting known misses.
function checkTail(group, { input, tasksById, checks = [] }) {
  const done = new Map(group.map(u => [u.task.id, 0]));
  const workers = new Map();
  const lanes = Array(Math.min(input.slots ?? checks.length, checks.length)).fill(0);
  let tail = 0;
  for (const check of checks) {
    const { task, constraint } = check.group[0];
    // Ordinary deferred dependencies have no choice of their own in this
    // batch. Walk through them to the latest known predecessor on each path.
    const dependencies = new Set(task.dependencies);
    for (const id of dependencies) {
      if (!done.has(id)) for (const dep of tasksById.get(id).dependencies) dependencies.add(dep);
    }
    const parents = [...dependencies].filter(id => done.has(id));
    if (!parents.length) continue;
    const worker = constraint.owner?.worker;
    const start = Math.max(lanes[0], workers.get(worker) ?? 0, ...parents.map(id => done.get(id)));
    const end = start + (number(check.elapsed) ? check.elapsed : 0);
    lanes[0] = end;
    lanes.sort((a, b) => a - b);
    done.set(task.id, end);
    if (worker) workers.set(worker, end);
    tail = Math.max(tail, end);
  }
  return tail;
}

// Use the same admission test for previewing a replacement and assigning
// after release. A complete path already includes checks, but a missing or
// stale estimate cannot make a known checker faster than its own duration.
export function meetsDeadline(choice, context, tail) {
  const { deadlineSeconds } = context.input;
  if (!number(deadlineSeconds)) return true;
  tail ??= checkTail(choice.group, context);
  return tail <= deadlineSeconds &&
    (choice.basis === "path-v1" || !number(choice.elapsed) || choice.elapsed + tail <= deadlineSeconds);
}

function reserve(balance, choice) {
  for (const [key, amount] of choice.charges) {
    if (number(amount)) balance.set(key, (balance.get(key) ?? 0) + amount);
  }
}

function flexibility(choices) {
  // More effort levels on the same single allowance do not make a job
  // more flexible. Compare each distinct set of finite resources once.
  return new Set(choices.map(c => JSON.stringify(c.charges.filter(([, , limit]) => Number.isFinite(limit))
    .map(([key]) => key).sort()))).size;
}

// Greedy placement with at most one prior job displaced per failed fit.
// The caller has already committed owners and all mandatory checks.
export function planBatch(groups, balance, context, choicesFor) {
  const planned = new Map();
  let spent = new Map(balance);
  const initial = new Map(), tails = new Map();
  function options(group, ledger, wanted = () => true) {
    return choicesFor(group, ledger, choice => {
      const late = !meetsDeadline(choice, context, tails.get(group));
      const excluded = initial.has(group) && !initial.get(group).has(identity(choice));
      if (late || excluded) choice.trace?.exclude(choice, late ? "deadline" : "batch");
      return !late && !excluded && wanted(choice);
    });
  }
  const order = Array.from(groups, group => {
    if (number(context.input.deadlineSeconds)) tails.set(group, checkTail(group, context));
    const choices = options(group, spent);
    initial.set(group, new Set(choices.map(identity)));
    return { group, id: groupId(group), flexibility: flexibility(choices), count: choices.length, first: choices[0] };
  }).sort((a, b) => a.flexibility - b.flexibility || a.count - b.count || lexical(a.id, b.id));

  function moveOne(group) {
    for (const [donor, current] of planned) {
      if (initial.get(donor).size < 2) continue;
      // Do not remove a payment another path may have counted on. A
      // positive shared commitment stays reserved through the whole batch.
      if (current.charges.some(([key]) => key.startsWith("commitment:"))) continue;
      const free = new Map(balance);
      for (const [other, choice] of planned) if (other !== donor) reserve(free, choice);
      for (const fit of options(group, free)) {
        const next = new Map(free);
        reserve(next, fit);
        const [alternate] = options(donor, next, c => identity(c) !== identity(current) &&
          (!number(context.input.deadlineSeconds) || !number(current.elapsed) || number(c.elapsed)) &&
          (!sample(current) || (sample(c) && c.standard === current.standard && c.capability >= current.capability)));
        if (!alternate) continue;
        reserve(next, alternate);
        if (alternate.trace) alternate.trace.decide = () => "batch";
        if (fit.trace) fit.trace.decide = () => "batch";
        planned.set(donor, alternate);
        planned.set(group, fit);
        spent = next;
        return;
      }
    }
  }

  for (const { group, count, first } of order) {
    if (!count) continue;
    const best = planned.size ? options(group, spent)[0] : first;
    if (best) {
      reserve(spent, best);
      planned.set(group, best);
    } else {
      // A speculative displacement can fit this job but strand the donor.
      const failed = group[0].trace;
      moveOne(group);
      if (failed && !planned.has(group)) for (const unit of group) unit.trace = failed;
    }
  }
  return planned;
}

// A voluntary change requires measured, non-overlapping estimates of
// remaining work on one common constrained window, including cold setup.
// The host retains sole ownership and still has to stop and reconcile.
export function compareRemaining({ owner, replacement, handoff, context, deadlineSeconds }) {
  if (!["warm", "cold"].includes(context) || handoff?.reuse !== "measured" ||
      !quality(owner?.capability) || !quality(replacement?.capability) ||
      replacement.capability < owner.capability) return false;
  const fields = ["demand", "work", "elapsed"];
  if (!fields.every(k => [owner, replacement, handoff].every(c => number(c[k])))) return false;
  const total = key => replacement[key] + handoff[key];
  if (!fields.every(k => number(total(k)))) return false;
  if (deadlineSeconds !== undefined) {
    if (!number(deadlineSeconds) || total("elapsed") > deadlineSeconds) return false;
    if (owner.elapsed > deadlineSeconds) return true;
  }
  for (const k of fields) if (total(k) !== owner[k]) return total(k) < owner[k];
  return false;
}
