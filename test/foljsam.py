#!/usr/bin/env python3
"""Nothing lags (26 dec).
1 the start film plays forward with the scroll and stops where the scroll points; back it seeks; a browser that will not play it seeks both ways;
2 the table film does the same;
3 scrolling in the room does not restyle the whole page (no values on <html>), and the message is still placed right;
4 a dragged thing follows the finger, is saved where it was let go and leaves nothing behind;
5 the room with depth opens, its dots follow a new window size, and a slow machine gets a smaller picture to draw;
6 what comes into view during a fast scroll is there at once;
7 the built style sheet has no costly lists last in a selector;
8 the profile: buttons for the plans, a card when there are no orders, and an honest line when the server does not answer.
Run after `python3 tools/build.py`:  python3 test/foljsam.py"""
import http.server, re, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
fails, n = [], 0


def ok(cond, name):
    global n
    n += 1
    if not cond:
        fails.append(name)
        print("  FAIL", name, flush=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Srv(socketserver.ThreadingTCPServer):
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, *a):
        pass


srv = Srv(("127.0.0.1", 0), lambda *a, **k: Handler(*a, directory=str(ROOT), **k))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_address[1]}/"
INIT = "try{sessionStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-splash-at',Date.now());localStorage.setItem('rumiq-consent',JSON.stringify({need:true}))}catch(e){}"
NOPLAY = "HTMLMediaElement.prototype.play=function(){return Promise.reject(new DOMException('no','NotAllowedError'))};"


def page(b, w, h, mobile=False, extra=""):
    c = b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile, service_workers="block")
    c.add_init_script(INIT + extra)
    p = c.new_page()
    p.on("pageerror", lambda e: ok(False, f"no script errors: {str(e)[:140]}"))
    return c, p


def go(p, path, wait=700):
    p.goto(BASE + path)
    p.wait_for_timeout(wait)


STATE = "s=>{const v=document.querySelector(s);return{t:v.currentTime,run:!!v._run,paused:v.paused,rate:v.playbackRate,no:!!v._noRun}}"


def rest(p, sel):
    """the film's time when it has come to rest"""
    last, same = -1, 0
    for _ in range(80):
        p.wait_for_timeout(100)
        s = p.evaluate(STATE, sel)
        same = same + 1 if abs(s["t"] - last) < 0.001 and not s["run"] else 0
        last = s["t"]
        if same >= 4:
            break
    return s


def film(p, path, sel, name, can_play=True):
    go(p, path, 900)
    p.mouse.move(600, 400)
    p.mouse.wheel(0, 60)
    p.wait_for_function("s=>{const v=document.querySelector(s);return v&&v.readyState>=2&&v.classList.contains(s==='#heroVideo'?'ready':'dk-v')}", arg=sel, timeout=30000)
    p.wait_for_timeout(800)
    a = rest(p, sel)["t"]
    seen = []
    for _ in range(14):
        p.mouse.wheel(0, 50)
        p.wait_for_timeout(40)
        seen.append(p.evaluate(STATE, sel)["run"])
    y = p.evaluate("scrollY")
    f = rest(p, sel)
    ok(any(seen) == can_play, f"{name}: forward the film {'plays' if can_play else 'seeks'}")
    ok(f["t"] > a + 0.5 and f["paused"] and f["rate"] == 1, f"{name}: it has moved on and rests: {a:.2f} {f}")
    p.mouse.wheel(0, -350)
    p.wait_for_timeout(200)
    back = rest(p, sel)
    ok(back["t"] < f["t"] - 0.2, f"{name}: back again when the page goes back: {back['t']:.2f} < {f['t']:.2f}")
    p.evaluate("y=>scrollTo({top:y,behavior:'instant'})", y)
    again = rest(p, sel)
    ok(abs(again["t"] - f["t"]) < 0.12, f"{name}: the same place on the page gives the same picture: {again['t']:.2f} {f['t']:.2f}")
    ok(f["no"] != can_play, f"{name}: the way is remembered")


