# 🎵 Trackora `v4.10.0`

登録なしで曲がわかる Web アプリ。[アプリ](https://trackora.sakaaga.cc/app) ／ [利用規約](https://trackora.sakaaga.cc/terms.html) ／ [プライバシーポリシー](https://trackora.sakaaga.cc/privacy.html)

## できること
- ファイル・マイク・タブの音から曲を認識、曲名検索
- MusicBrainz の詳細、YouTube（歌詞・カラオケ・歌ってみた・弾いてみた）、試聴、主題歌・OP/ED の確認
- ライブラリ（履歴・お気に入り・フォルダ・タグ・メモ・書き出し・クラウド同期）
- 長い音声からのセットリスト作成
- 曲・フォルダ・セットリストの共有ページ（90日、延長可）

## 構成
| ファイル | 内容 |
|---|---|
| `index.html` `lp.css` | ランディングページ |
| `app.html` `style.css` | アプリの画面（URL は `/app`） |
| `share.js` `share.html` `share-view.js` | 共有ページ |
| `main.js` | 認識・表示・履歴の中心 |
| `features.js` `search.js` `library.js` `setlist.js` `tabs.js` | クレジットと主題歌、曲名検索、ライブラリ、セットリスト、タブ |
| `worker/worker.js` | Cloudflare Worker（API の中継、D1） |
| `tests/` `.github/workflows/` | 自動テストと CI |
| `docs/` | 仕様書と設定手順 |

## セットアップ
- フロントエンド：Vercel がこのリポジトリを配信します
- Worker：Cloudflare の GitHub 連携でデプロイします。シークレット `ACR_ACCESS_KEY` `ACR_ACCESS_SECRET` `ACR_HOST` `YOUTUBE_API_KEY` `SPOTIFY_CLIENT_ID` `SPOTIFY_CLIENT_SECRET` と D1 バインディング `DB` はダッシュボードで設定します
- WAF とドメイン：[docs/security-setup.md](docs/security-setup.md)

## テスト
```bash
node --test tests/worker.test.mjs
pip install playwright && playwright install chromium && python tests/e2e.py
```

API 仕様は [openapi.json](openapi.json)、変更履歴は [CHANGELOG.md](CHANGELOG.md)、脆弱性の報告は [SECURITY.md](SECURITY.md) を参照してください。ライセンスは MIT です。
