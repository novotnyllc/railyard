# Check readiness before starting

Trace the requested work through verification and any authorized delivery.
Identify decisions, tools, accounts, API scopes, human prompts and approvals
each step needs. Skip unrelated services. A local task may need no access.

Use existing answers and grants. Check the intended account and permissions
on the actual execution host with authorized, non-mutating checks. Distinguish
sign-in from permission for a particular action. Don't make a test write,
trigger a paid operation or expand access to prove readiness.

## Before asking the user

At intake and each new blocker, check instructions, prior decisions,
documentation and authorized tools or tests. Resolve straightforward questions
directly. Workers return remaining gaps and evidence to the coordinator.

For an unresolved technical judgment within scope, the coordinator consults
one [qualified reviewer](../../../references/agent-coordination.md#model-and-effort)
before asking the user. Prefer the existing security reviewer for authentication,
redirects, APIs or deployment tradeoffs. Apply the technical decision within
scope. Reviewers cannot grant consent, accept risk or override requirements.
Keep [independent review](../../../references/whole-candidate-review.md) separate
from decisions the reviewer helped make.

Adapt the plan within an authorized deployment. Verify runtime port compatibility
from the platform contract and tests. For routine recovery, proceed without asking again.

- Delete a failed resource only after verifying this task created it and
  it has no data, dependents or shared use.
- Switch regions when cost, residency, compliance, functionality and owner
  constraints still hold. Respect explicit pins and holds throughout.

Ask only for unresolved intent, material scope or policy choices, missing
authority or spending approval, unresolved data risks or constraints, risk
acceptance and human-only prompts.

Ask once up front for the remaining decisions and narrow approvals available
now. Identify the action, target, reason and scope. Arrange sign-in, unlock
or API consent through the service's secure interface while the user is
present. If nothing is missing, proceed silently. Flag later prompts such
as a signature over a final build. Preserve [publication checks](../../../references/publication-authority.md)
and action-specific approvals at use. Access alone grants no authority.

While waiting, continue independent authorized work. Pause dependent steps
until confirmed. Recheck changed or expired access and ask only for new gaps.
Respect denials across workers and routes.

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
