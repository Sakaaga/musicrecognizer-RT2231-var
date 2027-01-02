/**
 * Trackora — Cloudflare Worker v3.10.0
 *
 * このファイルは「単一ファイル・ES モジュール・外部依存なし」です。
 * main ブランチへの push で、Cloudflare（Workers Builds）が自動でデプロイします（worker/wrangler.jsonc・worker/README.md）。
 * 手動で反映する場合は、ダッシュボードの「コードを編集」に全文を貼り付けて Deploy できます。
 *
 * 役割: ブラウザから直接呼べない外部 API へのリクエストをプロキシし、
 *       API キー・シークレットをブラウザに漏洩させない。
 *       クラウド同期・グローバルランキングは Cloudflare D1（SQLite）に保存する。
 *
 * バインディング: D1 データベース（変数名 `DB`。本番は `acrcloud-db`。wrangler.jsonc で宣言）
 * デプロイ先: Cloudflare Workers（無料プラン）
 *
 * 環境変数（Cloudflare ダッシュボード → 設定 → 変数とシークレット に設定。シークレットとして暗号化を推奨）:
 *   ACR_ACCESS_KEY        — ACRCloud アクセスキー
 *   ACR_ACCESS_SECRET     — ACRCloud HMAC-SHA1 署名シークレット
 *   ACR_HOST              — ACRCloud ホスト名（例: identify-ap-southeast-1.acrcloud.com）
 *                           ※ 現在のコードは固定ホスト（identify-ap-southeast-1.acrcloud.com）を使用
 *   YOUTUBE_API_KEY       — YouTube Data API v3 キー
 *   SPOTIFY_CLIENT_ID     — Spotify Web API クライアントID
 *   SPOTIFY_CLIENT_SECRET — Spotify Web API クライアントシークレット
 *
 * D1 バインディング（worker/wrangler.jsonc で宣言。手動デプロイの場合はダッシュボード → 設定 → バインディング）:
 *   DB — D1 データベース（本番は `acrcloud-db`）
 *        クラウド同期・ランキング機能で使用。テーブルは初回アクセス時に自動作成。
 *
 * ルーティング:
 *   POST /                     → ACRCloud 楽曲認識（FormData: file）
 *   POST /itunes               → iTunes Search API プロキシ（JSON: { title, artist }）
 *   POST /musicbrainz          → MusicBrainz 楽曲検索（JSON: { title, artist }）
 *   POST /youtube              → YouTube Data API v3 検索（JSON: { title, artist }）
 *   POST /wikipedia            → Wikipedia サマリー取得（JSON: { artist, wikidata_id? }）
 *   POST /spotify              → Spotify Web API プロキシ（楽曲詳細取得）
 *   GET  /spotify/auth         → Spotify OAuth 認可 URL を返す（?redirect_uri=）
 *   POST /spotify/callback     → 認可コードをアクセストークンに交換（JSON: { code, redirect_uri }）
 *   POST /spotify/playlist     → 「Trackora」プレイリストのトラック一覧取得
 *   POST /spotify/oembed       → Spotify oEmbed の中継（JSON: { url }）。API キー・Premium 不要
 *   POST /spotify/playlist/add → 「Trackora」プレイリストに楽曲追加
 *   POST /cloud/sync           → 認識履歴を D1 に保存（JSON: { user_id, title, artist, album?, genre?, isrc?, confidence, recognized_at }）
 *   POST /cloud/history        → 自分の履歴を D1 から取得（JSON: { user_id, limit? }）
 *   GET  /cloud/ranking        → 全ユーザーの認識回数ランキング（?period=all|month）
 *   POST /cloud/ranking/user   → 指定ユーザーの認識回数 TOP10
 *
 * エラーは HTTP 200 + { success: false, error: "<code>" } で返す（フロントが常に JSON を読めるように）。
 * 全エンドポイントで Access-Control-Allow-Origin: * を付与（CORS 対応）。
 * OPTIONS プリフライトリクエストも処理する。
 *
 * 変更履歴（このファイル）:
 *   v3.10.0 — YouTube: 候補を 3 件 → 10 件に（検索 API のクォータは件数によらず 100）。歌詞付き検索（mode="lyrics"）は日本語の「歌詞」で検索し、
 *             relevanceLanguage=ja / regionCode=JP で日本語の結果を優先。videos.list（クォータ 1）で各動画の埋め込み可否（embeddable）を返す。
 *   v3.9.1 — GitHub への push で Cloudflare に自動デプロイ（Workers Builds）できるよう worker/wrangler.jsonc を追加。コードの変更なし。
 *   v3.9.0 — POST /spotify/oembed を追加（Spotify の oEmbed を中継。API キー・Premium 不要。ジャケット取得用）。
 *            Spotify Web API（/spotify・/spotify/playlist*）は、アプリ所有者が Premium でないと 403 になるため、フロントは既定で使わない。
 *   v3.9.0 — MusicBrainz を「検索 → ID で詳細取得（lookup）」の 2 段階に変更。検索 API は inc を無視するため、
 *            url-rels・work-rels・評価・アノテーションなどが取れていなかった。Cache API で 24 時間キャッシュし、
 *            503/429 は 1 回だけ待って再試行（Workers の送信元 IP は共有で、MusicBrainz の 1 リクエスト/秒の制限に当たりやすい）。
 *            作曲者・作詞者の取得を修正（work-level-rels）。リリース／リリースグループの ID を返す（Cover Art Archive 用）。
 *            Spotify の 403 を原因別に分類（needs_reauth / spotify_premium_required / spotify_user_not_registered / spotify_forbidden）。
 *            iTunes 検索に country=JP を追加。
 *   v3.8.0 — Spotify Web API の 2026年2月の仕様変更に対応（POST /me/playlists、/playlists/{id}/items、items[].item）。
 *            プレイリスト追加が「Failed to fetch」になる原因だった未処理例外を、全体の try/catch で JSON エラーにして返す
 *            （例外時は CORS ヘッダーが付かず、ブラウザには通信失敗に見えていた）。
 *            認可スコープに playlist-read-private を追加し、保存済み playlist_id を優先して重複作成を防止。
 *            /youtube に mode="lyrics"（歌詞付き検索）を追加。
 *   v3.8.0 — リポジトリ（worker/worker.js）で管理開始。User-Agent を Trackora 表記・連絡先 URL に変更
 *            （メールアドレスを公開リポジトリに載せないため）。D1 のテーブル初期化を isolate ごとに1回に削減。
 *            /cloud/history の limit が数値でない場合の不具合を修正。ヘッダーコメントを D1 前提に更新。
 */

/**
 * Worker のバージョン。フロントの APP_VERSION と揃える。
 */
const WORKER_VERSION = "4.10.1";

/**
 * 全外部 API リクエストに付与する User-Agent 文字列。
 * MusicBrainz / Wikipedia などのポリシーに従い連絡先（URL）を含める。
 */
const UA = `Trackora/${WORKER_VERSION} (https://github.com/Sakaaga)`;

