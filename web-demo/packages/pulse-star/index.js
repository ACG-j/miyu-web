// @ts-check
//! 运行状态行的星芒（软件包 `pulse-star`，蓝图 `web.md`「运行状态行」）：挂进 pulse 声明的独占挂载位 `pulse.mark`。一颗小八角星，十字和
//! 斜着的四片交替轻轻伸缩，整朵慢慢转（2026-12-15 主人在几版里挑的：像 Claude Code 那个字符循环，但别那么字符、那么 TUI）。只动 transform，
//! 停、少动效由 pulse 的 `.pulse-mark` 管（`packages/pulse/style.css`）。

const NS = 'http://www.w3.org/2000/svg';

/** @param {string} tag @param {Record<string, string>} attrs @param {...Element} kids */
function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

/** 画一颗星：十字四片（`ps-a`）、斜着四片（`ps-b`）、花心。 */
export function starNode() {
  const petal = (/** @type {number} */ deg, /** @type {string} */ cls, /** @type {number} */ len) =>
    svg('g', { transform: `rotate(${deg} 12 9)` }, svg('line', { class: `ps-petal ${cls}`, x1: '12', y1: '9', x2: '12', y2: String(9 - len) }));
  return svg('svg', { viewBox: '0 0 24 18', class: 'ps-star' }, svg('g', { class: 'ps-spin' },
    ...[0, 90, 180, 270].map((d) => petal(d, 'ps-a', 7.6)),
    ...[45, 135, 225, 315].map((d) => petal(d, 'ps-b', 6)),
    svg('circle', { class: 'ps-core', cx: '12', cy: '9', r: '1.7' })));
}

/** @param {any} ctx */
export function apply(ctx) {
  ctx.slots.mount('pulse.mark', { id: 'pulse-star', render: () => starNode() });
}
