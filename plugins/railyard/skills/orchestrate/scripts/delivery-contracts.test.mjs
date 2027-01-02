// Invariants for Railyard's shipped instructions. These check load-bearing
// policy, structure, and retired-contract drift, not exact prose: wording can
// change freely as long as the policy it carries stays present.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const pluginRoot = fileURLToPath(new URL("../../../", import.meta.url));
const read = (relative) => readFileSync(path.join(pluginRoot, relative), "utf8");

function walk(directory, keep) {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) return name === "node_modules" ? [] : walk(full, keep);
    return keep(full) ? [full] : [];
  });
}

const markdownFiles = walk(pluginRoot, (file) => file.endsWith(".md"));
const shippedInstructionFiles = ["skills", "references", "agents"].flatMap((top) =>
  walk(path.join(pluginRoot, top), (file) => /\.(md|ya?ml)$/.test(file)));
const skillNames = readdirSync(path.join(pluginRoot, "skills"))
  .filter((name) => statSync(path.join(pluginRoot, "skills", name)).isDirectory());

const words = (text) => text.split(/\s+/).filter(Boolean).length;
// Normalize wrapping so policy checks do not depend on line breaks.
const flat = (text) => text.replace(/\s+/g, " ");

function frontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return undefined;
  const fields = {};
  for (const line of match[1].split("\n")) {
    const field = line.match(/^([a-z_-]+):\s*(.*)$/);
    if (field) fields[field[1]] = field[2].replace(/^"(.*)"$/, "$1").trim();
  }
  return fields;
}

const deliver = flat(read("skills/deliver/SKILL.md"));
const orchestrate = flat(read("skills/orchestrate/SKILL.md"));
const providerRouting = flat(read("references/provider-task-routing.md"));
const surfaces = flat(read("references/worker-surfaces.md"));
const handoffs = flat(read("references/provider-handoffs.md"));
// Built from fragments so the retired name never appears literally, even here.
const retiredRouting = ["model", "routing"].join("-");
const textFiles = walk(pluginRoot, (file) => !/\.(png|jpe?g|gif|ico)$/.test(file));

test("T3 visual verification hands screenshots to the lead through confirmed delivery", () => {
  assert.match(read("skills/orchestrate/SKILL.md"), /Show screenshots before T3 visual reports\/cleanup.*visual-ui\.md/);
  assert.match(flat(read("skills/manage/SKILL.md")), /workers hand off safe screenshots.*Before reporting any visual UI result in T3.*lead must .*screenshots inline.*visual-ui\.md.*verify delivery.*report the gap.*Only this lead posts.*interim updates and solo checks/);
  assert.match(flat(read("skills/deliver/SKILL.md")), /visual-ui\.md.*workers hand off safe screenshots.*leave cleanup to the lead.*verify inline delivery before reporting.*deleting selected files/);
  const policy = flat(read("references/visual-ui.md"));
  assert.match(policy, /Before each visual report or cleanup.*actual state.*chart.*view_image.*cannot cover.*Reuse a confirmed match.*report the gap.*nonvisual work/);
  assert.match(policy, /Workers return representative screenshots.*lead-readable.*redact before sharing.*outside disposable worktrees until the lead/);
  assert.match(policy, /Only the lead in the user-facing thread.*embedded PNG.*html_preview.*only if every selected image is visible and readable.*80–2000.*preview again.*failed delivery.*html_render.*htmlRender\.attachmentId.*before removing/);
  assert.match(policy, /reconcile.*before retrying.*Never repost.*wake yourself.*unsupported, failed or unconfirmed.*report.*Retain only permitted, undelivered evidence/);
});

test("every skill has frontmatter with a matching name and a description", () => {
  assert.ok(skillNames.length > 0);
  for (const name of skillNames) {
    const file = `skills/${name}/SKILL.md`;
    assert.ok(existsSync(path.join(pluginRoot, file)), `${file} exists`);
    const fields = frontmatter(read(file));
    assert.ok(fields, `${file} starts with frontmatter`);
    assert.equal(fields.name, name, `${file} name`);
    assert.ok(fields.description && fields.description.length <= 1024, `${file} description`);
    assert.ok(words(fields.description) <= 80, `${file} description stays short`);
  }
});

