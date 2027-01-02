"""画面の主な操作の自動テスト。外部 API はすべて模擬する。実行: python tests/e2e.py"""
import json, math, pathlib, struct, subprocess, sys, tempfile, time, wave
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
AUDIO = pathlib.Path(tempfile.mkdtemp()) / "a.wav"
with wave.open(str(AUDIO), "wb") as w:
    w.setparams((1, 2, 16000, 0, "NONE", ""))
    w.writeframes(b"".join(struct.pack("<h", int(9000 * math.sin(i / 5))) for i in range(16000 * 20)))

def mock(route):
    url = route.request.url
    if url.startswith("http://localhost"):
        return route.continue_()
    cors = {"Access-Control-Allow-Origin": "*"}
    if "itunes.apple.com/search" in url and "limit=10" in url:
        cb = url.split("callback=")[1]
        hit = {"results": [{"trackName": "検索した曲", "artistName": "歌手", "trackTimeMillis": 200000}]}
        return route.fulfill(content_type="text/javascript", body=f"{cb}({json.dumps(hit)})")
    if "workers.dev/" in url or "trackora-api" in url:
        data = {"success": False}
        if url.endswith("/share/create"):
            data = {"success": True, "id": "a" * 32, "token": "t", "expires": 4102444800}
        if url.endswith("/musicbrainz") and route.request.method == "POST":
            data = {"success": True, "recording": {"id": "x", "title": "曲", "artist": "人"}}
        if url.endswith("/tieup"):
            data = {"success": True, "items": [{"category": "アニメ", "work": "作品", "usage": "OP"}], "failed": []}
        if url.endswith("/share"):
            data = {"success": True, "title": "<img src=x onerror=window.xss=1>", "expires": 4102444800, "items": [{"title": "曲", "artist": "人"}]}
        if url.endswith("/") and route.request.method == "POST":
            data = {"success": True, "acr": {"status": {"code": 0}, "metadata": {"music": [
                {"title": "テスト曲", "artists": [{"name": "テスト歌手"}], "score": 90}]}}}
        return route.fulfill(headers=cors, content_type="application/json", body=json.dumps(data))
    return route.abort()

def count(page):
    return page.evaluate("new Promise(r=>{const q=db.transaction(STORE).objectStore(STORE).count();q.onsuccess=()=>r(q.result)})")

server = subprocess.Popen([sys.executable, "-m", "http.server", "8765"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(service_workers="block")
        context.route("**/*", mock)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://localhost:8765/app.html")
        page.wait_for_function("typeof db !== 'undefined' && !!db", timeout=30000)

        page.set_input_files("#fileInput", str(AUDIO))
        page.click("#fileSend")
        page.wait_for_selector("#result .cand-title")
        page.wait_for_timeout(500)
        assert count(page) == 1, "認識した曲が保存される"

        page.click('.app-tab[data-go="search"]')
        page.fill("#songQuery", "テスト")
        page.press("#songQuery", "Enter")
        page.click(".song-hit")
        page.wait_for_selector("text=ライブラリに追加")
        assert count(page) == 1, "検索で選んだだけでは保存しない"
        page.click("text=ライブラリに追加")
        page.wait_for_timeout(500)
        assert count(page) == 2, "押すと追加される"

        page.click('.app-tab[data-go="library"]')
        page.locator(".lib-edit").first.click()
        inputs = page.locator(".lib-form input")
        inputs.nth(0).fill("お気に入り夏")
        inputs.nth(1).fill("夏, 海")
        inputs.nth(2).fill("<img src=x onerror=window.xss=1>")
        page.click(".lib-save")
        page.wait_for_selector("text=📁 お気に入り夏")
        page.fill("#historySearch", "海")
        page.wait_for_timeout(500)
        assert page.locator(".history-item").count() == 1, "タグで検索できる"
        assert page.evaluate("!window.xss"), "メモは HTML として実行しない"
        page.fill("#historySearch", "")
        page.select_option("#folderFilter", "お気に入り夏")
        page.click("#shareFolderBtn")
        assert page.locator(".share-dialog button:text-is('公開する')").is_disabled(), "同意前は公開できない"
        page.check(".share-agree")
        page.click(".share-dialog button:text-is('公開する')")
        page.wait_for_selector("text=公開しました")
        assert page.evaluate("JSON.parse(localStorage.getItem('shares')).length") == 1
        page.click(".share-dialog button:text-is('閉じる')")
        page.locator(".history-star-btn").first.click()
        page.wait_for_timeout(500)
        page.click("#shareFavBtn")
        page.wait_for_selector(".share-dialog li")
        assert page.locator(".share-dialog li").count() == 1, "お気に入りの曲だけを共有する"
        page.goto("http://localhost:8765/share.html")
        page.wait_for_selector("#items li")
        assert page.evaluate("!window.xss"), "共有ページの名前は HTML として実行しない"
        page.click(".song-btn:text-is('詳しく')")
        page.wait_for_selector("text=アニメ『作品』OP")
        before = page.evaluate("new Promise(r=>{const o=indexedDB.open('music-history');o.onsuccess=()=>{const q=o.result.transaction('items').objectStore('items').count();q.onsuccess=()=>r(q.result)}})")
        page.click(".song-btn:text-is('➕ 保存')")
        page.wait_for_selector("text=1 曲を保存しました")
        after = page.evaluate("new Promise(r=>{const o=indexedDB.open('music-history');o.onsuccess=()=>{const q=o.result.transaction('items').objectStore('items').count();q.onsuccess=()=>r(q.result)}})")
        assert after == before + 1, "共有ページから保存できる"
        page.goto("http://localhost:8765/app.html")
        page.evaluate("window.AudioContext = function () { throw new Error('unsupported') }; window.webkitAudioContext = undefined")
        page.set_input_files("#fileInput", str(AUDIO))
        page.click("#fileSend")
        page.wait_for_selector("#result .cand-title")
        assert not errors, errors
        browser.close()
    print("OK")
finally:
    server.terminate()
