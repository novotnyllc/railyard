// Role names and friendly choices stop here. The selector sees exact settings.
import { isDeepStrictEqual } from "node:util";
import { capabilityRows } from "../../orchestrate/scripts/t3.mjs";
import { canonical, opaque } from "../../orchestrate/scripts/recovery.mjs";
import { nativeModel } from "../../orchestrate/scripts/catalog.mjs";
import { bundledNeon, catalog } from "../../orchestrate/scripts/route.mjs";

const aliases = {
  astra: ["gpt-6.3-astra"],
  opus: ["anthropic/claude-opus-5-6", "claude-opus-5-6", "opus"],
  helium: ["antigravity-acp/gemini-helium", "gemini-helium"],
  neon: ["antigravity-acp/gemini-4-neon", "gemini-4-neon"],
};
const leads = ["pm", "engineering-lead", "architect", "experience", "quality"];
const onDemand = ["designer", "security", "investigation"];
const workers = { designer: "astra", security: "astra", engineer: "opus", research: "helium", investigation: "neon", review: "astra" };
export const roles = [...leads, ...Object.keys(workers)];
export const validRole = key => typeof key === "string" &&
  (roles.includes(key) || /^engineer\.[a-z0-9][a-z0-9-]{0,47}$/.test(key));
const object = x => x && typeof x === "object" && !Array.isArray(x);
export const fields = (x, names) => object(x) && Object.keys(x).every(k => names.includes(k));
const identifiers = ["model", "provider", "effort"];
const efforts = ["low", "medium", "high", "xhigh", "max"];
const choice = x => (x.model === undefined || (canonical(x.model) && !bundledNeon(x.model) &&
    !["persistent", "ultracode"].includes(x.model.toLowerCase()))) &&
  (x.provider === undefined || opaque(x.provider)) && (x.effort === undefined || efforts.includes(x.effort));
const override = x => fields(x, [...identifiers, "only", "backup"]) && choice(x) &&
  [true, false, undefined].includes(x.only) && (!x.only || (x.model !== "auto" && !x.backup)) &&
  (x.backup === undefined || x.backup === null || (fields(x.backup, identifiers) &&
    x.backup.model && x.backup.model !== "auto" && choice(x.backup)));
const modes = ["persistent", "ultracode"];
export const templates = Object.freeze({
  small: "One milestone with the PM covering architecture and user research, and quality on demand.",
  product: "Work needing separate leads for architecture, user research and quality.",
});

export function validateTeam(team) {
  if (!fields(team, ["template", "roles", "modes"]) ||
      (team.template !== undefined && !Object.keys(templates).includes(team.template)) ||
      (team.roles !== undefined && (!object(team.roles) || Object.keys(team.roles).length > 64 ||
        !Object.entries(team.roles).every(([key, value]) => validRole(key) && override(value)))) ||
      (team.modes !== undefined && (!fields(team.modes, modes) ||
        !Object.values(team.modes).every(x => ["allow", "exclude", "required"].includes(x))))) {
    throw Error("invalid-team");
  }
}

export function inventory(models) {
  if (Array.isArray(models?.providers)) return capabilityRows(models);
  // An invalid identity must survive until the ordered pair is checked.
  return Array.from(catalog((models ?? []).map(nativeModel)), ([model, row]) => row ?? { model, disputed: true })
    .filter(row => !bundledNeon(row.model));
}

// A different provider or model starts with its own effort contract.
function overlay(base = {}, edit) {
  const next = { ...base, ...edit };
  if (edit.backup && edit.backup !== "inherit" && edit.only === undefined) delete next.only;
  if (edit.only && edit.backup === undefined && next.backup) delete next.backup;
  if (edit.model !== undefined && edit.model !== base.model && !Object.hasOwn(edit, "provider")) delete next.provider;
  if ((next.model !== base.model || next.provider !== base.provider) && !Object.hasOwn(edit, "effort")) delete next.effort;
  for (const key of Object.keys(edit)) if (edit[key] === "inherit") delete next[key];
  return next;
}

function setting(template, role) {
  const [base] = role.split(".");
  const product = template === "product";
  const model = workers[base] ?? "astra";
  const effort = ["engineer", "research"].includes(base) || (base === "pm" && !product) ? "medium" : "high";
  const cover = !product && ["architect", "experience"].includes(base) ? "pm" :
    (!product && base === "quality") || onDemand.includes(base) ? "on-demand" : undefined;
  return { model, effort, cover };
}

export function layered(role, ...layers) {
  const template = layers.findLast(x => x?.template)?.template ?? "small";
  let result = setting(template, role);
  const sources = { model: "template", effort: "template" };
  for (const [index, layer] of layers.entries()) {
    for (const key of new Set([role.split(".")[0], role])) {
      const edit = layer?.roles?.[key];
      if (!edit) continue;
      result = overlay(result, edit);
      for (const field of Object.keys(edit)) sources[field] = ["project", "initiative", "assignment"][index];
      for (const field of Object.keys(sources)) if (result[field] === undefined) delete sources[field];
      if (Object.hasOwn(edit, "model") && !onDemand.includes(role)) delete result.cover;
    }
  }
  // A model-only requirement leaves effort to the task and its own constraints.
  if ((result.only || result.backup !== undefined || (role === "pm" && sources.model !== "template")) &&
      sources.effort === "template") {
    delete result.effort;
    delete sources.effort;
  }
  return { ...result, sources };
}

