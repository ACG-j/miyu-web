// @ts-check
//! 选一家供应商那一屏读的几样有时限（miyu-agent/miyu#115 第 1 条，蓝图 `web.md`「第一次引导」第 5 条）：原来请求一直不回（没有拒、
//! 也没有答）就一直写「正在加载…」，没有出错、没有「重试」。改成过了时限照「加载失败 + 重试」那一态，点「重试」真的再问一遍。
//! 第一次引导、设置页的「＋ 添加供应商」都是这一段（`ProviderFlow`）。在假的页面里跑，计时器用 node 的假计时器。

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { ProviderFlow, LOAD_LIMIT_MS } from '../../packages/settings/onboard/flow.js';

/** 够 `lib/dom.js` 的 `h`、`icon` 用的假节点，事件都记下 */
class FakeNode {
  constructor(/** @type {string} */ tag = 'div') {
    this.tag = tag;
    /** @type {any[]} */
    this.children = [];
    this.attrs = new Map();
    this.style = {};
    this.dataset = {};
    this.className = '';
    this.text = '';
    this.classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
    /** @type {Map<string, () => void>} */
    this.on = new Map();
  }
  setAttribute(/** @type {string} */ k, /** @type {string} */ v) { this.attrs.set(k, v); }
  addEventListener(/** @type {string} */ type, /** @type {() => void} */ fn) { this.on.set(type, fn); }
  append(/** @type {any[]} */ ...kids) { this.children.push(...kids); }
  replaceChildren(/** @type {any[]} */ ...kids) { this.children = kids; }
  querySelector() { return null; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
}

/** 一棵树里所有节点 @param {any} node @returns {any[]} */
const all = (node) => (node ? [node, ...node.children.flatMap(all)] : []);

/** 让排着的回调都跑完（假计时器不管 Promise） */
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** 装上假的页面跑一遍，跑完还原。 @param {() => Promise<void>} body */
async function withPage(body) {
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
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await body();
  } finally {
    mock.timers.reset();
    for (const [k, d] of Object.entries(keep)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[/** @type {any} */ (k)];
    }
  }
}

/**
 * 核心那一头：`stuck` 里的方法一直不回，别的照常答；记下问过什么。
 * @param {Set<string>} stuck
 */
function fakeCore(stuck) {
  /** @type {string[]} */
  const asked = [];
  return {
    asked,
    request: (/** @type {string} */ method) => {
      asked.push(method);
      if (stuck.has(method)) return new Promise(() => {});
      if (method === 'provider.catalog') return Promise.resolve({ providers: [{ id: 'deepseek', name: 'DeepSeek', supported: true, driver: 'openai-chat' }] });
      return Promise.resolve({});
    },
  };
}

/** 跑起选一家那一屏，交回画过的每一屏。 @param {any} core */
function boot(core) {
  /** @type {any[]} */
  const screens = [];
  const host = { show: (/** @type {any} */ s) => screens.push(s), ready() {}, done() {}, panel: new FakeNode() };
  const flow = new ProviderFlow({ core, text: (/** @type {string} */ k, /** @type {any} */ f) => (f ? `${k}${JSON.stringify(f)}` : k) }, host, 'welcome');
  flow.start();
  return screens;
}

/** 一屏里的「重试」按钮 @param {any} screen */
const retryOf = (screen) => all(screen.body).find((n) => n.className === 'ob-fail-btn');

test('供应商目录一直不回：一分钟内进「加载失败 + 重试」，点「重试」再问一遍（miyu-agent/miyu#115）', () => withPage(async () => {
  const core = fakeCore(new Set(['provider.catalog']));
  const screens = boot(core);
  await flush();
  assert.equal(screens.length, 1, '先是「正在加载…」');
  assert.equal(screens[0].kind, 'wait');
  mock.timers.tick(60_000);
  await flush();
  assert.equal(screens.length, 2, '到了时限画出下一屏');
  const failed = screens[1];
  assert.match(all(failed.body).find((n) => n.className === 'ob-note is-bad')?.textContent ?? '', /onboard\.load_failed.*onboard\.load_timeout/, '写「加载失败：核心 N 秒内未响应」');
  const retry = retryOf(failed);
  assert.ok(retry, '有「重试」');
  const before = core.asked.filter((m) => m === 'provider.catalog').length;
  retry.on.get('click')();
  await flush();
  assert.equal(core.asked.filter((m) => m === 'provider.catalog').length, before + 1, '点了「重试」真的再问一遍');
}));

test('探本机、配置这几样一直不回：到了时限照没有的画列表，不卡在「正在加载…」（miyu-agent/miyu#115）', () => withPage(async () => {
  const core = fakeCore(new Set(['provider.detect', 'model.list', 'config.schema']));
  const screens = boot(core);
  await flush();
  mock.timers.tick(60_000);
  await flush();
  assert.equal(screens.length, 2);
  assert.equal(retryOf(screens[1]), undefined, '不是出错那一态');
  assert.match(screens[1].body.textContent, /DeepSeek/, '常用的几家照常列出来');
}));

test('都按时回的不受时限影响：当场画列表（miyu-agent/miyu#115）', () => withPage(async () => {
  const screens = boot(fakeCore(new Set()));
  await flush();
  assert.equal(screens.length, 2);
  assert.match(screens[1].body.textContent, /DeepSeek/);
}));

test('时限比核心那边最长的等待（第一次取目录 20 秒）长、又不超过一分钟（miyu-agent/miyu#115）', () => {
  assert.ok(LOAD_LIMIT_MS > 20_000 + 10_000, '核心 FIRST_CATALOG_WAIT 20 秒，留出读目录、探本机的余量');
  assert.ok(LOAD_LIMIT_MS <= 60_000);
});
