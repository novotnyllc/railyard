// Translate one local T3 capability snapshot. Never invoke a host or accept
// a worker brief here. The provider of a model and its launcher are distinct.
import { createHash } from "node:crypto";
import { canonical, opaque, bound } from "./recovery.mjs";

// Nested command IDs encode separators several times. Compare verbatim.
// Keep this syntax out of task IDs, preferences and other launchers.
export const t3Id = s => typeof s === "string" && s.length <= 1024 &&
  /^[A-Za-z0-9_.-](?:[A-Za-z0-9_.:-]|%(?:25|3A))*$/i.test(s);

export const effortKeys = { codex: "reasoningEffort", claudeAgent: "effort", antigravity: "thought_level" };
const harness = { codex: "codex", claudeAgent: "claude", antigravity: "antigravity" };
const levels = ["low", "medium", "high", "xhigh", "max"];
const runtime = ["approval-required", "auto-accept-edits", "auto", "full-access"];
const regular = ["gemini-4-neon", "antigravity-acp/gemini-4-neon"];
const role = { implementation: "implementation", repair: "implementation", tests: "test",
  research: "research", architecture: "design", design: "design" };
const digest = values => createHash("sha256").update(JSON.stringify(values)).digest("hex");
const list = a => Array.isArray(a) && a.every(opaque);
const unique = (rows, id, field = "id") => Array.isArray(rows) && rows.filter(r => r?.[field] === id).length === 1;
const shape = (obj, keys) => obj && typeof obj === "object" && Object.keys(obj).every(k => keys.includes(k));
const hash = v => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);

export function providerFor(driver, model) {
  if (model.includes("/")) return model.split("/")[0];
  if (driver === "codex" && /^gpt-/.test(model)) return "openai";
  if (driver === "claudeAgent" && /^claude-/.test(model)) return "anthropic";
  if (driver === "antigravity" && /^gemini-/.test(model)) return "antigravity";
}

function enabled(p, c) {
  return t3Id(p?.providerInstanceId) && Object.hasOwn(effortKeys, p.driverKind) && p.canRunChildTask === true &&
    Array.isArray(p.constraints) && !p.constraints.length &&
    (p.runtimeModes == null || (Array.isArray(p.runtimeModes) && p.runtimeModes.includes(c.runtimeMode)));
}

// T3 counts omissions after search. Only the original unfiltered request plus
// the full response can establish that no primary deployment was filtered out.
export function completeForPrimary(c, request, names, rows) {
  if (!shape(request, ["refresh", "environmentId"]) || request.refresh !== true ||
      (request.environmentId !== undefined && !t3Id(request.environmentId))) return false;
  return c.providers.every(p => enabled(p, c) && unique(c.providers, p.providerInstanceId, "providerInstanceId") &&
    (p.providerInstanceId === c.inheritedProviderInstanceId || p.canRunCrossProviderChildTask === true) &&
    (p.omittedModels === undefined || p.omittedModels === 0) &&
    Array.isArray(p.models) && p.models.every(m => canonical(m?.id) && (!names.includes(m.id) ||
      rows.some(r => !r.disputed && r.providerInstanceId === p.providerInstanceId && r.model === m.id))));
}

export function validLeadEffort(driver, effort) {
  return Object.hasOwn(effortKeys, driver) &&
    (effort === undefined || levels.includes(effort) || (driver === "codex" && effort === "persistent"));
}

// Preserve the exact served ID. Unknown provenance cannot satisfy a
// provider-specific grant. Duplicate instances or settings are ambiguous.
export function capabilityRows(c) {
  const rows = [];
  if (!Array.isArray(c?.providers)) return rows;
  for (const p of c.providers) {
    const { providerInstanceId, driverKind, models } = p ?? {};
    if (!Array.isArray(models)) continue;
    const ambiguous = !unique(c.providers, providerInstanceId, "providerInstanceId");
    const option = effortKeys[driverKind];
    // Keep disputes as non-routable evidence for ordered-pair resolution.
    // A conflicted deployment cannot establish an outage.
    const available = enabled(p, c);
    for (const m of models) {
      const model = m?.id;
      if (!canonical(model) || model.includes("..") || model.includes("//") || model.endsWith("/")) continue;
      const provider = providerFor(driverKind, model);
      if (ambiguous || !unique(models, model) || (m.provider !== undefined && m.provider !== provider) ||
          (provider && !opaque(provider))) {
        rows.push({ providerInstanceId, model, disputed: true });
        continue;
      }
      if (!available || !Array.isArray(m.options) || m.alias || m.nativeAlias ||
          m.hidden || (m.visibility && m.visibility !== "list") || m.disabled || m.enabled === false || m.spawn === false || m.multi_agent_version === "disabled" ||
          /^(?:opus|sonnet|haiku|astra|auto|ultracode|persistent)$|(?:^|[-/.])latest$/i.test(model) ||
          (/neon/i.test(model) && !regular.includes(model)) || /orchestrator.*neon/i.test(m.label) ||
          (driverKind === "antigravity" && model.includes("/")) ||
          (driverKind === "claudeAgent" && !/^claude-[a-z]+-\d/.test(model)) ||
          (driverKind === "codex" && model === "gemini-4-neon")) continue;
      const effort = m.options.find(o => o?.id === option);
      const toggle = m.options.find(o => o?.id === "ultracode");
      if (!effort) continue;
      if (!unique(m.options, option) || !list(effort.values) ||
          (effort.default != null && !effort.values.includes(effort.default)) ||
          (toggle && (driverKind !== "claudeAgent" || !unique(m.options, toggle.id) ||
            !Array.isArray(toggle.values) || !toggle.values.includes(false)))) {
        rows.push({ providerInstanceId, model, disputed: true });
        continue;
      }
      const supported = levels.filter(level => effort.values.includes(level));
      if (!supported.length) continue;
      rows.push({ providerInstanceId, driverKind, provider, model, option, levels: supported, default: effort.default,
        toggle: !!toggle, cross: p.canRunCrossProviderChildTask === true });
    }
  }
  return rows;
}

