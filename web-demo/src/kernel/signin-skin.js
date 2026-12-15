// @ts-check
//! 登录那几屏的皮肤（蓝图 `web.md`「连核心」第 1 条下面几款、「皮肤」第 4 条的 `signin`，miyu-web#107）：这几屏在软件包加载以前画，
//! 皮肤包的样式还没进来。上一次登录时 `skin` 包把选着的那个皮肤的登录样式查过、记在这台浏览器里（`host/files.js` 的 `skinMark`），
//! 页面一开始照记着的皮肤挂上它。没记皮肤的、存的不是这个皮肤的、读不了的照默认样子画；不发请求，没登录的人从网页软件拿不到任何包里的文件。

/**
 * 照记着的皮肤挂上它的登录样式：挂上了交回那一个（登录以后撤下），没挂的是 `null`。
 * @param {Document} doc 页面
 * @param {{get: () => string|null, signin: (id: string) => string|null}} mark 记着的皮肤、存着的登录样式
 * @returns {HTMLStyleElement|null}
 */
export function mountSigninSkin(doc, mark) {
  try {
    const id = mark.get();
    if (!id) return null;
    const css = mark.signin(id);
    if (!css) return null;
    const style = doc.createElement('style');
    style.dataset.signinSkin = id;
    style.textContent = css;
    doc.head.append(style);
    return style;
  } catch (err) {
    console.warn(`登录样式挂不上：${/** @type {any} */ (err)?.message ?? err}`);
    return null;
  }
}
