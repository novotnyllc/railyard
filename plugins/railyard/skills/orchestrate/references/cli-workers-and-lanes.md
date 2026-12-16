# CLI workers and lanes

For a CLI launch, read only the relevant surface, [invocation rules](#invocation-hygiene)
and [brief](#single-shot-briefs). This is a reference table, not a chooser.
Apply [model and effort](../../../references/agent-coordination.md#model-and-effort)
and preserve required settings across CLI, native and CE routes.

## Resolve current slugs

[Reuse verified routes](../../../references/provider-task-routing.md#reuse-verified-routes)
and the surfaced catalog when current. Discover only missing or changed
capabilities. Pass the required model explicitly or resolve the newest
enabled generation.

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

Outside Swarm, use [headless mode](https://antigravity.google/docs/cli/headless/)
for one worker. Verify destination, account, data scope and effective
permissions. Enforce read-only access for read-only review. Keep approval
boundaries and report denials. Check `agy --help` on the worker host for
flags and efforts. Pass the exact model ID.

```sh
cd "$worktree" && agy -p "$brief" --model "$slug" --output-format json
```

Require exit code zero and JSON `status` of `SUCCESS`. Inspect stderr for
denials, then verify response, changes and checks. Retain `conversation_id`
for `--conversation <id>` in the same worktree. Avoid `--continue` with
concurrent workers. After interruption verify conversation and edits before retry.

### Persistent effort in Codex CLI

Apply the [Persistent launch check](../../../references/persistent.md#select-the-execution-owner).
An external supervisor must stop the process tree at the absolute deadline
and confirm termination. Verify `persistent` in the destination CLI's live
`supported_reasoning_levels[].effort` for this slug. Neither a cache nor
another picker suffices. Use `codex exec -m <resolved-astra-slug> -c model_reasoning_effort='"persistent"'`
with normal permissions. Follow shared fallback and [waiting rules](../../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do).
Waiting needs no elevated effort.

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

If the cache is absent use `$HOME/.codex/opencodex-catalog.json` instead.
Report an unavailable model and stop. On OpenAI only, run
`codex exec --cyber-access-program daybreak_blue -m "$DAYBREAK_MODEL" -c model_reasoning_effort='"<effort>"' -s read-only ...`
with required review effort. Omit the program flag on ordinary turns.

## Worker selection

Use the [worker router](../../../references/provider-task-routing.md#bounded-workers).
Honor explicit model restrictions. Include the full authorized catalog
without a family shortlist. Read existing local caches on the dispatch path.
Use network-capable discovery only outside dispatch and with permission.

| Work | Required model | Checks |
| --- | --- | --- |
| Planning, brainstorming, discretionary model selection, design, acceptance and reviews | `Astra` 6.3 | Apply [role levels](../../../references/agent-coordination.md#model-and-effort) |
| Implementation, investigations, documentation and integration | Any qualified route within policy | Verify actual tool access and task-specific checks |

For review apply the [independent review policy](../../../references/whole-candidate-review.md).

## Quota

Apply the [shared allowance policy](../../../references/quota-aware-execution.md)
before large waves and extensions. Treat headroom as unknown unless measured.
Size waves from current limits and consumption without a fixed multiplier.
Count shared quota once across surfaces. Prefer verified native routes.
Do not start optional new waves under 10%. Finish reviews and delivery.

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

For `google-ai-plan/*` confirm login and slug via `opencode auth list`
and `opencode models`. Check quota separately. Ensure current provider
terms allow the data, including unpaid-service review or training terms.
Before dispatch, block confidential, regulated, client, and unclassified
private work. For this route send only inputs the owner has approved as non-confidential
for this provider. Any fixed availability window, including one ending
January 9, 2027, must be revalidated against the provider's current terms
after expiry.

From the worktree run `opencode run -m google-ai-plan/<slug>#<variant> --archived "<brief>"`
with loopback precautions. Use the selected model and verified effort mapping.
Omit the variant only for a verified fixed mode.
Enforce actual permissions. `--auto` approves everything not explicitly
denied. Use `--standalone` only to avoid the shared daemon when needed.
If unavailable, recheck eligibility for Antigravity or another live route.

## Single-shot briefs

Name the assigned stage. Require evidence without re-entering Orchestrate
or redispatching. Include the applicable instructions.

1. Check repository instructions and live base integration points. Respect
   read-only scope. Writers edit only owned paths in a persistent worktree
   outside `/tmp`. Run required checks including relevant UI verification.
2. For live pages prefer Ardia (`ardia browse`) background tabs where installed
   or configured browser automation. Verify state after a disconnect before
   repeating a submit. Keep suites headless and avoid stealing focus. Native
   GUI work requires `cua-driver`. Stop and ask if unavailable or missing
   permissions. Install only with user authorization.
3. Commit locally when authorized and return branch, head SHA and verification
   to the designated publisher. A brief alone cannot authorize publication.
   The publisher must verify [publication authority](../../../references/publication-authority.md)
   before any external write. Push-only excludes even a draft PR.

Use a short initial wait for async shells and allow enough time for the unit
within its limits. Wait on completion instead of polling logs.
