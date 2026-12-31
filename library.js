/* Trackora v4.6.0: ライブラリ（フォルダ・タグ・メモ）。仕様: docs/spec-v4.6.0.md
 * 値は履歴の項目に持たせ、端末内の IndexedDB だけに保存する */
const Library = (() => {
  const $ = id => document.getElementById(id);
  const reload = () => loadHistory($("historySearch")?.value || "");
  const text = item => `${item.title} ${item.artist} ${item.folder || ""} ${(item.tags || []).join(" ")} ${item.memo || ""}`.toLowerCase();

  /* 検索語とフォルダの絞り込みに一致するか */
  function matches(item, term) {
    const folder = $("folderFilter")?.value || "";
    return (!folder || item.folder === folder) && (!term || text(item).includes(term.toLowerCase()));
  }

  /* フォルダの選択肢を作り直す */
  function refreshFolders() {
    const select = $("folderFilter");
    if (!select || !db) return;
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => {
      const current = select.value;
      const names = [...new Set(req.result.map(x => x.folder).filter(Boolean))].sort();
      select.replaceChildren(new Option("すべてのフォルダ", ""), ...names.map(n => new Option(n, n)));
      select.value = names.includes(current) ? current : "";
    };
  }

  function field(label, value) {
    const wrap = document.createElement("label");
    wrap.className = "af-label";
    const input = document.createElement("input");
    input.className = "af-input";
    input.value = value;
    input.maxLength = 200;
    wrap.append(label, input);
    return { wrap, input };
  }

  /* 履歴の 1 件に、情報の表示と編集ボタンを足す（文字列は textContent / value で入れる） */
  function decorate(row, item) {
    const info = row.querySelector(".history-item-info");
    const meta = [item.folder && `📁 ${item.folder}`, ...(item.tags || []).map(t => `#${t}`), item.memo && `📝 ${item.memo}`].filter(Boolean);
    if (meta.length) {
      const line = document.createElement("div");
      line.className = "history-item-meta";
      line.textContent = meta.join(" ");
      info.append(line);
    }
    const edit = document.createElement("button");
    edit.className = "secondary small lib-edit";
    edit.textContent = "✏️";
    edit.setAttribute("aria-label", "フォルダ・タグ・メモを編集");
    edit.onclick = () => {
      if (row.nextElementSibling?.className === "lib-form") return row.nextElementSibling.remove();
      const form = document.createElement("div");
      form.className = "lib-form";
      const folder = field("フォルダ", item.folder || ""), tags = field("タグ（カンマ区切り）", (item.tags || []).join(", ")), memo = field("メモ", item.memo || "");
      const save = document.createElement("button");
      save.className = "small lib-save";
      save.textContent = "保存";
      save.onclick = () => {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        store.get(item.id).onsuccess = e => {
          if (!e.target.result) return;
          store.put({ ...e.target.result, folder: folder.input.value.trim(), memo: memo.input.value.trim(),
            tags: tags.input.value.split(/[,、]/).map(t => t.trim()).filter(Boolean) });
        };
        tx.oncomplete = () => { reload(); refreshFolders(); };
      };
      form.append(folder.wrap, tags.wrap, memo.wrap, save);
      row.after(form);
    };
    row.querySelector(".history-item-delete").before(edit);
  }

  /* 曲名検索で選んだ曲を、利用者の操作で追加する */
  function add(title, artist, btn) {
    if (!db) return showToast("準備中です。少し待ってから押してください", "info");
    addHistory({ title, artist, confidence: null, time: Date.now() });
    btn.disabled = true;
    btn.textContent = "✅ 追加しました";
  }

  document.addEventListener("DOMContentLoaded", () => {
    const select = $("folderFilter");
    if (!select) return;
    select.onchange = reload;
    select.onfocus = refreshFolders;
    document.querySelector('.app-tab[data-go="library"]')?.addEventListener("click", refreshFolders);
  });

  return { matches, decorate, add };
})();
