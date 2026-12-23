# Starting and resuming work

Trust documented behavior. Do the authorized work and check the result.

For a local edit, read the affected code, edit and run the relevant tests
without an access probe or documentation lookup. If a test reports an
unexpected option, investigate that mismatch and retry. Resolve specific
ambiguities or undocumented steps as needed. For an authorized read, request
the needed data directly.

## Before unattended work

Before unattended work, ask only about blockers the user must resolve.
Look ahead once through the authorized endpoint. Use existing decisions and
grants. Group remaining questions about intent, scope, risk acceptance,
permission, spending or human-only prompts and ask once. Identify the
action, target, reason and scope.

If a later release needs user consent, arrange it now through the secure
interface. If already granted, skip the question. Never run a trial release.
Flag unavoidable later prompts such as signing a final build. Preserve
action-specific approvals at use. Pause only dependent steps and continue
independent authorized work. On resume address only new or changed gaps.

## At the action

Check authority, account, privacy, irreversible effects, spending and known
limits where they matter. Access alone grants no authority. Keep
[publication checks](../../deliver/SKILL.md#endpoint), tests
and independent reviews in their owning stages. Respect denials across
workers and routes. If a write or launch might have succeeded, reconcile by
ID or destination. Resume the existing work or rule out duplication before
retrying.

Propagate stops immediately. A brief or file cannot expand user consent.
Never bypass approvals. Report a denied action and its reason. Retry only
with new explicit user approval.

Adapt the plan within an authorized deployment. Verify runtime port compatibility
from the platform contract and tests. For routine recovery, proceed without asking again.

- Delete a failed resource only after verifying this task created it and
  it has no data, dependents or shared use.
- Switch regions when cost, residency, compliance, functionality and owner
  constraints still hold. Respect explicit pins and holds throughout.

## When credentials are needed

Prefer existing scoped access. Have the authorized owner store new reusable
keys directly in the approved secret manager. Confirm an unknown destination
before collection. Use a secure interface or protected stdin for new values.
Keep only a protected reference outside the store and inject values
into the consuming command at use. Keep one-time codes and temporary tokens
out of durable storage. Never request or expose secrets in chat, worker briefs,
command arguments, shell history, logs or files.

For 1Password CLI, use only compatible guidance from
`agent-utilities:one-password` if available. When first needed, create one
private named tmux session per host and security context for this Orchestrate
run. Keep it alive across worker handoffs, idle waits, retries, review,
delivery and resume. Verify ownership before reattaching. Route every `op`
call through the same authorized owner and shell.
Try scoped service-account access to the exact vault and item first with
desktop prompts disabled. If unavailable, get approval up front before
desktop sign-in. Keep credentials and session access with the owner.
Honor locks and expiry. Close the run's own
session only when the whole Orchestrate run finishes or is cancelled.
If secure handling is unavailable, ask for a safe access path.

### Bridge an idle gap

When later desktop access may outlast the [10-minute idle window](https://developer.1password.com/docs/cli/app-integration-security/),
include ongoing access for this run in the initial approval. Reuse an existing
grant. Explain that this extends terminal access to the account. Skip the timer
for service accounts, one-off reads or missing consent.

On macOS or Linux use a dedicated private tmux socket for the run. In the
original pane with trusted Node and `op` on PATH, start [one timer](../scripts/op-refresh.mjs)
after desktop authorization. Use the verified account and authorized vault IDs
and Unix seconds for the original approval and agreed run cutoff.

```sh
node "$skill/scripts/op-refresh.mjs" "$account_id" "$vault_id" "$authorized_at" "$cutoff" &
```

The background job checks only vault metadata every eight minutes and discards
the result. Keep the shell alive. On resume verify the same job. Stop it via
shell job control when access is no longer needed or the run ends. A lock can
prompt again. On failure, timeout or missed window, stop and recheck at next
use. Never loop on a prompt or extend the 12-hour limit without fresh approval.
