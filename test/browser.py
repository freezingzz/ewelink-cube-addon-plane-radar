"""UI checks. Run from product with Playwright Python and Chrome installed."""
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(os.environ.get("RESULT_DIR", ".local/browser"))
out.mkdir(parents=True, exist_ok=True)
sizes = {"6x4": [(432, 280), (363, 238)], "4x4": [(280, 280), (238, 238)], "web": [(368, 170)]}
errors = []

def inspect(page):
    issues = page.evaluate("""() => [...document.querySelectorAll(
        'body,#card,#content,#info,#rows,.flight,.flight>div,.flight span,.flight strong,#age,#settings'
      )].filter(el=>el.clientWidth && (el.scrollWidth>el.clientWidth+1 ||
      el.scrollHeight>el.clientHeight+2)).map(e=>[e.className,e.id,e.innerText,e.scrollWidth,e.clientWidth])""")
    assert not issues, issues

def check_settings(frame):
    frame.locator("#admin").wait_for()
    assert frame.locator("input[type=password], #login, #logout").count() == 0

def check(browser, base):
    ctx = browser.new_context(viewport={"width": 1000, "height": 800}, locale="zh-CN")
    ctx.on("page", lambda pg: pg.on("pageerror", lambda e: errors.append(str(e))))
    ctx.set_default_timeout(5500)
    page = ctx.new_page()
    # External tiles are intentionally excluded from reproducible snapshots.
    ctx.route("https://tile.openstreetmap.org/**", lambda route: route.abort())
    ctx.route("https://geocoding-api.open-meteo.com/**", lambda route: route.fulfill(
        json={"results":[{"name":"Example City","latitude":31.12,"longitude":121.81,"country":"CN"}]}))
    page.goto(base)
    check_settings(page)
    preview = page.frame_locator("#preview")
    preview.get_by_text("保存地点后显示航班").wait_for()
    assert page.locator("#saveCenter").is_hidden()
    page.locator("#mapButton").click()
    page.locator("#map").click(position={"x":125, "y":108})
    selected = [float(n) for n in page.locator("#pair").input_value().split(",")]
    assert page.locator("#areaState").inner_text() == "待保存"
    assert page.locator("#saveCenter").is_visible()
    assert ctx.request.get(base+"/api/view").json()["status"] == "setup"
    preview.get_by_text("保存地点后显示航班").wait_for()
    page.screenshot(path=out/"map-pending-zh.png")
    page.route("**/api/save", lambda r: r.fulfill(status=500, json={"error":"INVALID"}), times=1)
    page.locator("#saveCenter").click()
    page.locator("#error").wait_for()
    assert page.locator("#areaState").inner_text() == "待保存"
    assert page.locator("#saveCenter").is_enabled() and page.locator("#save").is_enabled()
    page.locator("#saveCenter").click()
    page.locator("#saveCenter").wait_for(state="hidden")
    assert page.locator("#areaState").inner_text() == "已保存"
    preview.locator(".flight").first.wait_for()
    page.reload()
    check_settings(page)
    assert [float(n) for n in page.locator("#pair").input_value().split(",")] == selected
    assert page.locator("#saveCenter").is_hidden()
    page.locator("#locationPanel summary").first.click()
    page.locator("#query").fill("Example City")
    page.locator("#lookup button").click()
    page.get_by_text("Example City · CN", exact=True).click()
    assert page.locator("#previewNote").is_visible()
    page.locator("#map").click(position={"x":90, "y":115})
    assert not page.locator("#pair").input_value().startswith("31.12,")
    page.locator("#query").fill("PVG")
    page.locator("#lookup button").click()
    page.locator("#results button").first.click()
    assert page.locator("#pair").input_value()=="31.1434, 121.805"
    page.locator(".centre-pin").wait_for()
    page.locator("#map").evaluate("el=>el.scrollIntoView({block:'center'})")
    page.wait_for_function("()=>!document.querySelector('.leaflet-zoom-anim')")
    pin=page.locator(".centre-pin").bounding_box()
    x,y=pin["x"]+10,pin["y"]+10
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+35,y+15,steps=8)
    page.mouse.up()
    assert page.locator("#pair").input_value()!="31.1434, 121.805"
    assert page.locator("#saveCenter").is_visible()
    page.locator("#manual summary").click()
    page.locator("#pair").fill("31.1434, 121.805")
    page.locator("#usePair").click()
    page.locator("#opt-runways").check()
    page.locator("#save").click()
    page.locator("#saveCenter").wait_for(state="hidden")
    assert page.locator("#previewNote").is_hidden()
    if not page.locator("#aircraft").evaluate("el=>el.closest('details').open"):
        page.locator(".overview summary").click()
    page.locator("#aircraft .flight").first.wait_for()
    assert page.locator("#aircraft .flight").count()==8
    page.reload()
    page.locator("#aircraft .flight").first.wait_for()
    assert page.locator("#opt-runways").is_checked()
    page.screenshot(path=out/"admin-zh.png",full_page=True)
    page.set_viewport_size({"width": 435, "height": 760})
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.screenshot(path=out/"drawer-zh.png")
    player=ctx.new_page()
    for lang,units in [("zh","metric"),("en","imperial"),("en","aviation")]:
        if page.locator("html").get_attribute("lang")!=lang:
            page.locator("#language").click()
        page.locator("#opt-units").select_option(units)
        page.locator("#save").click()
        page.locator("#feedback").wait_for()
        page.wait_for_function("""units=>fetch('/api/view').then(r=>r.json()).then(d=>d.prefs.units===units && d.status==='live')""",arg=units)
        for layout, variants in sizes.items():
            for width,height in variants:
                player.set_viewport_size({"width":width,"height":height})
                player.goto(base+"/card/"+layout)
                player.locator(".flight").first.wait_for()
                assert player.locator(".flight").count()==(3 if layout=='6x4' else 1)
                assert player.locator("#total").inner_text().startswith("8")
                assert player.locator("#settings").is_visible()==(layout=="web")
                assert player.locator("html").get_attribute("lang")==lang
                inspect(player)
                player.screenshot(path=out/f"{layout}-{width}-{units}.png")
        print(lang,units,"five layouts OK",flush=True)
    page.locator("#feedback").wait_for(state="hidden")
    assert page.locator("#connection").inner_text() == "Not authorized"
    page.evaluate("window.scrollTo(0,0)")
    page.screenshot(path=out/"drawer-en.png")
    player.set_viewport_size({"width":238,"height":238})
    player.goto(base+"/card/4x4")
    player.locator(".flight b").first.wait_for()
    player.get_by_text("CCA983",exact=True).wait_for(timeout=9000)
    assert player.locator("#total").inner_text().startswith("8")
    for status in ["empty","offline","stale","setup"]:
        snapshot = ctx.request.get(base+"/api/view").json()
        player.route("**/api/view",lambda route:route.fulfill(json={
            **snapshot,"status":status,"planes":[],"demo":False,"age":20}))
        player.reload()
        player.locator("#notice").wait_for()
        inspect(player)
        player.screenshot(path=out/f"4x4-{status}.png")
        player.unroute("**/api/view")
    player.reload()
    player.locator(".flight").first.wait_for()
    with player.expect_popup() as opened:
        player.goto(base+"/card/web")
        player.locator("#settings").click()
    check_settings(opened.value)
    assert opened.value.locator("#opt-units").input_value() == "aviation"
    opened.value.close()
    # CUBE OS 2.15.0 embeds Web cards without popup permission.
    tile = ctx.new_page()
    tile.set_content(f"""<iframe style="border:0" width="368" height="170" sandbox="allow-forms allow-same-origin allow-scripts"
                       src="{base}/card/web?ihost_env=iHostWebCustomCard"></iframe>""")
    embedded = tile.frame_locator("iframe")
    embedded.locator("#settings").click()
    check_settings(embedded)
    tile.locator("iframe").screenshot(path=out/"web-settings-en.png")
    embedded.locator("#locationPanel summary").first.click()
    embedded.locator("#mapButton").click()
    embedded.locator("#map").click(position={"x":120, "y":65})
    assert embedded.locator("#areaState").inner_text() == "Unsaved"
    embedded.get_by_role("button", name="Confirm and save").click()
    embedded.locator("#saveCenter").wait_for(state="hidden")
    assert embedded.locator("#areaState").inner_text() == "Saved"
    embedded.locator("#locationPanel summary").first.click()
    embedded.locator("#language").click()
    embedded.get_by_text("显示与单位", exact=True).wait_for()
    tile.locator("iframe").screenshot(path=out/"web-settings-zh.png")
    embedded.get_by_text("显示与单位", exact=True).click()
    embedded.locator("#opt-units").select_option("imperial")
    embedded.locator("#save").click()
    embedded.locator("#feedback").wait_for()
    embedded.locator("#backToCard").click()
    embedded.get_by_text("9.3 mi",exact=True).wait_for()
    assert embedded.locator(".flight").count() == 1
    assert embedded.locator("#age").inner_text() == "模拟数据"
    tile.close()
    assert not errors,errors
    ctx.close()
    print("Direct settings, setup, search, map, save, embedded settings, rotation, empty, offline, stale and recovery OK")

with tempfile.TemporaryDirectory() as state, sync_playwright() as pw:
    server=subprocess.Popen(["node","test/demo.js"],stdout=subprocess.PIPE,text=True,
        env={**os.environ,"DATA_DIR":state,"PORT":"0","COUNT":"8"})
    try:
        url="http://127.0.0.1:"+server.stdout.readline().strip()
        browser=pw.chromium.launch(headless=True,channel=os.environ.get("BROWSER_CHANNEL","chrome"))
        check(browser,url)
        browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)