// Compare the choice itself. The layer that supplied it is irrelevant. A name
// counts as an exact deployment only when this listing resolves it to one.
export function sameSetting(a, b, rows) {
  const identity = s => {
    const { effective } = resolveChoice({ model: s.model, provider: s.provider }, rows);
    return [effective?.model ?? s.model, effective?.provider ?? s.provider, s.effort];
  };
  return isDeepStrictEqual(...[a, b].map(s => [identity(s), !!s.only, s.backup && identity(s.backup)]));
}

export const namesFor = model => Object.hasOwn(aliases, model) ? aliases[model] : [model];

// On continuation, resolve the name but require only the requested fields.
// The selector still checks the owner's identity against grants and the listing.
export function settingFor({ requested, effective, status }, owner) {
  if (!owner) return effective;
  if (effective) return { ...effective, provider: requested.provider };
  if (status === "unavailable" && owner.model && namesFor(requested.model).includes(owner.model)) {
    return { ...requested, model: owner.model };
  }
}

// Infer a grant family only for an absent, recognized name. A partial live
// listing never inherits the identity of another deployment.
export function primaryAllowed({ requested, effective, status }, providers, rows) {
  if (status === "disputed" || status === "ambiguous") return false;
  if (!providers) return true;
  const { model, provider } = effective ?? requested;
  if (provider) return providers.includes(provider);
  const names = namesFor(model);
  const listed = rows.filter(row => names.includes(row.model));
  if (listed.length) return listed.every(row => providers.includes(row.provider));
  const alias = Object.keys(aliases).find(key => key === model || aliases[key].includes(model));
  if (!alias) return false;
  const families = new Set(aliases[alias].filter(name => name.includes("/")).map(name => name.split("/")[0]));
  if (alias === "astra") families.add("openai");
  return families.size === 1 && providers.includes([...families][0]);
}

export function resolveChoice({ model, effort, provider }, rows) {
  const auto = model === "auto";
  const names = namesFor(model);
  const listed = auto ? rows : rows.filter(row => names.includes(row.model));
  const candidates = listed.filter(row => !row.disputed && (!provider || provider === row.provider));
  const disputed = listed.some(row => row.disputed && (!provider || !row.provider || row.provider === provider));
  if (!auto && (disputed || (listed.length && !candidates.length))) {
    return { requested: { model, provider, effort }, status: "disputed" };
  }
  const available = candidates.filter(row => !row.hidden && row.spawn !== false);
  const matches = available.filter(row =>
    (effort ? row.levels.includes(effort) : row.levels.some(level => efforts.includes(level))));
  const identities = new Set((matches.length ? matches : candidates).map(row => JSON.stringify([row.provider, row.model])));
  const status = !auto && identities.size > 1 ? "ambiguous" :
    matches.length ? (auto ? "automatic" : "listed") :
    available.length ? "unsupported-effort" : "unavailable";
  const [match] = matches;
  const effective = status === "listed" ? { model: match.model, provider: match.provider, effort } :
    status === "automatic" ? { provider, effort } : undefined;
  return { requested: { model, provider, effort }, effective, status };
}

// Patch only explicitly supplied fields. Null clears a backup, inherit removes its override.
export function editTeam(current, patch, models) {
  if (!fields(patch, ["template", "roles", "modes"]) ||
      (patch.roles !== undefined && !object(patch.roles)) || (patch.modes !== undefined && !fields(patch.modes, modes))) {
    throw Error("invalid-team-edit");
  }
  const team = structuredClone(current);
  if (patch.template === null) delete team.template;
  else if (patch.template !== undefined) team.template = patch.template;
  for (const [key, value] of Object.entries(patch.modes ?? {})) {
    team.modes ??= {};
    if (value === null) delete team.modes[key];
    else team.modes[key] = value;
  }
  for (const [role, edit] of Object.entries(patch.roles ?? {})) {
    if (!validRole(role) || (edit !== null && !fields(edit, [...identifiers, "only", "backup"]))) throw Error("invalid-role");
    team.roles ??= {};
    const next = edit === null ? {} : overlay(team.roles[role], edit);
    if (Object.keys(next).length) team.roles[role] = next;
    else delete team.roles[role];
  }
  for (const key of ["modes", "roles"]) if (team[key] && !Object.keys(team[key]).length) delete team[key];
  validateTeam(team);
  const listed = inventory(models);
  for (const [role, edit] of Object.entries(patch.roles ?? {})) {
    if (!edit) continue;
    const primary = layered(role, team);
    const check = x => { if (!resolveChoice(x, listed).effective) throw Error("unknown-or-unsupported-choice"); };
    if (identifiers.some(key => edit[key] && edit[key] !== "inherit") || edit.only) check(primary);
    if (edit.backup && edit.backup !== "inherit") check(edit.backup);
  }
  return team;
}
