---
title: Recommend
description: Get a model, effort and prompt for your task without starting it. Inspect and refresh local evidence separately.
nav_order: 1
---
# Recommend

Use `$railyard:recommend` in Codex or `/railyard:recommend` in Claude Code when you want advice before you commit time or model usage.

```text
$railyard:recommend How should I investigate webhook retries,
then review the fix for duplicate orders? Suggest models, effort,
alternatives and a prompt. Tell me which choices are uncertain.
```

Expect a proposed setup and a copyable request. Check it against the models and options your launcher actually offers. Recommend stops even if the current settings fit. It doesn’t change your picker, update recommendations, launch workers or execute the task.

## Match the work to the model

A narrow log search can suit a fast scout such as Helium. A large trace spanning multiple services may suit regular Gemini Neon. Opus is a starting choice for an implementation and its repairs. The [team templates](/teams/#preview-a-team) suggest Astra for independent review, and other eligible models can review too. For a consequential investigation, consider a second opinion from a different model family. An engineering role can use other eligible models, subject to the task’s requirements, available tools and authorization. These examples aren’t a universal ranking.

For a difficult iteration, ask what feedback can improve the next pass and how to stop. [Persistent effort](/skills/orchestrate/#when-to-use-persistent-effort) can be useful for an active owner. A single read or a wait for CI usually needs less.

## Refresh evidence on request

Ordinary selection reads local advice. To investigate recent releases, ask **Manage** for a scoped refresh. This is separate from a plugin update, changing your team and running a benchmark.

```text
$railyard:manage Refresh recommendations for engineering coordination
over the last 30 days. Preview only. Show sources, objections,
which roles would change and what you couldn't verify.
```

Compare practitioner reports with provider release notes, independent evaluations and permitted local results. For coordination, look for missed requirements, successful resumes, interventions and the cost of review and repairs. Reposts count once. Private examples stay out of external searches. Ask which evidence is missing or contradictory.

```text
$railyard:manage Save only the engineering coordination refresh
we just previewed for this client.
```

```text
$railyard:manage Show the saved sources, versions, freshness and
uncertainty for engineering coordination.
```

Observations expire after 30 days. Advice needs a matching workload, check and verified versions. A new model name or stale report can’t establish eligibility. A conflicting revision needs a new preview. A rollback restores the **previous full set** once, so inspect it before asking.

```text
$railyard:manage Revert the last recommendation refresh.
Show what was restored.
```

See the [evidence rules](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/references/recommendations.md) or [preview your team](/teams/#preview-a-team).
