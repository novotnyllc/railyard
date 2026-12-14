# Persistent prompt preflight

Before selecting Persistent, including preselected or inherited effort,
check the actual assignment. Repeat for a resume, repair or extension.
This applies to native, CLI, Swarm and nested CE workers. An operator's
effort setting alone establishes neither eligibility nor authority.

Use one owner for a long optimization with repeatable measurements and
room for several distinct experiments. For ordinary implementation,
investigation, coordination, waiting or review, use the assignment's
[ordinary effort](agent-coordination.md#model-and-effort). Preserve required
models and effort. If Persistent is mandatory or fixed and unsuitable,
report the conflict before work instead of silently switching.

## Repair the prompt automatically

Repair a weak prompt before asking for input. Extract the actual assignment
into a structured brief. Fill gaps from verified project requirements,
existing benchmark protocols, acceptance tests, prior results and approved
limits. Never invent a goal, budget or permission. Keep original restrictions
and the assigned endpoint alongside this reusable template. Replace all
example values with the actual authorized experiment.

> Optimize only the named scope. Establish the baseline once. Run one
> distinct change at a time and compare with the best verified result
> using the same workload and quality checks. Stop at the target, budget,
> stall limit, quality regression, failed check or blocker. Return the best verified
> candidate, evidence, attempts spent and remaining gap. Do not repeat
> completed proof, broaden scope or publish beyond the assigned endpoint.

```json
{
  "authorized": true, "unblocked": true, "longOptimization": true,
  "scope": "decoder buffer allocation only",
  "metric": "median frame time in ms", "direction": "decrease",
  "measure": "run bench decode on fixture A five times, round median to 0.1 ms",
  "quality": "pixel equality, no peak memory increase, all decoder tests pass",
  "baseline": 25, "target": 16, "maxAttempts": 6, "maxStalled": 2,
  "trials": [], "next": "reuse the row buffer"
}
```

Confirm the scope, objective, units, direction, target, repeatable check,
quality criteria and next hypothesis are concrete and consistent. Reject
placeholders and repeated ideas even if reworded. Confirm the model and
route, actual permissions, available quota and any tighter time or cost
limits separately. Set the three flags only after these checks. A clear
blocker includes missing permission, a failing benchmark, an unresolved
retry or an unavailable required tool.

Pipe a minimal, secret-free object to
`node ../skills/orchestrate/scripts/persistent.mjs` relative to this reference.
Use stdin locally. Never supply raw prompts, conversation history, credentials
or logs. For automatic repair, use this shape. Here the project contract
provides the missing checks and target.

```json
{
  "brief": {
    "authorized": true, "unblocked": true, "longOptimization": true,
    "scope": "decoder allocation", "next": "reuse row buffer",
    "maxAttempts": 6, "trials": []
  },
  "evidence": {
    "measure": "bench decode fixture A five times", "metric": "median ms",
    "direction": "decrease", "target": 16, "quality": "decoder tests pass"
  }
}
```

Use `brief` for known constraints, the three verified flags and actual
trial history (empty only for fresh work). Add only trusted facts in
`evidence`. The helper fills omissions, defaults a missing stall limit to
two attempts or the smaller approved budget, and checks the result again.
It returns a usable `prompt` and `repaired` brief only when the next step
qualifies. Use those locally to complete the worker assignment. Passing
the brief directly validates without rewriting it. Resolve conflicts from
the original user direction or ask when a real choice remains. Never let
a project default override a user constraint.

In this example the next step is a bounded baseline measurement. Replace
the null baseline in `repaired` with its verified result, then recheck.
Only launch if the checked assignment still matches the original intent
and the destination supports it. The helper cannot establish authority,
verify intent, execute checks, change settings or enforce a runtime limit.

- **persistent** permits recommending this effort after semantic review.
  Give the validated brief to the worker. Check again before the next trial.
- **measure-once** applies to an explicit null baseline and empty trials.
  Run the bounded measurement and quality checks once within scope at
  ordinary effort. Supply the verified number before selecting Persistent.
  A failed or unavailable baseline blocks the run.
- **bounded** withholds Persistent. Repair omissions from evidence and
  recheck, otherwise use permitted bounded work only. Ask only for a
  necessary decision. A missing or failed helper never qualifies a run.
- **blocked** or **stop** ends the loop. Preserve the best verified work.
  Report unmet goals and blockers. Resume only on changed evidence and
  remaining authority. Target attainment still requires normal independent
  review, verification and delivery.

## Continue from evidence

Keep the original limits, baseline and ordered trials across checkpoints,
retries, compactions and handoffs. Append a record such as
`{"change":"reuse the row buffer","value":21,"passed":true}` per attempt.
Use the measured value at the benchmark's meaningful precision. Set passed
only after the quality checks succeed. Count failed attempts and retries
against the same budget. An unverified attempt blocks automatic continuation.
Never reset the budget or discard a failed trial to restart.

Compare against the best result, including baseline. Stop after maxStalled
consecutive attempts without improvement. A worse primary measurement counts
as a stall. A regression on a protected metric fails quality immediately.
Stop earlier for a reached target,
a limit, repeated experiment, retry loop, permission change or quality loss.
Reuse valid proof for unchanged inputs. Recheck affected behavior when
inputs change. Never spend remaining attempts just because they are available.
