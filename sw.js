/**
 * Service Worker — Trackora v4.10.1
 *
 * キャッシュ戦略:
 *   - Shell（HTML / CSS / JS）: Network First → 常に最新を取得。オフライン時はキャッシュで起動可能
 *       （デプロイ後に古いページが残らないようにするため。4 秒応答がなければキャッシュを返す）
 *   - 外部 API リクエスト（Worker / ACRCloud）: Network Only（認識は常にオンライン必須）
 *   - アセット（画像）: Stale While Revalidate
 *
 * キャッシュ名にバージョンを含める。デプロイ時にバージョンを上げれば古いキャッシュを自動削除。
 */

const CACHE_VERSION = "v4.10.1";
const SHELL_CACHE   = `shell-${CACHE_VERSION}`;
const ASSET_CACHE   = `assets-${CACHE_VERSION}`;

/** オフラインでも動作させたいシェルファイル */
const SHELL_FILES = [
  "./",
  "./index.html",
  "./app",
  "./app.html",
  "./lp.css",
  "./terms.html",
  "./share-terms.html",
  "./privacy.html",
  "./style.css",
  "./main.js",
  "./features.js",
  "./setlist.js",
  "./tabs.js",
  "./search.js",
  "./library.js",
  "./share.js",
  "./cookie-policy.html",
  "./favicon.png",
  "./favicon.webp",
  "./manifest.json",
];

/** キャッシュしないパターン（外部 API・Worker） */
const BYPASS_PATTERNS = [
  /workers\.dev\//,
  /trackora-api\.sakaaga\.cc\//,
  /acrcloud\.com\//,
  /musicbrainz\.org\//,
  /itunes\.apple\.com\//,
  /googleapis\.com\//,
  /wikipedia\.org\//,
  /spotify\.com\//,
  /cookieyes\.com\//,
  /\/cdn-cgi\//,   // Cloudflare Zaraz 等（同一オリジン配信）
  /googletagmanager\.com\//,
];

/** シェルのパス一覧（pathname の完全一致で判定。"./" は "/" になる） */
const SHELL_PATHS = new Set([
  ...SHELL_FILES.map(f => new URL(f, self.location.href).pathname),
  "/cookie-policy",   // vercel.json の rewrite 先
]);

/** 応答が ms 以内に返らなければ reject する fetch（フォールバック用。通信自体は継続） */
function fetchWithTimeout(request, ms) {
  return Promise.race([
    fetch(request),
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}

/**
 * Network First: 最新を取得してキャッシュを更新する。
 *   - キャッシュがない（初回）: 応答を待つ
 *   - キャッシュがある: 4 秒以内に取得できなければ、またはオフラインならキャッシュを返す
 * クエリ（?gtm_debug 等）は無視し、同じキャッシュキーに保存する。
 */
async function networkFirst(request, url) {
  const key    = url.origin + url.pathname;
  const cached = await caches.match(key);

  const fetchAndCache = async (ms) => {
    const res = ms ? await fetchWithTimeout(request, ms) : await fetch(request);
    if (res.ok) {
      const clone = res.clone();
      caches.open(SHELL_CACHE).then(c => c.put(key, clone));
    }
    return res;
  };

  if (!cached) return fetchAndCache();
  try {
    return await fetchAndCache(4000);
  } catch {
    return cached;
  }
}

// ─── インストール ─────────────────────────────────────
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting())  // 即座に有効化
  );
});

// ─── アクティベート ───────────────────────────────────
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== SHELL_CACHE && k !== ASSET_CACHE)
          .map(k => caches.delete(k))  // 古いバージョンのキャッシュを削除
      )
    ).then(() => self.clients.claim())
  );
});

// ─── フェッチ ─────────────────────────────────────────
self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);

  // POST / non-GET はキャッシュ対象外
  if (request.method !== "GET") return;

  // 外部 API はバイパス
  if (BYPASS_PATTERNS.some(p => p.test(request.url))) return;

  // シェルファイル（同一オリジンのみ） → Network First
  if (url.origin === self.location.origin && SHELL_PATHS.has(url.pathname)) {
    event.respondWith(networkFirst(request, url));
    return;
  }

  // その他アセット（アルバムアートなど） → Stale While Revalidate
  event.respondWith(
    caches.open(ASSET_CACHE).then(cache =>
      cache.match(request).then(cached => {
        const network = fetch(request).then(res => {
          if (res.ok) cache.put(request, res.clone());
          return res;
        }).catch(() => cached);  // ネットワーク失敗時はキャッシュを返す
        return cached || network;
      })
    )
  );
});
