// @ts-check
//! 登录那几屏照这台浏览器记着的皮肤挂上它的登录样式（`src/kernel/signin-skin.js`，蓝图 `web.md`「连核心」第 1 条下面几款，miyu-web#107）：
//! 记着皮肤、存着这个皮肤的那一份的挂上；没记的、存的是别的皮肤的、读不了的照默认样子画，不发请求、不抛错。
//! 存的那一份在 `host/files.js` 的 `skinMark` 里：换了皮肤、回到出厂的，旧的那一份不再交出来。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mountSigninSkin } from '../../src/kernel/signin-skin.js';
import { skinMark } from '../../src/host/files.js';

/** 假的页面：`head` 里挂了什么 */
function fakeDocument() {
  /** @type {any[]} */
  const head = [];
  const doc = {
    head: { append: (/** @type {any} */ el) => head.push(el) },
    createElement: (/** @type {string} */ tag) => {
      const el = { tag, dataset: {}, textContent: '', remove: () => head.splice(head.indexOf(el), 1) };
      return el;
    },
  };
  return { doc: /** @type {any} */ (doc), head };
}

/** 假的记号：`get` 交记着的皮肤，`signin` 交存着的那一份；记下 `signin` 问过几次 @param {string|null} skin @param {Record<string, string>} kept */
function fakeMark(skin, kept) {
  const asked = /** @type {string[]} */ ([]);
  return { asked, mark: { get: () => skin, signin: (/** @type {string} */ id) => { asked.push(id); return kept[id] ?? null; } } };
}

test('记着皮肤、存着它的登录样式：head 里挂上，交回能撤下的那一个', () => {
  const { doc, head } = fakeDocument();
  const { mark } = fakeMark('moss', { moss: ':root[data-skin="moss"] .si { --si-paper: red; }' });
  const style = mountSigninSkin(doc, mark);
  assert.equal(head.length, 1);
  assert.equal(head[0].tag, 'style');
  assert.equal(head[0].dataset.signinSkin, 'moss');
  assert.match(head[0].textContent, /--si-paper: red/);
  style?.remove();
  assert.equal(head.length, 0);
});

test('没记皮肤：不挂，也不去读登录样式', () => {
  const { doc, head } = fakeDocument();
  const { mark, asked } = fakeMark(null, { moss: 'x' });
  assert.equal(mountSigninSkin(doc, mark), null);
  assert.equal(head.length, 0);
  assert.deepEqual(asked, []);
});

test('存的不是这个皮肤的、读的时候出错：照默认样子画，不抛错', () => {
  const { doc, head } = fakeDocument();
  assert.equal(mountSigninSkin(doc, fakeMark('pixel', { moss: 'x' }).mark), null);
  const broken = { get: () => 'moss', signin: () => { throw new Error('storage gone'); } };
  assert.equal(mountSigninSkin(doc, broken), null);
  assert.equal(head.length, 0);
});

/** 换掉全局的 `localStorage` 跑一段 @param {() => void} run */
function withStorage(run) {
  const disk = new Map();
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (/** @type {string} */ k) => disk.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => disk.set(k, String(v)), removeItem: (/** @type {string} */ k) => disk.delete(k) },
  });
  try { run(); } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete (/** @type {any} */ (globalThis)).localStorage;
  }
}

test('存的那一份跟着皮肤：只交给存它的那个皮肤，回到出厂的一起删掉', () => {
  withStorage(() => {
    skinMark.set('moss');
    skinMark.keepSignin('moss', 'A');
    assert.equal(skinMark.signin('moss'), 'A');
    assert.equal(skinMark.signin('pixel'), null);
    skinMark.keepSignin('moss', null);
    assert.equal(skinMark.signin('moss'), null);
    skinMark.keepSignin('moss', 'B');
    skinMark.set(null);
    assert.equal(skinMark.signin('moss'), null);
  });
});
