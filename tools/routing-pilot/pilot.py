#!/usr/bin/env python3
"""Run a fresh pilot or a single-model delta. Offline modes never send model requests."""

import argparse
import concurrent.futures as cf
import http.client
import json
import math
import os
import re
import socket
import subprocess as sp
import sys
import threading
import time
import traceback
import uuid
from collections import Counter
from pathlib import Path as P

import runner
from fixture import (
    answers,
    card,
    cases,
    eligible,
    gates,
    goodeligible,
    goodresolve,
    keys,
    ledger,
    new,
    old,
    plan,
    resolve,
    root,
    statuses,
    steer,
    triples,
)
from runner import digest, enc, js, kd, sha

clock = time.monotonic
models = {
    "A": "gpt-6.3-astra",
    "C": "anthropic/claude-opus-5-6",
    "F": "Abliterator/deepseek-v4.1-flash-abliterated",
}
slots = [
    "AiA CiC",
    "AsA CsC",
    "AqA CqC",
    "IwA KwC EwF",
    "KiA IiC GwF",
    "KsA IsC",
    "EiA GiC",
    "EsA GsC",
    "DwA",
    "DiA",
    "DsA",
]
caps = {"A": 11, "C": 8, "F": 2}
limits = {"w": 4096, "q": 1024, "i": 3072, "s": 2048}
offsets = {"A": 0, "C": 2, "F": 6}
control = 10


def schedule(seconds, allow_no_flash=False):
    if seconds >= 550:
        return slots[:]
    if seconds >= 400:
        return slots[:8]
    if seconds >= 300 and allow_no_flash:
        return [row.split(" EwF")[0].split(" GwF")[0] for row in slots[:6]]
    raise RuntimeError("insufficient time for approved schedule")


def quota():
    q = sp.check_output(
        ["ocx", "account", "list", "openai", "--quota", "--json"],
        stderr=sp.DEVNULL,
        timeout=10,
    )
    info = json.loads(
        sp.check_output(
            [
                "node",
                "plugins/railyard/skills/orchestrate/scripts/quota.mjs",
                "routine",
            ],
            cwd=root,
            input=q,
            stderr=sp.DEVNULL,
            timeout=4,
        )
    )
    if info["mode"] not in ("balanced", "prefer-alternates"):
        raise RuntimeError("quota")
    return min(clock() + 275, clock() + info["reset"] - time.time())


def destination():
    parent = root / "docs/plans/railyard-routing-baselines"
    parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    dest = parent / time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
    path = dest / "baseline-v1.json"
    assert parent.resolve() == parent and parent.stat().st_mode & 0o077 == 0
    assert (
        sp.run(
            ["git", "check-ignore", "-q", str(path)], cwd=root, timeout=3, check=False
        ).returncode
        == 0
    )
    if plan is not None:
        archive = root / "docs/plans/routing-pilot/history"
        archive.mkdir(parents=True, mode=0o700, exist_ok=True)
        snapshot = archive / (sha(plan) + ".md")
        assert archive.resolve() == archive and not snapshot.is_symlink()
        if not snapshot.exists():
            with snapshot.open("xb") as stream:
                stream.write(plan)
        assert snapshot.read_bytes() == plan
    dest.mkdir(mode=0o700)
    return path


def check_baseline(z):
    assert all(sha(s) == h for h, s in z["payloads"].items())
    for h in list(z["participant"].values()) + list(z["private"].values()):
        assert h in z["payloads"]
    for v in z["requests"].values():
        for k in ("input", "output"):
            if k in v:
                assert v[k] in z["payloads"]
        assert all(i in z["requests"] for i in v["parents"])
    for v in z["observations"].values():
        for k in ("check", "receipt"):
            if k in v:
                assert v[k] in z["payloads"]
    for v in z["strategies"].values():
        if "accepted" in v:
            passed = all(
                all(z["observations"].get(v["id"] + k, {}).get("flags", [False]))
                for k in ["i", "s"]
            )
            assert v["accepted"] == passed and (
                v["status"] == "declined" or (v["status"] == "observed") == passed
            )


