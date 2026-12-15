// @ts-check
//! 运行状态行（软件包 `pulse`，蓝图 `web.md`「运行状态行」「排队的消息」）：挂进输入框上面的挂载位 `composer.above`（排在
//! 待办后面）；只照内核的公开事件 `status.changed`（第 1c 条）画：在跑的那一轮、这一轮出过的事（换词）、在等的重试、排着的话、
//! 核心给的词（包里不带词库，拿不到时词那一格空着）；在等你回答时换成静止的「等待回答」；等批准的这一行空着（2026-10-23
//! 项目主人：「等待批准」删掉），照样占着地方不跳。
//! 左边的小动效是挂载位 `pulse.mark`（独占）：出厂由软件包 `pulse-star` 挂星芒，停用了就没有，别的包挂一个就换掉。
//! 提示浮在它上面：写一个页面变量 `--pulse-lines`（它占几行）。停用了回答时那一行没有，排着的话照样发，事件照样有。

import { PulseLine } from './line.js';
import { lineState } from './model.js';

/** @param {any} ctx */
export function apply(ctx) {
  const t = (/** @type {string} */ path, /** @type {any} */ fields) => ctx.text(path, fields);
  // 排着的那几行点了撤回（核心 `session.withdraw`，蓝图「排队的消息」第 4a 条）：交给整页 app 的 `chat`
  const line = new PulseLine(ctx.config, t, ctx.chat?.withdraw ? (seq) => ctx.chat.withdraw(seq) : null);
  const root = document.documentElement;
  ctx.effect(() => () => {
    line.set(null);
    root.style.removeProperty('--pulse-lines');
  });
  ctx.slots.mount('composer.above', { id: 'pulse', order: 20, render: () => line.el });
  // 左边的小动效（2026-12-15 主人：「做成一个包，可开关，替换的那种」）：独占的挂载位，后挂的盖住先挂的；出厂由 pulse-star 挂星芒，
  // 停用它这一格就空着，别的包挂一个就换掉
  ctx.slots.declare('pulse.mark', 'single');
  const mark = () => line.setMark(ctx.slots.single('pulse.mark'));
  ctx.slots.watch('pulse.mark', mark);
  mark();
  // 一登记就拿到现在的那一份（没在回答是 `null`），之后哪一格变了、核心推了新的词再来
  ctx.on('status.changed', (/** @type {any} */ status) => {
    const state = lineState(status, t);
    line.set(state);
    root.style.setProperty('--pulse-lines', String(1 + (state ? state.queued.length : 0)));
  });
}
