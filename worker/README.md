# Trackora Worker（Cloudflare Workers）

Trackora の API プロキシです。ACRCloud・MusicBrainz・iTunes・YouTube・Wikipedia・Spotify への
リクエストを中継し、API キーをブラウザに出さないようにしています。クラウド同期とランキングは Cloudflare D1 に保存します。 

- ファイル: [`worker.js`](worker.js)（単一ファイル・ES モジュール・外部依存なし）／設定: [`wrangler.jsonc`](wrangler.jsonc)
- デプロイ先: Cloudflare Workers（無料プラン）
- **`main` ブランチに push すると、Cloudflare が自動でデプロイします**（Workers Builds。下記の接続が必要）

## GitHub 連携の自動デプロイ（Workers Builds）

Cloudflare ダッシュボードだけで設定できます（GitHub のトークンやシークレットは不要）。

1. Cloudflare ダッシュボード → **Workers & Pages** → 対象の Worker（現在の本番は `acrcloud`）→ **設定** → **ビルド**
2. **Git リポジトリを接続** → GitHub の `Sakaaga/musicrecognizer-RT2231-var` を選び、ブランチは `main`
3. 次のように設定して保存します

   | 項目 | 値 |
   |---|---|
   | ルートディレクトリ | `worker` |
   | ビルドコマンド | （空欄） |
   | デプロイコマンド | `npx wrangler deploy`（既定） |
   | ビルドの監視パス（任意） | `worker/*`（フロントだけの変更で Worker を再デプロイしないため） |

4. 保存後、最初のビルドを実行し、ビルドのログで成功を確認します
5. 初回は、次を確認してください
   - 設定 → 変数とシークレット: 環境変数・シークレットが残っている
   - 設定 → バインディング: `DB`（D1: `acrcloud-db`）がある
   - `https://<your-worker>.workers.dev/cloud/ranking?period=all` が JSON を返す

### 設定の考え方

- [`wrangler.jsonc`](wrangler.jsonc) が Worker の**設定の正**です。Worker 名（`acrcloud`）は、ダッシュボードの Worker 名と一致させます
- **Secrets**（暗号化）は、デプロイしても消えません。**Variables**（平文）は `keep_vars: true` で消えないようにしています
- **バインディング**（D1・KV など）は、`wrangler.jsonc` に書いたものが反映されます。足すときは、ダッシュボードではなく `wrangler.jsonc` に追記してください
- 接続後は、ダッシュボードの「コードを編集」で直接書き換えても、次のデプロイで上書きされます。コードは GitHub で直してください

## 環境変数（Variables / Secrets）

ダッシュボード → 設定 → 変数とシークレット で設定します（**シークレット**として暗号化を推奨）。

| 変数名 | 用途 |
|---|---|
| `ACR_ACCESS_KEY` | ACRCloud アクセスキー |
| `ACR_ACCESS_SECRET` | ACRCloud 署名用シークレット |
| `YOUTUBE_API_KEY` | YouTube Data API v3 キー |
| `SPOTIFY_CLIENT_ID` | Spotify クライアント ID（Spotify Web API を使う場合のみ。既定のフロントは使いません） |
| `SPOTIFY_CLIENT_SECRET` | Spotify クライアントシークレット（同上） |

`ACR_HOST` は現在のコードでは使われません（`identify-ap-southeast-1.acrcloud.com` 固定）。

## D1（クラウド同期・ランキング）

- 本番は D1 データベース `acrcloud-db`（変数名 `DB`）です。テーブルは初回アクセス時に自動で作成されます
- 別のデータベースを使う場合は、`wrangler.jsonc` の `database_name` と `database_id` を書き換えます（ID はダッシュボードの D1 の画面で確認）

## 手動でデプロイする場合（フォールバック）

自動デプロイを使わない場合は、ダッシュボード → 対象 Worker → 「コードを編集」に `worker.js` の全文を貼り付けて **Deploy** します。バインディング（`DB`）と環境変数は、ダッシュボードで設定してください。
`worker.js` 先頭の `WORKER_VERSION` を、フロントの `APP_VERSION`（`main.js`）と揃えます。

## 動作確認

```bash
# ランキング（D1 とつながっていれば JSON が返る）
curl "https://<your-worker>.workers.dev/cloud/ranking?period=all"
```

エラーは HTTP 200 + `{ "success": false, "error": "<code>" }` で返します（例: `d1_not_bound` は D1 のバインディング未設定）。

## 変更履歴（更新時の注意）

- v3.10.0: YouTube の候補を 10 件に。歌詞付き検索（`mode: "lyrics"`）は日本語の「歌詞」で検索し、`relevanceLanguage=ja` / `regionCode=JP` で日本語の結果を優先。`videos.list` で埋め込み可否（`embeddable`）を返す
- v3.9.0: `POST /spotify/oembed` を追加（Spotify の oEmbed を中継。API キー・Premium 不要）。Spotify Web API のエンドポイントは、アプリ所有者が Premium でないと 403 になるため、フロントは既定で使いません（`main.js` の `SPOTIFY_API_ENABLED`）
- v3.8.2: MusicBrainz を「検索 → ID で詳細取得」の 2 段階に変更（24 時間キャッシュ・503/429 の再試行）。Spotify の 403 を原因別に分類。iTunes 検索に `country=JP`
- v3.8.0: Spotify Web API の 2026年2月の変更に対応。全体を try/catch で包み、例外でも CORS 付きの JSON を返す。YouTube の歌詞付き検索（`mode: "lyrics"`）

## エンドポイント

ルーティングと入出力は `worker.js` 先頭のコメント、および [`openapi.json`](../openapi.json) を参照してください。

## 注意

- 全エンドポイントが `Access-Control-Allow-Origin: *` です。API キーは Worker 側にあるため漏れませんが、第三者もこの Worker を呼べます。負荷が気になる場合は、Cloudflare のダッシュボードでレート制限（WAF → レート制限ルール）を設定してください
- `User-Agent` は MusicBrainz・Wikipedia のポリシーに従い、連絡先 URL を含めています。リポジトリは公開なので、メールアドレスは載せていません
