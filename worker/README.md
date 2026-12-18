# Trackora Worker（Cloudflare Workers）

Trackora の API プロキシです。ACRCloud・MusicBrainz・iTunes・YouTube・Wikipedia・Spotify への
リクエストを中継し、API キーをブラウザに出さないようにしています。クラウド同期とランキングは Cloudflare D1 に保存します。

- ファイル: [`worker.js`](worker.js)（単一ファイル・ES モジュール・外部依存なし）
- デプロイ先: Cloudflare Workers（無料プラン）。設定はすべて **Cloudflare ダッシュボード**で行います（`wrangler` 設定ファイルは使いません）

## 初回デプロイ

1. Cloudflare ダッシュボード → **Workers & Pages** → 「アプリケーションを作成」→ **Worker を作成**（名前は任意。現在の本番は `acrcloud`）
2. 作成後、「コードを編集」を開き、`worker.js` の**全文**を貼り付けて **Deploy**
3. **設定 → 変数とシークレット** に、次を追加します（**シークレット**として暗号化を推奨）

   | 変数名 | 用途 |
   |---|---|
   | `ACR_ACCESS_KEY` | ACRCloud アクセスキー |
   | `ACR_ACCESS_SECRET` | ACRCloud 署名用シークレット |
   | `YOUTUBE_API_KEY` | YouTube Data API v3 キー |
   | `SPOTIFY_CLIENT_ID` | Spotify クライアント ID |
   | `SPOTIFY_CLIENT_SECRET` | Spotify クライアントシークレット |

   `ACR_HOST` は現在のコードでは使われません（`identify-ap-southeast-1.acrcloud.com` 固定）。

4. **D1** → 「データベースを作成」で `music-history` を作成し、Worker の **設定 → バインディング** → 「追加」→ D1 データベースで、変数名 `DB` に紐づけます。テーブルは初回アクセス時に自動で作成されます
5. Worker の URL（`https://<名前>.<サブドメイン>.workers.dev/`）を、フロントの `main.js` 冒頭の `WORKER_URL` に設定します

## 更新手順

1. このリポジトリの `worker/worker.js` を更新（`main` に push）
2. ダッシュボード → 対象 Worker → 「コードを編集」→ 全文を貼り替えて **Deploy**
3. `worker.js` 先頭の `WORKER_VERSION` を、フロントの `APP_VERSION`（`main.js`）と揃えます

> Cloudflare に反映されるのは、ダッシュボードで Deploy したときだけです。GitHub に push しただけでは、本番の Worker は変わりません。

## v3.8.0 への更新（Spotify の仕様変更に対応）

Spotify Web API の 2026年2月の変更（プレイリスト作成は `POST /me/playlists`、曲の追加・取得は `/playlists/{id}/items`）に対応しました。
**Worker を貼り替えて Deploy するまで、プレイリスト追加は直りません。**

1. `worker.js` の全文を貼り替えて Deploy
2. サイトで Spotify に**もう一度ログイン**します（認可スコープに `playlist-read-private` を追加したため、再ログインが必要です）。
   Spotify Developer Dashboard 側の設定変更は不要です
3. YouTube の「歌詞付きで探す」（`mode: "lyrics"`）も、この更新後に有効になります

## v3.8.2 への更新

- **MusicBrainz** を「検索 → ID で詳細取得」の 2 段階に変更（検索 API は `inc` を無視するため、関係情報・評価などが取れていませんでした）。24 時間キャッシュと、503/429 の再試行付き
- **Spotify の 403 を原因別に分類**（`needs_reauth` / `spotify_premium_required` / `spotify_user_not_registered` / `spotify_forbidden`）。画面に Spotify の詳細を表示します
- iTunes 検索に `country=JP` を追加

`worker.js` の全文を貼り替えて Deploy してください（前回と同じ手順）。

## v3.9.0 への更新

- `POST /spotify/oembed` を追加（Spotify の oEmbed を中継。API キー・Premium 不要）。フロントは、ブラウザから直接取得できない場合のフォールバックに使います
- Spotify Web API のエンドポイント（`/spotify`・`/spotify/playlist*`）は残していますが、2026年2月の変更で**アプリ所有者が Premium でないと 403** になるため、フロントは既定で使いません（`main.js` の `SPOTIFY_API_ENABLED`）

`worker.js` の全文を貼り替えて Deploy してください。

## 動作確認

```bash
# ランキング（D1 とつながっていれば JSON が返る）
curl "https://<your-worker>.workers.dev/cloud/ranking?period=all"
```

エラーは HTTP 200 + `{ "success": false, "error": "<code>" }` で返します（例: `d1_not_bound` は D1 のバインディング未設定）。

## エンドポイント

ルーティングと入出力は `worker.js` 先頭のコメント、および [`openapi.json`](../openapi.json) を参照してください。

## 注意

- 全エンドポイントが `Access-Control-Allow-Origin: *` です。API キーは Worker 側にあるため漏れませんが、第三者もこの Worker を呼べます。負荷が気になる場合は、Cloudflare のダッシュボードでレート制限（WAF → レート制限ルール）を設定してください
- `User-Agent` は MusicBrainz・Wikipedia のポリシーに従い、連絡先 URL を含めています。リポジトリは公開なので、メールアドレスは載せていません
