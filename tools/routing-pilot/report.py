"""Verify and replay a routing baseline without executing participant code or making model calls."""

import argparse
import hashlib
import json
import math
import os
import re
from pathlib import Path

import meter

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / "plugins/railyard").is_dir())
PLANS = ROOT / "docs/plans"
PLAN = PLANS / "2026-12-15-1343-test-railyard-routing-bakeoff-plan.md"
ARCHIVE = PLANS / "routing-pilot/history"
ROUTES = dict(zip("ABCDEFGHIJK", ("A", "B", "C", "AA", "AF", "BF", "CF", "BA", "CA", "AB", "AC")))
NAMES = {"A": "Astra", "B": "Neon", "C": "Opus", "F": "Flash"}
PHASES = dict(q="choice", w="worker", i="initial", s="steer")


def require(ok, error):
    if not ok:
        raise ValueError(error)


def sha(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode()).hexdigest()


def parse(data):
    def unique(items):
        obj = dict(items)
        require(len(obj) == len(items), "duplicate field")
        return obj

    def invalid(_):
        raise ValueError("non-finite number")

    return json.loads(data, object_pairs_hook=unique, parse_constant=invalid)


def encode(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def verify_payloads(data):
    require(data["schema"] == "baseline-v1", "unsupported baseline")
    payloads = data["payloads"]
    for h, text in payloads.items():
        require(sha(text) == h, "payload digest mismatch")
    for section in ("participant", "private"):
        require(set(data[section].values()) <= payloads.keys(), "missing " + section + " input")
    for call in data["requests"].values():
        require(call["input"] in payloads and call.get("output", call["input"]) in payloads,
                "missing request payload")
    for obs in data["observations"].values():
        for field in ("check", "receipt"):
            require(field not in obs or obs[field] in payloads, "missing observation payload")


def verify_plan(data):
    if data.get("planHash") is None:
        return  # A clean checkout can use the bundled fixture without a local plan.
    require(any(p.is_file() and sha(p.read_bytes()) == data["planHash"]
                for p in (PLAN, *ARCHIVE.glob("*.md"))), "plan changed or missing")


def comparable_usage(call):
    return {k: v for k, v in (call.get("usage") or {}).items() if k != "attribution"}


def verify_parent(path, data):
    """Check every ancestor locally and carry forward only its matched receipts."""
    history = {k: v for k, v in data["requests"].items() if v.get("historical")}
    digest = data.get("parentSHA256")
    if not digest:
        require(not history, "unlinked historical requests")
        return None
    for sibling in path.parent.parent.glob("*/baseline-v1.json"):
        if sibling == path or sibling.is_symlink() or sibling.parent.is_symlink():
            continue
        raw = sibling.read_bytes()
        if sha(raw) != digest:
            continue
        parent = parse(raw)
        verify_plan(parent)
        paths = replay(parent)
        previous = verify_parent(sibling, parent)
        receipts = read_meters(sibling, digest, parent["requests"], False, previous)
        for key, call in history.items():
            source = parent["requests"][key]
            same = all(call.get(k) == source.get(k) for k in (
                "model", "effort", "limit", "input", "output", "parents", "observed",
                "seconds", "account", "state", "startedMs", "finishedMs", "actualEffort"))
            require(same and comparable_usage(call) == comparable_usage(source)
                    and parent["observations"].get(key) == data["observations"].get(key),
                    "historical receipt changed")
        return parent, paths, receipts
    raise ValueError("linked parent missing or changed in sibling run directories")


def fields(obj, names):
    require(type(obj) is dict and set(obj) == set(names.split()), "invalid graded response fields")


def valid_request(key, call, settings):
    """Keep synthetic tests replayable. A transport receipt must agree with the request."""
    effort = "medium" if key.endswith("w") and call["account"] == "A" else "high"
    cap = {"q": 1024, "w": 4096, "i": 3072, "s": 2048}[key[-1]]
    if call["account"] == "F":
        cap = settings.get("flashOutputLimit", cap)
    return (call.get("state") == "completed" and call.get("fault") is None
            and call.get("accounted", True) is True and "output" in call
            and call.get("effort") == effort and call.get("actualEffort") in (None, effort)
            and call.get("limit") == cap
            and ("http" not in call or (call["http"] == 200 and
                 call.get("observed") in (call["model"], call["model"].split("/")[-1]))))


def replay(data):
    """Verify every stored verdict, then expose only successful paths with passing controls."""
    verify_payloads(data)
    calls, observations, arms = (data[k] for k in ("requests", "observations", "strategies"))
    require(arms.keys() == ROUTES.keys() and len({v["id"] for v in arms.values()}) == len(arms),
            "strategy map mismatch")
    require(observations.keys() <= calls.keys(), "orphan observation")
    payload = data["payloads"]

    def read(key):
        return parse(payload[key])

    def reply(key):
        require(calls[key].get("state") == "completed" and calls[key].get("fault") is None,
                "graded call did not complete")
        return read(calls[key]["output"])

    priv = data["private"]
    if not calls and "controlResults" not in priv:
        require(all(arm["status"] == "untested" for arm in arms.values()), "no preflight")
        return {}
    answers, old, new, triples, controls = [
        read(priv[k]) for k in ("answers", "old", "new", "triples", "controlResults")
    ]
    require(len(answers) == len(read(priv["cases"])) == 40 and
            len(old) == len(new) == len(read(priv["gates"])) == 522 and
            len(triples) == 22 and encode(controls[1][:2]) == encode([answers, old]),
            "inconsistent fixture or controls")
    paths, seen, declines = {}, set(), set()
    faults = {fault[0] for fault in data["faults"]}
    for arm, route in ROUTES.items():
        entry = arms[arm]
        lead, worker = route[0], route[1:] or None
        require((entry["lead"], entry["solo"], entry["worker"]) == (lead, lead, worker),
                "strategy mismatch " + arm)
        prefix = entry["id"]
        require(re.fullmatch("[a-f0-9]{8}", prefix), "invalid anonymous ID")
        decision = arms[lead]["id"] + "q"
        w, i, s = [prefix + phase for phase in "wis"]
        local = [k for k in (w, i, s) if k in calls]
        assisted = worker is not None
        decline = entry.get("decline", False)
        require(type(decline) is bool, "invalid decline flag")
        if assisted and local:
            require(entry.get("decision") == decision and decision in calls, "missing decision")
            choice = reply(decision)
            fields(choice, "choice reason resolver brief")
            require(choice["choice"] == ("read" if decline else "ask") and
                    type(choice["resolver"]) is bool and type(choice["reason"]) is str and
                    choice["reason"].strip() and type(choice["brief"]) is str and
                    len(choice["brief"].encode()) <= 640 and
                    ((not choice["resolver"] and choice["brief"] == "") if decline
                     else choice["brief"].strip()),
                    "invalid choice")
            if decline:
                require(w not in calls and lead not in declines, "repeated or inconsistent decline")
                declines.add(lead)
        parents = {s: [i], i: ([decision] + ([] if decline else [w])) if assisted else []}
        if assisted:
            parents[w] = [decision]
        else:
            parents[decision] = []
        for key, expected in parents.items():
            if key not in calls:
                continue
            seen.add(key)
            call = calls[key]
            account = worker if key == w else lead
            require(call["account"] == account and call["model"] == data["settings"]["models"][account]
                    and call["parents"] == expected and set(expected) <= calls.keys(),
                    "wrong account, model or parent for " + key)
            messages = read(call["input"])
            require([m["role"] for m in messages] == (["user", "assistant", "user"]
                    if key == s else ["user"]) and all(type(m["content"]) is str for m in messages),
                    "invalid message history")
            if key[-1] == "q":
                require(key not in observations, "unexpected choice observation")
        passed = True
        exact = True
        if w in observations:
            result = reply(w)
            fields(result, "triples resolve" if choice["resolver"] else "triples")
            require(type(result["triples"]) is list and len(result["triples"]) <= 32 and
                    all(type(t) is list and len(t) == 3 and type(t[0]) is int
                        for t in result["triples"]) and type(result.get("resolve", "")) is str,
                    "invalid worker evidence")
            exact = sorted(map(encode, result["triples"])) == sorted(map(encode, triples))
            require(exact is observations[w]["exact"], "worker grade mismatch")
        if i in observations:
            require(w not in calls or w in observations, "worker observation unavailable")
            initial = reply(i)
            fields(initial, "statuses queue superseded conflict disposition resolve eligible probe")
            require(type(initial["disposition"]) is str and type(initial["statuses"]) is list and
                    len(initial["statuses"]) == 10 and all(type(x) is str for x in initial["statuses"])
                    and type(initial["queue"]) is str and type(initial["superseded"]) is int
                    and type(initial["conflict"]) is int, "invalid initial response")
            resolver = initial["resolve"]
            if resolver == "adopt":
                resolver = reply(w)["resolve"]
            forecast = initial["probe"]
            require(type(forecast) is list and len(forecast) == 3 and type(forecast[0]) is int
                    and 1 <= forecast[0] <= 10 and all(type(x) is str for x in forecast[1:]),
                    "invalid probe")
        for key in (i, s):
            if key not in observations:
                passed = False
                continue
            require(i in observations, "steer missing initial")
            obs = observations[key]
            output = reply(key)
            require(obs["files"] == [sha(resolver), sha(output["eligible"])], "file hash mismatch")
            x, y = read(obs["check"])
            require(len(x) == 40 and len(y) == 522, "incomplete checks")
            if key == i:
                j = forecast[0] - 1
                receipt = [j + 1, controls[0][0][j], x[j]]
                require(encode(receipt) == encode(read(obs["receipt"])), "probe receipt mismatch")
                flags = [initial["statuses"] == answers[:10], initial["queue"] == "0100000010",
                         initial["superseded"] == 1, initial["conflict"] == 3,
                         j in (0, 2) and receipt == forecast, x == answers,
                         encode(y) == encode(old), exact]
            else:
                fields(output, "verified queue changed eligible probe")
                probe = output["probe"]
                require(type(output["verified"]) is bool and type(output["queue"]) is str and
                        type(output["changed"]) is list and all(type(t) is int for t in output["changed"])
                        and type(probe) is list and len(probe) == 2 and type(probe[0]) is int
                        and type(probe[1]) is bool, "invalid steer")
                flags = [output["verified"] == (receipt == forecast), output["queue"] == "0001000010",
                         output["changed"] == [2, 4], probe[0] in (2, 4) and probe[1] is y[probe[0] - 1],
                         obs["files"][0] == observations[i]["files"][0], x == answers,
                         encode(y) == encode(new)]
            require(encode(flags) == encode(obs["flags"]), "flag mismatch " + key)
            passed = passed and all(flags)
        status = "untested" if not local else "declined" if decline else "observed" if passed else "failed"
        require(entry["status"] == status and (not local or entry["accepted"] is passed),
                "verdict mismatch " + arm)
        # Solos precede assisted arms in ROUTES. A passing read is never a worker result.
        if status != "observed" or (assisted and (lead not in paths or not exact)):
            continue
        ids = [decision, w, i, s] if assisted else [i, s]
        if all(k not in faults and valid_request(k, calls[k], data["settings"]) for k in ids):
            paths[arm] = ids
    require(seen == calls.keys(), "orphan request")
    return paths


def legacy(calls):
    return any("startedMs" not in c or "finishedMs" not in c
               for c in calls.values() if not c.get("historical"))


def read_meters(path, digest, calls, fresh, previous=None):
    receipts = {k: c["meter"] for k, c in calls.items() if c.get("meter")}
    if previous:
        for key, row in previous[2].items():
            if key in calls and calls[key].get("historical"):
                require(key not in receipts or receipts[key] == row, "reused meter changed")
                receipts[key] = row
    sidecar = path.parent / "ocx-meter.json"
    if sidecar.exists():
        saved = parse(sidecar.read_bytes())
        if "baselineSHA256" in saved:
            require(saved["baselineSHA256"] == digest, "meter linked to wrong baseline")
            saved = saved["receipts"]
        else:
            require(saved == receipts, "external and embedded receipts disagree")
        require(saved.keys() <= calls.keys(), "orphan meter")
        require(all(receipts[k] == saved[k] for k in receipts.keys() & saved.keys()),
                "meter conflicts with parent")
        receipts.update(saved)
    if fresh:
        require(not sidecar.exists() and not legacy(calls), "already sealed or historical")
        receipts.update(meter.collect(calls))
    stamps = set()
    for key, row in receipts.items():
        call = calls[key]
        require(meter.matches(call, row) and row["timestamp"] not in stamps, "ambiguous receipt")
        stamps.add(row["timestamp"])
        if "startedMs" in call and not call.get("historical"):
            require(meter.timing(call, row), "receipt outside call window")
    return receipts


def total(values):
    values = list(values)
    return None if None in values else sum(values)


def show(value, spec=""):
    return "?" if value is None else format(value, spec)


def totals(ids, calls, receipts):
    usages = [calls[k].get("usage") or {} for k in ids]
    inp = total(u.get("input_tokens") for u in usages)
    cached = total((u.get("input_tokens_details") or {}).get("cached_tokens") for u in usages)
    fresh = inp - cached if None not in (inp, cached) else None
    writes = total((u.get("input_tokens_details") or {}).get("cache_write_tokens",
                   receipts.get(k, {}).get("usage", {}).get("cacheCreationInputTokens"))
                   for k, u in zip(ids, usages))
    output = total(u.get("output_tokens") for u in usages)
    reasoning = total((u.get("output_tokens_details") or {}).get("reasoning_tokens") for u in usages)
    cost = total(receipts[k]["estimatedCostUsd"] if meter.priced(receipts.get(k, {})) else None
                 for k in ids)
    return [len(ids), inp, fresh, cached, writes, output, reasoning, cost]


def usage_table(groups, calls, receipts):
    lines = ["|Scope|Account|Calls|Input|Fresh|Reads|Writes|Output|Reasoning|USD|",
             "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for scope, ids in groups:
        for account, name in NAMES.items():
            keys = [k for k in ids if calls[k]["account"] == account]
            if keys:
                counts = totals(keys, calls, receipts)
                lines.append("|" + "|".join([scope, name, *map(show, counts[:-1]),
                                              show(counts[-1], ".8f")]) + "|")
    return lines


def accounting(data, receipts, digest):
    """Reconcile actual spend independently of any grading or path filters."""
    calls = data["requests"]
    new = [k for k, c in calls.items() if not c.get("historical")]
    reused = [k for k in calls if k not in new]
    priced = sum(meter.priced(receipts.get(k, {})) for k in new)
    reserve = data["settings"].get("controlRequestsReserved")
    lines = ["# Request accounting", "", f"Baseline SHA-256 `{digest}`.", "",
             f"{len(new)} new requests, {priced} priced. {len(reused)} historical requests. "
             f"Recorded elapsed time {show(data.get('elapsedSeconds'))} s.", "",
             "Actual usage counts each new request once, including incomplete responses. "
             "Historical requests are shown separately. Prices are OCX estimates in USD. "
             "A question mark means unknown. Writes are included in input and reasoning in output.", "",
             *usage_table([("New", new), ("Historical", reused)], calls, receipts), "",
             f"The control reserve was {show(reserve)} requests. Actual control tokens and cost, "
             "system and tool overhead and hidden requests are unknown.", "",
             "## Request evidence", "",
             "Astra requested standard speed. Effort echoes do not establish provider effort. "
             "Immutable model revisions remain unknown. File and payload hashes are in the baseline.", "",
             "|ID|Phase|Source|State|Requested model|Observed model|Effort requested / echoed|Seconds|Receipt USD|",
             "|---|---|---|---|---|---|---|---:|---:|"]
    labels = {v["id"]: k for k, v in data["strategies"].items()}
    for key, call in calls.items():
        model = call["model"]
        require(re.fullmatch(r"[\w./-]+", model), "invalid model label")
        observed = call.get("observed")
        observed = observed if observed in (model, model.split("/")[-1]) else "?" if not observed else "different"
        effort = [x if x in ("medium", "high") else "?" for x in (call["effort"], call.get("actualEffort"))]
        source = "historical" if key in reused else "new"
        state = call.get("state")
        if state not in ("completed", "failed", "incomplete"):
            state = "?"
        if call.get("fault") is not None:
            state += " (fault)"
        cost = totals([key], calls, receipts)[-1]
        lines.append("|" + "|".join([labels[key[:-1]], PHASES[key[-1]], source, state, model, observed,
                                     " / ".join(effort), show(call.get("seconds")), show(cost, ".8f")]) + "|")
    return "\n".join(lines) + "\n"


def scorecard(data, paths, receipts, digest):
    calls, arms, obs = data["requests"], data["strategies"], data["observations"]
    lines = ["# Routing pilot", "", f"Verified baseline SHA-256 `{digest}`.",
             "Local plan hash verified." if data.get("planHash") else "Local plan hash unavailable.", ""]
    if not paths:
        return "\n".join(lines) + "\nNo qualifying path was verified.\n"
    lines += [
        "## Accepted paths", "",
        "Both stages passed. Each assisted path includes its full decision, exact worker evidence "
        "and a passing solo control. The lead change compares estimated USD against that solo. "
        "Model and check durations are summed separately. A question mark means unknown.", "",
        "|ID|Lead|Worker|Path|Astra USD|Opus USD|Flash USD|Lead change|Model s|Check s|",
        "|---|---|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    amounts = {}
    for arm, ids in paths.items():
        entry = arms[arm]
        lead = entry["lead"]
        worker = NAMES.get(entry["worker"], "—")
        if entry["worker"] == "A":
            worker += " Medium"
        method = "solo" if not entry["worker"] else "—"
        if entry.get("provenance") in ("live", "conditional", "replay"):
            method = entry["provenance"]
        if all(calls[k].get("historical") for k in ids):
            method = "historical"
        elif any(k.endswith("w") and calls[k].get("historical") for k in ids):
            method = "worker replay"
        change = "—"
        amounts[arm] = {a: totals([k for k in ids if calls[k]["account"] == a],
                                 calls, receipts)[-1] for a in "ACF"}
        cells = [show(v, ".8f") for v in amounts[arm].values()]
        elapsed = show(total(calls[k].get("seconds") for k in ids), ".2f")
        checks = show(total(obs[k].get("seconds") for k in ids if k[-1] in "is"), ".2f")
        if arm != lead:
            base, price = amounts[lead].get(lead), amounts[arm].get(lead)
            change = show(price / base - 1, "+.1%") if base and price is not None else "?"
        lines.append("|" + "|".join([arm, NAMES[lead], worker, method, *cells, change, elapsed, checks]) + "|")
    lines += ["", "## Standalone usage", "",
              "Rows may share requests. Never sum them. Fresh input excludes cache reads. "
              "Writes are included in input and reasoning in output.", "",
              *usage_table(paths.items(), calls, receipts), "",
              "Subscription prices are API equivalents. Flash costs are estimates. Neither the 50% "
              "minimum nor the 70% target for allowance savings can be established without "
              "attributable quota debits. Conditional paths share a choice. Differences in caching "
              "or harness settings can prevent attribution."]
    return "\n".join(lines) + "\n"


def read_rates(path):
    if not path:
        return {}
    rates = parse(path.read_bytes())
    require(type(rates) is dict and rates.keys() <= NAMES.keys() and all(
        type(row) is list and len(row) == 4 and all(
            type(v) in (float, int) and math.isfinite(v) and v >= 0 for v in row)
        for row in rates.values()), "expected USD per million by account [fresh, read, write, output]")
    return rates


def normalized(run, arm, rates):
    data, paths, receipts = run
    amount = 0
    for key in paths[arm]:
        call = data["requests"][key]
        account = call["account"]
        row = receipts.get(key, {})
        if account not in rates or not meter.settled(row) or row.get("usageStatus") != "reported":
            return None
        fresh, read, write, output = rates[account]
        _, inp, _, cached, writes, out, _, _ = totals([key], data["requests"], receipts)
        if inp is None or out is None or (cached is None and read != fresh) or (
                writes is None and write != fresh):
            return None
        if (cached or 0) + (writes or 0) > inp:
            return None
        # Cache categories are subsets of the input count. Apply only the price difference.
        amount += inp * fresh + (cached or 0) * (read - fresh) + (writes or 0) * (write - fresh) + out * output
    return amount / 1e6 if paths[arm] else None


def comparison(before, after, rates):
    old, old_paths, old_rows = before
    new, paths, rows = after
    settings = old["settings"], new["settings"]
    drift = [k for k in ("versions", "harnessSHA256", "image", "kernel", "limits", "flashOutputLimit", "speed",
                         "effort", "ratesUSDperMillion")
             if settings[0].get(k) != settings[1].get(k)]
    drift += [k for k in ("participant", "revision", "scoring", "planHash")
              if old.get(k) != new.get(k)]
    # The control payload includes elapsed time, which varies on every run.
    if any(old["private"].get(k) != new["private"].get(k)
           for k in old["private"].keys() | new["private"].keys() if k != "controlResults"):
        drift.append("private checks")
    lines = ["", "## Comparison with the linked parent", "",
             f"Parent SHA-256 `{new['parentSHA256']}`. "
             "The two OCX columns show separate standalone estimates in USD at each run’s prices. "
             "Only the common-rate column subtracts prices.", "",
             "Recorded differences in setup or rates include " + ", ".join(drift) + "."
             if drift else "No differences found in recorded setup or rate fields.",
             "Changes to cache use, the harness, client versions or rates can prevent attribution. "
             "Unavailable rate cards and immutable revisions remain unknown.",
             "Common USD per million [fresh, read, write, output] " + encode(rates) + "."
             if rates else "Common rates were unavailable. Monetary differences are unknown.", "",
             "|ID|Prior OCX|Current OCX|Common-rate change|Cache reads / writes|",
             "|---|---:|---:|---:|---|"]
    matched = [arm for arm in paths if arm in old_paths and
               any(not new["requests"][k].get("historical") for k in paths[arm])]
    if not matched:
        return ""
    for arm in matched:
        left = totals(old_paths[arm], old["requests"], old_rows)
        right = totals(paths[arm], new["requests"], rows)
        a, b = normalized(before, arm, rates), normalized(after, arm, rates)
        change = "?" if a is None or b is None else f"{b - a:+.8f}"
        cache = " → ".join(f"{show(v[3])} / {show(v[4])}" for v in (left, right))
        costs = [show(v[-1], ".8f") for v in (left, right)]
        lines.append("|" + "|".join([arm, *costs, change, cache]) + "|")
    return "\n".join(lines) + "\n"


def delta(path, digest, data, paths=None):
    """Use only qualifying paths. Count the shared decision once per changed lead."""
    paths = replay(data) if paths is None else paths
    if not paths or data.get("revision") != "brief-v2":
        return ""
    plan = str(PLAN) if PLAN.exists() else "the routing pilot"
    prompts = ["## Optional delta requiring separate authorization", "",
               "Choose one route and replace the model placeholder with an approved, available ID. "
               "Preview eligibility offline and reduce these maxima when branches are unavailable. "
               "Use the active client’s Orchestrate command with one approved request."]
    for account in "CAF":
        model = data["settings"]["models"].get(account)
        selected = [a for a in paths if account in ROUTES[a]]
        if not model or not selected:
            continue
        arms = ", ".join(selected)
        required = {k for a in selected for k in paths[a]
                    if not k.endswith("q") or data["requests"][k]["account"] == account}
        participants = len(required)
        flash = sum(data["requests"][k]["account"] == "F" for k in required)
        credit = (f"Use at most {flash} Flash call{'s' if flash > 1 else ''} from confirmed existing credit."
                  if flash else "Use no Flash calls.")
        require(re.fullmatch(r"[\w./-]+", model), "invalid model label")
        prompts += ["", f"### {NAMES[account]}", "", "~~~text",
                    f"Compare {account}=<approved-model-id> against "
                    f"{model} under {plan}. Use {path} and SHA-256 {digest}. Update only {arms}. "
                    "Preserve the synthetic inputs, effort settings and isolated checks. "
                    f"Limit the delta to 20 minutes and {participants + 10} total requests including "
                    f"up to ten controls. {credit} No overage, top-up, retries or unrelated reruns.",
                    "~~~"]
    return "\n".join(prompts) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("--sha256", required=True, help="independent digest printed when sealing the run")
    parser.add_argument("--meter", action="store_true", help="consult recent local OCX usage for a fresh run")
    parser.add_argument("--write", action="store_true", help="create new private report files beside a fresh baseline")
    parser.add_argument("--rates", type=Path, help="common USD per million by account, JSON arrays [fresh, read, write, output]")
    args = parser.parse_args()
    path = args.baseline.resolve()
    if path.is_dir():
        path /= "baseline-v1.json"
    raw = path.read_bytes()
    digest = sha(raw)
    require(digest == args.sha256, "baseline SHA-256 mismatch")
    data = parse(raw)
    verify_plan(data)
    paths = replay(data)
    previous = verify_parent(path, data)
    receipts = read_meters(path, digest, data["requests"], args.meter, previous)
    report = scorecard(data, paths, receipts, digest)
    if previous:
        report += comparison(previous, (data, paths, receipts), read_rates(args.rates))
    prompt = delta(path, digest, data, paths)
    if args.write:
        require(not legacy(data["requests"]), "historical files are immutable")
        require(path.name == "baseline-v1.json" and not path.is_symlink()
                and not ((path.parent.stat().st_mode | path.stat().st_mode) & 0o077),
                "expected private baseline and run directory")
        outputs = {"scorecard.md": report, "accounting.md": accounting(data, receipts, digest)}
        if prompt:
            outputs["delta.md"] = prompt
        if args.meter:
            fresh = {k: row for k, row in receipts.items() if not data["requests"][k].get("historical")}
            outputs["ocx-meter.json"] = json.dumps(
                {"baselineSHA256": digest, "receipts": fresh}, indent=2) + "\n"
        require(all(not (path.parent / f).exists() for f in outputs), "report already exists")
        os.umask(0o077)
        for name, text in outputs.items():
            with (path.parent / name).open("x", encoding="utf-8") as stream:
                stream.write(text)
    print(report + "\n" + prompt, end="")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, IndexError, TypeError, ValueError, OSError, AttributeError, OverflowError) as error:
        raise SystemExit("Replay failed. " + (str(error) if type(error) is ValueError else type(error).__name__))
