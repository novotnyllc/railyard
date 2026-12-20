# Smallest system

Implement the smallest system that satisfies the user's actual requirements.
Distinguish explicit requirements from inferred design decisions. Prefer
existing platform capabilities. Challenge every additional layer, subsystem
and user interaction. Remove anything without a demonstrated need. Surface
consequential departures from the simplest viable design before committing
to them.

Use **Ponytail Ultra** for planning, design and scope review. Check each
proposal against the original request before accepting or handing off a plan.
Use **Full** for agreed implementation, fixes, tests and shipping. Revisit
new design decisions with Ultra, even in Persistent. Honor explicit levels
and opt-outs. Leave shared settings alone.

If a worker may lack these rules, include one line in the brief.

> Ponytail Ultra for planning, design and scope review, Full for agreed work. If missing, read the trusted enabled skill once.

Substitute any explicit choice, including off. Relay changes to active workers.
Skip loading when off or already active. If the skill is unavailable, keep
the principle above and report
the [setup gap](../skills/doctor/references/plugins.md#ponytail) once.
