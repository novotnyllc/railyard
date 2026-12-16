# Codex feature checks

For each selected Codex installation, run
`node "<doctor-directory>/scripts/codex-features.mjs"` in the target project
with its actual CLI and `CODEX_HOME`. The [probe](../scripts/codex-features.mjs)
reads `codex features list`. For explicit profile or launch overrides, verify
the same settings under those overrides separately. Check Desktop or another active harness directly
when it exposes effective settings. Report mismatches or unverifiable
adoption separately. CLI results establish only CLI state.

Both `[features]` settings should be enabled.

- `compress_skill_paths` enables compact skill paths.
- `step_model_switching` enables step model switching. Verify the current
  turn exposes a switching control before relying on it. A flag alone
  proves neither capability nor permission to switch.

Report each state. Treat disabled settings as gaps. Propose `codex features enable <key>`
only where supported and authorized. Preserve deliberate overrides, confirm
the target and recheck effective state after authorized changes. For unsupported
features check version compatibility. For unknown results diagnose CLI access,
profile and output format. Never add guessed keys or edit settings blindly.
Skip these checks outside Codex.
