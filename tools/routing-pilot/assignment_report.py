#!/usr/bin/env python3
"""Summarize sanitized, caller-attributed assignment and usage records.

Reads JSON Lines and prints a JSON report of token counts. It reads no logs,
stores nothing, calls nothing and never prices or compares usage. A measure
that cannot be fully established is null, never a partial sum.
"""
import json
import math
import re
import sys

ROLES = ("lead", "implementation", "review", "support", "repair")
STATUSES = ("completed", "failed", "replaced")
KINDS = ("cumulative", "delta", "context")
ASSIGNMENT_KEYS = {"type", "assignment_id", "role", "status", "replaces",
                   "first_pass_accepted", "final_accepted", "elapsed_s", "quota"}
USAGE_KEYS = {"type", "assignment_id", "thread_id", "seq", "turn_id", "kind", "input_tokens",
              "cached_input_tokens", "cache_source", "output_tokens",
              "reasoning_tokens", "model"}
COUNTERS = ("input_tokens", "cached_input_tokens", "output_tokens")
SUMS = ("worker_starts", "turns", "usage_steps", "input_tokens", "first_uncached_input",
        "later_uncached_input", "output_tokens")
TOKENS = SUMS[3:]
OPAQUE = re.compile(r"[A-Za-z0-9._:-]{1,128}\Z")  # no path separators or spaces


def _check(record, number):
    # Errors name the record number and field only, never the content.
    def bad(field):
        return ValueError(f"record {number}: invalid {field}")

    def choice(field, allowed, required=False):
        value = record.get(field)
        if value is None and not required:
            return
        if not isinstance(value, str) or value not in allowed:
            raise bad(field)

    if not isinstance(record, dict):
        raise bad("record")
    choice("type", ("assignment", "usage"), required=True)
    usage = record["type"] == "usage"
    if set(record) - (USAGE_KEYS if usage else ASSIGNMENT_KEYS):
        raise bad("key")
    for field in ("assignment_id", "thread_id", "turn_id", "replaces", "model"):
        value = record.get(field)
        required = field == "assignment_id" or (usage and field == "thread_id")
        if value is None and not required:
            continue
        if not isinstance(value, str) or not OPAQUE.match(value):
            raise bad(field)
    if not usage:
        choice("role", ROLES)
        choice("status", STATUSES)
        choice("quota", ("known", "unknown"))
        for field in ("first_pass_accepted", "final_accepted"):
            if not any(record.get(field) is allowed for allowed in (True, False, None)):
                raise bad(field)
        elapsed = record.get("elapsed_s")
        if elapsed is not None and (isinstance(elapsed, bool) or not isinstance(elapsed, (int, float))
                                    or not math.isfinite(elapsed) or elapsed < 0):
            raise bad("elapsed_s")
        return
    choice("kind", KINDS, required=True)
    choice("cache_source", ("bridge_unknown",))
    for field in ("seq",) + COUNTERS + ("reasoning_tokens",):
        value = record.get(field)
        if value is None and field != "seq":
            continue
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise bad(field)


def _thread(records, flag):
    """Sum one thread's usage. Returns the sums and the measures left unknown."""
    out = dict.fromkeys(SUMS[1:], 0)
    unknown = set()
    previous = dict.fromkeys(COUNTERS, 0)
    last_known = dict(previous)  # survives missing checkpoints so a later reset is still seen
    # One host turn can make many requests, so turns come only from turn IDs.
    turn_ids = {record.get("turn_id") for record in records}
    if None in turn_ids:
        flag("turn_unknown")
        unknown.add("turns")
    out["turns"] = len(turn_ids)
    for position, record in enumerate(records):
        values = {name: record.get(name) for name in COUNTERS}
        if values["input_tokens"] is None:
            flag("missing_input")
        if values["output_tokens"] is None:
            flag("missing_output")
        if values["cached_input_tokens"] is None:
            flag("cache_missing")
        elif values["cached_input_tokens"] == 0 and record.get("cache_source") == "bridge_unknown":
            flag("cache_zero_ambiguous")
            values["cached_input_tokens"] = None
        step = values
        if record["kind"] == "cumulative":
            if position and values == previous:
                continue  # the same checkpoint seen again after a reconnect
            decreased = any(v is not None and v < last_known[k] for k, v in values.items())
            last_known.update({k: v for k, v in values.items() if v is not None})
            if decreased:
                # A reset and a glitch look the same, so nothing can be summed.
                flag("counter_decrease")
                unknown.update(TOKENS)
            # A step is known only between two known checkpoints.
            step = {k: None if decreased or None in (v, previous[k]) else v - previous[k]
                    for k, v in values.items()}
            previous = values
        cache_known = None not in (step["input_tokens"], step["cached_input_tokens"])
        uncached = step["input_tokens"] - step["cached_input_tokens"] if cache_known else None
        if uncached is not None and uncached < 0:
            flag("cached_exceeds_input")
            uncached = None
        out["usage_steps"] += 1
        bucket = "later_uncached_input" if position else "first_uncached_input"
        for name, value in (("input_tokens", step["input_tokens"]),
                            ("output_tokens", step["output_tokens"]), (bucket, uncached)):
            if value is None:
                unknown.add(name)
            else:
                out[name] += value  # reasoning is already inside output
    return out, unknown


