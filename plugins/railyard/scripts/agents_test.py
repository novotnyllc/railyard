"""Isolated lifecycle tests. Never target the invoking user's Codex installation."""

import concurrent.futures
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import tomllib
import unittest
from unittest.mock import patch

import agents


NAME = "railyard-engineer"
SELECT = ("--role", NAME)


class Specialists(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.project = self.root / "project"
        (self.project / ".git").mkdir(parents=True)
        self.env = {"HOME": str(self.root / "home"), "CODEX_HOME": str(self.root / "custom")}
        self.folder = self.root / "custom/agents"
        self.file = self.folder / (NAME + ".toml")
        self.native = self.root / "agents" / (NAME + ".md")
        self.history = self.root / agents.HISTORY
        self.history.parent.mkdir()
        shutil.copytree(agents.ROOT / "agents", self.native.parent)
        shutil.copy(agents.ROOT / agents.HISTORY, self.history)
        self.script = self.history.with_suffix(".py")
        shutil.copy(agents.__file__, self.script)

    def cli(self, *args, status=0):
        run = subprocess.run([sys.executable, "-B", self.script, *args], cwd=self.project,
                             env=self.env, capture_output=True, text=True, timeout=15)
        self.assertEqual(run.returncode, status, run.stdout + run.stderr)
        return run.stdout + run.stderr

    def release(self, changed=True):
        role = agents.render(self.native)[1]
        new = f"{agents.version(role.version)[0] + 1}.0.0"
        text = self.native.read_text().replace("version: " + role.version, "version: " + new)
        self.native.write_text(text + ("Additional behavior.\n" if changed else ""))
        with self.history.open("a") as out:
            print(NAME, new, agents.render(self.native)[1].sha, file=out)

    def test_native_and_generated_agree(self):
        self.cli("validate")
        self.assertIn("missing", self.cli("check", status=1))
        self.assertIn("would install", self.cli("sync", "--dry-run"))
        self.assertFalse(self.folder.parent.exists())
        self.cli("sync")
        self.cli("check")
        expected = {"product-manager", "product-researcher", "architect",
                    "engineering-lead", "engineer", "quality-lead",
                    "product-designer", "security-engineer", "reverse-engineer",
                    "technical-writer", "devops-engineer", "accessibility-specialist"}
        self.assertEqual({p.stem for p in self.folder.iterdir()}, {"railyard-" + s for s in expected})
        for path in self.folder.iterdir():
            front, body = (self.native.parent / (path.stem + ".md")).read_text().split("\n---\n")
            parsed = tomllib.loads(path.read_text())
            self.assertEqual(set(parsed), {"name", "description", "developer_instructions"})
            self.assertEqual(parsed["name"], path.stem)
            self.assertIn(f'description: "{parsed["description"]}"', front)
            self.assertEqual(parsed["developer_instructions"], body.removesuffix("\n"))
            self.assertIn(front.splitlines()[-1], path.read_text().splitlines())

    def test_concurrent_install_and_selective_upgrade(self):
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            results = list(pool.map(lambda _: self.cli("sync"), range(4)))
        self.assertEqual("".join(results).count("install"), 12)
        unchanged = {p: p.stat().st_mtime_ns for p in self.folder.iterdir() if p != self.file}
        original = self.file.read_bytes()
        v = agents.render(self.native)[1].version
        self.release()
        self.assertIn("outdated", self.cli("check", *SELECT, status=1))
        self.cli("check", *SELECT, "--min-version", v)
        self.cli("check", *SELECT, "--min-version", "90.0.0", status=1)
        self.cli("sync", "--dry-run")
        self.assertEqual(self.file.read_bytes(), original)
        self.cli("sync")
        self.assertNotEqual(self.file.read_bytes(), original)
        self.assertEqual(unchanged, {p: p.stat().st_mtime_ns for p in unchanged})
        self.cli("check")
        self.cli("remove", *SELECT, "--dry-run")
        self.assertTrue(self.file.exists())
        self.cli("remove", *SELECT)
        self.cli("remove", *SELECT)
        self.assertEqual(set(self.folder.iterdir()), set(unchanged))

    def test_preserve_edited_newer_and_unmanaged(self):
        self.cli("sync", *SELECT)
        data = self.file.read_bytes()
        v = agents.render(self.native)[1].version
        body = data.split(b"\n\n", 1)[1] + b"# edited\n"
        for state, local in [
            ("modified", data + b"# local"),
            ("modified", agents.header(v, agents.digest(body)) + body),
            ("modified", data.replace(b"version: ", b"version: 0")),
            ("newer", data.replace(v.encode(), b"999.0.0")),
            ("unmanaged", b"name = 'custom'"),
        ]:
            self.file.write_bytes(local)
            for cmd in ["sync", "remove"]:
                self.assertIn(state, self.cli(cmd, *SELECT, status=1))
                self.assertEqual(self.file.read_bytes(), local)

    def test_layers_and_aliases(self):
        self.env["CODEX_HOME"] = ""
        self.cli("sync")
        user = self.root / "home/.codex/agents" / self.file.name
        original = user.read_bytes()
        project = self.project / ".codex/agents"
        nested = project / "nested"
        nested.mkdir(parents=True)
        other = nested / "other.toml"
        other.write_text(f'name = " {NAME} "\ndescription = "local"\ndeveloper_instructions = "test"\n')
        self.assertIn("project override", self.cli("check", *SELECT, status=1))
        self.assertIn("conflict", self.cli("sync", "--project", *SELECT, status=1))
        self.assertFalse((project / self.file.name).exists())
        other.unlink()
        config = project.parent / "config.toml"
        config.write_text(f'[agents.{NAME}]\ndescription = "local"\n')
        self.assertIn("conflict", self.cli("sync", "--project", *SELECT, status=1))
        config.write_text(f'[agents.alias]\nconfig_file = "agents/{self.file.name}"\n')
        self.assertIn("conflict", self.cli("sync", "--project", *SELECT, status=1))
        config.unlink()
        self.cli("sync", "--project", str(self.project), *SELECT)
        config.write_text(f'[agents.alias]\nconfig_file = "agents/{self.file.name}"\n')
        self.assertIn("conflict", self.cli("remove", "--project", *SELECT, status=1))
        self.assertEqual((project / self.file.name).read_bytes(), original)
        self.assertEqual(user.read_bytes(), original)

    def test_untrusted_paths_and_errors(self):
        self.folder.mkdir(parents=True)
        config = self.folder.parent / "config.toml"
        for value in ['[agents.alias]\nconfig_file = "/secret/file"', 'token = "secret']:
            config.write_text(value)
            self.assertNotIn("secret", self.cli("sync", status=2))
            self.assertFalse(self.file.exists())
        config.unlink()
        other = self.root / "other"
        other.write_text("secret")
        self.file.symlink_to(other)
        self.cli("sync", status=2)
        self.assertEqual(other.read_text(), "secret")
        self.file.unlink()
        self.folder.rmdir()
        self.folder.symlink_to(self.project)
        self.cli("sync", status=2)
        self.assertFalse((self.project / self.file.name).exists())

    def test_targeted_compatibility_checks_effective_layer(self):
        self.cli("sync", "--project", *SELECT)
        self.assertFalse(self.file.exists())
        self.assertIn("project override", self.cli("check", *SELECT))
        self.cli("check", status=1)  # Inventory still reports a missing user install.
        self.cli("remove", "--project", *SELECT)
        self.cli("sync", *SELECT)
        self.cli("check", "--project", *SELECT)
        parent = self.project / ".codex/agents" / self.file.name
        parent.write_text('name = "local"')
        self.project = self.project / "child"
        self.project.mkdir()
        self.assertIn("project override", self.cli("check", *SELECT, status=1))
        self.cli("sync", "--project", *SELECT, status=1)
        self.assertFalse((self.project / ".codex/agents" / self.file.name).exists())
        parent.unlink()
        config = self.folder.parent / "config.toml"
        config.write_text(f'[agents.alias]\nconfig_file = "agents/{self.file.name}"\n')
        self.assertIn("conflict", self.cli("check", *SELECT, status=1))

    def test_retirement_and_interrupted_update(self):
        self.cli("sync", *SELECT)
        old = self.file.read_bytes()
        self.release()
        held = self.folder / (f".{self.file.name}.previous-" + "a" * 24)
        self.file.rename(held)
        self.assertIn("interrupted", self.cli("check", *SELECT, status=1))
        self.cli("sync", *SELECT)
        self.assertFalse(held.exists())
        self.assertNotEqual(self.file.read_bytes(), old)
        held.write_bytes(old + b"# edit")
        self.cli("sync", *SELECT, status=2)
        self.assertEqual(held.read_bytes(), old + b"# edit")
        held.unlink()
        backup = self.folder / f".{self.file.name}.previous-user"
        backup.write_bytes(old)
        self.native.unlink()
        with self.history.open("a") as out:
            print(NAME, "retired -", file=out)
        self.assertIn("obsolete", self.cli("sync", *SELECT, status=1))
        self.assertTrue(self.file.exists())
        self.cli("remove", *SELECT)
        self.assertFalse(self.file.exists())
        self.assertEqual(backup.read_bytes(), old)

    def test_concurrent_edits_and_no_clobber(self):
        self.folder.mkdir(parents=True)
        self.file.write_bytes(b"local")
        with agents.directory(self.folder) as fd:
            with self.assertRaises(FileExistsError):
                agents.replace(fd, self.file.name, None, b"new")
            for new in (b"new", None):
                with self.assertRaises(agents.Problem):
                    agents.replace(fd, self.file.name, b"old", new)
                self.assertEqual(self.file.read_bytes(), b"local")
            rename = os.rename

            def concurrent_create(*args, **kwargs):
                rename(*args, **kwargs)
                self.file.write_bytes(b"concurrent")

            with patch.object(os, "rename", concurrent_create), self.assertRaises(FileExistsError):
                agents.replace(fd, self.file.name, b"local", b"new")
            self.assertEqual(self.file.read_bytes(), b"concurrent")
            self.assertEqual(next(self.folder.glob(".*.previous-*")).read_bytes(), b"local")

    def test_project_alias_prevents_user_writes_and_recovery(self):
        self.cli("sync")
        old = self.file.read_bytes()
        self.release()
        config = self.project / ".codex/config.toml"
        config.parent.mkdir()
        config.write_text(f'[agents.team]\nconfig_file = "{self.file}"\n')
        snapshot = {p: p.read_bytes() for p in self.folder.iterdir()}
        for action in ("remove", "sync"):
            with self.subTest(action=action):
                self.cli(action, status=2)
                self.assertEqual(snapshot, {p: p.read_bytes() for p in self.folder.iterdir()})
        held = self.folder / (f".{self.file.name}.previous-" + "a" * 24)
        self.file.rename(held)
        self.cli("sync", status=2)
        self.assertEqual(held.read_bytes(), old)
        self.assertFalse(self.file.exists())

    def test_project_cannot_shadow_protected_inherited_roles(self):
        self.cli("sync", *SELECT)
        current = self.file.read_bytes()
        source, history = self.native.read_bytes(), self.history.read_bytes()
        self.release()
        self.cli("sync", *SELECT)
        newer = self.file.read_bytes()
        self.native.write_bytes(source)
        self.history.write_bytes(history)
        parent = self.project / ".codex/agents"
        parent.mkdir(parents=True)
        self.project = self.project / "child"
        self.project.mkdir()
        target = self.project / ".codex/agents" / self.file.name
        for inherited in (self.file, parent / self.file.name):
            for state, content in (("newer", newer), ("modified", current + b"# edit"),
                                   ("unmanaged", b'name = "local"')):
                inherited.write_bytes(content)
                for preview in (["--dry-run"], []):
                    output = self.cli("sync", "--project", *SELECT, *preview, status=1)
                    self.assertIn(state, output)
                    self.assertFalse(target.exists())
                    self.assertEqual(inherited.read_bytes(), content)
            inherited.unlink()
        self.file.write_bytes(current)
        config = self.folder.parent / "config.toml"
        config.write_text(f'[agents.alias]\nconfig_file = "agents/{self.file.name}"\n')
        self.cli("sync", "--project", *SELECT, status=1)
        self.assertFalse(target.exists())
        config.unlink()
        held = self.folder / (f".{self.file.name}.previous-" + "a" * 24)
        self.file.rename(held)
        self.cli("sync", "--project", *SELECT, status=1)
        self.assertFalse(target.exists())
        held.rename(self.file)
        self.cli("sync", "--project", *SELECT)
        self.assertEqual(target.read_bytes(), current)
        target.unlink()
        self.release()
        self.cli("sync", "--project", *SELECT)
        self.assertEqual(target.read_bytes(), newer)
        self.assertEqual(self.file.read_bytes(), current)

    def test_recover_before_removal_and_preview_repair(self):
        self.cli("sync", *SELECT)
        old = self.file.read_bytes()
        self.release()
        held = self.folder / (f".{self.file.name}.previous-" + "a" * 24)
        self.file.rename(held)
        for alongside in (False, True):
            held.write_bytes(old)
            snapshot = {p: p.read_bytes() for p in self.folder.iterdir()}
            for preview in (["--dry-run"], []):
                result = self.cli("remove", *SELECT, *preview, status=1)
                self.assertIn("interrupted", result)
            planned = self.cli("sync", *SELECT, "--dry-run")
            self.assertIn("would recover", planned)
            self.assertEqual("update" in planned, not alongside)
            self.assertEqual(snapshot, {p: p.read_bytes() for p in self.folder.iterdir()})
            self.cli("sync", *SELECT)
            self.assertFalse(held.exists())
            self.assertEqual(self.file.read_bytes(), agents.render(self.native)[1].data)
        self.cli("remove", *SELECT)
        self.assertFalse(self.file.exists())

    def test_only_regular_finder_metadata_is_ignored(self):
        metadata = self.native.parent / ".DS_Store"
        metadata.write_bytes(b"metadata")
        self.cli("validate")
        self.cli("sync")
        metadata.unlink()
        metadata.symlink_to(self.native)
        self.cli("validate", status=2)
        metadata.unlink()
        metadata.mkdir()
        self.cli("validate", status=2)
        metadata.rmdir()
        (metadata.parent / "unknown.txt").touch()
        self.cli("validate", status=2)

    def test_invalid_sources(self):
        source = self.native.read_text()
        for invalid in [
            source + "Behavior change\n",
            source.replace("version: ", "version: 0"),
            source.replace("name: ", "model: unexpected\nname: "),
            source.replace(NAME, "railyard-architect"),
            source + "[broken](missing.md)\n",
        ]:
            self.native.write_text(invalid)
            self.cli("validate", status=2)
        self.native.write_text(source)
        self.release(changed=False)
        self.cli("validate", status=2)

    def test_release_history_against_trusted_base(self):
        base = self.history.read_bytes()
        with patch.object(agents, "ROOT", self.root), patch.object(agents, "trusted_history", return_value=base):
            self.release()
            agents.catalog("base")
            latest = self.history.read_bytes()
            self.release()
            with self.assertRaises(agents.Problem):
                agents.catalog("base")
            self.history.write_bytes(latest.replace(base, b""))
            with self.assertRaises(agents.Problem):
                agents.catalog("base")
            self.history.write_bytes(base)
            with self.assertRaises(agents.Problem):
                agents.catalog("base")

    def test_rehashed_edit_and_rollback(self):
        base = self.history.read_bytes()
        old = agents.render(self.native)[1]
        self.native.write_text(self.native.read_text() + "Change.\n")
        changed = agents.render(self.native)[1]
        self.history.write_bytes(base.replace(old.sha.encode(), changed.sha.encode()))
        with patch.object(agents, "ROOT", self.root), patch.object(agents, "trusted_history", return_value=base):
            with self.assertRaises(agents.Problem):
                agents.catalog("base")
        self.history.write_bytes(base + f"{NAME} 0.1.0 {changed.sha}\n".encode())
        self.native.write_text(self.native.read_text().replace("version: " + old.version, "version: 0.1.0"))
        self.cli("validate", status=2)


if __name__ == "__main__":
    unittest.main()
