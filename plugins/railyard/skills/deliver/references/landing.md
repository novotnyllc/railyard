# Landing and consumer verification

1. Refresh the PR before landing. Confirm its repository, base, and reviewed
   head, authority, draft and holds, required checks and
   approvals, and review resolution. If the head has changed, return to local
   review and settlement and repeat any hold-release checks. Resolve unknowns before landing.
2. Follow the repository's merge policy. With an automatic queue such as
   Mergify or GitHub's merge queue, follow
   [merge queues](../../../references/merge-queues.md#landing) and observe it
   land. For a direct merge, use `gh pr merge <number> --repo <owner/repo>
   --match-head-commit <reviewed-sha>` with the repository's configured merge
   strategy. Follow
   `gh-stack` in dependency order for managed stacks. A race or refusal
   calls for a fresh PR read and resolution through the configured path.
3. Verify GitHub reports the PR merged to the intended base. Fetch the base
   and confirm it contains the merge commit. Reuse this proof
   at cleanup. Run a post-merge source check only when the repository requires
   it or the landed content differs from the verified candidate.
4. Complete required release or deployment steps within scope. For plugins, publish required marketplace pins
   and update the intended installation through its supported manager. Do not
   expand one target into unrelated fleet work or edit installed cache files.
5. Verify any required deployed or installed result at the actual consumer. Check plugin files and relevant runtime behavior. For configuration and
   settings, consumer verification is reading the value back where it is
   consumed (the config file, or a CLI readback of the effective value). Live-process adoption,
   restarts, inference canaries, and testing third-party tools' internals are
   out of scope unless the user asks.
6. Include PR, merge and release links where applicable.
