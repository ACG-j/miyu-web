// @ts-check
//! 等一件事最多多久（miyu-agent/miyu#115）：过了时限还没回的当拒了，晚到的回应不要了。拒的错带 `reason: "timeout"`，调的一方能和别的拒分开。

/**
 * 等 `p` 最多 `ms` 毫秒：过了还没回的拒，原因是 `why()` 那一句。
 * @template T @param {Promise<T>} p @param {number} ms @param {() => string} why @returns {Promise<T>}
 */
export function within(p, ms, why) {
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error(why()), { reason: 'timeout' })), ms); });
  return /** @type {Promise<T>} */ (Promise.race([p, late]).finally(() => clearTimeout(timer)));
}
