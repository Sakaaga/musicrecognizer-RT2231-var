/* Trackora v4.0.0: タブ切り替え（仕様: docs/spec-v4.0.0.md）
 * 各 <section data-tab> のうち、body[data-tab] と一致するものだけを CSS で表示する */
(() => {
  const TABS = ["recognize", "search", "library", "setlist", "settings"];
  function show(name) {
    const tab = TABS.includes(name) ? name : "recognize";
    document.body.dataset.tab = tab;
    document.querySelectorAll(".app-tab").forEach(b => b.setAttribute("aria-current", b.dataset.go === tab ? "page" : "false"));
    history.replaceState(null, "", tab === "recognize" ? location.pathname + location.search : `#${tab}`);
    // 非表示中は幅が 0 で統計グラフを描けないため、開いたときに描き直す
    if (tab === "library" && typeof db !== "undefined" && db) loadHistory(document.getElementById("historySearch")?.value || "");
  }
  // 以前の Spotify プレイリスト連携で保存した値は使わないので消す
  ["spotify_access_token", "spotify_token_expires_at", "spotify_auth_state"].forEach(k => localStorage.removeItem(k));
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".app-tab").forEach(b => { b.onclick = () => show(b.dataset.go); });
    // 履歴の曲を開く・録音を始めるときは、結果が見える「認識」へ移る
    document.getElementById("history")?.addEventListener("click", e => { if (e.target.closest(".history-item-info")) show("recognize"); });
    document.getElementById("recBtn")?.addEventListener("click", () => show("recognize"));
    window.addEventListener("hashchange", () => show(location.hash.slice(1)));
    show(location.hash.slice(1));
  });
})();
