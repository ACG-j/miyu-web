// @ts-check
//! 第一次引导里的等待都有时限（miyu-agent/miyu#115，蓝图 `web.md`「第一次引导」第 5 条下面一款）：原来等设置包、人格包登记服务，等核心回
//! 「走没走过」、人格列表、语义模型、局域网、写走完的记号，都没有上限，一直不来就一直转圈或一直盖着底色。改成到时限照各自的样子：
//! 等包的、读人格的出「加载失败」一屏写原因、能重试；可选的几屏照不出办；正常的慢（第一次从软件源取目录）给足时间。计时器用 node 的假计时器。

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { CORE_WAIT_MS, PREVIEW_WAIT_MS, SERVICE_WAIT_MS, waitService, whenWelcomed } from '../../packages/welcome/waits.js';
import { Guide } from '../../packages/welcome/guide.js';
import { embedState } from '../../packages/welcome/screens.js';
import { lanState } from '../../packages/welcome/lan.js';

/** 够 `lib/dom.js` 的 `h`、`icon` 用的假节点 */
class FakeNode {
  constructor(/** @type {string} */ tag = 'div') {
    this.tag = tag;
    /** @type {any[]} */
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.className = '';
    this.text = '';
    this.classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
  }
  setAttribute() {}
  addEventListener() {}
  append(/** @type {any[]} */ ...kids) { this.children.push(...kids); }
  replaceChildren(/** @type {any[]} */ ...kids) { this.children = kids; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
}

/** 让排着的回调都跑完（假计时器不管 Promise） */
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

/** 装上假的页面、假计时器跑一遍，跑完还原。 @param {() => Promise<void>} body */
async function withPage(body) {
  /** @type {Record<string, any>} */
  const fakes = {
    Node: FakeNode,
    document: {
      createElement: (/** @type {string} */ tag) => new FakeNode(tag),
      createElementNS: (/** @type {string} */ _ns, /** @type {string} */ tag) => new FakeNode(tag),
      createTextNode: (/** @type {string} */ text) => Object.assign(new FakeNode('#text'), { text }),
    },
  };
  const keep = Object.fromEntries(Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, v] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v });
  mock.timers.enable({ apis: ['setTimeout'] });
  const warn = console.warn;
  console.warn = () => {};
  try {
    await body();
  } finally {
    console.warn = warn;
    mock.timers.reset();
    for (const [k, d] of Object.entries(keep)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[/** @type {any} */ (k)];
    }
  }
}

const text = (/** @type {string} */ k, /** @type {any} */ f) => (f ? `${k}${JSON.stringify(f)}` : k);
const never = () => new Promise(() => {});

