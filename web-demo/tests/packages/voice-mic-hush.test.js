// @ts-check
//! 朗读着按麦克风先停朗读（软件包 `voice`，蓝图 `web.md`「语音」，issue #105）：原来麦克风的开始不碰朗读，朗读接着念、被录进去。
//! 开麦之前、提示音之前就停：自动朗读、点一轮的朗读按钮都一样；没在念的时候按麦克风照旧开麦。整个包在一个假的页面里跑：
//! 播放器放了不自己结束（一直在念），提示音、开麦都记进同一份先后。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../../packages/voice/index.js';

/** 够 `lib/dom.js` 的 `h`、`icon` 用的假节点，事件都记下 */
class FakeNode {
  constructor() {
    /** @type {any[]} */
    this.children = [];
    this.attrs = new Map();
    this.style = { setProperty() {}, removeProperty() {} };
    this.dataset = {};
    this.className = '';
    this.classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
    this.isConnected = true;
    /** @type {Map<string, (e: any) => void>} */
    this.on = new Map();
  }
  setAttribute(/** @type {string} */ k, /** @type {string} */ v) { this.attrs.set(k, v); }
  addEventListener(/** @type {string} */ type, /** @type {(e: any) => void} */ fn) { this.on.set(type, fn); }
  append(/** @type {any[]} */ ...kids) { this.children.push(...kids); }
  replaceChildren(/** @type {any[]} */ ...kids) { this.children = kids; }
}

const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

/** 装上假的页面跑一遍：交回记下的先后（`play:`、`pause`、`chime`、`mic`）和点得到的几个入口。 @param {(page: any) => Promise<void>} body */
async function withVoice(body) {
  /** @type {string[]} */
  const log = [];
  /** @type {Record<string, any>} */
  const fakes = {
    Node: FakeNode,
    document: {
      createElement: () => new FakeNode(),
      createElementNS: () => new FakeNode(),
      createTextNode: (/** @type {string} */ text) => Object.assign(new FakeNode(), { text }),
      querySelectorAll: () => [],
    },
    // 一直在念：放了不自己结束，停了才停
    Audio: class {
      constructor(/** @type {string} */ url) { this.url = url; this.paused = true; /** @type {any} */ this.onended = null; /** @type {any} */ this.onerror = null; }
      play() { this.paused = false; log.push(`play:${this.url}`); return Promise.resolve(); }
      pause() { if (!this.paused) log.push('pause'); this.paused = true; }
    },
    // 提示音：一造出来就记一笔，后面放不出来的照 `chime.js` 不出声
    AudioContext: class { constructor() { log.push('chime'); throw new Error('no audio in tests'); } },
    navigator: { mediaDevices: { getUserMedia: async () => { log.push('mic'); throw Object.assign(new Error('denied'), { name: 'NotAllowedError' }); } } },
  };
  const keep = Object.fromEntries(Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, v] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v });
  const warn = console.warn;
  console.warn = () => {};
  try {
    /** @type {((id: string, what: string) => void)[]} */
    const listeners = [];
    /** @type {Record<string, any>} */
    const mounts = {};
    let n = 0;
    const ctx = {
      text: (/** @type {string} */ p) => p,
      config: { threshold: 0.01, silence_ms: 1000, max_seconds: 30, chunk_bytes: 65536 },
      core: {
        request: async (/** @type {string} */ method, /** @type {any} */ p) => {
          if (method === 'subscribe') return { names: [{ name: 'tts', kind: 'provides', ready: true }, { name: 'stt', kind: 'provides', ready: true }] };
          if (method === 'bus.call' && p.method === 'synthesize') return { audio: `blob-${++n}`, media_type: 'audio/mpeg' };
          if (method === 'config.get') return { items: { 'voice-input.chime': { value: true } } };
          return {};
        },
        onPush() {},
        pushes: new Set(),
      },
      host: { blobUrl: async (/** @type {string} */ blob) => `url:${blob}` },
      composer: { say() {}, insert() {}, send() {} },
      slots: { mount: (/** @type {string} */ _slot, /** @type {any} */ spec) => { mounts[spec.id] = spec; return () => {}; } },
      effect: (/** @type {() => any} */ fn) => fn(),
      sessions: { onAttention: (/** @type {any} */ fn) => { listeners.push(fn); return () => {}; } },
      chat: {
        current: () => 's1',
        persona: () => null,
        turnText: () => '这一轮的回答写在这里，有点长。这是第二句话，也够长。',
        latestReply: () => ({ turn: 1, text: '这一轮的回答写在这里，有点长。这是第二句话，也够长。', last: 'e2' }),
      },
    };
    apply(ctx);
    await tick();
    const mic = mounts['voice-mic'].render();
    await body({
      log,
      /** 按一下麦克风 */
      press: async () => { mic.on.get('pointerdown')({ button: 0, preventDefault() {} }); await tick(); },
      /** 打开自动朗读、答完一轮 */
      autoread: async () => {
        mounts['voice-auto'].render().on.get('click')();
        for (const fn of listeners) fn('s1', 'done');
        await tick();
      },
      /** 点这一轮收尾那一行的朗读按钮 */
      speak: async () => { mounts['voice-speak'].render({ turn: 1, session: 's1' }).on.get('click')(); await tick(); },
    });
  } finally {
    console.warn = warn;
    for (const [k, d] of Object.entries(keep)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[/** @type {any} */ (k)];
    }
  }
}

test('自动朗读念着的时候按麦克风：朗读当场停，在提示音、开麦之前（issue #105）', async () => {
  await withVoice(async (page) => {
    await page.autoread();
    assert.deepEqual(page.log, ['play:url:blob-1'], '在念第一句');
    await page.press();
    assert.deepEqual(page.log, ['play:url:blob-1', 'pause', 'chime', 'mic'], '先停朗读，再响提示音、开麦');
    await tick();
    assert.equal(page.log.filter((x) => x.startsWith('play:')).length, 1, '停了不接着念下一句');
  });
});

test('点朗读按钮念着的时候按麦克风：朗读当场停，在提示音、开麦之前（issue #105）', async () => {
  await withVoice(async (page) => {
    await page.speak();
    assert.deepEqual(page.log, ['play:url:blob-1'], '在念第一句');
    await page.press();
    assert.deepEqual(page.log, ['play:url:blob-1', 'pause', 'chime', 'mic'], '先停朗读，再响提示音、开麦');
    await tick();
    assert.equal(page.log.filter((x) => x.startsWith('play:')).length, 1, '停了不接着念下一句');
  });
});

test('没在念的时候按麦克风：照旧响提示音、开麦（issue #105）', async () => {
  await withVoice(async (page) => {
    await page.press();
    assert.deepEqual(page.log, ['chime', 'mic']);
  });
});
