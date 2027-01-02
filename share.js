/* Trackora v4.7.0: 共有ページの作成と管理（仕様: docs/spec-v4.7.0.md）
 * 削除用トークンはこの端末の localStorage("shares") にだけ保存する */
const Share = (() => {
  const $ = id => document.getElementById(id);
  const load = () => { try { return JSON.parse(localStorage.getItem("shares")) || []; } catch { return []; } };
  const save = list => { localStorage.setItem("shares", JSON.stringify(list)); render(); };
  const urlOf = id => `${location.origin}/s/${id}`;
  const day = sec => new Date(sec * 1000).toLocaleDateString("ja-JP");
  function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  async function api(action, body) {
    const res = await fetch(`${WORKER_URL}share${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json;
  }

  /* 公開前の確認画面。items: [{title, artist, time?, memo?}] */
  function open(kind, title, items) {
    if (!items.length) return showToast("共有する曲がありません", "info");
    const list = items.slice(0, 300);
    const box = el("dialog", "", "share-dialog");
    const name = el("input", "", "af-input");
    name.value = title.slice(0, 100); name.maxLength = 100; name.setAttribute("aria-label", "ページの名前");
    const preview = el("ul");
    list.forEach(x => preview.append(el("li", `${x.time ? `${x.time} ` : ""}${x.title} / ${x.artist}`)));
    const memo = el("input"); memo.type = "checkbox";
    const memoLabel = el("label"); memoLabel.append(memo, " メモも公開する");
    const agree = el("input"); agree.type = "checkbox"; agree.className = "share-agree";
    const terms = el("a", "共有ページ利用規約"); terms.href = "/share-terms.html"; terms.target = "_blank"; terms.rel = "noopener";
    const agreeLabel = el("label"); agreeLabel.append(agree, " ", terms, " に同意する");
    const go = el("button", "公開する", "small"), close = el("button", "閉じる", "secondary small"), out = el("div");
    close.onclick = () => box.remove();
    go.disabled = true;   // 同意するまで公開できない
    agree.onchange = () => { go.disabled = !agree.checked; };
    go.onclick = async () => {
      go.disabled = true;
      try {
        const sent = list.map(x => ({ title: x.title, artist: x.artist, time: x.time, memo: memo.checked ? x.memo : undefined }));
        const r = await api("/create", { kind, title: name.value.trim() || title, items: sent, agreed: agree.checked });
        save([{ id: r.id, token: r.token, title: name.value.trim() || title, expires: r.expires }, ...load()]);
        const a = el("a", urlOf(r.id)); a.href = urlOf(r.id); a.target = "_blank"; a.rel = "noopener";
        const copy = el("button", "URL をコピー", "secondary small");
        copy.onclick = () => navigator.clipboard.writeText(urlOf(r.id)).then(() => showToast("コピーしました", "success"));
        out.replaceChildren(el("p", `公開しました（${day(r.expires)} まで）`), a, copy);
      } catch {
        out.textContent = "公開できませんでした。時間をおいて試してください";
        go.disabled = false;
      }
    };
    box.append(el("h4", "共有ページを作る"), name, el("p", "URL を知る人は誰でも見られます。個人情報が含まれていないか確認してください。", "tf-note"), preview);
    if (list.some(x => x.memo)) box.append(memoLabel);
    box.append(agreeLabel, go, close, out);
    document.body.append(box);
    box.showModal();
  }

  /* 設定タブの「作った共有ページ」 */
  function render() {
    const box = $("shareList");
    if (!box) return;
    const now = Date.now() / 1000;
    const list = load().filter(s => s.expires > now);
    box.replaceChildren(...list.map(s => {
      const row = el("div", "", "share-row");
      const a = el("a", `${s.title}（${day(s.expires)} まで）`); a.href = urlOf(s.id); a.target = "_blank"; a.rel = "noopener";
      const ext = el("button", "30日延長", "secondary small"), del = el("button", "削除", "secondary small");
      ext.onclick = async () => {
        try {
          const r = await api("/extend", { id: s.id, token: s.token });
          save(load().map(x => x.id === s.id ? { ...x, expires: r.expires } : x));
          showToast(`${day(r.expires)} まで延長しました`, "success");
        } catch { showToast("延長できませんでした", "error"); }
      };
      del.onclick = async () => {
        if (!confirm("この共有ページを削除しますか？")) return;
        try { await api("/delete", { id: s.id, token: s.token }); save(load().filter(x => x.id !== s.id)); }
        catch { showToast("削除できませんでした", "error"); }
      };
      row.append(a, ext, del);
      return row;
    }));
    if (!list.length) box.textContent = "まだありません";
  }

  /* ライブラリで選んでいるフォルダの曲を集める */
  function folder() {
    const name = $("folderFilter").value;
    if (!name) return showToast("共有するフォルダを選んでください", "info");
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => open("folder", name, req.result.filter(x => x.folder === name));
  }

  /* お気に入り（⭐）の曲だけを集める。同じ曲は 1 回にまとめる */
  function favorites() {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => {
      const songs = new Map(req.result.filter(x => x.starred).map(x => [`${x.title}\n${x.artist}`, x]));
      if (!songs.size) return showToast("お気に入りの曲がありません。履歴の ☆ を押して登録してください", "info");
      open("folder", "お気に入りの曲", [...songs.values()]);
    };
  }

  /* セットリストは、画面で手直しした内容（時刻 曲名 / アーティスト）をそのまま使う */
  function setlist() {
    const items = $("slResult").value.split("\n").filter(Boolean).map(line => {
      const m = line.match(/^(\d+:\d{2}:\d{2})?\s*(.*)$/), at = m[2].lastIndexOf(" / ");
      return { time: m[1], title: at < 0 ? m[2] : m[2].slice(0, at), artist: at < 0 ? "" : m[2].slice(at + 3) };
    });
    open("setlist", "セットリスト", items);
  }

  document.addEventListener("DOMContentLoaded", () => {
    if ($("shareFolderBtn")) $("shareFolderBtn").onclick = folder;
    if ($("shareFavBtn")) $("shareFavBtn").onclick = favorites;
    if ($("shareSetlistBtn")) $("shareSetlistBtn").onclick = setlist;
    render();
  });
  return { open };
})();