export function t3Request(host, id) {
  const rows = host.t3?.requests;
  if (!Array.isArray(rows)) return;
  const matching = rows.filter(r => r?.id === id);
  if (matching.length) return matching.length === 1 ? matching[0] : {};
}

export const requiresT3 = (host, rule) => rule?.pin?.transport === "t3" || !!t3Request(host, rule?.id);

export function t3Parent(c) {
  if (!Array.isArray(c?.providers) || !t3Id(c.parentThreadId) || !t3Id(c.inheritedProviderInstanceId) ||
      !runtime.includes(c.runtimeMode) || !["default", "plan"].includes(c.interactionMode) ||
      !["appOwnedSubagents", "asyncPolling", "threadManagement", "cancellation", "incrementalThreadRead"]
        .every(key => c.features?.[key] === true) ||
      !unique(c.providers, c.inheritedProviderInstanceId, "providerInstanceId")) return;
  return c.providers.find(p => p?.providerInstanceId === c.inheritedProviderInstanceId);
}

export function t3Inventory(host) {
  const { t3, session, grants } = host;
  const c = t3?.capabilities;
  const gap = { routes: [], gaps: 1 };
  if (!shape(t3, ["environmentId", "projectId", "workspace", "base", "revision", "checkedAt", "requests", "capabilities"]) ||
      !t3Id(session) || !t3Id(t3?.environmentId) || !t3Id(t3.projectId) || !hash(t3.workspace) ||
      typeof t3.base !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(t3.base) || t3.revision !== host.revision ||
      c?.parentThreadId !== session || !Array.isArray(grants)) return gap;
  const parent = t3Parent(c);
  if (!parent || harness[parent.driverKind] !== host.client ||
      (/neon/i.test(c.inheritedModel) && !regular.includes(c.inheritedModel))) return gap;
  const rows = capabilityRows(c).filter(r => !r.disputed);
  const routes = [];
  for (const g of grants) {
    if (g?.transport !== "t3" || !opaque(g.permission) || !unique(grants, g.permission, "permission") ||
        g.host !== t3.environmentId || g.projectId !== t3.projectId || g.billing !== "included" ||
        (g.provider !== undefined && !opaque(g.provider)) || (g.model !== undefined && !canonical(g.model)) ||
        !Array.isArray(g.providerInstanceIds) || !g.providerInstanceIds.every(t3Id) || !list(g.data) || !list(g.tools) || !list(g.endpoints) || !list(g.effects) ||
        !shape(g, ["permission", "transport", "host", "projectId", "scope", "providerInstanceIds", "billing",
          "data", "tools", "endpoints", "effects", "provider", "model", "capacity"])) continue;
    for (const row of rows) {
      const { providerInstanceId, driverKind, provider, model } = row;
      if (!g.providerInstanceIds.includes(providerInstanceId) || (g.provider && g.provider !== provider) ||
          (g.model && g.model !== model) || (providerInstanceId !== c.inheritedProviderInstanceId && !row.cross)) continue;
      const capacity = g.capacity;
      if (capacity !== undefined && (!shape(capacity, ["account", "allowance", "ocxPool"]) ||
          !g.provider || !g.model || g.providerInstanceIds.length !== 1 || !bound({ ...capacity, provider }))) continue;
      const binding = { transport: "t3", environmentId: t3.environmentId, projectId: t3.projectId,
        parentThreadId: session, providerInstanceId, driverKind, provider, model, permission: g.permission,
        runtimeMode: c.runtimeMode, interactionMode: c.interactionMode, workspace: t3.workspace, base: t3.base };
      routes.push({ ...row, ...capacity, transport: "t3", grant: g, binding, billing: g.billing,
        engine: harness[driverKind], mode: "explicit", tools: g.tools, permission: g.permission });
    }
  }
  for (const r of routes) {
    r.ambiguous = routes.some(o => o.permission === r.permission && o.model === r.model &&
      o.provider === r.provider && o.providerInstanceId !== r.providerInstanceId);
  }
  return { routes, gaps: c.providers.some(p => p?.omittedModels || p?.models?.length !==
    rows.filter(r => r.providerInstanceId === p.providerInstanceId).length) ? 1 : 0 };
}

