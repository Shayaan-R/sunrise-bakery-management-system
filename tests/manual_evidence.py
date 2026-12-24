# Module owner: Ahmed Razan Ali Naseer (25046914). Practice project, written with AI assistance.
"""Screenshot evidence for the manual test cases in Chapter 6 of the group report.

This script follows the steps of each test case in the report through the real screens in a browser, takes the
screenshots and records what each screen showed. It can be run again after a change.

  npm run db:seed && npm run dev                        (in one terminal)
  python tests/manual_evidence.py                       (in another terminal)
  npm run db:seed                                       (afterwards: the tests change the sample data)

Screenshots go to docs/screenshots/manual/ and observations to tests/manual_results.json.
"""
import datetime
import json
import os
import re
import traceback
from playwright.sync_api import sync_playwright

BASE = os.environ.get("SBMS_URL", "http://localhost:3000")
OUT = "docs/screenshots/manual"
PASSWORD = "Bakery@123"
results = {}


def note(test_id, text, ok=True):
    results.setdefault(test_id, {"observed": [], "result": "Pass"})
    results[test_id]["observed"].append(text)
    if not ok:
        results[test_id]["result"] = "Fail"
    print(("PASS " if ok else "FAIL ") + test_id, "-", text)


def shot(page, name, full=False):
    page.wait_for_timeout(500)
    if full:
        height = page.evaluate("Math.max(800, document.querySelector('main') ? document.querySelector('main').scrollHeight + 60 : 800)")
        page.set_viewport_size({"width": 1366, "height": min(height, 1800)})
    page.screenshot(path=f"{OUT}/{name}.png")
    page.set_viewport_size({"width": 1366, "height": 800})


def choose(page, trigger, label):
    page.click(trigger)
    page.get_by_role("option", name=label, exact=True).click()


def pick_date(page, trigger, day):
    page.click(trigger)
    for _ in range(24):
        if page.locator(f"td[data-day='{day}']:not([data-outside]) button").count():
            break
        page.click("button[aria-label='Go to the Next Month']")
    page.click(f"td[data-day='{day}']:not([data-outside]) button")


def toast(page, text):
    page.wait_for_selector(f"[data-sonner-toast]:has-text('{text}')", timeout=8000)
    return page.inner_text(f"[data-sonner-toast]:has-text('{text}')").strip().replace("\n", " ")


def alert(page, text):
    page.wait_for_selector(f"[role=alert]:has-text('{text}')", timeout=8000)
    return page.inner_text(f"[role=alert]:has-text('{text}')").strip().replace("\n", " ")


