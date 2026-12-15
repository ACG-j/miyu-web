// @ts-check
//! 握手以后、页面起好以前读核心的那几样（界面语言 `config.get`、给人看的字 `human.get`、会话列表和项目的订阅）一直不回时写一句
//! （miyu-agent/miyu#115，蓝图 `web.md`「连核心」第 9 条）：原来整页一片白一直等。到 [`BOOT_READ_MS`] 还没读完的，页面正中写
//! 「核心 N 秒内未响应，仍在等待」和「重新载入」；照样接着等（慢不算错），读完了撤下接着起。页面上已经有东西的（「设置访问密码」那一屏留着）不盖。

import { t } from '../util/res.js';

/** 起页面时读核心最多等多久不出声（毫秒）：核心已经连上，读自己的库，正常一秒内回 */
export const BOOT_READ_MS = 30_000;

/**
 * 到时限还没 `done()` 的，在 `root` 里写那一句和「重新载入」（点了 `reload()`）。
 * @param {HTMLElement} root 页面的根 @param {() => void} reload
 * @returns {{done: () => void}}
 */
export function slowNotice(root, reload) {
  /** @type {HTMLElement|null} */
  let el = null;
  const timer = setTimeout(() => {
    if (root.childElementCount) return;
    el = document.createElement('div');
    el.className = 'boot-wait';
    const line = document.createElement('p');
    line.className = 'boot-wait-why';
    line.textContent = t('boot.slow', { seconds: BOOT_READ_MS / 1000 });
    const button = document.createElement('button');
    button.className = 'core-start';
    button.setAttribute('type', 'button');
    button.textContent = t('boot.reload');
    button.addEventListener('click', () => reload());
    el.append(line, button);
    root.append(el);
  }, BOOT_READ_MS);
  return {
    done: () => {
      clearTimeout(timer);
      el?.remove();
      el = null;
    },
  };
}
