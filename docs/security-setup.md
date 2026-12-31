# Cloudflare ダッシュボードでの追加設定（WAF）

コード側の回数制限（IP ごと、D1 に記録）は有効です。WAF はその手前で急な連続アクセスを止めます。画面表示の名称は変わることがあります。

## 1. 独自ドメインを割り当てる
1. Workers & Pages → `acrcloud` → 設定 → ドメインとルート → 追加 → カスタムドメインに `trackora-api.sakaaga.cc`
2. ブラウザで `https://trackora-api.sakaaga.cc/` を開き、`method_not_allowed` と表示されれば完了。アプリは次の読み込みから自動でこの URL を使う

## 2. レート制限ルール（sakaaga.cc → セキュリティルール → レート制限ルール）
無料プランで条件に使えるのは「URI パス」と「確認済みボット」だけで、ホスト名は指定できない。
そのため、このルールは sakaaga.cc の他のサイトの同じパス（特に `/`）にも適用される。

| 項目 | 設定値 |
|---|---|
| ルール名 | `trackora-api` |
| フィールド / オペレーター / 値 | URI パス / 等しい / `/` |
| OR で追加 | URI パス / 等しい / `/youtube` |
| OR で追加 | URI パス / 等しい / `/cloud/sync` |
| 同じ特性 | IP（固定） |
| リクエスト / 期間 | 20 / 10 秒 |
| アクション | ブロック |
| 期間（ブロック） | 10 秒 |
| ステータス | アクティブ |

## 独自ドメインで「Just a moment...」が出る場合
2026-12-30 の CI からの確認では HTTP 403 の確認画面が返った。アプリの通信は確認画面に応答できないため、この状態では旧 URL が使われ続ける。
sakaaga.cc → セキュリティ → イベント（または分析）で、ブロックした機能を確認する。
「Bot Fight Mode」なら、セキュリティ → 設定（ボット）でオフにする（無料プランでは WAF ルールで除外できない）。
直った後、GitHub の Actions → API check → Run workflow で確認する。

## 3. workers.dev（v4.6.1 で無効化済み）
`worker/wrangler.jsonc` の `workers_dev` と `preview_urls` を false にしている。API は独自ドメインだけで受ける。
独自ドメインに問題が起きて戻す場合は、`workers_dev` を true にして再デプロイし、`main.js` の `WORKER_URL` を旧 URL に変更する。
