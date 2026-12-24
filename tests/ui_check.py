# Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
"""Browser check of the running application (Playwright, Python).

Signs in as every role, opens every page, checks that pages outside a role are refused, runs the main
user-interface flows, and saves the screenshots used in the project report.

  npm run db:seed && npm run build && npm start        (in one terminal)
  pip install playwright && playwright install chromium
  python tests/ui_check.py                              (in another terminal)

Set SBMS_BROWSER=msedge (or chrome) to use an installed browser instead of Playwright's own Chromium.

Results are written to tests/ui_results.json and screenshots to docs/screenshots/.
Run npm run db:seed again afterwards, because the flows change the sample data.
"""
import datetime
import json
import os
import re
from playwright.sync_api import sync_playwright

BASE = os.environ.get("SBMS_URL", "http://localhost:3000")
SHOTS = "docs/screenshots"
PASSWORD = "Bakery@123"

INVENTORY = ["/inventory", "/inventory?tab=suppliers", "/inventory?tab=deliveries", "/inventory?tab=batches", "/inventory?tab=movements"]
PRODUCTION = ["/production", "/production?tab=batches", "/production?tab=recipes"]
REPORTS = ["/reports?tab=" + t for t in ["daily", "monthly", "best", "pending", "stock", "expiry", "production", "wastage", "deliveries"]]
ADMIN = ["/admin", "/admin?tab=settings", "/admin?tab=audit"]
SHOP = ["/shop", "/shop?tab=orders"]
STAFF_ALL = ["/dashboard", "/products", "/products?tab=categories", *INVENTORY, *PRODUCTION, "/orders", "/sales", "/sales/history", *REPORTS, *ADMIN]

ROLES = {
    "admin": ("/dashboard", STAFF_ALL),
    "manager": ("/dashboard", [p for p in STAFF_ALL if not p.startswith("/admin")]),
    "baker": ("/production", ["/products", *PRODUCTION, "/orders"]),
    "sales": ("/sales", ["/products", "/orders", "/sales", "/sales/history"]),
    "inventory": ("/inventory", ["/products", *INVENTORY]),
    "customer": ("/shop", SHOP),
}
results = []



def choose(page, trigger, label):
    """Pick an option in one of the app's dropdowns (shadcn Select): open it, then click the option."""
    page.click(trigger)
    page.get_by_role("option", name=label, exact=True).click()

def record(test_id, scenario, expected, actual, passed):
    results.append({"id": test_id, "scenario": scenario, "expected": expected, "actual": actual, "result": "Pass" if passed else "Fail"})
    print(("PASS" if passed else "FAIL"), test_id, scenario, "-", actual)


def login(page, username, password=PASSWORD):
    page.goto(BASE + "/login")
    page.fill("#username", username)
    page.fill("#password", password)
    page.click("button:has-text('Sign in')")


def pick_date(page, trigger, day):
    """Opens a DatePicker (shadcn Calendar) and clicks the day, given as YYYY-MM-DD."""
    page.click(trigger)
    for _ in range(24):
        if page.locator(f"td[data-day='{day}']:not([data-outside]) button").count():
            break
        page.click("button[aria-label='Go to the Next Month']")
    page.click(f"td[data-day='{day}']:not([data-outside]) button")


def shot(page, name, panel=False):
    page.wait_for_timeout(400)
    if panel:  # a side panel is open: capture the window as it is
        page.screenshot(path=f"{SHOTS}/{name}.png")
        return
    # Grow the window to the height of the page (up to about one report page) so the screen is captured as the user would see it.
    height = page.evaluate("Math.max(900, document.querySelector('main') ? document.querySelector('main').scrollHeight + 60 : 900)")
    height = min(height, 1300)  # longer pages are cut at about one report page; the rest of a long list adds nothing
    page.set_viewport_size({"width": 1440, "height": height})
    page.screenshot(path=f"{SHOTS}/{name}.png")
    page.set_viewport_size({"width": 1440, "height": 900})


def toast(page, text):
    page.wait_for_selector(f"[data-sonner-toast]:has-text('{text}')", timeout=8000)
    return page.inner_text(f"[data-sonner-toast]:has-text('{text}')").strip().replace("\n", " ")


