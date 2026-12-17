#!/usr/bin/env python3
"""Sanitized unit tests for assignment_report.py. Every ID is made up."""
import unittest

from assignment_report import report


def assignment(aid, role="implementation", **fields):
    return {"type": "assignment", "assignment_id": aid, "role": role, "status": "completed",
            "elapsed_s": 10, "quota": "known", **fields}


def usage(aid, thread, seq, kind="cumulative", i=None, c=None, o=None, **fields):
    return {"type": "usage", "assignment_id": aid, "thread_id": thread, "seq": seq, "kind": kind,
            "input_tokens": i, "cached_input_tokens": c, "output_tokens": o, **fields}


def row(result, aid):
    return next(r for r in result["assignments"] if r["assignment_id"] == aid)


class AssignmentReportTest(unittest.TestCase):
    def test_cumulative_deltas_repeats_and_reconnects(self):
        records = [
            assignment("a1", first_pass_accepted=False, final_accepted=True),
            assignment("a1", elapsed_s=25),  # reconnect repeats the assignment
            usage("a1", "t1", 1, i=100, c=0, o=10, model="m1"),
            usage("a1", "t1", 1, i=100, c=0, o=10, model="m1"),  # exact repeat
            usage("a1", "t1", 2, i=100, c=0, o=10, model="m1"),  # same checkpoint, new seq
            usage("a1", "t1", 3, i=300, c=150, o=30, model="m1", reasoning_tokens=15),
            usage("a1", "t2", 1, "delta", i=40, c=10, o=5, model="m1"),
        ]
        r = row(report(records), "a1")
        self.assertEqual((r["worker_starts"], r["turns"]), (2, 3))
        self.assertEqual(r["input_tokens"], 340)
        self.assertEqual(r["first_uncached_input"], 130)  # 100 on t1 and 30 on t2
        self.assertEqual(r["later_uncached_input"], 50)  # (300 - 150) - 100
        self.assertEqual(r["output_tokens"], 35)  # reasoning is never added
        self.assertEqual((r["elapsed_s"], r["model"], r["flags"]), (25, "m1", []))

    def test_decrease_missing_and_ambiguous_cache(self):
        records = [
            assignment("a1"),
            usage("a1", "t1", 1, i=100, c=20, o=10),
            usage("a1", "t1", 2, i=50, c=20, o=12),  # counter went down
            usage("a1", "t1", 3, i=80, c=30, o=20),
            assignment("a2"),
            usage("a2", "t2", 1, "delta", i=100, o=5),  # cache missing
            usage("a2", "t2", 2, "delta", i=100, c=0, o=5, cache_source="bridge_unknown"),
            usage("a2", "t2", 3, "delta", i=100, c=0, o=5),  # explicit zero
            usage("a2", "t2", 4, "delta", c=0),  # input and output missing
        ]
        result = report(records)
        a1, a2 = row(result, "a1"), row(result, "a2")
        self.assertEqual(a1["flags"], ["counter_decrease"])
        self.assertEqual((a1["input_tokens"], a1["output_tokens"]), (130, 18))
        self.assertEqual((a1["first_uncached_input"], a1["later_uncached_input"]), (80, 20))
        self.assertEqual(a2["flags"], ["cache_missing", "cache_zero_ambiguous",
                                       "missing_input", "missing_output"])
        self.assertEqual((a2["input_tokens"], a2["first_uncached_input"],
                          a2["later_uncached_input"]), (300, 0, 100))

    def test_cumulative_cache_gap_keeps_the_total(self):
        records = [assignment("a1"),
                   usage("a1", "t1", 1, i=100, c=0, o=1),
                   usage("a1", "t1", 2, i=200, o=2),
                   usage("a1", "t1", 3, i=300, c=120, o=3)]
        r = row(report(records), "a1")
        self.assertEqual((r["first_uncached_input"], r["later_uncached_input"]), (100, 80))
        self.assertEqual(r["flags"], ["cache_missing"])

    def test_overlap_mixed_and_unknown_are_not_attributed(self):
        records = [
            assignment("lead", "lead", quota="unknown"),
            assignment("fix", "repair", replaces="old", status=None, elapsed_s=None),
            assignment("old", status="replaced", first_pass_accepted=False, final_accepted=False),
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
        self.assertEqual(result["unattributed"], {"threads": 2, "records": 4})
        self.assertEqual(row(result, "lead")["flags"], ["quota_unknown", "thread_overlap"])
        self.assertEqual(row(result, "fix")["flags"],
                         ["elapsed_missing", "status_missing", "thread_overlap"])
        self.assertEqual((row(result, "old")["model"], row(result, "old")["flags"]),
                         ("mixed", ["model_mixed"]))
        self.assertEqual(row(result, "rev")["flags"], ["kind_mixed"])
        self.assertEqual(row(result, "ghost")["flags"],
                         ["assignment_missing", "quota_unknown", "repeat_conflict"])
        self.assertEqual(row(result, "ghost")["input_tokens"], 7)
        self.assertEqual(result["by_model"]["mixed"]["input_tokens"], 10)
        self.assertEqual(result["by_model"]["m1"]["assignments"], 1)  # only the ghost
        self.assertEqual(set(result["by_role"]),
                         {"lead", "repair", "implementation", "review", "unknown"})
        self.assertEqual(result["by_status"]["replaced"]["assignments"], 1)
        self.assertEqual(result["by_status"]["failed"]["assignments"], 1)
        self.assertEqual(result["first_pass"], {"accepted": 0, "rejected": 1, "unknown": 4})
        self.assertEqual(result["final"], {"accepted": 0, "rejected": 1, "unknown": 4})

    def test_rejects_unsanitized_or_invalid_records(self):
        for bad in ({**assignment("a"), "path": "x"}, assignment("a", "boss"),
                    usage("a", "t", 1, "delta", i=-1), usage("a", "t", 1, "delta", i=True),
                    usage("a", "t", 1, "total"), {"type": "note"}):
            with self.assertRaises(ValueError) as caught:
                report([bad])
            self.assertNotIn("x'", str(caught.exception))
        self.assertNotIn("cost", report([])["assignments"])


if __name__ == "__main__":
    unittest.main()
