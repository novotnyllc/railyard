import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enablePromptCopy } from '../src/lib/copy-prompt.mjs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const text = html.match(/<blockquote id="local-prompt">([^<]+)<\/blockquote>/)?.[1];
assert.match(text, /Read only\. Don’t edit files or run the checks\.$/);
assert.match(html, /<button[^>]+id="copy-prompt"[^>]+hidden/);
assert.match(html, /role="status" id="copy-status"/);

for (const page of ['start', 'start/install']) {
  const guide = readFileSync(new URL(`../dist/${page}/index.html`, import.meta.url), 'utf8');
  const firstPrompt = guide.match(/<pre [^>]*data-language="text"[^>]*>([\s\S]*?)<\/pre>/)?.[1];
  assert.equal(firstPrompt?.replace(/<[^>]+>/g, ''), text, page + ' should offer the same read-only first prompt');
}

const button = { hidden: true };
const status = {};
const elements = { 'copy-prompt': button, 'local-prompt': { innerText: text }, 'copy-status': status };
const controls = [];
const example = { dataset: { language: 'text' }, innerText: 'keep\n  line breaks', before: el => controls.push(el) };
const document = {
  getElementById: id => elements[id],
  querySelectorAll: () => [example, { ...example, dataset: { language: 'sh' } }],
  createElement: () => ({ setAttribute() {}, append(...children) { this.children = children; } }),
};
enablePromptCopy(document, undefined);
assert.equal(button.hidden, true);
assert.equal(controls.length, 0);

const writes = [];
const retry = Promise.withResolvers();
enablePromptCopy(document, {
  writeText(value) {
    writes.push(value);
    return writes.length === 2 ? retry.promise : Promise.resolve();
  },
});
assert.equal(button.hidden, false);
await button.onclick();
assert.deepEqual(writes, [text]);
assert.equal(status.textContent, 'Copied');

const pending = button.onclick();
assert.equal(status.textContent, 'Copying…');
await button.onclick();
assert.deepEqual(writes, [text, text]);
retry.reject(new Error('Denied'));
await pending;
assert.match(status.textContent, /copy it manually/);
await button.onclick();
assert.equal(status.textContent, 'Copied');
assert.equal(controls.length, 2);
assert.equal(controls[0].children[0].textContent, 'Copy prompt');
assert.equal(controls[1].children[0].textContent, 'Copy commands');
await controls[0].children[0].onclick();
assert.equal(writes.at(-1), example.innerText);
assert.equal(controls[0].children[1].textContent, 'Copied');
console.log('Guide and local prompts preserved through copy, blocked retry and recovery.');
