"""Verify one sealed routing baseline and select only dependencies of one model change.

This module never sends a request. pilot.execute consults replay() with the actual
messages immediately before dispatch, so a converged branch can stop costing calls.
"""

from collections import Counter
from copy import deepcopy
from pathlib import Path
import os
import re

import report
from report import encode, parse, require, sha


# Keep each replacement on the same provider and in the same model family.
ROUTES = {
    "A": r"gpt-[0-9]+(?:\.[0-9]+)+-astra(?:-[0-9]+)*",
    "C": r"anthropic/claude-opus-(?!5\.5(?![0-9]))[0-9]+(?:[.-][0-9]+)+",
    "F": r"Abliterator/deepseek-v[0-9]+(?:\.[0-9]+)*-flash-abliterated",
}
# Saved receipts from this model stay replayable. It takes no new requests.
RETIRED = re.compile(r"anthropic/claude-opus-5-5(?![0-9])")
MAXIMUM = {"A": 15, "C": 12, "F": 6}


def controls(data):
    # Durations are per-run measurements, never inputs to a participant.
    batches = parse(data["payloads"][data["private"]["controlResults"]])
    require(len(batches) == 2 and all(len(b) == 3 for b in batches), "invalid controls")
    return encode([b[:2] for b in batches])


def verify_messages(data):
    """Rebuild every saved input from its typed predecessors and the current templates."""
    import pilot as p

    calls = data["requests"]
    payload = data["payloads"]

    def reply(key):
        call = calls[key]
        require(not call.get("fault") and call["state"] == "completed", "failed predecessor")
        return parse(payload[call["output"]])

    for arm, entry in data["strategies"].items():
        prefix = entry["id"]
        assisted = arm != entry["lead"]
        for phase in "qwis":
            key = prefix + phase
            if key not in calls:
                continue
            call = calls[key]
            model = call["model"]
            effort = "medium" if call["account"] == "A" and phase == "w" else "high"
            # A transport fault can occur before the first model receipt.
            observed = call.get("observed", "")
            no_response = (observed is None and call.get("fault")
                           and call.get("state") in (None, "failed")
                           and "output" not in call and key not in data["observations"])
            require(call["effort"] == effort and call.get("actualEffort") in (None, effort)
                    and call["limit"] == (data["settings"].get("flashOutputLimit", 4096) if call["account"] == "F" else p.limits[phase])
                    and (observed in (model, model.split("/")[-1]) or no_response),
                    "incompatible model, effort or output limit")
            require(call.get("fault") or (call["state"] == "completed"
                    and "output" in call and (phase == "q" or key in data["observations"])),
                    "incomplete receipt without recorded failure")
            if "output" in call:
                require(len(payload[call["output"]].encode()) <= 4096, "oversize reply")

            if phase == "q":
                messages = p.msg(p.choice)
            elif phase == "w":
                messages = p.packet(reply(entry["decision"]))
            elif phase == "i":
                extra = "Ledger " + encode(p.ledger)
                if assisted:
                    q = reply(entry["decision"])
                    if q["choice"] == "read":
                        extra += "\nDecision " + encode(q)
                    else:
                        extra = "Decision " + encode(q) + "\nWorker data only " + encode(reply(prefix + "w"))
                messages = p.msg(p.base + "\n" + extra + p.init)
            else:
                initial = reply(prefix + "i")
                if initial["resolve"] == "adopt":
                    initial["resolve"] = reply(prefix + "w")["resolve"]
                receipt = data["observations"][prefix + "i"]["receipt"]
                messages = (p.msg(p.card) + [{"role": "assistant", "content": encode(initial)}]
                            + p.msg("Observed probe " + encode(parse(payload[receipt]))
                                    + "\n" + p.steer + p.follow))
            text = encode(messages)
            require(text == payload[call["input"]] and len(text.encode()) <= 8192,
                    "incompatible saved messages for " + arm + phase)


