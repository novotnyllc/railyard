# Check readiness before starting

Trace the requested work through verification and any authorized delivery.
Identify decisions, tools, accounts, API scopes, human prompts and approvals
each step needs. Skip unrelated services. A local task may need no access.

Use existing answers and grants. Check the intended account and permissions
on the actual execution host with authorized, non-mutating checks. Distinguish
sign-in from permission for a particular action. Don't make a test write,
trigger a paid operation or expand access to prove readiness.

Ask once up front for unresolved decisions and the narrow approvals available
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
Honor locks and expiry without synthetic keepalives. Close the run's own
session only when the whole Orchestrate run finishes or is cancelled.
If secure handling is unavailable, ask for a safe access path.
