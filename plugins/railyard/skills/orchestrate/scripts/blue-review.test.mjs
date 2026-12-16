import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./blue-review.mjs", import.meta.url));
async function run(base, model = "gpt-6-sol", effort = "high") {
  const child = spawn(process.execPath, [script, base, model, effort], {
    env: { NODE_USE_ENV_PROXY: "1", HTTP_PROXY: "http://127.0.0.1:1" },
  });
  child.stdin.end("private material");
  const [[code], out, err] = await Promise.all([
    once(child, "close"), text(child.stdout), text(child.stderr),
  ]);
  return { code, out, err };
}

const failed = stage => ({ code: 1, out: "", err: "Blue review failed (" + stage + ").\n" });
const frame = event => "data: " + JSON.stringify(event) + "\r\n\r\n";
const completion = (metadata = {}, extra = []) => frame({ type: "response.completed", response: {
  ...metadata, status: "completed", output: [{ content: [
    { type: "other", text: "private" }, { type: "output_text", text: "finding" }, ...extra,
  ] }],
} });
const completed = completion();

test("sends a tool-free Blue request directly and prints only terminal text", async t => {
  let calls = 0;
  const server = createServer(async (req, res) => {
    calls++;
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/v1/responses");
    assert.equal(req.headers.authorization, undefined);
    const { instructions, ...body } = JSON.parse(await text(req));
    assert.match(instructions, /^Review only the supplied material.*concrete findings.*severity.*verdict/);
    assert.deepEqual(body, {
      model: "gpt-6-sol", reasoning: { effort: "high" },
      access_programs: { cyber: "daybreak_blue" },
      input: [{ role: "user", content: "private material" }],
      store: false, tools: [], stream: true,
    });
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.write(frame({ type: "response.output_text.delta", delta: "private" }) + completed.slice(0, 10));
    res.end(completed.slice(10));
  });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/v1";
  assert.deepEqual(await run(base), { code: 0, out: "finding\n", err: "" });
  for (const args of [[base.replace("127.0.0.1", "localhost")], [base.replace("//", "//user@")],
    [base + "?private"], [base, "gpt-latest"], [base, "gpt-6-sol-latest"], [base, undefined, "unknown"]]) {
    assert.deepEqual(await run(...args), failed("input validation"));
  }
  assert.equal(calls, 1);
});

test("rejects redirects, errors, malformed and incomplete streams without leaks", async t => {
  const replies = [[307, "private", "HTTP 307"], [403, "private", "HTTP 403"],
    [200, "data: private\n\n"],
    [200, completion({}, [{ type: "refusal", refusal: "private" }]), "completed response validation"],
    [200, frame({ type: "response.refusal.done" }) + completed],
    [200, completion({ model: "gpt-6-other" }), "model or effort mismatch"],
    [200, completion({ reasoning: { effort: "low" } }), "model or effort mismatch"],
    [200, frame({ type: "response.created" })], ...["response.failed", "response.incomplete", "error"]
      .map(type => [200, frame({ type, message: "private" }) + completed, type])];
  let calls = 0;
  const server = createServer((req, res) => {
    const [status, data] = replies[calls++] ?? [500, ""];
    res.writeHead(status, { Location: "/redirect", "Content-Type": "text/event-stream" });
    res.end(data);
  });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  for (const [, , stage = "response stream"] of replies)
    assert.deepEqual(await run("http://127.0.0.1:" + server.address().port + "/v1"), failed(stage));
  assert.equal(calls, replies.length);
});
