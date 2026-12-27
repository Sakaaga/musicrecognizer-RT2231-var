# セキュリティポリシー

## 脆弱性の報告

脆弱性を見つけた場合は、公開の Issue ではなく、GitHub の
[Private vulnerability reporting](https://github.com/Sakaaga/musicrecognizer-RT2231-var/security/advisories/new)
から非公開で報告してください。

## 対象

- フロントエンド（`index.html` / `app.html` / `main.js` など）と、Cloudflare Worker（`worker/worker.js`）
- API キーは Worker の環境変数（シークレット）にあり、リポジトリには含まれません

## 対応方針

報告を受けたら、内容を確認し、修正版をリリースします。個人情報（氏名・メールアドレス等）は保存していません。