/* ========= 不正利用対策（v4.2.4） ========= */
// ブラウザから呼べるサイト。Origin がないリクエスト（curl や MCP など）は回数制限だけを適用する
const ALLOWED_ORIGIN = /^(https:\/\/trackora\.sakaaga\.cc|https:\/\/musicrecognizer-rt2231-var[a-z0-9-]*\.vercel\.app|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const MAX_AUDIO_BYTES = 1_000_000;   // 画面側の送信上限（900KB）に余裕を加えた値
// パスごとの上限 [1分, 1日]。同じ IP アドレス単位
const LIMITS = { "/": [40, 400], "/youtube": [20, 100], "/cloud/sync": [60, 1000], "/tieup": [10, 100], "/share/create": [5, 30] };

const DEFAULT_LIMIT = [60, 2000];      // 上記以外の POST
const MAX_JSON_BYTES = 20_000;         // 音声以外の本文の上限

/** D1 に回数を記録し、上限を超えたら true。IP はそのまま保存せずハッシュにする。D1 が使えない場合は制限しない */
async function isRateLimited(request, env, path) {
  const limit = LIMITS[path] || DEFAULT_LIMIT;
  const ip = request.headers.get("CF-Connecting-IP");
  if (!limit || !ip || !env.DB) return false;
  try {
    const now = new Date().toISOString();
    const salt = `${env.ACR_ACCESS_SECRET || ""}|${now.slice(0, 10)}`;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}`));
    const who = [...new Uint8Array(digest).slice(0, 12)].map(b => b.toString(16).padStart(2, "0")).join("");
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS rate_limit (k TEXT PRIMARY KEY, n INTEGER NOT NULL, expires INTEGER NOT NULL)").run();
    const windows = [[now.slice(0, 16), limit[0], 120], [now.slice(0, 10), limit[1], 172800]];
    for (const [slot, max, ttl] of windows) {
      const row = await env.DB.prepare("INSERT INTO rate_limit (k, n, expires) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n")
        .bind(`${who}|${path}|${slot}`, Math.floor(Date.now() / 1000) + ttl).first();
      if (row && row.n > max) return true;
    }
    // 期限切れの行は、ときどきまとめて消す
    if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM rate_limit WHERE expires < ?").bind(Math.floor(Date.now() / 1000)).run();
  } catch {
    return false;
  }
  return false;
}

/** 応答から内部情報（_debug / detail）を除く。調査時はダッシュボードの変数 DEBUG_RESPONSES=1 で残せる */
async function hideInternals(response, env) {
  if (env.DEBUG_RESPONSES === "1" || !(response.headers.get("Content-Type") || "").includes("application/json")) return response;
  const body = await response.clone().json().catch(() => null);
  if (!body || (!("_debug" in body) && !("detail" in body))) return response;
  delete body._debug;
  delete body.detail;
  return new Response(JSON.stringify(body), { status: response.status, headers: response.headers });
}

/** 実行前の検査。拒否する場合は応答を返す */
async function guard(request, env) {
  if (request.method === "OPTIONS") return null;
  const path = new URL(request.url).pathname;
  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGIN.test(origin)) return jsonError("origin_not_allowed");
  if (request.method !== "POST") return null;
  // 認識の失敗は画面とセットリストが解釈できる ACRCloud の形で返す
  const reject = (error, code) => path === "/"
    ? new Response(JSON.stringify({ success: false, error, acr: { status: { code, msg: error } } }), corsJson())
    : jsonError(error);
  if (path === "/" && Number(request.headers.get("Content-Length") || 0) > MAX_AUDIO_BYTES) return reject("file_too_large", 2004);
  if (path !== "/" && Number(request.headers.get("Content-Length") || 0) > (path === "/share/create" ? 200_000 : MAX_JSON_BYTES)) return reject("body_too_large");
  if (await isRateLimited(request, env, path)) return reject("rate_limited", 3003);
  return null;
}

export default {
  async fetch(request, env) {
    try {
      return (await guard(request, env)) || (await hideInternals(await handleRequest(request, env), env));
    } catch (err) {
      // 未処理の例外を握りつぶすと CORS ヘッダーが付かず、ブラウザでは「Failed to fetch」になる
      return new Response(
        JSON.stringify({ success: false, error: "internal_error" }),
        corsJson()
      );
    }
  }
};

async function handleRequest(request, env) {

    /* ===== CORS (preflight) ===== */
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "*"
        }
      });
    }

    /* ===== URLルーティング ===== */
    const url = new URL(request.url);

    // iTunes Search APIプロキシ
    if (url.pathname === "/itunes") {
      return handleiTunes(request);
    }

    // MusicBrainzプロキシ
    if (url.pathname === "/musicbrainz") {
      return handleMusicBrainz(request);
    }

    // YouTube検索
    if (url.pathname === "/share" || url.pathname.startsWith("/share/")) {
      return handleShare(request, env, url.pathname);
    }

    if (url.pathname === "/tieup") {
      return handleTieup(request);
    }

    if (url.pathname === "/youtube") {
      return handleYouTube(request, env);
    }

    // Wikipedia概要取得
    if (url.pathname === "/wikipedia") {
      return handleWikipedia(request);
    }

    // 🎵 Spotify プレイリスト連携
    if (url.pathname === "/spotify") {
      return handleSpotifyTrack(request, env);
    }
    if (url.pathname === "/spotify/oembed") {
      return handleSpotifyOEmbed(request);
    }

    // ☁️ クラウド同期・ランキング（D1 経由）
    if (url.pathname === "/cloud/sync") {
      return handleCloudSync(request, env);
    }
    if (url.pathname === "/cloud/history") {
      return handleCloudHistory(request, env);
    }
    if (url.pathname === "/cloud/delete") {
      return handleCloudDelete(request, env);
    }

    if (url.pathname === "/cloud/ranking/user") {
      return handleCloudUserRanking(request, env);
    }

    /* ===== Method check ===== */
    if (request.method !== "POST") {
      return new Response(
        JSON.stringify({
          success: false,
          error: "method_not_allowed"
        }),
        {
          status: 405,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "*"
          }
        }
      );
    }

    /* ===== Parse FormData ===== */
    const workerReceivedAt = Date.now();
    let form;
    try {
      form = await request.formData();
    } catch {
      return jsonError("invalid_formdata");
    }

    const file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
      return jsonError("file_missing");
    }

    /* ===== Read audio ===== */
    let audioBuffer;
    try {
      audioBuffer = await file.arrayBuffer();
    } catch {
      return jsonError("file_read_failed");
    }

    const sampleBytes = audioBuffer.byteLength;
    if (sampleBytes < 2000) {
      return jsonError("audio_too_short");
    }

    /* ===== ACR params ===== */
    const timestamp = Math.floor(Date.now() / 1000);
    const stringToSign =
      "POST\n" +
      "/v1/identify\n" +
      env.ACR_ACCESS_KEY + "\n" +
      "audio\n" +
      "1\n" +
      timestamp;

    /* ===== HMAC-SHA1 ===== */
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(env.ACR_ACCESS_SECRET),
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"]
    );

    const signatureBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(stringToSign)
    );

    const signature = btoa(
      String.fromCharCode(...new Uint8Array(signatureBuffer))
    );

    /* ===== Build ACR request ===== */
    const acrForm = new FormData();
    acrForm.append("access_key", env.ACR_ACCESS_KEY);
    acrForm.append("sample", new Blob([audioBuffer]));
    acrForm.append("sample_bytes", sampleBytes.toString());
    acrForm.append("timestamp", timestamp.toString());
    acrForm.append("signature", signature);
    acrForm.append("data_type", "audio");
    acrForm.append("signature_version", "1");

    /* ===== Send to ACRCloud ===== */
    const acrUrl = "https://identify-ap-southeast-1.acrcloud.com/v1/identify";
    const acrCallAt = Date.now();
    let acrResponse;
    try {
      acrResponse = await fetch(acrUrl, { method: "POST", body: acrForm, headers: { "User-Agent": UA } });
    } catch(e) {
      return jsonError("acr_network_error");
    }

    let acrJson;
    try {
      acrJson = await acrResponse.json();
    } catch {
      return jsonError("acr_invalid_response");
    }
    const acrDuration = Date.now() - acrCallAt;

    const debugAcr = {
      worker_received: {
        file_size_bytes: sampleBytes,
        file_name: file.name || "unknown",
        file_type: file.type || "unknown",
        received_at: new Date(workerReceivedAt).toISOString()
      },
      upstream_call: {
        url: acrUrl,
        method: "POST",
        sample_bytes: sampleBytes,
        timestamp,
        duration_ms: acrDuration
      },
      upstream_response: {
        http_status: acrResponse.status,
        acr_status_code: acrJson?.status?.code,
        acr_status_msg: acrJson?.status?.msg,
        result_count: acrJson?.metadata?.music?.length ?? 0,
        raw_status: acrJson?.status ?? null,
        raw_music: acrJson?.metadata?.music?.map(m => ({
          title: m.title,
          score: m.score,
          artists: m.artists,
          album: m.album,
          release_date: m.release_date,
          genres: m.genres,
          external_ids: m.external_ids,
          external_metadata: m.external_metadata
        })) ?? []
      }
    };

    /* ===== Return (success / fail both) ===== */
    if (!acrJson?.status || acrJson.status.code !== 0) {
      return new Response(
        JSON.stringify({ success: false, acr: acrJson, _debug: debugAcr }),
        corsJson()
      );
    }

    return new Response(
      JSON.stringify({ success: true, acr: acrJson, _debug: debugAcr }),
      corsJson()
    );
}

/* ===== helpers ===== */
async function handleiTunes(request) {
  if (request.method !== "POST") {
    return jsonError("method_not_allowed");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("invalid_json");
  }

  const { title, artist } = body;
  if (!title || !artist) {
    return jsonError("missing_params");
  }

  try {
    const searchTerm = `${artist} ${title}`;
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&media=music&entity=song&country=JP&limit=3`;
    const callAt = Date.now();

    const res = await fetch(itunesUrl, { headers: { "User-Agent": UA } });
    const json = await res.json();
    const duration = Date.now() - callAt;

    const debugItunes = {
      upstream_call: {
        url: itunesUrl,
        query: searchTerm,
        duration_ms: duration
      },
      upstream_response: {
        http_status: res.status,
        result_count: json.results?.length ?? 0,
        result_titles: (json.results || []).slice(0, 3).map(r => r.trackName),
        raw_best_match: json.results?.[0] ?? null,
        raw_results_top5: json.results?.slice(0, 5) ?? []
      }
    };

    if (!json.results || json.results.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: "no_results", _debug: debugItunes }),
        corsJson()
      );
    }

    const results = json.results.map(item => ({
      trackName: item.trackName,
      artistName: item.artistName,
      collectionName: item.collectionName,
      artworkUrl100: item.artworkUrl100,
      artworkUrl600: item.artworkUrl100?.replace('100x100', '600x600'),
      artworkUrl1200: item.artworkUrl100?.replace('100x100', '1200x1200'),
      releaseDate: item.releaseDate,
      trackTimeMillis: item.trackTimeMillis,
      previewUrl: item.previewUrl,
      trackViewUrl: item.trackViewUrl,
      collectionViewUrl: item.collectionViewUrl
    }));

    return new Response(
      JSON.stringify({ success: true, results, bestMatch: results[0], _debug: debugItunes }),
      corsJson()
    );
  } catch (error) {
    return jsonError("itunes_error");
  }
}


