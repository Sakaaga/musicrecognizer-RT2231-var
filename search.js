/* Trackora v4.3.0: 曲名検索（仕様: docs/spec-v4.3.0.md）
 * 選んだ曲は認識結果と同じ形にして showResult へ渡す。fromSearch の曲は履歴に保存しない */
(() => {
  const $ = id => document.getElementById(id);
  let seq = 0;

  function choose(t) {
    document.querySelector('.app-tab[data-go="recognize"]').click();   // 詳細は認識タブに表示する
    const fp = $("fingerprintSection");
    if (fp) fp.style.display = "none";
    showResult([{
      fromSearch: true,
      title: t.trackName,
      artists: [{ name: t.artistName }],
      album: { name: t.collectionName || "" },
      duration_ms: t.trackTimeMillis,
      release_date: (t.releaseDate || "").slice(0, 10),
      genres: t.primaryGenreName ? [{ name: t.primaryGenreName }] : []
    }]);
    $("result").scrollIntoView({ behavior: "smooth" });
  }

  async function search() {
    const term = $("songQuery").value.trim(), box = $("songResults"), my = ++seq;
    if (!term) return;
    box.textContent = "検索中…";
    try {
      // main.js の jsonp を使う（iTunes Search API は callback に対応。fetch はブラウザによって失敗する）
      const list = (await jsonp(`https://itunes.apple.com/search?country=JP&lang=ja_jp&media=music&entity=song&limit=10&term=${encodeURIComponent(term)}`)).results || [];
      if (my !== seq) return;
      box.replaceChildren(...list.map(t => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "secondary song-hit";
        b.textContent = `${t.trackName} / ${t.artistName}`;
        b.onclick = () => choose(t);
        return b;
      }));
      if (!list.length) box.textContent = "見つかりませんでした";
    } catch {
      if (my === seq) box.textContent = "検索できませんでした。時間をおいて試してください";
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("songSearchBtn").onclick = search;
    $("songQuery").addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) search(); });
  });
})();
