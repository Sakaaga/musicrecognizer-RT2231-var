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
  const clear = () => {
    seq++; ytNames = null;
    panel()?.replaceChildren();
    document.getElementById("tieupBox")?.replaceChildren();
    const section = document.getElementById("tieupSection");
    if (section) section.style.display = "none";
  };

  /* 認識結果（ローマ字のことがある）を日本語の表記に置き換える。元の表記は m.romaji に残し、主題歌の判定に使う。
   * ACRCloud の日本語表記 → Apple Music（日本）の長さがほぼ同じ曲、の順。確認できなければ変えない */
  async function japanize(list) {
    const lang = x => (x || []).find(l => /^ja/i.test(l.code))?.name;
    await Promise.all((list || []).slice(0, 5).map(async m => {
      const artist = m.artists?.[0];
      if (!m.title || JA.test(m.title)) return;
      let title = lang(m.langs), name = lang(artist?.langs);
      if (!title) {
        try {
          const term = encodeURIComponent(`${m.title} ${artist?.name || ""}`);
          const found = await Promise.race([
            jsonp(`https://itunes.apple.com/search?country=JP&lang=ja_jp&media=music&entity=song&limit=5&term=${term}`),
            new Promise(resolve => setTimeout(() => resolve({}), 4000))   // 結果表示を待たせすぎない
          ]);
          const hit = (found.results || []).find(t => m.duration_ms && Math.abs(t.trackTimeMillis - m.duration_ms) <= 3000);
          // 海外の曲がカタカナ表記にならないよう、曲名が日本語の場合か日本の曲（ISRC が JP）の場合に限る
          if (hit && (JA.test(hit.trackName) || /^JP/i.test(m.external_ids?.isrc || ""))) {
            title = hit.trackName;
            name = name || hit.artistName;
          }
        } catch { /* 元の表記のまま表示する */ }
      }
      if (title && title !== m.title) { m.romaji = m.title; m.title = title; }
      if (name && artist) artist.name = name;
    }));
    return list;
  }

  /* 選択中の曲のパネルを作る */
  async function onTrack(m, artist, itunesP, mbP) {
    clear();
    const my = seq, box = panel();
    if (!box) return;
    const t = { title: m.title, artist, romaji: m.romaji };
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
    const share = el("button", "🔗 共有ページを作る", "secondary small");
    share.onclick = () => { const n = name(); Share.open("track", n.title, [n]); };
    card.append(jaLine, details, share);
    const tie = el("button", "📺 主題歌・OP/EDを調べる", "secondary small");
    const tieOut = el("div", "", "tf-tieup");
    tie.onclick = () => loadTieup(name(), t, tie, tieOut, my);
    document.getElementById("tieupBox").append(tie, tieOut);
    document.getElementById("tieupSection").style.display = "";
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

    // Spotify の曲 ID がない場合は、MusicBrainz に登録された URL を使う
    const spotify = (mb?.urls || []).map(u => u.url).find(u => /^https:\/\/open\.spotify\.com\/(intl-[a-z]+\/)?track\//.test(u || ""));
    const root = document.querySelector("#result .candidate-active") || document.getElementById("result");
    const link = root?.querySelector(".stream-spotify:not(.stream-spotify-direct)");
    if (spotify && link) {
      link.href = spotify;
      link.title = "Spotify で開く（MusicBrainz の登録リンク）";
      link.classList.add("stream-spotify-direct");
    }
  }

  /* 要約と、分類ごとのカードを作る */
  function renderTieup(out, items, link) {
    out.replaceChildren();
    const label = x => `${x.category}${x.work ? `『${x.work}』` : ""}${x.usage}`;
    const summary = [...new Set(items.filter(x => x.work && x.category !== "サウンドトラック").map(label))].slice(0, 5);
    if (summary.length) {
      const box = el("div", "", "tie-summary");
      summary.forEach(text => box.append(el("strong", text)));
      out.append(box);
    }
    ["アニメ", "ドラマ", "映画", "CM", "ゲーム", "サウンドトラック", "その他"].forEach(category => {
      const group = items.filter(x => x.category === category);
      if (!group.length) return;
      const grid = el("div", "", "tie-grid");
      group.forEach(x => {
        const card = el("div", "", "tie-card");
        if (x.image && /^https:\/\//.test(x.image)) {
          const img = el("img");
          img.src = x.image; img.alt = x.work; img.loading = "lazy";
          img.onerror = () => img.remove();
          card.append(img);
        }
        const body = el("div");
        body.append(el("span", x.usage, "tie-badge"), el("b", x.work || "作品名を判別できません"));
        if (x.year) body.append(el("span", `${x.year}年`, "tf-note"));
        if (x.quotes) {
          const more = el("details");
          more.append(el("summary", "Wikipedia の記述を見る"), ...x.quotes.map(t => el("p", t)),
            link(`出典: Wikipedia「${x.page}」（CC BY-SA 4.0）`, x.url));
          body.append(more);
        } else if (x.url) body.append(link(x.source, x.url));
        card.append(body);
        grid.append(card);
      });
      out.append(el("h4", category), grid);
    });
  }

  /* 主題歌・OP/ED・劇中歌の情報を表示する */
  async function loadTieup(shown, original, btn, out, my, romaji) {
    btn.disabled = true;
    out.textContent = "調べています…";
    const link = (text, href) => { const a = el("a", text); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a; };
    try {
      const res = await fetch(`${WORKER_URL}tieup`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: shown.title, artist: shown.artist, alt_title: original.romaji || original.title, romaji })
      });
      const json = await res.json();
      if (my !== seq) return;
      if (!json.success) throw new Error(json.error);
      const albums = [...new Set((_cacheGet("mb", original.title, original.artist)?.releases || [])
        .map(r => r.title).filter(x => /soundtrack|サウンドトラック|\bOST\b/i.test(x || "")))];
      const items = [...json.items, ...albums.map(x => ({ category: "サウンドトラック", usage: "収録", work: x, source: "MusicBrainz" }))];
      renderTieup(out, items, link);
      if (!items.length) out.textContent = "情報が見つかりませんでした（使われていないとは限りません）";
      if (json.failed.length) out.append(el("p", `取得できなかった情報源: ${json.failed.join("、")}`, "tf-note"));
      else out.append(el("p", "自動で集めて分類した情報です。同名の別の曲や、誤った分類が混ざることがあります。", "tf-note"));
      // アニメが見つからないときは、ローマ字の曲名を入れて調べ直せる
      if (!json.items.some(x => x.source === "AnimeThemes")) {
        const input = el("input");
        input.type = "text";
        input.placeholder = "ローマ字の曲名（例: Gurenge）";
        input.setAttribute("aria-label", "ローマ字の曲名");
        const again = el("button", "この表記でアニメを調べ直す", "secondary small");
        again.onclick = () => { if (input.value.trim()) loadTieup(shown, original, btn, out, my, input.value.trim()); };
        out.append(el("p", `AnimeThemes で調べた曲名: ${(json.searched || []).join(" / ")}`, "tf-note"), input, again);
      }
    } catch {
      if (my !== seq) return;
      out.textContent = "取得できませんでした。時間をおいて試してください";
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

  return { onTrack, onFail, clear, cloudOn, setCloud, japanize };
})();
