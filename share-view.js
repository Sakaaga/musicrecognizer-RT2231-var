// 共有ページの表示（v4.9.0。仕様: docs/spec-v4.9.0.md）。外部の文字は textContent で入れ、HTML として解釈しない
(async () => {
  const API = "https://trackora-api.sakaaga.cc/";
  const $ = id => document.getElementById(id);
  function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function link(text, href) {
    const a = el("a", text);
    a.href = href; a.target = "_blank"; a.rel = "noopener";
    return a;
  }
  async function post(path, body) {
    const res = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json;
  }

  /* ---- ジャケット（iTunes Search API は callback 方式で呼ぶ） ---- */
  let seq = 0, queue = Promise.resolve();
  function itunes(term) {
    return new Promise(resolve => {
      const name = `jacket${++seq}`, script = el("script");
      const done = data => { delete window[name]; script.remove(); resolve(data); };
      window[name] = done;
      script.onerror = () => done(null);
      setTimeout(() => window[name] && done(null), 6000);
      script.src = `https://itunes.apple.com/search?country=JP&lang=ja_jp&media=music&entity=song&limit=1&term=${encodeURIComponent(term)}&callback=${name}`;
      document.head.append(script);
    });
  }
  function jacket(img, x) {
    queue = queue.then(async () => {
      const hit = (await itunes(`${x.title} ${x.artist}`))?.results?.[0];
      const norm = v => String(v || "").toLowerCase().replace(/\s/g, "");
      // 別の曲の画像を出さないよう、曲名が一致する場合だけ表示する
      if (hit?.artworkUrl100 && norm(hit.trackName).startsWith(norm(x.title))) {
        img.src = hit.artworkUrl100.replace("100x100", "200x200");
        img.hidden = false;
      }
      await new Promise(r => setTimeout(r, 500));   // 連続して呼びすぎない
    });
  }

  /* ---- 詳しく（MusicBrainz と主題歌） ---- */
  async function details(x, box, btn) {
    btn.disabled = true;
    box.textContent = "調べています…";
    const song = { title: x.title, artist: x.artist };
    const [mb, tie] = await Promise.allSettled([post("musicbrainz", song), post("tieup", song)]);
    box.replaceChildren();
    const r = mb.value?.recording;
    if (r) {
      const names = key => [...new Set((r.works || []).flatMap(w => w[key] || []))].join("、");
      [["アルバム", r.release_title], ["リリース日", r.release_date], ["作詞", names("lyricists")], ["作曲", names("composers")],
        ["ジャンル", (r.genres || []).map(g => g.name).join("、")], ["ISRC", r.isrcs?.[0]]]
        .filter(v => v[1]).forEach(v => box.append(el("div", `${v[0]}: ${v[1]}`)));
      box.append(link("MusicBrainz で見る", `https://musicbrainz.org/recording/${encodeURIComponent(r.id)}`));
    } else box.append(el("div", "MusicBrainz の情報はありません"));
    const items = tie.value?.items || [];
    items.forEach(i => {
      const row = el("div", `📺 ${i.category}${i.work ? `『${i.work}』` : ""}${i.usage} `);
      if (i.url) row.append(link(i.source === "Wikipedia" ? "Wikipedia（CC BY-SA 4.0）" : i.source, i.url));
      box.append(row);
    });
    if (!items.length) box.append(el("div", tie.status === "fulfilled" ? "主題歌の情報は見つかりませんでした" : "主題歌の情報を取得できませんでした"));
    if (mb.status === "rejected" || tie.status === "rejected") btn.disabled = false;   // 失敗したときは再試行できる
  }

  /* ---- 見た人のライブラリに保存（アプリと同じ IndexedDB） ---- */
  const openDb = () => new Promise((resolve, reject) => {
    const req = indexedDB.open("music-history", 2);
    req.onupgradeneeded = () => {
      // main.js と同じ構造で作る（先にこのページで作られても、アプリが使えるように）
      const d = req.result;
      const store = d.objectStoreNames.contains("items") ? req.transaction.objectStore("items")
        : d.createObjectStore("items", { keyPath: "id", autoIncrement: true });
      if (!store.indexNames.contains("starred")) store.createIndex("starred", "starred", { unique: false });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  async function saveSongs(songs, folder, btn) {
    btn.disabled = true;
    try {
      const db = await openDb();
      const tx = db.transaction("items", "readwrite"), store = tx.objectStore("items");
      let added = 0;
      store.getAll().onsuccess = e => {
        const have = new Set(e.target.result.map(i => `${i.title}\n${i.artist}`));
        songs.forEach(x => {
          const key = `${x.title}\n${x.artist}`;
          if (have.has(key)) return;
          have.add(key);
          store.add({ title: x.title, artist: x.artist, memo: x.memo || "", folder, confidence: null, time: Date.now() });
          added++;
        });
      };
      tx.oncomplete = () => { btn.textContent = added ? `✅ ${added} 曲を保存しました` : "✅ 保存済みです"; db.close(); };
      tx.onerror = () => { btn.textContent = "保存できませんでした"; btn.disabled = false; };
    } catch {
      btn.textContent = "このブラウザでは保存できません";
    }
  }

  /* ---- 表示 ---- */
  try {
    const page = await post("share", { id: location.pathname.split("/").pop() });
    const folder = page.title.slice(0, 200);
    $("title").textContent = page.title;
    $("info").textContent = `${page.items.length} 曲　${new Date(page.expires * 1000).toLocaleDateString("ja-JP")} まで公開`;
    const seen = new IntersectionObserver(entries => entries.filter(e => e.isIntersecting).forEach(e => {
      seen.unobserve(e.target);
      jacket(e.target.querySelector("img"), page.items[e.target.dataset.index]);
    }));
    const all = el("button", "➕ 全部ライブラリに保存", "song-btn");
    all.onclick = () => saveSongs(page.items, folder, all);
    $("info").after(all);
    $("items").replaceChildren(...page.items.map((x, index) => {
      const li = el("li", "", "song");
      li.dataset.index = index;
      const img = el("img");
      img.alt = ""; img.hidden = true;
      const body = el("div"), box = el("div", "", "song-detail");
      const more = el("button", "詳しく", "song-btn"), save = el("button", "➕ 保存", "song-btn");
      more.onclick = () => details(x, box, more);
      save.onclick = () => saveSongs([x], folder, save);
      body.append(link(`${x.time ? `${x.time} ` : ""}${x.title} / ${x.artist}`,
        `https://www.youtube.com/results?search_query=${encodeURIComponent(`${x.title} ${x.artist}`)}`));
      if (x.memo) body.append(el("div", x.memo));
      body.append(more, save, box);
      li.append(img, body);
      seen.observe(li);
      return li;
    }));
  } catch {
    $("title").textContent = "ページが見つかりません";
    $("info").textContent = "削除されたか、公開期限が切れています。";
  }
})();