/** 服务登记的事件：`set(name, value)` 登记一个 */
function fakeCtx(/** @type {Record<string, any>} */ extra = {}) {
  /** @type {Set<(name: string) => void>} */
  const listeners = new Set();
  /** @type {Record<string, any>} */
  const ctx = {
    ...extra,
    on: (/** @type {string} */ ev, /** @type {(name: string) => void} */ fn) => {
      assert.equal(ev, 'service.set');
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  const set = (/** @type {string} */ name, /** @type {any} */ value) => {
    ctx[name] = value;
    for (const fn of [...listeners]) fn(name);
  };
  return { ctx, set, listeners };
}

/** 一个只带 `go` 用得到的几样的引导：画过的每一屏记在 `screens` @param {any} ctx @param {string} step */
function fakeGuide(ctx, step) {
  /** @type {any[]} */
  const screens = [];
  const g = Object.assign(Object.create(Guide.prototype), {
    ctx, step, t: text, screens, ids: {}, result: {}, head: { hidden: true }, layer: new FakeNode(),
    show: (/** @type {any} */ s) => screens.push(s), sync() {}, drawSteps() {},
  });
  return g;
}

test('等晚加载的包有时限：一直不登记的到时限拒、说是哪个包；按时登记的照常交（miyu-agent/miyu#115）', () => withPage(async () => {
  const { ctx, set, listeners } = fakeCtx();
  let failed = /** @type {any} */ (null);
  waitService(ctx, 'settings', SERVICE_WAIT_MS, () => 'settings late').catch((err) => { failed = err; });
  mock.timers.tick(SERVICE_WAIT_MS - 1);
  await flush();
  assert.equal(failed, null, '时限以前照常等');
  mock.timers.tick(1);
  await flush();
  assert.equal(failed?.message, 'settings late');
  assert.equal(listeners.size, 0, '到时限不再听');
  const got = waitService(ctx, 'personas', SERVICE_WAIT_MS, () => 'x');
  set('personas', { ok: true });
  assert.deepEqual(await got, { ok: true });
}));

test('「选择模型供应商」那一步：设置包一直不来，到时限出「加载失败」写原因，点「重试」再等，来了接着走（miyu-agent/miyu#115）', () => withPage(async () => {
  const { ctx, set } = fakeCtx();
  const g = fakeGuide(ctx, 'model');
  void g.go('model', 1);
  await flush();
  assert.equal(g.screens.length, 1);
  assert.equal(g.screens[0].kind, 'wait', '先转着等');
  mock.timers.tick(SERVICE_WAIT_MS);
  await flush();
  assert.equal(g.screens.length, 2, '到时限画出下一屏');
  const stalled = g.screens[1];
  assert.equal(stalled.title, 'stalled.title');
  assert.match(stalled.sub, /stalled\.service.*stalled\.services\.settings/, '写是哪个包、等了多久');
  assert.equal(stalled.next.label, 'retry');
  let started = 0;
  set('settings', { providers: () => ({ start: () => { started += 1; } }) });
  await stalled.next.run();
  await flush();
  assert.equal(started, 1, '点了「重试」接着走到选供应商');
}));

test('人格那一步：读人格一直不回，到时限出「加载失败」、能重试（miyu-agent/miyu#115）', () => withPage(async () => {
  const part = { load: never, screen: () => ({}) };
  const personas = { persona: () => part };
  const { ctx } = fakeCtx({ personas, settings: { kit: () => ({}) } });
  const g = fakeGuide(ctx, 'persona');
  void g.go('persona', 1);
  await flush();
  mock.timers.tick(CORE_WAIT_MS);
  await flush();
  const last = g.screens.at(-1);
  assert.equal(last.title, 'stalled.title');
  assert.match(last.sub, /stalled\.core/);
  assert.equal(last.next.label, 'retry');
}));

test('写走完的记号一直不回：到时限拒，完成那一屏照「保存失败」写原因、能再点（miyu-agent/miyu#115）', () => withPage(async () => {
  const { ctx } = fakeCtx({ core: { request: never }, storage: { set() {} } });
  const g = fakeGuide(ctx, 'done');
  let failed = /** @type {any} */ (null);
  g.complete().catch((/** @type {any} */ err) => { failed = err; });
  mock.timers.tick(CORE_WAIT_MS);
  await flush();
  assert.match(failed?.message ?? '', /stalled\.core/);
  assert.ok(!g.completed, '没记成走完：再点还会再写');
}));

test('读「走没走过」一直不回：到时限揭掉底色不挡页面；晚到的说没走过照样开引导，说走过了的不开（miyu-agent/miyu#115）', () => withPage(async () => {
  /** @param {any} answer 晚到的回应 */
  const run = async (answer) => {
    /** @type {(v: any) => void} */
    let reply = () => {};
    const core = { request: () => new Promise((done) => { reply = done; }) };
    const seen = /** @type {string[]} */ ([]);
    whenWelcomed(core, CORE_WAIT_MS, { open: () => seen.push('open'), skip: () => seen.push('skip') });
    mock.timers.tick(CORE_WAIT_MS);
    await flush();
    reply(answer);
    await flush();
    return seen;
  };
  assert.deepEqual(await run({ items: { 'ui.welcomed': { value: false } } }), ['skip', 'open']);
  assert.deepEqual(await run({ items: { 'ui.welcomed': { value: true } } }), ['skip']);
  // 按时回的照原来：没走过的开，走过了的揭掉
  const seen = /** @type {string[]} */ ([]);
  whenWelcomed({ request: async () => ({ items: { 'ui.welcomed': { value: false } } }) }, CORE_WAIT_MS, { open: () => seen.push('open'), skip: () => seen.push('skip') });
  await flush();
  mock.timers.tick(CORE_WAIT_MS);
  await flush();
  assert.deepEqual(seen, ['open']);
}));

test('可选的两屏：配置清单一直不回的到时限照不出办；软件源看一眼一直不回的照「连不上软件源」出这一屏（miyu-agent/miyu#115）', () => withPage(async () => {
  const stuckSchema = { request: never };
  let embed = /** @type {any} */ ('pending');
  embedState(stuckSchema).then((got) => { embed = got; });
  let lan = /** @type {any} */ ('pending');
  lanState({ host: { listen: { relisten() {} } }, core: stuckSchema }).then((got) => { lan = got; });
  mock.timers.tick(CORE_WAIT_MS);
  await flush();
  assert.equal(embed, null);
  assert.equal(lan, false);
  const schema = { items: [{ key: 'models.embedding', options: [{ value: 'local', available: false }] }] };
  const stuckPreview = { request: (/** @type {string} */ method) => (method === 'config.schema' ? Promise.resolve(schema) : never()) };
  let got = /** @type {any} */ ('pending');
  embedState(stuckPreview).then((v) => { got = v; });
  await flush();
  mock.timers.tick(CORE_WAIT_MS);
  await flush();
  assert.equal(got, 'pending', '看一眼软件源要下目录，过了核心的时限照样等');
  mock.timers.tick(PREVIEW_WAIT_MS - CORE_WAIT_MS);
  await flush();
  assert.deepEqual(got, { installed: false, size: null });
}));

test('时限各照各的：等包的最短，问核心的其次，看一眼软件源的给足一分钟以上（miyu-agent/miyu#115）', () => {
  assert.ok(SERVICE_WAIT_MS < CORE_WAIT_MS);
  assert.ok(CORE_WAIT_MS <= 60_000);
  assert.ok(PREVIEW_WAIT_MS >= 60_000);
});
