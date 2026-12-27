# AGENTS.md

Railyard is the delivery system for agent work: delivery,
orchestration, cross-machine placement, and review. Plugin
source lives under `plugins/railyard/`; everything else is documentation.

## Always

- Pass the [pre-push review policy](plugins/railyard/references/whole-candidate-review.md)
  to every publisher, including feedback and CI repairs. The default requires repository checks and one independent review of
  the whole change before the first push. Review later repairs and their
  affected behavior, or review the whole change again when its design or
  risk changes materially or prior coverage is uncertain.

- Use native tools by default, including Git and the forge CLI for PR creation, feedback and CI, with one delivery owner. Use CE only when explicitly requested or the repository requires it, and preserve an active CE watcher. Open PRs ready for review and never as drafts.
- Handle everyday questions and short standalone tasks directly.
  Use Orchestrate for explicit Railyard requests, coordinated, long or complex
  work, and authorized repository delivery. The coordinator assigns workers
  and reports results. Workers execute their
  assigned stages without re-entering Orchestrate. Use Deliver for an assigned
  shipping lane. See [delivery routing](docs/agents/routing.md).
- Any change under `plugins/` bumps both plugin manifests and repins the
  marketplace; docs-only changes do neither —
  [release coupling](docs/agents/release-coupling.md).
- Never treat an installed plugin cache as the source repository.
- Do not hard-code maintainer-local secrets, host names, vault names, or
  machine inventory. Use environment variables or user-owned config paths.

## Verify

Use Node 24 and Python 3.11+ (standard library). For a PR, fetch the current
base and use its exact commit for the independent role version check.

```sh
python3 -I plugins/railyard/scripts/agents.py validate --base "$(git rev-parse origin/main)"
node --test \
  plugins/railyard/skills/orchestrate/scripts/delivery-contracts.test.mjs \
  plugins/railyard/hooks/lean-hooks.test.mjs \
  plugins/railyard/hooks/routing-charter.test.mjs
node --test tools/routing-pilot/adaptive-replay.test.mjs
```

These are exactly the suites `.github/workflows/validate.yml` runs on Linux
and macOS, alongside a `JSON.parse` of both plugin manifests.

## Deeper

- [Charter and boundaries](docs/agents/charter.md) — what belongs here,
  what belongs in `roundhouse` or `agent-utilities`
- [Delivery routing](docs/agents/routing.md) — intake, ownership between
  orchestrate/deliver/LFG, task titles
- [Release coupling](docs/agents/release-coupling.md) — version bump, repin,
  docs-only exemption
- [Skill authoring](docs/agents/skill-authoring.md) — both-harness rule,
  naming, attribution, validation

## Merging PRs into `novotnyllc/railyard` on `main`

Only PRs targeting `novotnyllc/railyard` on `main` must use [this Mergify
queue](.mergify.yml). Never merge those PRs by hand. Mergify squash-merges
ready PRs once the required checks pass, reviews are settled and the author
or an approver meets the queue's access requirements. Use `do-not-merge`
to hold a PR.

For any other repository or base branch, check the PR's target policy
independently of where the session started. Use Mergify only if that target
already configures it to queue the PR. Otherwise follow the target's own
merge process, including direct merge when authorized and permitted.