/* ========= MusicBrainz ========= */

const MB_BASE = "https://musicbrainz.org/ws/2";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mbEscape = (v) => String(v).replace(/(["\\])/g, "\\$1");   // Lucene クエリ内の " と \ をエスケープ

/**
 * MusicBrainz に問い合わせる。
 *   - Cache API で 24 時間キャッシュ（同じ曲の再認識でリクエストしない）
 *   - 503 / 429 は 1 回だけ待って再試行
 * MusicBrainz は IP ごとに 1 リクエスト/秒の制限があり、Workers の送信元 IP は他の利用者と共有のため、
 * キャッシュと再試行がないと失敗しやすい。
 */
async function mbFetch(url) {
  const cache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
  const key   = new Request(url, { method: "GET" });
  if (cache) {
    const hit = await cache.match(key);
    if (hit) { try { return { res: hit, json: await hit.clone().json(), cached: true }; } catch { /* 壊れたキャッシュは無視 */ } }
  }
  let res;
  for (let attempt = 0; attempt < 2; attempt++) {
    res = await fetch(url, { headers: { "User-Agent": UA, "Accept": "application/json" } });
    if (res.status !== 503 && res.status !== 429) break;
    await sleep(1200);
  }
  let json = null;
  try { json = await res.clone().json(); } catch { /* 非 JSON */ }
  if (res.ok && json && cache) {
    await cache.put(key, new Response(JSON.stringify(json), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" }
    }));
  }
  return { res, json, cached: false };
}

/** 検索結果から、曲名・アーティストが最も一致する録音を選ぶ（なければ先頭） */
function pickRecording(recordings, title, artist) {
  const norm = (v) => String(v || "").toLowerCase().replace(/[\s\u3000]+/g, "").replace(/[()（）\[\]【】"'’!?！？・.,，、。~〜\-]/g, "");
  const t = norm(title), a = norm(artist);
  const credit = (r) => (r["artist-credit"] || []).map((c) => norm(c.name || c.artist?.name)).join("");
  return recordings.find((r) => norm(r.title) === t && credit(r).includes(a))
      || recordings.find((r) => norm(r.title) === t)
      || recordings[0];
}

async function handleMusicBrainz(request) {
  if (request.method !== "POST") {
    return jsonError("method_not_allowed");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("invalid_json");
  }

  const { title, artist } = body;
  if (!title || !artist) {
    return jsonError("missing_params");
  }

  const t0 = Date.now();
  const calls = [];   // デバッグ用: 実際に行った上流リクエスト
  try {
    /* ---- ① 検索（候補を 5 件取り、最も一致するものを選ぶ）---- */
    let query = `recording:"${mbEscape(title)}" AND artist:"${mbEscape(artist)}"`;
    let searchUrl = `${MB_BASE}/recording?query=${encodeURIComponent(query)}&fmt=json&limit=5`;
    let search = await mbFetch(searchUrl);
    calls.push({ step: "search", url: searchUrl, status: search.res.status, cached: search.cached });

    if (search.res.ok && !(search.json?.recordings?.length)) {
      // 該当なし → 曲名とアーティストを自由文でもう一度（レート制限のため少し待つ）
      if (!search.cached) await sleep(1100);
      query = `${title} ${artist}`;
      searchUrl = `${MB_BASE}/recording?query=${encodeURIComponent(query)}&fmt=json&limit=5`;
      search = await mbFetch(searchUrl);
      calls.push({ step: "search_fallback", url: searchUrl, status: search.res.status, cached: search.cached });
    }

    if (!search.res.ok) {
      return new Response(JSON.stringify({
        success: false, error: `musicbrainz_http_${search.res.status}`, status: search.res.status,
        _debug: { upstream_call: calls, upstream_response: { http_status: search.res.status, body: search.json } }
      }), corsJson());
    }
    const recordings = search.json?.recordings || [];
    if (recordings.length === 0) {
      return new Response(JSON.stringify({
        success: false, error: "no_results",
        _debug: { upstream_call: calls, upstream_response: { http_status: search.res.status, total_results: 0 } }
      }), corsJson());
    }
    const hit = pickRecording(recordings, title, artist);

    /* ---- ② ID で詳細取得（lookup）。検索 API は inc を無視するため、関係情報・評価などはここでしか取れない ---- */
    const RICH = "artists+releases+tags+ratings+genres+isrcs+url-rels+annotation+artist-credits+work-rels+work-level-rels+artist-rels";
    const SAFE = "artists+releases+tags+ratings+genres+isrcs+url-rels";
    if (!search.cached) await sleep(1100);   // 1 リクエスト/秒の制限に合わせる
    let look = await mbFetch(`${MB_BASE}/recording/${hit.id}?inc=${RICH}&fmt=json`);
    calls.push({ step: "lookup", url: `${MB_BASE}/recording/${hit.id}?inc=${RICH}`, status: look.res.status, cached: look.cached });
    if (!look.res.ok && look.res.status < 500 && look.res.status !== 429) {
      // inc の組み合わせが拒否された場合は、安全な組み合わせでやり直す
      if (!look.cached) await sleep(1100);
      look = await mbFetch(`${MB_BASE}/recording/${hit.id}?inc=${SAFE}&fmt=json`);
      calls.push({ step: "lookup_safe", url: `${MB_BASE}/recording/${hit.id}?inc=${SAFE}`, status: look.res.status, cached: look.cached });
    }
    const detail = (look.res.ok && look.json) ? look.json : {};   // 失敗しても、検索結果だけで返す
    const r = { ...hit, ...detail, releases: (hit.releases && hit.releases.length ? hit.releases : detail.releases) || [] };

    // アーティスト情報
    const artistCredits = r["artist-credit"] || [];
    const artists = artistCredits.map(ac => ac.name).join(", ") || "不明";
    const artistDetails = artistCredits.map(ac => ({
      name: ac.artist?.name || ac.name,
      type: ac.artist?.type,
      country: ac.artist?.country,
      disambiguation: ac.artist?.disambiguation
    }));

    // リリース情報（最大 5 件）。Cover Art Archive 用に release / release-group の ID も返す
    const releases = r.releases || [];
    const releasesData = releases.slice(0, 5).map(release => {
      const releaseGroup = release["release-group"];
      const media = release.media?.[0];
      const labelInfo = release["label-info"]?.[0];
      return {
        id: release.id || null,
        release_group_id: releaseGroup?.id || null,
        title: release.title,
        date: release.date,
        country: release.country,
        status: release.status,
        barcode: release.barcode,
        type: releaseGroup?.["primary-type"],
        label_name: labelInfo?.label?.name,
        catalog_number: labelInfo?.["catalog-number"],
        media_format: media?.format,
        track_count: media?.["track-count"],
        track_number: media?.tracks?.find(t => t.id === r.id)?.position ?? media?.track?.find(t => t.id === r.id)?.number,
        disc_number: null
      };
    });

    // 最初のリリース情報（後方互換性のため）
    const firstRelease = releases[0];
    let releaseType = null, mediaFormat = null, trackNumber = null, trackCount = null;
    if (firstRelease) {
      releaseType = firstRelease["release-group"]?.["primary-type"];
      const media = firstRelease.media?.[0];
      if (media) {
        mediaFormat = media.format;
        trackCount = media["track-count"];
        const track = media.tracks?.find(t => t.id === r.id) || media.track?.find(t => t.id === r.id);
        if (track) trackNumber = track.position ?? track.number;
      }
    }
    const labelInfo = firstRelease?.["label-info"]?.[0];

    const tags = (r.tags || []).slice(0, 10).map(t => ({ name: t.name, count: t.count }));
    const genres = (r.genres || []).slice(0, 10).map(g => ({ name: g.name, count: g.count }));

    const relations = r.relations || [];
    const urlRels = relations.filter(rel => rel["target-type"] === "url");
    const urls = urlRels.map(rel => ({ type: rel["target-type"], url: rel.url?.resource, label: rel["type"] }));
    const resources = urlRels.map(rel => rel.url?.resource || "");
    const youtubeUrl = resources.find(u => u.includes("youtube.com") || u.includes("youtu.be")) || null;
    const wikidataUrl = resources.find(u => u.includes("wikidata.org/wiki/")) || null;
    const wikidataId = wikidataUrl ? wikidataUrl.split("/wiki/")[1] : null;

    // 楽曲（Work）と作曲者・作詞者（work-level-rels の work.relations）
    const works = relations.filter(rel => rel.type === "performance" && rel.work).map(rel => {
      const wr = rel.work.relations || [];
      const names = (types) => wr.filter(x => types.includes(x.type)).map(x => x.artist?.name).filter(Boolean);
      return {
        title: rel.work.title,
        type: rel.work.type,
        composers: names(["composer", "writer"]),
        lyricists: names(["lyricist"])
      };
    });

    return new Response(
      JSON.stringify({
        success: true,
        _debug: {
          upstream_call: calls,
          upstream_response: {
            total_results: recordings.length,
            picked_id: hit.id,
            score: hit.score,
            release_count: releases.length,
            has_youtube_url: !!youtubeUrl,
            wikidata_id: wikidataId,
            lookup_ok: look.res.ok,
            duration_ms: Date.now() - t0
          }
        },
        recording: {
          id: r.id,
          title: r.title,
          artist: artists,
          artist_details: artistDetails,
          score: hit.score,
          duration: r.length,
          isrcs: r.isrcs || [],

          // 最初のRelease情報（後方互換性）
          release_title: firstRelease?.title,
          release_date: firstRelease?.date,
          release_country: firstRelease?.country,
          release_status: firstRelease?.status,
          release_type: releaseType,
          release_barcode: firstRelease?.barcode,
          release_id: firstRelease?.id || null,
          release_group_id: firstRelease?.["release-group"]?.id || null,

          // 全Release情報
          releases: releasesData,

          // Label情報
          label_name: labelInfo?.label?.name,
          catalog_number: labelInfo?.["catalog-number"],

          // Track情報
          track_number: trackNumber,
          track_count: trackCount,
          disc_number: null,
          media_format: mediaFormat,

          // メタデータ
          tags,
          genres,
          rating: r.rating?.value,
          rating_count: r.rating?.["votes-count"],
          annotation: r.annotation,
          disambiguation: r.disambiguation || null,

          // 外部リンク
          urls,
          works,

          // MusicBrainzが保持するYouTube URL（あれば）
          youtube_url: youtubeUrl,

          // Wikidata ID
          wikidata_id: wikidataId
        }
      }),
      corsJson()
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: "musicbrainz_error",
        detail: String(error?.message ?? error),
        _debug: { upstream_call: calls, upstream_response: { error: String(error?.message ?? error), duration_ms: Date.now() - t0 } }
      }),
      corsJson()
    );
  }
}

/* ========= 主題歌・OP/ED・劇中歌（POST /tieup） =========
 * 日本語版 Wikipedia の該当する文と、AnimeThemes の OP/ED を返す。片方が失敗しても、もう片方は返す。 */
const TIEUP_WORDS = /主題歌|オープニング|エンディング|挿入歌|劇中歌|OPテーマ|EDテーマ|タイアップ|テーマソング|テーマ曲|CMソング/;
const sameText = v => String(v || "").normalize("NFKC").toLowerCase().replace(/[\s!！?？・'’"”.、。~〜-]/g, "");

async function wikiTieup(titles, artist) {
  const get = async params => {
    const res = await fetch(`https://ja.wikipedia.org/w/api.php?format=json&action=query&${params}`, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`wikipedia_${res.status}`);
    return res.json();
  };
  const found = await get(`list=search&srlimit=3&srsearch=${encodeURIComponent(`"${titles[0]}" ${artist}`)}`);
  const out = [];
  for (const hit of found.query?.search || []) {
    const page = await get(`prop=extracts&explaintext=1&pageids=${hit.pageid}`);
    const text = page.query?.pages?.[hit.pageid]?.extract || "";
    const isSongPage = titles.some(t => sameText(hit.title).startsWith(sameText(t)));
    // 曲の記事でなければ、曲名が書かれている文だけを採る
    text.split(/(?<=。)|\n/).map(x => x.trim())
      .filter(x => TIEUP_WORDS.test(x) && x.length > 12 && (isSongPage || titles.some(t => x.includes(t))))
      .slice(0, 3)
      .forEach(x => out.push({ text: x.slice(0, 160), page: hit.title, url: `https://ja.wikipedia.org/?curid=${hit.pageid}` }));
  }
  return out.slice(0, 6);
}

/* AnimeThemes の曲名はローマ字・英語が中心なので、日本語の曲名には候補を集める */
const isLatin = v => /^[\u0020-\u024F\u2018-\u201D\u2026\u301C\uFF01-\uFF5E☆★♪・]+$/.test(v || "") && /[A-Za-z]/.test(v);
// 長音の書き方（Yūsha / Yuusha / Yusha など）や記号の違いを無視して比べる
const loose = v => sameText(String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")).replace(/ou|oo/g, "o").replace(/uu/g, "u");

/** かなだけの曲名をヘボン式ローマ字にする。漢字を含む場合は読みが分からないので null */
function kanaToRomaji(text) {
  const s = String(text).normalize("NFKC").replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  if (!/^[ぁ-ゖー\s!?]+$/.test(s)) return null;
  const kana = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ";
  const roma = "a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa wo n ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po".split(" ");
  const small = { "ゃ": "ya", "ゅ": "yu", "ょ": "yo", "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o" };
  let out = "", double = false;
  for (const c of s) {
    if (c === "っ") { double = true; continue; }
    if (small[c]) {
      // きゃ → kya、しゃ → sha、ふぁ → fa
      const y = "ゃゅょ".includes(c);
      out = /(sh|ch|j)i$/.test(out) && y ? out.slice(0, -1) + small[c][1] : out.slice(0, -1) + small[c];
      continue;
    }
    const i = kana.indexOf(c);
    const r = i >= 0 ? roma[i] : c === "ー" ? out.slice(-1) : c;
    out += double ? r[0] + r : r;
    double = false;
  }
  return out;
}

/** ローマ字・英語の曲名の候補。取得できない情報源は飛ばす */
async function romajiTitles(title, artist) {
  const found = [kanaToRomaji(title)];
  const itunes = async path => (await (await fetch(`https://itunes.apple.com/${path}`, { headers: { "User-Agent": UA } })).json()).results || [];
  // Apple の同じ曲（同じ ID）を米国ストアで引くと、ローマ字や英語の曲名になることが多い
  try {
    const jp = await itunes(`search?country=JP&lang=ja_jp&media=music&entity=song&limit=5&term=${encodeURIComponent(`${title} ${artist}`)}`);
    const hit = jp.find(t => sameText(t.trackName).startsWith(sameText(title)));
    if (hit) found.push(...(await itunes(`lookup?country=US&lang=en_us&id=${hit.trackId}`)).map(t => t.trackName));
  } catch { /* 次の情報源へ */ }
  // MusicBrainz の作品に登録された別名
  try {
    const q = encodeURIComponent(`work:"${mbEscape(title)}"`);
    const works = (await mbFetch(`${MB_BASE}/work?query=${q}&fmt=json&limit=5`)).json?.works || [];
    works.filter(x => sameText(x.title) === sameText(title))
      .forEach(x => found.push(...(x.aliases || []).map(a => a.name)));
  } catch { /* 次の情報源へ */ }
  // 「- From THE FIRST TAKE」などの付け足しは除く
  return [...new Set(found.filter(isLatin).map(v => v.replace(/\s*(\(.*?\)|\[.*?\]| - .*)$/, "").trim()).filter(Boolean))].slice(0, 4);
}

async function animeTieup(titles) {
  const build = extra => `query($q: String!) { search(search: $q) { songs { data {
    title { romaji native } themes { type sequence anime { slug year ${extra} } } } } } }`;
  const queries = [build("title { romaji native } imagesV2 { facet link }"), build("title { romaji }")];
  const ask = async (query, q) => {
    const res = await fetch("https://graphql.animethemes.moe/", {
      method: "POST", headers: { "Content-Type": "application/json", "User-Agent": UA },
      body: JSON.stringify({ query, variables: { q } })
    });
    const json = await res.json();
    if (!res.ok || json.errors) throw new Error("animethemes_query");
    return json;
  };
  for (const q of titles) {
    const json = await ask(queries[0], q).catch(() => ask(queries[1], q));
    const out = (json.data?.search?.songs?.data || [])
      .filter(s => [s.title?.romaji, s.title?.native].some(x => x && titles.some(t => loose(x) === loose(t))))
      .flatMap(s => (s.themes || []).filter(th => th.anime).map(th => {
        const images = th.anime.imagesV2 || [];
        return {
          category: "アニメ", usage: `${th.type}${th.sequence || ""}`,
          work: th.anime.title?.native || th.anime.title?.romaji || th.anime.slug, year: th.anime.year,
          image: (images.find(x => x.facet === "SMALL_COVER") || images[0])?.link,
          url: `https://animethemes.moe/anime/${encodeURIComponent(th.anime.slug)}`, source: "AnimeThemes"
        };
      }));
    if (out.length) return out.slice(0, 8);
  }
  return [];
}

/** Wikipedia の文を、作品名・分類・使われ方にまとめる。同じ作品の文は 1 件にする */
function wikiItems(sentences, titles) {
  const items = new Map();
  for (const x of sentences) {
    const work = [...x.text.matchAll(/『([^』]{1,60})』/g)].map(m => m[1])
      .find(name => !titles.some(t => sameText(t) === sameText(name))) || "";
    const category = /アニメ/.test(x.text) ? "アニメ" : /ドラマ/.test(x.text) ? "ドラマ" : /映画|劇場版/.test(x.text) ? "映画"
      : /CM|コマーシャル/.test(x.text) ? "CM" : /ゲーム/.test(x.text) ? "ゲーム" : "その他";
    const usage = [["オープニング|OP", "OP"], ["エンディング|ED", "ED"], ["挿入歌", "挿入歌"], ["劇中歌", "劇中歌"],
      ["主題歌|主題曲", "主題歌"], ["CM", "CMソング"], ["テーマ|タイアップ", "テーマ曲"]]
      .find(([words]) => new RegExp(words).test(x.text))?.[1] || "タイアップ";
    const key = `${category}|${work || x.text}|${usage}`;
    if (!items.has(key)) items.set(key, { category, usage, work, url: x.url, page: x.page, source: "Wikipedia", quotes: [] });
    items.get(key).quotes.push(x.text);
  }
  return [...items.values()];
}

/** 作品の日本語版 Wikipedia 記事に画像があれば付ける（1 回の問い合わせでまとめて取得） */
async function addWikiImages(items) {
  const names = [...new Set(items.map(x => x.work).filter(Boolean))].slice(0, 8);
  if (!names.length) return;
  const res = await fetch(`https://ja.wikipedia.org/w/api.php?format=json&action=query&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=200&titles=${encodeURIComponent(names.join("|"))}`,
    { headers: { "User-Agent": UA } });
  const query = (await res.json()).query || {};
  const moved = new Map([...(query.normalized || []), ...(query.redirects || [])].map(r => [r.from, r.to]));
  const images = new Map(Object.values(query.pages || {}).map(p => [p.title, p.thumbnail?.source]));
  items.forEach(x => { if (x.work) x.image = images.get(moved.get(x.work) || x.work); });
}

async function handleTieup(request) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }
  const { title, artist, alt_title, romaji } = body;
  const ok = v => typeof v === "string" && v.length > 0 && v.length <= 200;
  if (!ok(title) || !ok(artist)) return jsonError("missing_params");
  const titles = [...new Set([title, alt_title].filter(ok))];
  // 手入力のローマ字があれば最優先。日本語の曲名は候補を自動で集める
  const latin = ok(romaji) ? [romaji] : titles.every(isLatin) ? [] : await romajiTitles(title, artist);
  const animeTitles = [...new Set([...latin, ...titles])];
  const [wiki, anime] = await Promise.allSettled([wikiTieup(titles, artist), animeTieup(animeTitles)]);
  const fromWiki = wikiItems(wiki.value || [], titles);
  await addWikiImages(fromWiki).catch(() => {});   // 画像が取れなくても文章は返す
  return new Response(JSON.stringify({
    success: true, searched: animeTitles,
    items: [...(anime.value || []), ...fromWiki],
    failed: [wiki.status === "rejected" && "Wikipedia", anime.status === "rejected" && "AnimeThemes"].filter(Boolean)
  }), corsJson());
}

/* ========= 共有ページ（POST /share, /share/create, /share/extend, /share/delete） =========
 * 期限は 90 日。延長は 30 日ずつで、残りは最大 180 日。削除用トークンはハッシュだけ保存する */
const DAY = 86400;
async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function handleShare(request, env, path) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  if (!env.DB) return jsonError("d1_not_bound");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }
  const ok = data => new Response(JSON.stringify({ success: true, ...data }), corsJson());
  const now = Math.floor(Date.now() / 1000);
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, title TEXT NOT NULL, data TEXT NOT NULL, token_hash TEXT NOT NULL, expires INTEGER NOT NULL)").run();
    if (path === "/share/create") {
      const text = (v, max) => typeof v === "string" && v.length <= max;
      const { kind, title, items } = body;
      if (body.agreed !== true) return jsonError("terms_not_agreed");   // 共有ページ利用規約への同意
      if (!["track", "folder", "setlist"].includes(kind) || !text(title, 100) || !title ||
          !Array.isArray(items) || !items.length || items.length > 300) return jsonError("invalid_params");
      // 決めた項目だけを保存する
      const clean = [];
      for (const x of items) {
        if (!x || !text(x.title, 200) || !x.title || !text(x.artist, 200) ||
            (x.time != null && !text(x.time, 10)) || (x.memo != null && !text(x.memo, 200))) return jsonError("invalid_params");
        clean.push({ title: x.title, artist: x.artist, time: x.time || undefined, memo: x.memo || undefined });
      }
      const id = crypto.randomUUID().replace(/-/g, "");
      const token = crypto.randomUUID();
      const expires = now + 90 * DAY;
      await env.DB.prepare("DELETE FROM shares WHERE expires < ?").bind(now).run();
      await env.DB.prepare("INSERT INTO shares (id, title, data, token_hash, expires) VALUES (?, ?, ?, ?, ?)")
        .bind(id, title, JSON.stringify(clean), await sha256(token), expires).run();
      return ok({ id, token, expires });
    }
    if (typeof body.id !== "string" || !/^[0-9a-f]{32}$/.test(body.id)) return jsonError("not_found");
    const row = await env.DB.prepare("SELECT title, data, token_hash, expires FROM shares WHERE id = ?").bind(body.id).first();
    if (!row || row.expires < now) return jsonError("not_found");
    if (path === "/share") return ok({ title: row.title, items: JSON.parse(row.data), expires: row.expires });
    if (typeof body.token !== "string" || await sha256(body.token) !== row.token_hash) return jsonError("forbidden");
    if (path === "/share/delete") {
      await env.DB.prepare("DELETE FROM shares WHERE id = ?").bind(body.id).run();
      return ok({});
    }
    if (path === "/share/extend") {
      const expires = Math.min(row.expires + 30 * DAY, now + 180 * DAY);
      await env.DB.prepare("UPDATE shares SET expires = ? WHERE id = ?").bind(expires, body.id).run();
      return ok({ expires });
    }
    return jsonError("not_found");
  } catch {
    return jsonError("share_failed");
  }
}

