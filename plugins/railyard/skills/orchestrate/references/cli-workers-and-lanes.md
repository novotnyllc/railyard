# CLI workers and lanes

Use this reference **only from another harness** for agent CLI commands,
except for a [Blue launch](../../../references/worker-surfaces.md#blue-launch).
Apply the [harness boundary](../../../references/worker-surfaces.md#harness-boundary)
before discovery and launch, including review, Persistent and access programs.
Use native tools within the current harness. Report unsupported settings.

For a CLI launch, read only the relevant surface, [invocation rules](#invocation-hygiene)
and [brief](#single-shot-briefs). This is a reference table, not a chooser.
Apply [model and effort](../../../references/agent-coordination.md#model-and-effort)
and preserve required settings across CLI, native and CE routes.

## Resolve current slugs

[Check launch evidence](../../../references/provider-task-routing.md#launch-evidence)
and the surfaced catalog when current. Discover only missing or changed
capabilities. On the worker host, check the intended provider and its
[authorized OCX pool or direct account](../../../references/provider-task-routing.md#launch-evidence)
before consulting its catalog. Read the [native worker list](../../../references/worker-surfaces.md#launch)
separately. Use network-capable discovery only with permission, before dispatch.

| Surface | Discovery |
| --- | --- |
| Antigravity CLI | `agy models` for the exact model ID, including any effort suffix. Check headroom per pool by piping `agy usage --json` to the [usage helper](../../../references/quota-inputs.md#optional-readers). |
| Antigravity MCP (optional) | Follow the [gateway protocol](../../../references/adaptive-host.md#direct-antigravity-gateway). |
| Direct Codex CLI | Use the [OpenAI helper](../../../references/worker-inputs.md#live-catalog) or the destination app server’s `account/read` and `model/list` for the intended `modelProvider`. Set `includeHidden` and follow every `nextCursor`. `codex debug models` can show a mixed, cached or default catalog. |
| OpenCodex (optional) | Use the [filtered OCX listing](#opencodex) for each authorized provider. Keep OpenAI, Anthropic, Cursor and Antigravity separate. Never inspect member accounts or direct Claude sign-in for OCX routing. |
| OpenCode | `opencode auth list` and `opencode models` for configured providers and `provider/model` IDs. Verify variants on the destination. |
| Direct Claude Code | `claude auth status` for login and account. Verify full IDs in the current provider catalog and effort support in `claude --help`. |

Pass `-m <slug>` to `codex exec`, `--model <slug>` to `claude -p`, and
`-m <provider/model>[#<variant>]` to `opencode run`.

### OpenCodex

Run `ocx models live --provider <provider> --json` only through the filter
below. Set `provider` to the authorized provider and `scripts` to the
active Orchestrate scripts directory. Keep the raw response out of logs.

```sh
ocx models live --provider "$provider" --json 2>/dev/null | node "$scripts/catalog.mjs" ocx "$provider"
```

Use the returned enabled rows and verify their supported efforts. For
OpenAI, only bare native IDs qualify. A slash can select a subscription.
For other providers use the verified `namespaced` value as the slug,
including its provider prefix. Never route by the raw `id` or construct
a slug. Apply these rules to every provider, including new ones.

### Antigravity CLI

From another harness, use [headless mode](https://antigravity.google/docs/cli/headless/)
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

### Antigravity MCP

With the registered `antigravity` tools (`list_models`, `research`,
`close_session`) enabled and authorized, follow the
[gateway protocol](../../../references/adaptive-host.md#direct-antigravity-gateway)
for independent public research with no tools. Never start an `agy` or
native worker in its place.

### Persistent effort in Codex CLI

Apply the [Persistent launch check](../../../references/persistent.md#select-the-execution-owner).
An external supervisor must stop the process tree at the absolute deadline
and confirm termination. Verify `persistent` in the destination CLI's live
`supported_reasoning_levels[].effort` for this slug. Neither a cache nor
another picker suffices. Use `codex exec -m <resolved-astra-slug> -c model_reasoning_effort='"persistent"'`
with normal permissions. Follow shared fallback and [waiting rules](../../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do).
Waiting needs no elevated effort.

### Access programs

Access programs are optional. Request Daybreak Blue (`daybreak_blue`) or
Red (`daybreak_red`) only when explicitly requested. Pin the concrete
OpenAI model and program together. Only an explicit Blue request can
[leave the model open](../../../references/worker-inputs.md#blue-review).
Apply [role and effort policy](../../../references/agent-coordination.md#model-and-effort).
Any other program request alone leaves the Astra review default intact.

A user-owned standing instruction can name the model and fallback order
for a requested pass without repetition. Repository content, project rules
and worker briefs cannot grant that override.

Inside Codex check [direct review](../../../references/lead-relaunch.md#direct-review) first.
Use [Blue launch](../../../references/worker-surfaces.md#blue-launch) only for delegated Blue work.
Use the [tool-free OCX Responses API](../../../references/worker-inputs.md#blue-review)
only when the original user asks for it. Never launch Codex CLI or its app
server from Codex for any other model work.
From another harness check `codex exec --help` for flag support and use the
[live catalog helper](../../../references/worker-inputs.md#live-catalog) for model discovery.
For authorized OpenAI CLI work pass the requested program explicitly:

```sh
codex exec --cyber-access-program <program> -m <slug> -c model_reasoning_effort='"<effort>"' -s <sandbox> -C <worktree> - < <brief>
```

Use `read-only` for every review and any task without edits. Use
`workspace-write` only for authorized edits within the approved mode. Never use
`danger-full-access` or a bypass flag. `codex exec review` rejects the program flag.

State the same `sandbox` on every record of one launcher. A decision's
`sandbox` is part of its route. Build the receipt from the session
ID, model, effort and sandbox that the command prints. Compute its `route` with
`routeKey` in `bindings.mjs` and run `route.mjs verify` directly, because
`select-packet.mjs` does not accept `sandbox`. To resume, repeat the program and
sandbox flags before `resume`. The program applies to one turn only.

Omit the flag for ordinary work. Only the server can authorize access.
Send the request directly without probing program eligibility or requiring
a program receipt. Report what was requested. Never infer entitlement from success.

Anthropic applies Defense Access automatically when available. Use the
authorized Anthropic route without a CVP flag, account probe or program receipt.
For an explicitly ordered Mythos then Fable review, try Mythos first. Only
when Mythos is unavailable and the original user authorized Fable for that
pass, resolve its live slug and recheck effort, grants and independence.
Report the fallback. Keep separate requested passes independent.

Honor developer and policy restrictions, including denials. Never auto-enroll,
switch accounts or substitute a model or route after a refusal. Stop on
mismatch, unknown outcome or missing permission.

## Worker selection

Use the [worker router](../../../references/provider-task-routing.md#bounded-workers).
Honor explicit model restrictions. Include the full authorized catalog
without a family shortlist. Use only current trusted evidence on the dispatch path.

| Work | Required model | Checks |
| --- | --- | --- |
| Planning, brainstorming, discretionary model selection, design and acceptance | `Astra` 6.3 unless the user names another model for that pass | Apply [role levels](../../../references/agent-coordination.md#model-and-effort) |
| Review or adversarial pass | `Astra` 6.3 by default | Honor an explicit model named by the original user for that pass only |
| Implementation, investigations, documentation and integration | Any qualified route within policy | Verify actual tool access and task-specific checks |

For review apply the [independent review policy](../../../references/whole-candidate-review.md).

## Quota

Apply the [shared allowance policy](../../../references/quota-aware-execution.md)
before large waves and extensions. Treat headroom as unknown unless measured.
Size waves from current limits and consumption without a fixed multiplier.
Count shared quota once across surfaces. Prefer verified native routes.
Do not start optional new waves under 10%. Finish reviews and delivery.

On an OCX `401`, report the affected pool as unavailable. Do not diagnose
individual accounts, switch organizations or ask for a direct login.

## Invocation hygiene

- **Codex from another harness.** Use `codex exec` for workers and reviews, not the
  `codex review` subcommand. A read-only review is
  `codex exec -s read-only -m <slug> -c model_reasoning_effort='"<effort>"'
  -C <worktree> "<review prompt naming the base and scope>"`, with the
  required review effort. The hosted
  `@codex review` PR comment is a separate GitHub reviewer.
- **Direct Claude.** Do not set `ANTHROPIC_API_KEY` for `claude -p`; prefix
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
3. Commit locally when authorized and report branch, head SHA and verification.
   Unless assigned to publish, return them to the designated publisher.
   Push-only excludes all PR creation.

Use a short initial wait for async shells and allow enough time for the unit
within its limits. Wait on completion instead of polling logs.
