// @ts-check
//! 连着的核心是哪一版（miyu-agent/miyu#108）：握手回应的 `core.version`（核心 2026.12.0 起带）。纯函数，内核照它交给设置页。

/** 握手回应里核心的版本；旧核心没给的、不是一串字的是 `null` @param {any} reply @returns {string|null} */
export function coreVersionOf(reply) {
  const version = reply?.core?.version;
  return typeof version === 'string' && version ? version : null;
}