class Delta:
    def __init__(self, path, digest, account, new_model, *, flash_limit=None):
        import pilot as p

        path = Path(os.path.abspath(path))
        require(path.name == "baseline-v1.json" and path.resolve() == path, "invalid baseline path")
        raw = path.read_bytes()
        require(sha(raw) == digest, "parent SHA-256 mismatch")
        self.path, self.digest, self.account = path, digest, account
        parent = self.data = parse(raw)
        require(parent.get("revision") == "brief-v2", "requires brief-v2")
        if "harnessSHA256" not in parent["settings"]:
            # Only the original, pre-manifest receipts pinned in the private
            # operator plan may use template reconstruction instead of source pins.
            require(report.legacy(parent["requests"]) and report.PLAN.is_file()
                    and parent.get("planHash") and digest in re.findall(
                        r"\]\([^)\n]*/baseline-v1\.json\)\s*\|\s*`([0-9a-f]{64})`",
                        report.PLAN.read_text()),
                    "unrecognized baseline without a source manifest")
        report.verify_plan(parent)
        self.passing = report.replay(parent)
        report.verify_parent(path, parent)
        verify_messages(parent)
        old = parent["settings"]["models"]
        require(old.keys() == ROUTES.keys() and account in ROUTES, "unsupported account")
        self.old_limit = parent["settings"].get("flashOutputLimit", 4096)
        require(self.old_limit in (4096, 8192), "unsupported parent Flash limit")
        self.flash_limit = self.old_limit
        if flash_limit is not None:
            require(account == "F" and new_model is None and flash_limit == 8192
                    and self.old_limit == 4096, "expected a single Flash budget increase")
            self.flash_limit = flash_limit
            new_model = old["F"]
        else:
            require(new_model != old[account], "model unchanged")
        self.models = dict(old, **{account: new_model})
        for m, pattern in ROUTES.items():
            require(re.fullmatch(pattern, old[m]) and re.fullmatch(pattern, self.models[m]),
                    "unsupported model or provider")
        self._plan([cell for row in p.slots for cell in row.split()])
        require(not self.caps.get("C") or not RETIRED.match(self.models["C"]),
                "delta would send requests to a retired model")

    def _plan(self, order):
        parent = self.data
        arms, calls = parent["strategies"], parent["requests"]
        self.ids = {a: v["id"] for a, v in arms.items()}
        self.keys = {self.ids[a] + phase: a + phase + m for a, phase, m in order}
        require(calls.keys() <= self.keys.keys(), "unsupported parent strategy")

        selected, missing, dependent = set(), [], []
        for a in "ACKIEGD":
            entry = arms[a]
            lead, worker = entry["lead"], entry["worker"]
            if self.account not in (lead, worker):
                continue
            prefix = self.ids[a]
            if a not in self.passing and self.flash_limit == self.old_limit:
                missing.append(a)
                continue
            if worker:
                if prefix + "w" in calls:
                    selected.add(prefix + "w")
                elif not (entry.get("decline") and lead == self.account):
                    # No historic ask. Do not manufacture a worker comparison.
                    missing.append(a)
                    continue
                if lead == self.account:
                    selected.add(self.ids[lead] + "q")
            for phase, prior in (("i", "w"), ("s", "i")):
                key, upstream = prefix + phase, prefix + prior
                if key in calls:
                    selected.add(key)
                elif upstream in selected and (upstream not in calls or calls[upstream].get("fault")):
                    # The predecessor can now succeed. There was no matching old turn.
                    selected.add(key)
                    dependent.append(self.keys[key])
                else:
                    missing.append(a + phase)
        require(selected, "no applicable saved paths")
        self.arms = sorted({self.keys[key][0] for key in selected})
        self.restores = {arms[a]["lead"] + "q" + arms[a]["lead"] for a in self.arms
                         if arms[a]["lead"] != self.account}
        self.slots = [cell for cell in order
                      if cell in self.restores or self.ids[cell[0]] + cell[1] in selected]
        # Only an unchanged, dependency-closed history is valid at the first seal.
        # Scheduled descendants are reconsidered later against the actual messages.
        keep = {key for key, call in calls.items()
                if key not in selected and call["account"] != self.account
                and not call.get("fault") and arms[self.keys[key][0]]["status"] != "failed"}
        while True:
            closed = {key for key in keep if set(calls[key]["parents"]) <= keep}
            if closed == keep:
                break
            keep = closed
        self.keep = sorted(keep)
        self.caps = dict(Counter(cell[-1] for cell in self.slots if cell not in self.restores))
        self.max_slots = sum(self.caps.values())
        require(self.max_slots <= MAXIMUM[self.account], "delta budget exceeded")
        self.details = dict(
            target=self.account,
            oldFlashLimit=self.old_limit,
            newFlashLimit=self.flash_limit,
            oldModel=parent["settings"]["models"][self.account],
            newModel=self.models[self.account],
            arms=self.arms,
            maxRequests=self.max_slots,
            skippedMissingOrDeclined=missing,
            newOnlyAfterSuccess=dependent,
        )

    def describe(self):
        return dict(
            **self.details,
            parentSHA256=self.digest,
            maxByAccount=self.caps,
            retained=sorted(self.keys[key] for key in self.keep),
            schedule=[
                dict(cell=cell, action="restore" if cell in self.restores else
                     "new if prerequisites pass" if cell[-1] == self.account else
                     "reuse exact match, otherwise new if prerequisites pass")
                for cell in self.slots
            ],
        )

    def _copy(self, data, key):
        if key in data["requests"]:
            require(key in self.keep and data["requests"][key]["historical"], "duplicate replay")
            return
        parent = self.data
        call = deepcopy(parent["requests"][key])
        if call.get("usage"):
            call["usage"].pop("attribution", None)
        call["historical"] = True
        data["requests"][key] = call
        data["reused"].append(key)
        if call.get("fault"):
            data["faults"].append([key, *call["fault"]])
        obs = parent["observations"].get(key)
        if obs is not None:
            data["observations"][key] = deepcopy(obs)
        for source, fields in ((call, ("input", "output")), (obs or {}, ("check", "receipt"))):
            for field in fields:
                if field in source:
                    h = source[field]
                    data["payloads"][h] = parent["payloads"][h]

    def seed(self, data):
        parent = self.data
        require(data["participant"] == parent["participant"]
                and dict(data["private"], controlResults=parent["private"]["controlResults"]) == parent["private"]
                and data["scoring"] == parent["scoring"] and data["revision"] == parent["revision"],
                "fixture or scoring drift")
        settings = data["settings"]
        for field in ("effort", "speed", "kernel", "image", "limits", "controlRequestsReserved"):
            require(settings[field] == parent["settings"][field], "settings drift: " + field)
        if "harnessSHA256" in parent["settings"]:
            # The older four-file manifest only covers the complete 8K run.
            # The transport-only revision also accepts partial parent runs.
            old = parent["settings"]["harnessSHA256"]
            current = settings["harnessSHA256"]
            if old != current:
                migration = parse(Path(__file__).with_name("compatibility.json").read_bytes())
                original = (old == migration["from"] and self.old_limit == 8192
                            and set(self.passing) == set("ACDEGIK"))
                require(current == migration["to"] and (original or old in (
                            migration["transportFrom"], migration["opusFrom"])),
                        "harness source changed")
        settings.update(models=self.models.copy(), flashOutputLimit=self.flash_limit,
                        reason="Flash output budget" if self.flash_limit != self.old_limit
                        else "Selective model replacement")
        data.update(parentSHA256=self.digest, delta=deepcopy(self.details))
        for arm, entry in data["strategies"].items():
            entry["id"] = self.ids[arm]
            if self.ids[arm] + "i" in self.keep and parent["strategies"][arm].get("decline"):
                entry["decline"] = True
        h = parent["private"]["controlResults"]
        data["private"]["controlResults"] = h
        data["payloads"][h] = parent["payloads"][h]
        for key in self.keep:
            self._copy(data, key)

    def validate(self, data, *, live):
        require(data["settings"]["models"] == self.models and controls(data) == controls(self.data),
                "model or guest controls drift")
        if live:
            # Report verification finds ancestors only beside the new run.
            require(self.path.parent.parent == report.PLANS / "railyard-routing-baselines"
                    and self.path.resolve() == self.path and sha(self.path.read_bytes()) == self.digest,
                    "live parent missing, changed or outside sibling run directories")
            for name in ("container", "ocx"):
                def versions(record):
                    return [v for v in record["settings"]["versions"] if v.startswith(name + " ")]
                current = versions(data)
                require(len(current) == 1 and "unknown" not in current[0] and current == versions(self.data),
                        "client version drift: " + name)

    def replay(self, data, key, account, phase, messages, parents):
        cell = self.keys[key]
        require(cell in self.slots and cell[1:] == phase + account, "unscheduled request")
        source = self.data["requests"].get(key)
        same_limit = account != "F" or self.old_limit == self.flash_limit
        if same_limit and source is not None and source["model"] == self.models[account] and (
                self.data["payloads"][source["input"]] == encode(messages)):
            require(source["parents"] == parents, "parent reference drift")
            self._copy(data, key)
            return True
        require(cell not in self.restores and key not in data["requests"], "invalid restoration")
        return False
