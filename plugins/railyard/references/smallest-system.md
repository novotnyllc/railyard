# Smallest system

Implement the smallest system that satisfies the user's actual requirements.
Distinguish explicit requirements from inferred design decisions. Prefer
existing platform capabilities. Challenge every additional layer, subsystem
and user interaction. Remove anything without a demonstrated need. Surface
consequential departures from the simplest viable design before committing
to them.

Apply **Ponytail Ultra** when planning, choosing designs, reviewing scope or
accepting a plan. Compare proposals with the original request before handoff.
Plans cannot turn assumptions into requirements. Simplify within the user's
constraints, preserving explicit choices, safety and required checks.

Use **Full** for agreed implementation, repairs, tests and shipping. Revisit
new design decisions with Ultra, then resume Full at any model effort,
including Persistent. Respect explicit Ponytail levels and opt-outs. Never
switch shared mode or edit personal rules. Before each `route.mjs select`,
pass any explicit user choice as top-level `ponytail` (`lite`, `full`, `ultra`
or `off`). Omit for task defaults. Never infer a pin from automatic activation.
Relay changes, including off or a return to defaults, to active workers even
when the assignment is unchanged.

Reuse active rules. Skip loading when off. Otherwise if missing, read the
verified, enabled `ponytail:ponytail` skill once. If unavailable keep the
principle above and report the
[setup gap](../skills/doctor/references/plugins.md#ponytail) once.
