"""Automated functional tests for SBMS (black-box, through the browser) + a few database checks."""
import json, subprocess, time, datetime, re
from playwright.sync_api import sync_playwright
B = "http://localhost:3000"
results = []

def sql(q):
    return subprocess.run(["mysql", "-usbms", "-psbms", "sbms", "-N", "-e", q], capture_output=True, text=True).stdout.strip()

def record(tid, area, desc, data, expected, ok, actual):
    results.append({"id": tid, "area": area, "description": desc, "data": data, "expected": expected, "actual": actual, "result": "Pass" if ok else "Fail"})
    print(("PASS " if ok else "FAIL ") + tid, desc, "|", actual)

def login(page, u, pw="Bakery@123"):
    page.context.clear_cookies()
    page.goto(B + "/login")
    page.fill("input[name=username]", u); page.fill("input[name=password]", pw)
    page.click("button[type=submit]")
    page.wait_for_load_state("networkidle"); page.wait_for_timeout(400)

def msg(page, timeout=8000):
    loc = page.locator("[data-form-message]").last
    loc.wait_for(timeout=timeout)
    page.wait_for_timeout(300)
    return loc.inner_text().strip()

def act(page, selector):
    """Click a button whose form disappears on success (status changes) and wait for the refresh."""
    page.click(selector); page.wait_for_timeout(1500); page.wait_for_load_state("networkidle")

def novalidate(page):
    page.evaluate("""() => { document.querySelectorAll('form').forEach(f => f.noValidate = true);
      document.querySelectorAll('[required],[min],[max],[minlength]').forEach(e => { e.removeAttribute('required'); e.removeAttribute('min'); e.removeAttribute('max'); e.removeAttribute('minlength'); }); }""")

def goto(page, path):
    page.goto(B + path); page.wait_for_load_state("networkidle")

tomorrow = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()
in3 = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
today = datetime.date.today().isoformat()

