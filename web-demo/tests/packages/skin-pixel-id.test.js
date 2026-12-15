// @ts-check
//! 像素风皮肤的编号和引导、登录那几屏认的是同一个（蓝图 `web.md`「第一次引导」第 2 条）：`skin` 包把挂进 `skin.packs` 的那一格的 `id`
//! 写进根上的 `data-skin`，引导的「像素关卡」、像素登录页都照它认。2026-10-30 引导改版时写成了软件包名 `skin-pixel`，皮肤编号是 `pixel`，
//! 选了像素风也一直是黑白那一套（2026-12-15 查出）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apply } from '../../packages/skin-pixel/index.js';
import { pixel } from '../../packages/welcome/screens.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** 像素风挂进 `skin.packs` 的编号（照包自己挂的那一格取，不写死） */
const mountedId = (() => {
  /** @type {any[]} */
  const got = [];
  apply({ slots: { mount: (/** @type {string} */ slot, /** @type {any} */ v) => got.push({ slot, v }) }, text: (/** @type {string} */ k) => k });
  const one = got.find((g) => g.slot === 'skin.packs');
  assert.ok(one, 'skin-pixel 没挂进 skin.packs');
  return String(one.v.id);
})();

/** 拿来和 `data-skin` 比的样式：引导两套、登录两套 */
const sheets = ['packages/welcome/pixel.css', 'packages/welcome/style.css', 'styles/signin-pixel.css', 'styles/signin.css'];

test('样式里拿来比 data-skin 的值都是像素风挂进去的编号', () => {
  for (const f of sheets) {
    const seen = new Set([...read(f).matchAll(/data-skin="([^"]*)"/g)].map((m) => m[1]));
    assert.ok(seen.size > 0, `${f} 里没有 data-skin 选择器`);
    assert.deepEqual([...seen], [mountedId], `${f} 认的是 ${[...seen].join('、')}`);
  }
});

test('screens.js 判像素关卡用的是像素风挂进去的编号', () => {
  const used = [...read('packages/welcome/screens.js').matchAll(/dataset\.skin\s*===\s*'([^']*)'/g)].map((m) => m[1]);
  assert.deepEqual(used, [mountedId]);
});

test('根上写着像素风的编号时，引导判成像素关卡；没写、写别的皮肤时不是', () => {
  const was = /** @type {any} */ (globalThis).document;
  try {
    for (const [skin, want] of [[mountedId, true], [undefined, false], ['other', false]]) {
      /** @type {any} */ (globalThis).document = { documentElement: { dataset: skin === undefined ? {} : { skin } } };
      assert.equal(pixel(), want, `data-skin=${skin}`);
    }
  } finally {
    /** @type {any} */ (globalThis).document = was;
  }
});