export const t3Key = b => digest(["t3", b.environmentId, b.projectId, b.parentThreadId, b.providerInstanceId,
  b.driverKind, b.provider, b.model, b.permission, b.runtimeMode, b.interactionMode, b.workspace, b.base, b.isolation]);

export function t3ForUnit(r, { task }, host) {
  const request = t3Request(host, task.id);
  const isolation = request?.isolation;
  const binding = { ...r.binding, isolation };
  return { ...r, request, binding, key: t3Key(binding) };
}

export function t3Failure({ task, constraint, review, target, isolatedReview }, r, host) {
  const { pin = {}, owner, engine, attempts } = constraint;
  const { request: q, grant: g } = r;
  if (!q) return "t3-not-requested";
  const at = host.t3.checkedAt;
  if (!Number.isSafeInteger(at) || at <= 0 || at > host.now || host.now - at >= 60) return "stale-t3";
  if (!shape(q, ["id", "attempt", "permission", "isolation", "providerInstanceId", "purpose"]) ||
      !opaque(q.attempt) || !["reply", "work"].includes(q.purpose) ||
      !["shared", "worktree"].includes(q.isolation)) return "invalid-t3-request";
  if (q.permission !== g.permission || g.scope !== task.scope || !g.data.includes(task.data) ||
      task.endpoint !== "local" || !g.endpoints.includes(task.endpoint) || !task.tools.every(t => g.tools.includes(t)) ||
      !task.effects.every(e => g.effects.includes(e)) || (task.effects.length && r.binding.interactionMode === "plan")) return "permission";
  if (q.providerInstanceId === undefined && r.ambiguous && !owner && !pin.route) return "ambiguous-t3-instance";
  if (q.providerInstanceId !== undefined && q.providerInstanceId !== r.providerInstanceId) return "t3-instance";
  if (pin.program !== undefined || pin.account !== undefined || pin.tenant !== undefined || (pin.transport && pin.transport !== "t3") ||
      (engine && engine !== r.engine) || (pin.route && pin.route !== r.key)) return "role-or-pin";
  if (isolatedReview && q.isolation !== "worktree") return "review-isolation";
  if (target === "persistent") return "persistent-preflight";
  if (owner && (owner.route !== r.key || review)) return "release-owner";
  if (attempts?.some(a => a.route === r.key)) return "attempted";
  if (q.purpose === "reply" && (task.data !== "public" || task.tools.length || task.effects.length ||
      q.isolation !== "shared" || review || pin.originalUser ||
      task.outputs.some(o => ["acceptance", "integration", "publish"].includes(o)))) return "t3-advance-proof";
  if (typeof host.authorizeT3 !== "function" && (q.purpose === "work" || r.engine === host.client)) {
    return r.engine === host.client ? "native-required" : "t3-advance-proof";
  }
}

export function t3Target({ driverKind, providerInstanceId, model, option, toggle }, effort) {
  return { driverKind, providerInstanceId, model, options: { [option]: effort, ...(toggle && { ultracode: false }) } };
}

export function t3Assignment(unit, r, effort, effective, host) {
  const { task, constraint, review, operation } = unit;
  const { binding, request: q } = r;
  const { environmentId, projectId, isolation } = binding;
  const { owner } = constraint;
  if (effort !== effective || (owner && effort !== owner.effort)) return;
  const clientRequestId = digest([host.session, projectId, task.id, q.attempt]);
  const target = { ...t3Target(r, effort), environmentId, projectId };
  const args = owner ? { environmentId, threadId: owner.worker, mode: "auto", clientRequestId } :
    { target, isolation, runtimeMode: "inherit", interactionMode: "inherit", mode: "async",
      role: review ? "review" : role[operation] ?? "general", clientRequestId };
  const result = { binding, route: r.key, provider: r.provider, revision: host.revision, checkedAt: host.t3.checkedAt,
    attempt: q.attempt, proof: q.purpose === "reply" ? "observe-after" : "advance",
    tool: owner ? "t3_thread_send" : "delegate_task", args, ...(owner && { step: "continue" }) };
  // Only the actual host may authorize exceptions, advance guarantees
  // and same-harness T3 dispatch. No field on the packet supplies proof.
  if (host.authorizeT3 !== undefined) {
    try {
      if (host.authorizeT3(structuredClone({ task, review, owner, effort, ...result })) !== true) return;
    } catch { return; }
  }
  return result;
}
