import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enablePromptCopy } from '../src/lib/copy-prompt.mjs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const text = html.match(/<blockquote id="local-prompt">([^<]+)<\/blockquote>/)?.[1];
assert.match(text, /Local only\.$/);
assert.match(html, /<button[^>]+id="copy-prompt"[^>]+hidden/);
assert.match(html, /role="status" id="copy-status"/);

const button = { hidden: true };
const status = {};
const elements = { 'copy-prompt': button, 'local-prompt': { innerText: text }, 'copy-status': status };
const document = { getElementById: (id) => elements[id] };
enablePromptCopy(document, undefined);
assert.equal(button.hidden, true);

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
console.log('Local prompt preserved through copy, blocked retry and recovery.');
