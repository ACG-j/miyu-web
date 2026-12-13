// @ts-check
//! 新会话界面底栏的权限级别照配置 `permission.start_read_only` 画：开启「新会话默认只读」时显示「⏸ 只读」，
//! 点一下切到「▣ 开放权限」；关闭时显示「▣ 开放权限」。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRes } from './support.js';
import * as footer from '../src/model/footer.js';
import { App } from '../src/ui/app.js';

loadRes();

test('defaultLevelFromConfig：从 config.get 和 config.changed 读 permission.start_read_only', () => {
  assert.equal(typeof /** @type {any} */ (footer).defaultLevelFromConfig, 'function', 'footer.js 导出 defaultLevelFromConfig');
  const fn = /** @type {any} */ (footer).defaultLevelFromConfig;
  assert.equal(fn({ items: { 'permission.start_read_only': { value: true } } }), 'read_only');
  assert.equal(fn({ items: { 'permission.start_read_only': { value: false } } }), 'full');
  assert.equal(fn({ keys: { 'permission.start_read_only': { effective: true } } }), 'read_only');
  assert.equal(fn({ keys: { 'permission.start_read_only': { effective: false } } }), 'full');
  assert.equal(fn({ items: {} }), null);
  assert.equal(fn(null), null);
});

test('新会话开启 permission.start_read_only 时，底栏默认显示只读，点一下切到开放权限', async () => {
  let scheduled = 0;
  let rendered = 0;
  /** @type {any[]} */
  const calls = [];
  const app = /** @type {any} */ ({
    current: null,
    cwd: '/tmp/work',
    draft: { persona: null, preset: null, cwd: null, project: null },
    pendingLevel: null,
    defaultLevel: 'full',
    defaultLevelSeq: 0,
    switching: false,
    store: {
      conn: {
        request: async (/** @type {string} */ method, /** @type {any} */ params) => {
          calls.push([method, params]);
          return { items: { 'permission.start_read_only': { value: true } } };
        },
      },
    },
    schedule() { scheduled += 1; },
    render() { rendered += 1; },
    loadDefaultLevel: /** @type {any} */ (App.prototype).loadDefaultLevel,
    newSessionLevel: /** @type {any} */ (App.prototype).newSessionLevel,
  });

  assert.equal(typeof app.loadDefaultLevel, 'function', 'App 有 loadDefaultLevel');
  assert.equal(typeof app.newSessionLevel, 'function', 'App 有 newSessionLevel');

  await app.loadDefaultLevel();
  assert.deepEqual(calls, [['config.get', { keys: ['permission.start_read_only'], cwd: '/tmp/work' }]]);
  assert.equal(app.defaultLevel, 'read_only');
  assert.equal(app.newSessionLevel(), 'read_only');
  assert.equal(scheduled, 1);

  // 点一下权限级别：从只读切到开放权限（而不是再次切成只读）
  await App.prototype.cycleLevel.call(app);
  assert.equal(app.pendingLevel, 'full');
  assert.equal(app.newSessionLevel(), 'full');
  assert.equal(rendered, 1);
});

test('带 cwd 问 config.get 被拒时（如局域网成员无权传路径），退回不带 cwd 再问一次', async () => {
  /** @type {any[]} */
  const calls = [];
  const app = /** @type {any} */ ({
    current: null,
    cwd: '/tmp/work',
    draft: { persona: null, preset: null, cwd: '/tmp/proj', project: 'p1' },
    pendingLevel: null,
    defaultLevel: 'full',
    defaultLevelSeq: 0,
    store: {
      conn: {
        request: async (/** @type {string} */ method, /** @type {any} */ params) => {
          calls.push([method, params]);
          if (params.cwd) throw Object.assign(new Error('forbidden'), { reason: 'forbidden' });
          return { items: { 'permission.start_read_only': { value: true } } };
        },
      },
    },
    schedule() {},
    loadDefaultLevel: /** @type {any} */ (App.prototype).loadDefaultLevel,
  });

  await app.loadDefaultLevel();
  assert.deepEqual(calls, [
    ['config.get', { keys: ['permission.start_read_only'], cwd: '/tmp/proj' }],
    ['config.get', { keys: ['permission.start_read_only'] }],
  ]);
  assert.equal(app.defaultLevel, 'read_only');
});

test('app.js 在启动、新建会话、换目录、收到 config.changed 时都同步新会话默认权限级别', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/ui/app.js', import.meta.url)), 'utf8');
  assert.match(src, /this\.loadDefaultLevel\(\)\.catch/);
  assert.match(src, /permission\.start_read_only/);
  assert.match(src, /this\.newSessionLevel\(\)/);
});
