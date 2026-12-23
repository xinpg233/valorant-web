/* 瓦罗紫特 S16.87：GitHub Pages 偶发 503 自动重试 Service Worker（网络优先，旧缓存自动清理）
 * 背景：Pages CDN 在部分网络/时段会对单个 JS/资源随机返回 503，静态 ES module 图一断就整页白屏。
 * 策略：同源 GET 子资源遇 408/429/5xx/网络错误退避重试最多 6 次；
 *       带内容哈希 ?v=hash 的 JS/CSS 与普通 JS/CSS 成功后写入 Cache，重试仍失败时回退缓存；
 *       HTML 导航请求不拦截，避免影响入口更新。
 */
const CACHE = 'wz-runtime-v2';
const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  // S16.87：升级到 v2 时清掉旧缓存（旧缓存 cache-first 导致用户一直看到老 UI / 老特效）
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function fetchRetry(req) {
  let last = null;
  for (let i = 0; i < 6; i++) {
    try {
      const res = await fetch(req);
      if (!RETRYABLE.has(res.status)) return res;
      last = res;
    } catch (err) { last = err; }
    if (i < 5) await new Promise((r) => setTimeout(r, 180 * (i + 1)));
  }
  if (last instanceof Response) return last;
  throw last;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.mode === 'navigate') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    // S16.87：网络优先（不再长期 cache-first）；只有网络失败才回退缓存
    let res = null;
    try { res = await fetchRetry(req); } catch (_) {}
    const cacheable = !!(res && res.status === 200 && /\.(js|css)$/.test(url.pathname));
    if (cacheable) {
      try { const c = await caches.open(CACHE); await c.put(req, res.clone()); } catch (_) {}
      return res;
    }
    if (res && res.ok) return res;
    try { const fallback = await caches.match(req); if (fallback) return fallback; } catch (_) {}
    if (res) return res;
    return new Response('资源暂时不可用，请刷新重试', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});
