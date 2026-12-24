/* Trackora v3.11.0 追加機能（仕様: docs/spec-v3.11.0.md）
 * クレジット生成 / 日本語表記 / 歌う・弾くリンク / バージョン比較 / 同期スイッチ / 再試行ガイド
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
  const clear = () => { seq++; panel()?.replaceChildren(); };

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
    const links = el("div", "", "tf-row");
    const credit = el("textarea", "", "tf-credit");
    credit.readOnly = true;
    credit.rows = 6;
    let mb = null;

    const name = () => ({ title: ja.title || t.title, artist: ja.artist || t.artist });
    function render() {
      const n = name();
      jaLine.textContent = (ja.title || ja.artist) ? `🇯🇵 ${n.title} / ${n.artist}（${ja.src}）` : "";
      links.replaceChildren(...["カラオケ", "歌ってみた", "弾いてみた"].map(word => {
        const a = el("a", `${word}を探す`, "mb-link");
        a.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${n.title} ${n.artist} ${word}`)}`;
        a.target = "_blank";
        a.rel = "noopener";
        return a;
      }));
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
    const ver = el("button", "🔀 バージョンを見る", "secondary small");
    const verList = el("div", "", "tf-versions");
    ver.onclick = () => loadVersions(t, mb, ver, verList, my);

    card.append(el("h4", "📝 クレジット"), jaLine, credit, copy,
      el("p", "概要欄用の下書きです。曲の利用許諾にはなりません。", "tf-note"),
      el("h4", "🎤 歌う・弾く"), links, ver, verList);
    box.append(card);
    render();

    const [it] = await Promise.all([itunesP, mbP]);
    if (my !== seq) return;
    mb = _cacheGet("mb", t.title, t.artist);
    // Apple Music の日本語表記は、長さがほぼ同じ場合だけ採用（別の曲の取り違えを避ける）
    if (!ja.title && it && JA.test(`${it.trackName}${it.artistName}`) &&
        m.duration_ms && it.durationMs && Math.abs(m.duration_ms - it.durationMs) <= 3000) {
      ja = { title: it.trackName, artist: it.artistName, src: "Apple Music" };
    }
    render();
  }

  async function loadVersions(t, mb, btn, out, my) {
    btn.disabled = true;
    out.textContent = "検索中…";
    try {
      const res = await fetch(`${WORKER_URL}versions`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: t.title, artist: t.artist, work_id: mb?.works?.[0]?.id })
      });
      const json = await res.json();
      if (my !== seq) return;
      if (!json.success) throw new Error(json.error);
      out.replaceChildren(...json.versions.map(v => {
        const a = el("a", `［${v.kind}${v.same_work ? "・同一作品" : ""}］${v.title} / ${v.artist}`, "tf-version");
        a.href = `https://musicbrainz.org/recording/${encodeURIComponent(v.id)}`;
        a.target = "_blank";
        a.rel = "noopener";
        return a;
      }));
      if (!json.versions.length) out.textContent = "見つかりませんでした";
    } catch {
      out.textContent = "取得できませんでした（Worker の更新直後は少し待ってください）";
      btn.disabled = false;
    }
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

  document.addEventListener("DOMContentLoaded", () => {
    const cb = document.getElementById("tfSync");
    if (!cb) return;
    cb.checked = cloudOn();
    cb.onchange = () => setCloud(cb.checked);
  });

  return { onTrack, onFail, clear, cloudOn, setCloud };
})();
