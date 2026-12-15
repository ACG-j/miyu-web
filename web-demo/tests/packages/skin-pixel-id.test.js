// @ts-check
//! 像素风皮肤的编号和引导、登录那几屏认的是同一个（蓝图 `web.md`「第一次引导」第 2 条）：`skin` 包把挂进 `skin.packs` 的那一格的 `id`
//! 写进根上的 `data-skin`，引导的「像素关卡」、像素登录页都照它认。2026-10-30 引导改版时写成了软件包名 `skin-pixel`，皮肤编号是 `pixel`，
//! 选了像素风也一直是黑白那一套（2026-12-15 查出）。同一天像素风拿出发行版、成了社区软件包 `webui-theme-pixel`，网页里只留
//! 常量 `PIXEL_SKIN`（`src/lib/pixel-skin.js`）：它要等于那个包挂进去的编号，样式、`screens.js` 都对着它。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PIXEL_SKIN } from '../../src/lib/pixel-skin.js';
import { pixel } from '../../packages/welcome/screens.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** 像素风挂进 `skin.packs` 的编号：社区软件包 `webui-theme-pixel` 的 `web/index.js` 写死的 `pixel`，人存的皮肤选择也是它 */
const mountedId = 'pixel';

test('PIXEL_SKIN 是社区包 webui-theme-pixel 挂进去的编号', () => {
  assert.equal(PIXEL_SKIN, mountedId, '改了这个常量，装了像素风的人登录页、引导就不换像素关卡了');
});

/** 拿来和 `data-skin` 比的样式：引导两套、登录两套 */
const sheets = ['packages/welcome/pixel.css', 'packages/welcome/style.css', 'styles/signin-pixel.css', 'styles/signin.css'];

test('样式里拿来比 data-skin 的值都是 PIXEL_SKIN', () => {
  for (const f of sheets) {
    const seen = new Set([...read(f).matchAll(/data-skin="([^"]*)"/g)].map((m) => m[1]));
    assert.ok(seen.size > 0, `${f} 里没有 data-skin 选择器`);
    assert.deepEqual([...seen], [PIXEL_SKIN], `${f} 认的是 ${[...seen].join('、')}`);
  }
});

test('screens.js 判像素关卡对着 PIXEL_SKIN，不另写一个字面的编号', () => {
  const src = read('packages/welcome/screens.js');
  const used = [...src.matchAll(/dataset\.skin\s*===\s*([\w'"-]+)/g)].map((m) => m[1]);
  assert.deepEqual(used, ['PIXEL_SKIN']);
  assert.match(src, /import \{ PIXEL_SKIN \} from '\.\.\/\.\.\/src\/lib\/pixel-skin\.js';/);
});

test('根上写着像素风的编号时，引导判成像素关卡；没写、写别的皮肤时不是', () => {
  const was = /** @type {any} */ (globalThis).document;
  try {
    for (const [skin, want] of [[PIXEL_SKIN, true], [undefined, false], ['other', false]]) {
      /** @type {any} */ (globalThis).document = { documentElement: { dataset: skin === undefined ? {} : { skin } } };
      assert.equal(pixel(), want, `data-skin=${skin}`);
    }
  } finally {
    /** @type {any} */ (globalThis).document = was;
  }
});

/** 黑白那一套才有的：剪影、完成页的反色标题 `screens.js` 照 `pixel()` 只在黑白里建；左上角标志 `wl-mark` 在 `wl-brand` 里面，跟着它藏 */
const BW_ONLY = new Set(['wl-glyphs', 'wl-done-mark', 'wl-mark']);

test('黑白那一套给样式的引导元素，像素那一套也管（画或者藏），不在像素关卡里漏成没样式的字', () => {
  const lead = ':root:not([data-skin="pixel"])';
  const bw = new Set([...read('packages/welcome/style.css').matchAll(/^:root:not\(\[data-skin="pixel"\]\)[^{]*/gm)]
    .flatMap((m) => [...m[0].slice(lead.length).matchAll(/\.(wl-[a-z0-9-]+)/g)].map((c) => c[1])));
  const px = new Set([...read('packages/welcome/pixel.css').matchAll(/\.(wl-[a-z0-9-]+)/g)].map((c) => c[1]));
  const missing = [...bw].filter((c) => !px.has(c) && !BW_ONLY.has(c));
  assert.deepEqual(missing, []);
});
