# Routing pilot

These tools run a synthetic coding comparison outside the Railyard plugin. Run commands from the repository root in a login shell. Python 3 uses the standard library. Keep assertions enabled. A fresh checkout contains the synthetic incident and checks. Private plans, provider credentials, recorded results and guest binaries stay on the operator's machine.

## Adaptive routing replay

Run the offline selector comparison on Node 24. The first command prints JSON. The second checks the scenarios and arithmetic. Both work in a shallow checkout with no model, credentials, gateway, container or private data.

```sh
node tools/routing-pilot/adaptive-replay.mjs
node --test tools/routing-pilot/adaptive-replay.test.mjs
```

The replay uses synthetic public tasks, invented catalog entries, a fixed clock and injected history and quota. The frozen reference contains the edit decisions from unmodified `8fae807`. To reproduce them, use the fixture script from commit `1e91175` on the reference tree with Node 24. The current fixtures omit the former request version. Its first line is the SHA-256 of the fixture inputs. The remaining lines report the decision, model, effort and reason for each edit.

| Column | Meaning |
| --- | --- |
| `raw` | Historical decision, offline only |
| `A` | Baseline with shared safety checks, also used for rollback |
| `B` | Adaptive comparison with the coordinator’s assessment |
| `C` | Same comparator and inputs as B with synthetic assessment advice |

Count changes from `raw` to A separately. Each catalog rotation shares a parent brief, as do the three quality histories. Keep those variants together in any holdout. The fixtures assign judgment and check labels before selection, without previous winners. They have no human labels or observed worker results. The four assessment fields cover settled behavior, check strength, independence and changed evidence. Two prerecorded challenges probe closed guards. Simulated calls count agreements, timeouts and refusals once per unchanged brief. Missing evidence, missing permission and a single fixed pair skip the assessment. No classifier can grant access. A refusal stops the affected operation.

The accounting examples use a separate set of synthetic job records. Count an agreement once per applicable policy and weight each assigned disagreement by inverse probability through rescue, abandonment and review. Record policy-specific overhead outside the shared total and keep metered units separate. Divide total usage by total acceptances within each allowance and window. The two-job example moves from 5.5 to 5.4 units per acceptance, about 1.8%, below the illustrative 10% target. Unknown usage or zero acceptances yields no ratio.

**Retain guarded A.** Replay tests decisions and accounting. It cannot estimate how an unchosen worker would perform or prove savings. A live trial would need separate approval, predeclared quality and benefit bounds, session-level allocation, blind acceptance and equal defect follow-up. Shared capacity can link sessions. Throughput requires independent matched reset periods with one policy per pool, including other demand and rolling carryover. Keep live measurements private.

## Offline checks

