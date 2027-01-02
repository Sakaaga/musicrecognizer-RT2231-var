# 変更履歴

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
| **v4.6.0** | ライブラリ（フォルダ・タグ・メモ）、自動テスト、全 POST の回数制限と本文上限を追加。変更履歴を README から分離。 |
| **v4.6.1** | API を `trackora-api.sakaaga.cc` だけにし、旧 `workers.dev` の URL を削除・無効化。 |
| **v4.7.0** | 共有ページ（曲・フォルダ・セットリスト）を追加。仕様は [docs/spec-v4.7.0.md](docs/spec-v4.7.0.md)。 |
| **v4.7.1** | iPhone で mp3 を選べない・読み込めない場合への対策（ファイル選択の拡張子指定、デコードの代替処理）。 |
| **v4.8.0** | お気に入りの曲だけを共有ページにできるようにした。 |
| **v4.9.0** | 共有ページにジャケット、MusicBrainz の情報、主題歌・OP/ED、ライブラリへの保存を追加。 |
| **v4.10.0** | 共有ページ利用規約を追加し、公開前の同意を必須にした。 |
| **v4.10.1** | 共有ページ利用規約の禁止事項の対象を、ページ名とメモだけにした。 |
