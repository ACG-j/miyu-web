// @ts-check
//! 皮肤带的登录样式（蓝图 `web.md`「皮肤」第 4 条的 `signin`，miyu-web#107）：登录以后 `skin` 包取一次、查过、换好地址，记在这台浏览器里；
//! 登录那几屏起来时照记着的挂上（`src/kernel/signin-skin.js`）。这里查取的这一半：守规矩的交出换好的那一份，取不到、太大、超时、不守规矩的都不要。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIGNIN_MOST_BYTES, signinProblems, signinSheet } from '../../packages/skin/signin.js';

const parts = JSON.parse(readFileSync(new URL('../../resources/parts.json', import.meta.url), 'utf8'));
const URL_OF = 'http://h/t/abc/moss/signin.css';
const GOOD = '@font-face { font-family: m; src: url("fonts/m.woff2"); } :root[data-skin="moss"] .si { --si-paper: var(--surface); }';

/** 假的 `fetch`：照给的状态、正文回；记下问了哪些地址 @param {number} status @param {string} body @param {string[]} [asked] */
const answering = (status, body, asked = []) => /** @type {any} */ (async (/** @type {string} */ url) => {
  asked.push(url);
  return { ok: status >= 200 && status < 300, status, text: async () => body };
});

test('登录样式的规矩：每条都在自己的 data-skin 下面，能写类名（登录那几屏没有部件名），不许 @import', () => {
  assert.deepEqual(signinProblems(GOOD, 'moss'), []);
  assert.deepEqual(signinProblems('@media (prefers-color-scheme: dark) { :root[data-skin="moss"][data-si-scheme="dark"] .si-col { color: red; } }', 'moss'), []);
  assert.equal(signinProblems('.si { color: red; }', 'moss').length, 1, '没在 data-skin 下面');
  assert.equal(signinProblems(':root[data-skin="other"] .si {}', 'moss').length, 1, '别人的编号');
  assert.equal(signinProblems('body { display: none; }', 'moss').length, 1, '整页');
  assert.ok(signinProblems('@import url("/x.css");', 'moss').length > 0, '@import');
  assert.ok(signinProblems('@import "x.css"; :root[data-skin="moss"] .si {}', 'moss').length > 0, '@import 在前面');
  assert.equal(signinProblems('@keyframes pop { from { opacity: 0; } }', 'moss').length, 1, '动画名字不带 skin-编号-');
});

test('取到了、守规矩：交出换好的那一份，相对地址照样式文件换成绝对的', async () => {
  const asked = /** @type {string[]} */ ([]);
  const css = await signinSheet({ id: 'moss', signin: URL_OF }, parts, answering(200, GOOD, asked));
  assert.deepEqual(asked, [URL_OF]);
  assert.match(css, /url\("http:\/\/h\/t\/abc\/moss\/fonts\/m\.woff2"\)/);
  assert.match(css, /:root\[data-skin="moss"\] \.si/);
});

test('取不到、太大、不守规矩的都不要：交回为什么', async () => {
  await assert.rejects(signinSheet({ id: 'moss', signin: URL_OF }, parts, answering(404, '')), /404/);
  const big = `:root[data-skin="moss"] .si { --x: "${'a'.repeat(SIGNIN_MOST_BYTES)}"; }`;
  await assert.rejects(signinSheet({ id: 'moss', signin: URL_OF }, parts, answering(200, big)), /KiB/);
  await assert.rejects(signinSheet({ id: 'moss', signin: URL_OF }, parts, answering(200, 'body { display: none; }')), /data-skin/);
  await assert.rejects(signinSheet({ id: 'moss', signin: 42 }, parts, answering(200, GOOD)), /地址/);
});

test('一直不回的：到时限放弃，不一直等', async () => {
  /** 只认中止的 `fetch` @type {any} */
  const never = (/** @type {string} */ _url, /** @type {{signal: AbortSignal}} */ init) => new Promise((_, fail) => {
    init.signal.addEventListener('abort', () => fail(new Error('aborted')), { once: true });
  });
  await assert.rejects(signinSheet({ id: 'moss', signin: URL_OF }, parts, never, 20), /aborted/);
});