async function handleYouTube(request, env) {
  if (request.method !== "POST") {
    return jsonError("method_not_allowed");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("invalid_json");
  }

  const { title, artist, mode } = body;
  if (!title || !artist) {
    return jsonError("missing_params");
  }

  if (!env.YOUTUBE_API_KEY) {
    return jsonError("youtube_key_missing");
  }

  const ytCallAt = Date.now();
  try {
    // mode="lyrics": 歌詞付き（リリックビデオ）を探す。それ以外は公式 MV
    const words = { lyrics: "歌詞", karaoke: "カラオケ", utattemita: "歌ってみた", hiitemita: "弾いてみた" };
    const word = Object.hasOwn(words, mode) ? words[mode] : null;
    // 歌詞付き: 日本語の「歌詞」で検索し、日本語・日本の結果を優先する
    const q = `${artist} ${title} ${word || "official music video"}`;
    const langParams = word ? "relevanceLanguage=ja&regionCode=JP&" : "";
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?` +
      `part=snippet&type=video&maxResults=10&${langParams}` +
      `q=${encodeURIComponent(q)}&` +
      `key=${env.YOUTUBE_API_KEY}`;

    const res = await fetch(searchUrl, { headers: { "User-Agent": UA } });
    const json = await res.json();
    const ytDuration = Date.now() - ytCallAt;

    const debugYt = {
      upstream_call: {
        url: searchUrl.replace(env.YOUTUBE_API_KEY, "***"),
        query: q,
        duration_ms: ytDuration
      },
      upstream_response: {
        http_status: res.status,
        item_count: json.items?.length ?? 0,
        quota_used: 100,
        raw_items: (json.items || []).map(item => ({
          videoId:      item.id?.videoId,
          title:        item.snippet?.title,
          channelTitle: item.snippet?.channelTitle,
          publishedAt:  item.snippet?.publishedAt,
          description:  item.snippet?.description,
          thumbnails:   item.snippet?.thumbnails
        }))
      }
    };

    if (!res.ok || json.error) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "youtube_api_error",
          status: res.status,
          detail: json.error || json,
          _debug: { ...debugYt, upstream_response: { ...debugYt.upstream_response, api_error: json.error } }
        }),
        corsJson()
      );
    }

    if (!json.items || json.items.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: "no_results", _debug: debugYt }),
        corsJson()
      );
    }

    const videos = json.items.map(item => ({
      videoId: item.id?.videoId,
      title: item.snippet?.title,
      channel: item.snippet?.channelTitle,
      thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url,
      publishedAt: item.snippet?.publishedAt
    })).filter(v => v.videoId);

    // 埋め込み可否（videos.list の status.embeddable。クォータ 1）。失敗しても候補は返す（embeddable は未設定＝不明）
    try {
      const vUrl = `https://www.googleapis.com/youtube/v3/videos?part=status&id=${videos.map(v => v.videoId).join(",")}&key=${env.YOUTUBE_API_KEY}`;
      const vr = await fetch(vUrl, { headers: { "User-Agent": UA } });
      const vj = await vr.json();
      if (vr.ok) {
        const known = {};
        (vj.items || []).forEach(it => { known[it.id] = it.status?.embeddable !== false; });
        videos.forEach(v => { if (v.videoId in known) v.embeddable = known[v.videoId]; });
      }
    } catch { /* 無視 */ }

    return new Response(
      JSON.stringify({
        success: true,
        mode: word ? mode : "default",
        videos,
        _debug: { ...debugYt, upstream_response: { ...debugYt.upstream_response, video_ids: videos.map(v => v.videoId) } }
      }),
      corsJson()
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: "youtube_exception",
        detail: error.message,
        _debug: { upstream_call: { duration_ms: Date.now() - ytCallAt }, upstream_response: { error: "internal_error" } }
      }),
      corsJson()
    );
  }
}

