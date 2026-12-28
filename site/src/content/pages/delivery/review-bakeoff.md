---
layout: default
title: Historical review comparison
description: What seven review approaches caught on five past Railyard and Roundhouse commits, what they cost to run and where the evidence ends.
parent: Delivery
nav_order: 5
---

# Historical review comparison

<span id="review-bakeoff"></span>

**Different reviewers missed different bugs.** In this small retrospective, [Thermos](/skills/thermos/) scored highest. Only the Astra High Codex review caught a case where the evidence was too weak to conclude that the app had relaunched. That explains why Railyard pairs the two in its [optional full review](/delivery/gates/).

These are the results from [Railyard’s original report](https://github.com/novotnyllc/railyard/blob/c80fcc74f3aef447be314036590252f1a5b923f8/site/src/content/pages/delivery/review-bakeoff.md). It used the `codex review` command available before Sol 6.1. The results describe those versions and runs only. The study measured review findings, with no comparison of Persistent mode, T3 Code or end-to-end delivery.

## Method

There were five cases, each a past Railyard or Roundhouse commit reviewed as it was before a later fix. Each tool reviewed each case once, and every Claude arm ran on Opus 5.5.

Four cases accounted for eight scored defects.

- R1, RH1, and R2 each had one known bug.
- R2 also had a confirmed bonus bug.
- R3 had four known bugs.

The grader awarded one point for identifying the mechanism and half a point for a partial finding. The fifth case, C1, served as a control. Reviewers found genuine merge-gate bypasses there. The grader assessed those separately and excluded C1 from the eight points.

## Results

The results below include partial credit. Each tool ran once per case.

| Tool | Points out of 8 |
| --- | --- |
| Railyard Thermos | 6.5 |
| Cursor upstream Thermos (agent form) | 5 |
| Compound Engineering `ce-code-review` | 4 |
| `codex review` on GPT-6 Sol, medium effort | 2 |
| `codex review` on GPT-6 Astra, high effort | 2 |
| Codex Security `$security-diff-scan` | 1 |
| Semgrep | 0 |

The two Codex runs found different defects. The unique relaunch finding came from R3. The original report also estimated time and token use per case. A dash means the report gave no estimate.

| Tool | Tokens | Wall time |
| --- | --- | --- |
| Railyard Thermos | 0.5–0.9M | 3–11 min |
| Cursor upstream Thermos | 0.4–0.6M | — |
| Compound Engineering `ce-code-review` | 1.2–2M | 12–22 min |
| `codex review` | — | 1–7 min |
| Codex Security `$security-diff-scan` | 68k–159k | 2.5–8 min |
| Semgrep | — | seconds |

<span id="why-thermos-won"></span>

## What might explain the results?

The report credits whole-file context, testing individual findings and retaining overlapping observations during synthesis. It also describes two findings from Compound Engineering’s Codex pass that lost priority during synthesis. Those observations suggest where to check for dropped findings in your own reviews.

## Caveats

One grader scored a small sample. Thermos drew on failure patterns from the same project history, and many cases involved checks that let work proceed after a failure. The report gives aggregate scores without the individual review transcripts. It cannot tell you how many defects your team will catch or how much time you will save.

<span id="not-adopted-a-change-coverage-lens"></span>

## A follow-up on change coverage

A follow-up test added a "change coverage" lens to Thermos, inspired by a community code-review skill. It did not improve recall, so it was not adopted.

## Next

[Deliver](/skills/deliver/), [Thermos](/skills/thermos/), or [harden review](/what-it-does/harden-review/).
