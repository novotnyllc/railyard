# CLI workers and lanes

Load this reference only when a coordinator launches a worker or reviewer by
shelling out to `agy -p`, `claude -p`, `codex exec`, `opencode run`, or a local `ocx`
proxy. This is a reference table, not a chooser. Apply
[model and effort](../../../references/agent-coordination.md#model-and-effort)
before dispatch. Preserve required models across CLI, native and CE routes.

## Resolve current slugs

Use current slugs from the destination and pass them explicitly. Follow
[route reuse](../../../references/provider-task-routing.md#reuse-verified-routes).
Use the surfaced catalog when current. Consult the table for missing or
changed capabilities. Use the exact required model when specified, otherwise
the newest enabled generation. Do not silently downgrade.

| Surface | Discovery |
| --- | --- |
| Antigravity CLI | `agy models` for the exact model ID, including any effort suffix. Check headroom with `agy usage --json`. |
| Antigravity Swarm | `swarm(action="models", all=True)` |
| Codex CLI | `codex debug models` where supported, otherwise `~/.codex/models_cache.json` |
| `ocx` | `ocx models live` first, then `ocx models list` or `~/.codex/opencodex-catalog.json` |
| OpenCode | `opencode auth list` and `opencode models` for live `provider/model` slugs |
| Claude Code | `claude auth status` for login and account; the slug comes from the harness's model list |

Pass `-m <slug>` to `codex exec`, `--model <slug>` to `claude -p`, and
`-m <provider/model>[#<variant>]` to `opencode run`.

### Antigravity CLI

Use [headless mode](https://antigravity.google/docs/cli/headless/) for a
single worker outside the Swarm board. Verify the destination, account, data
scope, and effective permissions before dispatch. For read-only review, use
a route that enforces read-only access. Keep existing approval boundaries
and report denied actions. Check `agy --help` on the worker host for flags
and supported efforts. Pass the selected model ID unchanged.

Run from the assigned worktree with the bounded brief and resolved slug:

```sh
cd "$worktree" && agy -p "$brief" --model "$slug" --output-format json
```

Wait for the process. Require exit code zero and JSON `status` of `SUCCESS`,
then inspect stderr for denied tools even on success. Verify the response,
changes and checks against the brief. Retain
`conversation_id` for follow-up with `--conversation <id>` in the same
worktree. Avoid `--continue` with concurrent workers. After an interruption,
check conversation state and local changes before retrying.

### Persistent effort in Codex CLI

Check that the destination CLI advertises `persistent` for the selected
slug in `supported_reasoning_levels[].effort`. A different tool's picker or
a cached catalog cannot qualify the CLI route. When the work and route
qualify, pass `-m <resolved-astra-slug> -c model_reasoning_effort='"persistent"'`
to `codex exec` with the assignment's usual permissions. Apply the shared
effort policy for required or optional modes the route lacks. Keep the
[completion and waiting](../../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do)
contract. A wrapper waiting on the worker needs no elevated effort.

### Daybreak Blue

Do not use the deprecated `gpt-daybreak-blue-latest` alias, including with
`--cyber-access-program daybreak_blue`. Resolve the model at run time:

```bash
DAYBREAK_MODEL=$(jq -r '
  .models
  | map(select(
      .slug == "gpt-6.3-astra" and .visibility == "list"
      and ((.available_access_programs.cyber // []) | index("daybreak_blue"))
      and .available_access_programs.daybreak_availability == "available"
      and ((.slug | test("daybreak")) | not)
    ))
  | sort_by(.opencodex_native_source_priority // .priority // 9999)
  | .[0].slug // error("no available Daybreak Blue model")
' ~/.codex/models_cache.json)
```

A model without `daybreak_availability: "available"` does not qualify. Use
`~/.codex/opencodex-catalog.json` when `models_cache.json` is absent. When jq
exits nonzero with `no available Daybreak Blue model`, stop the pass and report it; never fall back to
the alias. Run it as `codex exec --cyber-access-program daybreak_blue -m
"$DAYBREAK_MODEL" -c model_reasoning_effort='"<effort>"' -s read-only ...`
with the required review effort on the OpenAI provider only, and omit the
access-program flag on ordinary turns.

## Family strengths

Use these family choices and quota alternatives only when the model is open.
Apply [bounded worker preferences and transport checks](../../../references/provider-task-routing.md#bounded-workers)
before selecting another provider. Preserve any Astra-only restriction.

| Work | First choice | Alternatives and checks |
| --- | --- | --- |
| Planning, brainstorming, model selection and reviews | `Astra` 6.3 | Follow [model and effort](../../../references/agent-coordination.md#model-and-effort) even under quota pressure |
| Core product, full-stack, architecture, debugging, tests and integration | `Astra` | `Neon` high for parallel implementation, `GLM` for bounded coding and tests |
| Frontend UI, design systems, accessibility and polish | `Astra` | `Opus` for visual implementation. Verify desktop and mobile rendering |
| Compilers, build transforms, strict systems | `Astra` | Verify compiler and runtime behavior |
| Defensive security, auth and secret-boundary audits | `Astra` 6.3 | Resolve eligibility separately. Use Daybreak plugin workflows for full scans where installed |
| Technical writing and documentation | `Astra` | `Fable` for editorial work |
| Mechanical rebases, lockfiles and file moves | Direct tools or eligible encrypted NEAR work | Escalate semantic conflicts to the implementation owner |
| Reverse engineering and protocol recovery | `Astra` with `Mythos` | Keep the investigator's behavior-only spec separate from the fresh builder |
| Parametric CAD | `Astra` for constraints and scripting | `Neon` for a second calculation or `Opus` for form and ergonomics |

Use the [independent review policy](../../../references/whole-candidate-review.md)
for reviewer selection.

## Quota

Check headroom before a large wave: `ocx status`, `ocx provider quota
--refresh`, `ocx account list`, `claude auth status` (identity only, not
remaining quota), and `swarm(action="models", all=True)`. Treat any lane's
headroom as unknown unless measured. Size each wave from current limits and consumption,
without a fixed multiplier. Count shared quota once across surfaces.
Recheck before extending long runs or adding parallel workers. Prefer a verified native route to adding another harness.

| Remaining | Policy |
| --- | --- |
| 30% or more | Prefer Astra for substantive assignments, including eligible persistent work |
| 10% to below 30% | Reserve capacity for critical work and review. Defer speculative work and use other authorized lanes with verified headroom |
| Under 10% | Start no new waves; finish in-flight reviews, settle threads, and drain the merge queue |

A `401` from a local `ocx` endpoint usually means a pooled account needs
reauthentication; check `ocx account list` before asking the user to log in
to Codex again.

## Invocation hygiene

- **Codex.** Use `codex exec` for every local Codex worker and review, not the
  `codex review` subcommand. A read-only review is
  `codex exec -s read-only -m <slug> -c model_reasoning_effort='"<effort>"'
  -C <worktree> "<review prompt naming the base and scope>"`, with the
  required review effort. The hosted
  `@codex review` PR comment is a separate GitHub reviewer.
- **Claude.** Do not set `ANTHROPIC_API_KEY` for `claude -p`; prefix
  `env -u ANTHROPIC_API_KEY` when the shell exports one, so print mode uses
  the signed-in subscription.
- **Login shell.** From a non-interactive tool shell, run agent CLIs through a
  login shell (`zsh -lc '...'` or `bash -lc '...'`) so user `PATH` shims load.
- **Loopback.** `opencode run`, `ocx`, and `codex exec` through `ocx` talk to
  `127.0.0.1`. Append loopback to `NO_PROXY` first:
  `NO_PROXY="${NO_PROXY:+$NO_PROXY,}127.0.0.1,localhost"`. Only if a sandbox
  proxy still rejects loopback (for example `Direct IP access is not
  allowed`) and direct provider access is permitted, scope
  `env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy
  NO_PROXY=127.0.0.1,localhost` to that one command. Apply the same rule to
  `claude -p` when `ANTHROPIC_BASE_URL` points at local `ocx`.

## OpenCode subscription-plan lane

OpenCode can serve the Gemini families through a subscription plan provider
such as `google-ai-plan/*`. Use it only while all of these hold:

1. `opencode auth list` and `opencode models` show the provider and slugs on
   this run. Local login alone does not show remaining quota.
2. The provider's terms permit the data. Consumer or pilot subscription plans
   can carry unpaid-service terms that allow provider review or training use.
   Before dispatch, block confidential, regulated, client, and unclassified
   private work, and send only inputs the owner has approved as
   non-confidential for that provider. Local authentication does not
   authorize sending private code.
3. The lane's availability window has not lapsed. A plan offered for a fixed
   period, such as through January 9, 2027, is revalidated against the
   provider's current terms after that date before further use.

Run from inside the worktree with an explicit model and variant, and
`--archived` so scripted runs stay out of interactive session lists:

```bash
cd <worktree> && NO_PROXY="${NO_PROXY:+$NO_PROXY,}127.0.0.1,localhost" \
  opencode run -m google-ai-plan/<neon-slug>#high --archived "<brief>"
```

Omit `#<variant>` only when the provider exposes none. Make OpenCode's
effective permissions match the assignment on every run: `--auto` approves
every permission not explicitly denied, and brief prose does not enforce
read-only review. Add `--standalone` only when the shared `opencode service`
daemon must be avoided. If the provider disappears from `opencode models`,
route the work to Antigravity or another live lane.

## Single-shot briefs

Give the CLI worker one brief that names its assigned stage. Instruct it
to execute that stage and return evidence without re-entering Orchestrate
or redispatching the same assignment. Include these instructions:

1. Read the repository instructions and the live base-branch integration
   points first.
2. For a writing assignment, edit only owned paths in its persistent
   worktree outside `/tmp`. Keep read-only assignments read-only.
3. Run the required checks, including UI verification where relevant. For
   live or signed-in pages, use Ardia (`ardia browse`) background tabs where
   installed, or the user's configured browser automation. If the browser
   connection drops mid-action, check whether a state-changing click or
   submit took effect before retrying anywhere else. Keep automated
   multi-engine suites headless and never open focus-stealing headed windows
   on the user's desktop. Use `cua-driver` for native GUI automation; if it
   is missing or lacks OS permissions, stop and ask rather than falling back
   to ad-hoc scripts, and install it only with the user's authorization.
4. For implementation, commit locally when authorized and return branch,
   head SHA and verification to the designated publisher. A brief alone
   cannot authorize publication. The publisher must verify
   [publication authority](../../../references/publication-authority.md)
   before any external write. Push-only excludes even a draft PR.

When launching through an async shell, give the call a short initial wait and
a completion timeout long enough for the unit, then wait on its completion
rather than polling its log.
