/* Trackora v3.14.0: タブ音声の認識とセットリスト作成（仕様: docs/spec-v3.14.0.md）
 * encodeWAV / downsample / send / WORKER_URL / showToast は main.js のものを使う */
(() => {
  const MAX_BYTES = 500 * 1024 * 1024, MAX_SEC = 3 * 3600, CLIP_SEC = 10, RATE = 16000;
  const $ = id => document.getElementById(id);
  const clock = s => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let rows = [], stop = false;

  /* ---- タブの音を約10秒録音して判定 ---- */
  async function recordTab(btn) {
    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch { return; }   // 共有をキャンセルした
    const audio = stream.getAudioTracks();
    if (!audio.length) {
      stream.getTracks().forEach(t => t.stop());
      showToast("音声がありません。タブを選び「タブの音声も共有」をオンにしてください", "error");
      return;
    }
    btn.disabled = true;
    btn.textContent = "🖥 録音中…（約10秒）";
    const rec = new MediaRecorder(new MediaStream(audio));
    const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      btn.disabled = false;
      btn.textContent = "🖥 タブの音を判定";
      send(new File(chunks, "tab.webm", { type: "audio/webm" }));
    };
    rec.start();
    const end = () => { if (rec.state !== "inactive") rec.stop(); };
    audio[0].onended = end;        // 利用者が共有を止めた場合
    setTimeout(end, CLIP_SEC * 1000);
  }

  /* ---- セットリスト ---- */
  const status = text => { $("slStatus").textContent = text; };

  function render() {
    $("slResult").value = rows.map(r => `${clock(r.sec)} ${r.title} / ${r.artist}`).join("\n");
    $("slOutput").style.display = rows.length ? "" : "none";
  }

  async function decode(file) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: RATE });
    try { return await ctx.decodeAudioData(await file.arrayBuffer()); }
    finally { ctx.close(); }
  }

  /* 指定位置から10秒を、モノラル 16kHz の WAV にする */
  function clip(buf, sec) {
    const from = Math.floor(sec * buf.sampleRate);
    const len = Math.min(buf.length - from, Math.floor(CLIP_SEC * buf.sampleRate));
    const mono = new Float32Array(len);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < len; i++) mono[i] += data[from + i] / buf.numberOfChannels;
    }
    return encodeWAV(downsample(mono, buf.sampleRate, RATE), Math.min(buf.sampleRate, RATE));
  }

  async function identify(blob) {
    const fd = new FormData();
    fd.append("file", blob, "audio.wav");
    const res = await fetch(WORKER_URL, { method: "POST", body: fd });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()).acr;
  }

  async function run() {
    const file = $("slFile").files[0];
    if (!file) return status("ファイルを選んでください");
    if (file.size > MAX_BYTES) return status("500MB を超えるファイルは使えません。分割してください");
    const go = $("slStart"), halt = $("slStop");
    go.disabled = true;
    try {
      status("音声を読み込み中…（長いファイルは時間がかかります）");
      let buf;
      try { buf = await decode(file); }
      catch { return status("読み込めませんでした。形式が非対応か、メモリ不足の可能性があります。音声だけに変換するか分割してください"); }
      if (buf.duration > MAX_SEC) return status("3時間を超える音声は使えません。分割してください");
      const step = Number($("slStep").value);
      const starts = [];
      for (let s = 0; s === 0 || s + 3 < buf.duration; s += step) starts.push(s);
      if (!confirm(`${starts.length} 回の認識（ACRCloud の利用回数）を使います。始めますか？`)) return status("中止しました");
      rows = []; stop = false; render();
      halt.disabled = false;
      let errors = 0, done = 0;
      for (const sec of starts) {
        if (stop) break;
        status(`認識中… ${done + 1} / ${starts.length}（${rows.length} 曲）`);
        try {
          const acr = await identify(clip(buf, sec));
          const code = acr?.status?.code, m = acr?.metadata?.music?.[0];
          if (code === 3003 || code === 3015) { status(`ACRCloud の利用上限に達したため停止しました（${rows.length} 曲）`); return; }
          if (code !== 0 && code !== 1001) throw new Error(acr?.status?.msg);
          errors = 0;
          if (m) {
            await TF.japanize([m]);
            const row = { sec, title: m.title, artist: m.artists?.[0]?.name || "" };
            const last = rows[rows.length - 1];
            if (!last || last.title !== row.title || last.artist !== row.artist) { rows.push(row); render(); }
          }
        } catch {
          if (++errors >= 3) { status(`エラーが続いたため停止しました（${rows.length} 曲）`); return; }
        }
        done++;
        await sleep(1000);   // 連続送信を避ける
      }
      status(`${stop ? "停止しました" : "完了しました"}（${done} / ${starts.length} 区間、${rows.length} 曲）`);
    } finally {
      go.disabled = false;
      halt.disabled = true;
    }
  }

  function downloadCsv() {
    // 数式と解釈される先頭文字を無効化してから引用符で囲む
    const cell = v => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const csv = ["時刻,曲名,アーティスト", ...rows.map(r => [clock(r.sec), r.title, r.artist].map(cell).join(","))].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "setlist.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const tab = $("tabBtn");
    if (!navigator.mediaDevices?.getDisplayMedia) { tab.disabled = true; tab.title = "このブラウザは非対応です"; }
    tab.onclick = () => recordTab(tab);
    $("slStart").onclick = run;
    $("slStop").onclick = () => { stop = true; };
    $("slCsv").onclick = downloadCsv;
    $("slCopy").onclick = () => navigator.clipboard.writeText($("slResult").value)
      .then(() => showToast("コピーしました", "success"), () => showToast("コピーできませんでした", "error"));
  });
})();
