// @ts-check
//! 引导里的等待都有时限（miyu-agent/miyu#115，蓝图 `web.md`「第一次引导」第 5 条下面一款）：原来等设置包、人格包登记服务，等核心回「走没走过」、
//! 人格列表、语义模型、局域网、写走完的记号，都没有上限，一直不来就一直转圈、一直盖着底色。时限照各自实际要多久定，到时限以后：
//! - 等包登记服务、读人格的：出「加载失败」一屏，写是哪一样、等了多久，「重试」再等一遍（[`stalledScreen`]），也能点上一步；
//! - 读「走没走过」的：揭掉底色不挡页面，晚到的说没走过照样开引导（[`whenWelcomed`]）；
//! - 可选的两屏（语义模型、在别的设备上用）问不到的照不出办，看一眼软件源到时限的照「连不上软件源」出这一屏（`screens.js`、`lan.js`）；
//! - 写走完的记号的：完成那一屏照「保存失败」写原因，能再点（`guide.js` 的 `complete`）。

import { h } from '../../src/lib/dom.js';

/** 等同一页里晚加载的包登记服务（`settings`、`personas`）最多多久：正常几百毫秒内就来，来不了是包没起来（停用、出错、少了依赖） */
export const SERVICE_WAIT_MS = 20_000;
/** 引导里问核心的那几样（读写配置、人格和预设）最多等多久：核心连着，读自己的文件，正常一秒内回 */
export const CORE_WAIT_MS = 30_000;
/** 看一眼软件源里的语义模型（`package.install` 的 `preview`）最多等多久：第一次要从软件源下目录，慢的网络上要几十秒，给足 */
export const PREVIEW_WAIT_MS = 90_000;

/**
 * 等晚加载的包登记服务 `name`：有了当场交；`ms` 毫秒还没登记的拒，原因是 `why()` 那一句。
 * @param {any} ctx 包的 ctx（`ctx[name]` 是服务，登记时发 `service.set`） @param {string} name @param {number} ms @param {() => string} why
 * @returns {Promise<any>}
 */
export function waitService(ctx, name, ms, why) {
  const now = ctx[name];
  if (now) return Promise.resolve(now);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      off();
      reject(Object.assign(new Error(why()), { reason: 'timeout' }));
    }, ms);
    const off = ctx.on('service.set', (/** @type {string} */ got) => {
      if (got !== name || !ctx[name]) return;
      clearTimeout(timer);
      off();
      resolve(ctx[name]);
    });
  });
}

/**
 * 「加载失败」一屏：标题、原因，主按钮「重试」照 `retry` 再来一遍（上一步照引导的规矩）。
 * @param {(key: string, fields?: any) => string} t @param {string} why @param {() => void} retry
 * @returns {import('./guide.js').Screen}
 */
export function stalledScreen(t, why, retry) {
  return {
    title: t('stalled.title'),
    sub: why,
    body: h('div'),
    kind: 'stalled',
    next: { label: t('retry'), ready: () => true, run: async () => { retry(); return null; } },
  };
}

/**
 * 问核心「走没走过」（`ui.welcomed`）：没走过的 `open()`，走过了、问不到的 `skip(值)`。`ms` 毫秒还没回的先 `skip()`（揭掉底色，页面照常用），
 * 晚到的回应说没走过的照样 `open()`。
 * @param {any} core @param {number} ms @param {{open: () => void, skip: (value?: any) => void}} then
 */
export function whenWelcomed(core, ms, { open, skip }) {
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    console.warn(`读不到是否走过引导：核心 ${ms / 1000} 秒内未响应，先显示页面`);
    skip();
  }, ms);
  core.request('config.get', { keys: ['ui.welcomed'] }).then((/** @type {any} */ got) => {
    clearTimeout(timer);
    const value = got?.items?.['ui.welcomed']?.value;
    if (value === false) open();
    else if (!late) skip(value);
  }, () => {
    clearTimeout(timer);
    if (!late) skip();
  });
}
