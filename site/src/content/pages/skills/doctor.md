---
layout: default
title: Doctor
parent: Skills
nav_order: 8
---

# Doctor

Ask Orchestrate for a read-only diagnosis. Doctor reports what it can verify,
which tool owns each fix and how to check the result.

## Specialist agents

Ask Doctor to [check specialist versions](/skills/manage/#install-and-check-roles)
in the target project. For Codex, `--fix` authorizes repair of missing and
outdated, unchanged definitions. Doctor preserves overrides and reports
name collisions, local edits and newer versions. Verify discovery and
activation separately after repair.

## Codex features

Doctor checks `compress_skill_paths` for compact skill locations and
`step_model_switching` for in-flight settings. An enabled flag alone
cannot confirm that the current client exposes a switch or applies it
to a running turn. See [Orchestrate](/skills/orchestrate/#when-to-use-persistent-effort).

## What it adds

For [Ponytail](/skills/setup/#ponytail), Doctor distinguishes installed skills from active instructions. A Codex marketplace refresh can change hook trust even at the same version. Doctor checks the current hooks and looks for the instructions in a fresh session and its next real worker. It marks unobserved activation unknown.

Doctor reports a read-only health table for the requested surface: installed plugins, relevant tools or a concrete runtime problem. Fleet readiness, account checks, and store health are inspected when that scope is requested. An unselected specialist is not a routine delivery failure.

A quick local pass covers all installed harnesses on this host (Codex, Claude Code, and Antigravity): declared marketplaces missing from the `claude` or `codex` marketplace list, and Railyard, Roundhouse, and agent-utilities versions or enablement states that drift across Codex, Claude Code, and Antigravity or trail the newest marketplace catalog. Each row is pass, warn, or fail with a one-line fix, or unknown inside a sandbox, and reports names and versions only.

## How it works

Each row names the observed condition, evidence source, and owning fix surface. A follow-up fix travels through the skill that owns the affected surface, followed by a fresh check of the row.

```text
Ask Orchestrate to assign Doctor a read-only check. Tell me which tool can fix each finding.
```

Illustrative result

```plaintext
row=plugin-bytes         state=warn      owner=fleet-agents
row=github-auth          state=pass      owner=delivery-tail
row=fleet-readiness      state=unknown (roundhouse CLI missing)   owner=fleet-readiness
next=collect readiness evidence
```

## Scope

Doctor starts with diagnosis. When the request authorizes a fix, it uses the responsible manager or skill and repeats the affected check.

## Source

Ships in the `railyard` plugin.

## What to verify

```plaintext
finding=fleet-readiness before=unknown after=pass
mutation=performed-by-owner
recheck=complete
result=pass
```