def report(records):
    assignments, usage, owners = {}, {}, {}
    flags, unknown, conflicted = {}, {}, set()

    def flagger(assignment_id):
        return lambda name: flags.setdefault(assignment_id, set()).add(name)

    for number, record in enumerate(records, 1):
        _check(record, number)
        aid = record["assignment_id"]
        if record["type"] == "assignment":
            merged = assignments.setdefault(aid, {})
            for key, value in record.items():
                if value is None or key == "type":
                    continue
                if key in merged and (merged[key] != value or type(merged[key]) is not type(value)):
                    flagger(aid)("assignment_conflict")  # the later value is used
                merged[key] = value
            continue
        key = (record["thread_id"], record["seq"])
        owners.setdefault(record["thread_id"], set()).add(aid)
        if key not in usage:
            usage[key] = record
        elif {k: record.get(k) for k in USAGE_KEYS} != {k: usage[key].get(k) for k in USAGE_KEYS}:
            conflicted.add(record["thread_id"])

    threads = {}
    for (thread_id, _), record in sorted(usage.items(), key=lambda item: item[0]):
        threads.setdefault(thread_id, []).append(record)

    rows = {}

    def add_row(aid, fields):
        rows[aid] = {"assignment_id": aid, "role": fields.get("role", "unknown"),
                     "status": fields.get("status", "unknown"), "replaces": fields.get("replaces"),
                     "first_pass_accepted": fields.get("first_pass_accepted"),
                     "final_accepted": fields.get("final_accepted"),
                     "elapsed_s": fields.get("elapsed_s"), "quota": fields.get("quota", "unknown"),
                     "model": "unknown", "context_checkpoints": 0, **dict.fromkeys(SUMS, 0)}
        for field, name in (("role", "role_missing"), ("status", "status_missing"),
                            ("elapsed_s", "elapsed_missing"), ("quota", "quota_unknown")):
            if fields.get(field, "unknown") == "unknown":
                flagger(aid)(name)
        unknown[aid] = set()

    for aid, fields in assignments.items():
        add_row(aid, fields)
    models = {}
    unattributed = {"threads": 0, "records": 0}
    for thread_id, thread_records in threads.items():
        thread_owners = owners[thread_id]
        requests = [r for r in thread_records if r["kind"] != "context"]
        problem = ("thread_overlap" if len(thread_owners) > 1 else
                   "repeat_conflict" if thread_id in conflicted else
                   "kind_mixed" if len({r["kind"] for r in requests}) > 1 else None)
        for aid in thread_owners:
            if aid not in rows:
                add_row(aid, {})
                flagger(aid)("assignment_missing")
            if problem:
                # Usage that cannot be split or trusted is counted for nobody.
                flagger(aid)(problem)
                unknown[aid].update(SUMS + ("context_checkpoints",))
        if problem:
            unattributed["threads"] += 1
            unattributed["records"] += len(thread_records)
            continue
        aid = next(iter(thread_owners))
        row = rows[aid]
        # A context checkpoint is a context size, not request usage or a turn.
        row["context_checkpoints"] += len(thread_records) - len(requests)
        row["worker_starts"] += 1
        if not requests:
            flagger(aid)("context_only")
            unknown[aid].update(SUMS[1:])
            continue
        sums, thread_unknown = _thread(requests, flagger(aid))
        unknown[aid].update(thread_unknown)
        for name, value in sums.items():
            row[name] += value
        models.setdefault(aid, set()).update(r.get("model") for r in requests)

    for aid, row in rows.items():
        seen = models.get(aid, set())
        # Tokens go to a model only when every record of the assignment names the same one.
        named = seen - {None}
        row["model"] = ("mixed" if len(named) > 1 else
                        "unknown" if not seen or None in seen else named.pop())
        if row["model"] == "mixed":
            flagger(aid)("model_mixed")
        if not row["worker_starts"] and not unknown[aid]:
            flagger(aid)("usage_missing")
            unknown[aid].update(SUMS[1:])
        for name in unknown[aid]:
            row[name] = None
        row["flags"] = sorted(flags.get(aid, ()))

    def group(field):
        names = dict({name: name for name in SUMS}, elapsed_s="elapsed_s_sum")
        groups = {}
        for row in rows.values():
            total = groups.setdefault(row[field], {"assignments": 0, **dict.fromkeys(names.values(), 0)})
            total["assignments"] += 1
            for source, name in names.items():
                # One unknown member makes the whole total unknown.
                total[name] = None if None in (total[name], row[source]) else total[name] + row[source]
        return groups

    def acceptance(field):
        values = [row[field] for row in rows.values()]
        return {"accepted": values.count(True), "rejected": values.count(False),
                "unknown": values.count(None)}

    flag_counts = {}
    for row in rows.values():
        for name in row["flags"]:
            flag_counts[name] = flag_counts.get(name, 0) + 1
    return {
        "note": "Token counts only. null means the measure could not be fully established; "
                "see flags. elapsed_s_sum adds assignments and is not wall time. "
                "No cost or savings can be derived from this report.",
        "assignments": sorted(rows.values(), key=lambda row: row["assignment_id"]),
        "by_role": group("role"), "by_status": group("status"), "by_model": group("model"),
        "first_pass": acceptance("first_pass_accepted"), "final": acceptance("final_accepted"),
        "unattributed": unattributed, "flag_counts": dict(sorted(flag_counts.items())),
    }


def _no_constant(_):
    raise ValueError  # NaN and Infinity are not numbers here


def load(lines):
    records = []
    for number, line in enumerate(lines, 1):
        if line.strip():
            try:
                records.append(json.loads(line, parse_constant=_no_constant))
            except (ValueError, RecursionError):
                raise ValueError(f"line {number}: invalid JSON") from None
    return records


def main(argv):
    if len(argv) != 2:
        print("Usage: assignment_report.py records.jsonl|-", file=sys.stderr)
        return 2
    stream = sys.stdin if argv[1] == "-" else open(argv[1], encoding="utf-8")
    with stream:
        try:
            result = report(load(stream))
        except ValueError as error:
            print(error, file=sys.stderr)
            return 1
    json.dump(result, sys.stdout, indent=2, sort_keys=True, allow_nan=False)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
