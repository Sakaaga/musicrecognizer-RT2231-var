// Worker の不正利用対策のテスト（外部通信はしない）。実行: node --test tests/worker.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const copy = join(mkdtempSync(join(tmpdir(), "w-")), "worker.mjs");
copyFileSync(new URL("../worker/worker.js", import.meta.url), copy);
const { default: worker } = await import(pathToFileURL(copy));

const counts = {};
const DB = {
  prepare: sql => ({
    args: [], bind(...a) { this.args = a; return this; },
    async run() { return { meta: { changes: 0 } }; },
    async all() { return { results: [] }; },
    async first() { return sql.includes("rate_limit") ? { n: (counts[this.args[0]] = (counts[this.args[0]] || 0) + 1) } : { id: 1 }; }
  }),
  batch: async () => [], exec: async () => {}
};
const post = async (path, body, headers = {}) =>
  (await worker.fetch(new Request(`https://x${path}`, { method: "POST", headers, body }), { DB }, { waitUntil() {} })).json();
const sync = JSON.stringify({ user_id: "123e4567-e89b-12d3-a456-426614174000", title: "t", artist: "a" });

test("許可していないサイトは拒否", async () => {
  assert.equal((await post("/cloud/sync", sync, { Origin: "https://evil.example" })).error, "origin_not_allowed");
});
test("本番サイトからは保存できる", async () => {
  assert.equal((await post("/cloud/sync", sync, { Origin: "https://trackora.sakaaga.cc" })).success, true);
});
test("不正な同期 ID を拒否", async () => {
  assert.equal((await post("/cloud/sync", JSON.stringify({ user_id: "x", title: "t", artist: "a" }))).error, "invalid_params");
});
test("大きすぎる本文を拒否", async () => {
  assert.equal((await post("/", "x", { "Content-Length": "2000000" })).error, "file_too_large");
  assert.equal((await post("/itunes", "{}", { "Content-Length": "30000" })).error, "body_too_large");
});
test("回数制限", async () => {
  let last;
  for (let i = 0; i < 61; i++) last = await post("/cloud/sync", sync, { "CF-Connecting-IP": "192.0.2.1" });
  assert.equal(last.error, "rate_limited");
});

test("共有ページ: 作成・表示・延長・削除とトークン確認", async () => {
  const rows = new Map();
  const db = { prepare: sql => ({
    a: [], bind(...x) { this.a = x; return this; },
    async run() {
      if (sql.startsWith("INSERT INTO shares")) { const [id, title, data, token_hash, expires] = this.a; rows.set(id, { title, data, token_hash, expires }); }
      if (sql.startsWith("UPDATE shares")) rows.get(this.a[1]).expires = this.a[0];
      if (sql.startsWith("DELETE FROM shares WHERE id")) rows.delete(this.a[0]);
      return {};
    },
    async first() { return rows.get(this.a[0]) || null; }
  }) };
  const call = async (path, body) =>
    (await worker.fetch(new Request(`https://x${path}`, { method: "POST", body: JSON.stringify(body) }), { DB: db }, {})).json();
  const made = await call("/share/create", { agreed: true, kind: "track", title: "t", items: [{ title: "曲", artist: "人", secret: "x" }] });
  assert.equal(made.success, true);
  assert.deepEqual((await call("/share", { id: made.id })).items, [{ title: "曲", artist: "人" }]);
  assert.equal((await call("/share/delete", { id: made.id, token: "wrong" })).error, "forbidden");
  assert.ok((await call("/share/extend", { id: made.id, token: made.token })).expires > made.expires);
  assert.equal((await call("/share/delete", { id: made.id, token: made.token })).success, true);
  assert.equal((await call("/share", { id: made.id })).error, "not_found");
});
