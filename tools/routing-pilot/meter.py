"""Optional, local OCX usage reconciliation. No prompts, account IDs or raw logs leave memory."""

import json
import math
import os
import subprocess
import time
from collections import Counter, defaultdict
from pathlib import Path

TOKEN_FIELDS = (
    "inputTokens", "outputTokens", "totalTokens", "cachedInputTokens",
    "cacheReadInputTokens", "cacheCreationInputTokens", "cacheCreation1hInputTokens",
    "reasoningOutputTokens",
)


def count(n):
    return type(n) is int and n >= 0


def tokens(call):
    usage = call.get("usage") or {}
    pair = usage.get("input_tokens"), usage.get("output_tokens")
    return pair if all(map(count, pair)) else None


def timing(call, row):
    stamp, duration = row.get("timestamp"), row.get("durationMs")
    if not (count(stamp) and count(duration) and
            abs(duration - call["seconds"] * 1000) < 500):
        return False
    start, end = call.get("startedMs"), call.get("finishedMs")
    return (count(start) and count(end) and start <= end and
            abs(stamp - start) < 500 and abs(stamp + duration - end) < 500)


def matches(call, row):
    usage = row.get("usage")
    if not isinstance(usage, dict) or tokens(call) is None:
        return False
    pair = usage.get("inputTokens"), usage.get("outputTokens")
    return all(map(count, pair)) and pair == tokens(call)


def settled(row):
    spend = row.get("spend") or {}
    return all(count(spend.get(k)) and spend[k] == n
               for k, n in (("sends", 1), ("settled", 1), ("unresolved", 0)))


def priced(row):
    usd = row.get("estimatedCostUsd")
    return (settled(row) and row.get("usageStatus") == "reported"
            and count(row.get("pricedRequests")) and row["pricedRequests"] == 1
            and type(usd) in (int, float) and math.isfinite(usd) and usd >= 0)


def receipt(row):
    safe = {"timestamp": row["timestamp"], "durationMs": row["durationMs"]}
    for key, fields in [("usage", TOKEN_FIELDS), ("spend", ("sends", "settled", "unresolved"))]:
        source = row.get(key) or {}
        safe[key] = {k: source[k] for k in fields if count(source.get(k))}
    for key, allowed in {
        "requestedEffort": ("medium", "high"), "effectiveEffort": ("medium", "high"),
        "responseServiceTier": ("default", "standard", "priority", "flex"),
        "usageStatus": ("reported", "estimated"),
        "cacheProvenance": ("observed", "synthesized"),
    }.items():
        safe[key] = row.get(key) if row.get(key) in allowed else None
    return safe


def price(row, timeout):
    stamp = row["timestamp"]
    env = {k: v for k, v in os.environ.items() if k.lower() not in ("http_proxy", "https_proxy")}
    env["NO_PROXY"] = "127.0.0.1,localhost"
    try:
        proc = subprocess.run(
            ["ocx", "usage", "--since", str(stamp - 1), "--until", str(stamp + 1), "--json"],
            env=env, capture_output=True, timeout=timeout, check=True,
        )
        summary = json.loads(proc.stdout)["summary"]
        if (count(summary["requests"]) and summary["requests"] == 1 and
                all(count(summary[k]) and summary[k] == row["usage"][k]
                    for k in ("inputTokens", "outputTokens"))):
            candidate = dict(row, estimatedCostUsd=summary.get("estimatedCostUsd"),
                             pricedRequests=summary.get("pricedRequests"))
            if priced(candidate):
                row.update(estimatedCostUsd=candidate["estimatedCostUsd"], pricedRequests=1)
    except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError):
        pass  # No trustworthy price.


def collect(calls):
    """Never infer usage from timestamps alone, or charge an ambiguous row twice."""
    pending = defaultdict(list)
    for key, call in calls.items():
        if not call.get("historical") and tokens(call) and count(call.get("startedMs")):
            pending[call["model"].split("/")[-1]].append(key)
    if not pending:
        return {}
    found, frequencies = defaultdict(list), Counter()
    deadline = time.monotonic() + 25
    try:
        with (Path.home() / ".opencodex" / "usage.jsonl").open("rb") as log:
            size = log.seek(0, os.SEEK_END)
            start = max(0, size - 16 * 1024 * 1024)
            log.seek(start)
            data = log.read(size - start)
            if start:
                data = data.partition(b"\n")[2]
            for line in data.split(b"\n")[:-1]:
                if time.monotonic() >= deadline:
                    return {}
                if not line.strip():
                    continue
                row = json.loads(line)
                for key in pending.get(row.get("model"), ()):
                    if timing(calls[key], row) and matches(calls[key], row):
                        found[key].append(receipt(row))
                        frequencies[row["timestamp"]] += 1
    except (OSError, ValueError, TypeError, AttributeError):
        return {}
    unique = {k: rows[0] for k, rows in found.items()
              if len(rows) == 1 and frequencies[rows[0]["timestamp"]] == 1
              and settled(rows[0]) and rows[0]["usageStatus"] == "reported"}
    for row in unique.values():
        left = deadline - time.monotonic()
        if left > 0:
            price(row, left)
    return unique
