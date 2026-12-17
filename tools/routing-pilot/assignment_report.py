#!/usr/bin/env python3
"""Summarize sanitized, caller-attributed assignment and usage records.

Reads JSON Lines and prints a JSON report of token counts. It reads no logs,
stores nothing, calls nothing and never prices or compares usage.
"""
import json
import sys

ROLES = {"lead", "implementation", "review", "support", "repair"}
STATUSES = {"completed", "failed", "replaced"}
ASSIGNMENT_KEYS = {"type", "assignment_id", "role", "status", "replaces",
                   "first_pass_accepted", "final_accepted", "elapsed_s", "quota"}
USAGE_KEYS = {"type", "assignment_id", "thread_id", "seq", "kind", "input_tokens",
              "cached_input_tokens", "cache_source", "output_tokens",
              "reasoning_tokens", "model"}
COUNTERS = ("input_tokens", "cached_input_tokens", "output_tokens")
SUMS = ("worker_starts", "turns", "input_tokens", "first_uncached_input",
        "later_uncached_input", "output_tokens")


def _check(record, number):
    # Errors name the line and field only, never the record content.
    def bad(field):
        return ValueError(f"record {number}: invalid {field}")
    if not isinstance(record, dict):
        raise bad("record")
    kind = record.get("type")
    keys = {"assignment": ASSIGNMENT_KEYS, "usage": USAGE_KEYS}.get(kind)
    if keys is None:
        raise bad("type")
    if set(record) - keys:
        raise bad("key")
    for field in ("assignment_id", "thread_id", "replaces", "model"):
        value = record.get(field)
        required = field == "assignment_id" or (kind == "usage" and field == "thread_id")
        if (value is None and required) or (value is not None and not isinstance(value, str)):
            raise bad(field)
    if kind == "assignment":
        if record.get("role") not in ROLES | {None}:
            raise bad("role")
        if record.get("status") not in STATUSES | {None}:
            raise bad("status")
        if record.get("quota") not in ("known", "unknown", None):
            raise bad("quota")
        for field in ("first_pass_accepted", "final_accepted"):
            if record.get(field) not in (True, False, None):
                raise bad(field)
        elapsed = record.get("elapsed_s")
        if elapsed is not None and (isinstance(elapsed, bool)
                                    or not isinstance(elapsed, (int, float)) or elapsed < 0):
            raise bad("elapsed_s")
        return
    if record.get("kind") not in ("cumulative", "delta"):
        raise bad("kind")
    if record.get("cache_source") not in ("bridge_unknown", None):
        raise bad("cache_source")
    for field in ("seq",) + COUNTERS + ("reasoning_tokens",):
        value = record.get(field)
        if value is None and field != "seq":
            continue
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise bad(field)


def _thread(records, flag):
    """Sum one thread's usage. Cumulative checkpoints become deltas."""
    out = dict.fromkeys(SUMS[1:], 0)
    base = dict.fromkeys(COUNTERS, 0)
    base_uncached = 0
    previous = None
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
        known = None not in (values["input_tokens"], values["cached_input_tokens"])
        uncached = values["input_tokens"] - values["cached_input_tokens"] if known else None
        step = values
        if record["kind"] == "cumulative":
            if tuple(values.values()) == previous:
                continue  # the same checkpoint seen again after a reconnect
            previous = tuple(values.values())
            decreased = any(v is not None and v < base[k] for k, v in values.items())
            step = {k: None if decreased or v is None else v - base[k] for k, v in values.items()}
            base.update({k: v for k, v in values.items() if v is not None})
            # Uncached input is the change since the last checkpoint where both
            # input and cache were known, so gaps keep the total correct.
            delta = None if decreased or None in (uncached, base_uncached) else uncached - base_uncached
            if decreased:
                flag("counter_decrease")
                base_uncached = uncached
            elif uncached is not None:
                base_uncached = uncached
            uncached = delta
        if uncached is not None and uncached < 0:
            flag("cached_exceeds_input")
            uncached = None
        out["turns"] += 1
        out["input_tokens"] += step["input_tokens"] or 0
        out["output_tokens"] += step["output_tokens"] or 0  # reasoning is already inside output
        if uncached is not None:
            out["first_uncached_input" if position == 0 else "later_uncached_input"] += uncached
    return out


