// S16.7 单页应用内路由：大厅主页 ↔ 训练靶场 ↔ 对局 在同一个页面里切换，不再整页刷新。
// main.js 启动时用 registerAppNav 注册真实实现（切换渲染器当前场景 + history.pushState 同步地址栏）；
// 如果未注册（独立单场景调试页），退化为原来的整页跳转，行为不变。
let impl = null;

/** 由 main.js 注册实际实现：{ enterRange(q), enterBotmatch(q), resumeLobby(p) } */
export function registerAppNav(handlers) { impl = handlers || null; }

const fallback = (q) => { location.href = '?' + q.toString(); };

export const appNav = {
  /** 进入训练靶场（默认狂徒） */
  enterRange(opts = {}) {
    const q = new URLSearchParams({ dev: 'range', ...opts });
    if (impl && impl.enterRange) return impl.enterRange(q);
    fallback(q);
  },
  /** 进入对局（?dev=botmatch&map=…&agent=…） */
  enterBotmatch(params) {
    const q = params instanceof URLSearchParams ? params : new URLSearchParams(params || {});
    if (impl && impl.enterBotmatch) return impl.enterBotmatch(q);
    fallback(q);
  },
  /** S16.72 官方原图场景查看器（亚海悬城官方 3D 原图） */
  enterOfficialMap() {
    if (impl && impl.enterOfficialMap) return impl.enterOfficialMap();
  },
  /** 对局结束 / 退出 → 返回组队大厅（保留模式 / 地图 / 特工 / 难度） */
  resumeLobby(opts = {}) {
    if (impl && impl.resumeLobby) return impl.resumeLobby(opts);
    const q = new URLSearchParams({ resume: 'lobby', ...opts });
    fallback(q);
  },
};