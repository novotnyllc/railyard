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

    def fail_flash_worker(self, *, timeout=False):
        arm = self.data["strategies"]["E"]
        prefix = arm["id"]
        req = self.data["requests"]
        key = prefix + "w"
        self.assertEqual(req[key]["limit"], 8192)
        if timeout:
            req[key].pop("state")
            req[key].update(observed=None, fault=["TimeoutError", 1])
        else:
            req[key].update(state="incomplete", fault=["AssertionError", 1])
        self.data["faults"].append([key, *req[key]["fault"]])
        req[key].pop("output")
        for phase in "wis":
            self.data["observations"].pop(prefix + phase)
            if phase != "w":
                req.pop(prefix + phase)
        arm.update(status="failed", accepted=False)
        return key

    def test_incomplete_worker_is_never_a_result(self):
        key = self.fail_flash_worker()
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

    def test_timeout_excludes_failed_flash_path_without_blocking_opus_delta(self):
        key = self.fail_flash_worker(timeout=True)
        self.seal()
        model = "anthropic/claude-opus-99-1"
        update = delta.Delta(self.path, self.sha, "C", model)
        self.assertEqual(update.arms, list("CGIK"))
        self.assertNotIn(key, update.keep)
        child = self.run_delta(update)
        self.assertNotIn(key, child["requests"])
        self.assertEqual(child["strategies"]["E"]["status"], "untested")
        paths = report.replay(child)
        self.assertEqual(set(paths), set("ACDGIK"))
        self.assertNotIn("|E|", report.scorecard(child, paths, {}, report.sha(pilot.enc(child))))
        self.assertIn(key, self.data["requests"])
        self.assertNotIn("E", report.replay(self.data))

        migration = json.loads(Path(__file__).with_name("compatibility.json").read_text())
        self.data["settings"]["harnessSHA256"] = migration["transportFrom"]
        self.seal()
        migrated = self.run_delta(delta.Delta(self.path, self.sha, "C", model))
        self.assertEqual(set(report.replay(migrated)), set(paths))
        self.data["settings"]["harnessSHA256"]["runner.py"] = "0" * 64
        self.seal()
        with self.assertRaisesRegex(ValueError, "harness source changed"):
            self.run_delta(delta.Delta(self.path, self.sha, "C", model))

    def test_transport_exception_never_excuses_conflicting_or_missing_success_evidence(self):
        key = self.fail_flash_worker(timeout=True)
        worker = self.data["requests"][key]
        worker["observed"] = "wrong-model"
        self.seal()
        with self.assertRaisesRegex(ValueError, "incompatible model"):
            delta.Delta(self.path, self.sha, "C", "anthropic/claude-opus-99-1")
        worker["observed"] = None
        successful = self.data["requests"][self.data["strategies"]["G"]["id"] + "w"]
        successful["observed"] = None
        self.seal()
        with self.assertRaisesRegex(ValueError, "incompatible model"):
            delta.Delta(self.path, self.sha, "C", "anthropic/claude-opus-99-1")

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
                              (self.sha, "anthropic/claude-opus-5.5"),
                              (self.sha, "anthropic/claude-opus-5-5"),
                              (self.sha, "anthropic/claude-opus-5-5-20260928"),
                              (self.sha, "gpt-99.1-astra")):
            with self.assertRaises(ValueError):
                delta.Delta(self.path, digest, "C", model)
        self.data["payloads"][self.data["participant"]["ledger"]] = json.dumps([])
        self.seal()
        with self.assertRaises(ValueError):
            delta.Delta(self.path, self.sha, "C", "anthropic/claude-opus-99-1")

    def retire_parent(self):
        """Record the parent as the predecessor harness did, with Opus 5.5 in arm C."""
        old = "anthropic/claude-opus-5-5"
        self.data["settings"]["models"]["C"] = old
        for call in self.data["requests"].values():
            if call["account"] == "C":
                call.update(model=old, observed=old)
        migration = json.loads(Path(__file__).with_name("compatibility.json").read_text())
        self.data["settings"]["harnessSHA256"] = dict(migration["opusFrom"])
        self.seal()
        return migration

    def test_current_manifest_and_fresh_model_are_pinned(self):
        migration = json.loads(Path(__file__).with_name("compatibility.json").read_text())
        self.assertEqual(self.data["settings"]["harnessSHA256"], migration["to"])
        self.assertEqual([len(migration[key]) for key in ("from", "transportFrom", "opusFrom", "to")], [4, 6, 6, 6])
        self.assertEqual(self.data["settings"]["models"]["C"], "anthropic/claude-opus-5-6")

    def test_opus_parent_migrates_and_rejects_tampering(self):
        self.retire_parent()
        self.assertEqual(set(report.replay(self.data)), set("ACDEGIK"))
        update = delta.Delta(self.path, self.sha, "C", "anthropic/claude-opus-5-6")
        child = self.run_delta(update)
        self.assertEqual(set(report.replay(child)), set("ACDEGIK"))
        fresh = [c for c in child["requests"].values() if not c.get("historical")]
        self.assertTrue(fresh)
        self.assertFalse(any(delta.RETIRED.match(c["model"]) for c in fresh))
        for name in ("pilot.py", "delta.py", "report.py"):
            with self.subTest(name=name):
                self.retire_parent()
                self.data["settings"]["harnessSHA256"][name] = "0" * 64
                self.seal()
                with self.assertRaisesRegex(ValueError, "harness source changed"):
                    self.run_delta(delta.Delta(self.path, self.sha, "C", "anthropic/claude-opus-5-6"))

    def test_other_deltas_never_send_requests_to_a_retired_parent_model(self):
        self.retire_parent()
        for account, model, limit in (("A", "gpt-99.1-astra", None),
                                      ("F", "Abliterator/deepseek-v99.1-flash-abliterated", None)):
            with self.subTest(account=account), self.assertRaisesRegex(ValueError, "retired model"):
                delta.Delta(self.path, self.sha, account, model, flash_limit=limit)
        self.assertEqual(set(report.replay(self.data)), set("ACDEGIK"))
        # Declined branches leave only Astra work, which stays available.
        self.data = pilot.execute(pilot.clock(), pre=self.controls, read=True)
        for call in self.data["requests"].values():
            call["observed"] = call["model"]
        self.retire_parent()
        update = delta.Delta(self.path, self.sha, "A", "gpt-99.1-astra")
        self.assertEqual(update.caps, {"A": 2})
        self.run_delta(update)


if __name__ == "__main__":
    unittest.main()
