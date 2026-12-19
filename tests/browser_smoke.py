"""Exercise the built archive at a project subpath, without external requests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def verify(page, base, screenshots, width):
    page.set_viewport_size({"width":width, "height":1050 if width > 800 else 844})
    page.goto(base)
    expect(page.locator("#workspace")).to_be_visible()
    assert page.locator("#year").bounding_box()["y"] < 844
    expect(page.locator("#first .record")).to_have_count(4)
    expect(page.locator("#second .record")).to_have_count(5)
    expect(page.locator("#first .overview")).to_contain_text("977 base cards")
    expect(page.locator("#second .overview")).to_contain_text("1,179 base cards")
    expect(page.locator("#edition")).to_contain_text("Dec 18, 2026")
    assert page.locator("#bars button").count() == 34
    assert page.locator("#bars .a i").bounding_box()["height"] * 2 == page.locator("#bars i").nth(1).bounding_box()["height"]
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    page.screenshot(path=str(screenshots / f"{width}.png"), full_page=True)
    page.locator("#jump").click()
    page.locator("#set-ARN summary").click()
    expect(page.locator("#set-ARN .body")).to_contain_text("Base size 78 · Total size 92")
    expect(page.locator("#set-ARN .links a").last).to_have_attribute("href","https://mtgjson.com/api/v5/ARN.json")
    page.locator("#type").select_option("all")
    expect(page.locator("#first .record")).to_have_count(6)
    page.locator("#medium").select_option("digital")
    expect(page.locator("#first")).to_contain_text("No matching codes")
    page.locator("#search").fill("Mirage")
    page.locator("#search").press("Enter")
    expect(page.locator("#set-MIR .body")).to_be_visible()
    assert "set=MIR" in page.url and "Mirage" not in page.url
    page.reload()
    expect(page.locator("#set-MIR .body")).to_be_visible()
    page.locator("#search").fill("<img src=x onerror=alert(1)>")
    expect(page.locator("#matches")).to_contain_text("No match")
    assert page.locator("#matches img").count() == 0
    page.locator("#search").fill("PF27")
    page.locator("#matches button").first.click()
    expect(page.locator("#set-PF27 .body")).to_be_visible()
    assert "PF27" not in page.url
    page.get_by_role("button", name="Thirty years apart").click()
    page.locator("#bars button").nth(1).click()
    expect(page.locator("#year")).to_have_value("1994")
    page.locator("#set-FWB summary").click()
    expect(page.locator("#set-FWB .body")).to_contain_text("zero base")
    page.locator("#compare").select_option("1994")
    expect(page.locator("#year")).to_have_value("2023")
    page.get_by_role("button", name="Digital only", exact=True).click()
    expect(page.locator("#second .record")).to_have_count(10)
    page.locator("#set-OM1 summary").click()
    expect(page.locator("#set-OM1 .body")).to_contain_text("smaller total")
    page.locator("#type").select_option("core")
    expect(page.locator("#difference")).to_contain_text("No matches")
    page.locator("#medium").select_option("any")
    page.locator("#type").select_option("all")
    page.locator("#year").select_option("2022")
    expect(page.locator("#first .record")).to_have_count(73)
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    page.goto(base + "#set=ARN")
    expect(page.locator("#set-ARN .body")).to_be_visible()
    page.locator("#search").fill("LEA")
    page.locator("#search").press("ArrowDown")
    expect(page.locator("#matches button").first).to_be_focused()
    page.keyboard.press("Escape")
    expect(page.locator("#matches")).to_be_hidden()
    page.emulate_media(media="print")
    expect(page.locator("#results")).to_be_visible()
    expect(page.locator("#copy")).to_be_hidden()
    page.emulate_media(media="screen")


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "cardchronicle")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
                base = f"http://127.0.0.1:{server.server_port}/cardchronicle/"
                page = browser.new_page()
                page.route("**/assets/tool-metrics.js", lambda route: route.fulfill(body="", content_type="application/javascript"))
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                for width in (1280, 390, 320):
                    verify(page, base, screenshots, width)
                page.route("**/data/sets.json",lambda route: route.fulfill(json={"sets":[]}))
                page.reload()
                expect(page.locator("#loading")).to_contain_text("could not be opened")
                expect(page.locator("#workspace")).to_be_hidden()
                assert not errors, errors
                browser.close()
            print("Card Chronicle passed year, search, set, preview, empty state, print and mobile checks.")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
