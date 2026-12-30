# 🎵 Trackora `v4.5.1`

ブラウザだけで完結する楽曲識別 Web アプリ。  
Vercel（フロントエンド）+ Cloudflare Workers（API プロキシ）+ Cloudflare D1（クラウド同期）で動作します。 

---

## 概要

音声・動画ファイルをアップロードするか、マイクで録音するだけで、楽曲を自動識別します。識別後は MusicBrainz による詳細メタデータ取得、YouTube 動画の埋め込み再生、Apple Music / Spotify プレビュー、履歴統計ダッシュボードまで一気通貫で行います。すべての処理は Cloudflare 無料プランの範囲内で動作します。

一応 HTML・JS・CSS をダウンロードして、そのままローカルで実行すれば私の API キーを使ってテストすることができます。ただし無料アカウントなので考えて使ってください。私も日常的に使っているので API を切られると悲しみます。推奨は自前の環境を構築することです。

---

## 目次

1. [ファイル構成](#ファイル構成)
2. [動作環境](#動作環境)
3. [セットアップ](#セットアップ)
4. [機能一覧](#機能一覧)
   - [音声入力](#音声入力)
   - [音声前処理パイプライン](#音声前処理パイプライン)
   - [楽曲認識（ACRCloud）](#楽曲認識acrcloud)
   - [複数候補の表示・選択](#複数候補の表示選択)
   - [信頼度スコア表示](#信頼度スコア表示)
   - [ISRC / UPC 表示](#isrc--upc-表示)
   - [クリップボードコピー](#クリップボードコピー)
   - [ストリーミングリンク](#ストリーミングリンク)
   - [プレビューセクション](#プレビューセクション)
   - [シェアカード生成](#シェアカード生成)
   - [MusicBrainz 詳細情報](#musicbrainz-詳細情報)
   - [Wikipedia アーティスト概要](#wikipedia-アーティスト概要)
   - [ユーザー向けエラー通知](#ユーザー向けエラー通知)
   - [アルバムアート操作](#アルバムアート操作)
   - [YouTube 埋め込み再生](#youtube-埋め込み再生)
   - [認識履歴](#認識履歴)
   - [お気に入り・詳細フィルター・エクスポート](#お気に入り詳細フィルターエクスポート)
   - [クラウド同期・ランキング](#クラウド同期ランキング)
   - [履歴統計ダッシュボード](#履歴統計ダッシュボード)
   - [曲情報の比較](#曲情報の比較)
   - [Spotify の扱い（API を使わない方式）](#spotify-の扱いapi-を使わない方式)
   - [PWA・オフライン対応](#pwaオフライン対応)
   - [ダークモード](#ダークモード)
   - [キーボードショートカット](#キーボードショートカット)
   - [デバッグログパネル](#デバッグログパネル)
5. [Worker エンドポイント仕様](#worker-エンドポイント仕様)
6. [カスタムドメイン](#カスタムドメイン)
7. [同意管理（CookieYes）](#同意管理cookieyes)
8. [Zaraz 連携](#zaraz-連携cookieyes--cloudflare-zaraz)
9. [クッキーポリシー](#クッキーポリシー)
10. [AI エージェント対応](#ai-エージェント対応ard--webmcp--dns-aid)
11. [環境変数](#環境変数)
12. [D1 セットアップ](#d1-セットアップクラウド同期ランキング機能)
13. [アーキテクチャ](#アーキテクチャ)
14. [バージョン履歴](#バージョン履歴)
15. [ライセンス](#ライセンス)

---

## ファイル構成

```text
├── index.html            ページ本体（HTML 構造）
├── cookie-policy.html    クッキーポリシー（日本語 / English）
├── style.css             全スタイル（ダーク / ライトモード対応）
├── main.js               フロントエンドロジック全体
├── sw.js                 Service Worker（オフライン対応・ネットワーク優先）
├── spotify-callback.html Spotify OAuth コールバック
├── middleware.js         Vercel Edge Middleware（Markdown for Agents）
├── vercel.json           ヘッダー・rewrite 設定
├── manifest.json         PWA マニフェスト
├── openapi.json          Worker API の OpenAPI 仕様
├── robots.txt / sitemap.xml
├── .well-known/          api-catalog / ai-catalog.json（ARD）/ mcp/server-card.json / agent-skills/index.json
├── .github/              Dependabot（GitHub Actions の自動更新）
├── worker/               Cloudflare Worker（API プロキシ）
│   ├── worker.js         Worker 本体（main への push で自動デプロイ。手動なら全文を貼り付けて Deploy）
│   ├── wrangler.jsonc    Workers Builds 用の設定（Worker 名・D1 バインディング）
│   └── README.md         自動デプロイの接続手順・設定の考え方
├── SECURITY.md           脆弱性の報告方法
└── .vercelignore         Vercel の配信対象から worker/ と .github/ を除外
```

---

## 動作環境

- モダンブラウザ（Chrome / Firefox / Safari / Edge 等 最新版）
- Cloudflare 無料プラン（Workers・D1）と Vercel（静的ホスティング）
- Web Audio API 対応デバイス（録音機能を使う場合）

---

## セットアップ

### 1. Cloudflare Worker をデプロイ

1. Cloudflare ダッシュボード → **Workers & Pages** → 「アプリケーションを作成」→ Worker を作成（名前は `worker/wrangler.jsonc` の `name` と合わせる）
2. **設定 → 変数とシークレット** に環境変数を追加 → [環境変数](#環境変数) 参照
3. **設定 → ビルド** で GitHub リポジトリを接続（ルートディレクトリは `worker`）。以後、`main` への push で自動デプロイされます → 手順は [`worker/README.md`](worker/README.md)
4. D1 は `worker/wrangler.jsonc` の `d1_databases` で宣言します（[D1 セットアップ](#d1-セットアップクラウド同期ランキング機能) 参照）。手動でデプロイする場合は、`worker/worker.js` の全文をコードエディタに貼り付け、ダッシュボードで D1 をバインドします

詳しい手順と更新方法は [`worker/README.md`](worker/README.md) を参照してください。

### 2. Vercel にフロントエンドをデプロイ

1. このリポジトリを Vercel にインポート（Framework Preset: Other、ビルドコマンドなし）
2. `main` ブランチへの push で自動デプロイされます

### 3. Worker URL を設定

`main.js` 冒頭の `WORKER_URL` を Worker の URL に変更します。

```js
const WORKER_URL = "https://your-worker.your-subdomain.workers.dev/";
```

---

## 機能一覧

### 音声入力

ファイル入力とマイク録音の 2 系統に対応します。

#### ファイル入力

- ドロップゾーン（`<label id="dropZone">`）がドラッグ＆ドロップとクリック選択を兼用
- クリックで `<input type="file">` ダイアログを開く（`for="fileInput"` 連携）
- ドロップ時は `DataTransfer → input.files` を同期
- 選択後、ファイル名とサイズ（MB）をアニメーション付きカードで表示
- 対応形式：`audio/*`・`video/*`（ブラウザが Web Audio API でデコードできる全形式）

#### マイク録音

- 接続中のマイクデバイスを自動列挙（`enumerateMicrophones()`）してドロップダウンに表示
- 録音時間を 3 / 5 / 8 / 10 秒から選択
- 録音中はリアルタイム**波形ビジュアライザー**が周波数バーを描画し、プログレスバーで残り時間を表示
- 録音後 `<audio>` タグでプレビュー再生が可能
- 「この録音を判定」ボタンで同一の前処理パイプラインへ投入

---

### 音声前処理パイプライン

`preprocessAudio(file)` が送信前に自動実行します。

```text
入力ファイル
  │
  ├─ 500 KB 未満の WAV/MP3 ─→ そのまま送信（前処理スキップ）
  │
  ▼
① ファイル種別チェック（audio/* / video/* 以外はエラー）
② 極小ファイルチェック（2,000 bytes 未満はエラー）
③ AudioContext でデコード（失敗時は生ファイルをフォールバック送信）
④ 先頭 10 秒にトリミング（TRIM_SEC = 10）
⑤ 複数チャンネルをモノラルにミックスダウン（各チャンネルの平均）
⑥ 16,000 Hz にダウンサンプル（線形補間 downsample()）
⑦ 16-bit PCM WAV にエンコード（encodeWAV()）
⑧ 900 KB 超の場合はエラー
  │
  ▼
Worker へ FormData POST
```

各ステップの結果はデバッグログに詳細出力されます（ファイルサイズ・サンプルレート・圧縮率・所要時間など）。

---

### 楽曲認識（ACRCloud）

`send()` → `preprocessAudio()` → Worker POST → `showResult()` の流れで動作します。

**Worker 側（`worker.js` メイン処理）：**

1. FormData からバイナリ音声を取得
2. `env.ACR_ACCESS_KEY` / `env.ACR_ACCESS_SECRET` で HMAC-SHA1 署名を生成（Web Crypto API）
3. ACRCloud `/v1/identify` へ POST
4. `_debug` フィールド付きでレスポンスを返却

**フロント側：**

- `status.code !== 0` → エラーカード表示
- 成功 → `json.acr.metadata.music`（候補リスト）を `showResult()` に渡す

---

### 複数候補の表示・選択

ACRCloud は最大 5 件の候補を返します。それぞれをカード形式で表示し、任意に切り替え可能です。

**関数：`showResult()` / `renderCandidateCard()` / `activateCandidate()`**

- 最有力候補（index 0）は展開状態で表示
- 2 件目以降は「▶ 詳細を見る」で折りたたみ展開
- 「この候補を使う →」ボタン押下で：
  - カードをアクティブ状態（青ボーダー）に切り替え
  - MusicBrainz / iTunes / YouTube / Wikipedia の取得を再起動
  - 履歴に記録

候補一覧は `_candidateList` にキャッシュされるため、`activateCandidateByIndex(i)` でいつでも再選択できます。

---

### 信頼度スコア表示

`buildConfidenceBar(conf)` が各候補カードにアニメーション付きプログレスバーを描画します。

| 信頼度 | 色 | ラベル |
|---|---|---|
| 90% 以上 | 🟢 緑 | 高信頼 |
| 70〜89% | 🟡 黄 | 中信頼 |
| 69% 以下 | 🔴 赤 | 要確認 |

表示される % は `pseudoConfidence(score, index)` による推定値（ACRCloud 生スコアに順位ペナルティを加算）です。ACRCloud の生スコア（0〜100）は「ACRCloud score: XX」として小さく併記されます。

---

### ISRC / UPC 表示

ACRCloud レスポンスの `external_ids` に値が含まれる場合、候補カードに ISRC・UPC バッジを表示します。

- **ISRC バッジ**（青）：クリックすると MusicBrainz 検索ページへ直接リンク
- **UPC バッジ**（緑）：バーコード番号を表示
- MusicBrainz セクションでは `isrcs` 配列を全件表示

---

### クリップボードコピー

各候補カードの「📋 コピー」ボタンで曲情報をクリップボードにコピーします。

**関数：`copyTrackInfo(btn)`**

コピー形式：

```text
アルバムあり: "曲名 / アーティスト（アルバム名）"
アルバムなし: "曲名 / アーティスト"
```

- `navigator.clipboard.writeText()` を使用
- 非対応環境は `document.execCommand('copy')` にフォールバック
- コピー後 2 秒間ボタンが「✅ コピー済み」に変化

---

### ストリーミングリンク

`buildStreamingLinks(title, artist, containerId, m)` が各候補カードに生成します。

| ボタン | 遷移先 | 備考 |
|---|---|---|
| 🎬 MV | YouTube 検索（"official music video" 付き） | 常時 |
| 🎵 Spotify | track ID があれば**直接リンク**、なければ検索 | ACRCloud `external_metadata` から取得 |
| 🎶 Deezer | track ID があれば**直接リンク**、なければ検索 | ACRCloud `external_metadata` から取得 |
| 🍎 Apple Music | iTunes `trackViewUrl` に自動差し替え | iTunes 取得後に更新 |
| 📋 コピー | クリップボード | → [クリップボードコピー](#クリップボードコピー) |
| 📤 共有 | Web Share API / クリップボード | 非対応環境はクリップボードにフォールバック |

Spotify / Deezer は track ID が取得できた場合に直接リンクボタン（グラデーション強調）となり、なければ検索 URL にフォールバックします。Apple Music も iTunes 取得後に `trackViewUrl`（直接リンク）へ差し替えられ `.stream-apple-direct` クラスが追加されスタイルも変化します。

---

### プレビューセクション

認識成功後、YouTube の下に「🎧 プレビュー」セクションが表示されます。

| プレーヤー | 説明 |
|---|---|
| 🍎 iTunes プレビュー | iTunes API から取得した 30 秒プレビューを `<audio>` で再生。Apple Music の「開く」リンク付き |
| 🎵 Spotify 埋め込み | Spotify track ID があれば iframe 埋め込みプレーヤーを表示。Spotify アカウントで全曲再生可能 |

ダークモード切替時に Spotify プレーヤーのテーマも自動で連動します。どちらも取得できない場合はセクション自体が非表示になります。

---

### シェアカード生成

各候補カードの「🖼️ シェアカードを作成」ボタンでシェア用画像（640×340 px）を Canvas で生成します。

- アルバムアートをぼかした背景（アートなしの場合はグラデーション背景）
- タイトル / アーティスト / アルバム名を重ねて表示
- アプリバージョンのフッター
- 「💾 画像を保存」で PNG ダウンロード
- 「📤 共有」で Web Share API 経由の共有（画像ファイルごと共有可能なブラウザのみ）
- `Esc` キーでモーダルを閉じることも可能

---

### MusicBrainz 詳細情報

`fetchMusicBrainz(title, artist)` → `displayMusicBrainzInfo(r)` で取得・表示します。

**Worker 側（`handleMusicBrainz()`）：**

- **2 段階で取得**: ① 検索（`recording:"タイトル" AND artist:"アーティスト"`、5 件）で最も一致する録音を選ぶ → ② ID で詳細取得（lookup）。検索 API は `inc` を無視するため、関係情報（url-rels・work-rels）・評価・アノテーションは lookup でしか取れない
- Cache API で 24 時間キャッシュし、503/429 は 1 回だけ待って再試行（MusicBrainz は IP ごとに 1 リクエスト/秒の制限。Workers の送信元 IP は共有のため当たりやすい）
- 取得できない場合は、画面に理由と、再試行・MusicBrainz で検索・不具合報告のリンクを表示
- `url-rels` から Wikidata ID・YouTube URL を抽出してレスポンスに含める

**フロント表示項目：**

| セクション | 内容 |
|---|---|
| 📀 基本情報 | Recording ID / タイトル / アーティスト / 長さ / MBスコア / ISRC 一覧 / 評価（★表示・投票数）/ アノテーション / 備考 |
| 💿 リリース情報 | アルバム名 / リリース日 / 国 / タイプ / ステータス / バーコード |
| 💿 全リリース | 最大 10 件の詳細（折りたたみ表示） |
| 🎵 トラック情報 | トラック番号 / ディスク番号 / メディア形式 |
| 🏷️ レーベル | レーベル名 / カタログ番号 |
| 🎼 ジャンル | MusicBrainz ジャンルタグ（投票数付き） |
| 🏷️ タグ | ユーザータグ（投票数付き） |
| 🎤 アーティスト詳細 | 複数アーティストの場合に各アーティスト名・結合フレーズ・ソート名を列挙 |
| 🎼 Works | 楽曲タイトル / タイプ / 作曲者 / 作詞者 |
| 🌐 外部リンク | Wikidata・公式サイト等の url-rels（YouTube 除外） |
| 📖 Wikipedia | → [Wikipedia アーティスト概要](#wikipedia-アーティスト概要) |
| 🍎 iTunes | Apple Music で開くリンク（プレビューはプレビューセクションへ移動） |
| 🔗 MusicBrainz | MusicBrainz 本家へのリンク |

---

### Wikipedia アーティスト概要

> **ベータ版**です。フロントは **アーティスト名のみ**で検索します（MusicBrainz の Wikidata ID は曲側の項目を指すことがあるため送りません）。同名の別項目が表示される場合があります。

`fetchWikipedia(artist)` → `displayWikipediaInfo(data)` が MusicBrainz セクション内にアーティストの Wikipedia 概要を挿入します。

**Worker 側（`handleWikipedia()`）の処理フロー：**

```text
1. wikidata_id があれば Wikidata API でタイトルを解決
   jawiki → enwiki の順でフォールバック

2. タイトルが得られなければアーティスト名で Wikipedia 直接検索
   ja.wikipedia.org → en.wikipedia.org の順でフォールバック

3. Wikipedia REST API でサマリーを取得
   GET https://{ja|en}.wikipedia.org/api/rest_v1/page/summary/{title}

返却: { title, summary, url, language, thumbnail }
```

**フロント表示：** 言語バッジ（日本語版 / 英語版）・サムネイル画像・概要テキスト・「Wikipedia で読む」リンク

---

### ユーザー向けエラー通知

利用者が困るエラーは、トーストで消さずに画面上部のバナー（`showUserError()`）に残し、次の行動を示します。

| 場面 | 案内 |
|---|---|
| YouTube プレーヤーが読み込めない（広告ブロッカー等） | YouTube で探す / 再読み込み |
| 全候補が埋め込み再生不可 | YouTube で開く / 検索 / 歌詞付きで探す |
| YouTube の検索 API の失敗（上限超過・設定不備・通信エラー） | 原因別の説明 / YouTube で検索 / 再試行 |
| Spotify プレイリスト追加の失敗 | 再ログイン / 再試行 / Spotify で検索 |
| ジャケット画像を取得できない | 再取得 / 画像を検索（ページ内の案内） |

どのバナーにも「🐞 不具合を報告」があり、バージョン・曲・ブラウザ・エラー詳細を入れた GitHub Issue の作成画面が開きます（送信前に編集できます）。

---

### アルバムアート操作

アルバムアートの右下に操作ボタンが表示されます。

| ボタン | 機能 | 実装 |
|---|---|---|
| 💾 DL | オリジナル画像をダウンロード | `downloadArtByElement()` → `<a download>` |
| 🔗 URL | 画像 URL をクリップボードにコピー | `copyArtUrlByElement()` → `navigator.clipboard` |
| 🖼️ 開く | 新しいタブで画像を開く | `openArtNewTabByElement()` → `window.open()` |
| 画像クリック | 表示サイズをトグル（300px ↔ 100%） | `toggleArtSize(img)` |

画像の優先順位（高品質優先）：iTunes 1200px → Spotify → Deezer

ジャケットは、次の順に実際に読み込めるかを確かめて採用します: **Apple Music（Worker 経由）→ Spotify → Apple Music（ブラウザから直接・JSONP）→ Deezer（JSONP）→ Cover Art Archive（MusicBrainz の ID）**。ACRCloud の Deezer アルバム ID は `api.deezer.com/album/{id}/image` で画像化します。どれも使えない場合は、カード内に「ジャケット画像を取得できませんでした」の案内（再取得・画像検索・不具合の報告）を出します。

---

### YouTube 埋め込み再生

`fetchAndShowYouTube(title, artist, mbYoutubeUrl)` が YouTube 動画を検索・埋め込みます。

**処理フロー：**

```text
① MusicBrainz の url-rels に YouTube URL が含まれる場合
   → extractYouTubeVideoId() で video ID を取得して直接埋め込み（API 使用量ゼロ）

② 含まれない場合
   → Worker /youtube へ POST
   → YouTube Data API v3 で最大 10 件検索（クォータ 100）＋ videos.list で埋め込み可否を確認（クォータ 1）
     （クエリ: "アーティスト タイトル official music video"）
```

**埋め込み実装（`playYTVideo()`）：**

- YouTube IFrame Player API を使用
- 埋め込み禁止エラー（コード 101 / 150 / 153）で次の候補に自動スキップ（`tryNextVideo()`）
- サムネイルクリックでプレーヤーを起動（`renderYouTubeEmbed()`）

- **自動再生はしません。** 読み込み時は動画を表示するだけで、候補をクリックしたときだけ再生します（`playYTVideo(..., autoplay)`）
- **🎤 歌詞付きで探す**: YouTube セクションのチェックボックスをオンにすると、「アーティスト 曲名 歌詞」（日本語）で探し直します（Worker の `mode: "lyrics"`。`relevanceLanguage=ja` / `regionCode=JP` で日本語の結果を優先。MusicBrainz の公式 MV リンクは使いません）。状態は保存しません
- **候補は最大 10 件**を、スクロールできるリストで表示します。埋め込み不可の動画には「埋め込み不可」のタグを付け、クリックすると YouTube を新しいタブで開きます。最初に読み込むのは、埋め込み可能な最初の候補です
- **エラー時の案内**: 読み込めない・再生できない場合は、画面上部のバナーに原因と対処（YouTube で開く・検索・歌詞付きで探す・再試行・不具合の報告）を表示します → [ユーザー向けエラー通知](#ユーザー向けエラー通知)

> JASRAC 等に登録されている楽曲は埋め込みが禁止されているケースが多いため、YouTube 埋め込みで視聴しようとすると弾かれることがあります。

---

### 認識履歴

`IndexedDB`（DB 名: `music-history`）に認識結果を自動保存します。

**保存タイミング：** `activateCandidate()` — 候補をアクティベートするたびに記録  
**保存データ：** `{ title, artist, confidence, time, starred? }`

履歴リストは最大高さ 320px でスクロール可能です。

| 操作 | 説明 |
|---|---|
| キーワード検索 | 曲名・アーティスト名でインクリメンタルサーチ |
| 履歴クリック | `loadHistoryItem()` — MusicBrainz / iTunes / YouTube / Wikipedia を再取得。ストリーミングリンク・シェアカードボタンも復元 |
| 1 件削除 | 確認ダイアログ付きで削除 |
| 全クリア | 確認ダイアログ後に全件削除 |
| エクスポート | モーダルで CSV / JSON を選択（お気に入りのみも可）。`music-history-{日付}.csv` / `.json` |

---

### お気に入り・詳細フィルター・エクスポート

- **お気に入り**: 履歴の ☆ ボタンで切り替え（IndexedDB の `starred` フラグ）。「お気に入り」ボタンで絞り込み、件数バッジを表示
- **詳細フィルター**: 日付範囲（開始・終了）と信頼度の下限スライダー。「リセット」で解除。キーワード検索と組み合わせ可能
- **エクスポート**: 「📥 エクスポート」でモーダルを開き、**CSV**（BOM 付き UTF-8 で Excel 対応。数式として解釈される先頭文字をエスケープ）・**JSON**・**Spotify リンク一覧**（プレイリストに貼り付け用のテキスト）を選択。「お気に入りのみ」も指定可能。件数を事前に表示

### クラウド同期・ランキング

- **匿名 ID**: 端末ごとに UUID（`cloud_user_id`）を発行し、`localStorage` に保存。ログインは不要
- **自動同期**: 認識のたびに `POST /cloud/sync` で D1 に保存。起動時と 5 分おきに、クラウドにあってローカルにない履歴を差分で取り込む（バックグラウンドのタブでは実行しない）
- **同期モーダル**（「☁️ クラウド同期」）: 同期 ID の表示・コピー、別端末の ID を入力して履歴を復元、同期済み件数、最終同期日時、自分の認識回数 TOP10
- **みんなの認識ランキング**: 全ユーザー合計の認識回数ランキング（累計 / 今月、上位 20 件）
- **同意との関係**: IndexedDB とクラウド同期は、「機能」カテゴリへの同意後にのみ有効。同意を撤回すると、自動同期と履歴の新規記録を止める（既存データは削除しない）

### 履歴統計ダッシュボード

履歴が 1 件以上ある場合、履歴セクションの上部に折りたたみ式の統計パネルが表示されます。外部ライブラリ不使用・Canvas 自前描画です。

| グラフ | 内容 |
|---|---|
| よく聴くアーティスト TOP5 | 横棒グラフ |
| 時間帯別の認識回数 | 縦棒グラフ（0〜23 時） |
| 直近 7 日間の認識推移 | 折れ線グラフ |

---

### 曲情報の比較

候補カードの「➕ 比較リストに追加」で最大 5 曲を登録し、画面左下の 🔀 ボタンから表形式で比較します。曲名・アーティスト・アルバム・ジャンル・リリース日・ISRC・再生時間・Spotify リンクを並べ、値が異なる項目をハイライトします。

### Spotify の扱い（API を使わない方式）

2026年2月の Spotify の変更で、開発モードのアプリは**アプリ所有者が Spotify Premium でないと Web API が 403 で拒否**されます（認可ユーザーは Premium 不要・最大 5 人）。
Premium でない所有者でも動くよう、Web API を使わない方法に切り替えています（`main.js` の `SPOTIFY_API_ENABLED = false`）。

| 機能 | 方式（API・Premium 不要） |
|---|---|
| 再生 | Spotify の埋め込みプレーヤー（iframe。ACRCloud が返す曲 ID を使用） |
| ジャケット | Spotify の oEmbed（`open.spotify.com/oembed`。直接取得し、だめなら Worker の `/spotify/oembed` 経由）。他の取得元も併用 |
| プレイリスト | 履歴を **「Spotify リンク一覧」** として書き出し（エクスポート → 形式で選択。1 行 1 曲のテキストで、クリップボードにもコピー）。Spotify のアプリで、プレイリストに貼り付けるとまとめて追加できる |
| 1 曲ずつ | 候補カードの「🔗 Spotify リンク」で、曲リンクをコピー |

- 履歴には、Spotify の曲 ID（`spotifyId`）を保存します。**これから認識した曲**が対象です（以前の履歴やクラウドから復元した履歴には ID がなく、リンク一覧から除外されます）
- 従来の OAuth ログイン・プレイリスト自動追加のコードは残しています。Premium のアカウントで Client ID を作り直し、Worker の環境変数を差し替えたら、`SPOTIFY_API_ENABLED = true` で戻せます

### PWA・オフライン対応

- `manifest.json` により、ホーム画面にインストール可能（スタンドアロン表示）
- `sw.js`（Service Worker）は画面ファイルを**ネットワーク優先**で取得し、オフライン時や 4 秒応答がないときだけキャッシュを返します（デプロイ後に古い画面が残らない）。外部 API はキャッシュしません

### ダークモード

- 画面左下の「🌙 / ☀️」ボタンで手動切替（`toggleTheme()`）
- OS のシステム設定を初期値として自動適用
- 選択状態は `localStorage['theme']` に保存・復元（`initTheme()`）
- CSS カスタムプロパティを `body.dark` クラスの付け外しで全要素一括切り替え

---

### キーボードショートカット

画面左下の「⌨️」ボタン、または `?` キーでヘルプパネルを表示できます。テキスト入力中は全ショートカットが無効化されます。

| キー | 動作 |
|---|---|
| `R` | 録音開始 / 停止 |
| `Space` | YouTube 再生 / 一時停止 |
| `C` | アクティブ候補の曲情報をコピー |
| `D` | ダークモード切替 |
| `?` | ショートカットヘルプパネルを表示 / 非表示 |
| `Esc` | 開いているパネル・モーダルを閉じる |

---

### デバッグログパネル

「🐛 デバッグログ」セクションのトグルで有効化します。各 API コールの内部状態を構造化カード形式でリアルタイム表示します。

**フェーズ別カラーコード：**

| フェーズ | 色 | 対象 |
|---|---|---|
| 🟢 前処理 | 緑 | 音声デコード・トリミング・WAV 変換 |
| 🟣 ACRCloud | 紫 | 楽曲認識 API |
| 🔵 MusicBrainz | 青 | 楽曲メタデータ API |
| 🟠 iTunes | オレンジ | iTunes Search API |
| 🔴 YouTube | 赤 | YouTube Data API v3 |
| ⚪ Wikipedia / システム | グレー | Wikipedia / その他 |

**各 API コールで流れるログ：**

```text
1. フェーズ: Worker へ送信         ← リクエストパラメータ
2. フェーズ: Worker レスポンス受信  ← 要約 + 生レスポンスオブジェクト全体
3. フェーズ: レスポンスペイロード（生）← Worker からの JSON 全体（_debug 除外）
4. フェーズ: Worker 受信メタ       ← Worker がリクエストで受け取った内容
5. フェーズ: →上流 API コール      ← Worker→外部 API への送信情報（URL・クエリ・所要時間）
6. フェーズ: ←上流 API レスポンス  ← 外部 API の生レスポンス（raw_best_match / raw_items 等）
```

**主な生データフィールド：**

| API | 生データフィールド |
|---|---|
| ACRCloud | `raw_acr`（ACRCloud レスポンス全体）・`raw_music`（全候補配列） |
| MusicBrainz | `recording`（Recording 全体）・`raw_recording`（生 API レスポンス） |
| iTunes | `bestMatch`・`results_top3`・`raw_best_match`・`raw_results_top5` |
| YouTube | `videos`（動画配列全体）・`raw_items`（API レスポンスの items 配列） |
| Wikipedia | `summary_preview`（300 文字）・`raw_extract`・`raw_thumbnail`・`content_urls` |

| ボタン | 説明 |
|---|---|
| カードヘッダークリック | JSON の折りたたみ / 展開 |
| すべて展開 / 折りたたむ | 全カードに一括適用 |
| 📥 JSON エクスポート | セッション全ログを `debug_{timestamp}.json` としてダウンロード |
| 🗑 クリア | 表示中のエントリを全削除 |

エラー（赤）・警告（黄）カードは自動で展開表示されます。

---

## 歌詞付き検索と YouTube 候補リスト

- 「🎤 歌詞付きで探す」をオンにすると、`アーティスト名 曲名 歌詞` で検索します（`relevanceLanguage=ja` / `regionCode=JP` で日本語の結果を優先）。歌詞の本文は取得・表示しません。
- 候補は最大 10 件で、リスト内をスクロールして選べます。埋め込みできない動画はタグが付き、クリックすると YouTube で開きます。
- この2つは Worker 側の処理を含むため、`worker/worker.js` を更新したら Cloudflare ダッシュボードで再デプロイしてください。

---

## v3.11.0 の追加機能

詳しい仕様と限界は [docs/spec-v3.11.0.md](docs/spec-v3.11.0.md)、未実装の開発者向け公開は [docs/spec-developer-api.md](docs/spec-developer-api.md) を参照してください。処理は `features.js` にあります。

- **クレジット**：認識結果の下の「クレジット」を開いて、確認してコピーします（初期状態は閉じています）。
- **日本語表記**：確認できた場合だけ併記します。
- **検索の種類**：YouTube 欄のチェックリスト（歌詞付き・カラオケ・歌ってみた・弾いてみた）で切り替えます。選べるのは1つで、すべて外すと公式MVです。選択はページを閉じるまで次の曲にも引き継ぎます。
- **クラウド同期**：履歴セクションのチェックボックスで切り替えます。
- **再試行**：認識できないときに開始秒を指定して判定し直せます。

---

## User-Agent

`worker/worker.js` の `UA`（`Trackora/<WORKER_VERSION> (https://github.com/Sakaaga)`）を、外部 API への全リクエストに付けます。リリース時は `WORKER_VERSION` も更新してください。ブラウザから直接送るリクエストはブラウザの UA が使われます。

---

## タブ音声の認識とセットリスト作成

仕様と制限は [docs/spec-v3.14.0.md](docs/spec-v3.14.0.md) を参照してください。セットリストは区間の数だけ ACRCloud の利用回数を使います（1時間・2分間隔で約30回）。認識できなかった区間の曲は一覧に入らないため、結果は確認して手直ししてください。

---

## v4 の画面構成

4つのタブで切り替えます。詳しくは [docs/spec-v4.0.0.md](docs/spec-v4.0.0.md) を参照してください。これより前の節にある「曲情報の比較」「ランキング」「Spotify プレイリスト」の説明は、v4.0.0 で削除した機能です。

---

## Worker エンドポイント仕様

| パス | メソッド | リクエスト | 用途 |
|---|---|---|---|
| `/` | POST | FormData（`file`） | ACRCloud 楽曲認識 |
| `/itunes` | POST | JSON `{ title, artist }` | iTunes Search API プロキシ（プレビュー URL・アートワーク・trackViewUrl） |
| `/musicbrainz` | POST | JSON `{ title, artist }` | MusicBrainz Recording 検索 |
| `/youtube` | POST | JSON `{ title, artist }` | YouTube Data API v3 検索 |
| `/wikipedia` | POST | JSON `{ artist, wikidata_id? }` | Wikidata + Wikipedia サマリー取得 |
| `/spotify` | POST | JSON `{ title, artist, track_id? }` | Spotify Web API トラック情報取得（Client Credentials フロー） |
| `/cloud/sync` | POST | JSON `{ user_id, title, artist, album?, genre?, isrc?, confidence, recognized_at }` | D1 に認識履歴を保存 |
| `/cloud/history` | POST | JSON `{ user_id, limit? }` | 自分の履歴を D1 から取得 |
| `/cloud/ranking/user` | POST | JSON `{ user_id }` | 自分の認識回数 TOP10 |

`/spotify` は `track_id` が指定されている場合は直接トラック取得、ない場合はキーワード検索にフォールバックします。

---

## カスタムドメイン

- 本番URL: `https://trackora.sakaaga.cc/`（Vercel）
- 旧URL `https://musicrecognizer-rt2231-var.vercel.app/` も動作継続。ブラウザの保存領域（localStorage / IndexedDB / Service Worker）は
  **オリジンごとに別**のため、旧URLの履歴は新URLに自動では引き継がれません。
  「☁️ クラウド同期」の同期 ID で復元してください。
- ドメイン変更時にダッシュボード側で必要な設定:
  Spotify Developer Dashboard の Redirect URI（`https://trackora.sakaaga.cc/spotify-callback.html`）、
  CookieYes のドメイン、GTM / Google Analytics のドメイン、Instatus、Cloudflare Worker の CORS（制限している場合）。

## 同意管理（CookieYes）

同意管理は **CookieYes** を **GTM（`GTM-N3LSJNGV`）経由**で読み込みます（v3.4.0 で Cookiebot から移行）。

- **コード側**（`main.js`）: IndexedDB・クラウド同期・`cloud_user_id` の生成は、
  `analytics` または `functional` カテゴリへの同意後に開始。
  `cookieyes_banner_load` / `cookieyes_consent_update` イベントと `getCkyConsent()` で判定します。
  CookieYes が読み込まれない場合（広告ブロッカー等）のみ、8 秒後にフォールバックして初期化します。
  同意が撤回されると、クラウド自動同期と履歴の新規記録を停止します（既存データは削除せず、再同意で再開）。
- **Consent Mode v2**: `index.html` で default を全 `denied` に設定し、CookieYes が同意に応じて update を送ります。
- **計測構成（現行）**: GTM コンテナ `GTM-N3LSJNGV`（`index.html` / `cookie-policy.html` に埋め込み）→ Google タグ → GA4 測定 ID `G-5FER8J5KWF`（新アカウント。旧 `G-YJPP3ZHDNG` は使用しない）。
  CookieYes CMP タグは Consent Initialization で発火し、同意のデフォルトは全 `denied`、バナーでの同意後に `granted` へ更新されます。
- **ダッシュボード側の設定**（コードでは行わない）:
  1. CookieYes: ドメイン `trackora.sakaaga.cc` を登録、バナーを設定、Google Consent Mode を有効化
  2. GTM: コミュニティテンプレートの「CookieYes CMP」タグを追加し、トリガーを **Consent Initialization – All Pages** に設定
  3. GTM: GA4 等のタグに「追加の同意が必要」（`analytics_storage`）を設定 → Publish

## Zaraz 連携（CookieYes ⇄ Cloudflare Zaraz）

> 現在は Zaraz を無効（非アクティブ）にしています。以下は、Zaraz を有効にした場合にだけ動作する連携です（無効なら何も起きません）。

`sakaaga.cc` の Cloudflare Zaraz が付けるクッキー（`cf_zaraz_client` / `cfz_zaraz-analytics` / `zaraz-analytics___cfa_*`）を、
CookieYes の同意に連動させます（v3.5.0）。

- **仕組み**: `main.js` が CookieYes の同意カテゴリ（`analytics` / `functional`）を `zaraz.consent.set()` に反映します。
  用途（Purpose）は名前（`analytics` / `functional`、大文字小文字無視）または ID で対応づけます（`ZARAZ_PURPOSE_MAP`）。
  同意が得られたら `zaraz.consent.sendQueuedEvents()` で保留イベントを送信します。
- **ダッシュボード側の設定**（コードでは行わない）:
  1. Cloudflare → Zaraz → Consent: Consent Management を有効化
  2. 用途 `analytics` を作成し、Zaraz のツール（計測）に割り当て
  3. 同意モーダルの自動表示を OFF（CookieYes のバナーと二重表示を避ける）
  4. CookieYes: 該当クッキー 4 件を `analytics` カテゴリに割り当て
- **用途ID の確認**: ブラウザのコンソールで `zaraz.consent.purposes`
- `sw.js` は `/cdn-cgi/`（Zaraz 配信）をキャッシュ対象外にしています。

## クッキーポリシー

- 公開ページ: `https://trackora.sakaaga.cc/cookie-policy.html`（`#ja` / `#en` で日本語・英語を切替。指定がなければブラウザの言語で判定）
- トップページ下部のフッターからリンク。「クッキー設定」ボタン（`cky-banner-element`）で CookieYes の同意設定を再表示
- CookieYes のダッシュボードで、バナーのクッキーポリシーのリンク先を上記URLに設定してください
- 一覧・説明は `main.js` の実際の保存内容（IndexedDB / Local Storage / Cache Storage / Cookie）に合わせています。保存項目を増減したら、ポリシーも更新してください

## AI エージェント対応（ARD / WebMCP / DNS-AID）

v3.7.0 で、AI エージェントがサイトの機能を見つけて使えるようにしました。

| 仕組み | 場所 | 内容 |
|---|---|---|
| ARD マニフェスト | `/.well-known/ai-catalog.json` | MCP サーバーカード・OpenAPI を `entries` で公開（各 2〜5 件の `representativeQueries`）。`Content-Type: application/json` / `Access-Control-Allow-Origin: *`。`robots.txt` の `Agentmap:`、`<link rel="ai-catalog">`、`Link` ヘッダーからも発見可能 |
| WebMCP | `main.js` の `registerWebMcpTools()` | `document.modelContext.registerTool()`（古い Chrome は `navigator.modelContext`）でツールを登録。`get_recognition_ranking` / `lookup_track_metadata` / `get_current_recognition` / `search_local_history`（すべて読み取り専用） |
| DNS-AID | Cloudflare DNS（コード外） | 下記の SVCB レコードと DNSSEC |

### DNS-AID の設定（Cloudflare ダッシュボード）

DNS → レコード で追加します。

| タイプ | 名前 | 値 |
|---|---|---|
| SVCB | `_index._agents.trackora` | 優先度 `1` / ターゲット `trackora.sakaaga.cc` / 値 `alpn="h2" port=443 mandatory=alpn,port` |
| TXT | `_catalog._agents.trackora` | `url=https://trackora.sakaaga.cc/.well-known/ai-catalog.json` |

- 検証が親ドメイン基準の場合に備えて、同じ内容を `_index._agents`（`sakaaga.cc` 直下）にも作ると確実です。
- **DNSSEC**: DNS → 設定 → DNSSEC を有効化し、表示された DS レコードを、ドメインのレジストラ（`.cc`）に登録します。レジストラが DS に未対応なら、先に確認してください。ゾーン全体（`sakaaga.cc` 配下すべて）に効きます。
- 検証: `POST https://isitagentready.com/api/scan` に `{"url": "https://trackora.sakaaga.cc"}`

## 環境変数

| 変数名 | 必須 | 用途 |
|---|---|---|
| `ACR_ACCESS_KEY` | ✅ | ACRCloud 認証キー |
| `ACR_ACCESS_SECRET` | ✅ | ACRCloud HMAC-SHA1 署名用シークレット |
| `ACR_HOST` | — | ACRCloud ホスト名（現在のコードは `identify-ap-southeast-1.acrcloud.com` 固定のため未使用） |
| `YOUTUBE_API_KEY` | ✅ | YouTube Data API v3 キー |
| `SPOTIFY_CLIENT_ID` | ✅ | Spotify Developer Dashboard のクライアント ID（トラック情報取得・プレイリスト連携） |
| `SPOTIFY_CLIENT_SECRET` | ✅ | Spotify Developer Dashboard のクライアントシークレット |

すべて Cloudflare Worker の「変数とシークレット」に設定してください（**シークレットとして暗号化を推奨**）。

---

## D1 セットアップ（クラウド同期・ランキング機能）

クラウド同期・ランキング機能は Cloudflare D1（SQLite）を使用します。Cloudflare 無料プランで動作します。

### 手順

1. **D1 データベース作成**  
   Cloudflare ダッシュボード → Workers & Pages → D1 → 「データベースを作成」  
   データベース名は任意です（本番は `acrcloud-db`）。

2. **Worker にバインディングを追加**  
   `worker/wrangler.jsonc` の `d1_databases` に、変数名 `DB` と、データベースの名前・ID を書きます（ID は D1 の画面で確認）。
   手動デプロイの場合は、Workers → 対象 Worker → **設定** → **バインディング** → 「追加」→ D1 データベースで、変数名 `DB` に紐づけます。

3. **テーブルは自動作成**  
   楽曲を1件認識すると、Worker が自動で `music_history` テーブルとインデックスを作成します。手動での SQL 実行は不要です。

### クラウド同期のしくみ

- 楽曲認識のたびにブラウザが自動で `POST /cloud/sync` を呼び出し D1 に保存します。
- ユーザー ID はログイン不要の**匿名 UUID** で、ブラウザの `localStorage` に保存されます。
- 別端末で同じ履歴を使いたい場合は、履歴セクションの「☁️ クラウド同期」ボタンを押し、表示された同期 ID をもう一方の端末で入力して「復元」を押してください。

---

## アーキテクチャ

```text
ブラウザ（Vercel で配信）
  │
  ├─ 音声前処理（Web Audio API）
  │     trimming → mono mixdown → downsample → 16-bit PCM WAV encode
  │
  ├─ Canvas 描画（外部ライブラリ不使用）
  │     波形ビジュアライザー / 統計グラフ / シェアカード生成
  │
  ├─ IndexedDB（認識履歴・ブラウザ内完結）
  │
  └─ Cloudflare Worker（API プロキシ・認証情報の隠蔽）
        │
        ├─ /             → ACRCloud identify-ap-southeast-1.acrcloud.com
        ├─ /itunes       → itunes.apple.com/search
        ├─ /musicbrainz  → musicbrainz.org/ws/2/recording
        ├─ /youtube      → googleapis.com/youtube/v3/search
        ├─ /wikipedia    → wikidata.org → {ja|en}.wikipedia.org/api/rest_v1
        ├─ /spotify      → accounts.spotify.com（トークン）→ api.spotify.com/v1/tracks または /search
        ├─ /cloud/*      → Cloudflare D1（クラウド同期・ランキング）
```

Worker は CORS ヘッダーを付与することで、ブラウザから直接呼べない外部 API へのリクエストをプロキシします。API キー・シークレットは Worker の環境変数に格納されるため、ブラウザには一切漏洩しません。

---

## バージョン履歴

| バージョン | 内容 |
|---|---|
| — | これ以前は忘れた |
| v2.7.1 | デバッグパネル・音声前処理・User-Agent 統一 |
| v2.8.0 | 信頼度バー / 複数候補選択 / コピーボタン / ストリーミングリンク強化 / Wikipedia 統合 |
| v2.8.1 | デバッグログ生データ化（Worker `_debug` 拡充・`debugLogWorker` 再設計・フロント各ログ更新） |
| v2.8.2 | デバッグログ完全生データ化（iTunes / YouTube / Genius / Wikipedia の Worker 側 `upstream_response` に全生レスポンス追加） |
| v2.9.0 | Spotify / Deezer 直接リンク、ISRC / UPC 表示、Spotify 埋め込みプレーヤー、キーボードショートカット追加 |
| v2.9.1 | 録音波形ビジュアライザー、履歴統計ダッシュボード、シェアカード生成追加 |
| v2.9.4 | シェアカード・ショートカットヘルプ モーダル表示バグ修正（CSS `.is-open` クラス方式に統一）、ショートカットヘルプ FAB ボタン追加、iTunes プレビューを Spotify と同じプレビューセクションに統合、旧世代 `console.log` 廃止、WCAG AA コントラスト全 22 件合格 |
| v2.9.5 | Spotify 埋め込みプレーヤー表示不具合修正（iframe に `allowtransparency` / `sandbox` 属性を追加） |
| v2.10.0 | 履歴復元の完全化（ストリーミングリンク・iTunes プレビュー・シェアカードボタン対応）、履歴リストにスクロール制限（最大高さ 320px）、MusicBrainz 未表示項目追加（評価・アノテーション・アーティスト詳細・Works 作曲者/作詞者・外部 URL 一覧） |
| v2.11.0 | Spotify Web API 統合（Client Credentials フロー・プレビュー URL 補完・メタデータ補完）、iTunes 表記を Apple Music に統一、録音判定エラー修正（`audio/webm` MIME タイプ未設定）、Apple Music プレビューの重複削除（MusicBrainz 詳細内 audio タグを削除しプレビューセクションに一本化）、アルバムアート操作修正（動的追加時にコントロールボタンを含む・ダウンロードを fetch+blob 方式に変更）、シェアカード情報量増加（リリース日・再生時間・ジャンル・ISRC 表示）・JPEG / PNG 形式選択追加、YouTube 埋め込みエラーのデバッグログを閉じた状態で表示、`cand-activate-btn` ホバー色バグ修正 |
| v2.12.0 | シェアカードフォーマット選択をカスタムセグメントコントロール化（CSS デザイン統一）、シェアカードモーダルにメタデータ取得元バッジ追加（ホバーでソースと説明を表示）、`setShareFormat` / `renderMetaSourceBadges` 関数追加 |
| v2.12.1 | ビジュアルフィンガープリント追加：前処理後の16kHzモノラルPCMをGoertzelアルゴリズムで対数周波数軸スペクトログラムに変換しCanvasヒートマップ表示。判定ボタン下に自動表示・時間軸/周波数軸ラベル付き。ACRCloudへ実際に送っているデータを可視化 |
| v2.12.2 | Spotify Web API 連携追加（`fetchSpotifyTrackInfo`）：Worker `/spotify` エンドポイント経由でトラック詳細・プレビューURL取得・`currentTrackInfo` へのメタデータ補完。Apple Music プレビューがない場合に Spotify 30秒プレビューを代替表示 |
| **v2.12.3** | Spotify iframe の非推奨属性削除、YouTube IFrame API `origin` パラメータ追加、インライン SVG favicon 追加、worker.js にアーキテクチャコメント追加 |
| **v3.0.0** | メジャーバージョンアップ。クラウド同期・ランキング機能追加（匿名 UUID、`POST /cloud/sync`、`GET /cloud/ranking`）。 |
| **v3.0.1** | クラウド同期 GUI モーダル追加。別端末の同期 ID を入力欄に貼り付けるだけで履歴を復元可能に。 |
| **v3.0.2** | User-Agent 文字列をグローバル定数 `UA` に統一。全外部 API（iTunes / MusicBrainz / YouTube / Genius / Wikipedia）が同一の UA を使用するようになった。 |
| **v3.0.6** | データストアを **Cloudflare D1 (SQLite)** に移行。外部 DB 不要・バインディング `DB` のみで動作。 |
| **v3.0.7** | `d1Init()` のテーブル作成を `prepare().run()` に変更（D1 複数行 SQL エラー解消）。 |
| **v3.0.8** | お気に入り機能追加（⭐ トグル・IndexedDB `starred` フラグ・フィルターボタン+件数バッジ）。エクスポートモーダル追加（CSV / JSON 選択・お気に入りのみオプション・件数表示）。5分おき定期クラウド自動同期 + 差分インポート + トースト通知。最終同期日時を localStorage に保存してモーダルに表示。 |
| **v3.1.0** | クラウド同期モーダルに「自分の認識回数 TOP10」ランキングを追加（`loadUserRanking()`）。同期済み件数・ユーザーランキングを `Promise.all` で並列取得。 |
| **v3.1.1** | User-Agent を `MusicRecognizer-RT2231.var/3.1.1` に更新。 |
| **v3.1.2** | `POST /cloud/ranking/user` エンドポイントを worker.js に実装。クラウド同期モーダルの「自分の認識回数 TOP10」が正しく表示されるようになった。 |
| **v3.1.3** | JS 構文エラー修正（`_importCloudHistory` の JSDoc `/**` 欠落）。README のコードブロック言語タグ追加・末尾改行修正。LICENSE.md の Markdown 書式修正。`style.css` に標準プロパティ `line-clamp` を追記。 |
| **v3.2.0** | **5機能追加**: ① D1 に `album` / `genre` / `isrc` カラム追加（自動マイグレーション）、`syncToCloud` も送信。② 履歴の詳細フィルター（日付範囲・信頼度スライダー・リセット）。③ 曲情報比較機能完成（最大5曲を表形式で比較・差異ハイライト・FABボタン）。④ オフライン対応（Service Worker `sw.js`・Cache First + Stale While Revalidate）。⑤ Spotify プレイリスト連携（OAuth・`/spotify/auth` + `/callback` + `/playlist/add` Worker 実装・`spotify-callback.html`）。 |
| **v3.2.2** | 歌詞取得を Genius に戻した（v3.2.1 の LyricFind 変更を取り消し）。 |
| **v3.2.3** | 歌詞取得機能（Genius）を完全削除。`/genius` エンドポイント・`fetchLyrics`・`lyricsSection` をすべて除去。 |
| **v3.2.4** | `POST /spotify` エンドポイントを実装。Client Credentials フローでトークンを取得し、`track_id` があれば直接取得、なければ title+artist 検索。`fetchSpotifyTrackInfo` が正常動作するようになった。 |
| **v3.2.5** | v3.2.5（通信量削減）で失われた機能を復元: MusicBrainz `annotation`・`ratings` を `inc=` に戻す、Wikipedia フォールバック検索（ja→en）を復元、Spotify トラック取得を常時実行に戻す。 |
| **v3.2.6** | **機能を削らない通信量削減**: セッション内メモリキャッシュを全API（MusicBrainz / iTunes / Wikipedia / Spotify / YouTube）に導入（TTL 30分・同一曲の再認識でフェッチ不要）。Spotify Client Credentials トークンをモジュールスコープでキャッシュ。全上流リクエストに `Accept-Encoding: gzip` を追加。クラウド自動同期をバックグラウンドタブ時スキップ。 |
| **v3.2.7** | YouTube 埋め込み修正: `_ytPendingPlay` と `setTimeout` リトライを組み合わせてロード前・ロード後いずれでも確実に再生。Spotify embed の `sandbox` 属性を削除（Cookie・認証を阻害していた）。 |
| **v3.2.8** | YouTube 黒画面修正: `YT.Player` に `width`・`height` を明示、`mute: 1` + `autoplay: 1` で Autoplay Policy を回避、DOM 確定待ちを 200ms → 500ms に延長。 |
| **v3.3.0** | アプリ名を「音楽認識ツール」から **Trackora** に統一（UI・プレイリスト名・Worker コメント含む）。**PWA 対応**（`manifest.json` 追加・ホーム画面インストール可能）。**Spotify プレイリスト表示機能**追加（`GET /spotify/playlist` Worker エンドポイント・トラック一覧 UI・クリックで Spotify embed 再生・ログイン済み時は自動表示）。 |
| **v3.3.1** | **カスタムドメイン `trackora.sakaaga.cc` へ移行**。OGP・JSON-LD・canonical・robots.txt・sitemap.xml・middleware.js・`.well-known/` のURLを新ドメインに統一。`openapi.json` / `server-card.json` のバージョンを同期、agent-skills の sha256 を再計算。旧 vercel.app URL も引き続き動作（※ localStorage / IndexedDB はオリジン単位のため、旧URLの履歴は「クラウド同期 ID」で復元する）。 |
| **v3.3.2** | **GTM コンテナを `GTM-N834PZGB` に変更**（旧 `GTM-KWZVBF62`）。`gtm.js` を async 読み込み＋`gtag('js')` 初期化の形式に変更。Consent Mode v2 の default（全 denied）は GTM より前に維持。※ Cookiebot 等の同意管理タグは新コンテナ側のダッシュボードで設定が必要。 |
| **v3.3.3** | **作者・著作権表記を `RT2231` → `Sakaaga` に統一**（LICENSE / JSON-LD / OpenAPI / middleware / api-catalog、GitHub オーナー URL）。リポジトリ名 `musicrecognizer-RT2231-var` と旧 vercel.app URL は互換のため維持。 |
| **v3.4.0** | **同意管理を Cookiebot → CookieYes（GTM 経由）に置換**。`main.js` の同意ゲートを `cookieyes_consent_update` / `cookieyes_banner_load` / `getCkyConsent()` ベースに書き換え、GTM の非同期読み込みを待つポーリングを追加。CookieYes が読み込み済みで未同意の場合は初期化しない（読み込まれない環境のみ 8 秒後フォールバック）。`sw.js` の外部バイパスに cookieyes.com / googletagmanager.com を追加。 |
| **v3.4.1** | **同意撤回（revoke）に対応**。CookieYes で analytics / functional の同意が外れたら、クラウド自動同期を停止し、履歴の新規記録・クラウド送信（`addHistory` / `syncToCloud` / `autoSyncFromCloud`）を止める。既存データは削除しない。再同意で再開。 |
| **v3.5.0** | **CookieYes ⇄ Cloudflare Zaraz 同意連携**（`zaraz.consent.set` ブリッジ・用途は名前/IDで対応）。GTM スニペットに `gtm.start` / `gtm.js` 起動イベントを追加（All Pages トリガー＝GA4 の発火に必要）。`sw.js` に `/cdn-cgi/` のキャッシュ除外を追加。 |
| **v3.6.0** | **クッキーポリシーページ（日本語 / English）を追加**（`cookie-policy.html`）。フッターにリンクと「クッキー設定」ボタンを追加。sitemap / vercel.json の rewrite / sw.js のシェルに登録。ポリシーページでも GTM・CookieYes を読み込み、同意設定を変更可能に。 |
| **v3.7.0** | **AI エージェント対応**。ARD マニフェスト（`/.well-known/ai-catalog.json`・Agentmap・`rel="ai-catalog"`）、WebMCP ツール 4 種（ランキング / MusicBrainz 検索 / 現在の認識結果 / ローカル履歴検索）を追加。DNS-AID（SVCB・DNSSEC）の設定手順を README に追記。 |
| **v3.7.1** | **クッキーポリシー（日英）に Cloudflare Observatory / Web Analytics（実ユーザー計測、クッキー・Local Storage 不使用）を追記**。最終更新日と対象バージョンを更新。 |
| **v3.7.2** | **クッキーポリシーの Cloudflare Observatory（RUM）の文面を確定形に変更**し、EU 圏のアクセスは計測対象外（EU 除外設定）と明記（日英）。 |
| **v3.7.3** | **Service Worker をネットワーク優先に変更**。シェル（HTML / CSS / JS）を常に最新取得し、オフライン時・4 秒無応答時のみキャッシュを返す（デプロイ後に古いページが残る問題を解消）。シェル判定が `endsWith("")` で同一オリジンの全 GET に一致していた不具合を、pathname の完全一致に修正。 |
| **v3.7.4** | **GTM コンテナを `GTM-N3LSJNGV` に変更**（旧 `GTM-N834PZGB`）。Consent Mode v2 の default（全 denied）と `gtm.start` / `gtm.js` 起動イベントは維持。※ 新コンテナ側で CookieYes CMP タグ（Consent Initialization）と Google タグ（`G-5FER8J5KWF`）の設定・公開が必要。 |
| **v3.7.5** | **README の GA4 測定 ID を現行の `G-5FER8J5KWF` に更新**（GTM コンテナ切り替えに伴い GA4 も新アカウントへ移行）。同意管理の節に現行の計測構成を追記。 |
| **v3.7.6** | **不具合修正・整備**。`escapeHtml` が引用符もエスケープするよう修正し、`shareTrack` / プレイリスト追加 / YouTube 切替のインライン `onclick` への文字列埋め込みを data 属性に変更（XSS・構文崩れ対策）。履歴復元時にストリーミングリンクが描画されない不具合、コピーボタンが履歴復元カードで空になる不具合、Esc で比較モーダルが閉じない問題、エクスポートボタンの二重バインドを修正。openapi に `/spotify/playlist` を追加、`LICENSE.md` へのリンク切れ・旧名称「音楽認識ツール」・旧 DB 名・Cloudflare Pages の記述を修正。README のファイル構成とセットアップを現状（Vercel）に更新。Dependabot（GitHub Actions の週次更新）を追加。 |
| **v3.7.7** | **Worker をリポジトリで管理**（`worker/worker.js`・`worker/README.md`）。本番の Worker のコードをもとに、ヘッダーコメントを D1 前提に更新、User-Agent を `Trackora/3.7.7 (+https://trackora.sakaaga.cc/)` に変更（メールアドレスを公開しない）、D1 の初期化を isolate ごとに1回に削減、`/cloud/history` の `limit` 不正値の不具合を修正。CodeQL ワークフロー・`SECURITY.md`・`.vercelignore` を追加。ドキュメント: 目次を全節に更新、お気に入り・クラウド同期・比較・Spotify プレイリスト・PWA の説明を追加、`openapi.json` を実際のレスポンスに合わせて修正（`/cloud/history` は `items`）、`robots.txt` の `Content-Signal` を `User-agent: *` に移動し `CCBot` を Disallow に修正、README の YouTube 件数・シェアカードサイズ・`ACR_HOST` の記述を修正、削除済みの歌詞セクションを除去。 |
| **v3.7.8** | **robots.txt を整理**。学習専用クローラー（GPTBot・ClaudeBot・anthropic-ai・cohere-ai・Google-Extended・Applebot-Extended・CCBot・Bytespider・Meta-ExternalAgent・Diffbot・Omgilibot・Omgili）を `Disallow: /`。検索・回答用（OAI-SearchBot・Claude-SearchBot・Claude-User・Claude-Web・PerplexityBot・YouBot）は `Allow`。Googlebot などの検索エンジンも従来どおり許可。 |
| **v3.7.9** | **robots.txt の学習方針を一部変更**。GPTBot・ClaudeBot・anthropic-ai・Google-Extended・Applebot-Extended を `Allow`（学習・検索ともに利用可）に変更。CCBot・Bytespider・Meta-ExternalAgent・Diffbot・Omgilibot・Omgili・cohere-ai は引き続き `Disallow`。 |
| **v3.8.0** | **YouTube / Spotify / ジャケット / Wikipedia の改善**。YouTube: 自動再生をやめ（クリックしたときだけ再生）、「🎤 歌詞付きで探す」モード（検索ワードに「歌詞 lyrics」）を追加、Space キーの再生/一時停止が効かなかった不具合を修正。ユーザー向けエラー通知（`showUserError`）を追加し、YouTube の読み込み・再生・検索の失敗、プレイリスト追加の失敗に原因別の案内と、再試行・直接開くリンク・不具合報告（GitHub Issue 作成）を表示。Spotify: 2026年2月の Web API 変更（`/me/playlists`・`/playlists/{id}/items`・`items[].item`）に Worker を対応、プレイリスト追加が「Failed to fetch」になる原因だった Worker の未処理例外を JSON エラーに（全体 try/catch）、`playlist-read-private` スコープと保存済み `playlist_id` でプレイリストの重複作成を防止（**Worker の更新と Spotify の再ログインが必要**）。ジャケット: Apple Music → Spotify の多段取得と、取得失敗時の案内。Wikipedia: ベータ版と明記し、アーティスト名のみで検索。クッキーポリシーに `spotify_playlist_id` を追記。 |
| **v3.8.1** | **Vercel のビルド失敗を修正**。`middleware.js` の Markdown テンプレート内に、エスケープされていないバッククォートがあり（v3.7.7 で混入）、`Unexpected "."` で v3.7.7 以降のデプロイがすべて失敗していた。エスケープして修正。再発防止として、JS の構文・JSON の妥当性を push / PR ごとに検査する GitHub Actions（`checks.yml`）を追加。 |
| **v3.8.2** | **MusicBrainz・ジャケット・Spotify の修正**。MusicBrainz を「検索 → ID で詳細取得」の 2 段階にし（検索 API は `inc` を無視していた）、24 時間キャッシュと 503/429 の再試行、作曲者・作詞者の取得を修正、取得失敗時は理由と再試行・検索・報告のリンクを表示。ジャケットの取得元を追加（ブラウザから iTunes / Deezer を JSONP、MusicBrainz の ID から Cover Art Archive）し、ACRCloud の Deezer URL の誤りを修正。Spotify の 403 を原因別に分類（再ログイン／開発モードの Premium 制限／ユーザー管理未登録）して Spotify の詳細を画面に表示、再ログイン完了時に古い案内を消してプレイリストを自動で再読み込み。クッキーポリシーにジャケット取得元（Apple・Deezer・Cover Art Archive）を追記。**Worker の貼り替えが必要**。 |
| **v3.9.0** | **Spotify を API・Premium 不要の方式に変更**（開発モードの API は、アプリ所有者が Premium でないと 403 になるため）。ジャケットは Spotify の oEmbed（直接取得／Worker の `/spotify/oembed` 経由）、プレイリストは履歴の「Spotify リンク一覧」の書き出し（エクスポートの新形式）と、候補カードの「Spotify リンク」コピーに置き換え。履歴に Spotify の曲 ID を保存し、履歴から復元したときに埋め込みプレーヤーと直接リンクも復元。OAuth・プレイリスト自動追加のコードは `SPOTIFY_API_ENABLED = false` で無効化して残す。**Worker の貼り替えが必要**。 |
| **v3.9.1** | **GitHub への push で Cloudflare の Worker を自動デプロイ**（Workers Builds）。`worker/wrangler.jsonc`（Worker 名・D1 `acrcloud-db` のバインディング・`keep_vars`）を追加し、`worker/README.md` に接続手順・設定の考え方を記載。Worker のコードの変更はなし。接続はダッシュボードの「設定 → ビルド」で行う。 |
| **v3.10.0** | **YouTube の候補を 10 件のスクロールリストに**（Worker: `maxResults=10`、`videos.list` で埋め込み可否 `embeddable` を取得）。埋め込み不可の動画はタグ表示し、クリックで YouTube を開く。自動スキップも埋め込み不可を飛ばす。**歌詞付き検索は日本語の「歌詞」で検索**（英語の lyrics はやめ、`relevanceLanguage=ja` / `regionCode=JP`）。 |
| **v3.10.1** | 説明の修正：「歌詞付きで探す」の画面の文言・コードコメントを実際の検索語（日本語の「歌詞」）に統一、API 説明の YouTube 候補数を 10 件に修正、歌詞付き検索と候補リストの解説を追加。 |
| **v3.10.2** | 差別化案を [docs/differentiation.md](docs/differentiation.md) に追加（GitHub のリンクは v3.3.3 で `Sakaaga` に更新済みであることを確認）。 |
| **v3.11.0** | クレジット生成、日本語表記の併記、歌う・弾くリンク、バージョン比較（Worker `POST /versions`）、クラウド同期のオン・オフ（新規はオフ）、再試行ガイドと開始位置指定を追加。新ファイル `features.js`。 |
| **v3.11.1** | Worker から外部 API への全リクエストに共通の User-Agent を付与（ACRCloud・YouTube・Spotify で不足していた分を追加）。UA のバージョンが古いままだった不具合を修正。 |
| **v3.11.2** | User-Agent の連絡先を GitHub プロフィール（https://github.com/Sakaaga）に変更。Wikimedia のポリシー（名前/版 と 連絡先）に合わせた形式。 |
| **v3.12.0** | カラオケ・歌ってみた・弾いてみた を埋め込み YouTube で表示。クレジットは閉じた状態で表示。ジャケットの「開く」「保存」で「開けないURL」になる不具合を修正（配信元ドメインの追加）。バージョン一覧と `POST /versions` を削除。 |
| **v3.13.0** | カラオケ・歌ってみた・弾いてみた を、YouTube 欄の「歌詞付きで探す」と同じチェックリストの並びに変更。MusicBrainz に情報がない曲でも YouTube 欄を表示。 |
| **v3.14.0** | タブの音を約10秒録音して判定する機能と、長い音声・動画からのセットリスト作成（テキスト / CSV）を追加。新ファイル `setlist.js`。 |
| **v4.0.0** | 画面を「認識・ライブラリ・セットリスト・設定」の4タブに再構成。曲情報の比較、みんなの認識ランキング、Spotify プレイリスト連携を削除（Worker の関連エンドポイントも削除）。 |
| **v4.0.1** | 画面の角が四角くなる不具合を修正。テーマ切り替えとショートカットのボタンを、全タブで常に表示するように戻した。 |
| **v4.1.0** | ランディングページを `/` に追加し、アプリを `/app` に移動。仕様は [docs/spec-v4.1.0-lp.md](docs/spec-v4.1.0-lp.md)。 |
| **v4.2.0** | 利用規約とプライバシーポリシーを追加。クラウドの履歴を削除するボタン（`POST /cloud/delete`）を追加。 |
| **v4.2.1** | 全ページにファビコンを設定。利用規約・プライバシーポリシー・クッキーポリシーの連絡先にメールアドレスを追加。 |
| **v4.2.2** | 利用規約を kiyaku.jp の汎用ひな型をもとに、Trackora の実態に合わせて改定。 |
| **v4.2.3** | 利用規約の賠償条項を「賠償しない」を原則に変更（消費者契約の場合の例外あり）。 |
| **v4.2.4** | Worker に許可サイトの限定・送信サイズ上限・回数制限・同期データの検証を追加し、内部情報を応答から除外。CSP の基本項目を追加。起動直後の認識が履歴に残らない不具合を修正。WAF の手順は [docs/security-setup.md](docs/security-setup.md)。 |
| **v4.2.5** | API の URL を `trackora-api.sakaaga.cc` に変更（応答を確認できるまでは旧 URL を使う）。WAF の手順を無料プランの条件に合わせて修正。 |
| **v4.3.0** | 曲名検索、主題歌・OP/ED・劇中歌の確認（`POST /tieup`）、Spotify リンクの MusicBrainz 参照を追加。仕様は [docs/spec-v4.3.0.md](docs/spec-v4.3.0.md)。 |
| **v4.4.0** | 曲名検索を「検索」タブに分離。主題歌の欄を認識結果の下に独立。タブにカーソルを合わせると文字が読めない不具合を修正。 |
| **v4.4.1** | AnimeThemes が日本語の曲名でヒットしない不具合を修正。ローマ字の候補（Apple 米国ストア・MusicBrainz の別名・かな変換）で検索し、手入力でも調べ直せるようにした。 |
| **v4.5.0** | 主題歌の表示を、要約・分類カード・作品画像・開閉できる出典に改善。仕様は [docs/spec-v4.5.0.md](docs/spec-v4.5.0.md)。 |
| **v4.5.1** | 認識結果とセットリストの曲名・アーティスト名を日本語表記にする。ローマ字の曲名は主題歌の判定にだけ使う。 |

---

## ライセンス

本プロジェクトは MIT ライセンスの下で提供されています。詳しくは LICENSE をご覧ください。

---

## 開発環境について

コードの作成はChrome上のClaudeで一旦Web版のVSCodeにいれて**ChromeOS** Chromeでローカルファイルを開いて検証しています。本体が IntelN4020 の メモリ**4 GB** というわけのわからないほどスペックの低い端末を使っています。助けて、めもりたりません、めもりたかいです、かなしいです

---

一部機能ファイルを除き Claude Sonnet 4.5 / Sonnet 4.6 および双方の拡張思考バージョンを使用して生成されました。
