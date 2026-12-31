"""Offline, loopback-only Playwright regression checks. Never log the invitation or page text."""
import argparse
import os
import threading
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
PREFIX = "/a-little-piece-of-us/"


class AlbumHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if not path.startswith(PREFIX):
            return self.send_error(404)
        self.directory = str(ROOT)
        self.path = "/" + path[len(PREFIX):]
        if self.path == "/":
            self.path = "/index.html"
        file = Path(self.translate_path(self.path)).resolve()
        if not file.is_relative_to(ROOT) or not file.is_file() or file.name.startswith("."):
            return self.send_error(404)
        return super().do_GET()


def check(browser, url, key, width):
    context = browser.new_context(
        viewport={"width": width, "height": 844}, has_touch=width <= 760,
        is_mobile=width <= 760 and browser.browser_type.name != "firefox",
        reduced_motion="reduce", service_workers="block",
    )
    page = context.new_page()
    page.set_default_timeout(8000)
    failures = []
    page.on("pageerror", lambda _: failures.append("script"))
    page.on("response", lambda r: failures.append(r.status) if r.status >= 400 else None)
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url)
               else route.abort())
    by_id = lambda name: page.locator("#" + name)
    click = lambda name: by_id(name).click()
    esc = lambda: page.keyboard.press("Escape")
    active = lambda: page.evaluate("document.activeElement.id")
    visible = lambda: page.locator("#book-pages .is-visible").evaluate_all(
        "pages => pages.map(p => Number(p.dataset.pageNumber))")
    page.goto(url)
    assert page.locator(".entry-gate").is_visible()
    assert not by_id("book-open").count()
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/photos/'))")
    page.goto(url + "?" + urlencode({"entry": key}))
    by_id("letter-toggle").wait_for()
    assert not by_id("book-open").is_visible()
    click("letter-toggle")
    by_id("letter-paper").wait_for()
    click("letter-close")
    click("book-open")
    page.evaluate("document.fonts.ready")
    assert page.locator("#book-pages .book-page").count() == 22
    assert page.evaluate("new Set([...document.querySelectorAll('[id]')].map(e=>e.id)).size"
                         "===document.querySelectorAll('[id]').length")
    groups = [[n] for n in range(1, 23)] if width <= 760 else [
        *[[n, n + 1] for n in range(1, 21, 2)], [21], [22]]
    count = 0
    for expected in groups:
        assert visible() == expected
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator("#book-pages .is-visible").evaluate_all("""pages=>pages.every(p=>
            p.scrollWidth <= p.clientWidth + 1 && p.querySelector('h3').textContent.trim() &&
            p.querySelector('.memory-copy').textContent.trim())""")
        images = page.locator("#book-pages .is-visible img")
        count += images.count()
        assert all(images.evaluate_all("""imgs=>Promise.all(imgs.map(async img=>{
            await img.decode();
            return img.naturalWidth>0 && getComputedStyle(img).objectFit==='contain';
        }))"""))
        click("book-next")
    assert count == 49
    assert by_id("book-back-cover").is_visible()
    click("book-back-cover")
    click("book-open")
    for expected in reversed(groups):
        assert visible() == expected
        click("book-prev")
    assert by_id("book-open").is_visible()
    click("book-open")
    click("book-contents-open")
    esc()
    assert active() == "book-contents-open" and by_id("book-spread").is_visible()
    click("book-contents-open")
    page.locator(".book-contents-item").nth(20).click()
    assert visible() == [21]
    click("book-gallery-open")
    assert page.locator(".book-gallery-item").count() == count
    by_id("book-gallery-search").fill("no-match-0000000")
    assert by_id("book-gallery-empty").is_visible()
    by_id("book-gallery-search").fill("")
    page.locator(".book-gallery-filter").nth(1).click()
    tiles = page.locator(".book-gallery-item:visible")
    assert tiles.count() == 3
    tiles.first.click()
    page.locator("#lightbox-image.is-loaded").wait_for()
    assert by_id("lightbox-counter").text_content() == "01 / 03"
    click("lightbox-zoom")
    page.keyboard.press("ArrowRight")
    assert by_id("lightbox-counter").text_content() == "01 / 03"
    esc()
    assert tiles.first.evaluate("e=>document.activeElement===e")
    esc()
    assert active() == "book-gallery-open" and visible() == [21]
    click("book-close")
    assert page.locator(".tree-ornament").count() == 7
    for n in range(7):
        page.locator(".tree-ornament").nth(n).click()
        page.locator("#lightbox-image.is-loaded").wait_for()
        assert by_id("lightbox-counter").text_content() == f"{n+1:02d} / 07"
        esc()
    assert by_id("archive-audio").evaluate("a=>a.paused")
    assert page.locator("#book-pages video").evaluate("v=>v.paused && v.playsInline")
    click("final-scroll-trigger")
    assert by_id("final-manuscript-paper").get_attribute("aria-hidden") == "false"
    click("final-scroll-trigger")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not failures
    context.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", choices=("chromium", "webkit", "firefox"), default="chromium")
    parser.add_argument("--widths", type=int, nargs="+", default=[320, 390, 1280])
    args = parser.parse_args()
    key = os.environ.get("ALBUM_TEST_ENTRY")
    if not key:
        raise SystemExit("Set ALBUM_TEST_ENTRY in the local test environment.")
    if not __debug__:
        raise SystemExit("Run without -O to enable assertions.")
    with ThreadingHTTPServer(("127.0.0.1", 0), AlbumHandler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}{PREFIX}"
        browser = getattr(pw, args.browser).launch()
        try:
            for width in args.widths:
                check(browser, url, key, width)
                print("PASS", args.browser, width, flush=True)
        except Exception as error:
            # Browser exceptions can contain the complete address.
            line = next((frame.lineno for frame in reversed(traceback.extract_tb(error.__traceback__))
                         if frame.filename == __file__), "?")
            raise SystemExit(f"FAILED {args.browser} {width} {type(error).__name__} line {line}") from None
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
