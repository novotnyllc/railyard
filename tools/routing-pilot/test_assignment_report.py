#!/usr/bin/env python3
"""Sanitized unit tests for assignment_report.py. Every ID is made up."""
import unittest

from assignment_report import TOKENS, load, report


def assignment(aid, role="implementation", **fields):
    return {"type": "assignment", "assignment_id": aid, "role": role, "status": "completed",
            "elapsed_s": 10, "quota": "known", **fields}


def usage(aid, thread, seq, kind="cumulative", i=None, c=None, o=None, **fields):
    return {"type": "usage", "assignment_id": aid, "thread_id": thread, "seq": seq, "kind": kind,
            "input_tokens": i, "cached_input_tokens": c, "output_tokens": o,
            "turn_id": f"{thread}-{seq}", **fields}


def row(result, aid):
    return next(r for r in result["assignments"] if r["assignment_id"] == aid)


def tokens(result_row):
    return tuple(result_row[name] for name in TOKENS)  # input, first, later, output


class AssignmentReportTest(unittest.TestCase):
    def test_cumulative_deltas_repeats_reconnects_and_context(self):
        records = [
            assignment("a1", first_pass_accepted=False, final_accepted=True),
            assignment("a1"),  # reconnect repeats the assignment
            usage("a1", "t1", 1, i=100, c=0, o=10, model="m1"),
            usage("a1", "t1", 1, i=100, c=0, o=10, model="m1"),  # exact repeat
            usage("a1", "t1", 2, i=100, c=0, o=10, model="m1", turn_id="t1-1"),  # same checkpoint, new seq
            usage("a1", "t1", 3, "context", i=9000, c=0, o=0),  # context size, not usage
            usage("a1", "t1", 4, i=300, c=150, o=30, model="m1", reasoning_tokens=15),
            usage("a1", "t2", 1, "delta", i=40, c=10, o=5, model="m1"),
        ]
        result = report(records)
        r = row(result, "a1")
        self.assertEqual((r["worker_starts"], r["turns"], r["context_checkpoints"]), (2, 3, 1))
        # first is 100 on t1 and 30 on t2, later is (300 - 150) - 100, reasoning is never added
        self.assertEqual(tokens(r), (340, 130, 50, 35))
        self.assertEqual((r["model"], r["flags"]), ("m1", []))
        self.assertEqual(result["by_role"]["implementation"]["input_tokens"], 340)

    def test_two_requests_in_one_turn_are_one_turn(self):
        records = [
            assignment("a1"),
            usage("a1", "t1", 1, i=100, c=0, o=10, turn_id="u1"),
            usage("a1", "t1", 2, i=250, c=100, o=30, turn_id="u1"),
            assignment("a2"),
            usage("a2", "t2", 1, "delta", i=5, c=0, o=1, turn_id="u1"),
            usage("a2", "t2", 2, "delta", i=5, c=0, o=1, turn_id=None),
        ]
        result = report(records)
        a1, a2 = row(result, "a1"), row(result, "a2")
        self.assertEqual((a1["worker_starts"], a1["turns"], a1["usage_steps"]), (1, 1, 2))
        self.assertEqual((tokens(a1), a1["flags"]), ((250, 100, 50, 30), []))
        self.assertEqual((a2["turns"], a2["usage_steps"], a2["flags"]), (None, 2, ["turn_unknown"]))
        self.assertEqual(tokens(a2), (10, 5, 5, 2))
        self.assertIsNone(result["by_role"]["implementation"]["turns"])
        self.assertEqual(result["by_role"]["implementation"]["usage_steps"], 4)

    def test_missing_checkpoint_with_and_without_reset(self):
        records = [
            assignment("reset"),
            usage("reset", "t1", 1, i=100, c=0, o=5),
            usage("reset", "t1", 2, c=0, o=7),  # input missing
            usage("reset", "t1", 3, i=20, c=0, o=9),  # below the last known 100
            assignment("grow"),
            usage("grow", "t2", 1, i=100, c=0, o=5),
            usage("grow", "t2", 2, c=0, o=7),
            usage("grow", "t2", 3, i=120, c=0, o=9),
        ]
        result = report(records)
        self.assertEqual(row(result, "reset")["flags"], ["counter_decrease", "missing_input"])
        self.assertEqual(tokens(row(result, "reset")), (None,) * 4)
        self.assertEqual(row(result, "grow")["flags"], ["missing_input"])
        self.assertEqual(tokens(row(result, "grow")), (None, 100, None, 9))

    def test_two_named_models_are_mixed_even_with_an_unlabeled_record(self):
        records = [
            assignment("a1"),
            usage("a1", "t1", 1, "delta", i=1, c=0, o=1, model="m1"),
            usage("a1", "t1", 2, "delta", i=1, c=0, o=1, model="m2"),
            usage("a1", "t1", 3, "delta", i=1, c=0, o=1),
            assignment("a2"),
            usage("a2", "t2", 1, "delta", i=1, c=0, o=1, model="m1"),
            usage("a2", "t2", 2, "delta", i=1, c=0, o=1),
            usage("a2", "t2", 3, "context", i=50),
            usage("a2", "t3", 1, "context", i=50),
            usage("a2", "t3", 1, "context", i=60),  # conflicting repeat excludes t3
        ]
        result = report(records)
        self.assertEqual((row(result, "a1")["model"], row(result, "a1")["flags"]),
                         ("mixed", ["model_mixed"]))
        self.assertEqual(row(result, "a2")["model"], "unknown")
        self.assertIsNone(row(result, "a2")["context_checkpoints"])  # never a partial 1
        self.assertEqual(set(result["by_model"]), {"mixed", "unknown"})

    def test_unknown_measures_are_null_at_every_level(self):
        records = [
            assignment("ok", "review"),
            usage("ok", "t0", 1, "delta", i=10, c=0, o=1),  # explicit zero is a real zero
            assignment("amb", "review"),
            usage("amb", "t1", 1, "delta", i=100, c=0, o=5, cache_source="bridge_unknown"),
            usage("amb", "t1", 2, "delta", i=100, c=40, o=5),
            assignment("gap"),
            usage("gap", "t2", 1, i=100, c=0, o=1),
            usage("gap", "t2", 2, i=200, o=2),  # cache missing
            usage("gap", "t2", 3, i=300, c=120, o=3),
            assignment("dip"),
            usage("dip", "t3", 1, i=100, c=0, o=1),
            usage("dip", "t3", 2, i=60, c=0, o=2),
            usage("dip", "t3", 3, i=100, c=0, o=3),  # must never read as 140
            assignment("miss"),
            usage("miss", "t4", 1, "delta", c=0),
            assignment("idle"),  # no usage at all
            assignment("ctx"),
            usage("ctx", "t5", 1, "context", i=500),
        ]
        result = report(records)
        self.assertEqual(tokens(row(result, "ok")), (10, 10, 0, 1))
        self.assertEqual(tokens(row(result, "amb")), (200, None, 60, 10))
        self.assertEqual(row(result, "amb")["flags"], ["cache_zero_ambiguous"])
        self.assertEqual(tokens(row(result, "gap")), (300, 100, None, 3))
        self.assertEqual(row(result, "gap")["flags"], ["cache_missing"])
        self.assertEqual(tokens(row(result, "dip")), (None,) * 4)
        self.assertEqual(row(result, "dip")["flags"], ["counter_decrease"])
        self.assertEqual(tokens(row(result, "miss")), (None, None, 0, None))
        self.assertEqual(tokens(row(result, "idle")), (None,) * 4)
        self.assertEqual((row(result, "idle")["flags"], row(result, "idle")["worker_starts"]),
                         (["usage_missing"], 0))
        ctx = row(result, "ctx")
        self.assertEqual((ctx["flags"], ctx["worker_starts"], ctx["turns"], tokens(ctx)),
                         (["context_only"], 1, None, (None,) * 4))
        review, implementation = result["by_role"]["review"], result["by_role"]["implementation"]
        self.assertEqual((review["input_tokens"], review["first_uncached_input"],
                          review["later_uncached_input"]), (210, None, 60))
        self.assertEqual(tokens(implementation), (None,) * 4)
        self.assertIsNone(result["by_model"]["unknown"]["first_uncached_input"])

    def test_overlap_conflict_and_mixed_are_not_attributed(self):
        records = [
            assignment("lead", "lead", quota="unknown"),
            assignment("fix", "repair", replaces="old", status=None, elapsed_s=None),
            assignment("old", status="replaced", first_pass_accepted=False, final_accepted=False),
            assignment("old", "review", status="replaced"),  # conflicting repeat of an assignment
            assignment("rev", "review", status="failed"),
            usage("lead", "shared", 1, i=10, c=0, o=1),
            usage("fix", "shared", 2, i=20, c=0, o=2),  # one thread, two assignments
            usage("old", "t3", 1, "delta", i=5, c=0, o=1, model="m1"),
            usage("old", "t4", 1, "delta", i=5, c=0, o=1, model="m2"),
            usage("rev", "t5", 1, "cumulative", i=5, c=0, o=1),
            usage("rev", "t5", 2, "delta", i=5, c=0, o=1),  # checkpoint and usage mixed
            usage("ghost", "t6", 1, "delta", i=7, c=0, o=1, model="m1"),
            usage("ghost", "t6", 1, "delta", i=9, c=0, o=1, model="m1"),  # conflicting repeat
        ]
        result = report(records)
        self.assertEqual(result["unattributed"], {"threads": 3, "records": 5})
        self.assertEqual(row(result, "lead")["flags"], ["quota_unknown", "thread_overlap"])
        self.assertEqual(row(result, "fix")["flags"],
                         ["elapsed_missing", "status_missing", "thread_overlap"])
        old = row(result, "old")
        self.assertEqual((old["model"], old["role"], old["flags"], old["input_tokens"]),
                         ("mixed", "review", ["assignment_conflict", "model_mixed"], 10))
        self.assertEqual(row(result, "rev")["flags"], ["kind_mixed"])
        ghost = row(result, "ghost")
        self.assertEqual(ghost["flags"], ["assignment_missing", "elapsed_missing", "quota_unknown",
                                          "repeat_conflict", "role_missing", "status_missing"])
        for name in ("lead", "fix", "rev", "ghost"):
            excluded = row(result, name)
            self.assertEqual((excluded["worker_starts"], excluded["turns"], tokens(excluded)),
                             (None, None, (None,) * 4))
            self.assertIsNone(excluded["context_checkpoints"])
        self.assertEqual(result["by_model"]["mixed"]["input_tokens"], 10)
        self.assertNotIn("m1", result["by_model"])
        self.assertIsNone(result["by_role"]["repair"]["elapsed_s_sum"])
        self.assertEqual(result["by_status"]["replaced"]["assignments"], 1)
        self.assertEqual(result["by_status"]["failed"]["assignments"], 1)
        self.assertEqual(result["first_pass"], {"accepted": 0, "rejected": 1, "unknown": 4})
        self.assertEqual(result["final"], {"accepted": 0, "rejected": 1, "unknown": 4})

    def test_rejects_invalid_records_without_echo(self):
        secret = "SECRET/private path"
        bad_records = (
            {**assignment("a"), "path": secret}, assignment("a", "boss"), assignment(secret),
            assignment(""), assignment(7), assignment("a", [secret]), assignment("a", replaces={}),
            assignment("a", first_pass_accepted=1), assignment("a", final_accepted=0),
            assignment("a", elapsed_s=True), assignment("a", elapsed_s=float("nan")),
            assignment("a", elapsed_s=float("inf")), assignment("a", status=[secret]),
            usage("a", "t", 1, "delta", i=-1), usage("a", "t", 1, "delta", i=True),
            usage("a", "t", 1, "delta", i=1.0), usage("a", "t", True, "delta"),
            usage("a", "t", 1, "total"), usage("a", "t", 1, [secret]), usage("a", secret, 1),
            usage("a", "t", 1, "delta", model=secret), usage("a", "t", 1, "delta", turn_id=secret),
            usage("a", "t", 1, "delta", turn_id=3), usage("a", "t", 1, "delta", cache_source=0),
            {"type": "note"}, {"type": [secret]}, [secret], secret,
        )
        for bad in bad_records:
            with self.assertRaises(ValueError) as caught:
                report([bad])
            self.assertNotIn("SECRET", str(caught.exception))
        for line in ('{"type":"assignment","assignment_id":"a","elapsed_s":NaN}',
                     '{"type": "SECRET', "[" * 100000):
            with self.assertRaises(ValueError) as caught:
                load([line])
            self.assertEqual(str(caught.exception), "line 1: invalid JSON")
        self.assertEqual(load(["", '{"type":"usage"}']), [{"type": "usage"}])


if __name__ == "__main__":
    unittest.main()