/* ========= Wikipedia概要取得 ========= */
async function handleWikipedia(request) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }
  const { artist, wikidata_id } = body;
  if (!artist) return jsonError("missing_params");

  // User-Agent はグローバル定数 UA を使用
  const callAt = Date.now();

  try {
    let wikiTitle = null;
    let language  = "ja";

    // Step1: wikidata_id が分かっていれば Wikidata API でタイトルを解決
    if (wikidata_id) {
      const wdUrl = "https://www.wikidata.org/w/api.php?action=wbgetentities"
        + "&ids=" + encodeURIComponent(wikidata_id)
        + "&props=sitelinks&sitefilter=jawiki%7Cenwiki&format=json&formatversion=2";
      const wdRes  = await fetch(wdUrl, { headers: { "User-Agent": UA, "Accept-Encoding": "gzip", "Accept": "application/json" } });
      const wdJson = await wdRes.json();
      const entity = wdJson.entities?.[wikidata_id];
      if (entity?.sitelinks?.jawiki)      { wikiTitle = entity.sitelinks.jawiki.title; language = "ja"; }
      else if (entity?.sitelinks?.enwiki) { wikiTitle = entity.sitelinks.enwiki.title; language = "en"; }
    }

    // Step2: 解決できなければ artist 名で Wikipedia 検索（ja → en フォールバック）
    if (!wikiTitle) {
      const jaUrl = "https://ja.wikipedia.org/w/api.php?action=query&list=search"
        + "&srsearch=" + encodeURIComponent(artist) + "&format=json&formatversion=2&srlimit=1";
      const jaRes  = await fetch(jaUrl, { headers: { "User-Agent": UA, "Accept-Encoding": "gzip", "Accept": "application/json" } });
      const jaJson = await jaRes.json();
      const jaHit  = jaJson.query?.search?.[0];
      if (jaHit) {
        wikiTitle = jaHit.title; language = "ja";
      } else {
        const enUrl = "https://en.wikipedia.org/w/api.php?action=query&list=search"
          + "&srsearch=" + encodeURIComponent(artist) + "&format=json&formatversion=2&srlimit=1";
        const enRes  = await fetch(enUrl, { headers: { "User-Agent": UA, "Accept-Encoding": "gzip", "Accept": "application/json" } });
        const enJson = await enRes.json();
        const enHit  = enJson.query?.search?.[0];
        if (enHit) { wikiTitle = enHit.title; language = "en"; }
      }
    }

    if (!wikiTitle) {
      return new Response(JSON.stringify({ success: false, error: "not_found",
        _debug: { upstream_call: { wikidata_id, artist, duration_ms: Date.now() - callAt } } }), corsJson());
    }

    // Step3: Wikipedia REST API でサマリー取得
    const summaryUrl = "https://" + language + ".wikipedia.org/api/rest_v1/page/summary/"
      + encodeURIComponent(wikiTitle.replace(/ /g, "_"));
    const sumRes  = await fetch(summaryUrl, { headers: { "User-Agent": UA, "Accept-Encoding": "gzip", "Accept": "application/json" } });
    const sumJson = await sumRes.json();

    if (!sumJson.extract) {
      return new Response(JSON.stringify({ success: false, error: "no_summary",
        _debug: { upstream_call: { wikidata_id, artist, wiki_title: wikiTitle, duration_ms: Date.now() - callAt } } }), corsJson());
    }

    return new Response(JSON.stringify({
      success: true,
      title:     sumJson.title,
      summary:   sumJson.extract,
      url:       sumJson.content_urls?.desktop?.page || null,
      language,
      thumbnail: sumJson.thumbnail?.source || null,
      _debug: {
        upstream_call:    { wikidata_id, artist, wiki_title: wikiTitle, language, duration_ms: Date.now() - callAt },
        upstream_response: {
          http_status:   sumRes.status,
          extract_length: sumJson.extract?.length ?? 0,
          raw_title:     sumJson.title,
          raw_displaytitle: sumJson.displaytitle,
          raw_description: sumJson.description,
          raw_extract:   sumJson.extract,
          raw_thumbnail: sumJson.thumbnail,
          content_urls:  sumJson.content_urls
        }
      }
    }), corsJson());

  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: "wikipedia_error",
      _debug: { upstream_call: { wikidata_id, artist, duration_ms: Date.now() - callAt },
                upstream_response: { error: "internal_error" } } }), corsJson());
  }
}