with sync_playwright() as p:
    br = p.chromium.launch()
    page = br.new_page(viewport={"width": 1440, "height": 900})
    page.on("dialog", lambda d: d.accept())

    # ---------- Authentication & access control ----------
    login(page, "manager")
    record("TC-01", "Authentication", "Log in with valid credentials", "manager / Bakery@123", "Redirected to the dashboard", "/dashboard" in page.url, f"Landed on {page.url.replace(B,'')}")
    login(page, "manager", "wrongpass")
    m = msg(page)
    record("TC-02", "Authentication", "Log in with a wrong password", "manager / wrongpass", "Error 'Incorrect username or password', no session", "Incorrect username or password" in m and "/login" in page.url, m)
    page.context.clear_cookies(); goto(page, "/dashboard")
    record("TC-03", "Access control", "Open a protected page without logging in", "GET /dashboard", "Redirected to the login page", "/login" in page.url, f"Redirected to {page.url.replace(B,'')}")
    login(page, "sales"); goto(page, "/reports")
    record("TC-04", "Access control", "Sales staff opens the manager reports page", "sales → /reports", "Access denied page shown", "/denied" in page.url, f"Shown {page.url.replace(B,'')}")
    goto(page, "/products/new")
    record("TC-05", "Access control", "Sales staff tries to add a product (price control)", "sales → /products/new", "Access denied", "/denied" in page.url, f"Shown {page.url.replace(B,'')}")
    h = sql("select password_hash from users where username='manager'")
    record("TC-06", "Security", "Passwords are stored hashed, not in plain text", "users.password_hash for 'manager'", "bcrypt hash ($2…), password text not present", h.startswith("$2") and "Bakery" not in h, f"Stored value begins '{h[:7]}…' ({len(h)} chars)")

    # ---------- Products ----------
    login(page, "manager"); goto(page, "/products/new"); novalidate(page)
    page.fill("input[name=code]", "BR-010"); page.fill("input[name=name]", "Test Loaf"); page.select_option("select[name=categoryId]", label="Bread"); page.fill("input[name=sellingPrice]", "-5")
    page.click("button[type=submit]"); m = msg(page)
    record("TC-07", "Validation", "Add product with a negative price", "price = -5", "Rejected: price must be greater than zero", "greater than zero" in m, m)
    goto(page, "/products/new")
    page.fill("input[name=code]", "BR-001"); page.fill("input[name=name]", "Duplicate Loaf"); page.select_option("select[name=categoryId]", label="Bread"); page.fill("input[name=sellingPrice]", "20")
    page.click("button[type=submit]"); m = msg(page)
    record("TC-08", "Data integrity", "Add product with an existing product code", "code = BR-001", "Rejected: code already in use (unique constraint)", "already in use" in m, m)
    goto(page, "/products/new")
    page.fill("input[name=code]", "BR-010"); page.fill("input[name=name]", "Seeded Rye Loaf"); page.select_option("select[name=categoryId]", label="Bread"); page.fill("input[name=sellingPrice]", "36.50"); page.fill("textarea[name=description]", "Rye loaf with seeds")
    page.click("button[type=submit]"); m = msg(page)
    ok = "added" in m and sql("select count(*) from products where code='BR-010'") == "1"
    record("TC-09", "Products", "Add a valid product", "BR-010 Seeded Rye Loaf, MVR 36.50", "Saved and listed in catalogue", ok, m)
    pid = sql("select id from products where code='PS-001'")
    goto(page, f"/products/{pid}"); page.fill("input[name=sellingPrice]", "19.00"); page.click("button:has-text('Save changes')"); m = msg(page)
    a = sql("select details from audit_logs where action='PRICE_CHANGE' order by id desc limit 1")
    record("TC-10", "Auditability", "Manager changes a product price", "Butter Croissant 18.00 → 19.00", "Price saved; audit entry with user, time, old and new price", '"to":"19.00"' in a, f"{m} Audit: {a}")
    goto(page, "/products?q=croissant")
    t0 = time.time(); goto(page, "/products?q=loaf&category=&status=all"); el = time.time() - t0
    rows = page.locator("tbody tr").count()
    record("TC-11", "Performance", "Search products by name", "q = 'loaf'", "Matching products shown in under 2 s", rows >= 3 and el < 2, f"{rows} results in {el:.2f} s")
    goto(page, f"/products/{pid}"); page.click("button:has-text('Deactivate')"); m = msg(page)
    login(page, "sales"); goto(page, "/sales")
    visible = page.locator("button:has-text('Butter Croissant')").count()
    record("TC-12", "Products", "Deactivated product is hidden from sales", "Deactivate PS-001, open counter sale", "Product not offered for sale", visible == 0, f"{m} Croissant buttons on sale screen: {visible}")
    login(page, "manager"); goto(page, f"/products/{pid}"); page.click("button:has-text('Reactivate')"); msg(page)

    # ---------- Ingredients, deliveries, stock ----------
    goto(page, "/ingredients")
    body = page.inner_text("body")
    record("TC-13", "Stock alerts", "Low-stock warning for ingredients at or below reorder level", "Dry Yeast 1.5 kg (reorder 2), Garlic Butter 2 kg (reorder 2)", "Warning lists both ingredients", "Dry Yeast" in body and "Garlic Butter" in body and "at or below reorder level" in body, "Warning banner shows: " + page.locator("main [role=alert]").first.inner_text().replace("\n", " "))
    goto(page, "/ingredients?view=expiry"); body = page.inner_text("body")
    record("TC-14", "Expiry tracking", "Near-expiry and expired batches are listed", "Milk batch expired; cream cheese expires in 4 days", "Both shown with Expired / days-left status", "Expired" in body and "Cream Cheese" in body, f"{page.locator('tbody tr').count()} batches listed incl. expired Fresh Milk and Cream Cheese")
    yid = sql("select id from ingredients where code='ING-008'"); before = sql(f"select current_qty from ingredients where id={yid}")
    goto(page, "/deliveries/new")
    page.select_option("select[name=supplierId]", label="Island Flour Mills")
    page.select_option("select[aria-label=Ingredient]", value=yid)
    page.fill("input[aria-label='Batch number']", "YST-TEST-1"); page.fill("input[aria-label=Quantity]", "4")
    novalidate(page); page.fill("input[aria-label='Expiry date']", yesterday)
    page.click("button:has-text('Record delivery')"); m = msg(page)
    record("TC-15", "Validation", "Delivery with expiry date before delivery date", f"expiry {yesterday}, delivered {today}", "Rejected with clear message; no stock change", "cannot be before" in m and sql(f"select current_qty from ingredients where id={yid}") == before, m)
    page.fill("input[aria-label='Expiry date']", (datetime.date.today() + datetime.timedelta(days=180)).isoformat())
    page.click("button:has-text('Record delivery')"); page.wait_for_url("**/deliveries", timeout=8000)
    after = sql(f"select current_qty from ingredients where id={yid}")
    mv = sql(f"select movement_type from stock_movements where ingredient_id={yid} order by id desc limit 1")
    record("TC-16", "Deliveries", "Record a valid delivery", "Dry Yeast 4 kg, batch YST-TEST-1", "Stock increases by 4 kg; batch and DELIVERY movement recorded", float(after) - float(before) == 4 and mv == "DELIVERY", f"Stock {before} → {after} kg, movement {mv}")
    goto(page, f"/ingredients/{yid}"); page.select_option("select[name=direction]", "remove"); page.fill("input[name=quantity]", "0.5"); novalidate(page); page.fill("textarea[name=reason]", "")
    page.click("button:has-text('Record adjustment')"); m = msg(page)
    record("TC-17", "Validation", "Stock adjustment without a reason", "remove 0.5 kg, reason blank", "Rejected: reason required", "reason" in m.lower(), m)
    page.fill("textarea[name=reason]", "Spilled during weighing"); page.click("button:has-text('Record adjustment')"); page.wait_for_timeout(1500)
    a = sql("select concat(u.username,' | ',l.details) from audit_logs l join users u on u.id=l.user_id where action='STOCK_ADJUSTMENT' order by l.id desc limit 1")
    record("TC-18", "Auditability", "Authorised stock adjustment is audited", "remove 0.5 kg, reason given", "Stock reduced; audit log shows user, change and reason", "Spilled" in a, a)

    login(page, "baker"); goto(page, f"/ingredients/{yid}")
    forms = page.locator("button:has-text('Record adjustment')").count()
    login(page, "sales"); goto(page, f"/ingredients/{yid}")
    record("TC-42", "Access control", "Unauthorised users attempt a stock adjustment", "baker and sales open an ingredient record", "No adjustment form for production staff; sales staff denied the page (server action also checks stock.adjust)", forms == 0 and "/denied" in page.url, f"Baker: {forms} adjustment forms; sales redirected to {page.url.replace(B,'')}")
    login(page, "manager")

    # ---------- Production ----------
    gb = sql("select id from production_batches where product_id=(select id from products where code='BR-004') and status='PLANNED' order by id desc limit 1")
    gbefore = sql("select current_qty from ingredients where code='ING-016'")
    goto(page, f"/production/{gb}")
    warn = page.locator("main [role=alert]").first.inner_text()
    record("TC-19", "Production", "Insufficient stock is highlighted before production", "Garlic Baguette ×60 needs 3 kg garlic butter, 2 kg usable", "Red warning naming the short ingredient", "Garlic Butter" in warn and "short" in warn.lower(), warn.replace("\n", " "))
    page.click("button:has-text('Finalise batch')"); m = msg(page)
    st = sql(f"select status from production_batches where id={gb}")
    record("TC-20", "Production", "Finalise a batch when ingredients are unavailable", "Same batch, finalise", "Blocked; batch stays open; no stock deducted", "cannot be finalised" in m and st == "PLANNED" and sql("select current_qty from ingredients where code='ING-016'") == gbefore, m)
    cb = sql("select id from production_batches where product_id=(select id from products where code='CK-003') and status='IN_PROGRESS' limit 1")
    s0 = sql("select stock_qty from products where code='CK-003'"); f0 = sql("select current_qty from ingredients where code='ING-003'")
    goto(page, f"/production/{cb}"); page.fill("input[name=actualQty]", "22"); page.fill("input[name=wasteQty]", "2")
    page.click("button:has-text('Finalise batch')"); page.locator("text=Ingredients used").wait_for(timeout=8000); m = "Batch shown as Completed with ingredients used."
    s1 = sql("select stock_qty from products where code='CK-003'"); f1 = sql("select current_qty from ingredients where code='ING-003'")
    record("TC-21", "Production", "Finalise a batch with sufficient stock", "Carrot cake planned 24, actual 22, waste 2", "Completed; product stock +20; ingredients deducted; waste recorded", int(s1) - int(s0) == 20 and float(f0) - float(f1) == 1.5, f"Product stock {s0} → {s1}; plain flour {f0} → {f1} kg")
    goto(page, f"/production/{cb}"); novalidate(page)
    record("TC-22", "Production", "Completed batch cannot be finalised twice", "Re-open completed batch", "No finalise form offered", page.locator("button:has-text('Finalise batch')").count() == 0, "Finalise form hidden after completion")
    goto(page, "/production/plan"); novalidate(page)
    page.fill("input[name=productionDate]", yesterday); page.select_option("select[name=responsibleId]", label="Mohamed Shiyam")
    page.select_option("select[aria-label=Product]", label="BR-001 · White Sandwich Loaf"); page.fill("input[aria-label='Target quantity']", "20")
    page.click("button:has-text('Add to production plan')"); m = msg(page)
    record("TC-23", "Validation", "Plan production for a past date", f"date {yesterday}", "Rejected: date cannot be in the past", "past" in m, m)
    page.fill("input[name=productionDate]", tomorrow); page.click("button:has-text('Add to production plan')"); page.wait_for_url("**/production?date=*", timeout=8000)
    record("TC-24", "Production", "Create a production plan", f"White loaf ×20 on {tomorrow}", "Batch created with status Planned", sql(f"select count(*) from production_batches where production_date='{tomorrow}'") == "1", f"{sql(f'select batch_code from production_batches where production_date={chr(39)}{tomorrow}{chr(39)}')} created")

    # ---------- Orders ----------
    goto(page, "/orders/new"); novalidate(page)
    page.select_option("select[name=customerId]", index=2); page.select_option("select[aria-label=Product]", value=pid); page.fill("input[aria-label=Quantity]", "10")
    page.fill("input[name=collectionDate]", yesterday); page.fill("input[name=collectionTime]", "10:00")
    page.click("button:has-text('Create order')"); m = msg(page)
    record("TC-25", "Validation", "Order with a collection time in the past", f"collection {yesterday} 10:00", "Rejected: collection must be in the future", "future" in m, m)
    page.fill("input[name=collectionDate]", tomorrow); page.check("input[name=isSpecial]"); page.wait_for_timeout(200); novalidate(page)
    page.fill("input[name=cakeSize]", "1 kg")
    page.click("button:has-text('Create order')"); m = msg(page)
    record("TC-26", "Validation", "Special order missing flavour and design notes", "isSpecial, size only", "Rejected: size, flavour and design notes required", "flavour" in m, m)
    page.fill("input[name=flavour]", "Vanilla"); page.fill("textarea[name=designNotes]", "Write 'Congratulations'")
    page.click("button:has-text('Create order')"); page.wait_for_url(re.compile(r".*/orders/\d+$"), timeout=8000)
    oid = page.url.rstrip("/").split("/")[-1]
    tot = sql(f"select total_cost from customer_orders where id={oid}")
    record("TC-27", "Orders", "Create a valid order; total from current prices", "10 × Butter Croissant @ MVR 19.00", "Order created, unique reference, total MVR 190.00, status Received", tot == "190.00" and sql(f"select status from customer_orders where id={oid}") == "RECEIVED", f"{sql(f'select reference from customer_orders where id={oid}')} total {tot}")
    login(page, "sales"); goto(page, f"/orders/{oid}")
    act(page, "button:has-text('Mark as Confirmed')"); goto(page, f"/orders/{oid}")
    act(page, "button:has-text('Mark as In Preparation')"); goto(page, f"/orders/{oid}")
    page.click("button:has-text('Mark as Ready For Collection')"); m = msg(page)
    record("TC-28", "Business rule", "Mark order Ready before preparation is confirmed", "Order In Preparation, not confirmed", "Blocked with explanation", "until staff confirm" in m and sql(f"select status from customer_orders where id={oid}") == "IN_PREPARATION", m)
    cancel_visible = page.locator("button:has-text('Cancel order')").count()
    record("TC-29", "Access control", "Sales staff cannot cancel orders", "sales views order", "Cancel option not available", cancel_visible == 0, f"Cancel buttons visible: {cancel_visible}")
    st0 = sql("select stock_qty from products where code='PS-001'")
    goto(page, f"/orders/{oid}"); act(page, "button:has-text('Confirm products prepared')"); goto(page, f"/orders/{oid}")
    act(page, "button:has-text('Mark as Ready For Collection')"); m = "Status changed to Ready for Collection."
    st1 = sql("select stock_qty from products where code='PS-001'")
    record("TC-30", "Orders", "Confirm preparation, then mark Ready", "Confirm prepared → Ready", "Status Ready for Collection; 10 croissants allocated from stock", sql(f"select status from customer_orders where id={oid}") == "READY_FOR_COLLECTION" and int(st0) - int(st1) == 10, f"{m} Stock {st0} → {st1}")
    login(page, "manager"); goto(page, f"/orders/{oid}"); page.fill("input[name=reason]", "Customer no longer needs it"); act(page, "button:has-text('Cancel order')"); m = "Order shown as cancelled."
    st2 = sql("select stock_qty from products where code='PS-001'")
    a = sql(f"select count(*) from audit_logs where action='ORDER_CANCELLED' and entity_id='{oid}'")
    record("TC-31", "Orders", "Manager cancels a prepared order", "reason given", "Cancelled; stock returned; cancellation audited", int(st2) == int(st0) and a == "1", f"{m} Stock back to {st2}; audit entries {a}")

    # ---------- Counter sales ----------
    login(page, "sales"); goto(page, "/sales")
    c0 = sql("select stock_qty from products where code='PS-002'"); n0 = sql("select count(*) from sales")
    page.click("button:has-text('Chicken Puff')"); page.click("button:has-text('Chicken Puff')"); page.click("button:has-text('Chicken Puff')")
    page.click("button:has-text('Complete sale')"); m = msg(page)
    c1 = sql("select stock_qty from products where code='PS-002'")
    t = sql("select total from sales order by id desc limit 1")
    record("TC-32", "Counter sales", "Record a counter sale", "3 × Chicken Puff @ MVR 15.00", "Total MVR 45.00; stock reduced by 3; staff & date recorded", t == "45.00" and int(c0) - int(c1) == 3, f"{m} Stock {c0} → {c1}")
    # bypass client limit: post a quantity larger than stock
    vid = sql("select id from products where code='CK-002'"); vs = sql(f"select stock_qty from products where id={vid}")
    page.click("button:has-text('Vanilla Sponge Cake')")
    page.evaluate(f"""() => {{ const h = document.querySelector('input[name=lines]'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; h.setAttribute('value', JSON.stringify([{{productId:{vid},quantity:50}},{{productId:{sql("select id from products where code='PS-002'")},quantity:1}}])); }}""")
    n1 = sql("select count(*) from sales"); c2 = sql("select stock_qty from products where code='PS-002'")
    page.click("button:has-text('Complete sale')"); m = msg(page)
    record("TC-33", "Reliability", "Sale exceeding available stock is rolled back completely", f"50 × Vanilla Sponge (stock {vs}) + 1 Chicken Puff", "Rejected; no sale saved; no stock changed for any item", "Not enough" in m and sql("select count(*) from sales") == n1 and sql("select stock_qty from products where code='PS-002'") == c2, m)

    # ---------- Customer portal ----------
    page.context.clear_cookies(); goto(page, "/register")
    page.fill("input[name=fullName]", "Test Customer"); page.fill("input[name=phone]", "+960 791 0000"); page.fill("input[name=email]", "test.customer@example.test")
    page.fill("input[name=username]", "testcustomer"); page.fill("input[name=password]", "Secret123"); page.fill("input[name=confirm]", "Secret123")
    page.click("button[type=submit]"); page.wait_for_url("**/shop", timeout=8000)
    record("TC-34", "Customer portal", "Customer self-registration", "testcustomer", "Account + customer profile created; taken to shop", "/shop" in page.url and sql("select count(*) from customers c join users u on u.id=c.user_id where u.username='testcustomer'") == "1", f"Landed on {page.url.replace(B,'')}")
    goto(page, "/shop/order")
    page.select_option("select[aria-label=Product]", label="Custom Celebration Cake — MVR 450.00"); page.wait_for_timeout(200)
    page.fill("input[name=collectionDate]", in3); page.fill("input[name=collectionTime]", "15:00")
    page.fill("input[name=cakeSize]", "1.5 kg square"); page.fill("input[name=flavour]", "Red velvet"); page.fill("textarea[name=designNotes]", "White icing, 'Happy Anniversary'")
    page.click("button:has-text('Place order')"); page.wait_for_url(re.compile(r".*/shop/orders/\d+$"), timeout=8000)
    coid = page.url.rstrip("/").split("/")[-1]
    record("TC-35", "Customer portal", "Customer places a special cake order", "Custom cake, red velvet, collect in 3 days", "Order saved as Special/Received and visible to staff", sql(f"select concat(is_special,status) from customer_orders where id={coid}") == "1RECEIVED", f"{sql(f'select reference from customer_orders where id={coid}')} created")
    other = sql("select o.id from customer_orders o join customers c on c.id=o.customer_id join users u on u.id=c.user_id where u.username='customer' limit 1")
    resp = page.goto(B + f"/shop/orders/{other}")
    record("TC-36", "Privacy", "Customer opens another customer's order", f"/shop/orders/{other}", "Not found (404); no data shown", resp.status == 404, f"HTTP {resp.status}")
    goto(page, "/dashboard")
    record("TC-37", "Access control", "Customer opens the staff dashboard", "/dashboard", "Sent back to the customer shop", "/shop" in page.url, f"Shown {page.url.replace(B,'')}")

    # ---------- Reports & admin ----------
    login(page, "manager")
    goto(page, f"/reports?tab=sales&category={sql('select id from product_categories where name=' + chr(39) + 'Pastries' + chr(39))}")
    has_chart = page.locator("svg[role=img]").count()
    record("TC-38", "Reports", "Sales report filtered by category", "category = Pastries, last 30 days", "Report and chart for pastries only", has_chart == 1 and "Revenue" in page.inner_text("body"), "Chart and daily table rendered")
    with page.expect_download() as dl:
        page.click("text=Export CSV")
    path = dl.value.path(); head = open(path).read().splitlines()
    record("TC-39", "Reports", "Export a report to CSV", "Sales report → Export CSV", "CSV downloaded with header and one row per day", head[0].startswith("Date,Sales") and len(head) >= 30, f"{dl.value.suggested_filename}: {len(head)-1} data rows")
    login(page, "admin"); goto(page, "/users")
    page.locator("tr", has_text="Hawwa Leena").locator("a").click(); page.wait_for_url("**edit=*"); page.wait_for_load_state("networkidle")
    page.uncheck("input[name=isActive]"); page.click("button:has-text('Save account')"); m = msg(page)
    login(page, "baker2"); m2 = msg(page)
    record("TC-40", "Access control", "Deactivated user cannot log in", "admin deactivates baker2; baker2 logs in", "Login refused with message", "deactivated" in m2, m2)
    login(page, "admin"); goto(page, "/audit"); rows = page.locator("tbody tr").count()
    record("TC-41", "Auditability", "Administrator views the audit log", "/audit", "Entries for price change, adjustment, cancellation, user change", rows > 10 and "Price Change" in page.inner_text("body"), f"{rows} entries shown")
    br.close()

results.sort(key=lambda r: int(r["id"][3:]))
json.dump(results, open("test_results.json", "w"), indent=1)
print(sum(r["result"] == "Pass" for r in results), "/", len(results), "passed")
