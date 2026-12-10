# CLI workers and lanes

Load this reference only when a coordinator launches a worker or reviewer by
shelling out to `claude -p`, `codex exec`, `opencode run`, or a local `ocx`
proxy. Native subagents and CE-selected engines do not need it: CE resolves
the engine and model for its own stages, and native work uses the harness
defaults and explicit user settings.

This is a reference table, not a chooser. The brief, the user, or CE names
the model family; this page covers how to invoke it correctly.

## Resolve current slugs

Resolve live slugs at the start of a run and pass them explicitly, so a local
config default never decides the model. Use the latest generation in each
family; do not fall back to a superseded one.

| Surface | Discovery |
| --- | --- |
| Antigravity Swarm | `swarm(action="models", all=True)` |
| `ocx` / Codex CLI | `ocx models live`, `ocx models list`, or `~/.codex/models_cache.json` (fallback `~/.codex/opencodex-catalog.json`) |
| OpenCode | `opencode auth list` and `opencode models` for live `provider/model` slugs |
| Claude Code | `claude auth status` for login and account; the slug comes from the harness's model list |

Pass `-m <slug>` to `codex exec`, `--model <slug>` to `claude -p`, and
`-m <provider/model>[#<variant>]` to `opencode run`.

### Daybreak Blue

Do not use the deprecated `gpt-daybreak-blue-latest` alias, including with
`--cyber-access-program daybreak_blue`. Resolve the model at run time:

```bash
DAYBREAK_MODEL=$(jq -r '
  .models
  | map(select(
      .visibility == "list"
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
with the configured effort on the OpenAI provider only, and omit the
access-program flag on ordinary turns.

## Family strengths

| Work | Families that fit | Notes |
| --- | --- | --- |
| Core product, full-stack, architecture, hard debugging | Gemini `Neon` (high); `Carbon` for the hardest long-horizon reasoning | `Carbon` is the deepest and slowest tier, `Neon` the coding and coordination workhorse, `Hydrogen` the fast execution tier |
| Frontend UI, design systems, accessibility, visual polish | `Opus` (high); `Sonnet` for small tweaks | Verify Desktop and Mobile rendering |
| Compilers, build transforms, strict systems, adversarial review | `Astra` (high, or `xhigh` for deep hunts) | Pair with a UX partner for open-ended product or visual direction |
| Defensive security, auth and secret-boundary audits | `Mythos` (high) with Daybreak Blue | Use Daybreak security plugin workflows for full scans where installed |
| Technical writing and documentation | `Fable` | Pair a code-strong family for any interactive code path |
| Mechanical plumbing: rebases, lockfiles, CI scripts, file moves | `Sol` (high) or `Hydrogen` (medium) | Not for feature design, UI craft, or reverse engineering |
| Reverse engineering and protocol recovery | `Astra` with `Mythos`; `Neon` or `Carbon` for multi-artifact synthesis | Clean-room rebuilds keep the investigator's behavior-only spec separate from the fresh builder |
| Parametric CAD | `Neon` or `Astra` for constraints and scripting, `Opus` for form and ergonomics | Provisional; calibrate on real projects |

Review across families: work built by one family gets its independent review
from another, for example `Astra` reviewing a Claude build or `Opus` or
`Neon` critiquing a Codex-built interface.

## Quota

Check headroom before a large wave: `ocx status`, `ocx provider quota
--refresh`, `ocx account list`, `claude auth status` (identity only, not
remaining quota), and `swarm(action="models", all=True)`. Treat any lane's
headroom as unknown unless measured. Spread Claude work across the lanes that
are live: Claude inside Antigravity, direct `claude -p`, and `ocx`-pooled
`anthropic/<slug>` through `codex exec`.

| Remaining | Policy |
| --- | --- |
| 100–30% | Full strength table, balanced across live lanes |
| 30–10% | Keep strong families on core engineering, UI, security, and review; run thin wrappers that shell out to lanes with verified headroom; pause speculative work |
| Under 10% | Start no new waves; finish in-flight reviews, settle threads, and drain the merge queue |

A `401` from a local `ocx` endpoint usually means a pooled account needs
reauthentication; check `ocx account list` before asking the user to log in
to Codex again.

## Invocation hygiene

- **Codex.** Use `codex exec` for every local Codex worker and review, not the
  `codex review` subcommand. A read-only review is
  `codex exec -s read-only -m <slug> -c model_reasoning_effort='"<effort>"'
  -C <worktree> "<review prompt naming the base and scope>"`, with the
  configured review effort. The hosted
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

A CLI worker gets the orchestrate brief in one prompt and instructions to:

1. Read the repository instructions and the live base-branch integration
   points first.
2. Edit only owned paths in its persistent worktree outside `/tmp`.
3. Run the required checks, including UI verification where relevant. For
   live or signed-in pages, use Ardia (`ardia browse`) background tabs where
   installed, or the user's configured browser automation. If the browser
   connection drops mid-action, check whether a state-changing click or
   submit took effect before retrying anywhere else. Keep automated
   multi-engine suites headless and never open focus-stealing headed windows
   on the user's desktop. Use `cua-driver` for native GUI automation; if it
   is missing or lacks OS permissions, stop and ask rather than falling back
   to ad-hoc scripts, and install it only with the user's authorization.
4. Commit locally and return branch, head SHA, and verification. Push or open
   a PR only when the brief delegates publication; then create the PR as a
   draft and follow [merge queues](../../../references/merge-queues.md) when
   the repository configures one.

When launching through an async shell, give the call a short initial wait and
a completion timeout long enough for the unit, then wait on its completion
rather than polling its log.
