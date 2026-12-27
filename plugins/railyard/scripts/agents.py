"""Validate native specialists and manage standalone Codex definitions (POSIX, Python 3.11+)."""

import argparse
from collections import defaultdict
from contextlib import ExitStack, contextmanager
from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import stat
import subprocess
import sys

if os.name != "posix" or sys.version_info < (3, 11):
    print("Codex specialist lifecycle requires POSIX and Python 3.11 or later", file=sys.stderr)
    sys.exit(2)

import fcntl
import tomllib

ROOT = Path(__file__).resolve().parents[1]
HISTORY = "scripts/agents.sha256"
NAME = r"railyard-[a-z]+(?:-[a-z]+)*"
VERSION = r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}"
MARK = b"# railyard-managed: true\n"


class Problem(Exception):
    """Only messages safe to display, even with malformed private config."""


def version(s):
    if not re.fullmatch(VERSION, s):
        raise Problem("expected a stable x.y.z version")
    return tuple(map(int, s.split(".")))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def header(v, sha):
    return MARK + f"# railyard-agent-version: {v}\n# railyard-content-sha256: {sha}\n\n".encode()


@dataclass(frozen=True)
class Role:
    version: str
    sha: str
    data: bytes


def render(path):
    match = re.fullmatch(
        rf'---\nname: ({NAME})\ndescription: "([^"\\\n]+)"\n'
        rf'# railyard-agent-version: ({VERSION})\n---\n(.+)\n',
        path.read_bytes().decode(), re.DOTALL)
    if not match:
        raise Problem(f"invalid frontmatter, version or body in {path.name}")
    name, description, v, body = match.groups()
    if (path.name != name + ".md" or len(name) > 64 or not description.strip()
            or len(description) > 1024 or not body.strip() or "\r" in body
            or re.search(r"[\x00-\x1f\x7f]", description) or "\x00" in body
            or re.search(r"\]\(|\]\[|^\s*\[.+\]:|@\S+\.md|(?:^|\s)(?:\.\.?/|~/|/)", body, re.M)):
        raise Problem(f"expected matching filename and self-contained role in {path.name}")
    fields = dict(name=name, description=description, developer_instructions=body)
    data = "".join(f"{k} = {json.dumps(s, ensure_ascii=False)}\n" for k, s in fields.items()).encode()
    if tomllib.loads(data.decode()) != fields:
        raise Problem(f"invalid Codex rendering for {name}")
    sha = digest(data)
    return name, Role(v, sha, header(v, sha) + data)


def trusted_history(base):
    if not re.fullmatch("[0-9a-f]{40}|[0-9a-f]{64}", base):
        raise Problem("--base requires a full commit SHA")

    def git(*args):
        return subprocess.check_output(["git", *args], cwd=ROOT, stderr=subprocess.DEVNULL)

    prefix = git("rev-parse", "--show-prefix").decode().strip()
    if not git("ls-tree", base, HISTORY):
        if git("ls-tree", base, "agents"):
            raise Problem("trusted base is missing release history")
        return b""
    return git("show", f"{base}:{prefix}{HISTORY}")


def catalog(base=None):
    roles = {}
    folder = ROOT / "agents"
    if folder.is_symlink():
        raise Problem("expected native role directory")
    for path in sorted(folder.iterdir()):
        if path.name == ".DS_Store" and stat.S_ISREG(path.lstat().st_mode):
            continue
        if path.is_symlink() or not path.is_file() or path.suffix != ".md":
            raise Problem("expected flat native Markdown roles only")
        name, role = render(path)
        if name in roles:
            raise Problem("duplicate role")
        roles[name] = role
    if not roles or (ROOT / HISTORY).is_symlink():
        raise Problem("missing native roles or invalid history")

    record = (ROOT / HISTORY).read_bytes()
    previous = trusted_history(base) if base else b""
    if not record.startswith(previous) or not record.endswith(b"\n"):
        raise Problem("release history must be append-only")
    releases = defaultdict(dict)
    retired = set()
    changed = set()
    old_lines = previous.count(b"\n")
    for i, line in enumerate(record.decode().splitlines()):
        entry = re.fullmatch(rf"({NAME}) (?:({VERSION}) ([0-9a-f]{{64}})|retired -)", line)
        if not entry:
            raise Problem("invalid release history")
        name, v, sha = entry.groups()
        if base and i >= old_lines:
            if name in changed:
                raise Problem(f"multiple new releases for {name}")
            changed.add(name)
        versions = releases[name]
        if name in retired or (not v and not versions):
            raise Problem(f"invalid retirement for {name}")
        if not v:
            retired.add(name)
        elif versions and (version(v) <= version(next(reversed(versions)))
                           or sha == next(reversed(versions.values()))):
            raise Problem(f"expected changed content and increasing version for {name}")
        else:
            versions[v] = sha
    if roles.keys() != releases.keys() - retired:
        raise Problem("role set differs from active releases")
    for name, role in roles.items():
        if (role.version, role.sha) != next(reversed(releases[name].items())):
            raise Problem(f"check version and release digest for {name} ({role.version} {role.sha})")
    return roles, releases


DIR = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW


@contextmanager
def directory(path, create=False):
    """Pin each directory component. Never write through a symlink."""
    fd = os.open("/", DIR)
    try:
        for part in path.parts[1:]:
            try:
                child = os.open(part, DIR, dir_fd=fd)
            except FileNotFoundError:
                if not create:
                    yield None
                    return
                try:
                    os.mkdir(part, 0o700, dir_fd=fd)
                except FileExistsError:
                    pass
                child = os.open(part, DIR, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


def read(fd, filename):
    if fd is None:
        return None
    try:
        raw = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
    except FileNotFoundError:
        return None
    with os.fdopen(raw, "rb") as stream:
        if not stat.S_ISREG(os.fstat(raw).st_mode):
            raise Problem("expected a regular file")
        return stream.read()


def declarations(root, fd):
    """Look up aliases only in the files discovered under this layer."""
    with directory(root) as folder:
        settings = tomllib.loads((read(folder, "config.toml") or b"").decode()).get("agents", {})
    if not isinstance(settings, dict):
        raise Problem("invalid agents config")
    names = set()
    paths = set()
    for key, config in settings.items():
        if isinstance(config, dict):
            names.add(key.strip())
            if "config_file" in config:
                path = root / config["config_file"]
                if path.parent == root / "agents" and path.suffix == ".toml":
                    names.add(path.stem)
                else:
                    paths.add(path)

    def scan(folder, parent):
        for filename in os.listdir(folder):
            path = parent / filename
            mode = os.stat(filename, dir_fd=folder, follow_symlinks=False).st_mode
            if stat.S_ISLNK(mode):
                raise Problem("symlink in agent directory, verify manually")
            if stat.S_ISDIR(mode):
                child = os.open(filename, DIR, dir_fd=folder)
                try:
                    scan(child, path)
                finally:
                    os.close(child)
            elif filename.endswith(".toml"):
                try:
                    raw = read(folder, filename)
                    if raw is None:
                        raise Problem("agent directory changed during inspection")
                    data = tomllib.loads(raw.decode())
                except (tomllib.TOMLDecodeError, UnicodeError):
                    continue  # Invalid files still reserve their own installation path.
                name = data.get("name")
                if isinstance(name, str) and path != root / "agents" / (name.strip() + ".toml"):
                    names.add(name.strip())
                paths.discard(path)

    if fd is not None:
        scan(fd, root / "agents")
    if paths:
        raise Problem("unresolved config_file alias, verify manually")
    return names


def inspect(data, versions):
    if data is None:
        return "missing", None
    if not data.startswith(MARK):
        return "unmanaged", None
    match = re.match(rb"# railyard-agent-version: (" + VERSION.encode() + rb")\n", data[len(MARK):])
    if not match:
        return "modified", None
    v = match[1].decode()
    if version(v) > version(next(reversed(versions))):
        return "newer", v
    sha = versions.get(v)
    prefix = header(v, sha)
    if sha and data.startswith(prefix) and digest(data[len(prefix):]) == sha:
        return ("current" if v == next(reversed(versions)) else "outdated"), v
    return "modified", v


def link(fd, src, dest):
    os.link(src, dest, src_dir_fd=fd, dst_dir_fd=fd, follow_symlinks=False)


def recovery(fd, filename, versions, now):
    if fd is None:
        return None
    held = [name for name in os.listdir(fd)
            if re.fullmatch(rf"\.{re.escape(filename)}\.previous-[0-9a-f]{{24}}", name)]
    if not held:
        return None
    old = read(fd, held[0])
    if (len(held) != 1 or inspect(old, versions)[0] not in ("current", "outdated")
            or (now != old and inspect(now, versions)[0] not in ("current", "missing"))):
        raise Problem(f"conflict for {filename}, preserve .{filename}.previous-* and reconcile")
    return held[0], old


def restore(fd, filename, now, held, old):
    if read(fd, held) != old or read(fd, filename) != now:
        raise Problem(f"changed recovery files for {filename}")
    if now is None:
        link(fd, held, filename)
    if read(fd, held) != old:
        raise Problem(f"changed recovery file for {filename}")
    os.unlink(held, dir_fd=fd)


def replace(fd, filename, old, new):
    """Publish complete files without clobbering a concurrent creator."""
    suffix = secrets.token_hex(12)
    staged = f".{filename}.next-{suffix}"
    held = f".{filename}.previous-{suffix}"
    if new is not None:
        raw = os.open(staged, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=fd)
    try:
        if new is not None:
            with os.fdopen(raw, "wb") as stream:
                stream.write(new)
                stream.flush()
                os.fsync(raw)
        if old is not None:
            os.rename(filename, held, src_dir_fd=fd, dst_dir_fd=fd)
        try:
            if old is not None and read(fd, held) != old:
                raise Problem(f"concurrent edit to {filename}")
            if new is not None:
                link(fd, staged, filename)
        except BaseException:
            if old is not None:
                link(fd, held, filename)
                os.unlink(held, dir_fd=fd)
            raise
        if old is not None:
            if read(fd, held) != old:
                raise Problem(f"edit preserved in {held}")
            os.unlink(held, dir_fd=fd)
    finally:
        if new is not None:
            os.unlink(staged, dir_fd=fd)


def manage(args, roles, releases):
    names = [args.role] if args.role is not None else sorted(releases)
    if args.role is not None and args.role not in releases:
        raise Problem("unknown role")
    minimum = version(args.min_version) if args.min_version is not None else None
    if minimum and (args.role not in roles or version(roles[args.role].version) < minimum):
        print("no compatible release in this plugin", file=sys.stderr)
        return 1

    home = Path(os.path.abspath(os.environ.get("CODEX_HOME") or Path.home() / ".codex"))
    if args.project == "":
        raise Problem("expected a project path")
    project = Path(os.path.abspath(args.project or "."))
    if args.project and (not project.is_dir() or project / ".codex" == home):
        raise Problem("expected a distinct existing project directory")
    layers = []
    for parent in (project, *project.parents):
        if parent / ".codex" != home:
            layers.append(parent / ".codex")
        if (parent / ".git").exists() or parent == Path.home():
            break
    target = project / ".codex" if args.project else home
    write = not args.dry_run and args.action != "check"
    roots = [home, *reversed(layers)]
    # Only create a missing target after preflight, then recheck under its new lock.
    for create in (False, True):
        with ExitStack() as stack:
            folders = {}
            locks = {}
            for root in roots:
                fd = stack.enter_context(directory(root / "agents", create and root == target))
                folders[root] = fd
                if fd is not None:
                    info = os.fstat(fd)
                    identity = (info.st_dev, info.st_ino)
                    if identity in locks:
                        raise Problem("aliased agent directories")
                    locks[identity] = fd
            for _, fd in sorted(locks.items()):
                exclusive = write and fd == folders[target]
                fcntl.flock(fd, fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH)

            rows, edits, status = plan(args, names, roles, releases, minimum, home, target, folders)
            if write and edits:
                if folders[target] is None:
                    continue
                for operation, params in edits:
                    operation(folders[target], *params)
            for row in rows:
                print(*row)
            return status


def plan(args, names, roles, releases, minimum, home, target, folders):
    rows, edits = [], []
    protected = set()
    shadows = set()
    effective = False
    ok = True
    for root, fd in folders.items():
        selected = root == target
        scope = "user" if root == home else "project"
        conflicts = declarations(root, fd)
        for name in names:
            filename = name + ".toml"
            role = roles.get(name)
            data = read(fd, filename)
            pending = recovery(fd, filename, releases[name], data)
            action = ""
            blocked = selected and data is None and name in protected
            if pending and selected and args.action == "sync" and name not in conflicts and not blocked:
                edits.append((restore, (filename, data, *pending)))
                data = data or pending[1]
                action = "recover"

            state, v = inspect(data, releases[name])
            if name in conflicts:
                state = "conflict"
            elif pending and not action:
                state = "interrupted"
            if state == "missing" and (not role or not selected):
                continue

            compatible = role is not None and (state == "current" or (
                minimum is not None and state == "outdated" and version(v) >= minimum))
            if state != "missing":
                effective = compatible
            if not selected:
                action = "inherited" if root == home else "project override"
                if state not in ("current", "outdated"):
                    protected.add(name)
                if target == home:
                    if compatible:
                        shadows.discard(name)
                    else:
                        shadows.add(name)
            elif blocked and args.action == "sync":
                action = "preserve inherited role"
                ok = False
            elif args.action == "remove":
                if state in ("current", "outdated"):
                    action = "remove"
                    edits.append((replace, (filename, data, None)))
                elif state != "missing":
                    ok = False
            elif role and args.action == "sync" and state in ("missing", "outdated"):
                action += (" and " if action else "") + ("install" if data is None else "update")
                edits.append((replace, (filename, data, role.data)))
            elif not compatible:
                ok = False
            rows.append((scope, name, state, v or "-", "->", role.version if role else "obsolete",
                         "would" if args.dry_run and selected and action else "", action))
    if args.action == "check" and args.role:
        rows.append(("effective", args.role, "compatible" if effective else "unverified"))
        return rows, edits, int(not effective)
    return rows, edits, int(not ok or bool(shadows))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.set_defaults(min_version=None)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("validate").add_argument("--base", help="trusted merge-base commit SHA")
    for action in ("check", "sync", "remove"):
        sub = commands.add_parser(action)
        sub.add_argument("--role")
        sub.add_argument("--project", nargs="?", const=".", metavar="PATH")
        sub.add_argument("--dry-run", action="store_true")
        if action != "remove":
            sub.add_argument("--min-version")
    args = parser.parse_args()
    try:
        if args.action == "validate":
            roles, _ = catalog(args.base)
            print(f"validated {len(roles)} native and Codex roles")
            return 0
        if args.min_version is not None and not args.role:
            parser.error("--min-version requires --role")
        return manage(args, *catalog())
    except Problem as err:
        print(err, file=sys.stderr)
    except (OSError, ValueError, TypeError, RecursionError, subprocess.CalledProcessError) as err:
        # Config and parser errors can include secrets.
        print(f"cannot verify agent files or configuration ({type(err).__name__})", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