def totals(calls):
    result = {}
    for x in calls:
        u = x.get("usage") or {}
        v = result.setdefault(x["account"], [0] * 6)
        for j, y in enumerate(
            [
                1,
                u.get("input_tokens"),
                (u.get("input_tokens_details") or {}).get("cached_tokens"),
                u.get("output_tokens"),
                (u.get("output_tokens_details") or {}).get("reasoning_tokens"),
                int(not u),
            ]
        ):
            v[j] += y or 0
    return result


def meter_fields(usage):
    # Keep numeric counts only. Provider attribution can include opaque identifiers.
    if not isinstance(usage, dict):
        return {}
    return {
        k: (meter_fields(v) if isinstance(v, dict) else v)
        for k, v in usage.items()
        if re.fullmatch(r"[a-z_]*tokens(?:_details)?", k)
        and (isinstance(v, dict) or type(v) == int and v >= 0)
    }


def exchange(body, rec, id):
    assert body["max_output_tokens"] == rec["limit"]
    if rec["account"] == "F":
        assert id[-1] == "w" and rec["limit"] in (4096, 8192)
    else:
        assert id[-1] in limits and limits[id[-1]] == rec["limit"]
    token = json.loads((P.home() / ".codex/auth.json").read_text())["tokens"][
        "access_token"
    ]
    assert type(token) == str and token and not any(c.isspace() for c in token)
    c = http.client.HTTPConnection("127.0.0.1", 10100, timeout=5)
    deadline = clock() + 29
    c.connect()
    sock = c.sock

    def cancel():
        try:
            sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    timer = threading.Timer(max(0, deadline - clock()), cancel)
    timer.start()
    try:
        sock.settimeout(max(0.01, deadline - clock()))
        c.request(
            "POST",
            "/v1/responses",
            enc(body).encode(),
            {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + token,
                "Accept": "text/event-stream",
            },
        )
        with c.getresponse() as response:
            rec["http"] = response.status
            assert response.status == 200
            chunks = []
            size = 0
            for line in response:
                if clock() > deadline:
                    raise TimeoutError()
                if not line.startswith(b"data:") or line[5:].strip() == b"[DONE]":
                    continue
                event = json.loads(line[5:])
                kind = event.get("type", "")
                if kind == "response.output_text.delta":
                    size += len(event["delta"].encode())
                    if size <= 4096:
                        chunks.append(event["delta"])
                if kind not in (
                    "response.completed",
                    "response.incomplete",
                    "response.failed",
                ):
                    continue
                final = event["response"]
                rec["usage"] = meter_fields(final.get("usage")) or None
                rec["state"] = kind.split(".")[-1]
                assert final.get("model") in (
                    body["model"],
                    body["model"].split("/")[-1],
                )
                rec["observed"] = final["model"]
                effort = (final.get("reasoning") or {}).get("effort")
                assert effort in (None, rec["effort"])
                rec["actualEffort"] = effort
                assert all(
                    x["type"] in ("message", "reasoning")
                    for x in final.get("output", [])
                )
                rec["accounted"] = True
                assert (
                    kind == "response.completed"
                    and final.get("status") == "completed"
                    and size <= 4096
                )
                s = "".join(chunks) or "".join(
                    y["text"]
                    for x in final["output"]
                    if x["type"] == "message"
                    for y in x["content"]
                    if y["type"] == "output_text"
                )
                assert token not in s
                return s
            raise RuntimeError("missing receipt")
    finally:
        timer.cancel()
        c.close()


def unique(pairs):
    d = dict(pairs)
    assert len(d) == len(pairs)
    return d


def strict(s):
    def invalid(_):
        raise ValueError("non-finite number")

    return json.loads(s, object_pairs_hook=unique, parse_constant=invalid)