/* ========= D1 (Cloudflare SQLite) ヘルパー ========= */

/** テーブル初期化済みフラグ（isolate ごとに1回だけ実行して、D1 への書き込みを減らす） */
let _d1Ready = false;

/**
 * テーブルとインデックスを初回のみ作成する（IF NOT EXISTS で冪等）。
 * D1 は env.DB バインディング経由で使用する。
 *
 * テーブル: music_history
 *   id            INTEGER PRIMARY KEY AUTOINCREMENT
 *   user_id       TEXT    匿名 UUID（localStorage に保存・端末ごと発行）
 *   title         TEXT    曲名
 *   artist        TEXT    アーティスト名
 *   album         TEXT    アルバム名
 *   genre         TEXT    ジャンル
 *   isrc          TEXT    ISRC
 *   confidence    INTEGER 認識信頼度（0–100）
 *   recognized_at TEXT    ISO 8601 日時文字列
 */
async function d1Init(env) {
  if (_d1Ready) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS music_history (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, album TEXT DEFAULT '', genre TEXT DEFAULT '', isrc TEXT DEFAULT '', confidence INTEGER DEFAULT 0, recognized_at TEXT DEFAULT (datetime('now')))`
  ).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_mh_user ON music_history(user_id)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_mh_time ON music_history(recognized_at)`).run();
  // マイグレーション: 既存テーブルに列がなければ追加（ALTER TABLE は冪等でないため try/catch）
  for (const col of ["album TEXT DEFAULT ''", "genre TEXT DEFAULT ''", "isrc TEXT DEFAULT ''"]) {
    try { await env.DB.prepare(`ALTER TABLE music_history ADD COLUMN ${col}`).run(); } catch {}
  }
  _d1Ready = true;
}