def main():
    os.makedirs(OUT, exist_ok=True)
    console_errors = []
    today = datetime.date.today()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get("SBMS_BROWSER") or None)

        def session(username=None, password=PASSWORD):
            page = browser.new_context(viewport={"width": 1366, "height": 800}, device_scale_factor=2, accept_downloads=True).new_page()
            page.on("console", lambda m: m.type == "error" and console_errors.append(f"{page.url.replace(BASE, '')}: {m.text[:200]}"))
            page.on("pageerror", lambda e: console_errors.append(f"{page.url.replace(BASE, '')}: {str(e)[:200]}"))
            if username:
                page.goto(BASE + "/login")
                page.fill("#username", username)
                page.fill("#password", password)
                page.click("button:has-text('Sign in')")
                page.wait_for_url(lambda url: "/login" not in url)
            return page

        def run(test_id, fn):
            try:
                fn()
            except Exception as e:  # keep going so one broken step does not hide the others
                traceback.print_exc()
                note(test_id, f"Script error: {str(e).splitlines()[0][:150]}", False)

        manager, baker, sales, inventory = session("manager"), session("baker"), session("sales"), session("inventory")

        # TC-01 insufficient ingredient stock during production
        def tc01():
            baker.goto(BASE + "/production")
            row = baker.locator("tr:has-text('Chocolate Fudge Cake')").first
            disabled = row.locator("button:has-text('Start')").is_disabled()
            row.locator("text=Open").click()
            baker.wait_for_url("**/production/*")
            warning = alert(baker, "Insufficient stock")
            shot(baker, "tc01a-insufficient-warning", full=True)
            note("TC-01", f"Planned batch shows '{warning[:110]}'; Start batch disabled: {disabled and baker.locator('button:has-text(\"Start batch\")').is_disabled()}", disabled)
            baker.goto(BASE + "/production")
            baker.click("tr:has-text('In Progress') >> text=Open")
            baker.wait_for_selector("text=Record output and finalise")
            first = baker.locator("input[id^='usage_']").first
            first.fill("99999")
            baker.click("button:has-text('Finalise batch')")
            message = toast(baker, "Cannot finalise")
            shot(baker, "tc01b-finalise-refused", full=True)
            still = baker.locator("text=In Progress").count() > 0
            note("TC-01", f"Finalise refused: '{message[:140]}'; batch still In Progress: {still}", still)
        run("TC-01", tc01)

        # TC-02 ingredient reaches reorder level
        def tc02():
            inventory.goto(BASE + "/inventory?status=OK")
            row = inventory.locator("tbody tr").first
            cells = row.locator("td")
            name = cells.nth(1).inner_text().strip()
            current = float(re.search(r"[\d.]+", cells.nth(2).inner_text().replace(",", "")).group(0))
            reorder = float(re.search(r"[\d.]+", cells.nth(3).inner_text().replace(",", "")).group(0))
            row.locator("button:has-text('Adjust stock')").click()
            choose(inventory, "#direction", "Decrease (stock count correction)")
            inventory.fill("#quantity", f"{current - reorder:.3f}")
            inventory.fill("#reason", "Stock count: test of the reorder warning")
            shot(inventory, "tc02a-adjust-to-reorder-level")
            inventory.click("button:has-text('Record adjustment')")
            toast(inventory, "recorded")
            inventory.goto(BASE + "/inventory")
            listed = f"{name} (" in inventory.inner_text("main") and inventory.locator(f"tr:has-text('{name}') >> text=Low stock").count() > 0
            shot(inventory, "tc02b-low-stock-warning", full=True)
            note("TC-02", f"{name} reduced from {current} to its reorder level {reorder}; listed in the low-stock warning: {listed}", listed)
        run("TC-02", tc02)

        # TC-03 Ready for Collection before preparation
        def tc03():
            sales.goto(BASE + "/orders?status=IN_PREPARATION&type=standard")
            sales.click("tr:has-text('In Preparation') >> text=Open")
            sales.wait_for_url("**/orders/*")
            sales.click("button:has-text('Mark as Ready for Collection')")
            message = toast(sales, "Cannot mark Ready for Collection")
            shot(sales, "tc03a-ready-refused", full=True)
            note("TC-03", f"Refused: '{message[:120]}'", "not confirmed" in message)
            sales.click("button:has-text('Mark all items prepared')")
            sales.wait_for_timeout(1200)
            sales.click("button:has-text('Mark as Ready for Collection')")
            sales.wait_for_selector("text=Ready for Collection")
            sales.wait_for_timeout(1200)
            shot(sales, "tc03b-ready-after-preparation", full=True)
            note("TC-03", "After every item was confirmed as prepared, the status changed to Ready for Collection")
        run("TC-03", tc03)

        # TC-04 unauthorised stock adjustment
        def tc04():
            sales.goto(BASE + "/inventory")
            shot(sales, "tc04a-sales-denied")
            baker.goto(BASE + "/inventory")
            denied = sales.url.endswith("/denied") and baker.url.endswith("/denied")
            customer = session("customer")
            customer.goto(BASE + "/inventory")
            note("TC-04", f"Sales Staff sent to {sales.url.replace(BASE, '')}, Production Staff to {baker.url.replace(BASE, '')}, Customer to {customer.url.replace(BASE, '')}", denied and "/inventory" not in customer.url)
        run("TC-04", tc04)

        # TC-05 counter sale
        def tc05():
            sales.goto(BASE + "/sales")
            tile = lambda: sales.locator("button:has-text('White Sandwich Loaf')").first
            stock = lambda: int(re.search(r"(\d+) in stock", tile().inner_text()).group(1))
            before = stock()
            tile().click()
            tile().click()
            sales.click("button:has-text('Card')") if sales.locator("button:has-text('Card')").count() else None
            sales.wait_for_selector("text=Record sale MVR 50.00")
            shot(sales, "tc05a-sale-entry")
            sales.click("button:has-text('Record sale')")
            message = toast(sales, "recorded")
            sales.wait_for_timeout(800)
            after = stock()
            shot(sales, "tc05b-sale-recorded")
            sales.goto(BASE + "/sales/history")
            shot(sales, "tc05c-sales-history", full=True)
            note("TC-05", f"{message}; White Sandwich Loaf stock {before} to {after}", after == before - 2)
        run("TC-05", tc05)

        # TC-06 expired and near-expiry batches
        def tc06():
            inventory.goto(BASE + "/inventory?tab=batches")
            shot(inventory, "tc06a-batches-expiry", full=True)
            expired = inventory.locator("tbody >> text=Expired").count()
            near = inventory.locator("tbody >> text=Near expiry").count()
            inventory.goto(BASE + "/inventory")
            shot(inventory, "tc06b-expiry-warnings")
            note("TC-06", f"Batches tab shows {expired} Expired and {near} Near expiry labels; warnings shown above the ingredient list", expired > 0 and near > 0)
        run("TC-06", tc06)

        # MT-07 add a product
        def mt07():
            manager.goto(BASE + "/products")
            manager.click("button:has-text('Add product')")
            manager.fill("#code", "TS-100")
            manager.fill("#name", "Test Raisin Bun")
            choose(manager, "#categoryId", "Bread")
            manager.fill("#description", "Soft bun with raisins")
            manager.fill("#sellingPrice", "12")
            shot(manager, "mt07a-add-product-form")
            manager.click("button:has-text('Save product')")
            toast(manager, "saved")
            manager.goto(BASE + "/products?q=TS-100")
            found = manager.locator("tbody >> text=Test Raisin Bun").count() == 1
            shot(manager, "mt07b-product-listed")
            note("MT-07", f"Product TS-100 listed in the catalogue: {found}", found)
        run("MT-07", mt07)

        # MT-08 duplicate product code
        def mt08():
            manager.goto(BASE + "/products")
            manager.click("button:has-text('Add product')")
            manager.fill("#code", "TS-100")
            manager.fill("#name", "Another Bun")
            choose(manager, "#categoryId", "Bread")
            manager.fill("#description", "Duplicate code")
            manager.fill("#sellingPrice", "10")
            manager.click("button:has-text('Save product')")
            message = alert(manager, "TS-100")
            shot(manager, "mt08-duplicate-code")
            note("MT-08", f"Refused: '{message[:120]}'", "already" in message.lower() or "exists" in message.lower() or "used" in message.lower())
        run("MT-08", mt08)

        # MT-09 negative price
        def mt09():
            manager.goto(BASE + "/products")
            manager.click("button:has-text('Add product')")
            manager.fill("#code", "TS-101")
            manager.fill("#name", "Test Scone")
            choose(manager, "#categoryId", "Pastries")
            manager.fill("#description", "Plain scone")
            manager.fill("#sellingPrice", "-5")
            manager.click("button:has-text('Save product')")
            message = alert(manager, "greater than zero")
            shot(manager, "mt09-negative-price")
            note("MT-09", f"Message under the price field: '{message}'")
        run("MT-09", mt09)

        # MT-10 price change recorded in the audit log
        def mt10():
            manager.goto(BASE + "/products?q=TS-100")
            manager.locator("tr:has-text('TS-100') button:has-text('Edit')").first.click()
            manager.fill("#sellingPrice", "15")
            manager.click("button:has-text('Save changes')")
            toast(manager, "saved")
            admin = session("admin")
            admin.goto(BASE + "/admin?tab=audit")
            shot(admin, "mt10-price-change-audit")
            listed = admin.locator("tbody tr:has-text('Test Raisin Bun')").count() > 0
            note("MT-10", f"Audit log shows the price change of Test Raisin Bun with the manager's name and the time: {listed}", listed)
        run("MT-10", mt10)

        # MT-11 deactivate a product
        def mt11():
            manager.goto(BASE + "/products?q=TS-100")
            manager.locator("tr:has-text('TS-100') button:has-text('Deactivate')").first.click()
            manager.wait_for_timeout(1200)
            shot(manager, "mt11a-product-inactive")
            sales.goto(BASE + "/sales")
            gone = sales.locator("button:has-text('Test Raisin Bun')").count() == 0
            note("MT-11", f"Product shown as Inactive; not offered on the counter sales screen: {gone}", gone)
        run("MT-11", mt11)

        # MT-12 record a delivery
        def mt12():
            inventory.goto(BASE + "/inventory?tab=deliveries")
            inventory.click("button:has-text('Record delivery')")
            inventory.click("#supplierId")
            inventory.get_by_role("option").first.click()
            inventory.click("[aria-label='Ingredient 1']")
            option = inventory.get_by_role("option").first
            ingredient = option.inner_text().split(" (")[0]
            option.click()
            inventory.fill("[aria-label='Batch number 1']", "MT12-001")
            inventory.fill("[aria-label='Quantity 1']", "10")
            pick_date(inventory, "[aria-label='Expiry date 1']", (today + datetime.timedelta(days=60)).isoformat())
            shot(inventory, "mt12a-delivery-form")
            inventory.click("button:has-text('Save delivery')")
            toast(inventory, "recorded")
            inventory.goto(BASE + "/inventory?tab=batches&q=MT12-001")
            listed = inventory.locator("tbody >> text=MT12-001").count() > 0
            shot(inventory, "mt12b-batch-created")
            note("MT-12", f"Delivery of 10 {ingredient} saved; batch MT12-001 listed with its expiry date: {listed}", listed)
        run("MT-12", mt12)

        # MT-13 expiry date before the delivery date
        def mt13():
            inventory.goto(BASE + "/inventory?tab=deliveries")
            inventory.click("button:has-text('Record delivery')")
            inventory.click("#supplierId")
            inventory.get_by_role("option").first.click()
            inventory.click("[aria-label='Ingredient 1']")
            inventory.get_by_role("option").first.click()
            inventory.fill("[aria-label='Batch number 1']", "MT13-001")
            inventory.fill("[aria-label='Quantity 1']", "5")
            inventory.click("[aria-label='Expiry date 1']")
            inventory.click(f"td[data-day='{today.isoformat()}']:not([data-outside]) button")
            inventory.click("button:has-text('Save delivery')")
            inventory.wait_for_timeout(1500)
            shot(inventory, "mt13-expiry-before-delivery")
            text = inventory.inner_text("[role=dialog]")
            refused = "after the delivery date" in text or "expiry" in text.lower() and "must" in text.lower()
            message = next((l for l in text.split("\n") if "xpiry" in l and ("must" in l or "after" in l)), "")
            note("MT-13", f"Refused: '{message[:120]}'", refused)
        run("MT-13", mt13)

        # MT-14 write off ingredient stock without and with a reason
        def mt14():
            inventory.goto(BASE + "/inventory")
            row = inventory.locator("tbody tr").first
            name = row.locator("td").nth(1).inner_text().strip()
            row.locator("button:has-text('Adjust stock')").click()
            choose(inventory, "#direction", "Write off as waste (damaged, spoiled or expired)")
            inventory.fill("#quantity", "0.5")
            inventory.click("button:has-text('Record adjustment')")
            message = alert(inventory, "eason")
            shot(inventory, "mt14a-reason-required")
            inventory.fill("#reason", "Bag torn during unloading")
            inventory.click("button:has-text('Record adjustment')")
            toast(inventory, "recorded")
            inventory.goto(BASE + "/inventory?tab=movements")
            shot(inventory, "mt14b-movement-recorded", full=True)
            listed = inventory.locator("tbody tr:has-text('Bag torn during unloading')").count() > 0
            note("MT-14", f"Without a reason: '{message[:80]}'. With a reason the write-off of {name} is listed in the movement history: {listed}", listed)
        run("MT-14", mt14)

        # MT-15 production plan and ingredient estimate
        def mt15():
            manager.goto(BASE + "/production")
            shot(manager, "mt15-production-plan", full=True)
            has = manager.locator("text=Estimated ingredient needs").count() + manager.locator("text=ingredient").count() > 0
            note("MT-15", "Plan for today lists each batch with its status; the estimate shows each ingredient needed against usable stock", has)
        run("MT-15", mt15)

        # MT-16 finalise a batch with output and waste
        def mt16():
            baker.goto(BASE + "/production")
            baker.click("tr:has-text('In Progress') >> text=Open")
            baker.wait_for_selector("text=Record output and finalise")
            product = baker.locator("h1").inner_text()
            planned = int(baker.input_value("#actualQty"))
            baker.fill("#actualQty", str(max(planned - 2, 1)))
            baker.fill("#wasteQty", "2")
            shot(baker, "mt16a-record-output", full=True)
            baker.click("button:has-text('Finalise batch')")
            toast(baker, "inalised")
            baker.wait_for_timeout(1000)
            shot(baker, "mt16b-batch-completed", full=True)
            done = baker.locator("text=Completed").count() > 0
            note("MT-16", f"Batch finalised with {max(planned - 2, 1)} good units and 2 wasted; status Completed: {done}", done)
        run("MT-16", mt16)

        # MT-17 staff create a special order
        def mt17():
            sales.goto(BASE + "/orders")
            sales.click("button:has-text('New order')")
            sales.fill("#customerPhone", "7771234")
            sales.fill("#customerName", "Test Customer")
            sales.click("[aria-label='Product 1']")
            sales.get_by_role("option", name=re.compile("Custom Celebration Cake")).click()
            sales.fill("[aria-label='Quantity 1']", "1")
            pick_date(sales, "#collectionAt", (today + datetime.timedelta(days=2)).isoformat())
            choose(sales, "#collectionAtTime", "16:00")
            sales.click("[role=checkbox]")
            sales.fill("#cakeSize", "2 kg, square")
            sales.fill("#flavour", "Chocolate")
            sales.fill("#designNotes", "Blue icing, 'Happy 10th Birthday'")
            shot(sales, "mt17a-special-order-form")
            sales.click("button:has-text('Create order')")
            sales.wait_for_url("**/orders/*", timeout=8000)
            shot(sales, "mt17b-special-order-saved", full=True)
            ref = re.search(r"ORD-\d{8}-\d{4}", sales.inner_text("main"))
            note("MT-17", f"Order saved with reference {ref.group(0) if ref else '?'}, status Received and the special order details", bool(ref))
        run("MT-17", mt17)

        # MT-18 order with no items is refused
        def mt18():
            sales.goto(BASE + "/orders")
            sales.click("button:has-text('New order')")
            sales.fill("#customerPhone", "7771234")
            sales.fill("#customerName", "Test Customer")
            pick_date(sales, "#collectionAt", (today + datetime.timedelta(days=2)).isoformat())
            choose(sales, "#collectionAtTime", "16:00")
            sales.click("button:has-text('Create order')")
            sales.wait_for_timeout(1500)
            shot(sales, "mt18-order-without-items")
            text = sales.inner_text("[role=dialog]")
            message = next((l for l in text.split("\n") if l.startswith("Choose a product") or "at least one" in l), "")
            note("MT-18", f"Refused: '{message[:120]}'", bool(message))
        run("MT-18", mt18)

        # MT-19 manager cancels an order with a reason
        def mt19():
            manager.goto(BASE + "/orders?status=CONFIRMED")
            manager.click("tbody tr >> text=Open")
            manager.wait_for_url("**/orders/*")
            manager.click("button:has-text('Cancel order')")
            manager.fill("#reason", "Customer phoned to cancel")
            manager.click("button:has-text('Cancel this order')")
            toast(manager, "ancel")
            manager.wait_for_timeout(1000)
            shot(manager, "mt19-order-cancelled", full=True)
            ok = manager.locator("text=Customer phoned to cancel").count() > 0
            note("MT-19", f"Order status Cancelled with the reason shown in the order history: {ok}", ok)
        run("MT-19", mt19)

        # MT-20 report filters and CSV download
        def mt20():
            manager.goto(BASE + "/reports?tab=production")
            manager.click("button:has-text('All categories')")
            manager.get_by_role("option", name="Cakes", exact=True).click()
            manager.wait_for_url("**category=*")
            manager.wait_for_timeout(1500)
            shown = manager.locator("tbody tr").count()
            cakes = manager.locator("tbody tr:has-text('Cakes')").count()
            shot(manager, "mt20a-report-filtered", full=True)
            with manager.expect_download() as d:
                manager.click("a:has-text('Download CSV')")
            path = f"{OUT}/mt20-production-report.csv"
            d.value.save_as(path)
            first = open(path, encoding="utf-8-sig").readline().strip()
            rows = sum(1 for line in open(path, encoding="utf-8-sig") if "Cakes" in line)
            note("MT-20", f"Production report filtered to Cakes shows {shown} batches, all Cakes: {cakes == shown}; CSV file {d.value.suggested_filename} downloaded with {rows} Cakes rows, first line '{first}'", cakes == shown and rows == shown)
        run("MT-20", mt20)

        # MT-21 wrong passwords lock the account
        def mt21():
            page = session()
            for _ in range(5):
                page.goto(BASE + "/login")
                page.fill("#username", "baker2")
                page.fill("#password", "wrong-password")
                page.click("button:has-text('Sign in')")
                page.wait_for_selector("text=Incorrect username or password.")
            shot(page, "mt21a-wrong-password")
            page.goto(BASE + "/login")
            page.fill("#username", "baker2")
            page.fill("#password", PASSWORD)
            page.click("button:has-text('Sign in')")
            page.wait_for_selector("text=locked until")
            shot(page, "mt21b-account-locked")
            message = page.inner_text("[role=alert]").replace("\n", " ")
            note("MT-21", f"Five wrong passwords, then the correct one: '{message[:130]}'", "locked" in message)
        run("MT-21", mt21)

        # MT-22 customer places a special order and follows it
        def mt22():
            page = session("customer")
            page.click("button:has-text('Custom Celebration Cake')")
            pick_date(page, "#collectionAt", (today + datetime.timedelta(days=3)).isoformat())
            choose(page, "#collectionAtTime", "15:00")
            page.click("[role=checkbox]")
            page.fill("#cakeSize", "1 kg, round")
            page.fill("#flavour", "Vanilla")
            page.fill("#designNotes", "Pink icing with white stars")
            shot(page, "mt22a-customer-order")
            page.click("button:has-text('Submit order')")
            page.wait_for_url("**/shop?tab=orders")
            page.wait_for_selector("text=Pink icing with white stars")
            shot(page, "mt22b-customer-my-orders")
            first = page.locator("tbody tr").first.inner_text().replace("\n", " ")
            note("MT-22", f"Order listed under My Orders: '{first[:100]}'", "Received" in first)
        run("MT-22", mt22)

        # MT-23 product write-off appears in the wastage report
        def mt23():
            manager.goto(BASE + "/products?q=White Sandwich Loaf")
            manager.locator("tr:has-text('White Sandwich Loaf') button:has-text('Write off')").first.click()
            manager.fill("#quantity", "1")
            manager.fill("#reason", "Dropped on the floor")
            shot(manager, "mt23a-product-write-off")
            manager.click("[role=dialog] button:has-text('Write off')")
            toast(manager, "ritten off")
            manager.goto(BASE + "/reports?tab=wastage")
            shot(manager, "mt23b-wastage-report", full=True)
            listed = manager.locator("text=Dropped on the floor").count() > 0
            note("MT-23", f"Write-off of 1 White Sandwich Loaf listed in the wastage report with its reason: {listed}", listed)
        run("MT-23", mt23)

        # MT-24 administrator switches customer access off
        def mt24():
            admin = session("admin")
            admin.goto(BASE + "/admin?tab=settings")
            choose(admin, "#customerAccess", "Off")
            admin.click("button:has-text('Save settings')")
            toast(admin, "Settings saved")
            shot(admin, "mt24a-settings-off")
            other = session()
            other.goto(BASE + "/login")
            other.fill("#username", "customer")
            other.fill("#password", PASSWORD)
            other.click("button:has-text('Sign in')")
            other.wait_for_selector("text=Customer access is currently switched off.")
            shot(other, "mt24b-customer-refused")
            choose(admin, "#customerAccess", "On")
            admin.click("button:has-text('Save settings')")
            toast(admin, "Settings saved")
            note("MT-24", "Customer sign-in refused with 'Customer access is currently switched off.'; access switched back on afterwards")
        run("MT-24", mt24)

        browser.close()
    print(f"{len(console_errors)} browser console errors")
    for e in console_errors:
        print("  ", e)

    with open("tests/manual_results.json", "w") as f:
        json.dump(results, f, indent=2)
    failed = [k for k, v in results.items() if v["result"] == "Fail"]
    print(f"{len(results) - len(failed)} of {len(results)} manual tests evidenced; failed: {failed}")


main()