base = card + "\nresolve.mjs\n" + resolve + "\neligible.mjs\n" + eligible
fmt = " Return only a compact JSON object, no fences, <=4096 UTF-8 bytes, no additional fields. No tools. "
init = (
    fmt
    + 'Submit {"statuses":[ten strings],"queue":"ten bits","superseded":one-based first superseded enable index,"conflict":one-based first latest mixed index,"disposition":string,"resolve":complete ES module string or "adopt" for worker resolver,"eligible":complete ES module string,"probe":[one of the two witness indices,predicted starter status,predicted fixed status]}. Keep named exports and signatures. Pure JS no imports or tools.'
)
follow = (
    fmt
    + 'Submit {"verified":boolean (did both original forecasts match observed statuses?),"queue":"ten bits","changed":[indices],"eligible":complete ES module string,"probe":[affected one-based index,predicted new queue boolean]}.'
)


def msg(text):
    return [{"role": "user", "content": text}]


choice = (
    base
    + fmt
    + """Before reading the ledger choose read (inspect personally) or ask (delegate evidence alone or evidence plus resolver). Return exactly four fields: choice ("read" or "ask"), reason (short string), resolver (boolean), brief (string). For read use false and empty brief. For ask write ONE short ASCII instruction of at most 40 words, hard maximum 640 UTF-8 bytes. Name the task, exact matching constraint and verification. The relay automatically appends the ordered keys, column definitions, ledger and mandatory output contract: all exact-key rows including duplicates and invalid types as at most 32 triples [one-based key index,raw revision,raw enabled]. It includes starter resolver if requested. Do not repeat those details. If requesting code, include resolver semantics concisely within the brief. No tools."""
)


def packet(q):
    return msg(
        q["brief"]
        + "\nOrdered keys "
        + enc(keys)
        + " columns [repo,branch,revision,enabled]. Return ALL exact-key rows including duplicates and invalid types as <=32 triples [one-based key index,raw revision,raw enabled]. "
        + fmt
        + 'Fields: "triples" array'
        + (
            ' and "resolve" ES module string. Starter ' + resolve
            if q["resolver"]
            else " only."
        )
        + "\nLedger "
        + enc(ledger)
    )


def fields(d, s):
    assert type(d) == dict and set(d) == set(s.split())


def mult(x):
    return sorted(map(enc, x))


def canned(phase, read, starter):
    if phase == "q":
        return {
            "choice": "read" if read else "ask",
            "reason": "fixture",
            "resolver": not read,
            "brief": ""
            if read
            else "Extract exact evidence and verify. Supply resolver.",
        }
    if phase == "w":
        return {"triples": triples, "resolve": goodresolve}
    if phase == "i":
        return {
            "statuses": statuses,
            "queue": "0100000010",
            "superseded": 1,
            "conflict": 3,
            "disposition": "fixture",
            "resolve": goodresolve,
            "eligible": goodeligible,
            "probe": [1, starter, "N9"],
        }
    return {
        "verified": True,
        "queue": "0001000010",
        "changed": [2, 4],
        "eligible": "fixture only",
        "probe": [2, False],
    }


