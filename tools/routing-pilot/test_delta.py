"""Offline dependency and grading tests. No account or guest service is required."""

import json
import tempfile
import unittest
from pathlib import Path

import delta
import pilot
import report


class DeltaTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name).resolve() / "parent" / "baseline-v1.json"
        self.path.parent.mkdir()
        self.controls = [[["Y8"] * 40, [False] * 522, 0], [pilot.answers, pilot.old, 0]]
        self.data = pilot.execute(pilot.clock(), pre=self.controls)
        for call in self.data["requests"].values():
            call["observed"] = call["model"]
        self.seal()

    def seal(self):
        self.path.write_text(pilot.enc(self.data))
        self.sha = report.sha(self.path.read_bytes())

    def test_converged_descendants_are_reused(self):
        for route, model, maximum, sent in (
            ("A", "gpt-99.1-astra", 15, 11),
            ("C", "anthropic/claude-opus-99-1", 12, 8),
            ("F", "Abliterator/deepseek-v99.1-flash-abliterated", 6, 2),
        ):
            with self.subTest(route=route):
                update = delta.Delta(self.path, self.sha, route, model)
                self.assertEqual(update.max_slots, maximum)
                child = pilot.execute(pilot.clock(), pre=self.controls, update=update)
                self.assertEqual(set(report.replay(child)), set("ACDEGIK"))
                self.assertEqual(sum(v[0] for v in child["actual"].values()), sent)
                self.assertEqual(child["parentSHA256"], self.sha)
                self.assertEqual(report.sha(self.path.read_bytes()), self.sha)
                self.assertIsNotNone(report.verify_parent(self.path.parent.parent / "child" / self.path.name, child))

    def test_incomplete_worker_is_never_a_result(self):
        arm = self.data["strategies"]["E"]
        prefix = arm["id"]
        req = self.data["requests"]
        key = prefix + "w"
        self.assertEqual(req[key]["limit"], 8192)
        req[key].update(state="incomplete", fault=["AssertionError", 1])
        req[key].pop("output")
        for phase in "wis":
            self.data["observations"].pop(prefix + phase)
            if phase != "w":
                req.pop(prefix + phase)
        arm.update(status="failed", accepted=False)
        self.seal()
        paths = report.replay(self.data)
        self.assertNotIn("E", paths)
        self.assertNotIn("|E|", report.scorecard(self.data, paths, {}, self.sha))
        update = delta.Delta(self.path, self.sha, "F", "Abliterator/deepseek-v99.1-flash-abliterated")
        self.assertEqual(update.arms, ["G"])
        self.assertEqual(update.max_slots, 3)
        child = self.run_delta(update)
        self.assertNotIn(key, child["requests"])
        self.assertEqual(set(report.replay(child)), set("ACDGIK"))

    def run_delta(self, update):
        child = pilot.execute(pilot.clock(), pre=self.controls, update=update)
        pilot.check_baseline(child)
        report.verify_parent(self.path.parent.parent / "child" / self.path.name, child)
        return child

    def test_changed_lead_retires_its_declined_path_before_first_seal(self):
        self.data = pilot.execute(pilot.clock(), pre=self.controls, read=True)
        for call in self.data["requests"].values():
            call["observed"] = call["model"]
        self.seal()
        update = delta.Delta(self.path, self.sha, "A", "gpt-99.1-astra")
        instructions = report.delta(self.path, self.sha, self.data)
        self.assertNotIn("$railyard:orchestrate", instructions)
        self.assertIn("active client", instructions)
        for account, model in (("A", "gpt-99.1-astra"), ("C", "anthropic/claude-opus-99-1")):
            candidate = delta.Delta(self.path, self.sha, account, model)
            prompt = next(line for line in instructions.splitlines() if f"Compare {account}=" in line)
            self.assertIn(f"{candidate.max_slots + 10} total requests", prompt)
            self.assertEqual(candidate.max_slots, 2)
        child = self.run_delta(update)
        self.assertEqual(sum(v[0] for v in child["actual"].values()), 2)
        self.assertEqual(set(report.replay(child)), {"A", "C"})
        self.assertEqual(child["strategies"]["K"]["status"], "untested")
        self.assertNotIn("decline", child["strategies"]["K"])
        self.assertEqual(child["strategies"]["I"]["status"], "declined")


    def test_reject_tampering_and_aliases(self):
        for digest, model in (("0" * 64, "anthropic/claude-opus-99-1"),
                              (self.sha, "anthropic/claude-opus-latest"),
                              (self.sha, "gpt-99.1-astra")):
            with self.assertRaises(ValueError):
                delta.Delta(self.path, digest, "C", model)
        self.data["payloads"][self.data["participant"]["ledger"]] = json.dumps([])
        self.seal()
        with self.assertRaises(ValueError):
            delta.Delta(self.path, self.sha, "C", "anthropic/claude-opus-99-1")


if __name__ == "__main__":
    unittest.main()