/* ========= POST /cloud/sync ========= */
/**
 * 認識した楽曲を D1 の music_history テーブルに保存する。
 * body: { user_id, title, artist, album?, genre?, isrc?, confidence, recognized_at }
 */
async function handleCloudSync(request, env) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  if (!env.DB) return jsonError("d1_not_bound");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }

  const { user_id, title, artist, confidence, recognized_at, album, genre, isrc } = body;
  if (!user_id || !title || !artist) return jsonError("missing_params");

  // 型と長さを確認し、想定外の大きなデータを保存しない
  const short = v => v == null || (typeof v === "string" && v.length <= 300);
  if (typeof user_id !== "string" || !/^[0-9a-f-]{36}$/i.test(user_id) ||
      ![title, artist, album, genre, isrc, recognized_at].every(short) ||
      (confidence != null && !(Number(confidence) >= 0 && Number(confidence) <= 100))) return jsonError("invalid_params");

  try {
    await d1Init(env);
    const result = await env.DB.prepare(
      `INSERT INTO music_history (user_id, title, artist, album, genre, isrc, confidence, recognized_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`
    ).bind(
      user_id, title, artist,
      album ?? "", genre ?? "", isrc ?? "",
      confidence ?? 0,
      recognized_at ?? new Date().toISOString()
    ).first();
    return new Response(
      JSON.stringify({ success: true, id: result?.id }),
      corsJson()
    );
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: "d1_insert_failed" }), corsJson());
  }
}

/* ========= POST /cloud/history ========= */
/* POST /cloud/delete { user_id }: その同期 ID の履歴をすべて削除する */
async function handleCloudDelete(request, env) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  if (!env.DB) return jsonError("d1_not_bound");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }
  const id = body?.user_id;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return jsonError("invalid_user_id");
  try {
    await d1Init(env);
    const result = await env.DB.prepare("DELETE FROM music_history WHERE user_id = ?").bind(id).run();
    return new Response(JSON.stringify({ success: true, deleted: result.meta?.changes ?? 0 }), corsJson());
  } catch {
    return jsonError("d1_delete_failed");
  }
}

/**
 * 指定 user_id の認識履歴を D1 から取得する（別端末での復元用）。
 * body: { user_id, limit? }   limit は 1〜500（既定 200）
 */
async function handleCloudHistory(request, env) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  if (!env.DB) return jsonError("d1_not_bound");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }

  const { user_id, limit = 200 } = body;
  if (!user_id) return jsonError("missing_params");

  try {
    await d1Init(env);
    const safeLimit = Math.min(Math.max(Math.floor(Number(limit)) || 200, 1), 500);
    const result = await env.DB.prepare(
      `SELECT id, title, artist, confidence, recognized_at
       FROM music_history
       WHERE user_id = ?
       ORDER BY recognized_at DESC
       LIMIT ?`
    ).bind(user_id, safeLimit).all();
    return new Response(
      JSON.stringify({ success: true, items: result.results }),
      corsJson()
    );
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: "internal_error" }), corsJson());
  }
}

/* ========= GET /cloud/ranking ========= */
/* ========= POST /cloud/ranking/user ========= */
/**
 * 指定 user_id の認識回数 TOP10 を返す。
 * body: { user_id }
 */
async function handleCloudUserRanking(request, env) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  if (!env.DB) return jsonError("d1_not_bound");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }

  const { user_id } = body;
  if (!user_id) return jsonError("missing_params");

  try {
    await d1Init(env);
    const result = await env.DB.prepare(
      `SELECT title, artist, COUNT(*) AS count
       FROM music_history
       WHERE user_id = ?
       GROUP BY title, artist
       ORDER BY count DESC
       LIMIT 10`
    ).bind(user_id).all();
    return new Response(
      JSON.stringify({ success: true, ranking: result.results }),
      corsJson()
    );
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: "internal_error" }), corsJson());
  }
}

/* ========= Spotify プレイリスト連携 ========= */

// Spotify Client Credentials トークンのモジュールスコープキャッシュ
// Cloudflare Workers は同一 isolate 内で変数を再利用するため有効
let _spotifyTokenCache = null; // { token: string, expiresAt: number }

/**
 * Spotify Client Credentials フローでアクセストークンを取得する。
 * 有効期限内はキャッシュを返しトークンエンドポイントへのリクエストを削減する。
 * 必要な環境変数: SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET
 */