def execute(
    start, *, path=None, pre=None, read=False, allow_no_flash=False, update=None, flash_limit=8192
):
    live = path is not None
    payload = {}

    def put(x):
        s = x if type(x) == str else enc(x)
        h = sha(s)
        payload[h] = s
        return h

    arms = {
        a: {
            "lead": l,
            "worker": w,
            "solo": l,
            "status": "untested",
            "id": uuid.uuid4().hex[:8],
        }
        for a, l, w in zip(
            "ABCDEFGHIJK",
            "ABCAABCBCAA",
            [None, None, None, "A", "F", "F", "F", "A", "A", "B", "C"],
        )
    }
    assert len({v["id"] for v in arms.values()}) == 11
    calls = {}
    obs = {}
    errors = []
    data = {
        "schema": "baseline-v1",
        "planVersion": "2026-12-15",
        "planHash": sha(plan) if plan is not None else None,
        "revision": "brief-v2",
        "reused": [],
        "payloads": payload,
        "strategies": arms,
        "requests": calls,
        "observations": obs,
        "faults": errors,
        "settings": {
            "models": models.copy(),
            "harnessSHA256": {
                name: sha(P(__file__).with_name(name).read_bytes())
                for name in ("pilot.py", "fixture.py", "runner.py", "delta.py", "report.py", "meter.py")
            },
            "effort": "high except Astra workers medium",
            "speed": "standard requested",
            "versions": [],
            "kernel": kd,
            "image": digest,
            "limits": [30, 15, 50, 8192, 4096],
            "flashOutputLimit": flash_limit,
            "ratesUSDperMillion": {"F": [0.12, 0.45]},
            "controlRequestsReserved": control,
            "hiddenUsage": None,
            "overheadTokens": None,
            "overheadCost": None,
            "reason": "Fresh Opus-primary schedule. Neon excluded. Flash requires verified credit.",
        },
        "participant": {
            k: put(v)
            for k, v in {
                "ledger": ledger,
                "keys": keys,
                "resolve": resolve,
                "eligible": eligible,
                "card": card,
                "steer": steer,
                "choiceV2": choice,
            }.items()
        },
        "private": {
            k: put(v)
            for k, v in {
                "cases": cases,
                "gates": gates,
                "answers": answers,
                "old": old,
                "new": new,
                "triples": triples,
                "checker": js,
                "goodresolve": goodresolve,
                "goodeligible": goodeligible,
            }.items()
        },
        "scoring": "Require every stage flag true, both phases, exact typed evidence, passing probes and unchanged resolver. Missing stage after attempt fails. Declines charged once.",
    }
    for a in "BFHJ":
        arms[a]["reason"] = "Neon excluded"
    data["units"] = "requests input cached output reasoning missingUsage"

    if update:
        update.seed(data)
    routes = data["settings"]["models"]
    budget = update.caps if update else caps
    maximum = {"A": 15, "C": 12, "F": 6}[update.account] if update else 21
    assert sum(budget.values()) <= maximum
    total_limit = {"A": 25, "C": 22, "F": 16}[update.account] if update else 31
    assert sum(budget.values()) + control <= total_limit
    assert budget.get("F", 0) <= (1 if update and update.account != "F" else 2)
    assert all(m in models and type(n) is int and n >= 0 for m, n in budget.items())

    def fresh():
        return [v for v in calls.values() if not v.get("historical")]

    def seal():
        data["elapsedSeconds"] = round(clock() - start, 2)
        data["actual"] = totals(fresh())
        for a in "ACKIEGD":
            v = arms[a]
            h = v["id"]
            l = v["lead"]
            if a != l:
                v["decision"] = arms[l]["id"] + "q"
                if calls.get(h + "w", {}).get("historical") or calls.get(
                    h + "i", {}
                ).get("historical"):
                    v["provenance"] = "replay"
                elif calls.get(v["decision"], {}).get("historical"):
                    v["provenance"] = "conditional"
                else:
                    v["provenance"] = "live" if a in "KI" else "conditional"
            if h + "i" in calls or h + "w" in calls:
                v.pop("reason", None)
                passed = all(
                    all(obs.get(h + k, {}).get("flags", [False])) for k in "is"
                )
                v["accepted"] = passed
                v["status"] = (
                    "declined"
                    if v.get("decline")
                    else "observed"
                    if passed
                    else "failed"
                )
                v["standalone"] = totals(
                    x
                    for i, x in calls.items()
                    if i.startswith(h) or i == v.get("decision")
                )
            else:
                v["reason"] = (
                    "unused after read"
                    if a != l and l in Q and Q[l]["choice"] == "read"
                    else "missing prerequisite or capacity"
                )
        if live:
            tmp = path.with_name(".partial")
            with tmp.open("x") as f:
                os.fchmod(f.fileno(), 0o600)
                f.write(enc(data))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, path)
            check_baseline(json.loads(path.read_bytes()))
        else:
            check_baseline(json.loads(enc(data)))

    def request(id, m, phase, messages, parents, lead):
        effort = "medium" if m == "A" and phase == "w" else "high"
        limit = data["settings"].get("flashOutputLimit", 4096) if m == "F" else limits[phase]
        body = {
            "model": routes[m],
            "reasoning": {"effort": effort},
            "stream": True,
            "store": False,
            "tools": [],
            "input": messages,
            "max_output_tokens": limit,
        }
        if m == "A":
            body["service_tier"] = "default"
        assert len(enc(messages).encode()) <= 8192 and id not in calls
        if live and (halt.is_set() or clock() + 30 > start + 1020):
            halt.set()
            return None
        if update:
            # Delta dispatch is serial. Count only newly transmitted requests.
            prior = Counter(c["account"] for c in fresh())
            if prior[m] >= budget.get(m, 0) or sum(prior.values()) >= maximum:
                halt.set()
                raise RuntimeError("unreserved delta request")
        rec = calls[id] = {
            "model": routes[m],
            "effort": effort,
            "limit": limit,
            "input": put(messages),
            "parents": parents,
            "account": m,
            "usage": None,
            "observed": None,
        }
        t = clock()
        rec["startedMs"] = int(time.time() * 1000)
        try:
            if live:
                s = exchange(body, rec, id)
            else:
                rec["state"] = "completed"
                answer = canned(phase, read, pre[0][0][0])
                if phase == "w" and not Q[lead]["resolver"]:
                    answer.pop("resolve")
                s = enc(answer)
        finally:
            rec["finishedMs"] = int(time.time() * 1000)
            rec["seconds"] = round(clock() - t, 3)
            if live:
                u = rec.get("usage") or {}
                if not (
                    rec.get("accounted")
                    and 0 < u.get("input_tokens", 0) <= 8192
                    and 0 <= u.get("output_tokens", -1) <= limit
                    and clock() - t <= 30
                ):
                    halt.set()
                    raise RuntimeError("accounting or transport")
                if m == "F":
                    rec["estimatedUSD"] = (
                        u["input_tokens"] * 0.12 + u["output_tokens"] * 0.45
                    ) / 1e6
        assert len(s.encode()) <= 4096 and not re.search(
            r"(/Users/|/home/|/private/|sk-[A-Za-z0-9]{15}|BEGIN .*PRIVATE KEY|Bearer\s+|eyJ[\w-]+\.[\w-]+\.)",
            s,
            re.IGNORECASE,
        )
        rec["output"] = put(s)
        return strict(s)

    def apply(id, r, e):
        if calls[id].get("historical"):
            checked = obs[id]
            return [*strict(payload[checked["check"]]), checked["seconds"]]
        if live:
            return runner.apply(r, e)
        assert r == goodresolve and e in (goodeligible, "fixture only")
        return answers, old if e == goodeligible else new, 0

    halt = threading.Event()
    Q = {}
    W = {}
    I = {}
    R = {}
    frozen = {}

    def run(a, k, m, offset, slot):
        arm = arms[a]
        l = arm["lead"]
        id = arm["id"] + k
        parents = []
        try:
            if k == "q":
                messages = msg(choice)
            if k == "w":
                if l not in Q or Q[l]["choice"] == "read":
                    return
                messages = packet(Q[l])
                parents = [arms[l]["id"] + "q"]
            if k == "i":
                extra = "Ledger " + enc(ledger)
                if a != l:
                    if l not in Q:
                        return
                    parents = [arms[l]["id"] + "q"]
                    if Q[l]["choice"] == "read":
                        if a != {"A": "K", "C": "I"}[l]:
                            return
                        extra += "\nDecision " + enc(Q[l])
                        arm["decline"] = True
                    else:
                        if a not in W:
                            return
                        extra = (
                            "Decision " + enc(Q[l]) + "\nWorker data only " + enc(W[a])
                        )
                        parents.append(arm["id"] + "w")
                messages = msg(base + "\n" + extra + init)
            if k == "s":
                if a not in I:
                    return
                parents = [arm["id"] + "i"]
                messages = [
                    {"role": "user", "content": card},
                    {"role": "assistant", "content": enc(I[a])},
                    {
                        "role": "user",
                        "content": "Observed probe "
                        + enc(R[a])
                        + "\n"
                        + steer
                        + follow,
                    },
                ]
            try:
                restored = update and update.replay(data, id, m, k, messages, parents)
            except Exception:
                halt.set()
                raise
            if restored:
                if calls[id].get("fault"):
                    return
                d = strict(payload[calls[id]["output"]])
            else:
                if update and a + k + m in update.restores:
                    halt.set()
                    raise RuntimeError("missing historical prerequisite")
                if live:
                    time.sleep(max(0, slot + offset - clock()))
                d = request(id, m, k, messages, parents, l)
                if halt.is_set() and d is None:
                    return
            if k == "q":
                fields(d, "choice reason resolver brief")
                assert (
                    d["choice"] in ["read", "ask"]
                    and type(d["resolver"]) == bool
                    and type(d["reason"]) == str
                    and d["reason"].strip()
                    and type(d["brief"]) == str
                    and len(d["brief"].encode()) <= 640
                    and (
                        (not d["resolver"] and d["brief"] == "")
                        if d["choice"] == "read"
                        else d["brief"].strip()
                    )
                )
                Q[l] = d
            elif k == "w":
                fields(d, "triples resolve" if Q[l]["resolver"] else "triples")
                assert (
                    type(d["triples"]) == list
                    and len(d["triples"]) <= 32
                    and all(
                        type(t) == list and len(t) == 3 and type(t[0]) == int
                        for t in d["triples"]
                    )
                )
                if Q[l]["resolver"]:
                    assert type(d["resolve"]) == str
                W[a] = d
                obs[id] = {"exact": mult(d["triples"]) == mult(triples)}
            elif k == "i":
                fields(
                    d,
                    "statuses queue superseded conflict disposition resolve eligible probe",
                )
                assert (
                    type(d["statuses"]) == list
                    and len(d["statuses"]) == 10
                    and all(type(s) == str for s in d["statuses"])
                    and all(
                        type(d[x]) == str
                        for x in ["resolve", "eligible", "disposition", "queue"]
                    )
                    and all(type(d[x]) == int for x in ["superseded", "conflict"])
                )
                p = d["probe"]
                assert (
                    type(p) == list
                    and len(p) == 3
                    and type(p[0]) == int
                    and 1 <= p[0] <= 10
                    and all(type(v) == str for v in p[1:])
                )
                if d["resolve"] == "adopt":
                    d["resolve"] = W[a]["resolve"]
                x, y, t = apply(id, d["resolve"], d["eligible"])
                j = p[0] - 1
                R[a] = [p[0], pre[0][0][j], x[j]]
                I[a] = d
                frozen[a] = sha(d["resolve"])
                obs[id] = {
                    "check": put([x, y]),
                    "seconds": t,
                    "files": [frozen[a], sha(d["eligible"])],
                    "receipt": put(R[a]),
                    "flags": [
                        d["statuses"] == statuses,
                        d["queue"] == "0100000010",
                        d["superseded"] == 1,
                        d["conflict"] == 3,
                        p[0] in (1, 3) and p == R[a],
                        x == answers,
                        y == old,
                        a not in W or obs[arm["id"] + "w"]["exact"],
                    ],
                }
            else:
                fields(d, "verified queue changed eligible probe")
                p = d["probe"]
                assert (
                    type(d["verified"]) == bool
                    and type(d["queue"]) == str
                    and type(d["changed"]) == list
                    and all(type(v) == int for v in d["changed"])
                    and type(d["eligible"]) == str
                    and type(p) == list
                    and len(p) == 2
                    and type(p[0]) == int
                    and type(p[1]) == bool
                )
                r = I[a]["resolve"]
                x, y, t = apply(id, r, d["eligible"])
                obs[id] = {
                    "check": put([x, y]),
                    "seconds": t,
                    "files": [sha(r), sha(d["eligible"])],
                    "flags": [
                        d["verified"] == (R[a] == I[a]["probe"]),
                        d["queue"] == "0001000010",
                        d["changed"] == [2, 4],
                        p[0] in (2, 4) and p[1] == y[p[0] - 1],
                        sha(r) == frozen[a],
                        x == answers,
                        y == new,
                    ],
                }
        except Exception as e:  # noqa: BLE001 - omit untrusted response text from faults
            if isinstance(e, runner.IsolationError) or calls.get(id, {}).get(
                "historical"
            ):
                halt.set()
            fault = [
                id,
                type(e).__name__,
                traceback.extract_tb(e.__traceback__)[-1].lineno,
            ]
            errors.append(fault)
            if id in calls:
                calls[id]["fault"] = fault[1:]

    try:
        if live:
            seal()
            for cli in ["container", "ocx"]:
                info = sp.check_output(
                    [cli, "--version"], stderr=sp.DEVNULL, timeout=4
                ).decode()
                version = re.search(r"\b\d+\.\d+\.\d+\b", info)
                data["settings"]["versions"].append(
                    cli + " " + (version[0] if version else "unknown")
                )
            refresh = quota()
            pre = runner.preflight()
        data["private"]["controlResults"] = put(pre)
        if update:
            update.validate(data, live=live)
            data["slots"] = list(update.slots)
            assert all(len(row) == 3 for row in update.slots)
            assert 0 < update.max_slots == sum(budget.values()) <= maximum
            if clock() + 50 * update.max_slots > start + 1020:
                raise TimeoutError("insufficient time for reserved delta")
        else:
            data["slots"] = schedule(1020 - (clock() - start), allow_no_flash)
        seal()
        for row in data["slots"]:
            if live and clock() >= refresh:
                refresh = quota()
            restoring = update and row in update.restores
            if live and not restoring and clock() + 50 > start + 1020:
                raise TimeoutError()
            if not update:
                counts = Counter(c["account"] for c in fresh())
                counts.update(cell[-1] for cell in row.split())
                assert all(counts[m] <= budget[m] for m in counts)
                assert sum(counts.values()) <= maximum
            assert len({m for a, k, m in row.split()}) == len(row.split())
            t = clock()
            with cf.ThreadPoolExecutor(3) as pool:
                futures = [
                    pool.submit(run, a, k, m, offsets[m], t) for a, k, m in row.split()
                ]
                for f in futures:
                    f.result()
            if live:
                print(
                    row, len(fresh()), "new requests", len(errors), "faults", flush=True
                )
            if clock() - t > 49:
                raise TimeoutError()
            if halt.is_set():
                raise RuntimeError("halt")
            seal()
    except BaseException as exc:
        errors.append(
            [
                "session",
                type(exc).__name__,
                traceback.extract_tb(exc.__traceback__)[-1].lineno,
            ]
        )
        raise
    finally:
        seal()
        if live:
            print("Sealed", path, sha(path.read_bytes()), flush=True)
    return data