For dependency selection and replay only, run `python3 -B tools/routing-pilot/test_delta.py`. For a sealed baseline, use [local verification](#verify-and-price-the-result). Neither path requires guest setup.

For isolated controls on an already configured host, run this script.

```sh
zsh tools/routing-pilot/check.zsh
```

This tests delta selection and incomplete responses, runs two local Apple Container guests, checks all 40 resolver and 522 gate cases per guest and simulates accepting and declining a worker. It sends no model requests. To verify an existing baseline too, pass its file path and the independently recorded SHA-256 as positional arguments.

### Guest setup

Use Apple silicon with [Apple Container](https://github.com/apple/container/releases/tag/1.7.1). Start the service with `container system start` if needed. Decline any offer to install a default kernel. Confirm the service with `container system status`. The harness supplies its own kernel explicitly. Verify that Git ignores the specific private run and kernel paths before writing.

* To restore the Linux kernel with permission to download, run `zsh tools/routing-pilot/restore-kernel.zsh --restore`. It uses curl, zstd, tar and shasum to verify the [Kata 4.3.1 archive](https://github.com/kata-containers/kata-containers/releases/tag/4.3.1) and extract just the pinned ARM64 kernel. Use `--verify-source` to check the source without installing. `ROUTING_KERNEL` can point to an existing copy with the same digest.
* The [Node](https://hub.docker.com/_/node) image must match its index digest. On an empty image store use the commands below. If the tag exists with another ID, preserve it and use a clean host.

```sh
ref=docker.io/library/node@sha256:49f7adaf9f1574bc45c20ea317139b39a59d7e758d0e93745e112fd85cb42623
container image pull --platform linux/arm64 "$ref" &&
  container image tag "$ref" node:24-bookworm &&
  container image inspect node:24-bookworm
```

## Authorized live comparison

Obtain explicit authorization before any live run. Record `START=$(python3 -c 'import time; print(time.monotonic())')` on receipt on the same host. The 20-minute window includes preflight and closeout. Check execution authority, account and route eligibility, synthetic data scope, local OCX identity, configured retries, no overage, available prepaid credit including fees and actual remaining allowance. The operator attests to these checks via `--authorized`. The program cannot authorize itself or count external controller requests.

The pilot uses Node, a signed-in Codex client and the trusted local OCX service on port 10100 regardless of the coordinating client. Verify current routing with `ocx api explain --model MODEL --inbound responses` for every model in the selected run. Use `ocx account list openai --quota --json 2>/dev/null | node plugins/railyard/skills/orchestrate/scripts/quota.mjs routine` for shared pacing. Keep account listings private.

```sh
python3 -B tools/routing-pilot/pilot.py --live --authorized --start-monotonic "$START"
```

Astra and Opus each tackle the same incident solo, then independently choose whether to delegate. An accepted offer produces a short operative brief. The relay supplies the schema and ledger. Both leads can use Flash or each other. Flash has 8,192 output tokens including reasoning. Other workers have 4,096. All visible replies must fit 4 KiB. Astra can additionally use an Astra Medium worker. A read decision produces a single direct continuation. The upper bound is 21 participant calls in 11 slots, with 10 controller requests reserved separately. The shorter eight-slot schedule drops the same-account worker. Only pass `--allow-no-flash` when explicitly permitted to use a six-slot fallback under time pressure. No Neon route is implemented.

## Compare one model change

Keep baselines in sibling private run directories. Supply the exact file and digest printed by a prior run. Preview offline before seeking a new live window.

```sh
python3 -B tools/routing-pilot/pilot.py --delta "$BASELINE" --sha256 "$SHA256" --replace "$ACCOUNT=$MODEL"
```

Use one exact model ID in the same family. The preview checks the parent and shows the maximum new work. Its synthetic reply counts illustrate possible outcomes. They are not measurements.

| Account | Affected strategies | Maximum new calls |
|---|---|---:|
| A, Astra | A, D, E, I, K | 15 |
| C, direct Opus | C, G, I, K | 12 |
| F, Flash | E, G | 6 |

For a separately authorized live delta, add `--live --authorized --start-monotonic "$START"` with a fresh clock to the preview command. Reserve up to ten controller requests in addition to the listed maximum. The runner preserves the parent and records linked results. A declined branch never adds a worker request. Changed prerequisites retire incompatible history. It recomputes affected work when the executing model or exact request changes. A reused worker response counts as historical. A model delta selects passing paths only. Incomplete outputs are never valid results or comparison denominators. To reproduce the separate budget change on a compatible 4,096-token parent, use `--flash-output-limit 8192` instead of `--replace`. This mode needs its own authorization for both Flash paths and up to six new calls. Missing controls cannot establish improvement.

## Verify and price the result

```sh
python3 -B tools/routing-pilot/report.py "$BASELINE" --sha256 "$SHA256"
```

Use the newly sealed result and its digest for closeout. Add `--meter --write` to match recent local OCX usage and write private receipts, an accepted-only scorecard, a separate accounting file for physical requests and eligible delta instructions. Reconcile promptly before usage history rolls out of the local search window. Missing, ambiguous and unsettled records cannot establish savings. The report separates historical consumption from new usage. Subscription amounts are API-equivalent estimates. They cannot establish individual allowance debits.

For like-for-like price comparisons, supply `--rates FILE` containing a JSON object mapping account letters to arrays of USD per million tokens in this order — fresh uncached input excluding writes, cache reads, cache writes, output including reasoning. Use independently verified common rates. Unavailable components remain unknown.

For a complete recorded comparison, `python3 -B tools/routing-pilot/replay_test.py "$BASELINE" --sha256 "$SHA256"` checks that dispatch reproduces the exact packets and verdicts using saved responses and observations. This test requires a complete set of decision paths and the matching protocol. It never executes the submitted JavaScript.

## Compatibility

Keep the original plan and any archived copy with private baselines that record a plan hash. New runs archive a local plan when present. A checkout without a private plan uses the bundled fixture. Save all parent directories and their meter sidecars together. The preview reconstructs the messages and validates the parent graph before selecting new work. A live parent must be in the same local results tree as its child.

The runner pins the files used for a comparison. The migration in `compatibility.json` accepts the first complete seven-path revision at the same Flash limit, the exact six-file revision preceding the transport replay fix (`transportFrom`) and the exact six-file revision that ran Opus 5.5 (`opusFrom`). An Opus 5.5 parent still replays offline and accepts a C delta to a newer model. An A or F delta that would send it new Opus requests is rejected before any request. A transport failure before model identification stays in the parent accounting. The child excludes failed paths. A conflicting model or a successful response without model evidence still blocks replay. New source changes require a fresh baseline or a reviewed compatibility transition. Never update a digest simply to bypass a mismatch.

## Assignment report

`assignment_report.py` summarizes work that already ran. It reads sanitized JSON Lines that the caller attributed to opaque assignment IDs and prints token counts as JSON. It reads no logs, stores nothing and makes no requests. It reports tokens only and cannot establish cost or savings.

```sh
python3 -B tools/routing-pilot/assignment_report.py records.jsonl
python3 -B tools/routing-pilot/test_assignment_report.py
```

Each line is one of two record types. Unknown keys, malformed values and IDs outside `[A-Za-z0-9._:-]{1,128}` are rejected with the record number and field name only.

- An `assignment` record has `assignment_id`, `role` (`lead`, `implementation`, `review`, `support` or `repair`), `status` (`completed`, `failed` or `replaced`), optional `replaces`, `first_pass_accepted`, `final_accepted`, `elapsed_s` and `quota` (`known` or `unknown`). Repeats after a reconnect merge by ID. A repeat that changes a value is flagged and the later value is used.
- A `usage` record has `assignment_id`, `thread_id`, `seq`, `kind`, `input_tokens`, `cached_input_tokens`, `output_tokens` and optional `turn_id`, `cache_source`, `reasoning_tokens` and `model`. Kind `cumulative` is an absolute per-thread usage counter, `delta` is the usage of one request and `context` is a context size checkpoint. A context checkpoint is counted separately and never adds request tokens, a usage step or a turn. Output must already include reasoning.

One distinct `thread_id` is one worker start. A repeated `(thread_id, seq)` or an unchanged checkpoint counts once. Each counted usage record is one `usage_steps` entry, which is a request or counter update. One host turn can produce many of them, so `turns` counts distinct `(thread_id, turn_id)` pairs and is `null` when any usage record lacks a `turn_id`. Uncached input is split into each thread's first usage step and its later steps.

A measure that cannot be fully established is `null` for the assignment and for every role, status and model total that includes it. A partial sum is never shown. This applies to a missing count, a missing cache count, a `0` cache count with `cache_source` set to `bridge_unknown`, a counter that decreases, an assignment without usage and a thread with context checkpoints only. An explicit `0` cache count is a real zero. A thread claimed by two assignments, holding conflicting repeats or mixing `cumulative` and `delta` is excluded, counted under `unattributed` and leaves every measure of its assignments `null`. Flags on each assignment name the cause. An assignment whose records name several models is reported as `mixed` with no split by model.
