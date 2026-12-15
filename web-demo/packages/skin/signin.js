// @ts-check
//! 皮肤带的登录样式（蓝图 `web.md`「皮肤」第 4 条的 `signin`，miyu-web#107）：登录那几屏在软件包加载以前画，皮肤包的样式还没进来。
//! 皮肤包挂进 `skin.packs` 的那一格写 `signin`（样式文件的地址），登录以后 `skin` 包取一次、查过、把相对地址换成绝对的，交给宿主记在这台浏览器里；
//! 下次登录那几屏起来时照记着的挂上（`src/kernel/signin-skin.js`）。网页软件不为它多开不要凭据的地址：没登录的人取不到任何包里的文件。
//!
//! 规矩同皮肤的样式（`model.js` 的 `scopeProblems`），只是登录那几屏没有部件名，能写类名：每条规则以 `:root[data-skin="<编号>"]` 开头，
//! 能带 `@font-face`、`@media`、`@supports`、名字以 `skin-<编号>-` 开头的 `@keyframes`，不许 `@import`。外站的地址由页面的内容安全策略挡（同皮肤的样式）。

import { rulesOf, splitList, translate } from './model.js';

/** 登录样式最大多少字节：记在这台浏览器里，太大的不记 */
export const SIGNIN_MOST_BYTES = 64 * 1024;
/** 取登录样式最多等多久（毫秒）：登录以后在后台取，到时限放弃，不挡别的 */
export const SIGNIN_WAIT_MS = 15_000;

/**
 * 登录样式有哪几条不守规矩：交回那几条的选择器和为什么，守规矩的是空的。
 * @param {string} css @param {string} id
 */
export function signinProblems(css, id) {
  const lead = `:root[data-skin="${id}"]`;
  /** @type {string[]} */
  const bad = [];
  if (/@import\b/i.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))) bad.push('@import：登录样式只能是一份');
  for (const r of rulesOf(css)) {
    if (r.selector === '@font-face') continue;
    if (/^@keyframes\s/.test(r.selector)) {
      if (!r.selector.slice(10).trim().startsWith(`skin-${id}-`)) bad.push(`${r.selector}：动画的名字要以 skin-${id}- 开头`);
      continue;
    }
    if (r.selector.startsWith('@')) { bad.push(`${r.selector}：只认 @font-face、@keyframes、@media、@supports`); continue; }
    for (const one of splitList(r.selector)) if (!one.startsWith(lead)) bad.push(`${one}：不在 ${lead} 下面`);
  }
  return bad;
}

/**
 * 取一格皮肤的登录样式：守规矩的交回换好地址的那一份；没写地址、取不到、太大、超时、不守规矩的抛错（原因写进控制台，登录那几屏照默认样子画）。
 * @param {any} pack 挂进 `skin.packs` 的那一格 @param {import('./model.js').Parts} parts 部件名表
 * @param {typeof fetch} get 取文件的（测试换成假的） @param {number} [wait] 最多等多久（毫秒）
 * @returns {Promise<string>}
 */
export async function signinSheet(pack, parts, get, wait = SIGNIN_WAIT_MS) {
  if (typeof pack?.signin !== 'string' || !pack.signin) throw new Error('signin 要是登录样式的地址');
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), wait);
  try {
    const got = await get(pack.signin, { signal: stop.signal });
    if (!got.ok) throw new Error(`读不到登录样式：${got.status}`);
    const text = await got.text();
    if (new TextEncoder().encode(text).length > SIGNIN_MOST_BYTES) throw new Error(`登录样式超过 ${SIGNIN_MOST_BYTES / 1024} KiB`);
    const bad = signinProblems(text, pack.id);
    if (bad.length) throw new Error(bad.join('；'));
    return translate(text, parts, pack.signin).css;
  } finally {
    clearTimeout(timer);
  }
}