async function getSpotifyClientToken(env) {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return null;
  // キャッシュが有効なら再利用（60秒前に期限切れ扱い）
  if (_spotifyTokenCache && Date.now() < _spotifyTokenCache.expiresAt) {
    return _spotifyTokenCache.token;
  }
  const creds = btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`);
  const res   = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Authorization": `Basic ${creds}`, "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
    body:   "grant_type=client_credentials",
  });
  const json = await res.json();
  if (!json.access_token) return null;
  _spotifyTokenCache = { token: json.access_token, expiresAt: Date.now() + (json.expires_in - 60) * 1000 };
  return json.access_token;
}

/**
 * Spotify Web API で楽曲情報を取得する。
 * POST /spotify
 * body: { title, artist, track_id? }
 *   - track_id があれば GET /v1/tracks/{id} で直接取得
 *   - なければ GET /v1/search で artist+title 検索して先頭を返す
 * レスポンス: { success, track: { id, name, duration_ms, preview_url, popularity, album, external_urls, artists } }
 * 必要な環境変数: SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET
 */
async function handleSpotifyTrack(request, env) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return jsonError("spotify_not_configured");

  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }

  const { title, artist, track_id } = body;
  if (!title || !artist) return jsonError("missing_params");

  const t0 = Date.now();
  try {
    const token = await getSpotifyClientToken(env);
    if (!token) return jsonError("spotify_token_failed");

    const headers = { "Authorization": `Bearer ${token}`, "User-Agent": UA, "Accept-Encoding": "gzip" };
    let track;

    if (track_id) {
      // 直接取得
      const res  = await fetch(`https://api.spotify.com/v1/tracks/${encodeURIComponent(track_id)}`, { headers });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
      track = json;
    } else {
      // テキスト検索
      const q   = encodeURIComponent(`track:${title} artist:${artist}`);
      const res = await fetch(`https://api.spotify.com/v1/search?q=${q}&type=track&limit=1`, { headers });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
      track = json?.tracks?.items?.[0] || null;
    }

    if (!track) {
      return new Response(
        JSON.stringify({ success: false, error: "track_not_found",
          _debug: { duration_ms: Date.now() - t0 } }),
        corsJson()
      );
    }

    return new Response(JSON.stringify({
      success: true,
      _debug: {
        upstream_call:     { track_id: track_id || null, query: track_id ? null : `${title} ${artist}`, duration_ms: Date.now() - t0 },
        upstream_response: { id: track.id, name: track.name, popularity: track.popularity, has_preview: !!track.preview_url }
      },
      track: {
        id:           track.id,
        name:         track.name,
        duration_ms:  track.duration_ms,
        preview_url:  track.preview_url,
        popularity:   track.popularity,
        external_urls: track.external_urls,
        artists:      track.artists?.map(a => ({ id: a.id, name: a.name })),
        album: track.album ? {
          id:           track.album.id,
          name:         track.album.name,
          release_date: track.album.release_date,
          images:       track.album.images
        } : null
      }
    }), corsJson());

  } catch (err) {
    return new Response(JSON.stringify({
      success: false, error: "spotify_error",
      _debug: { duration_ms: Date.now() - t0, message: err.message }
    }), corsJson());
  }
}

/**
 * Spotify API を呼び、JSON として安全に読む（非 JSON の応答でも例外にしない）。
 * @returns {{ ok:boolean, status:number, json:any, message:string }}
 */
async function spotifyCall(url, init) {
  // Spotify への呼び出しにも共通の UA を付ける
  const res  = await fetch(url, { ...init, headers: { ...init?.headers, "User-Agent": UA } });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* 非 JSON */ }
  const message = json?.error?.message || json?.error_description || (typeof json?.error === "string" ? json.error : "") || (json ? "" : text.slice(0, 120));
  return { ok: res.ok, status: res.status, json, message };
}

/**
 * Spotify の 401/403 を原因別に分類する。
 *   401                                 → needs_reauth（トークン失効）
 *   403 + "scope"                       → needs_reauth（権限不足。再ログインで直る）
 *   403 + "premium"                     → spotify_premium_required（開発モードは、アプリ所有者の Premium が必要）
 *   403 + "not registered" / dashboard  → spotify_user_not_registered（開発モードは、ユーザー管理に登録したアカウントのみ）
 *   その他の 403                        → spotify_forbidden
 */
function classifySpotifyAuthError(r) {
  if (!r) return null;
  const m = String(r.message || "").toLowerCase();
  if (r.status === 401) return "needs_reauth";
  if (r.status === 403) {
    if (/scope/.test(m)) return "needs_reauth";
    if (/premium/.test(m)) return "spotify_premium_required";
    if (/not registered|dashboard|user may not/.test(m)) return "spotify_user_not_registered";
    return "spotify_forbidden";
  }
  return null;
}

/** Spotify のエラー応答を { success:false, error, stage, status, detail } に変換する */
function spotifyFail(code, r) {
  return new Response(JSON.stringify({
    success: false,
    error: classifySpotifyAuthError(r) || code,
    stage: code,
    status: r?.status ?? null,
    detail: r?.message || ""
  }), corsJson());
}

const SPOTIFY_PLAYLIST_NAME = "Trackora";

/**
 * 「Trackora」プレイリストの ID を解決する。
 *   1. クライアントが保存している playlist_id（自分のものなら採用）
 *   2. 自分のプレイリスト一覧（GET /me/playlists。最大 5 ページ）から名前で検索
 * @returns {Promise<{id:string|null, playlist:object|null, fail:object|null}>}
 */
async function findTrackoraPlaylist(headers, knownId) {
  if (knownId) {
    const r = await spotifyCall(`https://api.spotify.com/v1/playlists/${encodeURIComponent(knownId)}`, { headers });
    if (r.ok && r.json?.id) return { id: r.json.id, playlist: r.json, fail: null };
    // 保存済み ID が使えなければ（削除済みなど）一覧検索へフォールバック
  }
  let url = "https://api.spotify.com/v1/me/playlists?limit=50";
  for (let page = 0; page < 5 && url; page++) {
    const r = await spotifyCall(url, { headers });
    if (!r.ok) return { id: null, playlist: null, fail: r };
    const hit = (r.json?.items || []).find(p => p?.name === SPOTIFY_PLAYLIST_NAME);
    if (hit) return { id: hit.id, playlist: hit, fail: null };
    url = r.json?.next || null;
  }
  return { id: null, playlist: null, fail: null };
}

/**
 * Spotify の oEmbed を中継する（ブラウザから直接呼べない場合のフォールバック）。
 * POST /spotify/oembed
 * body: { url }   url は https://open.spotify.com/ の曲・アルバムなどの URL のみ許可
 * oEmbed は公開エンドポイントで、API キーも Premium も要らない。
 */
async function handleSpotifyOEmbed(request) {
  if (request.method !== "POST") return jsonError("method_not_allowed");
  let body;
  try { body = await request.json(); } catch { return jsonError("invalid_json"); }
  const target = String(body?.url || "");
  if (!/^https:\/\/open\.spotify\.com\/(track|album|playlist|episode)\/[A-Za-z0-9]+(\?.*)?$/.test(target)) {
    return jsonError("invalid_url");
  }
  const res  = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(target)}`, { headers: { "User-Agent": UA } });
  if (!res.ok) return new Response(JSON.stringify({ success: false, error: `oembed_http_${res.status}` }), corsJson());
  const j = await res.json();
  return new Response(JSON.stringify({
    success: true,
    oembed: { title: j.title, thumbnail_url: j.thumbnail_url, thumbnail_width: j.thumbnail_width, thumbnail_height: j.thumbnail_height }
  }), corsJson());
}

/**
 * エラーレスポンスを返すヘルパー。
 * @param {string} code - エラーコード文字列
 */
function jsonError(code) {
  return new Response(
    JSON.stringify({ success: false, error: code }),
    corsJson()
  );
}

function corsJson() {
  return {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*"
    }
  };
}
