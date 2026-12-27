# Cloudflare ダッシュボードでの追加設定（WAF）

コード側の回数制限（IP ごと、D1 に記録）は v4.2.4 で有効です。WAF を重ねる場合は次の順で設定します。
WAF は `workers.dev` の URL には使えないため、独自ドメインが必要です。画面表示の名称は変わることがあります。

1. Workers & Pages → `acrcloud` → Settings → Domains & Routes → Add → Custom Domain に `api.sakaaga.cc`
2. `https://api.sakaaga.cc/` に接続できることを確認する
3. `main.js` の `WORKER_URL` を `https://api.sakaaga.cc/` に変更する（openapi.json などの URL も同様）
4. sakaaga.cc → Security → WAF → Rate limiting rules で作成
   - 条件: Hostname equals `api.sakaaga.cc`
   - IP ごとに 10 秒あたり 20 リクエストを超えたら Block（無料プランは 1 ルール。期間は 10 秒）
5. 切り替えを確認した後で `workers.dev` の URL を無効にする（`worker/wrangler.jsonc` の `workers_dev` が true のままだと、次のデプロイで再び有効になる）

手順 3 を行う前に 5 を実施すると、アプリが使えなくなります。
