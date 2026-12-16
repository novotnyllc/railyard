"""Verify fixed Node guest inputs and run isolated batches. Never run submitted JavaScript on the host."""

import concurrent.futures as cf
import hashlib
import json
import os
import signal
import subprocess as sp
import tempfile
import threading
import time
import uuid
from pathlib import Path as P

from fixture import (
    answers,
    cases,
    eligible,
    gates,
    goodeligible,
    goodresolve,
    old,
    resolve,
    root,
)

kernel = P(
    os.environ.get("ROUTING_KERNEL", root / "docs/plans/routing-pilot/kernel/vmlinux")
).resolve()
kd = "dece388830720fe8bddb41552fff5f486240aeece5acc0aebc1812761e3e3f66"
image = "node:24-bookworm"
digest = "49f7adaf9f1574bc45c20ea317139b39a59d7e758d0e93745e112fd85cb42623"


class IsolationError(RuntimeError):
    pass


def validate():
    if sha(kernel.read_bytes()) != kd:
        raise IsolationError("kernel digest mismatch")
    info = sp.check_output(
        ["container", "image", "inspect", image], timeout=5, stderr=sp.DEVNULL
    )
    if json.loads(info)[0]["id"] != digest:
        raise IsolationError("image digest mismatch")


def enc(x):
    return json.dumps(x, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def sha(x):
    return hashlib.sha256(x if isinstance(x, bytes) else x.encode()).hexdigest()


js = """const fs=require('fs'), d=JSON.parse(fs.readFileSync(0,'utf8')),out=process.stdout.write.bind(process.stdout),str=JSON.stringify;
(async()=>{let load=s=>import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'));
let {resolve}=await load(d[0]),{eligible}=await load(d[1]);
let a=d[2].map(t=>resolve(...t)),b=d[3].map(t=>eligible(...t));out(str([a,b]))})()"""


def guest(r, e):
    assert all(
        isinstance(s, str)
        and len(s.encode()) <= 4096
        and not any(
            x in s
            for x in (
                "import",
                "require",
                "process",
                "globalThis",
                "prototype",
                "eval(",
                "Function(",
                "constructor",
                "__proto__",
                "console",
                "Buffer",
                "fetch(",
                "WebAssembly",
                "debugger",
                "\x00",
            )
        )
        for s in [r, e]
    )
    name = "ry" + uuid.uuid4().hex[:14]
    cmd = [
        "container",
        "run",
        "-i",
        "--rm",
        "--name",
        name,
        "--network",
        "none",
        "--read-only",
        "--tmpfs",
        "/tmp",
        "--cpus",
        "1",
        "--memory",
        "768M",
        "--ulimit",
        "nproc=64",
        "--user",
        "1000:1000",
        "-k",
        str(kernel),
        image,
        "node",
        "--disable-proto=throw",
        "--disallow-code-generation-from-strings",
        "-e",
        js,
    ]
    t = time.monotonic()
    # A pipe bounds output even if the guest never exits. The input file is
    # unlinked temporary storage on the host, never a guest mount.
    with tempfile.TemporaryFile() as source:
        source.write(enc([r, e, cases, gates]).encode())
        source.seek(0)
        p = sp.Popen(
            cmd, stdin=source, stdout=sp.PIPE, stderr=sp.DEVNULL, start_new_session=True
        )

        def stop():
            if p.poll() is None:
                try:
                    os.killpg(p.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass

        timer = threading.Timer(11, stop)
        timer.start()
        try:
            with p.stdout:
                data = p.stdout.read(1048577)
            if len(data) > 1048576:
                stop()
            p.wait(timeout=max(0.01, 11.2 - (time.monotonic() - t)))
        finally:
            timer.cancel()
            stop()
            try:
                p.wait(timeout=0.2)
                if p.returncode:
                    for op in [["kill"], ["delete", "--force"]]:
                        try:
                            sp.run(
                                ["container", *op, name],
                                stdout=sp.DEVNULL,
                                stderr=sp.DEVNULL,
                                timeout=1,
                                check=False,
                            )
                        except sp.TimeoutExpired:
                            pass
                if (
                    name
                    in sp.check_output(
                        ["container", "list", "--all"], timeout=1, stderr=sp.DEVNULL
                    ).decode()
                ):
                    raise IsolationError("remaining guest " + name)
            except sp.SubprocessError as exc:
                raise IsolationError("cannot confirm guest removal " + name) from exc
        assert time.monotonic() - t <= 15 and len(data) <= 1048576 and p.returncode == 0
        result = json.loads(data)
        assert (
            type(result) is list
            and len(result) == 2
            and all(type(x) is list for x in result)
        )
        a, b = result
        assert (
            len(a) == len(cases)
            and len(b) == len(gates)
            and all(type(x) == str and len(x) < 32 for x in a)
            and all(type(x) == bool for x in b)
        )
        return [a, b, round(time.monotonic() - t, 3)]


def apply(r, e):
    with tempfile.TemporaryDirectory() as tmp:
        files = []
        for n, s in [("resolve", r), ("eligible", e)]:
            p = P(tmp) / (n + ".mjs")
            p.write_bytes(s.encode())
            files.append(p.read_bytes().decode())
        return guest(*files)


def preflight():
    if not __debug__:
        raise RuntimeError("run without Python optimization")
    validate()
    with cf.ThreadPoolExecutor(2) as pool:
        f = pool.submit(apply, resolve, eligible)
        g = pool.submit(apply, goodresolve, goodeligible)
        a, b, t = f.result()
        c, d, u = g.result()
        assert (
            c == answers
            and d == old
            and a[0] != answers[0]
            and b[3] != old[3]
            and a[30] == answers[30]
        )
        print(
            "Guest controls passed",
            len(a),
            "resolver cases and",
            len(b),
            "gate cases per guest",
            t,
            u,
            flush=True,
        )
        return [[a, b, t], [c, d, u]]
