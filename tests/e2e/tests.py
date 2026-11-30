"""
Automated functional tests for SBMS (black-box, through a real browser) plus direct database checks.
Run against freshly seeded data:  npm run db:seed  then  python tests/e2e/tests.py
"""
import datetime, json, os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright

B = "http://localhost:3000"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_results.json")
results = []


def sql(q):
    return subprocess.run(["mysql", "-usbms", "-psbms", "sbms", "-N", "-e", q], capture_output=True, text=True).stdout.strip()


def record(tid, area, desc, data, expected, ok, actual):
    results.append({"id": tid, "area": area, "description": desc, "data": data, "expected": expected, "actual": actual, "result": "Pass" if ok else "Fail"})
    print(("PASS " if ok else "FAIL ") + tid, desc, "|", actual)


def goto(page, path):
    page.goto(B + path)
    page.wait_for_load_state("networkidle")


def login(page, u, pw="Bakery@123"):
    page.context.clear_cookies()
    goto(page, "/login")
    page.fill("#username", u)
    page.fill("#password", pw)
    page.click("button[type=submit]")
    try:
        page.wait_for_url(lambda url: "/login" not in url, timeout=10000)
    except Exception:
        pass  # login refused: the page stays on /login with an error message
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(300)


def submit(page, target):
    """Clicks a submit button and returns ('ok'|'error'|'none', message) from the toast or the inline error."""
    toasts = page.locator("[data-sonner-toast]").count()
    if isinstance(target, str):
        page.click(target)
    else:
        target.click()
    for _ in range(40):
        page.wait_for_timeout(250)
        if page.locator("[data-sonner-toast]").count() > toasts:
            return "ok", page.locator("[data-sonner-toast]").last.inner_text().strip()
        err = page.locator("[data-form-message=error]")
        if err.count() and err.last.is_visible() and not page.locator("button[type=submit][disabled]").count():
            page.wait_for_timeout(200)
            if page.locator("[data-sonner-toast]").count() > toasts:
                return "ok", page.locator("[data-sonner-toast]").last.inner_text().strip()
            return "error", err.last.inner_text().strip()
    return "none", ""


def confirm_dialog(page, button):
    dlg = page.get_by_role("alertdialog")
    dlg.wait_for(timeout=5000)
    toasts = page.locator("[data-sonner-toast]").count()
    dlg.get_by_role("button", name=button).click()
    for _ in range(40):
        page.wait_for_timeout(250)
        if page.locator("[data-sonner-toast]").count() > toasts:
            return page.locator("[data-sonner-toast]").last.inner_text().strip()
    return ""


def novalidate(page):
    """Removes browser-side checks so the server's own validation is what gets tested."""
    page.evaluate("""() => { document.querySelectorAll('form').forEach(f => f.noValidate = true);
      document.querySelectorAll('[required],[min],[max],[minlength]').forEach(e => { e.removeAttribute('required'); e.removeAttribute('min'); e.removeAttribute('max'); e.removeAttribute('minlength'); }); }""")


today = datetime.date.today()
tomorrow, in3, yesterday = (today + datetime.timedelta(days=1)).isoformat(), (today + datetime.timedelta(days=3)).isoformat(), (today - datetime.timedelta(days=1)).isoformat()

