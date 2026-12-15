// @ts-check
//! 像素风皮肤的编号（蓝图 `web.md`「皮肤」第 6 条、「第一次引导」第 2 条）：皮肤本身是社区软件包 `webui-theme-pixel`（2026-12-15 从发行版里
//! 拿出去），装上以后挂进 `skin.packs` 的编号是它，`skin` 包把它写进根上的 `data-skin`。网页界面只留登录那几屏、第一次引导的「像素关卡」
//! 认它：引导的 `screens.js` 照这个常量判，样式（`styles/signin-pixel.css`、`signin.css`，`packages/welcome/pixel.css`、`style.css`）里
//! 拿来比 `data-skin` 的值写的也是它（`tests/packages/skin-pixel-id.test.js` 查两边一样）。人存的皮肤选择、浏览器记的 `miyu.web.skin` 都是
//! 这个值，不能改。

/** 社区软件包 `webui-theme-pixel` 挂进 `skin.packs` 的编号 */
export const PIXEL_SKIN = 'pixel';
