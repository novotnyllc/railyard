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

Run [focused checks](plugins/railyard/references/smallest-system.md#verification)
locally. CI runs on Linux and macOS and skips the runtime suites
when only `docs/`, `site/` or `README.md` changed. Preserve required CI gates.

- For repository prose, verify changed links, examples and claims.
- For plugin changes, parse both manifests and check skill frontmatter.
  For shipped guidance, run `delivery-contracts.test.mjs`, which covers guide
  links, word limits and policy. Add `routing-charter.test.mjs` for the startup
  guide or a file it reads. For other hooks, run the affected hook tests.
- For specialist definitions or version tooling, fetch the current base and
  validate against its exact commit. For routing changes include applicable
  replay cases. Broaden coverage when shared behavior or uncertain impact
  warrants it.

These commands reproduce CI locally on POSIX with Node 24 and Python 3.11+.
Run a single runtime suite by its file. Skip duplicate runs and obsolete
feature flag combinations.

```sh
python3 -I plugins/railyard/scripts/agents.py validate --base "$(git rev-parse origin/main)"
# Guide contracts
node --test \
  plugins/railyard/skills/orchestrate/scripts/delivery-contracts.test.mjs \
  plugins/railyard/hooks/routing-charter.test.mjs
# Runtime suites
node --test 'plugins/railyard/**/!(delivery-contracts|routing-charter).test.mjs'
node --test tools/routing-pilot/adaptive-replay.test.mjs
```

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