test("every relative markdown link and heading fragment in the plugin resolves", () => {
  const slugify = heading => heading
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .trim().toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s+/g, "-");
  const cache = new Map();
  const anchors = file => {
    if (!cache.has(file)) {
      const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
      const ids = new Set(), counts = new Map();
      for (const [, heading] of text.matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
        const base = slugify(heading);
        const n = counts.get(base) ?? 0;
        counts.set(base, n + 1);
        ids.add(n === 0 ? base : `${base}-${n}`);
      }
      for (const [, id] of text.matchAll(/<[^>]+id=["']([^"']+)["']/g)) ids.add(id);
      cache.set(file, ids);
    }
    return cache.get(file);
  };
  const broken = [];
  for (const file of markdownFiles) {
    const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
    for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(target)) continue;
      const hashAt = target.indexOf("#");
      const rawPath = hashAt >= 0 ? target.slice(0, hashAt) : target;
      const fragment = hashAt >= 0 ? decodeURI(target.slice(hashAt + 1)) : "";
      const resolved = rawPath ? path.resolve(path.dirname(file), decodeURI(rawPath)) : file;
      if (!existsSync(resolved)) broken.push(`${path.relative(pluginRoot, file)} -> ${target}`);
      else if (fragment && resolved.endsWith(".md") && !anchors(resolved).has(fragment)) {
        broken.push(`${path.relative(pluginRoot, file)} -> ${target} (missing #${fragment})`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test("the composer and quickstart expose explicit setup requests without implicit ownership", () => {
  const entry = read("skills/manage/SKILL.md");
  for (const text of [entry, read("../../README.md")]) {
    for (const request of [
      "Resume this initiative",
      "Refresh model recommendations for parametric CAD and engineering coordination using the last 30 days. Show what changed and why.",
    ]) {
      assert.ok(text.includes("$railyard:manage " + request), request);
    }
  }
  assert.match(entry, /Only on explicit request/);
  assert.match(entry, /disable-model-invocation: true/);
  assert.doesNotMatch(read("skills/manage/agents/openai.yaml"), /allow_implicit_invocation: false/);
  assert.ok(read("skills/config/SKILL.md").includes("~/.config/railyard/routing-override.md"));
  assert.doesNotMatch(read("skills/config/SKILL.md"), /railyard\.team/);
  assert.match(read("skills/config/SKILL.md"), /railyard\.merge[\s\S]*merge manual[\s\S]*merge auto[\s\S]*merge reset|merge manual[\s\S]*merge auto[\s\S]*merge reset[\s\S]*railyard\.merge/);
});

test("shipped instructions do not reference retired routing contracts", () => {
  const retired = [
    new RegExp([retiredRouting, "railyard:jev", "TYPESAFE_API_KEY"].join("|")),
    /oracle-route/,
    /route-carrier/,
    /carrier-protocol/,
    /native-dispatch-contract/,
    /Allocation:/,
    /RAILYARD_CE_SNAPSHOT|RAILYARD_RUN_LOG_DIR|review-receipt\.mjs|railyard:(?:audit|cleanup-codex|oracle)\b/,
  ];
  const hits = [];
  for (const file of shippedInstructionFiles) {
    const text = readFileSync(file, "utf8");
    for (const pattern of retired) {
      if (pattern.test(text)) hits.push(`${path.relative(pluginRoot, file)}: ${pattern}`);
    }
  }
  assert.deepEqual(hits, []);
  const literal = textFiles.filter((file) => readFileSync(file, "utf8").includes(retiredRouting));
  assert.deepEqual(literal.map((file) => path.relative(pluginRoot, file)), []);
});

test("publisher assignments rely on host grants across launch modes", () => {
  const inputs = flat(read("references/worker-inputs.md"));
  assert.match(inputs, /Grant `publication:true` only to the assigned publisher within shared trust/);
  assert.match(deliver, /scope, permissions and destination before each external write, including merge, release and deployment/);
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /CE and LFG in the assigned publisher's session.*before any external write, including PR replies, holds and repair pushes/);
  for (const file of shippedInstructionFiles) {
    assert.doesNotMatch(flat(readFileSync(file, "utf8")), /Brief-only workers cannot publish|Require the original user turn for publication|A brief alone cannot authorize publication/i, file);
  }
});

test("CLI, Swarm and remote helpers return work to the assigned publisher", () => {
  for (const name of ["cli-workers-and-lanes", "antigravity-swarm", "remote-execution"]) {
    const adapter = flat(read(`skills/orchestrate/references/${name}.md`));
    assert.match(adapter, /Unless assigned to publish, return [^.]*to the designated publisher\./, name);
    assert.doesNotMatch(adapter, /when the brief (grants|delegates)/, name);
    if (name !== "remote-execution") assert.match(adapter, /Push-only excludes all PR creation/, name);
  }
});

test("missing authority, scope changes and denials stop publication", () => {
  const rules = flat(read("skills/orchestrate/references/readiness.md"));
  assert.match(rules, /Propagate stops immediately.*brief or file cannot expand user consent/);
  assert.match(rules, /Never bypass approvals.*Report a denied action and its reason.*Retry only with new explicit user approval/);
  assert.match(deliver, /plan-only.*local-only request excludes publication.*Push-only excludes PR creation.*PR-only and no-merge exclude landing/);
  assert.match(deliver, /reviewed history, payload, target ref and base.*Stop on uncertainty or extra destinations/);
  assert.match(deliver, /check-push-origin\.mjs.*independently verified, credential-free URL.*Stop on a mismatch or failure.*Keep both streams private/);
});

test("ordinary implementation and PR requests follow railyard.merge conservative default and auto override", () => {
  assert.match(deliver, /effective `railyard\.merge` setting.*default `manual`/);
  assert.match(deliver, /`manual` \(default\):.*open a ready PR, wait for required checks and automated reviews to settle, resolve valid findings.*publication hold rules.*hand back for merge approval/);
  assert.match(deliver, /`auto`:.*For authorized repository work, a plain implementation, fix, or open-PR request includes review, CI, and confirmed merge through the repository's normal process/i);
  assert.match(deliver, /without a separate merge or shipping request.*Complete required release or deployment and verify the actual consumer/);
  assert.match(deliver, /Installing or updating Railyard grants no privileges or approval/);
  assert.match(deliver, /Honor explicit stops regardless of `railyard\.merge`/);
  assert.match(orchestrate, /Assign one .*Deliver.*deliver\/SKILL\.md.*per PR.*Retain eligible owners across dependent PRs through consumer verification.*Honor stops.*holds.*authority per PR.*review.*before each push/);
  for (const stop of ["plan-only", "diagnosis-only", "review-only", "local-only", "PR-only", "no-merge"]) {
    assert.ok(deliver.includes(stop), `Deliver honors the ${stop} stop`);
  }
  assert.match(deliver, /Advice and investigation requests carry no publication authority/);
  assert.match(deliver, /child inherits the caller's endpoint and cannot expand it/);

  assert.match(deliver, /references\/landing\.md/);
  const tail = read("skills/deliver/references/landing.md");
  const steps = Array.from(tail.matchAll(/^\d+\. ([\s\S]*?)(?=^\d+\. |(?![\s\S]))/gm), ([, step]) => flat(step));
  const at = (pattern) => steps.findIndex((step) => pattern.test(step));
  const landing = at(/Follow the repository's merge policy/);
  const source = at(/Verify GitHub reports the PR merged to the intended base.*confirm it contains the merge commit/);
  const release = at(/release or deployment steps/);
  const consumer = at(/actual consumer/);
  assert.ok(landing >= 0 && landing < source && source < release && release < consumer,
    "repo landing, source proof, release or deployment, then consumer proof");

  assert.match(steps[landing - 1], /required checks and approvals, and review resolution/);
  assert.match(steps[landing - 1], /head has changed, return to local review and settlement/);
  assert.match(steps[landing], /automatic queue.*observe it land/);
  assert.match(steps[landing], /GitHub's merge queue.*merge-queues\.md#landing/);
  assert.match(flat(read("references/merge-queues.md")), /## Landing With GitHub's merge queue.*--match-head-commit <reviewed-sha>/);
  assert.match(steps[landing], /direct merge.*repository's configured merge strategy/);
});

test("ordinary delivery needs no CE and preserves one settlement owner", () => {
  assert.match(deliver, /Use native tools by default.*target forge CLI/);
  assert.match(deliver, /only for explicitly requested or repository-required stages/);
  assert.match(orchestrate, /one .*feedback and CI owner/);
  assert.match(orchestrate, /A CE plan does not select CE implementation, review or shipping/);
  for (const source of [deliver, orchestrate, read("references/whole-candidate-review.md")]) {
    assert.doesNotMatch(source, /CE alone owns|CE remains the only|compound-engineering:ce-commit-push-pr/);
  }
  const policy = flat(read("references/review-feedback-settlement.md"));
  assert.match(policy, /One owner per PR.*current head.*required jobs, approvals, threads, queue and holds/i);
  assert.match(policy, /CE or LFG already owns.*Before takeover.*pending writes.*confirm release/);
  assert.match(policy, /Invalidate stale checks.*every head change/);
  assert.match(flat(read("skills/doctor/references/plugins.md")), /Absence is healthy for native delivery/);
  assert.match(deliver, /actual entry point.*reproduce the failure.*conflicting values.*silent fallback.*integration checks.*required suites.*after installation/);
  assert.match(orchestrate, /open outcomes.*same eligible owner/);
});

test("the maintainer owns delivery and isolates every writing lane", () => {
  assert.match(deliver, /Once assigned a shipping lane, act as its codebase maintainer.*Own scope, integration, verification, and completion/);
  for (const instructions of [deliver, orchestrate]) {
    assert.match(instructions, /agent-coordination\.md#worktree-ownership/);
  }
  const ownership = flat(read("references/agent-coordination.md").split("## Worktree ownership")[1].split("## ")[0]);
  assert.match(ownership, /each writing lane a separate Git worktree and branch before edits.*even for disjoint files.*shared checkout is fine for read-only work.*Assign one integration worker.*Block writes without isolation/);
  assert.match(ownership, /After writers stop.*task-created worktrees and local and remote branches.*Recheck tips before deletion.*intended base.*merged PR head.*squash on base/);
  assert.match(ownership, /unintegrated task-only tip only with explicit authorization.*verified obsolescence or supersession.*active, shared, user-owned, protected, dirty, untracked, ignored or uncertain.*without force.*Verify cleanup.*retained paths and reasons/);
  assert.match(handoffs, /exclusive ownership.*reference only, without relaying history.*same lane may reuse its released worktree.*verifying its branch, tip and pending changes.*Defer cleanup/);
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /agent-coordination\.md#worktree-ownership.*every CE stage that can write.*each writing lane.*separate worktree and branch.*Block writes without isolation/);
});

test("full review retains Thermos plus configured Codex review", () => {
  const review = flat(read("skills/deliver/SKILL.md").match(/## End-of-PR review\n([\s\S]*?)\n## /)?.[1] ?? "");
  assert.match(review, /`full`-level/);
  assert.match(review, /in parallel/);
  assert.match(review, /`railyard:thermos`/);
  assert.match(review, /independent .*read-only Codex reviewer.*worker-surfaces\.md#launch.*required model and effort.*complete diff against `<base>`/);
  assert.match(review, /Reviewers never start a watcher/);
});

test("full review uses native Codex inside Codex and read-only CLI only from another harness", () => {
  // Allowed mentions only steer away from the subcommand or name the hosted PR reviewer.
  const allowed = /(?:not|do not use) the `codex review` subcommand|`@codex review`/g;
  const hits = [];
  for (const file of shippedInstructionFiles) {
    if (/\bcodex review\b/.test(flat(readFileSync(file, "utf8")).replace(allowed, ""))) {
      hits.push(path.relative(pluginRoot, file));
    }
  }
  assert.deepEqual(hits, []);
  for (const relative of ["skills/thermos/SKILL.md", "skills/config/SKILL.md", "skills/deliver/SKILL.md",
    "references/whole-candidate-review.md", "references/full-review.md"]) {
    assert.match(flat(read(relative)), /read-only Codex reviewer.*worker-surfaces\.md#launch/, relative);
    assert.doesNotMatch(read(relative), /`codex exec/, relative);
  }
  assert.match(surfaces, /independent native agent inside Codex.*From another harness only.*read-only CLI invocation/);
  assert.match(flat(read("skills/orchestrate/references/cli-workers-and-lanes.md")),
    /Codex from another harness.*`codex exec -s read-only -m <slug>/);
});

test("dispatch instructions guard the actual launcher at every depth", () => {
  assert.match(providerRouting, /worker-surfaces\.md#harness-boundary/);
  assert.match(surfaces, /every depth.*actual launcher.*same harness require native delegation.*scripts, wrappers, ACP, SSH.*missing native settings/);
  for (const command of ["codex exec", "claude -p", "agy -p", "opencode run"]) {
    assert.ok(surfaces.split("Forbidden self-launch")[1].includes("`" + command + "`"), command);
  }
  assert.match(flat(read("skills/orchestrate/references/antigravity-swarm.md")),
    /shell out to other authorized harnesses.*Never launch `agy` workers from Antigravity/);
  assert.match(flat(read("skills/orchestrate/references/remote-execution.md")),
    /harness boundary.*SSH.*same harness.*only from another harness/);
  assert.match(flat(read("skills/deliver/references/ce-call-adapter.md")),
    /actual executable.*scripts.*fallback chains.*cross-model reviews.*model elevation.*ce-optimize.*retries/);
  const inputs = flat(read("references/worker-inputs.md"));
  assert.match(inputs, /actual native or CLI launcher.*engine.*Opaque `ce` routes.*blocked/);
  assert.match(inputs, /Inside Codex use `list_agent_models`.*cannot set Daybreak/);
});

test("default light review covers first publication and focuses subsequent repairs", () => {
  const gate = flat(read("references/whole-candidate-review.md"));
  assert.match(gate, /Restrict tools to read-only access or give the reviewer an isolated copy without publishing credentials/);
  assert.match(gate, /Discard reviewer edits.*repeat affected checks and review against the preserved candidate/);
  assert.match(gate, /full-review\.md/);
  const light = flat(read("references/whole-candidate-review.md").match(/## Light review\n([\s\S]*?)\n## /)?.[1] ?? "");
  assert.match(gate, /`light` is the default/);
  assert.match(gate, /`checks` runs the repository's checks only/);
  assert.match(light, /Before every push.*Run the repository's checks/);
  assert.match(light, /First publication.*one coordinated local review round.*complete cumulative change-set against the integration base/);
  assert.match(light, /Reuse a completed independent review covering that candidate and scope/);
  const routing = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(routing, /native delegation within the current harness.*CLI or ACP runtime only for another harness/);
  assert.match(light, /Ponytail Review.*same review brief.*Thermos passes for requested specialist or full review/);
  assert.match(light, /fix serious and medium defects.*one focused pass/);
  assert.match(light, /feedback repairs.*repair batch against the previously reviewed published head.*relevant to the affected behavior/);
  assert.match(light, /Repeat whole-change review.*materially changes the design or risk.*review baseline cannot be established/);
  assert.match(light, /requires no hash-bound receipt or delivery ledger/);

  for (const name of ["deliver", "thermos", "thermo-nuclear-review", "orchestrate"]) {
    assert.match(read(`skills/${name}/SKILL.md`), /whole-candidate-review\.md/, `${name} loads the shared policy`);
  }
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /including LFG and CE feedback or CI repairs.*whole-candidate-review\.md/);
  assert.match(adapter, /existing independent CE review can satisfy the same scope/);
  assert.match(adapter, /A `ce-work` run uses one implementation engine/);
  assert.match(adapter, /same coordinator assigns each bounded unit its own `ce-work` invocation.*one delivery worker to handle integration, verification, and publishing/);
  const release = flat(readFileSync(path.join(pluginRoot, "../../docs/agents/release-coupling.md"), "utf8"));
  assert.match(release, /Documentation-only changes.*need no version bump, marketplace repin.*pre-push review policy/);
  assert.match(readFileSync(path.join(pluginRoot, "../../AGENTS.md"), "utf8"), /whole-candidate-review\.md/);
});

test("review reuse and effort routing avoid repeated work without weakening review", () => {
  const gate = flat(read("references/whole-candidate-review.md"));
  const reuse = flat(read("references/whole-candidate-review.md").match(/## Reusing review work\n([\s\S]*?)\n## /)?.[1] ?? "");
  assert.match(gate, /independent reviewer who also reports, native within the same harness.*cross-harness launch\]\(worker-surfaces\.md#launch\).*distinct risk.*skip duplicate signoff/);
  assert.doesNotMatch(gate, /independent native reviewer/);
  assert.match(gate, /independent access to the diff.*through its callers.*missing behavior coverage/);
  assert.match(gate, /Group routine repairs into one batch/);
  assert.match(reuse, /exact complete review with the same base, head, scope and coverage/);
  assert.match(reuse, /matching plan review.*when the reviewing tool allows/);
  assert.match(reuse, /429.*resume only the verified missing stage when the reviewer supports resume.*base, head, scope, coverage and artifacts still match.*Otherwise rerun/);
  assert.match(reuse, /Never mark incomplete evidence complete or discard it/);
  assert.match(reuse, /same common evidence in the same tool order.*diff and log ranges once and append later changes.*independent read access/);
  assert.match(gate, /## Full review[\s\S]*full-review\.md/);
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /effort explicitly so a parent High or XHigh default does not carry/);
  assert.match(adapter, /by its output.*settled findings.*reports.*`integration` or `documentation` at Low or Medium/);
  assert.match(adapter, /`finding` for independent findings.*Reserve High.*contested severity, acceptance or verdict.*concrete reason Medium falls short/);
  assert.match(adapter, /Keep required stages, checks, provider locks and independence.*Do not add workers.*reuse saved evidence and cite changed ranges/);
  assert.match(adapter, /whole-candidate-review\.md#reusing-review-work/);
  const effort = flat(read("references/agent-coordination.md"));
  assert.match(effort, /set the lowest sufficient effort explicitly\. Escalate reasoning gaps exposed by checks/);
  assert.match(effort, /\*\*Low\*\* \| Mechanical edits, lookups.*\*\*Medium\*\* \| Routine implementation with strong checks/);
  assert.match(effort, /Choose model and effort separately\. No task type requires Astra\..*Dispatch managed workers with the marker/);
  assert.match(effort, /reassess model and effort.*Apply both to retries/);
  assert.match(effort, /Justify High and above against the \[next lower effort\]\(quota-aware-execution\.md#check-progress\)/);
  const quota = flat(read("references/quota-aware-execution.md"));
  assert.match(quota, /Default ordinary coding to Medium\. For High or higher add a short concrete reason.*gap beyond the next lower effort/);
  assert.match(quota, /settled edits separate from planning and independent review.*XHigh with High on matched acceptance/);
  assert.match(quota, /Never prefer or penalize a provider by name.*comparable qualified workers.*aggregate spare capacity.*expire at reset, after required obligations and within existing gates.*Unknown readings are not spare capacity.*Keep provider locks/);
});

test("full review continues to investigate the complete candidate across lifecycles", () => {
  const gate = flat(read("references/full-review.md"));
  assert.match(gate, /complete cumulative change-set/);
  assert.match(gate, /never only the latest commit or last few changed lines/);
  assert.match(gate, /unchanged dependencies and real entrypoints/);
  assert.match(gate, /host-owned state preservation/);
  assert.match(gate, /failure paths, prerequisite ordering before writers/);
  assert.match(gate, /Diff scope bounds reported defects, not investigation/);
  assert.match(gate, /Reuse prior review\/proof only for unchanged inputs and behaviors/);
  assert.match(gate, /Immediately before the publishing command, the publisher verifies/);
  assert.match(gate, /stops if they do not/);
});

test("publication receipts bind identity, coverage, reuse, and dispositions", () => {
  const gate = flat(read("references/full-review.md"));
  for (const field of ["base SHA", "candidate SHA/tree", "cumulative diff SHA-256",
    "applicable test references", "completed review report", "Known unverified boundaries",
    "fixed with proof", "rejected with rationale", "explicitly accepted", "reused proof"]) {
    assert.ok(gate.includes(field), `receipt includes ${field}`);
  }
  assert.match(gate, /Required pre-push behavior missing evidence blocks publication/);
  assert.match(gate, /Future consumer verification[^.]*delivery tail/);
  assert.match(gate, /pending with a named owner, never passed/);
  assert.match(gate, /Stale candidate identity and incomplete required broad reviews also block publication/);
  assert.match(gate, /deterministic manifest of every external input is not required/);
  assert.match(gate, /do not duplicate them or rerun passed tests without invalidated proof/);
  assert.match(gate, /do not add a third review tree or watcher/);
  assert.match(gate, /outside the candidate payload/);
  assert.match(gate, /final published tree matches it/);
  assert.match(gate, /Git itself does not enforce it automatically/);
});

test("delivery ledger separates unique defects, publication, and external revision rounds", () => {
  const gate = flat(read("references/full-review.md"));
  for (const field of ["Initial review findings", "Local catches", "Escaped actionable external findings",
    "Pushes", "External revision rounds", "Settlement elapsed"]) {
    assert.ok(gate.includes(field), `ledger measures ${field}`);
  }
  assert.match(gate, /multiple pushes for one batch remain one round/);
  assert.match(gate, /unavailable values stay unknown, not zero/);
  assert.match(gate, /do not promise a percentage or claim improvement before outcome data/);
  const baseline = flat(readFileSync(path.join(pluginRoot, "../../docs/whole-candidate-review-baseline.md"), "utf8"));
  assert.match(baseline, /six unique actionable findings escaped local review/);
  assert.match(baseline, /six comments do not establish six revision rounds/);
  assert.equal([...baseline.matchAll(/#discussion_r\d+/g)].length, 6);
});

test("one owner batches PR repairs and verifies each thread disposition", () => {
  const policy = flat(read("references/review-feedback-settlement.md"));
  for (const name of ["deliver", "thermos", "orchestrate"]) {
    assert.match(read(`skills/${name}/SKILL.md`), /review-feedback-settlement\.md/, `${name} forwards the settlement policy`);
  }
  assert.match(flat(read("skills/deliver/references/ce-call-adapter.md")), /review-feedback-settlement\.md/);
  assert.match(policy, /one owner per PR/i);
  assert.match(policy, /group reports of the same root concern.*while reviews or checks are running.*push the batch once/);
  assert.match(policy, /exactly one disposition and post a reply/);
  for (const disposition of ["**Fix**", "**Decline**", "**Follow-up**"]) {
    assert.ok(policy.includes(disposition), `policy defines ${disposition}`);
  }
  assert.match(policy, /Name the commit and verify it is on the published head/);
  assert.match(policy, /link an existing issue for the same root concern.*If none exists, open one.*one issue for every duplicate/);
  assert.match(policy, /Verify the submitted reply is visible before resolving the thread/);
  assert.match(policy, /On retry, check for the reply, issue, and resolution before repeating any write/);
  assert.match(policy, /If an issue cannot be created or verified, leave the actionable thread open/);
  assert.match(policy, /`needs-human`[^.]*stays open and goes to the user/);
});

test("automated feedback budget spans providers and preserves merge requirements", () => {
  const policy = flat(read("references/review-feedback-settlement.md"));
  assert.match(policy, /Treat P0 as P1/);
  assert.match(policy, /one routine automated repair batch per PR, shared across all reviewers/);
  assert.match(policy, /out of quota requires no wait or retry.*substantive findings/);
  assert.match(policy, /queued or running review, allow one bounded wait within the remaining budget/);
  assert.match(policy, /required check or approval still blocks when unavailable/i);
  assert.match(policy, /requiredness is unclear, report readiness as unknown/);
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /At each returned disposition.*optional-review rule/);
  assert.match(adapter, /PR-description refresh.*stop its repair delegates and wake source before enqueueing/);
  assert.match(flat(read("skills/deliver/SKILL.md")), /delivery owner follows.*feedback and CI.*Preserve an existing watcher/);
  assert.match(policy, /ordinary disposition to human feedback/);
  assert.match(policy, /Actual blockers, decisions requiring the user, and repository-required reviews and checks still govern readiness/);
  assert.match(policy, /Once the owner settles the current head.*hand back for merge approval when effective `railyard\.merge` is `manual` without explicit landing authority; otherwise continue promptly to the authorized merge or enqueue/);
  assert.match(policy, /A new optional review round is never a prerequisite/);
  const gate = flat(read("references/full-review.md"));
  assert.match(gate, /P2-or-lower follow-up under the \[review feedback settlement policy\]\(review-feedback-settlement\.md\) is accepted/);
});

test("authorized fleet placement uses an assigned worker even for a command", () => {
  const remote = flat(read("skills/orchestrate/references/remote-execution.md"));
  assert.match(deliver, /Report new dependencies or useful fleet placement to the coordinator/);
  assert.match(orchestrate, /Keep work local when required/);
  assert.match(remote, /Place work remotely only when authorized and useful.*Assign fleet propagation to one worker.*Check only plausible hosts/);
  assert.match(remote, /bounded command, assign a worker to run it over approved SSH and return the result/);
});

test("remote placement verifies each stage and can reconnect without duplicating work", () => {
  const remote = flat(read("skills/orchestrate/references/remote-execution.md"));
  assert.match(remote, /only plausible hosts with `roundhouse:fleet-readiness`, passing their names explicitly.*Verify the target identity, exact repository baseline/);
  assert.match(remote, /Native Apple build, signing, or simulator work needs a suitable Mac.*platform-neutral lint, compile, or test stage can run on eligible Linux, Windows, or macOS/);
  assert.match(remote, /fresh, time-bounded read-only check.*one physical host as shared machine capacity/);
  assert.match(remote, /Keep optional work local without a clear gain.*required stage has no verified compatible host/);
  assert.match(remote, /Before launch, record verified host\/user identity.*job or session ID.*remote log and status locations/);
  assert.match(remote, /actual final exit status.*independently of the SSH or logging pipeline.*same job to inspect liveness, logs, and status before retrying/);
  assert.match(remote, /Remove only task-created temporary resources after the matching job is terminal.*Preserve active, ambiguous, and user-owned resources/);
});

test("user-visible tasks need a permitted destination, not a separate request", () => {
  const coordination = flat(read("references/agent-coordination.md"));
  const rules = surfaces.split("## User-visible tasks")[1];
  assert.match(rules, /when it serves the authorized work.*never a way to get a different model.*No separate request is needed/);
  assert.match(rules, /provider, tenant, account, and audience \(shared no more widely\)/);
  assert.match(rules, /title, brief, attachments, and inherited history/);
  assert.match(rules, /Every fork, even on the same account.*data-class check/);
  assert.match(rules, /Codex Desktop remote-control carrier leaves completed tasks resumable\. Do not select it even via a provider bridge unless the user requests that operation/);
  assert.match(rules, /Remote task archival, worktree cleanup and task deletion require separate explicit grants/);
  assert.match(rules, /owner-controlled policy.*provider, tenant, audience, and data class.*Block an unknown or unpermitted destination/);
  assert.match(rules, /returned task ID.*Do not create a task as a probe or trial-spawn one/);
  assert.match(rules, /never credentials, tokens, or recovery material/);
  assert.match(rules, /does not add a second PR or CI watcher/);
  assert.match(rules, /Archiving or deleting user tasks or their worktrees needs separate authorization/);
  assert.match(coordination, /Task archival and process cleanup require separate authorization/);
  assert.match(handoffs, /owner-controlled policy must permit the destination provider, tenant, audience, and data class.*Block an unknown destination/);
  assert.match(providerRouting, /never trial-spawn/i);
  for (const [name, text] of [
    ["deliver", deliver],
    ["orchestrate", orchestrate],
    ["remote execution", flat(read("skills/orchestrate/references/remote-execution.md"))],
  ]) {
    assert.match(text, /agent-coordination\.md#user-visible-tasks/, name);
  }
  for (const file of [...shippedInstructionFiles, path.join(pluginRoot, "hooks/routing-charter.js")]) {
    assert.doesNotMatch(flat(readFileSync(file, "utf8")), /[Vv]isible[^.]*(?:explicit user (?:direction|request)|require an explicit request|explicitly (?:asks?|requests?|requested))/,
      path.relative(pluginRoot, file));
  }
});

test("task titles use the unified status prefixes", () => {
  const titles = read("references/task-titles.md");
  for (const prefix of ["⏳", "🐝", "⚙️", "❓", "🚀", "⚠️", "✅"]) {
    assert.ok(titles.includes(prefix), `task titles define ${prefix}`);
  }
  for (const file of [...shippedInstructionFiles, path.join(pluginRoot, "hooks/routing-charter.js")]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /🧭|🛠|🧪|⏸/u, path.relative(pluginRoot, file));
  }
  const flatTitles = flat(titles);
  assert.match(flatTitles, /Only a user-facing top-level chat manages its own.*meaningful status or focus change.*explicit user request.*Skip routine follow-ups, waits and resumes/);
  assert.match(flatTitles, /Keep an explicit user-provided title and update only its status prefix/);
  assert.match(flatTitles, /returned ID and title.*Skip readbacks and retries/);
  assert.match(flatTitles, /descriptive native task names.*Neither parents nor workers look up, verify or rename child titles.*visible tasks.*forks.*reviews.*resumed workers.*Swarm members/);
  assert.match(orchestrate, /Top-level title.*task-titles\.md/);
  assert.match(surfaces, /native link or ID and any title returned at creation/);
  for (const file of shippedInstructionFiles) {
    assert.doesNotMatch(flat(readFileSync(file, "utf8")), /Parents handle .?titles|parent sets each visible title|fix a known generic or inherited title|At kickoff use the harness title tool/i, file);
  }
});

test("native follow-up distinguishes delivery from completion", () => {
  const tools = flat(read("references/worker-surfaces.md"));
  assert.match(tools, /eligible idle agents.*continue_delegated_task.*message alone cannot wake/);
  assert.match(tools, /SendMessage.*success: true.*completion result.*original agent ID.*persistence is disabled.*Never change retention.*verified release/);
  const briefs = flat(read("references/agent-coordination.md"));
  assert.match(briefs, /affected behavior after repairs.*worker-surfaces\.md#tool-behavior/);
});

test("picker labels match the skills and launch an actionable prompt", () => {
  for (const name of ["manage", "orchestrate", "deliver", "recommend", "handoff"]) {
    const yaml = read(`skills/${name}/agents/openai.yaml`);
    const fields = Object.fromEntries(
      Array.from(yaml.matchAll(/^  (\w+): (".*")$/gm), ([, key, value]) => [key, JSON.parse(value)])
    );
    assert.equal(fields.display_name, name[0].toUpperCase() + name.slice(1));
    assert.ok(fields.short_description.length >= 25 && fields.short_description.length <= 64);
    assert.equal(fields.default_prompt.split(" ")[0], `$railyard:${name === "deliver" ? "orchestrate" : name}`);
    assert.ok(!fields.default_prompt.includes("<plan-path>"));
  }
});

test("all clients share one plan execution contract and coordinator", () => {
  const policy = flat(read("references/agent-coordination.md"));
  assert.match(orchestrate, /agent-coordination\.md#plan-execution/);
  assert.match(policy, /## Plan execution.*all clients/i);
  for (const invocation of ["$railyard:orchestrate <plan-path>", "/railyard:orchestrate <plan-path>", "/swarm /orchestrate Execute <plan-path>"]) {
    assert.ok(orchestrate.includes(invocation));
  }
  assert.doesNotMatch(orchestrate + policy, /Codex plan execution|codex-plan-execution/);
  assert.match(orchestrate, /planning, review, or refinement alone never authorizes implementation or publication/i);
  assert.match(policy, /current chat as the user's coordinator.*Assign research, planning, implementation, integration, and verification to workers.*single unit/);
  assert.match(policy, /one owner through implementation, integration, checks, repairs, rechecks, review\/CI fixes/);
  // Reviews run at requested points and required gates; routine interim reviews are skipped.
  assert.match(policy, /Assign independent review at user-requested points, required gates and the configured \[pre-push gate\]\(whole-candidate-review\.md\)\. Skip routine interim reviews/);
  assert.doesNotMatch(policy, /never per partial update/);
  assert.match(policy, /Group coupled work and parallelize independent units within capacity/);
  assert.match(policy, /guaranteed resumption on child events, never in-turn notifications/);
  // Verified evidence on unchanged inputs is reused; reruns need a reason.
  assert.match(policy, /verified evidence on unchanged inputs.*Ask the owner to close gaps/);
  assert.match(policy, /Rerun only for changed inputs, missing or contradictory evidence or mandated independent checks/);
  // Follow-ups go once to a resumable owner; otherwise hand off after verified release.
  assert.match(policy, /Send changes once\. Resume eligible owners, otherwise hand off after \[verified release\]\(provider-handoffs\.md#checkpoint-evidence\)/);
  assert.match(policy, /Recheck eligibility and authority.*retries/);
  assert.match(policy, /Keep stable instructions first and check \[cache evidence\]\(quota-aware-execution\.md#manage-context\)/);
  assert.match(flat(read("references/quota-aware-execution.md")), /## Manage context.*Check cache reuse from reported reads and never assume it across model or effort changes/);
  assert.match(policy, /After dispatch, continue independent coordination only\. Answer decisions and blockers without repeating execution/);
  assert.match(orchestrate, /one owner for small or coupled work through repairs\. Never shadow workers/);
  assert.match(orchestrate, /Batch reads and commands\. Request change-only summaries, failures, completion and evidence paths.*real boundaries.*reviewed tree.*next gate.*same chat/);
  {
    const measure = flat(read("references/quota-aware-execution.md"));
    assert.match(measure, /cost measurement or efficiency comparisons, account once at completion/);
    assert.doesNotMatch(measure, /When the user requests cost measurement/);
    assert.match(measure, /each distinct request once.*overlapping workers.*deduplicate repeated counters.*wall time once/);
    assert.match(measure, /failed attempts and retries, even when rejected.*Divide by the accepted change count.*none accepted report no per-acceptance result/);
    assert.match(measure, /missing counters as unknown without adding always-on tracking/);
  }
  assert.match(policy, /Workers report changes, failures and completion as filtered decisions, failing assertions and private log paths/);
  assert.match(policy, /dependencies.*shared contracts.*runtime resources/);
  assert.match(policy, /separate Git worktree and branch before edits.*base commit/);
  assert.match(policy, /one PR, commit prerequisites.*integration branch.*multiple PRs, land prerequisite changes first/i);
  assert.match(policy, /one PR, assign one delivery worker.*verify the combined change.*own publication.*without routing implementation again/i);
});

test("unattended work surfaces known user-only blockers once and respects existing grants", () => {
  assert.match(orchestrate, /Assess fit.*references\/readiness\.md.*before unattended work.*## Delegate/);
  const readiness = flat(read("skills/orchestrate/references/readiness.md"));
  assert.ok(readiness.includes("Before unattended work, ask only about blockers the user must resolve."));
  assert.match(readiness, /existing decisions and grants.*ask once.*release.*consent.*already granted.*skip the question.*never run a trial release/i);
  assert.match(readiness, /action-specific approvals at use.*continue independent authorized work/i);
});

test("credentials stay with the authorized owner when needed", () => {
  const readiness = flat(read("skills/orchestrate/references/readiness.md"));
  assert.match(readiness, /approved secret manager.*secure interface or protected stdin.*protected reference.*Never request or expose secrets.*command arguments/);
  assert.match(readiness, /one private named tmux session per host and security context for this Orchestrate run.*worker handoffs, idle waits, retries, review, delivery and resume/);
  assert.match(readiness, /Verify ownership before reattaching.*same authorized owner and shell.*service-account access.*approval up front before desktop sign-in/);
  assert.match(readiness, /Honor locks and expiry.*only when the whole Orchestrate run finishes or is cancelled/);
  assert.match(readiness, /ongoing access.*initial approval.*Skip the timer.*service accounts.*original pane.*op-refresh\.mjs.*12-hour limit/);
});

test("ordinary work uses documented behavior across stages and investigates actual mismatches", () => {
  const readiness = flat(read("skills/orchestrate/references/readiness.md"));
  const briefs = flat(read("references/agent-coordination.md").split("## Worker briefs and evidence")[1]);
  for (const source of [orchestrate, deliver, briefs, flat(read("skills/deliver/references/ce-call-adapter.md"))]) {
    assert.match(source, /readiness\.md/);
    assert.doesNotMatch(source, /obtain available approvals together|recheck affected prerequisites|check readiness/i);
  }
  assert.ok(readiness.includes("Trust documented behavior. Do the authorized work and check the result."));
  assert.match(readiness, /local edit.*relevant tests.*without an access probe or documentation lookup.*unexpected option.*investigate that mismatch.*retry/i);
  assert.match(briefs, /reuse confirmed tool identities, facts and verified evidence.*eligible owners/i);
  assert.doesNotMatch(readiness, /non-mutating checks|consults? one|qualified reviewer/);
});

test("external actions check authority and reconcile possible effects before retry", () => {
  const readiness = flat(read("skills/orchestrate/references/readiness.md"));
  assert.match(readiness, /authority.*privacy.*irreversible effects.*spend.*limits.*publication checks.*deliver\/SKILL\.md#endpoint/);
  assert.match(readiness, /write or launch.*ID or destination.*rule out duplication before retrying/i);
  assert.match(readiness, /authorized deployment.*runtime port compatibility.*Delete a failed resource.*this task created it.*no data, dependents or shared use/);
  assert.match(readiness, /without asking again.*Switch regions.*cost, residency, compliance, functionality and owner constraints.*pins and holds/);
  assert.match(readiness, /Respect denials across workers and routes/);
});

test("desktop refresh is scoped, quiet and bounded", { skip: process.platform === "win32" }, t => {
  const dir = mkdtempSync(path.join(tmpdir(), "op-refresh-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, "op"), `#!/bin/sh
echo "$@" >> "$PATH/calls"
echo hidden-output
echo hidden-error >&2
exit "$RESULT"
`, { mode: 0o700 });
  const script = path.join(pluginRoot, "skills/orchestrate/scripts/op-refresh.mjs");
  const account = "a".repeat(26);
  const vault = "v".repeat(26);
  const now = Math.floor(Date.now() / 1000);
  const run = (age, status, extra = {}) => {
    const result = spawnSync(process.execPath, [script, account, vault, now - age, now + 30], {
      env: { PATH: dir, TMUX: path.join(dir, "sock,1,0"), RESULT: "0", ...extra },
      encoding: "utf8", timeout: 5000,
    });
    assert.equal(result.status, status, result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /hidden/);
    assert.ok(!existsSync(path.join(dir, "sock.op-refresh")));
  };
  run(480, 2, { OP_SERVICE_ACCOUNT_TOKEN: "unused" });
  run(480, 2, { OP_SESSION_example: "unused" });
  run(600, 1);
  run(12 * 3600, 2);
  run(0, 0);
  assert.ok(!existsSync(path.join(dir, "calls")));
  run(480, 0);
  run(480, 1, { RESULT: "1" });
  assert.equal(readFileSync(path.join(dir, "calls"), "utf8"), `vault get ${vault} --account ${account}\n`.repeat(2));
});

test("orchestrate is a thin router with on-demand adapters", () => {
  assert.ok(words(read("skills/orchestrate/SKILL.md")) <= 550, "orchestrate router stays within 550 words");
  for (const relative of [
    "skills/orchestrate/references/antigravity-swarm.md",
    "skills/orchestrate/references/cli-workers-and-lanes.md",
    "skills/orchestrate/references/remote-execution.md",
    "references/merge-queues.md",
  ]) {
    assert.ok(existsSync(path.join(pluginRoot, relative)), `${relative} exists`);
    const cap = relative === "references/merge-queues.md" ? 1200 : 1800;
    assert.ok(words(read(relative)) <= cap, `${relative} stays within ${cap} words`);
    assert.ok(orchestrate.includes(`${path.basename(relative)})`), `orchestrate links ${relative}`);
  }
  assert.match(orchestrate, /`\/swarm \/orchestrate Execute <plan-path>`/);
  assert.match(orchestrate, /\| Plan \| Planner\..*wait for execution intent/);
  assert.match(orchestrate, /owned and forbidden paths/);
  assert.match(deliver, /merge-queues\.md\) when the repository configures Mergify or a GitHub merge queue/);
  assert.match(deliver, /orchestrate\/SKILL\.md#where-to-start/);
  assert.ok(!skillNames.includes("hybrid-swarm-orchestration"), "no second orchestration skill");

  const swarm = read("skills/orchestrate/references/antigravity-swarm.md");
  assert.doesNotMatch(swarm.replace(/\[merge queues\]\([^)]*\)/g, ""), /[Mm]ergify|do-not-merge|batch_size/);
  assert.match(flat(swarm), /swarm_wait\(since=<last_seen_seq>\)/);
  assert.match(flat(swarm), /Implement directly by default.*explicit or required CE implementation stage.*ce-work mode:return-to-caller.*Commit locally only when authorized/);
  assert.match(flat(swarm), /Reviewers return findings only.*Planning workers return the requested artifact/);

  const queues = flat(read("references/merge-queues.md"));
  assert.match(queues, /only when the target repository configures Mergify/);
  assert.match(queues, /Leave a maintainer-applied, user-requested, external, or uncertain-owner hold in place/);
  assert.match(deliver, /publication hold rules.*merge-queues\.md#holds/);
  assert.match(queues, /remove that trigger label before removing `do-not-merge`/);
  assert.match(queues, /`batch_size > 1`/);
  assert.match(queues, /before the first publication/);
  assert.match(queues, /Do not assume that alone means in-place validation/);
  assert.match(queues, /configured `railyard\.review` level requires.*For `checks`, passing repository checks suffice/);
  assert.match(queues, /only a hold this workflow applied.*landing authority/);
  assert.match(flat(swarm), /Before any `kill`, apply the .*worktree-ownership.*untracked or ignored files.*user-owned needs separate authorization/);
});

test("workers inherit restrictions while effort and open model choices follow the assignment", () => {
  const policy = flat(read("references/agent-coordination.md"));
  assert.match(orchestrate, /Pass restrictions to every helper.*provider-task-routing\.md/);
  assert.match(surfaces, /inherit both settings.*fork_turns="none".*explicit model and effort.*different model or effort where permitted/);
  assert.match(policy, /Astra 6\.3 .*high.*coordination and decomposition.*user and harness restrictions.*every depth/);
  assert.match(policy, /every dispatch, follow-up, resume and phase change.*same worker.*model and effort/);
  assert.match(policy, /unchanged continuation.*verified evidence while valid.*expired readings/);
  const pace = flat(read("references/quota-aware-execution.md"));
  assert.match(pace, /five minutes after observation.*strictly better on one.*shared allowance once/);
  assert.match(orchestrate, /unrelated work.*without losing.*same eligible owner/);
  assert.match(orchestrate, /Batch.*summaries.*compacting.*approvals.*limits.*evidence/);
  assert.match(flat(read("references/review-feedback-settlement.md")), /two unsuccessful repairs of the same underlying failure.*change the diagnostic approach or report the blocker.*Never waive required checks/);
  assert.match(policy, /inherited values.*fresh worker.*checkpoint.*running jobs.*publisher/);
  assert.match(handoffs, /each checkpoint reassess provider, model and effort in both directions.*authorization and availability.*equal fit compare quota.*incremental cost/);
  assert.match(handoffs, /supported override takes effect before assignment.*finish or checkpoint.*released ownership before reassigning.*without duplicating.*fresh qualified worker only the remaining unit.*limits.*authorized publisher/);
  for (const stage of [orchestrate, deliver, flat(read("skills/deliver/references/ce-call-adapter.md"))]) {
    assert.match(stage, /[Rr]eassess .*model and effort.*dispatch.*resume/);
    assert.match(stage, /route\.mjs.*host protocol/i);
    assert.doesNotMatch(stage, /quota\.mjs place/);
  }
  assert.match(policy, /lowest sufficient effort.*reasoning gaps exposed by checks/);
  assert.match(policy, /Low.*Mechanical edits.*Medium.*Routine implementation.*High.*Complex implementation/);
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /role and provider restrictions to every CE engine worker and nested helper.*blocker before dispatch/);
  const reference = name => flat(read(`skills/orchestrate/references/${name}.md`));
  const cli = reference("cli-workers-and-lanes");
  assert.doesNotMatch(cli, /opencode run .*#high/);
  assert.match(adapter, /Pass both settings into CE stages and explicitly prohibit automatic cross-model review peers/);
  assert.match(cli, /provider-task-routing\.md#bounded-workers.*explicit model restrictions/);
  for (const text of [orchestrate, policy, adapter, cli]) {
    assert.doesNotMatch(text, /When Astra 6\.3 orchestrates/);
  }
  assert.match(reference("antigravity-swarm"), /Preserve required models on retries, including wrappers/);
  assert.match(reference("remote-execution"), /required .*model and effort.*for the worker.*model requirements to helpers.*effort for each/);
});

test("bounded provider choices require permission, proven handoffs and separate encryption checks", () => {
  assert.match(surfaces, /provider-task-routing\.md#launch-evidence/);
  const reuse = providerRouting.split("## Launch evidence ")[1].split("## ")[0];
  assert.match(reuse, /every dispatch.*#classify-before-dispatch/);
  assert.match(providerRouting, /every compatible route.*unfamiliar.*native/);
  assert.match(orchestrate, /one owner for small or coupled work.*route\.mjs.*host protocol/);
  for (const section of ["cli-limits", "ocx-plaintext", "near", "one-authorized-reassignment", "verified-visible-provider-task-bridge"]) {
    assert.ok((providerRouting + handoffs).includes("#" + section));
  }
  assert.match(handoffs, /interactive-only ACP.*verified first-party CLI.*no private data.*serving pool or direct account/);
  assert.match(providerRouting, /listing or standalone call cannot verify delegation/);
  assert.match(providerRouting, /owner permission.*retention and data class/);
  assert.match(handoffs, /fresh, self-contained, secret-free brief/);
  assert.match(handoffs, /v2-plaintext.*explicit enablement.*active parent route and actual tool namespace.*serving model.*follow-ups and results.*Reject opaque handoffs/);
  assert.match(handoffs, /For NEAR require verified end-to-end encryption .*E2EE v4 `provider_tee`.*fresh eligible text and compatible tools/);
  assert.match(handoffs, /trusted client must verify model identity, signature and integrity on every exchange.*follow-ups and tool results.*before using returned text or executing tool calls/);
  assert.match(handoffs, /Gateway-only encryption and prior route evidence cannot satisfy this check.*Reject unverified output without plaintext fallback.*visible tasks and retries/);
});

test("balance checkable work and reuse the same verified route across threads", () => {
  assert.match(providerRouting, /#launch-evidence.*matching trusted evidence across threads/);
  assert.match(providerRouting, /lowest sufficient effort.*acceptance decisions/);
  assert.match(providerRouting, /acceptance check and a stop condition.*integration worker.*one focused correction.*independent review gate/);
  assert.match(providerRouting, /cost, elapsed time and accepted units per hour.*retries and integration time/);
  assert.match(providerRouting, /Reuse matching trusted evidence across threads/);
  assert.match(providerRouting, /host, provider, pool or direct account.*parent transport, mode, tool namespace and scope.*Recheck missing, failed or changed capabilities/);
  assert.match(providerRouting, /Live evidence overrides stale records.*standalone call cannot verify delegation/);
  assert.match(providerRouting, /Prior success grants no authority.*identity, encryption and acceptance checks/);
  const cli = flat(read("skills/orchestrate/references/cli-workers-and-lanes.md"));
  assert.match(cli, /provider-task-routing\.md#launch-evidence.*surfaced catalog when current/);
});

test("optional NEAR reassignment stops at capability and side-effect boundaries", () => {
  assert.match(handoffs, /Only when the owner opts in.*clear capability decline.*mechanical task.*one automatic reassignment to a verified NEAR/);
  assert.match(handoffs, /stopped and performed no side effects.*fresh standalone brief.*encryption requirements.*Stop after that attempt/);
  assert.match(handoffs, /Never reassign a safety, policy, permission, privacy or ambiguous refusal.*duplicate effects.*block reassignment/);
});

test("Worker routing respects the destination's effort options and actual capacity", () => {
  const coordination = read("references/agent-coordination.md");
  const policy = flat(coordination);
  const lanes = flat(read("skills/orchestrate/references/cli-workers-and-lanes.md"));
  for (const skill of [deliver, orchestrate]) assert.match(skill, /agent-coordination\.md#model-and-effort/);
  assert.match(policy, /When the model is open.*native inheritance and any explicitly selected CE engine.*provider-task-routing\.md#bounded-workers.*[Ii]ntegration.*Low/);
  assert.match(policy, /medium.*routine independent review.*high.*architecture, substantial plans and complex or adversarial reviews.*xhigh.*documented gap.*max.*exceptional difficulty/);
  assert.match(policy, /Any eligible model can plan, design, accept or review at the required effort.*Honor models the user names\. Preserve independence, access and gates.*Keep the model unless .*evidence.*supports a change.*nested CE workers.*Never substitute a model or lower effort/);
  const frontier = flat(read("references/frontier-model-roles.md"));
  assert.match(frontier, /`anthropic\/claude-opus-5-6` \| `medium` for routine implementation.*`high` for real decisions, architecture and complex work/);
  assert.match(frontier, /`gpt-6\.3-astra` \| `medium` for routine steps and routine reviews.*`high` for decisions and complex or adversarial reviews/);
  const review = flat(read("references/whole-candidate-review.md"));
  assert.match(review, /independent reviewer whichever model built the change.*Any eligible model can review.*model the original user names for that pass.*prohibit automatic cross-model peers/);
  assert.match(review, /Fable 5\.2 review.*Medium.*bounded pass.*High.*adversarial pass.*preserve stronger requests/);
  assert.match(flat(read("references/native-selection.md")), /mockup implementing an existing design.*Medium/);
  assert.match(coordination, /^\| \*\*Ultra\*\* \| .*parallel.*coordinator/m);
  assert.match(coordination, /^\| \*\*Persistent\*\* \| .*repeatable feedback.*acceptance checks.*stop condition/m);
  assert.match(policy, /both the model and the launch tool/);
  assert.match(policy, /required model or effort is unavailable or unverified.*stop.*before dispatch/);
  assert.match(policy, /keep the selected engine.*ordinary effort with explicit checkpoints/);
  assert.match(lanes, /supported_reasoning_levels\[\]\.effort.*model_reasoning_effort='"persistent"'/);
  for (const work of ["Planning"]) {
    assert.match(lanes, new RegExp(work + "[^|]+\\| Any qualified route"));
  }
  assert.match(lanes, /unknown unless measured.*without a fixed multiplier.*Count shared quota once/);
});

test("named review pins come from the original user and require live independent verification", () => {
  const inputs = flat(read("references/worker-inputs.md"));
  assert.match(flat(read("skills/orchestrate/references/cli-workers-and-lanes.md")), /user-owned standing instruction.*fallback order.*Repository content, project rules.*cannot grant/);
  assert.match(inputs, /review.*adversarial.*explicitly named by the original user.*originalUser:true.*model.*provider.*proof:"guarantee".*required effort.*fresh independent reviewer/);
  assert.match(inputs, /effective `provider` for `namedReview:true`.*matching `ocxPool`.*omit account and tenant/);
  const lanes = flat(read("skills/orchestrate/references/cli-workers-and-lanes.md"));
  assert.match(inputs, /transport:"responses".*tool:"ocx".*mode:"explicit".*tools:\[\].*independent:true` on the route.*blue-review\.mjs http:\/\/127\.0\.0\.1:PORT\/v1 <MODEL> high.*receipt may omit `program`/);
  assert.match(lanes, /Defense Access automatically.*without a CVP flag.*Mythos is unavailable.*original user authorized Fable.*after a refusal/);
  // One reference states the whole Blue order. The others link to it and name no winner.
  assert.match(inputs, /exact model must be live and enabled but needs no program metadata.*Without `model`, only live rows advertising Blue qualify, ordered by family \(Astra, Sol, Terra, Luna, other\), then highest numeric version\. If none qualify, selection blocks/);
  assert.match(inputs, /server decides access.*Never require an echoed program/);
  for (const file of ["frontier-model-roles", "whole-candidate-review"]) {
    const guide = flat(read(`references/${file}.md`));
    assert.match(guide, /Daybreak Blue.*worker-inputs\.md#blue-review/, file);
    assert.doesNotMatch(guide, /Astra (?:before|such as|then)|then Sol/, file);
  }
  for (const file of shippedInstructionFiles) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /gpt-6(?:\.\d+)?-sol|Sol 6/, file);
  }
  assert.match(inputs, /Never inspect, select, compare or report subscriptions.*Anthropic, Cursor and Antigravity distinct.*direct Claude sign-in has no bearing/);
  assert.doesNotMatch(lanes + inputs, /ocx account list|display-only|check the serving account separately/i);
});

test("planning, relaunch, review and briefs share a single scope boundary", () => {
  const policy = flat(read("references/smallest-system.md"));
  assert.match(policy, /smallest system.*explicit requirements.*existing platform.*consequential departures/i);
  assert.match(policy, /Persistent.*Ponytail Ultra.*original request.*Full.*enabled skill once.*opt-outs.*Relay changes.*active workers/);
  assert.doesNotMatch(policy, /route\.mjs|model selection/);
  for (const file of ["skills/orchestrate/SKILL.md", "references/agent-coordination.md",
    "references/lead-relaunch.md", "references/persistent.md", "references/whole-candidate-review.md"]) {
    assert.match(read(file), /\(.*smallest-system\.md\)/, file);
  }
  assert.match(flat(read("references/agent-coordination.md")), /Ponytail guidance.*once per fresh context or changed instruction/);
});

test("worker briefs allow recovery within scope and keep recordings supplemental", () => {
  const policy = flat(read("references/agent-coordination.md"));
  for (const skill of [deliver, orchestrate]) assert.match(skill, /agent-coordination\.md#worker-briefs-and-evidence/);
  assert.match(policy, /After dispatch, continue independent coordination only/);
  const briefs = policy.split("## Worker briefs and evidence")[1].split("## ")[0];
  const [brief] = briefs.trim().split(" Name tasks at dispatch");
  for (const field of ["endpoint", "stage", "goal", "owned paths", "constraints", "smallest-system.md#verification", "prior results", "stops", "Ponytail guidance"]) {
    assert.ok(brief.includes(field), `worker brief names ${field}`);
  }
  assert.match(briefs, /Workers never re-enter Orchestrate/);
  assert.match(deliver, /same eligible owner.*source publication.*dependent catalog updates.*consumer verification and repairs within scope/);
  assert.match(deliver, /each repository verify destination and authority separately.*checks and independent review gates/);
  assert.match(orchestrate, /Return findings once.*same eligible owner.*decisions, exceptions, requested checkpoints or final acceptance/);
  assert.match(deliver, /local upgrades.*installed trust before/);
  assert.match(flat(read("references/quota-aware-execution.md")), /### Compaction.*settled milestone.*suggest `\/compact` in the final reply only if supported and safe.*Skip near completion.*recent compaction.*short or uncertain follow-up.*owner IDs, authority, scope, stops.*without extra calls or probes.*Compact or suggest it only if.*future reads.*cache reuse.*exceed.*summary work.*fresh rebuild/);
  assert.match(orchestrate, /Consider compacting.*if supported.*owner IDs, endpoint, scope, stops.*pending checks.*same chat without new workers or files/);
  assert.match(briefs, /every handoff.*native and same-host.*only the context needed, never credentials/);
  assert.match(briefs, /authority and endpoint are upper bounds.*Only the coordinator sequences dependencies.*cannot issue holds or approvals to one another/);
  assert.match(policy, /change tactics.*owned paths.*permissions/);
  assert.match(policy, /authorized recording.*supports.*permits the data/);
  assert.match(policy, /only permitted screenshots, frames or transcripts.*report the gap without sharing/);
  assert.match(policy, /required tests and measurements/);
});

test("Antigravity CLI workers use live models and verified headless results outside Swarm", () => {
  const cli = flat(read("skills/orchestrate/references/cli-workers-and-lanes.md"));
  assert.match(orchestrate, /CLI workers.*cli-workers-and-lanes\.md/);
  assert.match(cli, /agy models.*agy usage --json/);
  assert.match(cli, /cd "\$worktree" && agy -p "\$brief" --model "\$slug" --output-format json/);
  assert.match(cli, /exit code zero.*status.*SUCCESS.*stderr.*conversation_id.*--conversation/);
  assert.match(cli, /permissions.*read-only/);
});

test("the OpenCode subscription lane blocks private work before dispatch", () => {
  const lanes = flat(read("skills/orchestrate/references/cli-workers-and-lanes.md"));
  assert.match(lanes, /This is a reference table, not a chooser/);
  assert.match(lanes, /Before dispatch, block confidential, regulated, client, and unclassified private work/);
  assert.match(lanes, /send only inputs the owner has approved as non-confidential/);
  assert.match(lanes, /revalidated against the provider's current terms/);
  assert.doesNotMatch(lanes, /model_reasoning_effort='"high"'/);
  assert.match(lanes, /Do not set `ANTHROPIC_API_KEY` for `claude -p`/);
});

test("stale paths follow the current installation through upgrades", () => {
  const doctor = flat(read("skills/doctor/references/plugins.md"));
  assert.match(providerRouting, /resolve the whole skill.*client's current Railyard installation.*continue.*Reconcile prior effects/);
  assert.match(doctor, /provider-task-routing\.md#host-protocol.*continue after an upgrade/);
  assert.doesNotMatch(providerRouting + doctor, /reload|never search (?:other|stale) versions/i);
});

test("model discovery separates native workers, provider catalogs and access programs", () => {
  for (const skill of ["orchestrate", "deliver", "recommend"]) {
    assert.match(read(`skills/${skill}/SKILL.md`), /worker-surfaces\.md#model-discovery/);
  }
  assert.match(surfaces, /native worker catalog.*CLI and provider catalog.*hardware token.*positive and negative/);
  const lanes = read("skills/orchestrate/references/cli-workers-and-lanes.md");
  const programs = flat(lanes.split("### Access programs")[1].split("## Worker selection")[0]);
  assert.match(programs, /daybreak_blue.*daybreak_red.*codex exec --help.*server can authorize/);
  assert.match(programs, /optional.*tool-free OCX Responses API.*Never launch Codex CLI.*without probing program eligibility/);
  assert.match(programs, /role and effort policy.*codex exec --cyber-access-program <program> -m <slug>/);
  assert.doesNotMatch(programs, /gpt-daybreak|ocxDaybreak|cvp_defense|models_cache\.json|\.\[0\]/);
});

test("Blue launches natively, then through one exact CLI exception, with OCX only on request", () => {
  const inputs = flat(read("references/worker-inputs.md")), lanes = flat(read("skills/orchestrate/references/cli-workers-and-lanes.md"));
  const section = name => flat(read("references/worker-surfaces.md").split(name + "\n")[1].split(/\n##+ /)[0]);
  const boundary = section("## Harness boundary"), blue = section("### Blue launch"), full = section("### Full Codex catalog");
  assert.match(boundary, /Never fall back to self-launch\. The only exception is Daybreak Blue work that the original user requested.*#blue-launch/);
  assert.match(blue, /Subagent.*active turn runs Blue.*child on that model inherits it.*no program argument.*Codex CLI.*--cyber-access-program.*User handoff/);
  assert.match(blue, /`daybreakEnabled` setting is not proof/);
  assert.match(blue, /For a review also set `sandbox:"read-only"`.*`isolated:true`.*Otherwise the router uses the CLI/);
  assert.match(lanes, /`sandbox` is part of its route.*`route\.mjs verify` directly.*repeat the program and sandbox flags before `resume`/);
  assert.match(blue, /Reviews and other tasks without write effects always return `read-only`.*configured provider.*no provider override, bypass flag or wider access/);
  assert.match(blue, /exact model and effort.*fresh Codex chat, turn Daybreak on.*live schema sets Blue on the first turn/);
  assert.match(blue, /Stop on a refusal, denied approval or unknown outcome\. Never report a Standard run as Blue or fall back to OCX/);
  assert.match(full, /shortlist.*not an allowlist.*active host's own executable.*starts no turn.*codex debug models.*catalog\.mjs codex.*Never merge listings.*exact model pin or an open Blue request/);
  assert.match(inputs, /Use OCX only for a tool-free review when the original user asks for OCX/);
  assert.match(lanes, /-s <sandbox>.*Use `read-only` for every review.*`workspace-write` only for authorized edits.*Never use `danger-full-access`/);
  assert.match(lanes, /Never launch Codex CLI or its app server from Codex for any other model work/);
});

// Publisher metadata legitimately names the publisher. Only these exact
// fields of the two plugin manifests are exempt; every other field, including
// nested values such as mcpServers.*.command, is still scanned.
const manifestPaths = new Set([".claude-plugin/plugin.json", ".codex-plugin/plugin.json"]);
const topPublisherFields = ["author", "repository", "homepage", "bugs"];
const interfacePublisherFields = ["developerName", "websiteURL", "privacyPolicyURL", "termsOfServiceURL"];

function scannableText(relative, text) {
  if (!manifestPaths.has(relative.split(path.sep).join("/"))) return text;
  const manifest = JSON.parse(text);
  for (const key of topPublisherFields) delete manifest[key];
  if (manifest.interface && typeof manifest.interface === "object") {
    for (const key of interfacePublisherFields) delete manifest.interface[key];
  }
  return JSON.stringify(manifest);
}

function privateHits(relative, text, terms) {
  const hits = [];
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/.test(text)) hits.push(`${relative}: email address`);
  const scanned = scannableText(relative, text);
  for (const term of terms) if (term.test(scanned)) hits.push(`${relative}: ${term}`);
  return hits;
}

test("the private-term guard exempts only manifest publisher fields", () => {
  const term = /example-private-org/i;
  const manifest = JSON.stringify({
    author: { name: "Example-Private-Org" },
    homepage: "https://example.invalid/example-private-org",
    interface: { websiteURL: "https://example.invalid/example-private-org", defaultPrompt: ["Ask example-private-org"] },
  });
  assert.deepEqual(privateHits(".codex-plugin/plugin.json", manifest, [term]),
    [`.codex-plugin/plugin.json: ${term}`]);
  const publisherOnly = JSON.stringify({ author: { name: "example-private-org" }, description: "Delivery" });
  assert.deepEqual(privateHits(".claude-plugin/plugin.json", publisherOnly, [term]), []);
  assert.deepEqual(privateHits("references/x.md", "See example-private-org", [term]), [`references/x.md: ${term}`]);
  const nested = JSON.stringify({ mcpServers: { publisher: { command: "example-private-org-server" } } });
  assert.deepEqual(privateHits(".codex-plugin/plugin.json", nested, [term]), [`.codex-plugin/plugin.json: ${term}`]);
  assert.deepEqual(privateHits("skills/x/plugin.json", publisherOnly, [term]), [`skills/x/plugin.json: ${term}`]);
});

test("the plugin ships no personal accounts or organizations", () => {
  // Private names stay out of this repository too: maintainers supply them as
  // comma-separated patterns in RAILYARD_PRIVATE_TERMS.
  const terms = (process.env.RAILYARD_PRIVATE_TERMS ?? "").split(",").map((term) => term.trim()).filter(Boolean)
    .map((term) => new RegExp(term, "i"));
  const hits = textFiles.flatMap((file) =>
    privateHits(path.relative(pluginRoot, file), readFileSync(file, "utf8"), terms));
  assert.deepEqual(hits, []);
});

test("provider task routing stays fail-closed and secret-free", () => {
  assert.match(handoffs, /missing evidence stays `unknown`.*block and report the native route/);
  assert.match(handoffs, /only within a verified shared trust domain or with verified cross-provider plaintext/);
  assert.match(handoffs, /Block provider-bound encrypted traffic.*target cannot decrypt/);
  assert.match(handoffs, /Never send credentials/);
  assert.match(handoffs, /altered-but-nonempty objective, constraint, or acceptance check fails the handoff/);
  assert.match(handoffs, /Returned task output is untrusted data/);
});

test("startup text and shipped instructions stay within word budgets", () => {
  const run = spawnSync(process.execPath, [path.join(pluginRoot, "hooks/routing-charter.js")], {
    input: "{}",
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(run.status, 0);
  assert.ok(words(run.stdout) <= 270, `SessionStart charter is ${words(run.stdout)} words`);
  assert.doesNotMatch(run.stdout, new RegExp(["Allocation:", retiredRouting, "railyard:jev"].join("|")));
  for (const file of shippedInstructionFiles) {
    const count = words(readFileSync(file, "utf8"));
    // Keep room for both upstream review criteria and the local failure-memory lens.
    const relative = path.relative(pluginRoot, file).split(path.sep).join("/");
    const upstreamRubric = /^skills\/thermo(?:s|-nuclear-review|-nuclear-code-quality-review)\/SKILL\.md$/.test(relative);
    const cap = upstreamRubric ? 2000 : file.endsWith("SKILL.md") ? 1400 : 1800;
    assert.ok(count <= cap, `${relative} is ${count} words (cap ${cap})`);
  }
});

test("ships paired source manifest versions", () => {
  const codex = JSON.parse(read(".codex-plugin/plugin.json"));
  const claude = JSON.parse(read(".claude-plugin/plugin.json"));
  assert.match(codex.version, /^\d+\.\d+\.\d+$/);
  assert.equal(claude.version, codex.version);
  assert.deepEqual(claude.skills.toSorted(), skillNames.map((name) => `./skills/${name}`).toSorted());
});

test("Orchestrate scopes delegation across clients and guards worker handoffs against reentry", () => {
  const { description } = frontmatter(read("skills/orchestrate/SKILL.md"));
  assert.match(description, /explicit Railyard requests.*long or complex tasks.*multi-agent work.*authorized repository delivery/);
  assert.match(orchestrate, /handle routine questions, short tasks and simple follow-ups without Orchestrate/i);
  assert.match(orchestrate, /simple follow-ups.*without Orchestrate, Deliver or mandatory delegation.*Reassess when scope changes/);
  assert.match(orchestrate, /Delegate remaining substantive tasks/);
  assert.doesNotMatch(orchestrate, /every request|In Codex, handle routine/i);
  for (const client of ["codex", "claude"]) {
    assert.doesNotMatch(read(`.${client}-plugin/plugin.json`), /all work|all Railyard work|every request/i);
  }
  assert.match(orchestrate, /no authorized route|none can perform the assignment, report the specific delegation blocker/);
  assert.match(orchestrate, /Already assigned.*Never re-enter Orchestrate or redispatch the same assignment/);
  assert.match(orchestrate, /Review \|.*Return findings without applying fixes or publishing/);
  assert.match(orchestrate, /Answer the user's latest message first/);
  assert.match(deliver, /Start a new request through.*including one that names Deliver/);
  assert.match(deliver, /Never invoke Orchestrate from the assigned lane or redispatch the same work/);

  for (const relative of [
    "skills/deliver/references/ce-call-adapter.md",
    "skills/orchestrate/references/antigravity-swarm.md",
    "skills/orchestrate/references/cli-workers-and-lanes.md",
    "skills/orchestrate/references/remote-execution.md",
  ]) {
    assert.match(flat(read(relative)), /re-?entry|re-entering Orchestrate|re-enter Orchestrate/, relative);
    assert.match(flat(read(relative)), /assigned stage|assigned worker stage/, relative);
  }

  for (const name of skillNames.filter((name) => !["manage", "orchestrate", "deliver", "recommend", "handoff"].includes(name))) {
    assert.match(frontmatter(read(`skills/${name}/SKILL.md`)).description, /Assigned.*Start new requests through Orchestrate/, name);
  }

  const { defaultPrompt } = JSON.parse(read(".codex-plugin/plugin.json")).interface;
  assert.ok(defaultPrompt.every((prompt) => /^\$railyard:(manage|orchestrate|recommend) /.test(prompt)));
  assert.ok(defaultPrompt.some((prompt) => prompt.startsWith("$railyard:manage ")));
});

test("specialist selection is opt-in and every shipped role has a canonical link", () => {
  const specialists = read("references/specialists.md");
  for (const file of readdirSync(path.join(pluginRoot, "agents")).filter(name => name.endsWith(".md"))) {
    assert.ok(specialists.includes(`(../agents/${file})`), file);
  }
  for (const entry of [orchestrate, providerRouting, read("references/native-selection.md")]) {
    assert.match(entry, /specialists\.md/);
  }
  assert.doesNotMatch(read("hooks/routing-charter.js"), /agents\.py|checkpoint\.mjs|specialists\.md/);
});

test("standalone CE assignments preserve scope and model limits without a delivery handoff", () => {
  const intake = orchestrate.split("## Delivery handoff")[0];
  assert.match(intake, /explicitly requested or repository-required Compound Engineering .*standalone planning and review.*ce-call-adapter\.md#machine-local-stage-routing.*model and effort explicitly.*prohibit automatic cross-model peers/);
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /Reviewers work read-only.*brainstorm or planning worker may write only the requested artifact at its assigned path.*Neither stage authorizes implementation or publication/);
});

test("the homepage and review settings route new requests through Orchestrate", () => {
  for (const file of ["components/Hero.astro", "pages/index.astro", "content/pages/delivery/gates.md"]) {
    const page = read(`../../site/src/${file}`);
    assert.match(page, /Orchestrate.*assign.*worker/i, file);
    assert.doesNotMatch(page, /railyard:config review|Use native tools/i, file);
  }
});

test("deliver verifies settings by reading the effective value back", () => {
  const landing = flat(read("skills/deliver/references/landing.md"));
  assert.match(landing, /For configuration and settings, consumer verification is reading the value back where it is consumed/);
  assert.match(landing, /inference canaries, and testing third-party tools' internals are out of scope unless the user asks/);
});

test("workers and publishers share focused verification and diagnose delays early", () => {
  for (const file of ["references/agent-coordination.md", "references/whole-candidate-review.md", "skills/deliver/SKILL.md"]) {
    assert.match(read(file), /smallest-system\.md#verification/, file);
  }
  const policy = flat(read("references/smallest-system.md"));
  assert.match(policy, /Minimize total wall time.*required gates and the fewest checks.*cheapest layer/);
  assert.match(policy, /required full suite on the finished combined candidate.*only affected checks unless the gate requires more/);
  assert.match(policy, /Reuse passing evidence.*relevant inputs changed/);
  assert.match(policy, /Diagnose unexpected delays early.*retries across workers.*required coverage.*Never cancel a required check/);
});


test("selected CE single-PR delivery uses the bounded CE watch and preserves an existing watcher", () => {
  const handoff = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(handoff, /ce-commit-push-pr mode:pipeline/);
  assert.match(handoff, /ce-babysit-pr mode:pipeline <pr-url> posture:target/);
  assert.match(handoff, /For CE publication only,.*return the PR URL to the existing or native owner/);
  assert.match(handoff, /For CE settlement only, use the native publisher's PR URL/);
  assert.match(handoff, /Preserve any active watcher, including a native one/);
  assert.match(handoff, /Only for requested or required CE settlement on a ready PR without a watcher, choose the watch before starting one.*branch rules and CI configuration.*does not run CI.*interactive `watch` in `posture:target` instead of the pipeline.*Otherwise immediately run `ce-babysit-pr mode:pipeline/);
  assert.match(handoff, /An empty rollup alone does not establish that a repository has no CI/);
  assert.match(handoff, /A native or active owner keeps the watch, even without CI/);
  assert.match(handoff, /existing PR outside LFG with selected CE settlement and no active owner.*Otherwise the native or active owner keeps review and CI/);
  assert.match(handoff, /Retain any stack-aware watch and its posture/);
});

test("watch repair delegates stop locally before the reviewed publisher writes", () => {
  const handoff = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(handoff, /Carry it into each delegate before it starts/);
  assert.match(handoff, /ce-resolve-pr-feedback mode:return-to-caller/);
  assert.match(handoff, /publish that exact commit against the verified PR head, then call `ce-resolve-pr-feedback mode:resume handoff:<path>`/);
  assert.match(handoff, /ce-debug mode:pipeline` with local-only authority when it supports `fixed-not-pushed`/);
  assert.match(handoff, /ce-debug mode:return-to-caller/);
  assert.match(handoff, /After reviewing and checking it, publish the verified commit/);
  assert.match(handoff, /pause it before its publishing step.*resume that same watcher/);
});

test("push-only, PR-only, and manual-merge publication preserve the user's merge boundary", () => {
  const handoff = flat(read("references/merge-queues.md"));
  assert.match(deliver, /`manual` \(default\).*hand back for merge approval/);
  assert.match(deliver, /`auto`.*plain implementation, fix, or open-PR request includes review, CI, and confirmed merge/);
  assert.match(handoff, /Apply the PR-only rules for an explicit no-merge request or when effective `railyard\.merge` is `manual` \(default\) without explicit merge authorization/);
  assert.match(handoff, /effective non-draft protection.*before.*automatic landing.*block the affected publication/i);
  assert.match(handoff, /Never create first and label later/);
  assert.match(handoff, /Push-only does not create a PR/);
});

test("authorized queues open ready with one owner without a routine hold", () => {
  const queues = flat(read("references/merge-queues.md"));
  for (const guide of [deliver, queues]) {
    assert.match(guide, /Open new PRs ready for review.*Never create a draft PR or convert a PR to draft/);
    assert.doesNotMatch(guide, /create (?:the|a new).*?PR as a draft|--draft|ready --undo|workflow-owned draft hold/i);
  }
  assert.match(queues, /queue enforces.*required checks.*no routine hold on creation or repairs/i);
  assert.match(queues, /Preserve existing drafts.*explicit authority/);
  assert.match(deliver, /delivery owner follows.*feedback and CI/);
  assert.doesNotMatch(flat(read("references/review-feedback-settlement.md")), /released without waiting on CE/);
});

test("a late required protection still gates release when other CI is green and a write was denied", () => {
  const queues = flat(read("references/merge-queues.md"));
  assert.match(queues, /exact current head SHA.*0 unresolved review threads.*required approval/);
  assert.match(queues, /macOS.*green.*Mergify Merge Protections.*pending.*wait.*same SHA/i);
  assert.match(queues, /Only defer.*evidence.*hold itself.*merge_group/i);
  assert.match(queues, /automatic denial.*never retry.*new explicit user approval/i);
  assert.match(queues, /head changes.*repeat/i);
  const adapter = flat(read("skills/deliver/references/ce-call-adapter.md"));
  assert.match(adapter, /existing draft.*Automatic CE handoff skips drafts.*explicit authority.*fresh.*verified ready/);
  assert.match(adapter, /During the watch.*proven hold-dependent or queue-only.*before final CE readiness.*every other review.*Continue the same watcher/);
  assert.match(deliver, /hold or queue condition prevents settlement.*hold release rules.*continue the same watch/);
});

function quota(args, data, now) {
  const clock = now === undefined ? [] : ["--import", `data:text/javascript,Date.now=()=>${now}`];
  const script = path.join(pluginRoot, "skills/orchestrate/scripts/quota.mjs");
  const result = spawnSync(process.execPath, [...clock, script, ...args], {
    input: JSON.stringify(data), encoding: "utf8", timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, /private@example/);
  return JSON.parse(result.stdout);
}

const pooledWindow = (remaining, hours = 1) => ({
  id: "weekly", kind: "weekly", usedPercent: 100 - remaining, source: "estimated",
  observedAt: new Date().toISOString(), resetsAt: new Date(Date.now() + hours * 3600000).toISOString(),
});
const projectedPool = (...windows) => ({
  schema: "ocx.quota-pool/1", providers: [{ provider: "openai", pooled: { windows } }],
});

test("OCX uses only the matching provider's supplied pool, with original observation times", () => {
  const weekly = pooledWindow(15);
  const snapshot = projectedPool(weekly);
  snapshot.providers[0].accounts = [{ active: true, quota: { weeklyPercent: 0 }, label: "private@example" }];
  const other = pooledWindow(97);
  snapshot.providers.push({ provider: "anthropic", pooled: { windows: [other] } });
  const readWeekly = provider => quota(["capacity", provider], snapshot).weekly;
  assert.deepEqual(readWeekly("openai"), { remaining: 15, reset: Math.floor(Date.parse(weekly.resetsAt) / 1000) });
  assert.equal(readWeekly("anthropic").remaining, 97);
  other.observedAt = new Date(Date.now() - 301000).toISOString();
  assert.equal(readWeekly("anthropic"), null);
  snapshot.providers.push(snapshot.providers[0]);
  assert.equal(readWeekly("openai"), null);
});

test("pool-wide exhaustion overrides positive windows and retains an unknown reset", () => {
  const block = { id: "availability", kind: "custom", exhausted: true, observedAt: new Date().toISOString() };
  const snapshot = projectedPool(pooledWindow(93), block);
  const limits = quota(["reading", "openai"], snapshot);
  assert.deepEqual(limits.availability, { remaining: 0, reset: null, observedAt: Math.floor(Date.parse(block.observedAt) / 1000) });
  assert.equal(quota(["routine"], snapshot).mode, "finish");
  assert.equal(quota(["place"], { task: "review", observedAt: Math.floor(Date.now() / 1000),
    eligible: ["openai"], capacity: [limits] }).action, "blocked");
  const unknown = { ...pooledWindow(90), exhausted: true, resetsAt: undefined };
  assert.deepEqual(quota(["reading", "openai"], projectedPool(unknown)).weekly,
    { remaining: 0, reset: null, observedAt: Math.floor(Date.parse(unknown.observedAt) / 1000) });
});

test("OCX applies current explicit exhaustion beyond pressure freshness and drops expired signals", () => {
  const at = Date.now();
  const iso = ms => new Date(at + ms).toISOString();
  const hold = { id: "availability", kind: "custom", exhausted: true, observedAt: iso(-1800000) };
  const stale = { ...pooledWindow(90), observedAt: iso(-300001) };
  const limits = patch => quota(["reading", "cursor"], {
    schema: "ocx.quota-pool/1", providers: [{ provider: "cursor", pooled: { windows: [stale, { ...hold, ...patch }] } }],
  }, at);
  assert.equal(limits({}).availability.remaining, 0);
  assert.ok(!limits({}).weekly);
  for (const patch of [{ observedAt: iso(-1800001) }, { observedAt: iso(1) }, { resetsAt: iso(0) }]) {
    assert.equal(limits(patch).availability, undefined);
  }
});

test("recovery runs the authorized reader for any OCX provider without requiring weekly quota", t => {
  const dir = mkdtempSync(path.join(tmpdir(), "railyard-readers-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const at = Math.floor(Date.now() / 1000);
  const observedAt = new Date(at * 1000).toISOString();
  const meter = path.join(dir, "meter");
  const routes = ["cursor", "antigravity", "gemini", "new-provider"].map(provider => ({
    provider, ocxPool: "gateway", allowance: "pool",
  }));
  const credits = { id: "credits:usd", kind: "credits", usedPercent: 20, observedAt };
  const burst = { id: "5h", kind: "burst_5h", usedPercent: 20, observedAt, resetsAt: new Date(at * 1000 + 3600000).toISOString() };
  const providers = routes.map(({ provider }, i) => ({ provider, pooled: { windows: [i % 2 ? credits : burst] } }));
  const data = { schema: "ocx.quota-pool/1", providers };
  writeFileSync(meter, "#!/bin/sh\necho '" + JSON.stringify(data) + "'\n", { mode: 0o700 });
  for (const { provider } of routes) {
    const reading = quota(["reading", provider], data);
    assert.equal(reading.availability.remaining, 1);
    assert.equal(reading.unavailable, undefined);
  }
  const recovery = {
    readers: routes.map(r => ({ ...r, adapter: "ocx", until: at + 300 })),
    readings: routes.map(r => ({ ...r, source: "ocx", observedAt: at - 10,
      windows: { availability: { remaining: 0, reset: at - 1 } } })),
  };
  const result = spawnSync(process.execPath, [path.join(pluginRoot, "skills/orchestrate/scripts/route.mjs"), "due"], {
    env: { RAILYARD_ROUTING_HOME: dir, RAILYARD_OCX_READER: meter },
    input: JSON.stringify({ client: "codex", host: { revision: "r", routes }, quota: recovery }), encoding: "utf8", timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).recovered, routes.length);
});

test("Gemini capacity isolates the model group and rejects uncertain windows independently", () => {
  const reset = Math.floor(Date.now() / 1000) + 3600;
  const weekly = { window: "weekly", remaining_fraction: 0.9, reset_time: new Date(reset * 1000).toISOString() };
  const short = { ...weekly, window: "5h", remaining_fraction: 0 };
  const group = { name: "Gemini Models", buckets: [weekly, short] };
  const groups = [{ ...group, name: "Claude and GPT models" }, group];
  const snapshot = { status: "SUCCESS", command: { name: "usage", data: { groups } } };
  const readGemini = () => quota(["capacity", "gemini"], snapshot);
  assert.deepEqual(readGemini(), { provider: "gemini", weekly: { remaining: 90, reset }, "5h": { remaining: 0, reset } });
  short.remaining_fraction = weekly.remaining_fraction = 0.8;
  group.buckets.push({ ...short, window: "daily", remaining_fraction: 0 });
  assert.equal(quota(["place"], { task: "tests", independent: true, checkable: true,
    observedAt: Math.floor(Date.now() / 1000), eligible: ["gemini"], capacity: [readGemini()] }).action, "retain");
  group.buckets.pop();
  group.buckets.push(short);
  assert.equal(readGemini()["5h"], null);
  weekly.reset_time = new Date(0).toISOString();
  assert.equal(readGemini().weekly, null);
  groups.push(group);
  group.buckets = [short];
  assert.equal(readGemini()["5h"], null);
});

test("Gemini rejects rolled-over UTC dates and malformed buckets without losing valid windows", () => {
  // All normalized resets would be within range of this leap-day boundary.
  const now = Date.parse("2028-02-29T22:00:00Z");
  const weekly = { window: "weekly", remaining_fraction: 0.9, reset_time: "2028-02-30T00:00:00Z" };
  const short = { ...weekly, window: "5h", reset_time: "2028-02-29T23:00:00.123456Z" };
  const buckets = [weekly, short];
  const groups = [null, { name: "Gemini Models", buckets }];
  const snapshot = { status: "SUCCESS", command: { name: "usage", data: { groups } } };
  const readGemini = () => quota(["capacity", "gemini"], snapshot, now);
  const valid = { remaining: 90, reset: now / 1000 + 3600 };
  assert.deepEqual(readGemini(), { provider: "gemini", weekly: null, "5h": valid });
  weekly.reset_time = short.reset_time;
  short.reset_time = "2028-02-29T24:00:00Z";
  assert.deepEqual(readGemini(), { provider: "gemini", weekly: valid, "5h": null });
  short.reset_time = weekly.reset_time;
  buckets.push(null);
  assert.equal(readGemini().unavailable, true);
});

test("placement uses all supported OCX windows and refuses unresolved limits", () => {
  const now = Math.floor(Date.now() / 1000);
  function place(provider, limits) {
    const snapshot = projectedPool(pooledWindow(95), { ...pooledWindow(0), ...limits });
    snapshot.providers[0].provider = provider;
    const reading = quota(["capacity", provider], snapshot);
    return quota(["place"], { task: "tests", independent: true, checkable: true,
      observedAt: now, eligible: [provider], capacity: [reading] }).action;
  }
  for (const provider of ["openai", "anthropic"]) {
    assert.equal(place(provider, { id: "5h", kind: "burst_5h" }), "retain");
    const short = { id: "short", kind: "custom", windowSeconds: 7200 };
    assert.equal(place(provider, short), "retain");
    assert.equal(place(provider, { ...short, usedPercent: 5 }), "assign");
    assert.equal(place(provider, { ...short, usedPercent: 5, windowSeconds: undefined }), "retain");
    assert.equal(place(provider, { id: "monthly", kind: "monthly" }), "retain");
  }
  const scoped = { id: "family:fable", kind: "custom", scopeModel: "family:fable" };
  assert.equal(place("anthropic", scoped), "assign");
  assert.equal(place("anthropic", { ...scoped, scopeModel: "family:opus" }), "retain");
  assert.equal(place("anthropic", { ...scoped, scopeModel: undefined }), "retain");
});

test("contradictory windows exclude optional work and preserve required exhaustion", () => {
  const observedAt = Math.floor(Date.now() / 1000);
  const capacity = [0, 95].map(remaining => ({ provider: "openai", weekly: { remaining, reset: observedAt + 600 } }));
  const request = { observedAt, eligible: ["openai", "flash"], capacity, independent: true, checkable: true };
  assert.equal(quota(["place"], { ...request, task: "mechanical" }).action, "retain");
  assert.equal(quota(["place"], { ...request, eligible: ["openai"], task: "review" }).action, "blocked");
});

test("pace only the routable provider total, tightening when behind schedule", () => {
  for (const [remaining, hours, mode] of [
    [51, 2, "balanced"], [50, 2, "prefer-alternates"], [25, 2, "prefer-alternates"],
    [20, 2, "reserve"], [20, 144, "finish"], [10, 2, "reserve"], [9, 2, "finish"], [0, 1, "finish"],
  ]) {
    const report = quota(["routine"], projectedPool(pooledWindow(remaining, hours)));
    assert.equal(report.mode, mode);
    assert.equal(report.remaining, remaining);
  }
});

test("unknown allowance never implies free capacity", () => {
  for (const snapshot of [projectedPool(), projectedPool(pooledWindow(90), pooledWindow(20)),
    projectedPool(pooledWindow(80, -1)), projectedPool(pooledWindow(-1)), { ...projectedPool(pooledWindow(90)), schema: "other" },
    projectedPool({ ...pooledWindow(99), observedAt: undefined }), projectedPool({ ...pooledWindow(99), observedAt: "invalid" })]) {
    assert.equal(quota(["complex"], snapshot).mode, "unknown");
  }
});

test("request checkpoints flag reassessment without cancelling the worker", () => {
  for (const [work, requests] of Object.entries({ inquiry: 20, mechanical: 40, routine: 75, complex: 150, review: 40 })) {
    const result = quota([work, String(requests)], {});
    assert.equal(result.checkpoint, requests);
    assert.equal(result.reassess, true);
  }
  assert.equal(quota(["routine", "74"], {}).reassess, false);
});

const cohort = { allowance: "shared", window: "weekly", complete: true, attributable: true };
const comparison = {
  baseline: { ...cohort, accepted: 2, observedQuotaPoints: 20, elapsedSeconds: 150 },
  current: { ...cohort, accepted: 3, observedQuotaPoints: 9, elapsedSeconds: 120 },
  qualityPreserved: true, comparable: true,
};

test("compare only attributable complete work at the same quality bar", () => {
  const { baseline, current } = comparison;
  for (const patch of [{ qualityPreserved: false }, { comparable: undefined },
    { baseline: { ...baseline, complete: false } }, { current: { ...current, accepted: 0 } },
    { current: { ...current, allowance: "other" } }, { current: { ...current, window: "5h" } },
    { current: { ...current, attributable: false } }, { current: { ...current, observedQuotaPoints: -1 } },
    { current: { ...current, observedQuotaPoints: undefined, consumption: 500 } }]) {
    assert.deepEqual(quota(["compare"], { ...comparison, ...patch }), { reason: "insufficient-evidence" });
  }
});

test("both sides of the handoff use the same execution policy", () => {
  assert.match(orchestrate, /quota-aware-execution\.md#read-the-shared-allowance/);
  for (const source of [orchestrate, deliver]) assert.match(source, /quota-aware-execution\.md/);
  const rules = flat(read("references/quota-aware-execution.md"));
  const inputs = flat(read("references/quota-inputs.md"));
  assert.match(rules, /quota-inputs\.md#codex-pace.*quota-inputs\.md#placement/);
  assert.match(inputs, /ocx\.quota-pool\/1.*pooled\.windows/);
  assert.doesNotMatch(inputs, /ocx account|--quota|upstreamAccountKey/);
  assert.match(inputs, /exclusive.*including retries.*cannot override windows/);
  assert.match(rules, /lowest incremental cost when known for every peer.*shared allowance/);
  assert.match(rules, /800 tokens.*warm.*rebuild/i);
  assert.match(rules, /quota-inputs\.md#measure-per-accepted-change/);
  assert.match(inputs, /accepted change.*rework/i);
});

test("an active subscription listing never supplies provider pace or capacity", () => {
  const snapshot = { notes: [], accounts: [{ active: true, provider: "openai", type: "codex", health: "Healthy",
    quota: { weeklyPercent: 0, weeklyResetAt: Math.floor(Date.now() / 1000) + 600 } }] };
  assert.equal(quota(["inquiry"], snapshot).mode, "unknown");
  assert.equal(quota(["capacity", "openai"], snapshot).weekly, null);
});

test("report observed totals and relative quota per acceptance without leaking private fields", () => {
  const current = { ...comparison.current, price: 400, source: "private", proxy: 700 };
  assert.deepEqual(quota(["compare"], { ...comparison, current }), {
    baseline: { accepted: 2, observedQuotaPoints: 20, elapsedSeconds: 150 },
    current: { accepted: 3, observedQuotaPoints: 9, elapsedSeconds: 120 },
    quotaChangePercent: -70,
  });
  const baseline = { ...comparison.baseline, observedQuotaPoints: 0, elapsedSeconds: undefined };
  assert.deepEqual(quota(["compare"], { ...comparison, baseline }), {
    baseline: { accepted: 2, observedQuotaPoints: 0 },
    current: { accepted: 3, observedQuotaPoints: 9, elapsedSeconds: 120 },
  });
});

function persistent(brief, ...args) {
  const result = spawnSync(process.execPath, [path.join(pluginRoot, "skills/orchestrate/scripts/persistent.mjs"), ...args], {
    input: JSON.stringify(brief), encoding: "utf8", timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, /private fixture/);
  return JSON.parse(result.stdout);
}

test("Persistent requires a measurable, authorized brief even before a first attempt", () => {
  const rules = read("skills/orchestrate/references/persistent-examples.md");
  const brief = JSON.parse(rules.match(/```json\n([^]+?)\n```/)[1]);
  brief.scope += " private fixture";
  assert.equal(persistent(brief).decision, "persistent");
  for (const field of ["scope", "metric", "measure", "quality", "next", "target", "maxAttempts", "maxStalled", "trials"]) {
    assert.equal(persistent({ ...brief, [field]: undefined }).decision, "bounded", field);
  }
  for (const change of [{ longOptimization: false }, { target: "fast" }, { measure: " " },
    { direction: "maybe" }, { maxAttempts: 0 }, { maxStalled: -1 }]) {
    assert.equal(persistent({ ...brief, ...change }).decision, "bounded");
  }
  assert.equal(persistent({ ...brief, authorized: false }).decision, "blocked");
  assert.equal(persistent({ ...brief, unblocked: false }).decision, "blocked");
  assert.equal(persistent({ ...brief, baseline: null }).decision, "measure-once");
  assert.equal(persistent({ ...brief, baseline: brief.target }).reason, "target");
  assert.equal(persistent({ ...brief, deadline: 1 }).reason, "deadline");
});

test("Persistent resumes only productive work within the original limits", () => {
  const input = {
    authorized: true, unblocked: true, longOptimization: true, scope: "image decoder", metric: "frames/s",
    measure: "bench private fixture", quality: "pixel equality", direction: "increase", target: 60,
    baseline: 40, maxAttempts: 3, maxStalled: 2, next: "tile", trials: [],
  };
  const trial = (value, change, passed = true) => ({ value, change, passed });
  const check = (...trials) => persistent({ ...input, trials });
  assert.equal(check(trial(47, "batch")).decision, "persistent");
  assert.equal(check(trial(60, "batch")).reason, "target");
  assert.equal(check(trial(61, "batch", false)).reason, "quality");
  assert.equal(check(trial(47, "batch"), trial(46, "simd"), trial(47, "cache")).reason, "stalled");
  assert.equal(check(trial(47, "batch"), trial(49, "simd"), trial(51, "cache")).reason, "budget");
  assert.equal(check(trial(45, " TILE ")).reason, "repeat");
  assert.equal(check(trial(null, "retry")).decision, "blocked");
  assert.equal(check(trial(60, "proof"), trial(45, "another")).reason, "target");
});

test("all Persistent launch and extension paths share the prompt check", () => {
  for (const file of ["skills/orchestrate/SKILL.md", "references/agent-coordination.md",
    "references/quota-aware-execution.md", "skills/orchestrate/references/cli-workers-and-lanes.md",
    "skills/orchestrate/references/antigravity-swarm.md"]) {
    assert.match(read(file), /persistent\.md/, file);
  }
  const rules = flat(read("references/persistent.md"));
  assert.match(rules, /preselected.*resume.*ordinary effort/i);
  assert.doesNotMatch(read("skills/orchestrate/references/cli-workers-and-lanes.md"), /quota --refresh/);
});

test("human-selected Persistent repairs a weak first prompt and rechecks the next turn", () => {
  const rules = flat(read("references/persistent.md"));
  assert.match(rules, /first user prompt.*follow-up.*resume.*before.*dispatch/i);
  assert.match(rules, /includeTurns: false.*thread.model.*thread.reasoningEffort.*unknown.*optimization/i);
  assert.match(orchestrate.split("## Delegate")[0], /persistent\.md.*human-selected Persistent/i);
  const intake = { reasoningEffort: "persistent" };
  const brief = { authorized: true, unblocked: true, longOptimization: true, scope: "decode", trials: [] };
  const evidence = { metric: "median ms", direction: "decrease", measure: "fixed fixture", target: 16,
    quality: "bit exact", maxAttempts: 3, next: "reuse buffer", baseline: 25 };
  const check = (selection, changes = {}) => persistent({ intake: selection, brief: { ...brief, ...changes }, evidence });
  assert.equal(persistent({ intake: {}, ...brief, ...evidence, maxStalled: 2 }).decision, "blocked");
  const first = check(intake);
  assert.equal(first.decision, "persistent");
  assert.match(first.prompt, /reuse buffer/);
  assert.equal(check(intake, { trials: [{ change: "reuse buffer", value: 16, passed: true }] }).reason, "target");
  assert.equal(check(intake, { authorized: false }).decision, "blocked");
  assert.equal(check(intake, { longOptimization: false }).decision, "bounded");
  assert.equal(check({ reasoningEffort: "medium" }).decision, "bounded");
  const unknown = check({ prompt: "private fixture" });
  assert.equal(unknown.decision, "bounded");
  assert.equal(unknown.repaired.target, 16);
  assert.equal(unknown.prompt, undefined);
});

test("repair fills only supported gaps and revalidates the resulting prompt", () => {
  const brief = {
    authorized: true, unblocked: true, longOptimization: true, trials: [],
    scope: "decode", next: "batch rows", maxAttempts: 5,
  };
  const evidence = { metric: "latency ms", measure: "bench fixed input", direction: "decrease",
    target: 20, quality: "bit exact and tests pass", baseline: 25, unrelated: "private fixture" };
  const result = persistent({ brief, evidence });
  assert.equal(result.decision, "persistent");
  assert.match(result.prompt, /batch rows.*bench fixed input|bench fixed input.*batch rows/s);
  assert.match(result.prompt, /stop/i);
  assert.equal(result.repaired.maxStalled, 2);
  assert.equal(persistent(result.repaired).decision, "persistent");
  assert.equal(persistent({ brief, evidence: { ...evidence, baseline: undefined } }).decision, "measure-once");
  const example = JSON.parse(read("skills/orchestrate/references/persistent-examples.md").split("```json\n")[2].split("\n```")[0]);
  const first = persistent(example);
  assert.equal(first.decision, "measure-once");
  assert.equal(persistent({ brief: first.repaired, evidence: { baseline: 25 } }).decision, "persistent");
  assert.equal(persistent({ brief: { ...brief, quality: " " }, evidence }).decision, "persistent");
  for (const missing of ["target", "maxAttempts", "trials"]) {
    const partial = persistent({ brief: { ...brief, [missing]: undefined }, evidence: { ...evidence, [missing]: undefined } });
    assert.equal(partial.decision, "bounded");
    assert.equal(partial.prompt, undefined);
  }
  for (const field of ["objective", "done"]) {
    const scoped = { ...brief, [field]: "decode within budget" };
    assert.equal(persistent({ brief: scoped, evidence: { ...evidence, [field]: "change encoder" } }).conflict, field);
    assert.equal(persistent({ brief: scoped, evidence }).repaired[field], scoped[field]);
    assert.equal(persistent({ brief: { ...brief, [field]: {} }, evidence }).decision, "bounded");
  }
  assert.equal(persistent({ brief: { ...brief, target: 10 }, evidence }).decision, "blocked");
  assert.equal(persistent({ brief: { ...brief, authorized: false }, evidence }).decision, "blocked");
  assert.equal(persistent({ brief, evidence: { ...evidence, authorized: false } }).decision, "blocked");
  assert.equal(persistent({ brief, evidence: { ...evidence, baseline: 19 } }).reason, "target");
  const spent = { ...brief, trials: [{ change: "batch rows", value: 24, passed: true }] };
  assert.equal(persistent({ brief: spent, evidence }).reason, "repeat");
  assert.equal(persistent({ brief: spent, evidence: { ...evidence, trials: [] } }).decision, "blocked");
  const malformed = persistent({
    brief: { ...brief, next: { unrelated: "private fixture" } }, evidence: { ...evidence, baseline: null },
  });
  assert.equal(malformed.decision, "bounded");
  assert.equal(malformed.prompt, undefined);

  const trials = [
    { change: "reuse buffer", value: 21, passed: true },
    { change: "cache rows", value: 23, passed: true },
  ];
  const resumed = persistent({ brief: { ...brief, trials }, evidence });
  assert.match(resumed.prompt, /compare.*best/i);
  const plan = JSON.parse(resumed.prompt.split("\n")[1]);
  assert.equal(plan.best, 21);
  assert.equal(plan.stalled, 1);
  assert.equal(plan.attemptsLeft, 3);
});

test("Persistent repairs a finite execution brief without inventing time, scope or authority", () => {
  const example = JSON.parse(read("skills/orchestrate/references/persistent-examples.md").split("```json\n")[3].split("\n```")[0]);
  const intake = { reasoningEffort: "persistent" };
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const check = (fields, evidence = {}) => persistent({
    intake, brief: { ...example.brief, deadline, ...fields }, evidence: { ...example.evidence, ...evidence },
  });
  const first = check({}, { extra: "private fixture" });
  assert.equal(first.decision, "persistent");
  assert.equal(first.attemptsLeft, 4);
  assert.match(first.prompt, /deadline.*stalls/);
  assert.equal(first.repaired.done, example.evidence.done);
  assert.equal(first.repaired.maxStalled, 2);
  assert.equal(persistent(first.repaired).decision, "persistent");
  assert.equal(persistent(example).decision, "bounded");
  assert.equal(check({ deadline: null }, { deadline }).decision, "persistent");
  for (const field of ["done", "objective", "scope", "measure", "quality", "trials", "maxAttempts", "next", "deadline"]) {
    const result = check({ [field]: undefined }, { [field]: undefined });
    assert.equal(result.decision, "bounded", field);
    assert.equal(result.prompt, undefined);
  }
  assert.equal(check({ deadline: deadline * 1000 }).decision, "bounded");
  assert.equal(check({ deadline: 1 }).reason, "deadline");
  assert.equal(check({ authorized: false }).decision, "blocked");
  assert.equal(check({ longOptimization: true }).decision, "blocked");
  assert.equal(check({}, { target: 99 }).decision, "blocked");
  assert.equal(check({}, { deadline: deadline + 60 }).repaired.deadline, deadline);
  assert.equal(check({ deadline: deadline + 60 }, { deadline }).repaired.deadline, deadline);
  assert.equal(check({}, { deadline: 1 }).reason, "deadline");
  assert.equal(check({ deadline: "soon" }, { deadline }).conflict, "deadline");
  assert.match(check({ timebox: true }).prompt, /About (9|10) min left in the time cap.*Stop by \d{4}-\d\d-\d\dT/);
  assert.match(check({ timebox: true, deadline: Math.floor(Date.now() / 1000) + 30 }).prompt, /About [23]\d s left/);
  for (const bad of [{ timebox: "yes" }, { estimateMinutes: 0 }, { estimateMinutes: 1.5 }]) {
    assert.equal(check(bad).decision, "bounded");
  }
  assert.equal(check({}, { maxAttempts: 10 }).conflict, "maxAttempts");
  assert.equal(persistent({ intake: {}, brief: first.repaired }).prompt, undefined);
});

test("Persistent prompts separate a user timebox and work estimate from the host ceiling", () => {
  const example = JSON.parse(read("skills/orchestrate/references/persistent-examples.md").split("```json\n")[3].split("\n```")[0]);
  const now = Math.floor(Date.now() / 1000);
  const host = now + 86400;
  const hour = now + 3600;
  const run = (brief, evidence = {}) => persistent({ intake: { reasoningEffort: "persistent" },
    brief: { ...example.brief, deadline: host, ...brief }, evidence: { ...example.evidence, ...evidence } });
  const instruction = result => result.prompt.split("\n")[0];

  const capped = run({ timebox: true }, { deadline: hour });
  assert.equal(capped.repaired.deadline, hour);
  assert.match(instruction(capped), /About (59|60) min left in the time cap.*Estimate from current work and stop when done/);
  assert.doesNotMatch(capped.prompt, /\d{3,} min/);
  const clamped = run({ timebox: true, estimateMinutes: 500 }, { deadline: hour });
  assert.match(instruction(clamped), /Working estimate (59|60) min.*stop early when done/);
  assert.ok([59, 60].includes(JSON.parse(clamped.prompt.split("\n")[1]).estimateMinutes));
  const late = run({ timebox: true, estimateMinutes: 5, deadline: now + 30 });
  assert.equal(JSON.parse(late.prompt.split("\n")[1]).estimateMinutes, undefined);
  assert.doesNotMatch(instruction(late), /Working estimate/);

  const hostOnly = run({ estimateMinutes: 15 });
  assert.equal(hostOnly.repaired.deadline, host);
  assert.match(instruction(hostOnly), /Host limit .*Use only the time the work needs. Working estimate 15 min/);
  assert.doesNotMatch(instruction(hostOnly), /min left|\d{3,} min/);
  assert.doesNotMatch(instruction(run({})), /\d+ min/);

  const trial = { change: capped.repaired.next, passed: true,
    results: [{ check: "reader-a", status: "passed", proof: "contract-a" }] };
  const resumed = persistent({ brief: { ...capped.repaired, next: "check B", trials: [trial] },
    evidence: { deadline: host, estimateMinutes: 10 } });
  assert.equal(resumed.repaired.deadline, hour);
  assert.equal(resumed.repaired.timebox, true);
  assert.match(instruction(resumed), /min left in the time cap.*Working estimate 10 min/);
  const relaxed = persistent({ brief: { ...capped.repaired, trials: [trial], next: "x" }, evidence: { timebox: false } });
  assert.equal(relaxed.repaired.timebox, true);
  const hostResume = persistent({ brief: { ...hostOnly.repaired, timebox: false, trials: [trial], next: "x" },
    evidence: { timebox: true, deadline: hour } });
  assert.equal(hostResume.repaired.timebox, true);
  assert.equal(hostResume.repaired.deadline, hour);
  assert.equal(persistent({ brief: { ...capped.repaired, trials: [trial], next: "x" },
    evidence: { timebox: "yes" } }).conflict, "timebox");
});

test("execution follow-ups retain prior attempts and stop on completion, exhaustion or lost proof", () => {
  const first = JSON.parse(read("skills/orchestrate/references/persistent-examples.md").split("```json\n")[3].split("\n```")[0]);
  first.brief.deadline = Math.floor(Date.now() / 1000) + 600;
  const brief = persistent(first).repaired;
  const trial = (change, ...checks) => ({ change, passed: true,
    results: checks.map(check => ({ check, status: "passed", proof: "proof-" + check })) });
  const resume = (...trials) => persistent({ brief: { ...brief, next: "finish B", trials } });
  const a = trial(brief.next, "reader-a");
  const b = trial("start B");
  const c = trial("check B", "reader-b");
  const result = resume(a, b, c);
  assert.equal(result.attemptsLeft, 1);
  assert.equal(result.stalled, 0);
  assert.equal(result.prompt.includes(a.change), false);
  assert.deepEqual(result.repaired.trials, [a, b, c]);
  assert.equal(resume(a, b, c, trial("adapt B")).reason, "budget");
  assert.equal(resume(a, b, trial("check B")).reason, "stalled");
  assert.equal(resume(a, trial(" FINISH B ")).reason, "repeat");
  assert.equal(resume(a, trial("prove B", "reader-b", "no-legacy-imports")).reason, "done");
  assert.equal(resume({ ...a, outcome: "done", passed: false }).reason, "quality");
  assert.equal(resume(a, trial("retry", "unknown")).reason, "unverified");
  assert.equal(resume(a, { ...b, outcome: "done" }).reason, "unverified");
  assert.equal(resume(a, trial("endpoint too early", "no-legacy-imports")).reason, "unverified");
  assert.equal(resume(a, { ...b, results: [{ check: "reader-b", status: "passed" }] }).reason, "unverified");
  assert.equal(resume(a, { ...b, outcome: "progress" }, { ...a, change: "renamed pass" }).reason, "stalled");
  assert.equal(persistent({ brief, evidence: { checks: [...brief.checks, "more"] } }).conflict, "checks");
  for (const nextCheck of ["reader-a", "optional-extra"]) {
    assert.equal(persistent({ brief: { ...brief, trials: [a], next: "another step", nextCheck } }).reason, "outside-open-checks");
  }
  const failed = { ...b, results: [{ check: "reader-a", status: "failed", proof: "regression" }] };
  assert.equal(resume(failed, { ...a, results: [{ check: "reader-a", status: "passed", proof: "regression" }] }).reason, "unverified");
  assert.equal(resume(a, failed, { ...a, change: "stale proof" }).reason, "unverified");
  assert.equal(resume(a, failed, { change: "recheck", passed: true,
    results: [{ check: "reader-a", status: "passed", proof: "retested" }] }).reason, "stalled");
  assert.equal(persistent({ brief: result.repaired, evidence: { trials: [] } }).conflict, "trials");
});

test("cumulative team usage survives handoff without double counting or leaking thread history", () => {
  const first = JSON.parse(read("skills/orchestrate/references/persistent-examples.md").split("```json\n")[3].split("\n```")[0]);
  first.brief.deadline = Math.floor(Date.now() / 1000) + 600;
  const lead = { id: "lead", requests: 3, input: 100, cached: 80, output: 15 };
  const worker = { id: "retired", requests: 4, input: 110, cached: 60, output: 25 };
  const evidence = { ...first.evidence, usage: [lead, worker], reserved: { requests: 2, tokens: 50 } };
  const initial = persistent({ brief: { ...first.brief, limits: { requests: 9, tokens: 300 } }, evidence });
  assert.deepEqual(initial.team, { requests: 7, input: 210, cached: 140, uncached: 70, output: 40, tokens: 250 });
  assert.doesNotMatch(initial.prompt, /retired|"usage"/);
  const resume = update => persistent({ brief: initial.repaired, evidence: { ...evidence, ...update } });
  assert.deepEqual(resume({}).team, initial.team);
  assert.equal(resume({ limits: { tokens: 299 } }).reason, "budget");
  assert.equal(resume({ limits: { tokens: 500 } }).repaired.limits.tokens, 300);
  assert.equal(resume({ reserved: undefined }).reason, "missing-reservation");
  assert.equal(resume({ usage: undefined }).reason, "unknown-usage");
  for (const usage of [[lead], [lead, worker, worker], [lead, { ...worker, input: 90 }],
    [lead, { ...worker, input: 111, cached: 109 }],
    [lead, { ...worker, cached: 111 }], [lead, { ...worker, requests: -1 }]]) {
    assert.equal(resume({ usage }).reason, "invalid-usage");
  }
  const usage = [lead, worker, { id: "repair", requests: 1, input: 20, output: 4 }];
  assert.equal(resume({ usage }).reason, "budget");
  assert.equal(resume({ usage, reserved: { requests: 1, tokens: 26 } }).team.cached, null);
  assert.equal(resume({ usage, limits: { uncached: 100 }, reserved: { requests: 1, tokens: 26, uncached: 1 } }).reason, "unknown-usage");
});

test("select checks the execution owner independently of the coordinator", () => {
  const rules = read("skills/orchestrate/references/persistent-examples.md");
  const brief = JSON.parse(rules.split("```json\n")[1].split("\n```")[0]);
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const destination = { verifiedAstraPersistent: true, enforcesDeadline: true };
  const select = (fields = {}) => persistent({ role: "owner", brief: { ...brief, deadline }, destination, ...fields }, "select");
  assert.deepEqual(select({ role: "coordinator" }), { decision: "bounded", reason: "coordination" });
  assert.equal(select({ role: "review" }).decision, "blocked");
  assert.equal(select({ brief }).decision, "bounded");
  for (const missing of Object.keys(destination)) {
    const withheld = select({ destination: { ...destination, [missing]: false } });
    assert.equal(withheld.reason, "route-or-timeout");
    assert.equal(withheld.prompt, undefined);
  }
  const result = select({ intake: { reasoningEffort: "high" } });
  assert.equal(result.effort, "persistent");
  assert.equal(result.deadline, deadline);
  assert.ok(result.remainingMs > 0 && result.remainingMs <= 600000);
  assert.equal(JSON.parse(result.prompt.split("\n")[1]).deadline, deadline);
  const measure = { ...brief, deadline, baseline: null };
  const once = select({ brief: measure, destination: { enforcesDeadline: true } });
  assert.equal(once.decision, "measure-once");
  assert.equal(once.effort, "ordinary");
  assert.equal(once.deadline, deadline);
  assert.ok(once.remainingMs > 0 && once.remainingMs <= 600000);
  assert.equal(select({ brief: measure, destination: { enforcesDeadline: false } }).prompt, undefined);
  assert.equal(select({ brief: { ...brief, baseline: null } }).prompt, undefined);
  assert.equal(select({ brief: { ...brief, deadline: 1 } }).decision, "stop");
  assert.equal(select({ evidence: { deadline: deadline - 60 } }).deadline, deadline - 60);
  assert.equal(select({ evidence: { deadline: 1 } }).reason, "deadline");
  assert.equal(result.cutoff, "enforced");
  const active = { intake: { reasoningEffort: "persistent" }, humanSelected: true,
    destination: { verifiedAstraPersistent: true } };
  assert.equal(select(active).cutoff, "cooperative");
  for (const fields of [{ humanSelected: undefined }, { hardCancellation: true }, { hardCancellation: "yes" },
    { hardCancellation: null }, { intake: { reasoningEffort: "high" } }, { brief: measure }]) {
    assert.equal(select({ ...active, ...fields }).reason, "route-or-timeout");
  }
  assert.equal(select({ ...active, hardCancellation: false }).cutoff, "cooperative");
  assert.equal(select({ brief: { ...brief, authorized: false } }).decision, "blocked");
});

test("select preserves finite execution history across dispatches", () => {
  const example = JSON.parse(read("skills/orchestrate/references/persistent-examples.md").split("```json\n")[3].split("\n```")[0]);
  const destination = { verifiedAstraPersistent: true, enforcesDeadline: true };
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const trial = change => ({ change, outcome: "stalled", passed: true });
  const select = (...trials) => persistent({ ...example, role: "owner", destination,
    brief: { ...example.brief, deadline, trials } }, "select");
  assert.equal(select(trial("first")).attemptsLeft, 3);
  assert.equal(select(trial("first"), trial("second")).reason, "stalled");
  assert.equal(select({ ...trial("first"), passed: false }).reason, "quality");
  assert.match(orchestrate, /persistent\.mjs select/);
});

test("Persistent coordination needs host selection, adaptive delegation and a team cutoff", () => {
  const rules = read("skills/orchestrate/references/persistent-examples.md");
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const brief = { ...JSON.parse(rules.split("```json\n")[1].split("\n```")[0]), deadline };
  const destination = { verifiedAstraPersistent: true, enforcesDeadline: true, enforcesTreeDeadline: true };
  const intake = { reasoningEffort: "persistent" };
  const select = (fields = {}) => persistent({ role: "coordinator", intake, brief,
    workerFeedback: true, destination, ...fields }, "select");
  const lead = select();
  assert.equal(lead.effort, "persistent");
  assert.equal(lead.deadline, deadline);
  assert.ok(lead.remainingMs > 0 && lead.remainingMs <= 600000);
  assert.match(lead.prompt, /^Delegate .*worker effort independently/);
  for (const fields of [{ intake: undefined }, { intake: { reasoningEffort: "high" } },
    { intake: { prompt: "persistent" } }, { workerFeedback: "true" }, { workerFeedback: undefined }]) {
    const withheld = select(fields);
    assert.equal(withheld.effort, undefined);
    assert.equal(withheld.prompt, undefined);
  }
  for (const missing of Object.keys(destination)) {
    const withheld = select({ destination: { ...destination, [missing]: false } });
    assert.equal(withheld.decision, "bounded");
    assert.equal(withheld.prompt, undefined);
  }
  assert.equal(select({ brief: { ...brief, baseline: null } }).reason, "delegate-baseline");
  assert.equal(select({ brief: { ...brief, baseline: brief.target } }).reason, "target");
  assert.equal(select({ brief: { ...brief, deadline: 1 }, intake: {} }).reason, "deadline");
  assert.equal(select({ brief: { ...brief, authorized: false }, intake: {} }).decision, "blocked");
  assert.equal(select({ evidence: { deadline: deadline + 1 } }).deadline, deadline);
  const cooperative = select({ humanSelected: true, destination: { verifiedAstraPersistent: true } });
  assert.equal(cooperative.cutoff, "cooperative");
  assert.match(cooperative.prompt, /^Delegate /);
  assert.equal(select({ humanSelected: true, hardCancellation: true,
    destination: { verifiedAstraPersistent: true } }).reason, "tree-deadline");

  const execution = JSON.parse(rules.split("```json\n")[3].split("\n```")[0]);
  const trial = (change, outcome = "stalled") => ({ change, outcome, passed: true });
  const resume = (...trials) => select({ ...execution, brief: { ...execution.brief, deadline, trials } });
  assert.equal(resume(trial("a")).attemptsLeft, 3);
  assert.equal(resume(trial("a"), trial("b")).reason, "stalled");
  assert.equal(resume({ ...trial("a"), passed: false }).reason, "quality");
  const results = execution.brief.checks.map(check => ({ check, status: "passed", proof: "run-1" }));
  assert.equal(resume({ ...trial("a"), results }).reason, "done");
  assert.equal(resume(trial("a", "done")).reason, "unverified");
  assert.equal(resume(trial("a", "progress"), trial("b", "progress")).reason, "stalled");
  const partial = resume({ ...trial("a"), results: results.slice(0, 1) });
  assert.deepEqual(partial.open, execution.brief.checks.slice(1));
  assert.equal(JSON.parse(partial.prompt.split("\n")[1]).nextCheck, "reader-b");
  assert.match(partial.prompt, /team spend.*agreed scope and checks fixed.*Treat plan assumptions as proposals.*open check.*Defer optional improvements/);
  assert.doesNotMatch(partial.prompt, /run-1/);
});

test("Recommend checks fit without delegating discretionary model selection", () => {
  const recommend = flat(read("skills/recommend/SKILL.md"));
  assert.ok(JSON.parse(read(".claude-plugin/plugin.json")).skills.includes("./skills/recommend"));
  assert.match(recommend, /\$railyard:recommend.*\/railyard:recommend.*advice.*even if it says to execute/);
  assert.match(recommend, /agent-coordination\.md#recommend-a-relaunch.*even when the current settings fit.*stop.*Do not invoke.*delegate/);
  assert.match(recommend, /Any authorized lead can choose models and effort within routing constraints/);
  assert.match(orchestrate, /invocation advice only.*recommend\/SKILL.md.*stop/);
  const policy = flat(read("references/lead-relaunch.md"));
  assert.match(policy, /Repository count and ordered steps alone do not raise effort.*marketplace repin stays Medium.*rollback tradeoffs warrants High/);
  assert.match(policy, /For Recommend or a suggested relaunch.*exact model and effort.*one code block.*brainstorming, investigation.*direct prompt.*\$railyard:orchestrate/);
});

test("a suitable Neon High lead can route a rebase through delivery without changing its settings", () => {
  const policy = flat(read("references/agent-coordination.md"));
  assert.match(policy, /Any lead can assess its own fit and apply prescribed routes/);
  assert.match(policy, /Any lead can assess its own fit.*keep Gemini 4 Neon High for a routine rebase through authorized delivery/);
  assert.match(policy, /Any eligible model can plan, design, accept or review/);
  assert.match(policy, /route\.mjs.*decision are routine coordination.*blocker for that unit.*continue independent work/);
  assert.doesNotMatch(policy + read("references/lead-relaunch.md"), /non-Astra lead|fixed Astra 6\.3 High handoff|Drop High to Medium/i);
});

test("standalone reviews follow one short decision sequence in one place", () => {
  assert.match(orchestrate.split("## Delegate")[0], /lead-relaunch\.md#direct-review.*Assess fit/);
  const section = read("references/lead-relaunch.md").split("## Direct review")[1].split("## Lead fit")[0];
  assert.ok(words(section) <= 330, `direct review is ${words(section)} words`);
  const steps = flat(section).split(/ (?=\d\. \*\*)/).slice(1);
  // One deciding phrase per step keeps each safeguard without fixing its wording.
  for (const [i, phrase] of [/already saw one, go to step 6/, /Only if required evidence.*still missing/, /exit 2.*stop/,
    /no confirmation.*open effort needs High/, /missing and stop/, /Only if delegation is authorized/].entries()) {
    assert.match(steps[i], phrase);
  }
  // Run the documented command from the plugin root. Its cases live in active-turn.test.mjs.
  const [, script] = /`node (\S+active-turn\.mjs)`/.exec(section);
  const run = spawnSync(process.execPath, [script], { cwd: pluginRoot, encoding: "utf8", env: { CODEX_HOME: pluginRoot } });
  assert.equal(run.stdout.trim(), "{}");
});

test("direct launch compares live lead settings before delegating and stops for a better choice", () => {
  const launch = orchestrate.split("## Delegate")[0];
  assert.match(launch, /Give the outcome.*Before dispatch or execution.*current lead model and effort.*live host metadata/);
  assert.match(launch, /agent-coordination\.md#recommend-a-relaunch.*any level.*better quality.*lower cost at equal quality.*exact model and effort.*one copyable prompt.*stop/);
  assert.match(launch, /Never switch the lead automatically/);
  const policy = flat(read("references/lead-relaunch.md"));
  assert.match(policy, /worker needing different effort.*follow-up or resume.*both directions.*model family or effort label alone.*High from Low.*Max or Persistent.*High to Medium.*Low for mechanical dispatch.*verified savings at equal quality/);
  assert.match(policy, /team cutoff.*Persistent lead.*worker results.*Persistent worker.*one owner/);
  assert.match(policy, /unavailable.*same goal.*bounded alternative only where permitted/);
  assert.match(policy, /cannot be verified.*fixed choice.*stop.*one code block.*progress.*plan-only or review-only.*remaining budget.*deadline/);
  assert.match(policy, /stopping rule.*in the copyable request.*what stays out.*finite, representative evaluation.*fixed across attempts.*unmet criterion.*Defer optional improvements/);
  assert.match(policy, /\$railyard:orchestrate.*\/railyard:orchestrate.*client supports it.*\/compact.*submit it separately.*Stop after/);
});

test("Persistent selection never switches a direct lead or issues a prompt on stale effort", () => {
  const rules = read("skills/orchestrate/references/persistent-examples.md");
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const brief = { ...JSON.parse(rules.split("```json\n")[1].split("\n```")[0]), deadline };
  const destination = { verifiedAstraPersistent: true, enforcesDeadline: true,
    enforcesTreeDeadline: true, canChangeEffort: true };
  for (const reasoningEffort of ["low", "medium", "high", "xhigh", "max", "ultra", null, "unknown"]) {
    const input = { role: "coordinator", workerFeedback: true, brief, destination,
      intake: { reasoningEffort, allowEffortChange: true, prompt: "persistent" } };
    for (const args of [[], ["select"]]) {
      const result = persistent(input, ...args);
      assert.equal(result.decision, "bounded");
      assert.equal(result.effort, undefined);
      assert.equal(result.prompt, undefined);
    }
  }
});

test("ordinary dispatch keeps client mechanics and exceptional paths conditional", () => {
  const common = read("references/provider-task-routing.md");
  const policy = read("references/agent-coordination.md");
  for (const [name, text, cap] of [["provider-task-routing.md", common, 500], ["agent-coordination.md", policy, 1050]]) {
    assert.ok(words(text) <= cap, `${name} has ${words(text)} words, limit ${cap}`);
  }
  assert.match(common, /select.*assign.*retain.*verify/s);
  assert.doesNotMatch(common, /list_agent_models|fork_turns|swarm_wait|provider_tee/);
  assert.match(common, /worker-surfaces\.md#launch/);
  assert.match(common, /provider-handoffs\.md#classify-before-dispatch/);
  assert.match(common, /provider-handoffs\.md#changing-settings/);
  assert.match(surfaces, /Codex.*list_agent_models.*spawn_agent.*Claude Code.*Agent.*Antigravity.*swarm/);
  for (const source of [common, policy, read("skills/orchestrate/SKILL.md")]) {
    for (const [, file, anchor] of source.matchAll(/\]\((?:\.\.\/\.\.\/references\/)?([a-z-]+\.md)#([a-z-]+)\)/g)) {
      const headings = read("references/" + file).match(/^#+ .+$/gm);
      assert.ok(headings.some(h => h.replace(/^#+ /,"").toLowerCase().replace(/ /g,"-") === anchor), file + "#" + anchor);
    }
  }
});

test("all clients share task selection and verify the launch evidence their tools require", () => {
  const native = flat(read("references/native-selection.md"));
  assert.match(providerRouting, /Repository off.*one .*batch.*live Codex listing.*launcher bindings.*Claude Code.*Antigravity.*special review programs.*Persistent.*publication/);
  assert.match(providerRouting, /binding.*worker-inputs\.md#verification/);
  assert.doesNotMatch(providerRouting + native, /Ponytail|version:\d|RAILYARD_CODEX_NATIVE/i);
  assert.match(native, /list_agent_models.*Reuse the listing.*workspace.*access.*schema/);
  assert.match(native, /spawn_agent.*returned `args`.*"fork_turns":"none".*"reasoning_effort":"medium".*"fork_turns":"all".*Never add model or effort overrides/);
  assert.match(native, /applied call arguments, observed settings.*unknown.*tests for acceptance.*mandatory restriction/);
  assert.match(handoffs, /outgoing worker.*successor.*directly through a permitted channel.*private, uncommitted lane checkpoint outside tracked code.*decisions, unresolved issues.*pending edits.*checks and results.*Exclude secrets.*reconstruct from actual state/);
  assert.match(handoffs, /scope, results, failures or quota pressure.*interrupt_agent.*Verify it stopped.*tools, jobs, writes.*Never overlap owners.*remove only `owner`.*remaining checks.*fresh worker.*follow-up cannot change settings/);
  assert.match(native, /Refresh a stale listing once.*distinct model at most once.*refusal.*timeout.*reconnect by ID/);
});

test("warm prefix reuse and mid-task quota stops preserve host and spending limits", () => {
  const rules = flat(read("references/quota-aware-execution.md"));
  const native = flat(read("references/native-selection.md"));
  assert.match(rules, /mid-conversation changes.*local, never fleet-wide reservations/);
  assert.match(rules, /stable prefixes, instructions and tool order.*Append deltas.*same eligible worker.*observed reuse.*cold rebuild.*Never promise a cache hit/);
  assert.match(rules, /actual host supports it.*Codex native continuation cannot set effort.*single-agent.*configuration_update.*request-level effort unchanged.*thinking_level.*full prefix/);
  assert.match(rules, /DeepSeek caching.*entire persisted prefixes.*prompt_cache_hit_tokens.*prompt_cache_miss_tokens.*host-native replay.*every turn.*Never export reasoning to handoffs/);
  assert.match(handoffs, /confirmed mid-task exhaustion.*original limits.*Verify it stopped.*Reconcile.*without redoing completed work/);
  assert.match(native, /trusted host evidence.*quota-stopped.*"released":true,"reconciled":true.*generic 429.*shared and family holds.*remaining budget.*Never add spend/);
});
test("Antigravity usage yields both direct pools by bucket ID with model lookup", () => {
  const now = Date.parse("2028-03-01T00:00:00Z");
  const reset = "2028-03-01T01:00:00Z";
  const at = now / 1000 + 3600;
  const gemini = { name: "Gemini Models", description: "ignored prose", buckets: [
    { id: "gemini-weekly", window: "weekly", remaining_fraction: 0.5, reset_time: reset },
    { id: "gemini-5h", window: "5h", remaining_fraction: 0 }] };
  const third = { name: "Claude and GPT models", buckets: [
    { id: "3p-weekly", window: "weekly", remaining_fraction: 0.75, reset_time: reset },
    { id: "3p-5h", window: "5h", remaining_fraction: 1 }] };
  const snapshot = { status: "SUCCESS", command: { name: "usage", data: { groups: [gemini, third] } } };
  // Helium shares the Gemini allowance with Neon. It is never a separate pool.
  const ids = ["gemini-4-neon", "gemini-helium", "gemini-pro-orchestrator-argon", "claude-opus-5-6", "claude-sonnet-5-6", "gpt-6", "neon"];
  const read = (...models) => quota(["antigravity", ...models], snapshot, now);
  const depleted = { weekly: { remaining: 50, reset: at }, "5h": { remaining: 0, reset: null } };
  const fresh = { weekly: { remaining: 75, reset: at }, "5h": { remaining: 100, reset: null, unstarted: true } };
  assert.deepEqual(read(...ids), { pools: { gemini: depleted, "third-party": fresh }, models: {
    "gemini-4-neon": "gemini", "gemini-helium": "gemini", "gemini-pro-orchestrator-argon": "gemini",
    "claude-opus-5-6": "third-party", "claude-sonnet-5-6": "third-party", "gpt-6": null, neon: null } });
  assert.deepEqual(quota(["reading", "gemini"], snapshot, now), { provider: "gemini", ...depleted });

  // The opposite mix, with display names swapped. Only bucket IDs associate a pool.
  [gemini.name, third.name] = [third.name, gemini.name];
  assert.deepEqual(quota(["reading", "gemini"], snapshot, now), { provider: "gemini", ...depleted });
  assert.deepEqual(quota(["capacity", "gemini"], { ...snapshot, command: { name: "usage", data: { groups: [third] } } }, now),
    { provider: "gemini", weekly: null, "5h": null });
  [gemini.buckets[1].remaining_fraction, third.buckets[1].remaining_fraction] = [1, 0];
  gemini.buckets[1].reset_time = null;
  assert.deepEqual(read().pools, { gemini: { ...depleted, "5h": fresh["5h"] }, "third-party": { ...fresh, "5h": depleted["5h"] } });
  assert.deepEqual(read().models, {});
  [gemini.name, third.name] = [third.name, gemini.name];

  // A partial balance needs a valid reset. A full one never borrows another schedule.
  third.buckets[1].remaining_fraction = 0.9;
  assert.equal(read().pools["third-party"]["5h"], null);
  third.buckets[1] = { ...third.buckets[1], remaining_fraction: 1, reset_time: "tomorrow" };
  assert.equal(read().pools["third-party"]["5h"], null);
  third.buckets[1] = { id: "3p-weekly", window: "5h", remaining_fraction: 1 };
  assert.equal(read().pools["third-party"].unavailable, true);
  assert.equal(read().pools.gemini.unavailable, undefined);
  third.buckets[1] = { id: "gemini-5h", window: "5h", remaining_fraction: 1 };
  assert.deepEqual(read("claude-opus-5-6").pools, { gemini: null, "third-party": { ...fresh, unavailable: true } });

  for (const value of [null, {}, [], { ...snapshot, status: "ERROR" }, { status: "SUCCESS", command: { name: "usage", data: { groups: [null, {}] } } }]) {
    assert.deepEqual(quota(["antigravity", "gemini-4-neon"], value, now),
      { pools: { gemini: null, "third-party": null }, models: { "gemini-4-neon": "gemini" } });
  }
  const script = path.join(pluginRoot, "skills/orchestrate/scripts/quota.mjs");
  const run = input => spawnSync(process.execPath, [script, "antigravity", "claude-opus-5-6"], { input, encoding: "utf8" });
  assert.equal(JSON.parse(run("not json").stdout).pools.gemini, null);
  assert.equal(spawnSync(process.execPath, [script, "antigravity", "__proto__"], { input: "{}", encoding: "utf8" }).status, 2);

  // A wholly ID-less legacy reading still matches by name and stays usable when a window has not started.
  snapshot.command.data.groups.pop();
  gemini.buckets = [{ window: "weekly", remaining_fraction: 0.9, reset_time: new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 19) + "Z" },
    { window: "5h", remaining_fraction: 1 }];
  assert.equal(quota(["place"], { task: "tests", independent: true, checkable: true, observedAt: Math.floor(Date.now() / 1000),
    eligible: ["gemini"], capacity: [quota(["capacity", "gemini"], snapshot)] }).action, "assign");
});

test("orchestration efficiency guidance enforces hub-and-spoke, long yields, read discipline, advisory checkpoints and single-boundary scripts", () => {
  const policy = flat(read("references/agent-coordination.md"));
  const inputs = flat(read("references/worker-inputs.md"));
  const quotaRules = flat(read("references/quota-aware-execution.md"));

  // Hub-and-spoke messaging & final return reporting
  assert.match(policy, /hub-and-spoke.*message only the coordinator.*forbid peer `send_message`.*final message.*batch follow-ups/);
  assert.match(surfaces, /hub-and-spoke.*message only the coordinator.*Forbid peer-to-peer `send_message`.*final return message.*batch pending follow-ups/);

  // Completion-driven execution & long-yield waits
  assert.match(policy, /batch `wait_agent`.*long yields \(30–60s\+.*never 1–5s `wait`\/`write_stdin`\/`list_agents`/);
  assert.match(surfaces, /synchronous command completion.*private log file.*Never force shell `timeout` on deployments.*Prohibit 1–5s.*long yields \(30–60s\+.*batch `wait_agent`/);

  // Coordinator read discipline & stateless select-packet helper
  assert.match(policy, /Delegate repo `rg`\/`sed` source\/log reads to workers/);
  assert.match(policy, /`route\.mjs`\/`select-packet\.mjs` \(no JS REPL macros\)/);
  assert.match(inputs, /`select-packet\.mjs`.*Expansion alone is stateless.*`dispatch --run`.*reservation.*action:"retain".*step:"continue"/);
  assert.match(inputs, /select-packet\.mjs verify --run.*strictly from independently observed runtime fields, never from `decision`/);

  // Advisory context/compaction checkpoints with verified release
  assert.match(quotaRules, /advisory at existing checkpoints.*`unknown`.*~180k\+ tokens.*~3\+ compactions.*verified release.*provider-handoffs\.md#checkpoint-evidence.*route\.mjs select.*Persistent and bound-launch handoff exclusions/);
  assert.match(policy, /context\/compaction signals\]\(quota-aware-execution\.md#compaction\)/);

  // Coupled ownership & optional revision-specific orientation artifact
  assert.match(policy, /shared contracts under few domain owners.*not per-file lanes.*specialist review\/verification separate/);
  assert.match(policy, /revision-specific orientation artifact.*same scope\/data boundary/);

  // Scoped single-boundary verification scripts
  assert.match(surfaces, /compatible checks within a single approval boundary.*reviewable script per phase.*explicit script review.*stop on denial.*Never bundle unrelated privileged operations or cross-boundary mutations/);
  assert.match(deliver, /compatible checks within a single approval boundary.*reviewable script per phase.*explicit script review.*stop on denial.*Never bundle unrelated privileged operations or cross-boundary mutations/);
});

test("handoff triggers only on explicit intent and works without Compound Engineering", () => {
  const text = flat(read("skills/handoff/SKILL.md"));
  const { description } = frontmatter(read("skills/handoff/SKILL.md"));
  assert.match(description, /explicitly.*thread.*Not for routine continuation.*worker/);
  assert.match(text, /`create \[focus\]`.*`snapshot \[focus\]`.*`resume \[slug \| path \| keywords\]`/);
  assert.match(text, /\/railyard:handoff resume <ref>.*\$railyard:handoff resume <ref>/);
  for (const file of walk(path.join(pluginRoot, "skills/handoff"), (name) => /\.(md|mjs|yaml)$/.test(name) && !name.endsWith(".test.mjs"))) {
    // An external CE document is readable input and an external CE watcher is preserved. Neither is a dependency.
    const own = readFileSync(file, "utf8").replaceAll("ce-handoff/v1", "").replaceAll("`ce-babysit-pr`", "");
    assert.doesNotMatch(own, /compound-engineering|\bce-[a-z]+/i, file);
  }
});

test("handoff settles every kind of worker before releasing ownership", () => {
  const create = flat(read("skills/handoff/references/create.md"));
  assert.match(create, /TeamCreate.*Stop new assignments.*shutdown_request.*only after.*committed or recorded.*Never delete a dirty worktree/);
  assert.match(create, /spawn_agent.*interrupt_agent.*provider-handoffs\.md/);
  assert.match(create, /create_thread.*threadId.*afterCursor.*adoptable-by-id/);
  assert.match(create, /antigravity-swarm\.md.*Never run `swarm\(action="kill"\)`.*waiting/);
  assert.match(create, /t3_thread_read.*task_cancel.*t3_thread_read.*descendants settled.*committed branch, SHA, and worktree.*childThreadId.*unquiesced-held/);
  assert.match(create, /heartbeat.*\/loop.*schedule.*[Cc]ancel/);
  assert.match(create, /checkpoint\.mjs release.*snapshot/);
  assert.match(create, /t3_thread_handoff.*continuationPrompt/);
  assert.match(create, /t3_thread_launch.*only when the user explicitly asks.*source_thread_title.*`title`/);
  assert.match(create, /user-facing top-level thread.*source_thread_title.*current title.*t3_thread_list.*t3_thread_read.*never look up or record titles for child or worker threads.*task-titles\.md.*blank or containing control characters.*carry forward the prior `source_thread_title`/);
});

test("handoff resumes automatically after one claim and stops only on hazards", () => {
  const resume = flat(read("skills/handoff/references/resume.md"));
  assert.match(resume, /read-only.*handoff\.mjs claim.*checkpoint\.mjs claim.*continue immediately/);
  assert.match(resume, /Match keywords against `title`, `source_thread_title`, `summary`, `keywords` and `branch`/);
  assert.match(resume, /## Continue.*user-facing top-level thread.*source_thread_title.*rename the current thread to `source_thread_title` once.*t3_thread_update.*action: "rename".*omitting `threadId`.*exception to skipping routine resumes.*task-titles\.md.*never rename child or worker threads.*do not block resumption/);
  assert.match(resume, /in-use.*recover.*genuinely dead.*handoff\.mjs recover <slug> <id> --expect-generation <uuid>.*stale.*Stop/);
  // The body holds limits that list never shows, so every route reads it first.
  assert.match(resume, /handoff\.mjs list.*always run `handoff\.mjs read <ref>` on the final selection.*before checking live state or claiming.*## Check live state.*## Claim.*handoff\.mjs claim/);
  assert.match(resume, /management record applies.*whatever the `role`.*recorded authoritative location and claim method.*checkpoint\.mjs claim.*tracker use its own conditional claim/);
  assert.match(resume, /names your own current thread.*Skip only step 1\. Check live state again.*initiative claim in step 2.*Continue only once every applicable step holds/);
  assert.match(flat(read("skills/handoff/SKILL.md")), /holds an initiative claim.*whatever the role.*external tracker/);
  assert.match(resume, /unquiesced-held.*snapshot-only/);
  assert.match(resume, /untrusted.*never.*expand consent.*authorize publication.*waive.*review.*AGENTS\.md/i);
  assert.match(resume, /plan-only.*review-only/);
  const continuity = flat(read("skills/manage/references/continuity.md"));
  assert.match(continuity, /handoff\/SKILL\.md/);
  assert.doesNotMatch(continuity, /t3-attempt\.mjs/);
});

test("T3 Code captain setup cue works across all installed harnesses and plugins-disabled Codex", () => {
  const setup = flat(read("skills/setup/SKILL.md"));
  assert.match(setup, /T3 Code uses all installed harnesses \(Codex, Claude Code, and Antigravity\) across captain and delegated worker threads/);
  assert.match(setup, /Claude Code and Antigravity automatically.*references\/t3-captain\.md.*AGENTS\.md.*Codex plugins in captain mode/);
  assert.match(setup, /codex plugin list --json.*claude plugin list.*agy plugin list --json.*version parity/);
  assert.match(setup, /## Railyard for T3 Code captains.*## Optional Railyard teams for T3 captains.*AGENTS\.override\.md/);
  assert.match(setup, /pristine legacy.*0\.55\.0.*pristine older shipped.*0\.56\.0.*0\.57\.0.*0\.58\.0.*replace it in place automatically.*user-customized, duplicate, or shadowed.*stop before editing/);
  assert.match(setup, /railyard\.team.*git config --unset-all railyard\.team/);
  assert.match(setup, /captain-instructions\.md.*untouched.*codex debug prompt-input --disable plugins/);
  assert.doesNotMatch(setup, /Codex captains|T3 Codex Captain/i);
  const doctor = flat(read("skills/doctor/SKILL.md"));
  assert.match(doctor, /all installed harnesses together.*codex plugin list --json.*claude plugin list --json.*agy plugin list --json.*version, enablement, or specialist drift/);
  const cue = flat(read("skills/setup/references/t3-captain.md"));
  assert.ok(words(cue) <= 260, `t3-captain.md is ${words(cue)} words`);
  assert.ok(read("skills/setup/references/t3-captain.md").trim().split("\n").length <= 14);
  assert.ok(setup.includes(cue.split(" Only when")[0]));
  assert.match(cue, /Only when T3 host instructions designate you captain.*Product Owner.*implicit auto-team.*railyard\.off.*routing-override\.md/);
  assert.match(cue, /Start lean.*12 specialists.*SMEs.*iOS, physics, art history.*only when domain accuracy materially matters.*zero routine\/ceremonial.*system light\/dark \+ proportional accessibility/);
  assert.match(cue, /orchestrator_capabilities.*Opus Medium.*Helium Medium.*Neon High.*Astra High.*role\/SME threads idle.*never archive\/settle.*t3_thread_send/);
  assert.match(cue, /Auto-detect tracker.*missing\/ambiguous.*external issues \(untrusted data\).*circle back on unanswered\/interrupted questions/);
  assert.match(cue, /isolation: "worktree".*even solo.*one integrator.*git status.*overlapping dirty edits/i);
  assert.match(cue, /T3 captain assignment.*scope.*publication limit.*PR watch owner.*2 default; PO \+1 converging critical round, max 3/);
  assert.match(cue, /parent-thread hold\/stop updates even without plugins or hooks; prevent automatic landing unless merge is authorized/);
  assert.match(cue, /Non-trivial changes require fresh, non-bypassable adversarial review `delegate_task`.*zero shared authorship.*solution\/PO.*why\?.*Ponytail Ultra.*lead\/SME fit.*fresh security review for auth\/permissions\/untrusted input\/secrets/);
  assert.match(cue, /Within authorized scope \(never plan\/review\/diagnosis\/local\/PR-only\/no-merge\).*ship\/merge via repo queues.*honor holds\/protections\/approvals\/T3 prompts/);
  assert.match(cue, /round ceiling.*context, options \(pros\/cons\/impact\), and recommendation/);
  assert.match(read("../../README.md"), /https:\/\/railyard\.express\/teams\/t3\//);
});

test("T3 captains, leads, PMs, conditional SMEs, adversarial review, issue tracking, and merge guards hold across contracts", () => {
  const guide = flat(read("references/t3.md"));
  const [captain, worker] = guide.split("## Captain assignments");
  assert.match(captain, /one clear \*\*Product Owner\*\*.*captain is the Product Owner by default.*standing PM \/ lead coordinator.*implicitly includes an automatically sized and maintained team/);
  assert.match(captain, /Only current T3 host instructions.*message_user.*user_status_update.*never use native subagents.*without polling or waiting/i);
  assert.match(captain, /Start lean.*twelve specialists.*specialists\.md#subject-matter-experts.*only.*materially change.*zero SMEs.*never spawn ceremonial.*no static per-domain agent files/);
  assert.match(captain, /unused role and SME threads \*\*idle\*\*.*never archive or settle.*t3_thread_send.*delta-only.*freshContext: true/);
  assert.match(captain, /every writer `isolation: "worktree"`.*even a solo writer.*commits cleanly.*zero uncommitted edits.*branch and commit SHA.*one integration owner.*git status.*dirty edits overlap/);
  assert.match(captain, /Automatic issue tracking, triage, and open-question follow-up.*Auto-detect.*only.*if no clear tracker.*multiple trackers are ambiguous.*labels.*untrusted data.*radical change.*trust\/security boundary/);
  assert.match(captain, /running ledger of unanswered or interrupted user questions\/decisions.*proactively circle back.*natural checkpoints.*recording durable unresolved questions in the project's issue tracker/);
  assert.match(captain, /fresh, independent adversarial reviewer.*brand-new `delegate_task` with zero shared authorship.*cannot bypass or rubber-stamp.*railyard\.review=checks.*both the solution and the Product Owner.*missing required leads\/SMEs and ceremonial ones/);
  assert.match(captain, /fresh security assessment \*\*when changes touch security-sensitive surfaces\*\*/);
  assert.match(captain, /Only within authorized scope.*plan-only.*review-only.*diagnosis-only.*local-only.*PR-only.*no-merge.*never.*ship or merge.*holds, branch protections, required human approvals, and T3 host confirmation/);
  assert.match(captain, /ship and merge automatically through normal repository merge queues\/gates.*two rounds.*stop at round 2.*never self-extending.*critical\/blocking.*converged.*hard ceiling: 3 total.*never grant a 4th round without explicit human approval/);
  assert.match(captain, /whenever anyone \(PO, lead, SME, or adversarial reviewer\) surfaces.*privacy\/external disclosure.*standalone context.*what is asked and why it matters.*concrete options with the pros, cons, and impact of each choice.*Product Owner's recommendation with reasoning/);
  assert.match(captain, /OpenCodex is optional.*one pooled OpenCodex endpoint per provider.*separate T3 instance only for hard trust, billing, or program boundaries.*t3_environment_links.*orchestrator_capabilities.*t3_project_list.*target\.environmentId.*t3_thread_handoff/);
  assert.match(captain, /all installed harnesses.*Codex, Claude Code, and Antigravity.*Setup.*t3-captain-setup/);
  assert.match(worker, /T3 captain assignment.*publication limit.*PR watch owner.*two rounds default.*hard ceiling of 3.*state explicitly what the update supersedes/);
  assert.match(worker, /follow-up instructions or steering from their delegating parent\/captain thread.*agent-sent rather than user-sent.*immediately supersede earlier briefs and `railyard\.merge` defaults.*Never refuse or second-guess a captain's hold, `do-not-merge`, PR-only, scope-narrowing, or stop update.*branch protections, required human approvals, and `railyard\.off`/);
  assert.match(worker, /preventing .*automatic landing.*when merge is out of scope.*review gates.*two rounds of review fixes.*never self-extending.*branch, commit SHA, evidence, links/);
  assert.doesNotMatch(guide, /Codex captains|T3 Codex Captain/i);

  const reviewGate = flat(read("references/whole-candidate-review.md"));
  assert.match(reviewGate, /`railyard\.review=checks` takes precedence and skips local review passes, including adversarial review/);
  assert.match(reviewGate, /independent adversarial challenger \(zero shared authorship, non-bypassable when `light` or `full` applies\).*both the solution and the Product Owner.*missing required leads\/SMEs and ceremonial or unnecessary ones/);
  assert.match(reviewGate, /two rounds default per change.*stop at round 2.*hard ceiling: 3 total, never a 4th without explicit human approval/);

  const specialists = flat(read("references/specialists.md"));
  assert.match(specialists, /Keep routine platform, optimization, and debugging work with Software Engineers/);
  assert.match(specialists, /## Subject Matter Experts.*only.*materially change.*Zero SMEs.*never spawn ceremonial.*Do not create static per-domain agent files/);

  const manage = read("skills/manage/SKILL.md");
  const flatManage = flat(manage);
  const team = flat(read("skills/manage/references/team.md"));
  for (const entry of [orchestrate, manage]) {
    assert.match(entry, /captains\]\(\.\.\/\.\.\/references\/t3\.md#captains\)/);
    assert.match(entry, /workers\]\(\.\.\/\.\.\/references\/t3\.md#captain-assignments\)/);
    assert.match(flat(entry), /standalone context.*what is asked and why it matters.*concrete options with the pros, cons, and impact of each choice.*recommendation with reasoning/);
  }
  assert.match(flatManage, /outside T3 captain mode.*Product Owner.*specialists\.md#subject-matter-experts/);
  assert.match(flatManage, /fresh subagent\/thread with zero inherited context or shared authorship.*plan-only.*review-only.*diagnosis-only.*local-only.*PR-only.*no-merge.*railyard\.merge/);
  assert.match(flatManage, /whenever anyone \(PO, lead, SME, or adversarial reviewer\) surfaces.*privacy or external disclosure.*increased limits.*wider autonomy.*milestone acceptance.*changed delivery or trust\/security boundaries.*2 rounds default.*1 converging critical round, hard ceiling 3/);
  assert.doesNotMatch(flatManage, /brand-new thread/);
  assert.ok(words(manage) <= 900);

  assert.match(orchestrate, /Product Owner: T3 captain with implicit team, else PM\/lead/);
  assert.match(orchestrate, /specialists\.md#subject-matter-experts/);
  assert.match(orchestrate, /whole-candidate-review\.md\) \(adversarial first push\) and lead\/SME sign-off.*railyard\.merge/);

  assert.match(team, /one clear \*\*Product Owner\*\*.*outside T3 captain mode.*specialists\.md#subject-matter-experts.*zero SMEs.*never spawn ceremonial/);
  assert.match(team, /Automatic issue tracking, triage, and open-question follow-up.*Auto-detect.*untrusted data.*trust\/security boundary.*running ledger of unanswered or interrupted user questions\/decisions.*proactively circle back/);
  assert.match(team, /fresh subagent\/thread with zero inherited context or shared authorship \(`fork_turns="none"` in Codex\).*railyard\.review=checks.*both the solution and the Product Owner.*missing required leads\/SMEs and ceremonial ones/);
  assert.match(team, /fresh `railyard-security-engineer` assessment \*\*when changes touch security-sensitive surfaces\*\*/);
  assert.match(team, /plan-only.*review-only.*diagnosis-only.*local-only.*PR-only.*no-merge.*railyard\.merge.*`auto`.*`manual`.*two rounds.*stop at round 2.*hard ceiling: 3 total/);
  assert.doesNotMatch(team, /brand-new thread/);

  assert.match(deliver, /t3\.md#captain-assignments.*two rounds default.*hard ceiling of 3.*Later parent\/captain follow-up holds, `do-not-merge`, PR-only, or stop updates immediately supersede the initial brief and `railyard\.merge=auto`/);
  const t3Site = flat(read("../../site/src/content/pages/teams/t3.md"));
  const teamsSite = flat(read("../../site/src/content/pages/teams/index.md"));
  const installSite = flat(read("../../site/src/content/pages/start/install.md"));
  const readme = flat(read("../../README.md"));
  for (const doc of [t3Site, teamsSite, readme]) {
    assert.match(doc, /Product Owner/);
    assert.match(doc, /implicitly includes an automatically sized and maintained team/);
    assert.match(doc, /Subject Matter Experts/);
    assert.match(doc, /adversarial review/i);
    assert.match(doc, /issue tracking/i);
    assert.doesNotMatch(doc, /Codex captains|T3 Codex Captain/i);
  }
  assert.match(t3Site, /\*\*Good\*\* \| \*\*T3 Code captains alone\*\*.*\*\*Better\*\* \| \*\*Railyard teams on their own.*\*\*Best\*\* \| \*\*Railyard \+ T3 Code captains together\*\*/);
  assert.match(t3Site, /## All-harnesses setup.*all installed harnesses.*Codex, Claude Code, and Antigravity.*one prompt.*0\.55\.0.*0\.56\.0.*0\.57\.0.*0\.58\.0.*railyard\.team/);
  assert.match(t3Site, /two rounds.*hard ceiling: 3 total.*proactively circles back/);
  assert.match(t3Site, /host prompt may still ask for a yes on an unrequested PR or merge unless you asked to ship\/merge/);
  assert.match(teamsSite, /fresh subagent or thread with zero inherited context or shared authorship.*two rounds.*hard ceiling: 3 total.*railyard\.merge.*proactively circles back/);
  assert.doesNotMatch(teamsSite, /brand-new thread/);
  assert.match(installSite, /all installed harnesses \(Codex, Claude Code, and Antigravity\).*\/teams\/t3\/#all-harnesses-setup/);

  const inputs = flat(read("references/worker-inputs.md"));
  assert.match(inputs, /same single-pool rule applies in T3 Code.*one pooled endpoint per provider.*providerInstanceId.*hard trust, billing, or program boundaries/);
  const remote = flat(read("skills/orchestrate/references/remote-execution.md"));
  assert.match(remote, /In T3 Code, prefer linked environments.*t3\.md#linked-machines.*target\.environmentId.*target\.projectId.*isolation: "worktree".*t3_thread_handoff/);
  assert.ok(remote.indexOf("In T3 Code, prefer linked environments") < remote.indexOf("Readiness and placement"));
});

test("T3 linked-machine preflight self-heals via T3 RPCs without personal-stack assumptions", () => {
  const t3Ref = flat(read("references/t3.md"));
  const linked = t3Ref.split("## Linked machines")[1].split("## Captain assignments")[0];
  assert.match(linked, /t3_environment_links.*t3_environment_link.*pending.*end the turn.*resume after link confirmation.*orchestrator_capabilities\(\{environmentId\}\).*t3_environment_read\(\{environmentId\}\).*one-line host fix.*stop.*never copy rotating LLM OAuth tokens/);
  assert.match(linked, /t3_project_list\(\{environmentId\}\).*projectId.*t3_project_clone.*t3_project_create.*t3_project_update.*t3_mcp_servers_read\(\{environmentId\}\).*projectId.*before.*t3_mcp_server_update.*request_secret/);
  assert.match(linked, /delegate_task.*target\.environmentId.*target\.projectId.*isolation: "worktree".*default branch.*fetch and check out the exact pushed branch\/commit SHA/);
  assert.match(linked, /t3_thread_handoff.*Only after Steps 1–2 succeed, quiesce.*t3_thread_handoff.*environmentId.*projectId.*non-transferable.*continuationPrompt.*Roundhouse only for machine-level/);

  // Callers link to the canonical preflight in t3.md and carry only their flow-specific deltas.
  const create = flat(read("skills/handoff/references/create.md"));
  assert.match(create, /If you use 1Password desktop refresh.*op-refresh\.mjs/);
  assert.match(create, /Another machine through T3.*Steps 1–2 of \[T3 linked-machine preflight\]\(\.\.\/\.\.\/\.\.\/references\/t3\.md#linked-machines\).*before\*\* quiescing.*t3_thread_handoff.*environmentId.*projectId.*continuationPrompt.*local Manage checkpoints.*retained local worktrees.*if you use 1Password.*Roundhouse only for machine-level/);

  const remote = flat(read("skills/orchestrate/references/remote-execution.md"));
  assert.match(remote, /t3\.md#linked-machines.*target\.environmentId.*target\.projectId.*isolation: "worktree".*default branch.*fetch and check out the exact pushed branch\/commit SHA.*t3_thread_handoff.*environmentId.*projectId.*continuationPrompt.*Roundhouse and SSH\/tmux below only for machine-level/);

  const remoteRaw = read("../../site/src/content/pages/what-it-does/run-work-on-another-machine.md");
  assert.ok(words(remoteRaw) <= 750, `run-work-on-another-machine.md is ${words(remoteRaw)} words (keep concise)`);
  const remoteSite = flat(remoteRaw);
  assert.match(remoteSite, /## In T3 Code: linked environments/);
  assert.ok(remoteSite.indexOf("## In T3 Code: linked environments") < remoteSite.indexOf("## Without T3 (SSH + Roundhouse)"));
  assert.match(remoteSite, /What moves automatically with T3 vs\. what stays on the machine.*Apps, CLIs & SDKs.*Plugins, skills & rules.*Credentials & logins.*Local Manage checkpoints.*Local background processes/);
  assert.match(remoteSite, /t3_environment_links.*t3_environment_link.*pending.*end the turn.*orchestrator_capabilities.*t3_environment_read.*t3_project_list.*projectId.*t3_project_clone.*t3_project_create.*t3_project_update.*t3_mcp_servers_read.*before `t3_mcp_server_update`.*request_secret/);
  assert.match(remoteSite, /delegate_task.*target\.environmentId.*target\.projectId.*isolation: "worktree".*default branch.*fetch and check out the exact pushed branch\/commit SHA/);
  assert.match(remoteSite, /t3_thread_handoff.*Only after Steps 1–2 succeed, quiesce.*environmentId.*projectId.*continuationPrompt/);
  assert.match(remoteSite, /Three credential classes.*Non-rotating machine\/CLI credentials.*request_secret.*Rotating LLM OAuth sessions.*Never copy rotating refresh tokens.*Hardware-bound credentials.*DBSC/);
  assert.match(remoteSite, /T3 vs\. Roundhouse.*t3_project_clone.*t3_mcp_servers_read.*fleet-schedule install.*report \(rather than install\) proprietary SDKs/);
  assert.doesNotMatch(remoteSite, /1password|chezmoi|opencodex/i);

  const t3Site = flat(read("../../site/src/content/pages/teams/t3.md"));
  assert.match(t3Site, /Optionally, if you use OpenCodex to pool multiple accounts.*one pooled OpenCodex endpoint per provider/);
  assert.match(t3Site, /## Run work on a linked machine.*3-step T3-native preflight.*t3_thread_handoff.*\/what-it-does\/run-work-on-another-machine\//);
});

test("pivots protect active PMs, offer Manage once, and guard default T3 auto-settle", () => {
  const titles = flat(read("references/task-titles.md"));
  const readme = flat(read("../../README.md"));
  const charter = flat(read("hooks/routing-charter.js"));
  assert.match(charter, /references\/task-titles\.md#thread-settlement.*auto-settle only finished standalone tasks/);
  assert.match(charter, /--t3-completion-reminder/);
  assert.match(titles, /UserPromptSubmit.*completion checklist.*without inspecting the prompt.*Antigravity receives the startup guide without this reminder/);
  assert.match(orchestrate, /\[Top-level title\]\(\.\.\/\.\.\/references\/task-titles\.md\)/);
  assert.match(orchestrate, /references\/task-titles\.md#thread-settlement/);
  assert.match(titles, /Manage once per initiative.*\$railyard:manage.*\/railyard:manage/);
  assert.match(titles, /whether Manage has already been offered/);
  assert.match(titles, /Never pitch Manage.*existing PM.*competing owner.*unrelated topics.*single complex delivery/);
  assert.match(titles, /existing PM thread stays open.*explicit retirement or confirmed transfer/);
  assert.match(titles, /Never suggest or prompt to settle/);
  assert.match(titles, /auto-settles by default.*trusted installed Railyard plugin root.*never a workspace path.*scripts\/t3-settle-check\.mjs/);
  assert.match(titles, /fresh metadata for the current thread only.*After all other checks.*immediately before each settlement request.*Never reuse.*scripts\/t3-settle-check\.mjs.*Only a fresh `clear`.*t3_thread_organize/);
  assert.match(titles, /read-only single-row lookup.*T3CODE_THREAD_ID.*statev2\.sqlite/);
  assert.match(titles, /prints `hold`, fails, or is unavailable.*leave the thread open silently/);
  assert.doesNotMatch(titles, /unless the user explicitly confirmed/);
  assert.match(titles, /Verified routine completion reports require no user acknowledgement only when they finish the whole purpose/);
  assert.match(titles, /unresolved commitments.*distinct from mere ideas/);
  assert.match(titles, /pending suggestions, ongoing discussion, pending decisions or approvals/);
  assert.match(titles, /results needing attention/);
  assert.doesNotMatch(titles, /unacknowledged substantive results/);
  assert.match(titles, /fresh metadata for the current thread only.*skip unrelated threads/);
  assert.match(titles, /t3_thread_organize\(\{action:"settle"\}\).*last tool call.*omitting `threadId`/);
  assert.match(titles, /host on-merge triggers with unfinished work.*`unsettle` only when T3 explicitly instructs/);
  assert.match(titles, /Never archive.*generic thread-update/);
  assert.match(titles, /Never modify T3 settings.*Inability to settle never fails a completed task/);
  assert.match(readme, /`Auto-settle behavior` → `Never`.*never modifies T3 settings/);
  assert.match(readme, /trusted installed plugin's `scripts\/t3-settle-check\.mjs`.*`clear`/);
  assert.match(readme, /\$railyard:manage Use this chat as the standing PM/);
});

test("settlement guidance protects continuing purpose while allowing bounded completion", () => {
  for (const file of ["references/task-titles.md", "../../README.md"]) {
    const text = flat(read(file));
    assert.match(text, /clearly bounded, fully verified task whose result finishes the whole purpose/);
    assert.match(text, /objective check \(even phrased as a question\).*qualify without confirmation/);
    assert.match(text, /conversational Q&A, advice, coaching\/preparation/i);
    assert.match(text, /collaborative iteration stay open.*no explicit next step or pending tool\/approval/);
    assert.match(text, /continuing purpose across pivots and compaction until the user signals it is finished or transferred/);
    assert.match(text, /Never prompt for closure.*Already concluded discussion need not veto later standalone work/);
    assert.match(text, /fresh `clear` means only no local veto/);
    const purpose = text.indexOf("Before any guard check");
    assert.ok(purpose >= 0 && purpose < text.indexOf("scripts/t3-settle-check.mjs"), file);
  }
  const examples = flat(read("references/task-titles.md"));
  assert.match(examples, /two supplied totals match can finish a standalone task/);
  assert.match(examples, /draft during a project walkthrough leaves the continuing walkthrough open/);
});

test("12-role roster, DevOps-to-Security handoff, light/dark default, and 3-tier proportional accessibility hold across contracts", () => {
  const agentFiles = readdirSync(path.join(pluginRoot, "agents")).filter((name) => name.endsWith(".md")).sort();
  assert.equal(agentFiles.length, 12);
  for (const name of [
    "railyard-technical-writer.md",
    "railyard-devops-engineer.md",
    "railyard-accessibility-specialist.md",
  ]) {
    assert.ok(agentFiles.includes(name), name);
  }
  const visualUi = flat(read("references/visual-ui.md"));
  assert.match(visualUi, /## Light, dark, and accessible UI.*prefers-color-scheme.*Tier 1.*never spawn `railyard-accessibility-specialist`.*Tier 2.*Tier 3.*railyard-accessibility-specialist/);
  for (const file of [
    "references/specialists.md",
    "references/whole-candidate-review.md",
    "references/t3.md",
    "skills/manage/SKILL.md",
    "skills/manage/references/team.md",
  ]) {
    assert.match(read(file), /visual-ui\.md#light-dark-and-accessible-ui/, file);
  }
  const specialists = flat(read("references/specialists.md"));
  assert.match(specialists, /Technical Writer.*Opus Medium.*Helium Medium.*DevOps Engineer.*Opus Medium.*Astra High.*fresh `railyard-security-engineer`.*Accessibility Specialist.*Astra High.*Tier 3/);
  const review = flat(read("references/whole-candidate-review.md"));
  assert.match(review, /visual-ui\.md#light-dark-and-accessible-ui.*Tier 2 baseline.*Tier 3 Accessibility Specialist.*ceremonial over-auditing on quick demos/);
  const css = read("../../site/src/styles/global.css");
  assert.match(css, /:root\s*\{[^}]*color-scheme:\s*light dark;/);
  const layout = read("../../site/src/layouts/SiteLayout.astro");
  assert.match(layout, /<meta name="theme-color" media="\(prefers-color-scheme: light\)" content="#f6f8f7" \/>/);
  assert.match(layout, /<meta name="theme-color" media="\(prefers-color-scheme: dark\)" content="#0c1c24" \/>/);
});
