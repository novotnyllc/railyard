# Release coupling

Changes under `plugins/` ship to installed fleets. They couple to a release:

1. Bump the version in both plugin manifests, in lockstep:
   - `plugins/railyard/.codex-plugin/plugin.json`
   - `plugins/railyard/.claude-plugin/plugin.json`
2. Commit and push, then repin the marketplace from a checkout of
   [`novotnyllc/marketplace`](https://github.com/novotnyllc/marketplace):

   ```sh
   scripts/repin railyard <40-char-sha> <version>
   ```

   That one command updates every catalog file — both marketplace manifests
   and `.agents/plugins/plugin-versions.json` — and verifies them. Do not
   hand-edit those files.

Never treat an installed plugin cache as the source repository.

## Specialist versions

The canonical definitions are in `plugins/railyard/agents/`. Keep each role
self-contained and free of routing settings. Change its semantic version only
when the effective definition changes. Include changes from any shared behavior
in the affected definitions. Preserve released rows in `scripts/agents.sha256`
under the plugin and append only new releases or explicit retirements.
Run the [repository checks](../../AGENTS.md#verify) against the integration
base. A plugin bump alone leaves every role version unchanged.

## Documentation-only exemption

Documentation-only changes (`docs/**`, `README.md`, `UPSTREAM.md`) need no
version bump, marketplace repin, or fleet redeploy. Apply the
[pre-push review policy](../../plugins/railyard/references/whole-candidate-review.md)
to documentation changes. Changes under `plugins/` follow the release steps
above.
