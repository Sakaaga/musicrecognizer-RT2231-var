// 共有ページの表示（v4.7.0）。利用者が入力した文字は textContent で入れ、HTML として解釈しない
(async () => {
  const $ = id => document.getElementById(id);
  const id = location.pathname.split("/").pop();
  try {
    const res = await fetch("https://trackora-api.sakaaga.cc/share", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id })
    });
    const page = await res.json();
    if (!page.success) throw new Error(page.error);
    $("title").textContent = page.title;
    $("info").textContent = `${page.items.length} 曲　${new Date(page.expires * 1000).toLocaleDateString("ja-JP")} まで公開`;
    $("items").replaceChildren(...page.items.map(x => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${x.title} ${x.artist}`)}`;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = `${x.title} / ${x.artist}`;
      li.append(x.time ? `${x.time} ` : "", a);
      if (x.memo) li.append(` — ${x.memo}`);
      return li;
    }));
  } catch {
    $("title").textContent = "ページが見つかりません";
    $("info").textContent = "削除されたか、公開期限が切れています。";
  }
})();
