# Charter and boundaries

Railyard coordinates agents, follows authorized changes through delivery
and helps a product manager carry decisions across milestones. One machine
is enough. Start with [a read-only check](https://railyard.express/start/)
or [compare a team with one assignment](https://railyard.express/teams/).

## Belongs here

Deciding and driving work —

- *Product management* — the invoking conversation owns an initiative over
  time, coordinating assignments through Orchestrate in place (`manage`).
- *Delivery* — driving one software change through the right workflow to
  merge and post-merge proof (`deliver`).
- *Orchestration and placement* — decomposing objectives across tasks,
  projects, hosts, and dependencies, and choosing where each child runs
  (`orchestrate`, including the Codex saved-project and Claude SSH
  worker lanes).
- *Thread handoff* — moving live work, its owners and its limits to another
  thread or harness and resuming it there (`handoff`).
- *Targeted reviews* — optional deep reviews (`thermos` and the two
  thermo-nuclear reviewers).

## Belongs elsewhere

Keeping machines and infrastructure serviceable — readiness, inventory,
parity, packages, dotfiles, auth, SSH transport and enrollment, privileged
installs, network gear — lives in
the [public fleet docs](https://railyard.express/fleet/); the orchestrator
consults `roundhouse:fleet-readiness` before dispatch and never administers
hosts itself.

Oracle consultations and macOS Codex process recovery live in
[Agent Utilities](https://github.com/novotnyllc/agent-utilities).

## External dependencies

Compound Engineering
([EveryInc/compound-engineering-plugin](https://github.com/EveryInc/compound-engineering-plugin))
provides optional planning, debugging, external implementation, publishing, and review
workflows. Use it only when explicitly requested or the repository requires it. A selected CE workflow owns its engine selection and any watcher it has started. Routine work, including PR creation, feedback, and CI, uses the harness's native tools with one delivery owner. Installing Railyard
does not authorize installing unrelated plugins or enabling every available
hook.

Roundhouse verifies authorized fleet placement. Craft skills
and stacked-PR tooling are loaded only when relevant. Setup uses each host's
plugin manager and preserves explicit disabled states.