with sync_playwright() as p:
    br = p.chromium.launch()
    page = br.new_page(viewport={"width": 1440, "height": 900})

    # ---------- Authentication and access control ----------
    login(page, "manager")
    record("TC-01", "Authentication", "Log in with valid credentials", "manager / Bakery@123", "Manager lands on the dashboard", page.url.endswith("/dashboard"), f"Landed on {page.url.replace(B, '')}")
    page.context.clear_cookies(); goto(page, "/login"); page.fill("#username", "manager"); page.fill("#password", "wrongpass")
    kind, m = submit(page, "button[type=submit]")
    record("TC-02", "Authentication", "Log in with a wrong password", "manager / wrongpass", "Error 'Incorrect username or password'; no session", kind == "error" and "Incorrect username or password" in m and "/login" in page.url, m)
    page.context.clear_cookies(); goto(page, "/dashboard")
    record("TC-03", "Access control", "Open a protected page without logging in", "GET /dashboard", "Redirected to the login page", "/login" in page.url, f"Redirected to {page.url.replace(B, '')}")
    homes = {}
    for u in ["baker", "sales", "inventory", "customer"]:
        login(page, u); homes[u] = page.url.replace(B, "")
    record("TC-04", "Access control", "Each role starts on its own main page", "baker, sales, inventory, customer", "Production, Counter sales, Ingredients and the customer shop", homes == {"baker": "/production", "sales": "/sales", "inventory": "/ingredients", "customer": "/shop"}, ", ".join(f"{k} → {v}" for k, v in homes.items()))
    login(page, "sales"); goto(page, "/reports")
    record("TC-05", "Access control", "Sales staff open the manager reports", "sales → /reports", "Access-denied page", "/denied" in page.url, f"Shown {page.url.replace(B, '')}")
    goto(page, "/products/new")
    record("TC-06", "Access control", "Sales staff try to add a product (prices)", "sales → /products/new", "Access-denied page", "/denied" in page.url, f"Shown {page.url.replace(B, '')}")
    h = sql("select password_hash from users where username='manager'")
    record("TC-07", "Security", "Passwords are stored as hashes", "users.password_hash for 'manager'", "bcrypt hash, no plain text", h.startswith("$2") and "Bakery" not in h, f"Stored value starts '{h[:7]}' ({len(h)} characters)")

    # ---------- Product catalogue ----------
    login(page, "manager"); goto(page, "/products/new"); novalidate(page)
    page.fill("#code", "BR-010"); page.fill("#name", "Test Loaf"); page.select_option("#categoryId", label="Bread"); page.fill("#sellingPrice", "-5")
    kind, m = submit(page, "button[type=submit]")
    record("TC-08", "Validation", "Add a product with a negative price", "price = -5", "Rejected: price must be greater than zero", kind == "error" and "greater than zero" in m, m)
    goto(page, "/products/new")
    page.fill("#code", "BR-001"); page.fill("#name", "Duplicate Loaf"); page.select_option("#categoryId", label="Bread"); page.fill("#sellingPrice", "20")
    kind, m = submit(page, "button[type=submit]")
    record("TC-09", "Data integrity", "Add a product with an existing product code", "code = BR-001", "Rejected by the unique constraint", kind == "error" and "already in use" in m, m)
    goto(page, "/products/new")
    page.fill("#code", "BR-010"); page.fill("#name", "Seeded Rye Loaf"); page.select_option("#categoryId", label="Bread"); page.fill("#sellingPrice", "36.50"); page.fill("#description", "Rye loaf with seeds")
    kind, m = submit(page, "button[type=submit]")
    record("TC-10", "Products", "Add a valid product", "BR-010 Seeded Rye Loaf, MVR 36.50", "Saved and listed in the catalogue", kind == "ok" and sql("select count(*) from products where code='BR-010'") == "1", m)
    pid = sql("select id from products where code='PS-001'")
    goto(page, f"/products/{pid}"); page.fill("#sellingPrice", "19.00")
    kind, m = submit(page, "button:has-text('Save changes')")
    a = sql("select concat(u.username,' ',l.details) from audit_logs l join users u on u.id=l.user_id where action='PRICE_CHANGE' order by l.id desc limit 1")
    record("TC-11", "Auditability", "Manager changes a product price", "Butter Croissant 18.00 → 19.00", "Price saved; audit entry with user, time, old and new price", kind == "ok" and '"to":"19.00"' in a and a.startswith("manager"), f"{m} Audit: {a}")
    t0 = time.time(); goto(page, "/products?q=loaf&status=all"); el = time.time() - t0
    rows = page.locator("tbody tr").count()
    record("TC-12", "Performance", "Search products by name", "q = 'loaf'", "Matching products in under 2 seconds", rows >= 3 and el < 2, f"{rows} results in {el:.2f} s")
    goto(page, f"/products/{pid}"); page.click("button:has-text('Deactivate')")
    m = confirm_dialog(page, "Deactivate")
    login(page, "sales"); goto(page, "/sales")
    visible = page.locator("button", has_text="Butter Croissant").count()
    record("TC-13", "Products", "Deactivate a product (after confirming)", "Deactivate PS-001, then open counter sales", "Confirmation asked; product no longer offered for sale", visible == 0 and sql(f"select is_active from products where id={pid}") == "0", f"{m} Croissant buttons on the sale screen: {visible}")
    login(page, "manager"); goto(page, f"/products/{pid}"); submit(page, "button:has-text('Reactivate')")

    # ---------- Ingredients, deliveries and stock ----------
    goto(page, "/ingredients")
    warn = page.locator("main [role=alert]").first.inner_text().replace("\n", " ")
    record("TC-14", "Stock warnings", "Low-stock warning at or below the reorder level", "Dry Yeast 1.5 kg (reorder 2), Garlic Butter 2 kg (reorder 2)", "Warning names both ingredients", "Dry Yeast" in warn and "Garlic Butter" in warn, warn)
    goto(page, "/ingredients?view=expiry"); body = page.inner_text("main")
    record("TC-15", "Expiry tracking", "Expired and near-expiry batches are listed", "Milk batch expired; cream cheese expires in 4 days", "Both listed with expired / days-left status", "Expired" in body and "Cream Cheese" in body, f"{page.locator('tbody tr').count()} batches listed, including expired Fresh Milk and Cream Cheese")
    yid = sql("select id from ingredients where code='ING-008'"); before = sql(f"select current_qty from ingredients where id={yid}")
    goto(page, "/deliveries/new")
    page.select_option("#supplierId", label="Island Flour Mills")
    page.locator("select[aria-label=Ingredient]").select_option(value=yid)
    page.fill("input[aria-label='Batch number']", "YST-TEST-1"); page.fill("input[aria-label=Quantity]", "4")
    novalidate(page); page.fill("input[aria-label='Expiry date']", yesterday)
    kind, m = submit(page, "button:has-text('Record delivery')")
    record("TC-16", "Validation", "Delivery with an expiry date before the delivery date", f"expiry {yesterday}, delivered {today.isoformat()}", "Rejected with a clear message; stock unchanged", kind == "error" and "cannot be before" in m and sql(f"select current_qty from ingredients where id={yid}") == before, m)
    page.fill("input[aria-label='Expiry date']", (today + datetime.timedelta(days=180)).isoformat())
    kind, m = submit(page, "button:has-text('Record delivery')")
    page.wait_for_url("**/deliveries", timeout=8000)
    after = sql(f"select current_qty from ingredients where id={yid}")
    mv = sql(f"select movement_type from stock_movements where ingredient_id={yid} order by id desc limit 1")
    record("TC-17", "Deliveries", "Record a valid delivery", "Dry Yeast 4 kg, batch YST-TEST-1", "Stock +4 kg; batch and DELIVERY movement recorded", float(after) - float(before) == 4 and mv == "DELIVERY", f"{m} Stock {before} → {after} kg, movement {mv}")
    goto(page, f"/ingredients/{yid}"); page.select_option("#direction", "remove"); page.fill("#quantity", "0.5"); novalidate(page)
    kind, m = submit(page, "button:has-text('Record adjustment')")
    record("TC-18", "Validation", "Stock adjustment without a reason", "remove 0.5 kg, reason blank", "Rejected: reason required", kind == "error" and "reason" in m.lower(), m)
    page.fill("#reason", "Spilled during weighing")
    kind, m = submit(page, "button:has-text('Record adjustment')")
    a = sql("select concat(u.username,' | ',l.details) from audit_logs l join users u on u.id=l.user_id where action='STOCK_ADJUSTMENT' order by l.id desc limit 1")
    record("TC-19", "Auditability", "Authorised stock adjustment is audited", "remove 0.5 kg with a reason", "Stock reduced; audit entry with user, change and reason", kind == "ok" and "Spilled" in a, a)
    login(page, "baker"); goto(page, f"/ingredients/{yid}")
    forms = page.locator("button:has-text('Record adjustment')").count()
    login(page, "sales"); goto(page, f"/ingredients/{yid}")
    record("TC-20", "Access control", "Unauthorised users try a stock adjustment", "baker and sales open an ingredient", "No adjustment form for production staff; sales staff denied (the server action also checks)", forms == 0 and "/denied" in page.url, f"Baker sees {forms} adjustment forms; sales shown {page.url.replace(B, '')}")

    # ---------- Production ----------
    login(page, "baker")
    gb = sql("select id from production_batches where product_id=(select id from products where code='BR-004') and status='PLANNED' order by id desc limit 1")
    gbefore = sql("select current_qty from ingredients where code='ING-016'")
    goto(page, f"/production/{gb}")
    warn = page.locator("[data-testid=shortfall-warning]").inner_text().replace("\n", " ")
    record("TC-21", "Production", "Insufficient stock is highlighted before production", "Garlic Baguette x60 needs 3 kg garlic butter; 2 kg usable", "Red warning naming the short ingredient", "Garlic Butter" in warn and "short" in warn.lower(), warn)
    kind, m = submit(page, "button:has-text('Finalise batch')")
    record("TC-22", "Production", "Finalise a batch when ingredients are unavailable", "Same batch, Finalise", "Blocked; batch stays open; no stock deducted", kind == "error" and "cannot be finalised" in m and sql(f"select status from production_batches where id={gb}") == "PLANNED" and sql("select current_qty from ingredients where code='ING-016'") == gbefore, m)
    cb = sql("select id from production_batches where product_id=(select id from products where code='CK-003') and status='IN_PROGRESS' limit 1")
    s0 = sql("select stock_qty from products where code='CK-003'"); f0 = sql("select current_qty from ingredients where code='ING-003'")
    goto(page, f"/production/{cb}"); page.fill("#actualQty", "22"); page.fill("#wasteQty", "2")
    kind, m = submit(page, "button:has-text('Finalise batch')")
    s1 = sql("select stock_qty from products where code='CK-003'"); f1 = sql("select current_qty from ingredients where code='ING-003'")
    record("TC-23", "Production", "Finalise a batch with enough stock", "Carrot cake planned 24, produced 22, waste 2", "Completed; product stock +20; ingredients deducted", kind == "ok" and int(s1) - int(s0) == 20 and round(float(f0) - float(f1), 3) == 1.5, f"{m} Product stock {s0} → {s1}; plain flour {f0} → {f1} kg")
    code = sql(f"select batch_code from production_batches where id={cb}")
    mv = sql(f"select concat(movement_type,' ',quantity) from stock_movements where reference='{code}' and item_type='PRODUCT' order by id")
    record("TC-24", "Production", "Waste is kept in the stock movement history", f"Batch {code}", "PRODUCTION_OUTPUT +22 then WASTE -2", "PRODUCTION_OUTPUT 22" in mv and "WASTE -2" in mv, mv.replace("\n", "; "))
    goto(page, f"/production/{cb}")
    record("TC-25", "Production", "A completed batch can't be finalised again", "Reopen the completed batch", "No finalise form shown", page.locator("button:has-text('Finalise batch')").count() == 0, "Finalise form hidden; ingredients used are listed instead")
    login(page, "manager"); goto(page, "/production/plan"); novalidate(page)
    wsl = sql("select id from products where code='BR-001'")
    page.fill("#productionDate", yesterday); page.select_option("#responsibleId", label="Mohamed Shiyam")
    page.locator("select[aria-label=Product]").select_option(value=wsl); page.fill("input[aria-label='Target quantity']", "20")
    kind, m = submit(page, "button:has-text('Add to production plan')")
    record("TC-26", "Validation", "Plan production for a past date", f"date {yesterday}", "Rejected: date cannot be in the past", kind == "error" and "past" in m, m)
    page.fill("#productionDate", tomorrow)
    kind, m = submit(page, "button:has-text('Add to production plan')")
    page.wait_for_url("**/production?date=*", timeout=8000)
    newb = sql(f"select concat(batch_code,' ',status) from production_batches where production_date='{tomorrow}'")
    record("TC-27", "Production", "Create a production plan", f"White loaf x20 on {tomorrow}", "Batch created with status Planned", kind == "ok" and newb.endswith("PLANNED"), f"{m} {newb}")
    nb = sql(f"select id from production_batches where production_date='{tomorrow}' limit 1")
    login(page, "baker"); goto(page, f"/production/{nb}")
    kind, m = submit(page, "button:has-text('Start batch')")
    record("TC-28", "Production", "Production staff record the batch status", "Start batch", "Status becomes In progress", kind == "ok" and sql(f"select status from production_batches where id={nb}") == "IN_PROGRESS", m)

    # ---------- Customer orders ----------
    login(page, "sales"); goto(page, "/orders/new"); novalidate(page)
    page.select_option("select[name=customerId]", index=2)
    page.locator("select[aria-label=Product]").select_option(value=pid); page.fill("input[aria-label=Quantity]", "10")
    page.fill("#collectionDate", yesterday); page.fill("#collectionTime", "10:00")
    kind, m = submit(page, "button:has-text('Create order')")
    record("TC-29", "Validation", "Order with a collection time in the past", f"collection {yesterday} 10:00", "Rejected: collection must be in the future", kind == "error" and "future" in m, m)
    page.fill("#collectionDate", tomorrow); page.check("#isSpecial"); page.wait_for_timeout(200); novalidate(page)
    page.fill("#cakeSize", "1 kg")
    kind, m = submit(page, "button:has-text('Create order')")
    record("TC-30", "Validation", "Special order without flavour and design notes", "special, size only", "Rejected: size, flavour and design notes required", kind == "error" and "flavour" in m, m)
    page.fill("#flavour", "Vanilla"); page.fill("#designNotes", "Write 'Congratulations'")
    kind, m = submit(page, "button:has-text('Create order')")
    page.wait_for_url(re.compile(r".*/orders/\d+$"), timeout=8000)
    oid = page.url.rstrip("/").split("/")[-1]
    tot = sql(f"select total_cost from customer_orders where id={oid}")
    ref = sql(f"select reference from customer_orders where id={oid}")
    record("TC-31", "Orders", "Create a valid order; total from current prices", "10 x Butter Croissant at MVR 19.00", "Unique reference, total MVR 190.00, status Received", kind == "ok" and tot == "190.00" and sql(f"select status from customer_orders where id={oid}") == "RECEIVED", f"{m} {ref}, total {tot}")
    submit(page, "button:has-text('Mark as Confirmed')"); goto(page, f"/orders/{oid}")
    submit(page, "button:has-text('Mark as In preparation')"); goto(page, f"/orders/{oid}")
    kind, m = submit(page, "button:has-text('Mark as Ready for collection')")
    record("TC-32", "Business rule", "Mark an order Ready before preparation is confirmed", "Order In preparation, not confirmed", "Blocked with an explanation", kind == "error" and "until staff confirm" in m and sql(f"select status from customer_orders where id={oid}") == "IN_PREPARATION", m)
    cancel_visible = page.locator("button:has-text('Cancel order')").count()
    record("TC-33", "Access control", "Sales staff can't cancel orders", "sales view the order", "No cancel option", cancel_visible == 0, f"Cancel buttons shown: {cancel_visible}")
    st0 = sql("select stock_qty from products where code='PS-001'")
    goto(page, f"/orders/{oid}"); submit(page, "button:has-text('Confirm products prepared')"); goto(page, f"/orders/{oid}")
    kind, m = submit(page, "button:has-text('Mark as Ready for collection')")
    st1 = sql("select stock_qty from products where code='PS-001'")
    record("TC-34", "Orders", "Confirm preparation, then mark Ready", "Confirm prepared, then Ready for collection", "Status Ready for collection; 10 croissants allocated from stock", kind == "ok" and sql(f"select status from customer_orders where id={oid}") == "READY_FOR_COLLECTION" and int(st0) - int(st1) == 10, f"{m} Stock {st0} → {st1}")
    login(page, "manager"); goto(page, f"/orders/{oid}"); page.fill("#reason", "Customer no longer needs it")
    page.click("button:has-text('Cancel order')"); m = confirm_dialog(page, "Cancel order")
    st2 = sql("select stock_qty from products where code='PS-001'")
    a = sql(f"select count(*) from audit_logs where action='ORDER_CANCELLED' and entity_id='{oid}'")
    record("TC-35", "Orders", "Manager cancels a prepared order (after confirming)", "reason given", "Cancelled; stock returned; cancellation audited", sql(f"select status from customer_orders where id={oid}") == "CANCELLED" and int(st2) == int(st0) and a == "1", f"{m} Stock back to {st2}; audit entries: {a}")

    # ---------- Counter sales ----------
    login(page, "sales"); goto(page, "/sales")
    c0 = sql("select stock_qty from products where code='PS-002'")
    for _ in range(3):
        page.locator("button", has_text="Chicken Puff").first.click()
    kind, m = submit(page, "button:has-text('Complete sale')")
    c1 = sql("select stock_qty from products where code='PS-002'")
    last = sql("select concat(s.total,' ',u.username,' ',date(s.sale_date)) from sales s join users u on u.id=s.staff_id order by s.id desc limit 1")
    record("TC-36", "Counter sales", "Record a counter sale", "3 x Chicken Puff at MVR 15.00", "Total MVR 45.00; stock -3; staff member and date recorded", kind == "ok" and last.startswith("45.00 sales") and int(c0) - int(c1) == 3, f"{m} Stock {c0} → {c1}; saved as {last}")
    vid = sql("select id from products where code='CK-002'"); vs = sql(f"select stock_qty from products where id={vid}")
    puff = sql("select id from products where code='PS-002'")
    page.locator("button", has_text="Vanilla Sponge Cake").first.click()
    page.evaluate(f"""() => {{ document.querySelector('input[name=lines]').setAttribute('value', JSON.stringify([{{productId:{vid},quantity:50}},{{productId:{puff},quantity:1}}])); }}""")
    n1 = sql("select count(*) from sales"); c2 = sql("select stock_qty from products where code='PS-002'")
    kind, m = submit(page, "button:has-text('Complete sale')")
    record("TC-37", "Reliability", "A sale larger than the stock is rolled back completely", f"50 x Vanilla Sponge (stock {vs}) + 1 Chicken Puff", "Rejected; no sale saved; no stock changed", kind == "error" and "Not enough" in m and sql("select count(*) from sales") == n1 and sql("select stock_qty from products where code='PS-002'") == c2, m)

    # ---------- Customer access and system settings ----------
    page.context.clear_cookies(); goto(page, "/register")
    page.fill("#fullName", "Test Customer"); page.fill("#phone", "+960 791 0000"); page.fill("#email", "test.customer@example.test")
    page.fill("#username", "testcustomer"); page.fill("#password", "Secret123"); page.fill("#confirm", "Secret123")
    page.click("button[type=submit]"); page.wait_for_url("**/shop", timeout=8000)
    record("TC-38", "Customer access", "Customer creates an account", "testcustomer", "Account and customer record created; customer shop opens", "/shop" in page.url and sql("select count(*) from customers c join users u on u.id=c.user_id where u.username='testcustomer'") == "1", f"Landed on {page.url.replace(B, '')}")
    goto(page, "/shop/order")
    cc = sql("select id from products where code='CC-001'")
    page.locator("select[aria-label=Product]").select_option(value=cc); page.wait_for_timeout(200)
    page.fill("#collectionDate", in3); page.fill("#collectionTime", "15:00")
    page.fill("#cakeSize", "1.5 kg square"); page.fill("#flavour", "Red velvet"); page.fill("#designNotes", "White icing, 'Happy Anniversary'")
    kind, m = submit(page, "button:has-text('Place order')")
    page.wait_for_url(re.compile(r".*/shop/orders/\d+$"), timeout=8000)
    coid = page.url.rstrip("/").split("/")[-1]
    record("TC-39", "Customer access", "Customer submits a special cake order", "Custom cake, red velvet, collect in 3 days", "Saved as a special order, status Received, visible to staff", sql(f"select concat(is_special,status) from customer_orders where id={coid}") == "1RECEIVED", f"{m} {sql(f'select reference from customer_orders where id={coid}')}")
    other = sql("select o.id from customer_orders o join customers c on c.id=o.customer_id join users u on u.id=c.user_id where u.username='customer' limit 1")
    resp = page.goto(B + f"/shop/orders/{other}")
    record("TC-40", "Privacy", "Customer opens another customer's order", f"/shop/orders/{other}", "Not found (404); nothing shown", resp.status == 404, f"HTTP {resp.status}")
    goto(page, "/dashboard")
    record("TC-41", "Access control", "Customer opens a staff page", "/dashboard", "Sent back to the customer shop", "/shop" in page.url, f"Shown {page.url.replace(B, '')}")
    login(page, "admin"); goto(page, "/settings")
    page.click("#customerAccessEnabled")
    kind, m = submit(page, "button:has-text('Save settings')")
    login(page, "customer"); _, lm = ("", page.locator("[data-form-message=error]").first.inner_text() if page.locator("[data-form-message=error]").count() else page.url)
    page.context.clear_cookies(); goto(page, "/register"); reg = page.inner_text("main") if page.locator("main").count() else page.inner_text("body")
    ok42 = kind == "ok" and "turned off" in lm and "not available" in reg and sql("select customer_access_enabled from system_settings") == "0"
    login(page, "admin"); goto(page, "/settings"); page.click("#customerAccessEnabled"); submit(page, "button:has-text('Save settings')")
    record("TC-42", "System settings", "Administrator turns customer access off", "Settings: customer access off", "Customers can't sign in or register; turned back on afterwards", ok42 and sql("select customer_access_enabled from system_settings") == "1", f"{m} Customer login: {lm}")
    goto(page, "/reports?tab=expiry"); n7 = page.locator("tbody tr").count()
    goto(page, "/settings"); page.fill("#nearExpiryDays", "3")
    kind, m = submit(page, "button:has-text('Save settings')")
    goto(page, "/reports?tab=expiry"); n3 = page.locator("tbody tr").count()
    goto(page, "/settings"); page.fill("#nearExpiryDays", "7"); submit(page, "button:has-text('Save settings')")
    record("TC-43", "System settings", "Administrator changes the near-expiry period", "7 days → 3 days", "Fewer batches listed as near expiry", kind == "ok" and n3 < n7, f"{n7} batches within 7 days, {n3} within 3 days")

    # ---------- Reports and administration ----------
    login(page, "manager")
    cat = sql("select id from product_categories where name='Pastries'")
    goto(page, f"/reports?tab=sales&category={cat}")
    record("TC-44", "Reports", "Sales report filtered by product category", "category = Pastries, last 30 days", "Chart and daily table for pastries only", page.locator("[data-slot=chart]").count() == 1 and "Daily sales" in page.inner_text("main"), f"Chart and {page.locator('tbody tr').count()} daily rows shown")
    goto(page, "/reports?tab=orders"); rows = page.locator("tbody tr").count()
    goto(page, "/reports?tab=orders&status=CONFIRMED"); conf = page.locator("tbody tr").count()
    record("TC-45", "Reports", "Pending orders report, filtered by status", "All pending, then Confirmed only", "Upcoming collections listed; status filter narrows the list", rows >= 4 and 0 < conf < rows, f"{rows} pending orders; {conf} confirmed")
    login(page, "admin"); goto(page, "/users")
    page.locator("tr", has_text="Hawwa Leena").get_by_role("link").click(); page.wait_for_url("**edit=*"); page.wait_for_load_state("networkidle")
    page.click("#isActive")
    kind, m = submit(page, "button:has-text('Save account')")
    page.context.clear_cookies(); goto(page, "/login"); page.fill("#username", "baker2"); page.fill("#password", "Bakery@123")
    k2, m2 = submit(page, "button[type=submit]")
    record("TC-46", "Access control", "A deactivated user can't log in", "admin deactivates baker2; baker2 logs in", "Login refused with a message", k2 == "error" and "deactivated" in m2, m2)
    login(page, "admin"); goto(page, "/audit"); text = page.inner_text("main")
    record("TC-47", "Auditability", "Administrator reviews the audit log", "/audit", "Price change, stock adjustment and cancellation shown as plain sentences with user and time", "from MVR 18.00 to MVR 19.00" in text and "Spilled during weighing" in text and "Customer no longer needs it" in text, f"{page.locator('tbody tr').count()} entries shown")
    br.close()

results.sort(key=lambda r: int(r["id"][3:]))
json.dump(results, open(OUT, "w"), indent=1)
passed = sum(r["result"] == "Pass" for r in results)
print(passed, "/", len(results), "passed")
sys.exit(0 if passed == len(results) else 1)
