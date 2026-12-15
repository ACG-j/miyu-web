// @ts-check
//! 设置「通用」最底下的版本那一行（miyu-agent/miyu#108，蓝图 web.md「设置页」第 12a 条）：网页界面自己的版本是正在跑的网页软件报的
//! （`GET /listen` 的 `version`），核心的版本是握手回应的 `core.version`。两个不一样照写、不提示；问不到网页版本的（走桥、旧网页软件）
//! 只写核心那一半，两样都没有的不画。字照界面语言。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { versionsLine, versionsText } from '../../packages/settings/versions.js';
import { coreVersionOf } from '../../src/model/versions.js';
import { lookup } from '../../src/lib/text.js';

const TEXT = JSON.parse(readFileSync(new URL('../../packages/settings/manifest.json', import.meta.url), 'utf8')).text;
/** 照清单里这种语言的字取一句 @param {string} lang */
const textOf = (lang) => (/** @type {string} */ k, /** @type {any} */ f) => /** @type {string} */ (lookup(TEXT[lang], k, f));

/** 够 `h` 用的假节点 */
class FakeNode {
  constructor(/** @type {string} */ tag = 'div') {
    this.tag = tag;
    /** @type {any[]} */
    this.children = [];
    this.className = '';
    this.text = '';
  }
  setAttribute() {}
  addEventListener() {}
  append(/** @type {any[]} */ ...kids) { this.children.push(...kids); }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
}

/** 装上假的页面跑一遍，跑完还原。 @param {() => Promise<void>} body */
async function withPage(body) {
  /** @type {Record<string, any>} */
  const fakes = {
    Node: FakeNode,
    document: {
      createElement: (/** @type {string} */ tag) => new FakeNode(tag),
      createTextNode: (/** @type {string} */ text) => Object.assign(new FakeNode('#text'), { text }),
    },
  };
  const keep = Object.fromEntries(Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, v] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v });
  try {
    await body();
  } finally {
    for (const [k, d] of Object.entries(keep)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[/** @type {any} */ (k)];
    }
  }
}

/** 一个开在「通用」的设置框：宿主给的两个版本照 `web`（网页软件交回的，`undefined` 是这个宿主问不了）、`core` @param {any} web @param {string|null} core @param {string} [lang] */
function dialogWith(web, core, lang = 'zh') {
  const dialog = {
    current: 'general',
    redrawn: 0,
    drawBody() { dialog.redrawn += 1; },
    ctx: {
      text: textOf(lang),
      host: { versions: { core: () => core, ...(web === undefined ? {} : { web: async () => web }) } },
    },
  };
  return /** @type {any} */ (dialog);
}

/** 先画一次，等网页软件回话，再画一次：交回第二次画出来的字（没画的是 `null`） @param {any} dialog */
async function drawn(dialog) {
  versionsLine(dialog);
  await new Promise((r) => setTimeout(r, 0));
  const line = versionsLine(dialog);
  return line ? { cls: line.className, text: line.textContent } : null;
}

test('拿到两个版本：通用页最底下一行「网页界面 <版本> · 核心 <版本>」，不一样也照写、不提示', async () => {
  await withPage(async () => {
    const dialog = dialogWith('2026.12.2', '2026.12.1');
    assert.equal(versionsLine(dialog)?.textContent, '核心 2026.12.1', '网页软件还没回话：先写核心那一半');
    assert.deepEqual(await drawn(dialog), { cls: 'set-versions', text: '网页界面 2026.12.2 · 核心 2026.12.1' });
    assert.equal(dialog.redrawn, 1, '回话了重画一次');
  });
});

test('拿不到网页版本（走桥的宿主问不了、旧网页软件没有这一项）：只写核心那一半；两样都没有的不画', async () => {
  await withPage(async () => {
    assert.equal((await drawn(dialogWith(undefined, '2026.12.1')))?.text, '核心 2026.12.1');
    assert.equal((await drawn(dialogWith(null, '2026.12.1')))?.text, '核心 2026.12.1');
    assert.equal(await drawn(dialogWith(null, null)), null);
    assert.equal((await drawn(dialogWith('2026.12.2', null)))?.text, '网页界面 2026.12.2');
  });
});

test('字照界面语言：中文、英文、日文', () => {
  const both = { web: '2026.12.2', core: '2026.12.1' };
  assert.equal(versionsText(textOf('zh'), both), '网页界面 2026.12.2 · 核心 2026.12.1');
  assert.equal(versionsText(textOf('en'), both), 'Web interface 2026.12.2 · Core 2026.12.1');
  assert.equal(versionsText(textOf('ja'), both), 'ウェブ画面 2026.12.2 · コア 2026.12.1');
});

test('核心的版本照握手回应的 core.version；旧核心没给的、不是字的是 null', () => {
  assert.equal(coreVersionOf({ core: { version: '2026.12.1' }, protocol: 1 }), '2026.12.1');
  assert.equal(coreVersionOf({ protocol: 1 }), null);
  assert.equal(coreVersionOf({ core: { version: 7 } }), null);
  assert.equal(coreVersionOf({ core: { version: '' } }), null);
  assert.equal(coreVersionOf(null), null);
});
