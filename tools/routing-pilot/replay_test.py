"""Run the dispatch code against saved replies and check observations, with no external calls."""

import argparse
import contextlib
import io
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

import pilot
import report


def verify(source, digest):
    raw = source.read_bytes()
    report.require(report.sha(raw) == digest, "incorrect baseline digest")
    parent = report.parse(raw)
    report.verify_plan(parent)
    report.verify_parent(source, parent)
    report.replay(parent)
    flash_limit = parent["settings"].get("flashOutputLimit", 4096)
    payload = parent["payloads"]
    pre = json.loads(payload[parent["private"]["controlResults"]])
    replies, grades = {}, {}
    for key, record in parent["requests"].items():
        replies[key] = record
        obs = parent["observations"].get(key, {})
        if "files" in obs:
            grades[tuple(obs["files"])] = json.loads(payload[obs["check"]])

    def recorded(body, rec, key):
        ident = (body["model"], body["reasoning"]["effort"], body["max_output_tokens"],
                 report.sha(pilot.enc(body["input"])))
        original = replies.pop(key)
        expected = tuple(original[f] for f in ("model", "effort", "limit", "input"))
        report.require(ident == expected, "changed packet " + key)
        for field in ("state", "usage", "observed", "actualEffort", "http"):
            rec[field] = original.get(field)
        rec["accounted"] = True
        if original["state"] != "completed":
            raise ValueError("recorded incomplete response")
        return payload[original["output"]]

    def observed(resolver, gate):
        result = grades[(report.sha(resolver), report.sha(gate))]
        return [*result, 0]

    def version(cmd, **kwargs):
        if cmd not in (["container", "--version"], ["ocx", "--version"]):
            raise ValueError("unexpected external command")
        return b"0.0.0"

    with tempfile.TemporaryDirectory() as tmp, contextlib.ExitStack() as stack:
        ids = [pilot.uuid.UUID(hex=parent["strategies"][arm]["id"] + "0" * 24)
               for arm in "ABCDEFGHIJK"]
        stack.enter_context(patch.object(pilot.uuid, "uuid4", side_effect=ids))
        for module, name, fake in (
            (pilot, "exchange", recorded),
            (pilot, "quota", lambda: float("inf")),
            (pilot.sp, "check_output", version),
            (pilot.time, "sleep", lambda _: None),
            (pilot.runner, "preflight", lambda: pre),
            (pilot.runner, "apply", observed),
        ):
            stack.enter_context(patch.object(module, name, fake))
        stack.enter_context(patch.object(pilot.socket, "socket", side_effect=RuntimeError("offline")))
        output = Path(tmp) / "baseline-v1.json"
        with contextlib.redirect_stdout(io.StringIO()):
            pilot.execute(pilot.clock(), path=output, flash_limit=flash_limit)
        simulated = report.parse(output.read_bytes())
        report.replay(simulated)
        report.require(not replies, "some recorded requests were not reached")
        report.require(len(simulated["requests"]) == len(parent["requests"]), "unexpected call count")
        for arm, expected in parent["strategies"].items():
            actual = simulated["strategies"][arm]
            for field in ("status", "accepted"):
                report.require(actual.get(field) == expected.get(field), "changed result for " + arm)
    print("Offline dispatch reproduced all", len(parent["requests"]), "request packets and all verdicts.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--sha256", required=True)
    args = parser.parse_args()
    verify(args.source.resolve(), args.sha256)
