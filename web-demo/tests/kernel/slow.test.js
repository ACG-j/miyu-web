// @ts-check
//! 握手以后、页面起好以前读核心的那几样（界面语言、给人看的字、会话列表的订阅）一直不回时（miyu-agent/miyu#115，蓝图 `web.md`「连核心」第 9 条）：
//! 原来整页一片白一直等。改成到时限在页面正中写一句「核心 N 秒内未响应，仍在等待」和「重新载入」，照样接着等，回了就撤下接着起。

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadRes } from '../support.js';
import { BOOT_READ_MS, slowNotice } from '../../src/kernel/slow.js';

loadRes();

class FakeNode {
  constructor(/** @type {string} */ tag = 'div') {
    this.tag = tag;
    /** @type {any[]} */
    this.children = [];
    this.className = '';
    this.text = '';
    /** @type {any} */
    this.parent = null;
    /** @type {Map<string, () => void>} */
    this.on = new Map();
  }
  get childElementCount() { return this.children.length; }
  set textContent(/** @type {string} */ v) { this.text = v; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  append(/** @type {any[]} */ ...kids) { for (const k of kids) { k.parent = this; this.children.push(k); } }
  remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); }
  addEventListener(/** @type {string} */ type, /** @type {() => void} */ fn) { this.on.set(type, fn); }
  setAttribute() {}
}

/** @param {() => void} body */
function withPage(body) {
  const keep = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: { createElement: (/** @type {string} */ tag) => new FakeNode(tag) } });
  mock.timers.enable({ apis: ['setTimeout'] });
  try { body(); } finally {
    mock.timers.reset();
    if (keep) Object.defineProperty(globalThis, 'document', keep);
    else delete (/** @type {any} */ (globalThis)).document;
  }
}

test('读核心一直不回：到时限写原因和「重新载入」，点了重新载入；回了撤下（miyu-agent/miyu#115）', () => withPage(() => {
  const root = new FakeNode();
  let reloads = 0;
  const notice = slowNotice(/** @type {any} */ (root), () => { reloads += 1; });
  mock.timers.tick(BOOT_READ_MS - 1);
  assert.equal(root.childElementCount, 0, '时限以前不写');
  mock.timers.tick(1);
  assert.equal(root.childElementCount, 1);
  assert.match(root.textContent, /30/, '写等了多久');
  const all = (/** @type {any} */ n) => [n, ...n.children.flatMap(all)];
  const button = all(root).find((n) => n.tag === 'button');
  assert.ok(button, '有「重新载入」');
  button.on.get('click')();
  assert.equal(reloads, 1);
  notice.done();
  assert.equal(root.childElementCount, 0, '回了撤下');
}));

test('按时回的不写；页面上已经有东西的（「设置访问密码」那一屏留着）不盖（miyu-agent/miyu#115）', () => withPage(() => {
  const root = new FakeNode();
  slowNotice(/** @type {any} */ (root), () => {}).done();
  mock.timers.tick(BOOT_READ_MS);
  assert.equal(root.childElementCount, 0);
  const busy = new FakeNode();
  busy.append(new FakeNode());
  slowNotice(/** @type {any} */ (busy), () => {});
  mock.timers.tick(BOOT_READ_MS);
  assert.equal(busy.childElementCount, 1);
}));
