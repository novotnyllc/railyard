# Example Persistent inputs

Use the [preflight and selection rules](../../../references/persistent.md).
Replace sample values with verified facts. All launches require an actual
deadline and the destination fields for selection. New autonomous launches
and hard cancellation also require a verified enforced cutoff.

## Optimization

Validate a complete brief locally before repair.

```json
{
  "authorized": true, "unblocked": true, "longOptimization": true,
  "scope": "decoder buffer allocation only",
  "metric": "median frame time in ms", "direction": "decrease",
  "measure": "run bench decode on fixture A five times, round median to 0.1 ms",
  "quality": "pixel equality, no peak memory increase, all decoder tests pass",
  "baseline": 25, "target": 16, "maxAttempts": 6, "maxStalled": 2,
  "trials": [], "next": "reuse the row buffer"
}
```

## Repair

Given “Speed up decoding”, combine known constraints with trusted project
evidence. Measure once at ordinary effort, supply the verified baseline
in the repaired brief and recheck. After a trial append, for example,
`{"change":"reuse row buffer","value":21,"passed":true}`.

```json
{
  "brief": {
    "authorized": true, "unblocked": true, "longOptimization": true,
    "scope": "decoder allocation", "next": "reuse row buffer",
    "maxAttempts": 6, "trials": []
  },
  "evidence": {
    "measure": "bench decode fixture A five times", "metric": "median ms",
    "direction": "decrease", "target": 16, "quality": "decoder tests pass"
  }
}
```

## Finite execution

This migration remains bounded until a deadline is supplied.
Record verified steps as `{"change":"Migrate reader A","passed":true,"results":[{"check":"reader-a","status":"passed","proof":"test-a.1"}]}`.

```json
{
  "brief": {
    "authorized": true, "unblocked": true, "longExecution": true,
    "objective": "Migrate both local readers to v2",
    "scope": "Readers A and B only. No writer changes or publication.",
    "checks": ["reader-a", "reader-b", "no-legacy-imports"],
    "maxAttempts": 4, "deadline": null, "trials": [],
    "next": "Migrate reader A"
  },
  "evidence": {
    "done": "Both readers consume v2 without the legacy adapter",
    "measure": "Run both reader contract suites and inspect imports",
    "quality": "Legacy fixtures still decode and writer output is unchanged"
  }
}
```
