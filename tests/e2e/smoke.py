"""Opens every navigation page and up to three detail pages per page, for each role, and reports errors."""
from playwright.sync_api import sync_playwright
B = "http://localhost:3000"; bad = []; errs = []; loads = 0
with sync_playwright() as p:
    br = p.chromium.launch(); page = br.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errs.append(m.text))
    for u in ["admin", "manager", "baker", "sales", "inventory", "customer"]:
        page.context.clear_cookies(); page.goto(B + "/login"); page.fill("#username", u); page.fill("#password", "Bakery@123"); page.click("button[type=submit]")
        page.wait_for_url(lambda url: "/login" not in url); page.wait_for_load_state("networkidle")
        links = sorted(set(page.eval_on_selector_all("[data-sidebar=menu-button][href], nav[aria-label=Shop] a", "els => els.map(e => e.getAttribute('href'))")) - {"/"})
        detail = set()
        for l in links:
            r = page.goto(B + l); page.wait_for_load_state("networkidle"); loads += 1
            if r.status != 200 or "/denied" in page.url: bad.append((u, l, r.status, page.url))
            for h in page.eval_on_selector_all("main table a[href^='/'], main ul a[href^='/']", "els => els.map(e => e.getAttribute('href'))")[:3]:
                detail.add(h)
        for h in sorted(detail):
            r = page.goto(B + h); page.wait_for_load_state("networkidle"); loads += 1
            if r.status != 200 or "/denied" in page.url: bad.append((u, h, r.status, page.url))
        print(f"{u}: {len(links)} menu pages, {len(detail)} detail pages")
    # phone-sized screen: the sidebar turns into a slide-out panel
    page.set_viewport_size({"width": 390, "height": 844})
    page.context.clear_cookies(); page.goto(B + "/login"); page.fill("#username", "manager"); page.fill("#password", "Bakery@123"); page.click("button[type=submit]")
    page.wait_for_url("**/dashboard"); page.wait_for_load_state("networkidle")
    page.screenshot(path="shots/m1_mobile_dashboard.png")
    page.click("[data-sidebar=trigger]"); page.wait_for_timeout(500)
    page.screenshot(path="shots/m2_mobile_menu.png")
    wide = page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
    print("mobile page wider than screen:", wide)
    br.close()
print("page loads:", loads, "| problems:", bad, "| browser errors:", errs[:5])