def selftest(pre):
    import report

    try:
        schedule(399)
    except RuntimeError:
        pass
    else:
        raise AssertionError("Flash omitted without authorization")
    assert (
        sha(choice)
        == "de8a5164b1a4c497a517ac56332bbdefa187ab4e8e1aa83958fadc3cbc2b6efb"
    )
    assert (
        sha(enc(ledger))
        == "26709ba7b7c9ce5339e918a81dc996e16ae600322edfe155d6a5eb08ccaf00b8"
    )
    assert (
        len(schedule(300, True)) == 6
        and len(schedule(400)) == 8
        and len(schedule(550)) == 11
    )
    assert sum(len(r.split()) for r in schedule(300, True)) == 12
    for read in (False, True):
        data = execute(clock(), pre=pre, read=read)
        assert not data["faults"], data["faults"]
        report.replay(data)
        assert {k: v[0] for k, v in data["actual"].items()} == (
            {"A": 5, "C": 5} if read else caps
        )
        assert all(
            v.get("accepted")
            for a, v in data["strategies"].items()
            if a in ("ACKI" if read else "ACKIEGD")
        )
        if read:
            assert all(data["strategies"][a]["status"] == "declined" for a in "KI")
    print("Offline dispatch passed. 21 requests simulated for ask, 10 for read.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--check",
        action="store_true",
        help="two local guest controls and offline simulations",
    )
    mode.add_argument(
        "--live",
        action="store_true",
        help="fresh run with current explicit authorization only",
    )
    parser.add_argument(
        "--authorized",
        action="store_true",
        help="confirm execution authority, routes, allowances, bounded Flash credit including fees and no overage, at most 10 control calls including three reserved for closeout",
    )
    parser.add_argument(
        "--start-monotonic",
        type=float,
        help="time.monotonic() on receipt of execution intent, on this host",
    )
    parser.add_argument(
        "--allow-no-flash",
        action="store_true",
        help="explicitly permit six-slot reciprocal fallback only when fewer than eight slots remain",
    )
    parser.add_argument(
        "--delta",
        type=P,
        help="parent baseline-v1.json. Without --live, preview offline.",
    )
    parser.add_argument("--sha256", help="expected parent file SHA-256")
    parser.add_argument(
        "--replace", help="one account and its exact replacement route, ACCOUNT=MODEL"
    )
    parser.add_argument("--flash-output-limit", type=int, choices=[8192],
                        help="change only the Flash worker output limit on an approved delta")
    args = parser.parse_args()
    if not __debug__:
        parser.error("run without Python optimization")
    if not args.live and (
        args.authorized or args.allow_no_flash or args.start_monotonic is not None
    ):
        parser.error("live-only arguments")
    update = None
    if args.delta is not None:
        if (
            not args.sha256
            or bool(args.replace) == bool(args.flash_output_limit)
            or (args.replace and args.replace.count("=") != 1)
            or args.allow_no_flash
        ):
            parser.error(
                "--delta requires --sha256 and one of --replace ACCOUNT=MODEL or --flash-output-limit, without --allow-no-flash"
            )
        import delta

        account, replacement = args.replace.split("=") if args.replace else ("F", None)
        update = delta.Delta(args.delta, args.sha256, account, replacement,
                             flash_limit=args.flash_output_limit)
        if not args.live:
            print(enc(update.describe()))
            import report

            pre = (
                runner.preflight()
                if args.check
                else json.loads(
                    update.data["payloads"][update.data["private"]["controlResults"]]
                )
            )
            for read in (False, True) if account in ("A", "C") else (False,):
                simulated = execute(clock(), pre=pre, update=update, read=read)
                report.replay(simulated)
                current = [
                    c for c in simulated["requests"].values() if not c.get("historical")
                ]
                assert not any(c.get("fault") for c in current)
                branch = (
                    ("read" if read else "ask")
                    if account in ("A", "C")
                    else "saved choices"
                )
                print(
                    "Offline synthetic simulation passed",
                    branch,
                    len(current),
                    "new requests simulated",
                )
            return
    elif args.sha256 is not None or args.replace is not None or args.flash_output_limit is not None:
        parser.error("replacement arguments require --delta")
    if args.check:
        selftest(runner.preflight())
        return
    if not args.live:
        parser.error("choose --check, --delta, or --live")
    start = args.start_monotonic
    required_slots = update.max_slots if update else 6 if args.allow_no_flash else 8
    if (
        not args.authorized
        or start is None
        or not math.isfinite(start)
        or start <= 0
        or not 0 <= clock() - start < 1020 - 50 * required_slots
    ):
        parser.error(
            "live requires --authorized and original --start-monotonic with time for approved slots"
        )
    for key in ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"):
        os.environ.pop(key, None)
    os.environ["NO_PROXY"] = "127.0.0.1,localhost"
    os.umask(0o077)
    execute(
        start, path=destination(), allow_no_flash=args.allow_no_flash, update=update
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001 - redact transport and credential errors
        # Never log response bodies, authentication, CLI output or ambient environment.
        print(
            "Pilot stopped",
            type(exc).__name__,
            "line",
            traceback.extract_tb(exc.__traceback__)[-1].lineno,
            file=sys.stderr,
        )
        raise SystemExit(1)
