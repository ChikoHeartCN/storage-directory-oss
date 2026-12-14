/* 储物目录 · 离线壳
   静态资源网络优先（保证总是最新），断网时回落到缓存；接口一律不缓存。
   改前端文件不用动这里；只有缓存策略变了才升 VER。 */
const VER = 'sd-shell-v1';

const SHELL = [
  './',
  './index.html',
  './style.css',
  './shared/base.css',
  './shared/core.js',
  './shared/pinyin-data.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VER)
      .then((c) => c.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VER).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function put(req, res) {
  if (!res || !res.ok) return;
  try {
    const c = await caches.open(VER);
    await c.put(req, res.clone());
  } catch (_) { /* 配额满 / 隐私模式，忽略 */ }
}

async function netFirst(req, fallbackKey) {
  try {
    const res = await fetch(req);
    put(req, res);
    return res;
  } catch (err) {
    const hit = (await caches.match(req)) || (fallbackKey && (await caches.match(fallbackKey)));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* 接口永远走网络，绝不缓存 */
  if (url.pathname.indexOf('/api/') === 0) return;

  if (req.mode === 'navigate') {
    e.respondWith(netFirst(req, './index.html'));
    return;
  }
  e.respondWith(netFirst(req));
});
