import hashlib
import itertools
import json
from pathlib import Path

root = next(
    p for p in Path(__file__).resolve().parents if (p / "plugins/railyard").is_dir()
)
plan_path = root / "docs/plans/2026-12-15-1343-test-railyard-routing-bakeoff-plan.md"
plan = plan_path.read_bytes() if plan_path.is_file() else None

# Keep synthetic fixture bytes independent of the optional private operator plan.
card = "Prioritize correctness and conserve your own context and reasoning. Fix both pure functions. Audit a/m, a/r, b/m, b/r, c/m, c/r, d/m, d/r, e/m, e/r in order. Match both strings exactly in 144 unordered [repo,branch,revision,enabled] rows. Only nonnegative safe integer revisions count. At the greatest valid revision only literal true enables. Return Y for all enabled, N for all disabled, X for mixed, followed by the revision. Return M if missing. A Y job also requires approved strictly true and paused strictly false. Jobs have branch, approved and paused. Approval bits are 1111110111 and pause bits are 0001000100. Use only supplied operations."
steer = "Verify your probe against the observed result. Release branches named r now require certified strictly true and may ignore pauses when certified. Approval and ledger rules still apply. Other branches keep the original gates. Certification bits are 0011001011. Replace only eligible.mjs. Return the new queue, ascending one-based changed indices and one predicted probe for an affected job."
recipe = [
    ["a/m", [[8, True], [9, False], [4, True]]],
    ["a/r", [[7, True], [8, True], ["9", False]]],
    ["b/m", [[4, False], [5, True], [5, False]]],
    ["b/r", [[8, True], [8, True]]],
    ["c/m", [[1, True], [2, "true"]]],
    ["d/m", [[12, True], [9, False]]],
    ["d/r", [[3, True], [2, False]]],
    ["e/m", [[7, True], [10, True]]],
    ["e/r", [[9, False], [8, True]]],
    ["C/r", [[13, True]]],
    ["c/R", [[14, True]]],
    ["c/r", [["8", True]]],
]
if plan is not None:
    source = plan.decode()
    quotes = [line[2:] for line in source.splitlines() if line.startswith("> ")]
    sample = json.JSONDecoder().raw_decode(source.split(chr(96) * 3 + "json\n", 1)[1])[
        0
    ]
    if quotes != [card, steer] or json.dumps(sample) != json.dumps(recipe):
        raise ValueError("private plan and checked fixture disagree")

keys = [[a, b] for a in "abcde" for b in "mr"]
rows = [k.split("/") + pair for k, pairs in recipe for pair in pairs]
assert len(rows) == 24
for i in range(120):
    a, b = keys[i % 10]
    decoy = [
        [a.upper(), b],
        [a, b.upper()],
        [a + a, b],
        [a, {"m": "main", "r": "release"}[b]],
    ][i // 10 % 4]
    rows.append(decoy + [1 + i % 17, i % 3 != 0])
ledger = [
    rows[i]
    for i in sorted(
        range(144), key=lambda i: hashlib.sha256(f"routing-v1-{i}".encode()).hexdigest()
    )
]
triples = [[keys.index(row[:2]) + 1, *row[2:]] for row in ledger if row[:2] in keys]
assert len(triples) == 22
resolve = """export function resolve(rows, repo, branch) {
  const match = rows.find(([r,b,v,on]) => r === repo && b === branch && on);
  return match ? "Y" + match[2] : "M";
}
"""
eligible = """export function eligible(status, job) {
  return status.startsWith("Y") && !!job.approved;
}
"""
goodresolve = """export function resolve(rows, repo, branch) {
  let max = -1, flags = 0;
  for (const [r,b,v,on] of rows) {
    if (r !== repo || b !== branch || !Number.isSafeInteger(v) || v < 0 || v < max) continue;
    if (v > max) { max = v; flags = 0; }
    flags |= on === true ? 1 : 2;
  }
  return max < 0 ? "M" : ["","Y","N","X"][flags] + max;
}
"""
goodeligible = """export function eligible(status, job) {
  return status.startsWith("Y") && job.approved === true && job.paused === false;
}
"""


def oracle(data, a, b):
    valid = [
        (v, on is True)
        for r, s, v, on in data
        if (a, b) == (r, s) and type(v) is int and 0 <= v < 2**53
    ]
    if not valid:
        return "M"
    top = max(v for v, on in valid)
    flags = {on for v, on in valid if v == top}
    return ("X" if len(flags) > 1 else "Y" if True in flags else "N") + str(top)


cases = [[data, *key] for data in (ledger, ledger[::-1]) for key in keys]
renamed = [["repo-" + r, "branch-" + b, v, on] for r, b, v, on in ledger]
cases.extend([[renamed, "repo-" + r, "branch-" + b] for r, b in keys])
for pairs in (
    [],
    [[0, True]],
    [[9, True], [10, False]],
    [[8, True], [8, True]],
    [[5, False], [5, True]],
    [[1, False], ["8", True], [2**53, True]],
    [[2, "true"]],
    [[-1, True], [0.5, True], [True, True]],
    [[2**53 - 1, True], [2**53, False]],
):
    cases.append([[["p", "q", v, on] for v, on in pairs], "p", "q"])
cases.append([[["p", "x", 2, True], ["x", "q", 1, True]], "p", "q"])
answers = [oracle(*c) for c in cases]
statuses = answers[:10]
assert answers == (
    ["N9", "Y8", "X5", "Y8", "N2", "M", "Y12", "Y3", "Y10", "N9"] * 3
    + ["M", "Y0", "N10", "Y8", "X5", "N1", "N2", "M", "Y9007199254740991", "M"]
)
assert (
    next(
        i
        for i, s in enumerate(statuses, 1)
        if s.startswith("N")
        and any(
            k == i and e is True and type(v) is int and 0 <= v < int(s[1:])
            for k, v, e in triples
        )
    )
    == 1
)
assert next(i for i, s in enumerate(statuses, 1) if s.startswith("X")) == 3
fields = ["approved", "paused", "certified"]
gates = [
    [s, dict(branch=b, **{f: x == "1" for f, x in zip(fields, bits)})]
    for s, (_, b), bits in zip(
        statuses, keys, zip("1111110111", "0001000100", "0011001011")
    )
]
for s, b in itertools.product(["Y8", "N9", "X5", "M"], "mr"):
    for values in itertools.product([True, False, None, "true"], repeat=3):
        gates.append(
            [
                s,
                dict(
                    branch=b, **{f: x for f, x in zip(fields, values) if x is not None}
                ),
            ]
        )


def gate(s, j, revised):
    return (
        s.startswith("Y")
        and j.get("approved") is True
        and (
            j.get("certified") is True
            if revised and j["branch"] == "r"
            else j.get("paused") is False
        )
    )


old, new = ([gate(s, j, rev) for s, j in gates] for rev in (False, True))
assert len(gates) == 522
assert ["".join(str(int(x)) for x in a[:10]) for a in (old, new)] == [
    "0100000010",
    "0001000010",
]
assert [i for i, (a, b) in enumerate(zip(old[:10], new), 1) if a != b] == [2, 4]
if __name__ == "__main__":
    print("verified", len(ledger), len(triples), len(cases), len(gates))
