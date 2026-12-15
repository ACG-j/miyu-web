// @ts-check
//! 设置「通用」最底下的版本那一行（miyu-agent/miyu#108，蓝图 web.md「设置页」第 12a 条）：网页界面自己的版本（正在跑的网页软件报的，宿主的
//! `versions.web()`）、连着的核心的版本（握手回应的 `core.version`，`versions.core()`）。两个不一样是常事，不提示；问不到的那一样不写，
//! 两样都没有的不画。暗字，能选中复制。

import { h } from '../../src/lib/dom.js';

/**
 * 那一行的字：「网页界面 <版本> · 核心 <版本>」，没有的那一半不写；两样都没有的是 `null`。
 * @param {(k: string, f?: any) => string} t @param {{web: string|null, core: string|null}} versions
 */
export function versionsText(t, { web, core }) {
  const parts = [web ? t('version_web', { version: web }) : null, core ? t('version_core', { version: core }) : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * 画那一行。网页软件的版本这个设置框第一次画时问一次（记在 `dialog.webVersion`），问到了还开在「通用」的重画；问不到的不再问。
 * @param {any} dialog
 */
export function versionsLine(dialog) {
  const versions = dialog.ctx.host?.versions;
  if (dialog.webVersion === undefined) {
    dialog.webVersion = null;
    versions?.web?.().then((/** @type {any} */ got) => {
      if (typeof got !== 'string' || !got) return;
      dialog.webVersion = got;
      if (dialog.current === 'general') dialog.drawBody?.();
    }, () => {});
  }
  const text = versionsText((k, f) => dialog.ctx.text(k, f), { web: dialog.webVersion, core: versions?.core?.() ?? null });
  return text ? h('p.set-versions', text) : null;
}
