/* Trackora 追加機能（v3.11.0〜）（仕様: docs/spec-v3.11.0.md）
 * クレジット生成 / 日本語表記 / 同期スイッチ / 再試行ガイド
 * 文字列は textContent で入れる（外部データを HTML として解釈しない） */
const TF = (() => {
  const SYNC_KEY = "cloud_sync_enabled";
  // 未設定の場合: 以前に同期した記録があればオン、なければオフ（同意前に何も書き込まない）
  const cloudOn = () => (localStorage.getItem(SYNC_KEY) ?? (localStorage.getItem("cloud_last_sync") ? "1" : "0")) === "1";
  const setCloud = on => {
    localStorage.setItem(SYNC_KEY, on ? "1" : "0");
    const cb = document.getElementById("tfSync");
    if (cb) cb.checked = on;
  };
  const JA = /[\u3040-\u30ff\u4e00-\u9fff]/;
  let seq = 0;   // 曲を切り替えた後に古い応答を反映しないための番号

  function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  const panel = () => document.getElementById("tfPanel");
  const clear = () => { seq++; ytNames = null; panel()?.replaceChildren(); };

  /* 選択中の曲のパネルを作る */
  async function onTrack(m, artist, itunesP, mbP) {
    clear();
    const my = seq, box = panel();
    if (!box) return;
    const t = { title: m.title, artist };
    // ACRCloud が返す日本語表記
    const lang = list => (list || []).find(l => /^ja/i.test(l.code))?.name;
    let ja = { title: lang(m.langs), artist: lang(m.artists?.[0]?.langs), src: "ACRCloud" };

    const card = el("div", "", "card tf-card");
    const jaLine = el("div", "", "tf-ja");
    const credit = el("textarea", "", "tf-credit");
    credit.readOnly = true;
    credit.rows = 6;
    let mb = null;

    const name = () => ({ title: ja.title || t.title, artist: ja.artist || t.artist });
    function render() {
      const n = name();
      ytNames = n;   // カラオケなどの検索に日本語表記を使う
      jaLine.textContent = (ja.title || ja.artist) ? `🇯🇵 ${n.title} / ${n.artist}（${ja.src}）` : "";
      const uniq = key => [...new Set((mb?.works || []).flatMap(w => w[key] || []))].join("、");
      credit.value = [
        ["曲名", n.title], ["アーティスト", n.artist],
        ["作詞", uniq("lyricists")], ["作曲", uniq("composers")],
        ["ISRC", m.external_ids?.isrc || mb?.isrcs?.[0]]
      ].filter(x => x[1]).map(x => `${x[0]}: ${x[1]}`).join("\n");
    }

    const copy = el("button", "📋 クレジットをコピー", "secondary small");
    copy.onclick = () => navigator.clipboard.writeText(credit.value)
      .then(() => showToast("コピーしました", "success"), () => showToast("コピーできませんでした", "error"));
    // クレジットは常に閉じた状態で表示する
    const details = el("details", "", "tf-details");
    details.append(el("summary", "📝 クレジット"), credit, copy,
      el("p", "概要欄用の下書きです。曲の利用許諾にはなりません。", "tf-note"));
    card.append(jaLine, details);
    box.append(card);
    render();

    const [it] = await Promise.all([itunesP, mbP]);
    if (my !== seq) return;
    mb = _cacheGet("mb", t.title, t.artist);
    // MusicBrainz に情報がない曲でも、YouTube 欄とチェックリストを表示する
    if (!mb) fetchAndShowYouTube(t.title, t.artist, null);
    // Apple Music の日本語表記は、長さがほぼ同じ場合だけ採用（別の曲の取り違えを避ける）
    if (!ja.title && it && JA.test(`${it.trackName}${it.artistName}`) &&
        m.duration_ms && it.durationMs && Math.abs(m.duration_ms - it.durationMs) <= 3000) {
      ja = { title: it.trackName, artist: it.artistName, src: "Apple Music" };
    }
    render();
  }

  /* 認識できなかったときの案内と、開始位置を変えた再判定 */
  function onFail(file) {
    clear();
    const box = panel();
    if (!box || !file) return;
    const card = el("div", "", "card tf-card");
    const tips = el("ul");
    ["歌やサビがはっきり聞こえる区間を選ぶ", "録音は音源に近づけ、話し声や雑音を減らす", "3秒で失敗したら 10 秒で録音する"]
      .forEach(s => tips.append(el("li", s)));
    const sec = el("input");
    sec.type = "number"; sec.min = "0"; sec.value = "30"; sec.id = "tfStart";
    const label = el("label", "開始位置（秒） ");
    label.append(sec);
    const go = el("button", "この位置から再判定", "small");
    go.onclick = () => send(file, Math.max(0, Number(sec.value) || 0));
    card.append(el("h4", "🔁 再試行ガイド"), tips, label, go);
    box.append(card);
  }

  /* クラウドに保存した履歴を削除する（端末内の履歴は残す） */
  async function deleteCloud(btn) {
    const id = localStorage.getItem("cloud_user_id");
    if (!id) return showToast("クラウドに保存した履歴はありません", "info");
    if (!confirm("この同期 ID でクラウドに保存した履歴をすべて削除し、同期をオフにします。元に戻せません。よろしいですか？")) return;
    btn.disabled = true;
    setCloud(false);   // 削除中や削除後に再び保存されないようにする
    try {
      const res = await fetch(`${WORKER_URL}cloud/delete`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: id })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      showToast(`クラウドの履歴を削除しました（${json.deleted} 件）`, "success");
    } catch {
      showToast("削除できませんでした。時間をおいて試してください", "error");
    }
    btn.disabled = false;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const del = document.getElementById("cloudDeleteBtn");
    if (del) del.onclick = () => deleteCloud(del);
    const cb = document.getElementById("tfSync");
    if (!cb) return;
    cb.checked = cloudOn();
    cb.onchange = () => setCloud(cb.checked);
  });

  return { onTrack, onFail, clear, cloudOn, setCloud };
})();
