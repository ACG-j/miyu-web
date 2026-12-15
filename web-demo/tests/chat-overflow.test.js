// @ts-check
//! 窄屏下对话区不横着滚（issue #104，蓝图 `web.md`「版面」窄屏那一条）：
//! 1. `.chat-scroll` 横向写 `overflow-x: clip`：原来只写了 `overflow-y: auto`，横向按规则算成 `auto`，内容一宽整片正文能被横着滚走；
//!    `clip` 连程序也滚不动（`hidden` 还能写 `scrollLeft`）；
//! 2. 收起那一行（`.tl-summary-text`，`white-space: pre`）宽了截尾加省略号，不撑宽；
//! 3. 工具名那一格（`.tl-name`）照旧不缩，但最宽到这一行减去节点那一格，再长截尾加省略号；窄屏上名字也跟着挤，不撑宽。
//! 这里只守样式表里的规则，真实的排版在无头 Chromium 390px 下另外量过。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** @param {string} name */
const rulesOf = (name) => {
  const css = readFileSync(fileURLToPath(new URL(`../styles/${name}`, import.meta.url)), 'utf8');
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]]);
};

/** 同一个选择器的几条合在一起（只认整条选择器就是它的，`@media` 里的不算） @param {string[][]} rules @param {string} sel */
const body = (rules, sel) => rules.filter(([s]) => s === sel).map(([, b]) => b).join(';');

test('对话区只上下滚：横向 overflow-x: clip（issue #104）', () => {
  const scroll = body(rulesOf('chat.css'), '.chat-scroll');
  assert.match(scroll, /overflow-y:\s*auto/);
  assert.match(scroll, /overflow-x:\s*clip/, '.chat-scroll 横向不滚');
});

test('收起那一行、工具名宽了截尾加省略号，不把时间线撑宽（issue #104）', () => {
  const rules = rulesOf('timeline.css');
  const summary = body(rules, '.tl-summary-text');
  assert.match(summary, /min-width:\s*0/, '收起那一行能缩');
  assert.match(summary, /overflow:\s*hidden/);
  assert.match(summary, /text-overflow:\s*ellipsis/);

  const name = body(rules, '.tl-name');
  assert.match(name, /flex:\s*0\s+0\s+auto/, '工具名照旧不缩：放不下先挤后面的对象，桌面上的样子不变');
  assert.match(name, /max-width:\s*calc\(100% - var\(--tl-col\) - var\(--tl-gap\)\)/, '最宽到这一行减去节点那一格');
  assert.match(name, /overflow:\s*hidden/);
  assert.match(name, /text-overflow:\s*ellipsis/);
  assert.match(name, /white-space:\s*nowrap/, '照旧一行');

  const css = readFileSync(fileURLToPath(new URL('../styles/timeline.css', import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const narrow = css.match(/@media \(max-width: 836px\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.match(narrow, /\.tl-name \{[^}]*flex-shrink:\s*1[^}]*min-width:\s*0/, '窄屏上名字也跟着挤，用时不被挤出这一行');
});