def report(records):
    assignments, usage, owners = {}, {}, {}
    flags = {}

    def flagger(assignment_id):
        return lambda name: flags.setdefault(assignment_id, set()).add(name)

    for number, record in enumerate(records, 1):
        _check(record, number)
        aid = record["assignment_id"]
        if record["type"] == "assignment":
            assignments.setdefault(aid, {}).update(
                {k: v for k, v in record.items() if v is not None and k != "type"})
            continue
        key = (record["thread_id"], record["seq"])
        owners.setdefault(record["thread_id"], set()).add(aid)
        if key not in usage:
            usage[key] = record
        elif {k: record.get(k) for k in USAGE_KEYS} != {k: usage[key].get(k) for k in USAGE_KEYS}:
            flagger(aid)("repeat_conflict")  # the first record is kept

    threads = {}
    for (thread_id, _), record in sorted(usage.items(), key=lambda item: item[0]):
        threads.setdefault(thread_id, []).append(record)

    rows = {}
    for aid, fields in assignments.items():
        rows[aid] = {"assignment_id": aid, "role": fields.get("role", "unknown"),
                     "status": fields.get("status", "unknown"), "replaces": fields.get("replaces"),
                     "first_pass_accepted": fields.get("first_pass_accepted"),
                     "final_accepted": fields.get("final_accepted"),
                     "elapsed_s": fields.get("elapsed_s"), "quota": fields.get("quota", "unknown"),
                     "model": "unknown", **dict.fromkeys(SUMS, 0)}
        for field, name in (("role", "role_missing"), ("status", "status_missing"),
                            ("elapsed_s", "elapsed_missing")):
            if field not in fields:
                flagger(aid)(name)
        if rows[aid]["quota"] == "unknown":
            flagger(aid)("quota_unknown")
    models = {}
    unattributed = {"threads": 0, "records": 0}
    for thread_id, thread_records in threads.items():
        thread_owners = owners[thread_id]
        problem = ("thread_overlap" if len(thread_owners) > 1 else
                   "kind_mixed" if len({r["kind"] for r in thread_records}) > 1 else None)
        for aid in thread_owners:
            if aid not in rows:
                rows[aid] = {"assignment_id": aid, "role": "unknown", "status": "unknown",
                             "replaces": None, "first_pass_accepted": None,
                             "final_accepted": None, "elapsed_s": None, "quota": "unknown",
                             "model": "unknown", **dict.fromkeys(SUMS, 0)}
                flagger(aid)("assignment_missing")
                flagger(aid)("quota_unknown")
            if problem:
                flagger(aid)(problem)
        if problem:
            # Usage that cannot be split or trusted is counted for nobody.
            unattributed["threads"] += 1
            unattributed["records"] += len(thread_records)
            continue
        aid = next(iter(thread_owners))
        sums = _thread(thread_records, flagger(aid))
        rows[aid]["worker_starts"] += 1
        for name, value in sums.items():
            rows[aid][name] += value
        models.setdefault(aid, set()).update(r.get("model") for r in thread_records)

    for aid, row in rows.items():
        seen = models.get(aid, set())
        # Tokens go to a model only when every record of the assignment names the same one.
        row["model"] = "unknown" if not seen or None in seen else seen.pop() if len(seen) == 1 else "mixed"
        if row["model"] == "mixed":
            flagger(aid)("model_mixed")
        row["flags"] = sorted(flags.get(aid, ()))

    def group(field):
        groups = {}
        for row in rows.values():
            total = groups.setdefault(row[field], {"assignments": 0, "elapsed_s_sum": 0,
                                                   **dict.fromkeys(SUMS, 0)})
            total["assignments"] += 1
            total["elapsed_s_sum"] += row["elapsed_s"] or 0
            for name in SUMS:
                total[name] += row[name]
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
        "note": "Token counts only. Sums are lower bounds where flags report missing or "
                "excluded data. elapsed_s_sum adds assignments and is not wall time. "
                "No cost or savings can be derived from this report.",
        "assignments": sorted(rows.values(), key=lambda row: row["assignment_id"]),
        "by_role": group("role"), "by_status": group("status"), "by_model": group("model"),
        "first_pass": acceptance("first_pass_accepted"), "final": acceptance("final_accepted"),
        "unattributed": unattributed, "flag_counts": dict(sorted(flag_counts.items())),
    }


def main(argv):
    if len(argv) != 2:
        print("Usage: assignment_report.py records.jsonl|-", file=sys.stderr)
        return 2
    stream = sys.stdin if argv[1] == "-" else open(argv[1], encoding="utf-8")
    with stream:
        try:
            records = []
            for number, line in enumerate(stream, 1):
                if line.strip():
                    try:
                        records.append(json.loads(line))
                    except ValueError:
                        raise ValueError(f"line {number}: invalid JSON") from None
            result = report(records)
        except ValueError as error:
            print(error, file=sys.stderr)
            return 1
    json.dump(result, sys.stdout, indent=2, sort_keys=True)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
