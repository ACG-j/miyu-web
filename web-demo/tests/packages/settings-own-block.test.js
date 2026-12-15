// @ts-check
//! 包自己画的一块（挂载位 `settings.package`，蓝图 `web.md`「设置页」第 13 条，issue #109）：原来只有纯网页包的设置页画它，带程序的包
//! （核心 `package.list` 里的）信息页不查这个挂载位，包挂的东西永远不出来。改成两页一样：画在顶上那块（开关）下面，它声明管着的几项
//! （`keys`）不再单列；停着的包、没挂的不画；画出错的写原因。整页在一个假的页面里画。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openInfo } from '../../packages/settings/core-packages.js';

/** 够 `lib/dom.js` 的 `h`、`icon` 和设置页那几样用的假节点 */
class FakeNode {
  constructor(/** @type {string} */ tag = 'div') {
    this.tag = tag;
    /** @type {any[]} */
    this.children = [];
    this.attrs = new Map();
    this.style = { setProperty() {}, removeProperty() {} };
    this.dataset = {};
    this.className = '';
    this.hidden = false;
    this.text = '';
    const self = this;
    this.classList = {
      toggle() {}, remove() {},
      add: (/** @type {string} */ c) => { self.className = `${self.className} ${c}`.trim(); },
      contains: (/** @type {string} */ c) => self.className.split(' ').includes(c),
    };
  }
  setAttribute(/** @type {string} */ k, /** @type {string} */ v) { this.attrs.set(k, v); }
  getAttribute(/** @type {string} */ k) { return this.attrs.get(k) ?? null; }
  removeAttribute(/** @type {string} */ k) { this.attrs.delete(k); }
  addEventListener() {}
  append(/** @type {any[]} */ ...kids) { this.children.push(...kids); }
  replaceChildren(/** @type {any[]} */ ...kids) { this.children = kids; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.text = String(v); this.children = []; }
}

/** 一棵树里所有节点 @param {any} node @returns {any[]} */
const all = (node) => (node ? [node, ...node.children.flatMap(all)] : []);

/** 装上假的页面跑一遍，跑完还原。 @param {() => void} body */
function withPage(body) {
  /** @type {Record<string, any>} */
  const fakes = {
    Node: FakeNode,
    document: {
      createElement: (/** @type {string} */ tag) => new FakeNode(tag),
      createElementNS: (/** @type {string} */ _ns, /** @type {string} */ tag) => new FakeNode(tag),
      createTextNode: (/** @type {string} */ text) => Object.assign(new FakeNode('#text'), { text }),
      querySelectorAll: () => [],
    },
  };
  const keep = Object.fromEntries(Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, v] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v });
  try {
    body();
  } finally {
    for (const [k, d] of Object.entries(keep)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[/** @type {any} */ (k)];
    }
  }
}

/**
 * 一个带程序的包 `demo` 的信息页：两项设置 `demo.mode`、`demo.level`；`mount` 是它的网页部分挂在 `settings.package` 的那一项（没挂的是 `null`）。
 * 交回画出来的整页（几个顶层节点）。
 * @param {any} mount @param {{enabled?: boolean}} [opts]
 */
function infoOf(mount, { enabled = true } = {}) {
  const item = (/** @type {string} */ key, /** @type {string} */ name) => ({
    key, name, description: '', type: 'string', control: 'text', page: 'packages', group: 'demo', package: 'demo', layers: ['system'], default: '',
  });
  /** @type {any} */
  let render = null;
  const dialog = {
    ctx: {
      text: (/** @type {string} */ k) => k,
      core: { request: async () => ({}) },
      slots: {
        pick: (/** @type {string} */ slot, /** @type {string} */ key) => (slot === 'settings.package' && mount?.key === key ? mount : null),
        draw: (/** @type {any} */ entry, /** @type {any[]} */ ...args) => {
          try {
            return entry.render(...args);
          } catch (err) {
            return { failed: true, owner: entry.owner, reason: /** @type {Error} */ (err).message };
          }
        },
      },
    },
    packages: [{ package: 'demo', name: '演示', status: enabled ? 'ready' : 'off', enabled, version: '0.1.0' }],
    pages: [{ id: 'packages', groups: [{ id: 'demo', name: '演示', items: [item('demo.mode', '模式'), item('demo.level', '级别')] }] }],
    sites: new Map(),
    extensions: { entries: new Map() },
    openSub: (/** @type {string} */ _title, /** @type {() => any[]} */ fn) => { render = fn; },
  };
  openInfo(dialog, 'demo');
  return /** @type {any[]} */ (render());
}

const block = () => Object.assign(new FakeNode('div'), { className: 'demo-own' });
/** 设置项那几行的名字 @param {any[]} page */
const rowNames = (page) => page.flatMap(all).filter((n) => n.className === 'set-name').map((n) => n.children[0].textContent);

test('带程序的包的信息页也画包自己的那一块，在顶上那块下面；它管着的几项不再单列（issue #109）', () => withPage(() => {
  const mine = block();
  const page = infoOf({ key: 'demo', owner: 'demo', keys: ['mode'], render: () => mine });
  const at = page.indexOf(mine);
  assert.ok(at > 0, '画出来了，在顶上那块（开关）下面');
  assert.ok(page.slice(0, at).some((n) => n.className === 'set-pkg-info'), '顶上那块在它前面');
  assert.deepEqual(rowNames(page), ['级别'], '它管着的「模式」不再单列');
}));

test('keys 写全名（带包编号）的也认（issue #109）', () => withPage(() => {
  const page = infoOf({ key: 'demo', owner: 'demo', keys: ['demo.level'], render: () => block() });
  assert.deepEqual(rowNames(page), ['模式']);
}));

test('没挂的、停着的包不画那一块，设置项照旧都列（issue #109）', () => withPage(() => {
  assert.deepEqual(rowNames(infoOf(null)), ['模式', '级别']);
  const mine = block();
  const off = infoOf({ key: 'demo', owner: 'demo', keys: ['mode'], render: () => mine }, { enabled: false });
  assert.equal(off.includes(mine), false, '停着的不画');
  assert.deepEqual(rowNames(off), ['模式', '级别'], '停着的照旧列全部设置项');
}));

test('画的时候出错的写原因（issue #109）', () => withPage(() => {
  const page = infoOf({ key: 'demo', owner: 'demo', keys: [], render: () => { throw new Error('坏了'); } });
  const why = page.flatMap(all).find((n) => n.className === 'set-problem is-error');
  assert.ok(why, '写了一行出错');
  assert.equal(why.textContent, 'demo：坏了');
}));