with sync_playwright() as pw:
    b = pw.chromium.launch()
    # 1-2 the films
    c, p = page(b, 1366, 800)
    film(p, "", "#heroVideo", "start film")
    film(p, "kategori-kok-matplats/", "#dkV", "table film")
    c.close()
    c, p = page(b, 1366, 800, extra=NOPLAY)
    film(p, "", "#heroVideo", "start film without play", False)
    c.close()

    # 3-4 the room
    for w, h, mob in ((390, 844, True), (1366, 800, False)):
        name = "phone" if mob else "computer"
        c, p = page(b, w, h, mob)
        go(p, "mitt-rum/")
        p.evaluate("document.querySelector('[data-room-sample-now]').click()")
        p.wait_for_timeout(900)
        p.evaluate("['strand-jutematta','lysa-keramiklampa','lin-kuddfodral'].forEach(x=>RQ.room.add(x,true))")
        p.wait_for_timeout(900)
        # placing view: the pin follows and is saved
        pin = p.locator("[data-pin]").first
        q = pin.bounding_box()
        h0 = pin.get_attribute("data-pin")
        x, y = q["x"] + q["width"] / 2, q["y"] + q["height"] / 2
        p.mouse.move(x, y)
        p.mouse.down()
        for i in range(1, 13):
            p.mouse.move(x - i * 3, y - i * 2)
        p.wait_for_timeout(80)
        mid = p.locator(f'[data-pin="{h0}"]').bounding_box()
        ok(abs((mid["x"] + mid["width"] / 2) - (x - 36)) < 6 and abs((mid["y"] + mid["height"] / 2) - (y - 24)) < 6, f"{name}: the point follows the finger: {mid} {x - 36:.0f},{y - 24:.0f}")
        p.mouse.up()
        p.wait_for_timeout(500)
        end = p.locator(f'[data-pin="{h0}"]').bounding_box()
        ok(abs(end["x"] - mid["x"]) < 6 and abs(end["y"] - mid["y"]) < 6, f"{name}: and stays where it was let go")
        ok(p.locator(".drag").count() == 0, f"{name}: nothing is left in the dragged state")
        # own hands
        p.evaluate("document.querySelector('#plEdit').click()")
        p.wait_for_timeout(1300)
        it = p.locator('.rm-item[data-h="lysa-keramiklampa"]')
        it.scroll_into_view_if_needed()
        q = it.bounding_box()
        x, y = q["x"] + q["width"] / 2, q["y"] + q["height"] / 2
        p.mouse.move(x, y)
        p.mouse.down()
        for i in range(1, 16):
            p.mouse.move(x - i * 4, y + i)
        p.wait_for_timeout(80)
        ok(it.evaluate("e=>e.classList.contains('drag')"), f"{name}: the thing lies on its own layer while it is dragged")
        m = it.bounding_box()
        ok(m["x"] < q["x"] - 30, f"{name}: the thing follows: {q['x']:.0f} -> {m['x']:.0f}")
        p.mouse.up()
        p.wait_for_timeout(700)
        ok(p.locator(".rm-item.drag").count() == 0, f"{name}: and is an ordinary thing again")
        left = it.evaluate("e=>parseFloat(e.style.left)")
        saved = p.evaluate("RQ.room.scene().find(x=>x.h==='lysa-keramiklampa').x")
        ok(abs(left - saved) < 0.6, f"{name}: saved where it lies: {left} {saved}")
        # scrolling leaves <html> alone; the message is placed when it comes
        p.evaluate("window.__m=0;new MutationObserver(l=>{__m+=l.length}).observe(document.documentElement,{attributes:true,attributeFilter:['style']})")
        for _ in range(10):
            p.evaluate("scrollBy(0,30)")
            p.wait_for_timeout(25)
        ok(p.evaluate("__m") == 0, f"{name}: a scroll writes nothing on the whole page: {p.evaluate('__m')}")
        p.evaluate("scrollTo(0,0)")
        p.evaluate("RQ.toast('Hej från testet')")
        p.wait_for_timeout(700)
        t = p.locator("#toast").bounding_box()
        nav = p.locator("#nav").bounding_box()
        ok(t and t["y"] >= nav["y"] + nav["height"] - 4 and t["y"] + t["height"] <= h and t["x"] >= -1 and t["x"] + t["width"] <= w + 1, f"{name}: the message lies on the screen, under the header: {t}")
        go_out = p.evaluate("(RQ.router&&(location.hash='#faq'),1)")
        p.wait_for_timeout(700)
        ok(p.evaluate("document.querySelector('#toast').style.getPropertyValue('--rm-toast-top')") == "", f"{name}: the place is forgotten on the next page")
        c.close()

    # 5 the room with depth
    c, p = page(b, 1100, 720)
    go(p, "look-mjuk-kvall/", 500)
    p.wait_for_function("document.querySelector('.ld-cv')&&document.querySelector('.ld-cv').closest('.on')", timeout=20000)
    full = p.evaluate("document.querySelector('.ld-cv').clientWidth")
    ok(full > 900, "depth: the room is open")
    p.evaluate("scrollBy(0,500)")
    p.wait_for_timeout(2500)
    d1 = p.evaluate("[...document.querySelectorAll('.hs')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y)]})")
    p.set_viewport_size({"width": 900, "height": 720})
    p.wait_for_timeout(1500)
    d2 = p.evaluate("[...document.querySelectorAll('.hs')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y)]})")
    ok(len(d1) >= 3 and d1 != d2, f"depth: the dots follow a new window size: {d1[:2]} {d2[:2]}")
    size = p.evaluate("(()=>{const c=document.querySelector('.ld-cv');return c?c.width/c.clientWidth:1})()")
    ok(0.5 < size <= 1.01, f"depth: drawn at full size, or a step smaller on a slow machine: {size}")
    c.close()

    # 6 a fast scroll
    c, p = page(b, 390, 844, True)
    go(p, "butik/", 1200)
    waiting = p.evaluate("document.querySelectorAll('.mo').length")
    ok(waiting > 0, "fast: things below the fold wait to rise")
    p.evaluate("""()=>new Promise(o=>{let n=0;const f=()=>{scrollBy({top:150,behavior:'instant'});++n<22?requestAnimationFrame(f):o()};f()})""")
    p.wait_for_timeout(180)
    hid = p.evaluate("[...document.querySelectorAll('.mo:not(.mo-in),.mo-veil:not(.mo-in)')].filter(e=>{const r=e.getBoundingClientRect();return r.bottom>60&&r.top<innerHeight*.9&&r.width}).length")
    ok(hid == 0, f"fast: nothing on the screen is still hidden: {hid}")
    c.close()

    # 7 the style sheet
    css = (ROOT / "assets/css/site.min.css").read_text(encoding="utf-8")
    ok(not re.search(r"[\s>]:is\((?:[a-z0-9]+,?)+\)[,{]", css), "css: no list of tags last in a selector")
    ok(not re.search(r"(?<!html)::view-transition-(?:old|new|group)\((?:root|pimg)\)", css), "css: the page change is asked of <html> only")

    # 8 the profile
    c, p = page(b, 390, 844, True)
    go(p, "faq/")
    p.evaluate("RQ.shop.signIn('kund@example.se','Anna Berg','email')")
    go(p, "mitt-hem/", 1000)
    p.evaluate("document.querySelector('[data-mh-tab=order]').click()")
    p.wait_for_timeout(500)
    ok(p.locator("#mh-order .mh-next .btn").count() == 2 and p.locator("#mh-order .mh-next h3").inner_text() == "Inga beställningar än", "profile: no orders: a card that leads on")
    p.evaluate("document.querySelector('[data-mh-tab=abo]').click()")
    p.wait_for_timeout(500)
    box = p.locator(".ai-up .btn").first.bounding_box()
    ok(p.locator(".ai-up .btn").count() == 2 and box["height"] >= 44, f"profile: both plans have a button to press: {box}")
    # the server for the pictures does not answer: no made-up number and nobody is told they have the free plan
    p.evaluate("()=>{window.__real=RQ.ai.status;RQ.ai.status=async()=>({signed_in:true,error:'network'})}")
    go_text = p.evaluate("async()=>{const n=document.querySelector('[data-ai-account]');n.removeAttribute('data-done');await RQ.ai.hydrate();return n.innerText}")
    ok("når inte" in go_text and "undefined" not in go_text and "Gratis" not in go_text and p.locator(".ai-up").count() == 0, f"plan: no answer is said as it is: {go_text[:120]!r}")
    ok("undefined" not in p.evaluate("document.body.textContent"), "plan: the word undefined is nowhere on the page")
    p.evaluate("()=>{RQ.ai.status=window.__real}")
    p.locator("#aiRetry").click()
    p.wait_for_timeout(700)
    ok(p.locator(".ai-up .btn").count() == 2, "plan: try again brings it back")
    c.close()
    b.close()

print(f"foljsam: {n - len(fails)}/{n} ok")
sys.exit(1 if fails else 0)