def main():
    os.makedirs(SHOTS, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get("SBMS_BROWSER") or None)

        def session(username=None):
            page = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            if username:
                login(page, username)
                page.wait_for_url(lambda url: "/login" not in url)
            return page

        errors = []

        # UI-01 unauthenticated access
        page = session()
        page.goto(BASE + "/dashboard")
        record("UI-01", "Open a protected page without signing in", "Redirected to the sign-in page", "Redirected to " + page.url.replace(BASE, ""), page.url.endswith("/login"))
        shot(page, "01-login")

        # UI-02 wrong password
        login(page, "manager", "wrong-password")
        page.wait_for_selector("text=Incorrect username or password.")
        record("UI-02", "Sign in with a wrong password", "Message shown, user stays on the sign-in page", "Incorrect username or password.", page.url.endswith("/login"))

        # UI-03, UI-04, UI-05 every role: start page, allowed pages, refused pages
        starts, loaded, refused, bad = [], 0, 0, []
        for username, (home, allowed) in ROLES.items():
            page = session(username)
            starts.append(f"{username} to {page.url.replace(BASE, '')}")
            if not page.url.endswith(home):
                bad.append(f"{username} landed on {page.url}")
            for path in allowed:
                response = page.goto(BASE + path)
                ok = response.status == 200 and page.locator("h1").count() == 1 and "/denied" not in page.url and "/login" not in page.url
                loaded += ok
                if not ok:
                    bad.append(f"{username} could not open {path}")
            for path in [x for x in STAFF_ALL + SHOP if x.split("?")[0] not in {a.split("?")[0] for a in allowed}]:
                page.goto(BASE + path)
                ok = page.url.endswith("/denied") or (username == "customer" and "/shop" in page.url)
                refused += ok
                if not ok:
                    bad.append(f"{username} was not refused {path}")
            if username == "sales":
                page.goto(BASE + "/reports")
                shot(page, "15-access-denied")
        record("UI-03", "Each role starts on its own page after signing in", "Dashboard, Dashboard, Production, Counter Sales, Ingredients and Suppliers, customer shop", "; ".join(starts), not [b for b in bad if "landed" in b])
        record("UI-04", "Every page and tab opens for every role allowed to use it", "All pages load with no error", f"{loaded} page loads, {len(errors)} browser errors", not [b for b in bad if "could not open" in b] and not errors)
        record("UI-05", "Pages outside a role are refused", "Access-denied page (customers are sent back to the shop)", f"{refused} refused requests", not [b for b in bad if "not refused" in b])

        # Screenshots of the main screens (manager and administrator)
        page = session("manager")
        for name, path in [("02-dashboard", "/dashboard"), ("03-product-catalogue", "/products"), ("04-ingredients", "/inventory"), ("05-suppliers", "/inventory?tab=suppliers"),
                           ("06-deliveries", "/inventory?tab=deliveries"), ("07-batches-expiry", "/inventory?tab=batches"), ("08-stock-movements", "/inventory?tab=movements"),
                           ("09-production-plan", "/production"), ("10-recipes", "/production?tab=recipes"), ("11-customer-orders", "/orders"), ("12-counter-sales", "/sales"),
                           ("13-report-daily-sales", "/reports?tab=daily"), ("13b-report-best-sellers", "/reports?tab=best"), ("13c-report-production", "/reports?tab=production"),
                           ("13d-report-wastage", "/reports?tab=wastage"), ("13e-report-near-expiry", "/reports?tab=expiry"), ("13f-report-stock-levels", "/reports?tab=stock"),
                           ("13g-report-pending-orders", "/reports?tab=pending"), ("13h-report-deliveries", "/reports?tab=deliveries"), ("13i-report-monthly-sales", "/reports?tab=monthly")]:
            page.goto(BASE + path)
            shot(page, name)

        # UI-06 validation: negative price
        page.goto(BASE + "/products")
        page.click("button:has-text('Add product')")
        page.fill("#code", "TS-001")
        page.fill("#name", "Test Scone")
        choose(page, "#categoryId", "Pastries")
        page.fill("#description", "Plain scone")
        page.fill("#sellingPrice", "-5")
        page.click("button:has-text('Save product')")
        page.wait_for_selector("[role=alert]:has-text('Selling price must be greater than zero.')")
        shot(page, "16-validation-negative-price", panel=True)
        page.goto(BASE + "/products?q=TS-001")
        record("UI-06", "Add a product with a negative price", "Message under the field; product not saved", "Selling price must be greater than zero.", page.locator("text=No products match these filters.").count() == 1)

        # Delivery form and special order form (screenshots only)
        page.goto(BASE + "/inventory?tab=deliveries")
        page.click("button:has-text('Record delivery')")
        shot(page, "06b-record-delivery-form", panel=True)
        page.goto(BASE + "/orders")
        page.click("button:has-text('New order')")
        page.click("[role=checkbox]")
        shot(page, "11b-new-special-order-form", panel=True)

        # UI-07 insufficient stock on a planned batch
        page.goto(BASE + "/production")
        row = page.locator("tr:has-text('Chocolate Fudge Cake')").first
        row_start_disabled = row.locator("button:has-text('Start')").is_disabled()
        row.locator("text=Open").click()
        # Wait for the batch page itself: the plan page has its own "Insufficient stock for this plan" alert.
        page.wait_for_url("**/production/*")
        page.wait_for_selector("[role=alert]:has-text('Insufficient stock')")
        warning = page.inner_text("[role=alert]:has-text('Insufficient stock')").replace("\n", " ")
        page_start_disabled = page.locator("button:has-text('Start batch')").is_disabled()
        shot(page, "09b-batch-insufficient-stock")
        record("UI-07", "Start a planned batch whose ingredients are short", "Batch flagged Insufficient; Start disabled on the plan and the batch page, with the shortfall shown",
               warning[:140], row_start_disabled and page_start_disabled and "needs" in warning)

        # Finalise form on the batch that is in progress (screenshot only)
        page.goto(BASE + "/production")
        page.click("tr:has-text('In Progress') >> text=Open")
        page.wait_for_selector("text=Record output and finalise")
        shot(page, "09c-batch-record-output")

        # UI-08 Ready for Collection before preparation
        page = session("sales")
        page.goto(BASE + "/orders?status=IN_PREPARATION&type=standard")
        page.click("tr:has-text('In Preparation') >> text=Open")
        page.click("button:has-text('Mark as Ready for Collection')")
        message = toast(page, "Cannot mark Ready for Collection")
        shot(page, "11c-order-ready-blocked")
        cancel_buttons = page.locator("button:has-text('Cancel order')").count()
        record("UI-08", "Mark an order Ready for Collection before every item is prepared", "Change refused with the items still waiting", message[:140], "not confirmed as prepared" in message)
        record("UI-09", "Sales staff open an order", "No Cancel order button (managers and administrators only)", f"{cancel_buttons} Cancel order buttons shown", cancel_buttons == 0)

        # UI-10 counter sale
        page.goto(BASE + "/sales")
        tile = lambda: page.locator("button:has-text('White Sandwich Loaf')").first
        in_stock = lambda: int(re.search(r"(\d+) in stock", tile().inner_text()).group(1))
        before = in_stock()
        tile().click()
        tile().click()
        page.wait_for_selector("text=Record sale MVR 50.00")
        shot(page, "12b-counter-sale-entry")
        page.click("button:has-text('Record sale')")
        message = toast(page, "recorded")
        page.wait_for_timeout(800)
        after = in_stock()
        record("UI-10", "Record a counter sale of 2 loaves by tapping the product tile twice", "Total MVR 50.00 from the current price; stock falls by 2", f"{message}; stock {before} to {after}", after == before - 2)

        # Order page with history, as the manager sees it
        page = session("manager")
        page.goto(BASE + "/orders?status=IN_PREPARATION&type=special")
        page.click("tr:has-text('In Preparation') >> text=Open")
        shot(page, "11d-special-order-detail")

        # UI-11 customer places a special order
        page = session("customer")
        shot(page, "14-customer-shop")
        when = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        page.click("button:has-text('Custom Celebration Cake')")
        pick_date(page, "#collectionAt", when)
        choose(page, "#collectionAtTime", "15:00")
        page.click("[role=checkbox]")
        page.fill("#cakeSize", "1 kg, round")
        page.fill("#flavour", "Vanilla")
        page.fill("#designNotes", "Pink icing with white stars")
        shot(page, "14b-customer-special-order")
        page.click("button:has-text('Submit order')")
        page.wait_for_url("**/shop?tab=orders")
        page.wait_for_selector("text=Pink icing with white stars")
        shot(page, "14c-customer-my-orders")
        first = page.locator("tbody tr").first.inner_text().replace("\n", " ").replace("\t", " ")
        record("UI-11", "A customer submits a special cake order and views its status", "Order listed under My Orders with status Received", first[:120], "Received" in first and "Pink icing" in first)

        # Administration screens
        page = session("admin")
        for name, path in [("17-admin-users", "/admin"), ("18-admin-settings", "/admin?tab=settings"), ("19-admin-audit-log", "/admin?tab=audit")]:
            page.goto(BASE + path)
            shot(page, name)

        # UI-12 customer access switched off
        page.goto(BASE + "/admin?tab=settings")
        choose(page, "#customerAccess", "Off")
        page.click("button:has-text('Save settings')")
        toast(page, "Settings saved")
        other = session()
        login(other, "customer")
        other.wait_for_selector("text=Customer access is currently switched off.")
        other.goto(BASE + "/register")
        unavailable = other.locator("text=Online ordering is currently unavailable").count() == 1
        shot(other, "18b-customer-access-off")
        choose(page, "#customerAccess", "On")
        page.click("button:has-text('Save settings')")
        toast(page, "Settings saved")
        record("UI-12", "Administrator switches customer access off", "Customer sign-in refused and registration closed", "Customer access is currently switched off.", unavailable)

        browser.close()

    with open("tests/ui_results.json", "w") as f:
        json.dump(results, f, indent=2)
    failed = [r for r in results if r["result"] == "Fail"]
    print(f"{len(results) - len(failed)} of {len(results)} browser checks passed")
    raise SystemExit(1 if failed else 0)


main()
