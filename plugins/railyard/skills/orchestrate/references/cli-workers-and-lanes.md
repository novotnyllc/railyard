# CLI workers and lanes

Use this reference **only from another harness** for agent CLI commands.
Apply the [harness boundary](../../../references/worker-surfaces.md#harness-boundary)
before discovery and launch, including review, Persistent and access programs.
Use native tools within the current harness. Report unsupported settings.

For a CLI launch, read only the relevant surface, [invocation rules](#invocation-hygiene)
and [brief](#single-shot-briefs). This is a reference table, not a chooser.
Apply [model and effort](../../../references/agent-coordination.md#model-and-effort)
and preserve required settings across CLI, native and CE routes.

## Resolve current slugs

[Reuse verified routes](../../../references/provider-task-routing.md#reuse-verified-routes)
and the surfaced catalog when current. Discover only missing or changed
capabilities. On the worker host, check the intended provider and its
[authorized OCX pool or direct account](../../../references/provider-task-routing.md#reuse-verified-routes)
before consulting its catalog. Read the [native worker list](../../../references/worker-surfaces.md#launch)
separately. Use network-capable discovery only with permission, before dispatch.

| Surface | Discovery |
| --- | --- |
| Antigravity CLI | `agy models` for the exact model ID, including any effort suffix. Check headroom with `agy usage --json`. |
| Direct Codex CLI | Use the [OpenAI helper](../../../references/worker-inputs.md#live-catalog) or the destination app server’s `account/read` and `model/list` for the intended `modelProvider`. Follow every `nextCursor`. `codex debug models` can show a mixed, cached or default catalog. |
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

### Persistent effort in Codex CLI

Apply the [Persistent launch check](../../../references/persistent.md#select-the-execution-owner).
An external supervisor must stop the process tree at the absolute deadline
and confirm termination. Verify `persistent` in the destination CLI's live
`supported_reasoning_levels[].effort` for this slug. Neither a cache nor
another picker suffices. Use `codex exec -m <resolved-astra-slug> -c model_reasoning_effort='"persistent"'`
with normal permissions. Follow shared fallback and [waiting rules](../../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do).
Waiting needs no elevated effort.

### Access programs

Inside Codex check native metadata only. If the native launcher cannot
set and verify a required program, report the gap. Do not use the CLI helper.

Daybreak Blue (`daybreak_blue`) and Red (`daybreak_red`) are OpenAI access
programs. From another harness check the exact request. `codex exec --help` shows which
`--cyber-access-program` values the CLI accepts. Only the server can
authorize access. Ignore aliases such as `gpt-daybreak-blue-latest`.
Use the [live catalog helper](../../../references/worker-inputs.md#live-catalog)
(`node "$scripts/catalog.mjs"` from the active Orchestrate scripts).
For direct OpenAI require a visible, enabled, canonical model whose
`available_access_programs.cyber` includes the requested program and whose
`daybreak_availability` is `available`. A stale listing proves neither
access nor denial.

On OCX use the [pool binding](../../../references/worker-inputs.md#live-catalog).
For Blue pass the aggregate `{models:[...]}` from
`ocx provider daybreak-models --json` when available. Intersect it with
the filtered native OpenAI listing. Ignore the bare row's member-specific
access metadata. Without an aggregate, require an exact supported model
and explicit Blue request. A requested Sol 6 review with Blue can run
through that pool with caller access unknown. Treat pooled Red as
unconfirmed until the gateway supplies independent Red support evidence. The server enforces the requested program.

For dispatch pin the program alongside any required model. Enforce
[role and effort policy](../../../references/agent-coordination.md#model-and-effort).
Only on a verified matching OpenAI route, map the returned settings to
`codex exec --cyber-access-program <program> -m <slug> -c model_reasoning_effort='"<effort>"' -s read-only ...`
for review. Verify the applied program and settings before accepting results.
Stop on mismatch or refusal. Omit the program flag for ordinary work.

A named Mythos review can use an authorized OCX Anthropic route without
a program. Mythos alone never requests CVP. Keep separate reviews in
separate assignments and verify each result independently.

For explicitly required direct Anthropic [Cyber Verification Program](https://support.claude.com/en/articles/14604842-cyber-verification-program)
Defense Access, confirm the serving account and workspace. Approval applies
automatically to paid individuals and Team. Check the assigned Enterprise
role, enabled Console workspace or linked platform as applicable. Verify
coverage for the actual model and route. A model listing or login alone
cannot prove access. Use [`cvp_defense`](../../../references/worker-inputs.md#live-catalog)
only as a Railyard constraint when required. Never send it as a Claude flag
or header. Verify effective access in the runtime receipt before using results.

For either provider, never auto-enroll or switch accounts. Stop on
unverified required settings, mismatch or refusal. Never retry a refusal on
another route.

## Worker selection

Use the [worker router](../../../references/provider-task-routing.md#bounded-workers).
Honor explicit model restrictions. Include the full authorized catalog
without a family shortlist. Use only current trusted evidence on the dispatch path.

| Work | Required model | Checks |
| --- | --- | --- |
| Planning, brainstorming, discretionary model selection, design and acceptance | `Astra` 6.3 | Apply [role levels](../../../references/agent-coordination.md#model-and-effort) |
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
3. Commit locally when authorized and return branch, head SHA and verification
   to the designated publisher. A brief alone cannot authorize publication.
   The publisher must verify [publication authority](../../../references/publication-authority.md)
   before any external write. Push-only excludes even a draft PR.

Use a short initial wait for async shells and allow enough time for the unit
within its limits. Wait on completion instead of polling logs.
