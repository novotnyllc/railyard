// Compare Git's effective origin push URLs locally without logging credentials.
import { spawnSync } from "node:child_process";

const [expected, ...extra] = process.argv.slice(2);
if (!expected || extra.length || /[\r\n]/.test(expected)) {
  process.exitCode = 2;
} else {
  const result = spawnSync("git", ["remote", "get-url", "--push", "--all", "origin"]);
  // Match exactly one complete record. Keep both streams private on failure.
  const match = result.status === 0 && !result.error && !result.stderr.length
    && result.stdout.equals(Buffer.from(expected + "\n"));
  console.log(match);
  process.exitCode = match ? 0 : 1;
}
