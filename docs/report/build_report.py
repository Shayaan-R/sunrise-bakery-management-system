"""Fills the group report template with the project's content, diagrams, screenshots and real test results.

Usage: python docs/report/build_report.py
Reads docs/brief/Group_Report_Template.docx and writes docs/report/SBMS_Group_Report.docx.
Text inside [[double brackets]] is a fact only the group knows; it is highlighted yellow for the group to fill in.
"""
import json
import re
import sys
from pathlib import Path
from docx import Document
from PIL import Image
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt
from docx.text.paragraph import Paragraph

sys.path.insert(0, str(Path(__file__).parent))
import style  # noqa: E402  (the house style shared with the individual reports)

ROOT = Path(__file__).parent.parent.parent
DIAGRAMS, SHOTS = ROOT / "docs/diagrams", ROOT / "docs/screenshots"
MANUAL_SHOTS = SHOTS / "manual"
doc = Document(ROOT / "docs/brief/Group_Report_Template.docx")
body = list(doc.element.body)
# Test results, read once so every chapter quotes the same numbers.
rules = json.loads((ROOT / "tests/test_results.json").read_text())
unit = [(a["title"], a["status"]) for f in rules["testResults"] for a in f["assertionResults"]]
ui = json.loads((ROOT / "tests/ui_results.json").read_text())
passed = sum(1 for _, s in unit if s == "passed")
ui_actual = {u["id"]: u["actual"] for u in ui}
pages_opened = ui_actual["UI-04"].split(" page loads")[0]
refused = ui_actual["UI-05"].split(" refused")[0]
# Manual test cases: (ID, scenario, role, input and steps, expected result, screenshots with captions).
# Observed results come from tests/manual_results.json, written while the evidence was captured.
manual = json.loads((ROOT / "tests/manual_results.json").read_text())
MANUAL = [
    ("TC-01", "Insufficient ingredient stock during production", "Production Staff. A planned Chocolate Fudge Cake batch needs 4 kg of cocoa powder (2.3 kg in stock) and 10 L of whipping cream (3.8 L usable). 1. Open the batch from the plan and try to start it. 2. On a batch In Progress, enter 99,999 kg of bread flour used and press Finalise batch.", "System warns and prevents batch finalisation",
     [("tc01a-insufficient-warning", "TC-01: the planned batch shows the shortage and Start batch is disabled"), ("tc01b-finalise-refused", "TC-01: finalising with more flour than is in stock is refused")]),
    ("TC-02", "Ingredient reaches reorder level", "Inventory Staff. Baking powder holds 1.2 kg with a reorder level of 1 kg. 1. Choose Adjust stock, Decrease, 0.2 kg, reason 'Stock count'. 2. Open the Ingredients tab.", "Low-stock warning is displayed",
     [("tc02a-adjust-to-reorder-level", "TC-02: reducing baking powder to its reorder level"), ("tc02b-low-stock-warning", "TC-02: baking powder listed in the reorder warning and marked Low stock")]),
    ("TC-03", "Order status changes to Ready for Collection before preparation", "Sales Staff. A standard order In Preparation with one item not yet confirmed. 1. Press Mark as Ready for Collection. 2. Press Mark all items prepared, then Mark as Ready for Collection again.", "System prevents invalid status change",
     [("tc03a-ready-refused", "TC-03: the change is refused while an item is not prepared"), ("tc03b-ready-after-preparation", "TC-03: the order becomes Ready for Collection once every item is prepared")]),
    ("TC-04", "Unauthorised user attempts stock adjustment", "Sales Staff, Production Staff and a Customer each open the Ingredients and Suppliers page, where stock is adjusted, by typing its address.", "Access is denied",
     [("tc04a-sales-denied", "TC-04: Sales Staff are shown the access-denied page")]),
    ("TC-05", "Record counter sale", "Sales Staff. White Sandwich Loaf costs MVR 25.00. 1. Tap the loaf twice and choose Card. 2. Press Record sale. 3. Open Sales History.", "Sale is saved and relevant stock is updated",
     [("tc05a-sale-entry", "TC-05: two loaves in the sale, total MVR 50.00"), ("tc05b-sale-recorded", "TC-05: sale recorded and the loaf's stock reduced by two"), ("tc05c-sales-history", "TC-05: the sale in Sales History with time, staff member, total and payment method")]),
    ("TC-06", "Record expired / near-expiry ingredient batch", "Inventory Staff. The sample data holds one whipping cream batch past its expiry date and two batches expiring within three days. Open Batches and Expiry, then the Ingredients tab.", "Appropriate warning is displayed",
     [("tc06a-batches-expiry", "TC-06: batches labelled Expired and Near expiry"), ("tc06b-expiry-warnings", "TC-06: expired and near-expiry warnings above the ingredient list")]),
    ("MT-07", "Add a product", "Bakery Manager. Add product: code TS-100, Test Raisin Bun, category Bread, price MVR 12.00. Then search for TS-100.", "Product saved and listed in the catalogue",
     [("mt07a-add-product-form", "MT-07: the Add product form"), ("mt07b-product-listed", "MT-07: the new product in the catalogue")]),
    ("MT-08", "Duplicate product code", "Bakery Manager. Add a second product with code TS-100.", "Refused with a message; nothing saved",
     [("mt08-duplicate-code", "MT-08: duplicate product code refused")]),
    ("MT-09", "Negative selling price", "Bakery Manager. Add product TS-101 with a selling price of -5.", "Message under the price field; product not saved",
     [("mt09-negative-price", "MT-09: a negative price is refused")]),
    ("MT-10", "Price change recorded in the audit log", "Bakery Manager changes the price of TS-100 from MVR 12.00 to MVR 15.00. The Administrator then opens the Audit Log.", "Audit entry with the old and new price, the user and the time",
     [("mt10-price-change-audit", "MT-10: the price change in the audit log")]),
    ("MT-11", "Deactivate a product", "Bakery Manager deactivates TS-100. Sales Staff then open Counter Sales.", "Product shown as Inactive and no longer offered for sale",
     [("mt11a-product-inactive", "MT-11: the product marked Inactive")]),
    ("MT-12", "Record an ingredient delivery", "Inventory Staff. Record delivery from Atoll Wholesale Traders: baking powder, batch MT12-001, 10 kg, expiry in 60 days.", "Delivery saved; a batch is created with its expiry date and stock increases",
     [("mt12a-delivery-form", "MT-12: the delivery form with one ingredient line"), ("mt12b-batch-created", "MT-12: batch MT12-001 listed with its expiry date")]),
    ("MT-13", "Expiry date not after the delivery date", "Inventory Staff. Record a delivery dated today with batch MT13-001 expiring today.", "Refused with a message naming the batch",
     [("mt13-expiry-before-delivery", "MT-13: expiry date refused")]),
    ("MT-14", "Write-off without and with a reason", "Inventory Staff. Write off 0.5 kg of baking powder with no reason, then again with the reason 'Bag torn during unloading'. Open Stock Movements.", "First attempt refused; second saved and listed in the movement history",
     [("mt14a-reason-required", "MT-14: a write-off without a reason is refused"), ("mt14b-movement-recorded", "MT-14: the write-off in the stock movement history")]),
    ("MT-15", "Production plan and ingredient estimate", "Bakery Manager opens the Production plan for today.", "Each batch is listed with its status, and the estimate shows the ingredients needed against usable stock, with shortages highlighted",
     [("mt15-production-plan", "MT-15: the daily plan and the ingredient estimate")]),
    ("MT-16", "Finalise a batch with output and waste", "Production Staff open a batch In Progress planned at 24 units, enter 22 good units and 2 wasted, keep the recipe quantities as used, and press Finalise batch.", "Batch Completed; output, waste and ingredient usage saved; product stock increased",
     [("mt16a-record-output", "MT-16: recording actual output, waste and ingredient usage"), ("mt16b-batch-completed", "MT-16: the completed batch")]),
    ("MT-17", "Staff create a special order", "Sales Staff. New order for phone 7771234: one Custom Celebration Cake, collection in two days at 16:00, special order 2 kg square, chocolate, design notes 'Blue icing, Happy 10th Birthday'.", "Order saved with a unique reference, the total and status Received",
     [("mt17a-special-order-form", "MT-17: the new order form with the special order fields"), ("mt17b-special-order-saved", "MT-17: the saved special order")]),
    ("MT-18", "Order with no items", "Sales Staff. New order with a customer and a collection time but no product chosen.", "Refused; no order saved",
     [("mt18-order-without-items", "MT-18: an order with no product refused")]),
    ("MT-19", "Manager cancels an order", "Bakery Manager opens a Confirmed order, chooses Cancel order and gives the reason 'Customer phoned to cancel'.", "Order Cancelled; the reason, user and time kept in the order history",
     [("mt19-order-cancelled", "MT-19: the cancelled order with its reason in the history")]),
    ("MT-20", "Report filter and CSV download", "Bakery Manager opens the Production report, chooses the category Cakes, then presses Download CSV.", "Only Cakes batches shown; the CSV file holds the same rows",
     [("mt20a-report-filtered", "MT-20: the production report filtered to Cakes")]),
    ("MT-21", "Account lock-out after wrong passwords", "Sign in as baker2 with a wrong password five times, then with the correct password.", "Fifth attempt still says the password is wrong; the correct password is then refused with the time the lock ends",
     [("mt21a-wrong-password", "MT-21: wrong password message"), ("mt21b-account-locked", "MT-21: the account locked after five wrong passwords")]),
    ("MT-22", "Customer places a special order", "Customer. Choose Custom Celebration Cake, collection in three days at 15:00, special order 1 kg round, vanilla, 'Pink icing with white stars'. Submit, then open My Orders.", "Order listed under My Orders with status Received",
     [("mt22a-customer-order", "MT-22: the customer's special order"), ("mt22b-customer-my-orders", "MT-22: the order under My Orders")]),
    ("MT-23", "Product write-off appears in the wastage report", "Bakery Manager writes off 1 White Sandwich Loaf with the reason 'Dropped on the floor', then opens the Wastage report.", "Write-off listed in the wastage report with its reason",
     [("mt23a-product-write-off", "MT-23: writing off a product"), ("mt23b-wastage-report", "MT-23: the write-off in the wastage report")]),
    ("MT-24", "Customer access switched off", "Administrator sets Customer access to Off. A customer then tries to sign in. Access is switched back on afterwards.", "Customer sign-in refused",
     [("mt24a-settings-off", "MT-24: customer access switched off in the settings"), ("mt24b-customer-refused", "MT-24: customer sign-in refused")]),
]
# What each screen showed on the final run (from tests/manual_results.json and the screenshots in Appendix E).
ACTUAL = {
    "TC-01": "The batch page warned 'Insufficient stock: Cocoa powder needs 4 kg, only 2.3 kg available; Whipping cream needs 10 L, only 3.8 L available' and Start batch was disabled. Finalising was refused: 'Cannot finalise this batch: Bread flour needs 99999 kg, only 480 kg available.' The batch stayed In Progress.",
    "TC-02": "Baking powder fell from 1.2 kg to 1 kg. It appeared in the warning '3 ingredient(s) at or below reorder level' and its row was marked Low stock.",
    "TC-03": "Refused: 'Cannot mark Ready for Collection: 1 item(s) not confirmed as prepared (Chocolate Chip Cookies (pack of 6)).' After every item was confirmed the status changed to Ready for Collection.",
    "TC-04": "Sales Staff and Production Staff were shown the access-denied page and the Customer was sent back to the shop. None of them could reach the Adjust stock form.",
    "TC-05": "Total MVR 50.00. 'Sale SALE-20261217-0003 recorded.' Stock fell from 24 to 22, and the sale appeared in Sales History with the time, Fathimath Nisha, Card and MVR 50.00.",
    "TC-06": "One whipping cream batch was labelled Expired and two batches Near expiry. The Ingredients tab showed an expired-batch warning and a near-expiry warning.",
    "MT-07": "Product saved; TS-100 Test Raisin Bun was listed under Bread at MVR 12.00.",
    "MT-08": "Refused: 'Product code TS-100 is already used by Test Raisin Bun. Codes must be unique.'",
    "MT-09": "'Selling price must be greater than zero.' shown under the price field; the form stayed open.",
    "MT-10": "Audit log entry: Mariyam Shifa, Price change, 'TS-100 Test Raisin Bun: MVR 12.00 to MVR 15.00', with the date and time.",
    "MT-11": "TS-100 marked Inactive; it no longer appeared on the Counter Sales screen.",
    "MT-12": "Delivery recorded and stock updated; batch MT12-001 listed with 10 kg and an expiry date 60 days ahead.",
    "MT-13": "Refused: 'Batch MT13-001: the expiry date must be after the delivery date.' Nothing was saved.",
    "MT-14": "Without a reason: 'Give a reason of at least 5 characters.' With the reason, the write-off was saved and listed in Stock Movements as Waste with the reason and the user.",
    "MT-15": "The plan listed today's batches with their status, and the estimate listed each ingredient needed against usable stock, with the Chocolate Fudge Cake shortage highlighted.",
    "MT-16": "'Batch finalised. Ingredient and product stock updated.' Dinner Rolls batch Completed with 22 good units, 2 wasted and the ingredients used.",
    "MT-17": "Order ORD-20261217-0001 saved with status Received, its total, and the size, flavour and design notes.",
    "MT-18": "Refused: 'Choose a product on every line.' No order was saved.",
    "MT-19": "Order Cancelled; the order history shows 'Customer phoned to cancel' with the manager's name and the time.",
    "MT-20": "44 batches shown, all in Cakes. production-report-2026-12-17.csv downloaded with the same 44 rows.",
    "MT-21": "'Incorrect username or password.' five times; then 'Too many wrong passwords. This account is locked until 21:27; try again then, or ask the administrator.'",
    "MT-22": "ORD-20261217-0002 listed under My Orders with status Received and the design notes.",
    "MT-23": "'Dropped on the floor' listed in the wastage report against White Sandwich Loaf.",
    "MT-24": "'Customer access is currently switched off.' The customer stayed on the sign-in page.",
}
manual_passed = sum(1 for m in MANUAL if manual[m[0]]["result"] == "Pass")
SRC = [f for f in (ROOT / "src").rglob("*") if f.suffix in (".ts", ".tsx") and "components" + "/ui" not in f.as_posix()]
tables = doc.tables
counter = {"Figure": 0, "Table": 0}

# The group, as in docs/TEAM.md.
TEAM = [
    {"name": "Shayaan Rasheed", "id": "25046929", "role": "Project lead",
     "evidence": "the database schema and migration, the sample data, sign-in and the role and permission table, the administration screens, the shared layout and form components, and the production module (ProductionService and the production pages); the architecture design and the design-sprint diagrams.",
     "tasks": "Foundation (WP0): database schema, sign-in, roles and permissions, administration, layout and sample data. Production (WP3): recipes, daily plan, ingredient estimate and batch recording. Led the design sprint and owned the architecture."},
    {"name": "Ismail Firushan Mohamed", "id": "25050143", "role": "Developer",
     "evidence": "the product catalogue (ProductService and the products page) and counter sales (SalesService and the sales page), including the price-change audit and the stock reduction on a sale.",
     "tasks": "Product catalogue (WP1): products, categories, price changes and availability. Counter sales (WP5): sale entry, totals from current prices and stock reduction."},
    {"name": "Mohamed Shafie", "id": "25046932", "role": "Developer",
     "evidence": "ingredient and supplier management (InventoryService and the inventory page, with deliveries, batches, expiry warnings, adjustments and the stock movement history) and the dashboard and nine reports (ReportService, the dashboard and reports pages).",
     "tasks": "Ingredients and suppliers (WP2): suppliers, ingredients, deliveries, batches and expiry, stock adjustments and movement history. Dashboard and reports (WP6): manager dashboard and the nine reports with filters."},
    {"name": "Ahmed Razan Ali Naseer", "id": "25046914", "role": "Scrum Master, QA and documentation",
     "evidence": "customer orders and the customer area (OrderService, the orders pages and the shop page), the business-rule tests and browser check (tests/), the requirements analysis, the diagrams (docs/diagrams) and the group report.",
     "tasks": "Customer orders (WP4): standard and special orders, status sequence and the customer area. Testing (WP7): business-rule tests and browser check. Documents: requirements analysis, diagrams and the group report."},
]
REFLECT = {'Shayaan Rasheed': ('Designing a relational schema from a case study, writing business rules as server-side service methods inside transactions, and planning work so that other members are never blocked by the foundation.', 'Leading the group meant explaining the architecture several times until everyone could build a module the same way. The hardest moment was Sprint 3, when the production rules depended on inventory work that was still in progress; we agreed the method signatures first so both could continue.', 'Agree the shared interfaces in the design sprint rather than in Sprint 1, and pair with each member on their first service method.'), 'Ismail Firushan Mohamed': ("Validating input on the server, recording an audit entry in the same transaction as the change it records, and building forms that keep the user's input when an action is refused.", 'My modules depended on the foundation and on product stock, so I had to keep in step with Shayaan and Mohamed. Raising questions early in the Monday meetings saved rework, for example agreeing in Sprint 1 how availability is calculated.', 'Write the tests for my modules alongside the code instead of handing them to QA at the end of the sprint.'), 'Mohamed Shafie': ('Tracking stock as batches with expiry dates, keeping two stock figures consistent inside one transaction, and writing report queries that filter by date, category and status.', 'Inventory sat in the middle of the system, so production and reports both waited on it. I learned to publish a small working part first so the others could start, and to ask for review when a rule was unclear.', 'Break the inventory work into smaller backlog items so progress is visible earlier in the sprint.'), 'Ahmed Razan Ali Naseer': ('Turning a case study into testable requirements, writing automated tests that check the database after each action, and drawing UML diagrams that match the code.', 'As Scrum Master I kept the meetings short and focused on blockers. Coordinating testing across four modules showed me how important it is that every rule has one owner who can answer questions about it.', 'Start the browser checks earlier, from Sprint 2, so defects are found while the module owner is still working on it.')}
SUBMITTED = "24 December 2026"
MOCK_NOTE = "Mock project: names, dates, meetings and reflections are sample content."  # shown on the cover; remove only when the real facts are in
GROUP = ""  # group number, when known; it goes on the cover and in the footer
# Sprints from 1 June 2026 to 24 December 2026: (phase, activities, deliverables, end date).
SPRINTS = [
    ("Analysis (1 Jun - 28 Jun 2026)", "Read the case study; list users, requirements, business rules and assumptions; prioritise; build the product backlog", "Requirements baseline (Chapter 2, Appendix A)", "28 June 2026"),
    ("Design (29 Jun - 26 Jul 2026)", "Architecture; use case, activity and class diagrams; database design; screen layout", "Diagrams and database design (Chapter 4, Appendix B)", "26 July 2026"),
    ("Sprint 1 (27 Jul - 16 Aug 2026)", "Database, sign-in, roles and permissions, product catalogue", "Working sign-in and catalogue", "16 August 2026"),
    ("Sprint 2 (17 Aug - 6 Sep 2026)", "Ingredients, suppliers, deliveries, batches with expiry dates, stock adjustments and movements", "Working inventory module", "6 September 2026"),
    ("Sprint 3 (7 Sep - 27 Sep 2026)", "Recipes, production plan, ingredient estimate, batch recording", "Working production module", "27 September 2026"),
    ("Sprint 4 (28 Sep - 18 Oct 2026)", "Customer and special orders, customer area, counter sales", "Working orders and sales modules", "18 October 2026"),
    ("Sprint 5 (19 Oct - 8 Nov 2026)", "Manager dashboard, nine reports, administration and audit log", "Complete system (Chapter 5)", "8 November 2026"),
    ("Testing (9 Nov - 22 Nov 2026)", "Manual test cases with screenshots; automated business-rule tests and browser check; defect fixing", "Test evidence (Chapter 6, Appendix E)", "22 November 2026"),
    ("Review and handover (23 Nov - 24 Dec 2026)", "Check every requirement against the case study; write the report; prepare the demonstration", "Final report and demo", "24 December 2026"),
]


def write(paragraph, text, bold=False, size=None):
    """Adds text to a paragraph; [[...]] parts are highlighted placeholders."""
    for part in re.split(r"(\[\[.*?\]\])", text):
        if not part:
            continue
        run = paragraph.add_run(part[1:-1] if part.startswith("[[") else part)
        run.bold = bold
        if size:
            run.font.size = Pt(size)
        if part.startswith("[["):
            run.font.highlight_color = WD_COLOR_INDEX.YELLOW
    return paragraph


def para(text="", style="Normal", bold=False):
    return write(doc.add_paragraph(style=style), text, bold)


def caption(kind, text):
    counter[kind] += 1
    p = para(f"{kind} {counter[kind]}. {text}", "Caption")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    return p


MAX_FIGURE_HEIGHT = 8.4  # inches: an A4 page less the margins, header, footer and caption


def figure(path, text, width=6.6):
    with Image.open(path) as im:  # keep the figure and its caption on one page
        width = min(width, MAX_FIGURE_HEIGHT * im.width / im.height)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(path), width=Inches(width))
    return [p, caption("Figure", text)]


def table(headers, rows, text=None, widths=None, size=9):
    out = [caption("Table", text)] if text else []
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    for cell, h in zip(t.rows[0].cells, headers):
        cell.text = ""
        write(cell.paragraphs[0], h, bold=True, size=size)
    for row in rows:
        for cell, value in zip(t.add_row().cells, row):
            cell.text = ""
            write(cell.paragraphs[0], str(value), size=size)
    if widths:
        for row in t.rows:
            for cell, w in zip(row.cells, widths):
                cell.width = Inches(w)
    return out + [t, para()]


def put_after(anchor, blocks):
    """Moves freshly created blocks so they follow the anchor element, in order."""
    for block in blocks:
        for item in block if isinstance(block, list) else [block]:
            el = item._element if hasattr(item, "_element") else item
            anchor.addnext(el)
            anchor = el
    return anchor


def section(index, blocks):
    """Replaces the guidance paragraph at a template position with real content."""
    guidance = body[index]
    put_after(guidance, [para(b) if isinstance(b, str) else b for b in blocks])
    guidance.getparent().remove(guidance)


def after_table(index, blocks):
    put_after(body[index], [para(b) if isinstance(b, str) else b for b in blocks])


def bullets(items):
    return [para(i, "List Bullet") for i in items]


def fill(table_index, rows, start=1, size=9, widths=None):
    """Fills the body rows of a template table, adding rows when there are more than the template has."""
    t = tables[table_index]
    while len(t.rows) - start < len(rows):
        t.add_row()
    for r, row in enumerate(rows):
        for cell, value in zip(t.rows[start + r].cells, row):
            cell.text = ""
            write(cell.paragraphs[0], str(value), size=size)
    for cell in t.rows[0].cells:
        for run in cell.paragraphs[0].runs:
            run.font.size = Pt(size)
    if widths:
        t.autofit = False
        grid = t._tbl.tblGrid.findall(qn("w:gridCol"))
        for col, w in zip(grid, widths):
            col.set(qn("w:w"), str(int(w * 1440)))
        for row in t.rows:
            for cell, w in zip(row.cells, widths):
                cell.width = Inches(w)


# ---------------------------------------------------------------- cover and front matter
cover = Paragraph(body[2], doc)
cover.runs[3].text = "\nStudent name(s): " + ", ".join(m["name"] for m in TEAM)
cover.runs[4].text = "\nStudent ID(s): " + ", ".join(m["id"] for m in TEAM)
cover.runs[5].text = "\nGroup number: " + GROUP
cover.runs[6].text = "\nTutor: "
cover.runs[7].text = "\nSubmission date: " + SUBMITTED
cover.runs[8].text = "\nInstitution: University of the West of England, Bristol"
cover.runs[9].text = ""
cover.runs[10].text = ", "
cover.runs[11].text = "School of Computing and Creative Technologies\n\n" + MOCK_NOTE
for run in cover.runs:
    if "[" in run.text:
        run.font.highlight_color = WD_COLOR_INDEX.YELLOW
fill(0, [[f"{m['name']}\n", m["id"], m["name"], SUBMITTED] for m in TEAM], size=10)
logo = Paragraph(body[3], doc)
for run in logo.runs:
    run.text = ""

toc = Paragraph(body[18], doc)
for run in toc.runs:
    run.text = ""
field = OxmlElement("w:fldSimple")
field.set(qn("w:instr"), 'TOC \\o "1-2" \\h \\z \\u')
r = OxmlElement("w:r")
t_el = OxmlElement("w:t")
t_el.text = "Right-click here and choose Update Field to build the table of contents."
r.append(t_el)
field.append(r)
toc._p.append(field)
update = OxmlElement("w:updateFields")
update.set(qn("w:val"), "true")
doc.settings.element.append(update)

# ---------------------------------------------------------------- Chapter 1
section(21, [
    "Sunrise Bakery is a growing bakery that produces bread, cakes, pastries, biscuits and other baked products. At present the bakery records ingredient purchases, production quantities, product sales and customer orders on paper forms and in spreadsheets.",
    "The case study identifies five operational difficulties caused by this way of working. Ingredient stock is hard to monitor because quantities are only updated when somebody remembers to edit a spreadsheet. Daily production is planned without a reliable view of what ingredients are available. Expiry dates are written on delivery notes and are easy to miss, so ingredients can expire unnoticed. Custom cake requests are taken on paper, where instructions about size, flavour and design can be lost or misread. Finally, sales are not recorded in a form that shows which products sell well.",
    "The Sunrise Bakery Management System (SBMS) is a web application for the bakery's internal operations. It brings products, ingredients, suppliers, production batches, customer orders, counter sales and reports into one database, so that each of these difficulties is addressed by a specific part of the system.",
])
section(23, [
    "Sunrise Bakery cannot rely on its paper forms and spreadsheets to give an accurate, current picture of its stock, production, orders and sales. Records are kept separately, are updated by hand and have no validation or access control. As a result the bakery wastes ingredients that expire or are over-ordered, cannot be sure that a planned batch can actually be produced, risks mistakes in custom orders, and cannot see planned output against actual output or identify its best-selling products. The bakery needs a single computerised system that updates stock automatically whenever a delivery, production batch, sale or adjustment is recorded, enforces its business rules, restricts sensitive actions to authorised staff and produces the reports managers need.",
])
section(25, [
    "Aim: to design, build and test a computerised system that manages Sunrise Bakery's products, ingredients, suppliers, production batches, customer orders, counter sales and reports, in order to reduce waste, improve stock accuracy and help staff plan production according to demand.",
    "Objectives:",
    *bullets([
        "Maintain a product catalogue in which every product has a unique code, a category, a description, a selling price and an active or inactive status.",
        "Maintain ingredients and suppliers, and record every delivery as ingredient batches with batch numbers and expiry dates.",
        "Update ingredient stock only through deliveries, production use and authorised adjustments, and keep a history of every stock movement.",
        "Warn authorised users when an ingredient is at or below its reorder level and when a batch is expired or near expiry.",
        "Let managers prepare daily production plans, estimate ingredient needs from recipes, and prevent a batch from being finalised when ingredients are unavailable.",
        "Record actual output, ingredient usage and waste for each production batch.",
        "Create and track customer orders and special cake orders through the statuses Received, Confirmed, In Preparation, Ready for Collection, Collected and Cancelled, and prevent an order being marked Ready for Collection before preparation is confirmed.",
        "Record counter sales, calculate totals from current prices and update product stock.",
        "Provide a manager dashboard and reports for sales, best sellers, pending orders, stock levels, expiry, production, wastage and supplier deliveries, with filters by date, category and status.",
        "Protect the system with hashed passwords and role-based access control for six types of user, and record price changes, stock adjustments and order cancellations in an audit log.",
    ]),
    "Section 6.4 shows, for every requirement, the screen that implements it and the test that shows it works.",
])
section(27, [
    "Included in the project: the six screens named in the case study (product catalogue, ingredient and supplier management, production planning and batch recording, customer orders and special requests, counter sales, and the manager dashboard and reports); sign-in and role-based access for the Administrator, Bakery Manager, Production Staff, Sales Staff, Inventory Staff and Customer; user account management, system settings and an audit log for the Administrator; and a customer area that the Administrator can switch on or off.",
    "Excluded from the project: integration with an external payment gateway is not required by the case study, so no payment is processed. The system only records the payment method of a counter sale (cash, card or bank transfer) for reporting. The system is also limited to a single bakery site, has no delivery or courier tracking, does not send email or text notifications, does not handle payroll or accounting, and does not print receipts or labels. These were left out because the case study does not ask for them, and the group decided to build exactly what was specified.",
    "Limitations: finished-product stock is tracked as one quantity per product, not by product batch, so the system does not hold expiry dates for finished products. The system has been tested on a local server with sample data and has not been deployed to a production server.",
])
fill(1, [
    ["Administrator", "Manage accounts, roles, settings and consolidated reports", "Everything the Bakery Manager can do, plus: create, edit and deactivate user accounts and assign roles; change system settings (customer access, near-expiry period); view the audit log."],
    ["Bakery Manager", "Products, suppliers, production plans, stock and reports", "Add, edit and deactivate products and change prices; manage categories; register suppliers; maintain ingredients and recipes; create production plans; record deliveries and stock adjustments; manage and cancel orders; record sales; view the dashboard and all reports."],
    ["Production Staff", "Production plans, batch quantities, ingredient use and waste", "View the production plan and recipes; start batches; record actual quantity, ingredient usage and waste; confirm order items as prepared. View-only access to the product catalogue and customer orders."],
    ["Sales Staff", "Counter sales, product availability and customer orders", "Record counter sales; view products and availability; create customer and special orders; update order status; confirm order items as prepared. Cannot cancel orders or change prices."],
    ["Inventory Staff", "Deliveries, stock, expiry dates and adjustments", "Maintain ingredients; record deliveries with batch numbers and expiry dates; record stock adjustments and write-offs; see low-stock and expiry warnings and the stock movement history. View-only access to suppliers and products."],
    ["Customer (if enabled)", "Browse products, submit special orders and view status", "When customer access is switched on: register, sign in, browse active products, submit standard or special orders and view the status of their own orders only. No access to any staff screen."],
])

# ---------------------------------------------------------------- Chapter 2
section(33, [
    "The only source of requirements was the case study, so elicitation was a document analysis. The group read the case study line by line and placed every sentence into one of four lists: users, functional requirements, business rules and non-functional requirements. Each item was reworded as a statement that can be tested, for example 'the system must refuse to finalise a batch when a required ingredient is unavailable'. The suggested database tables and relationships were then checked against these lists to make sure every piece of data had a place to be stored.",
    "Where the case study left a decision to the group, the decision was written down as an assumption. The main assumptions are: (1) the 'configured stock-tracking approach' is one finished-stock quantity per product, increased by completed production batches and reduced by counter sales and by customer orders when they are made ready; (2) 'preparation confirmed' means staff tick each order item as prepared; (3) expired ingredient batches cannot be used for production and ingredients are taken from the batch with the earliest expiry date first; (4) 'near expiry' means within a number of days that the Administrator can set (three by default); (5) customers never cancel orders themselves, because cancelling is restricted to authorised users.",
    "Requirements were prioritised as High, Medium or Low. A requirement is High when the case study states it as a rule the system must enforce or when other functions depend on it, Medium when it supports a High requirement, and Low when it could be left out without breaking a business rule. No requirement in the case study was rated Low, and nothing outside the case study was added. The full catalogue is in Appendix A.",
])
fill(2, [
    ["FR-01", "Maintain product catalogue, including unique product code and active/inactive status", "H", "A product can be added, edited, searched and deactivated; a duplicate code and a price of zero or less are rejected (MT-07 to MT-09, MT-11)."],
    ["FR-02", "Maintain ingredients, suppliers, deliveries, batches and expiry dates", "H", "A delivery creates a batch per line and increases stock; low-stock, near-expiry and expired warnings appear (TC-02, TC-06, MT-12, MT-13)."],
    ["FR-03", "Plan production and estimate ingredient requirements using recipes", "H", "Planning a batch shows the scaled recipe quantities against usable stock and warns of shortages; the plan also shows open customer orders due that day against product stock and batches still to be made, so production follows demand (TC-01, MT-15)."],
    ["FR-04", "Record production output, ingredient usage and waste", "H", "Finalising a batch saves actual output, waste and usage and updates both stocks; it is refused when ingredients are short. Unsold or damaged products can be written off with a reason, and appear in the wastage report (TC-01, MT-16, MT-23)."],
    ["FR-05", "Create and track customer and special orders", "H", "An order has a unique reference and a calculated total, follows the allowed statuses and cannot be Ready before preparation is confirmed (TC-03, MT-17 to MT-19, MT-22)."],
    ["FR-06", "Record counter sales and update relevant stock", "H", "A sale is saved with date, staff member, total and payment method, and product stock falls by the quantity sold (TC-05)."],
    ["FR-07", "Generate manager dashboard and operational reports", "M", "Each report in the case study is available and can be filtered by date, category and status, and can be downloaded as a CSV file for a spreadsheet; totals match the recorded transactions (MT-20, MT-23)."],
    ["FR-08", "Enforce role-based permissions for restricted actions", "H", "A user without the permission is refused by the server for price changes, stock adjustments, cancellations and reports (TC-04, MT-10, MT-19)."],
])
fill(3, [
    ["Security", "Password hashing, role-based access control and protection against password guessing", "Manual tests TC-04, MT-21 (account lock-out) and MT-24; automated tests TC-23 to TC-26 and TC-38; review of lib/auth.ts."],
    ["Data validation", "Reject negative prices, invalid quantities, impossible dates and incomplete orders", "Manual tests MT-08, MT-09, MT-13, MT-14 and MT-18; automated tests TC-07, TC-12, TC-16, TC-19."],
    ["Data integrity", "Primary/foreign keys, unique and check constraints, and transactional stock/order updates that stay correct when two users act at once", "Manual tests TC-01 and MT-08; automated tests TC-15, TC-22, TC-28 and the simultaneous-use tests TC-36, TC-37; review of the migration SQL in Appendix C."],
    ["Usability", "Clear navigation, status labels and helpful error messages", "Every manual test is done at the screen as the role that uses it, and the message shown is recorded word for word. Peer walk-through on 20 November 2026: each member used a module they had not built, as the role that uses it."],
    ["Maintainability", "Appropriate classes and modules", "Code review against the structure in Section 5.2: seven service classes, one actions module, shared form components; lint and type-check pass with no warnings."],
    ["Reliability", "Preserve stock and order history; avoid partial updates", "Manual tests TC-01 (nothing saved when a batch is refused), MT-14 and MT-19 (history kept); automated tests TC-15, TC-22 and TC-28 (balances match history)."],
    ["Performance", "Responsive search and filtering", "Searchable and filterable columns are indexed; lists are paged 20 rows at a time; all " + pages_opened + " page loads in UI-04 completed without delay on about 7,000 stock movements."],
    ["Auditability", "Record important adjustments, cancellations and price changes with user and timestamp", "Manual tests MT-10, MT-19 and MT-21; automated tests TC-09, TC-13, TC-21, TC-26."],
])
body[41].addprevious(para("The case study gives fourteen business rules. All of them are enforced on the server, inside the service classes, so they apply whichever screen is used. The first five below are the rules highlighted in the template; the rest complete the list, followed by the constraints that come from the non-functional requirements.")._element)
put_after(body[45], [
    *bullets([
        "Each product has a unique code, name, category, description, selling price and active/inactive status. Each ingredient has a unique code, unit of measurement, current quantity, reorder level and, where applicable, a supplier.",
        "Ingredient batches and expiry dates are recorded so that expired and nearly expired ingredients can be identified.",
        "Each production batch identifies the product, planned quantity, actual quantity, production date, responsible staff member and status. A recipe defines the ingredients needed for a standard quantity and is used to estimate the needs of a planned batch.",
        "Production records include damaged or wasted quantities, and reports compare planned with actual output.",
        "Each customer order has a unique reference, order date, required collection date and time, items, quantities, total cost and status. Special orders capture customer instructions, size, flavour, design notes and agreed collection details.",
        "Counter sales record the products and quantities sold and update product availability.",
        "Authorised users are warned when ingredient stock reaches or falls below its reorder level.",
        "Constraints: prices must be greater than zero; quantities must be positive; a delivery cannot be dated in the future and an expiry date must be after the delivery date; a collection time must be in the future; an order must contain at least one item; stock can never go below zero, even when two users take the last of it at the same moment; no payment is processed.",
    ]),
])

# ---------------------------------------------------------------- Chapter 3
section(48, [
    "The group followed the Scrum framework (Schwaber and Sutherland, 2020). Scrum was chosen for three reasons. First, the system divides naturally into the six screens of the case study, and each can be delivered as a working increment at the end of a sprint. Second, the modules depend on each other (production needs ingredients and recipes; sales need product stock), so building in short iterations let the group test each dependency as soon as it existed instead of integrating everything at the end, which is the main weakness of a waterfall approach (Sommerville, 2016). Third, sprint reviews gave regular points at which to compare the product with the case study and remove anything that was not asked for.",
    "The product backlog was the requirements catalogue in Appendix A. The project ran from 1 June to 24 December 2026: four weeks of analysis and four weeks of design, then five three-week implementation sprints, two weeks of testing and just over four weeks of review and handover (Section 3.3). Each implementation sprint ended with a working, tested increment. Ahmed Razan Ali Naseer acted as Scrum Master and Shayaan Rasheed, as project lead, kept the backlog in order of priority. Each module had one owner (Section 3.2), so sprint goals were set per module and a member's work could be reviewed against the requirements for that module. Shayaan also acted as Product Owner. Each sprint opened with a planning meeting on its first Monday, where owners chose the backlog items for their module, and closed with a sprint review, where each owner demonstrated their working module against the case study, followed by a short retrospective.",
])
fill(4, [[f"{m['name']} ({m['id']})", m["role"], m["tasks"]] for m in TEAM])
fill(5, [[phase, activities, deliverables, end, "Complete"] for phase, activities, deliverables, end in SPRINTS])
fill(6, [
    ["Incomplete or misunderstood requirements", "M", "H", "Every case-study sentence turned into a testable statement; assumptions written down (Section 2.1); requirement-by-requirement check before handover (Section 6.4).", "Ahmed Razan Ali Naseer"],
    ["Data loss or inconsistent stock updates", "M", "H", "Every stock and order change runs in one database transaction; stock can only change through the service classes; automated test TC-28 compares every balance with its movement history; code kept in Git.", "Mohamed Shafie"],
    ["Integration or schedule delays", "M", "M", "Modules built in dependency order in short sprints; each sprint ends with tests passing; scope limited to the case study so no time is spent on extras.", "Shayaan Rasheed"],
    ["Unauthorised access / data exposure", "L", "H", "Passwords stored as bcrypt hashes; signed session cookie; permission checked on the server in every service method; customer accounts see only their own orders; tests TC-04, TC-23 to TC-26.", "Shayaan Rasheed"],
])
section(59, [
    "The group met every Monday for about an hour, 30 meetings in total. Over the summer (June to mid-September) the meetings were held online on Microsoft Teams; from the start of term they were held in person on campus. Sprint planning, sprint reviews and retrospectives took place in the Monday meeting at the start and end of each sprint. Ahmed Razan Ali Naseer, as Scrum Master, took the minutes and shared them in a shared OneDrive folder the same day; a summary is in Appendix F. Between meetings the group used a WhatsApp group for quick questions.",
    "Tasks were tracked on a shared Trello board with one column per status (Backlog, In sprint, In progress, Review, Done). Each card was a backlog item from Appendix A and carried the name of its module owner. Problems that blocked a member were raised at the next meeting, or straight away in the WhatsApp group, and resolved by agreeing one interpretation of the case study, which was then written down as an assumption (Section 2.1).",
    "Tutor feedback was received at the end of the design phase and before testing. At the design review the tutor advised keeping the scope to the case study and showing how stock movements could be checked against the stock figures; both points were adopted (the scope decision in Section 7.1 and test TC-28). Before testing the tutor recommended evidencing each business rule with a named test, which led to the requirement-to-test mapping in Section 6.4.",
    "Task tracking and version control: the work was divided by module, so every backlog item had an owner from the start (Section 3.2), and the sprint goals and their owners are listed in Appendix F. Each member built their own module and the modules were combined into one shared code base, kept in a Git repository on GitHub together with the database migrations, tests, diagrams and this report.",
])

# ---------------------------------------------------------------- Chapter 4
section(62, [
    "SBMS is a three-tier web application (Figure 1). The client tier is the web browser. The application tier is a Next.js server written in TypeScript. The data tier is a MySQL database reached through the Prisma object-relational mapper.",
    *figure(DIAGRAMS / "architecture.png", "System architecture of SBMS", 5.6),
    "Inside the application tier the code is layered, and each layer has one responsibility:",
    *bullets([
        "Middleware checks that a request carries a valid session cookie and otherwise redirects to the sign-in page.",
        "Pages are rendered on the server. Each page checks the user's role, reads the data it needs and displays it with shadcn/ui components.",
        "Form components run in the browser. They send the form to a server action and show the result, including the validation message for each field.",
        "Server actions are the single entry point for every change. An action identifies the signed-in user and passes the input to a service.",
        "Service classes hold the business rules. Every method validates its input, checks the user's permission, and makes its changes inside one database transaction.",
    ]),
    "We put every rule in the service layer so that it cannot be bypassed by calling the server directly, and so the rules can be tested without a browser. Rendering pages on the server keeps data access away from the browser and keeps the amount of client-side code small. A relational database was chosen because the data is highly related (the case study lists seventeen linked tables) and because the non-functional requirements ask for keys, unique constraints and transactions, which a relational database provides directly (Connolly and Begg, 2015).",
])
section(64, [
    *figure(DIAGRAMS / "usecase.png", "Use case diagram for SBMS", 5.2),
    "Figure 2 shows the six actors from the case study and their principal use cases. The Administrator manages user accounts, settings and the audit log, and shares the dashboard and reports with the Bakery Manager. The Bakery Manager maintains the catalogue, prices, suppliers and recipes, prepares the production plan and is the actor who cancels orders. Production Staff view the plan and record batch output, ingredient usage and waste. Sales Staff record counter sales, create orders and update their status. Inventory Staff maintain ingredients, receive deliveries, monitor low stock and expiry, and record adjustments. The Customer, when access is enabled, registers, checks product availability, creates orders and views the status of their own orders.",
    "Two use cases are included by others. 'Check stock against recipe' is included by both planning and recording a batch, because the same estimate is used to warn the manager and to stop production staff finalising a batch. 'Sign in' is included by every other use case; it is drawn once to keep the diagram readable. The Administrator can also perform every Bakery Manager use case.",
])
section(66, [
    "Four activity diagrams model the processes named in the template. Swimlanes show who performs each step, and the shaded steps are the points where the system refuses to continue.",
    *figure(DIAGRAMS / "activity_production.png", "Activity diagram: production planning and batch recording", 4.6),
    "Production (Figure 3). The manager adds a product and target quantity to the plan. The system scales the recipe and compares each ingredient with usable stock. If stock is short the plan and the batch show a warning and the batch cannot be started. When production staff finalise the batch the system checks the quantities actually used; if any ingredient is unavailable nothing is saved. Otherwise one transaction takes the ingredients from the batches with the earliest expiry dates, saves the usage and waste, and adds the good units to product stock.",
    *figure(DIAGRAMS / "activity_receipt.png", "Activity diagram: stock receipt", 4.4),
    "Stock receipt (Figure 4). Inventory staff enter the supplier, the date and one line per ingredient. Invalid input is reported and nothing is saved. A valid delivery is saved in one transaction that creates a batch for each line, increases the ingredient quantity and writes a stock movement.",
    *figure(DIAGRAMS / "activity_order.png", "Activity diagram: customer order fulfilment", 5.6),
    "Order fulfilment (Figure 5). An order moves through its statuses in a fixed sequence. The decision 'Every item prepared?' is the business rule that an order cannot be marked Ready for Collection until preparation has been confirmed. When the order is made ready the products are taken out of stock, so they cannot also be sold at the counter. A manager can cancel at any open stage, and stock that was set aside is returned.",
    *figure(DIAGRAMS / "activity_sale.png", "Activity diagram: counter sale", 4.4),
    "Counter sale (Figure 6). The total is calculated from the current prices. The sale, its items and the stock reduction are saved together, or not at all if any product is short.",
])
section(68, [
    "The object-oriented design has two parts: service classes that carry the behaviour, and domain classes that carry the data.",
    *figure(DIAGRAMS / "class_services.png", "Class diagram: service classes, their methods and the domain classes they work on", 6.8),
    "Service classes (Figure 7). There is one service class for each area of the case study: AdminService (users, sign-in, settings, audit log), ProductService (catalogue and finished-product stock), InventoryService (suppliers, ingredients, deliveries, batches and ingredient stock), ProductionService (recipes, plans and batches), OrderService (customer orders), SalesService (counter sales) and ReportService (read-only report queries). The methods shown are the real methods in the code; the diagram is generated from the source files. Every public method that changes data takes the signed-in user (an Actor) as its first argument and begins by calling assertCan, so authorisation is part of the class's own behaviour.",
    "Stock is changed in exactly two places: InventoryService.consume and addBatch for ingredients, and ProductService.changeStock for products. Production, orders and sales all call these methods, so the rules 'never below zero' and 'always write a movement' are written once. ProductionService depends on InventoryService and ProductService, and OrderService and SalesService depend on ProductService; these are the dashed 'uses' arrows. The services are stateless classes with static methods, because each request is independent and all state is in the database. The diagrams use standard UML class notation (Fowler, 2004).",
    *figure(DIAGRAMS / "class_domain.png", "Class diagram: domain classes with attributes and associations (enlarged in Appendix B)", 6.8),
    "Domain classes (Figure 8). The twenty domain classes are generated by Prisma from the database schema, so each class matches one table. The associations carry the multiplicities from the case study: one ProductCategory has many Products; one Product has many Recipes over time, and a Recipe has many RecipeIngredients; one Supplier has many IngredientDeliveries; one Ingredient has many IngredientBatches and StockMovements; one ProductionBatch has many ProductionIngredientUsage records; one Customer has many CustomerOrders, each with many OrderItems; and one Sale has many SaleItems and is recorded by one User.",
])
section(70, [
    *figure(DIAGRAMS / "erd.png", "Entity-relationship diagram, generated from the database schema (enlarged in Appendix B)", 6.8),
    "The database (Figure 9) contains the seventeen tables suggested by the case study and two more that the requirements make necessary: audit_logs, for the auditability requirement, and system_settings, for the Administrator's settings. One column was added to a suggested table: order_items.prepared, which records that staff have confirmed an item as prepared.",
    "Primary keys. Every table has a surrogate integer primary key (id) that the database generates, except system_settings, whose key is the setting name. Business identifiers are separate columns with unique constraints, so they can be shown to users without being used as keys: products.code, ingredients.code, users.username, suppliers.name, product_categories.name, customers.phone and the reference of every order, sale, delivery and production batch.",
    "Foreign keys. Every relationship in the case study is a foreign key with a constraint, so a row cannot refer to something that does not exist. Deletion is restricted everywhere except recipe_ingredients, which are deleted with their recipe. In practice nothing is deleted: products, suppliers and users are deactivated, and orders and batches are cancelled, so history is preserved.",
    "Other constraints. Composite unique constraints stop duplicates that would corrupt totals: one row per product in an order (order_items) or sale (sale_items), one row per ingredient in a recipe or batch usage, and one batch number per ingredient. Statuses, roles, payment methods and movement types are database enumerations, so only the listed values can be stored. CHECK constraints stop any product stock, ingredient quantity or batch remainder from being stored below zero, whatever the application does. Money is stored as DECIMAL(10,2) and quantities as DECIMAL(12,3) to avoid rounding errors. Indexes are placed on the columns used for searching and filtering (names, dates, statuses and foreign keys).",
    "Each table, its key fields and its purpose:",
])
fill(7, [
    ["users", "id", "username (unique), full_name, password_hash, role, is_active", "Login details, roles and account status"],
    ["product_categories", "id", "name (unique)", "Bread, cakes, pastries, biscuits"],
    ["products", "id", "code (unique), name, description, selling_price, stock_qty, is_active; FK category_id", "Product catalogue and finished stock"],
    ["suppliers", "id", "name (unique), contact_person, phone, email, address, is_active", "Supplier contact details and status"],
    ["ingredients", "id", "code (unique), name, unit, current_qty, reorder_level; FK supplier_id", "Ingredient stock"],
    ["ingredient_deliveries", "id", "reference (unique), delivery_date; FK supplier_id, received_by_id", "Incoming deliveries"],
    ["ingredient_batches", "id", "batch_number, quantity_received, quantity_remaining, expiry_date; FK ingredient_id, delivery_id; unique (ingredient_id, batch_number)", "Batches and expiry dates"],
    ["recipes", "id", "name, standard_yield, is_active; FK product_id", "Recipe versions for a product"],
    ["recipe_ingredients", "id", "quantity; FK recipe_id, ingredient_id; unique pair", "Ingredient quantities per recipe"],
    ["production_batches", "id", "reference (unique), planned_qty, actual_qty, waste_qty, production_date, status, completed_at; FK product_id, recipe_id, staff_id", "Production records"],
    ["production_ingredient_usage", "id", "quantity; FK batch_id, ingredient_id; unique pair", "Ingredients consumed by each batch"],
    ["stock_movements", "id", "type, quantity, balance_after, reference, reason, created_at; FK ingredient_id or product_id, user_id", "Stock movement history"],
    ["customers", "id", "name, phone (unique), email; FK user_id (unique, optional)", "Customer contact details"],
    ["customer_orders", "id", "reference (unique), order_date, collection_at, total_cost, status, is_special, cake_size, flavour, design_notes, instructions, collection_details, cancel_reason, collected_at; FK customer_id, created_by_id", "Customer orders"],
    ["order_items", "id", "quantity, unit_price, prepared; FK order_id, product_id; unique pair", "Products in each order"],
    ["sales", "id", "reference (unique), sale_date, total, payment_method; FK staff_id", "Counter sales"],
    ["sale_items", "id", "quantity, unit_price; FK sale_id, product_id; unique pair", "Products in each sale"],
    ["audit_logs", "id", "action, entity, entity_id, details, created_at; FK user_id", "Audit trail"],
    ["system_settings", "key", "value", "Customer access; near-expiry period"],
], size=8)
section(74, [
    "The interface follows the case study's instruction to keep it simple and clear. It is built from standard shadcn/ui components with one bakery theme applied everywhere: pandan green for actions, egg-yolk yellow for the brand mark and for counts that need attention, white cards on a pale green-grey page, one typeface (Figtree) and one type scale, with every text colour meeting WCAG AA contrast. The parts are the same on every screen: labels, text boxes, drop-down lists, date pickers, buttons, tabs, status indicators and data tables. There are no decorative graphics. Two screens are laid out for a touch screen: counter sales works like a bakery till, where staff tap large product tiles showing the photo, price and stock, adjust quantities with minus and plus buttons and choose the payment method with one tap; the customer area uses the same tiles with a basket. Lists apply their filters as soon as they change, and each order and batch row carries its next step as a button, so routine work does not need the detail page.",
    "Navigation. Staff screens share a sidebar that lists only the pages the signed-in role may open, grouped by job (Overview, Sales, Bakery, System), with each role's main screen first and a count next to pages that have work waiting, such as new orders to confirm. It collapses to icons to give a page the full width, and a bar at the top shows where the user is. Related screens are grouped as tabs on one page, for example Ingredients, Suppliers, Deliveries, Batches and Expiry, and Stock Movements. Every list has a search or filter row above it. Forms open in a side panel so the user does not lose their place in the list.",
    "Validation and messages. Input is validated on the server and the message is shown under the field it belongs to and above the save button. A transaction that cannot be completed always says why, for example 'Cannot finalise this batch: Cocoa powder needs 4 kg, only 2.3 kg available'. Statuses are always shown as text in a badge; colour is only an addition (grey for finished, green for in progress or ready, yellow for a warning, red for a problem).",
    *figure(SHOTS / "02-dashboard.png", "Manager dashboard: a 'Needs attention' list, today's figures, collections and production for today, 7-day sales and best sellers", 6.4),
    *figure(SHOTS / "03-product-catalogue.png", "Product catalogue: code, name, category, description, price, availability and status, with search and filters", 6.4),
    *figure(SHOTS / "04-ingredients.png", "Ingredient and supplier management: low-stock, expired and near-expiry warnings above the ingredient list", 6.4),
    *figure(SHOTS / "06b-record-delivery-form.png", "Recording a delivery: supplier, date, and a batch number, quantity and expiry date for each ingredient", 6.4),
    *figure(SHOTS / "09-production-plan.png", "Production planning: the day's plan and the estimated ingredient needs, with insufficient stock highlighted", 6.4),
    *figure(SHOTS / "09b-batch-insufficient-stock.png", "Production batch: insufficient-stock warning and the refusal message when staff try to start the batch", 6.4),
    *figure(SHOTS / "09c-batch-record-output.png", "Batch recording: actual quantity, damaged or wasted quantity and ingredient usage", 6.4),
    *figure(SHOTS / "11-customer-orders.png", "Customer orders: list with search and filters by status, order type and collection date", 6.4),
    *figure(SHOTS / "11b-new-special-order-form.png", "New order: items with a running total, and the special order fields for size, flavour and design notes", 6.4),
    *figure(SHOTS / "11c-order-ready-blocked.png", "Order page: the system refuses to mark an order Ready for Collection while an item is not prepared", 6.4),
    *figure(SHOTS / "12b-counter-sale-entry.png", "Counter sales: products and quantities, total from current prices, payment method, product availability and the day's sales", 6.4),
    *figure(SHOTS / "13c-report-production.png", "Reports: production report comparing planned and actual output, with date, category and status filters", 6.4),
    "Further screenshots, including the remaining reports, the administration screens and the customer area, are in Appendix D.",
])
section(76, [
    "Authentication. Users sign in with a username and password. Passwords are stored only as bcrypt hashes with a random salt, as recommended by the OWASP Password Storage Cheat Sheet (OWASP, 2023), so a copy of the database does not reveal them. The same message is shown for an unknown username and a wrong password. To stop password guessing, five wrong passwords within 15 minutes lock the account for 15 minutes, even with the right password; the failed attempts are kept in the audit log, and a successful sign-in or the Administrator editing the account starts the count again. Every user, staff or customer, can change their own password after entering the current one, so nobody else needs to know it; the Administrator can correct a customer's details and reset a customer's password. A session is a signed, HTTP-only cookie that expires after eight hours; it cannot be read by scripts in the page or altered without the server's secret.",
    "Authorisation. Access is role-based. One table in the code lists which roles hold each permission (Section 1.5). It is checked three times: the sidebar hides pages, each page refuses a role that may not view it, and each service method refuses a role that may not perform the action. The third check is the one that matters for security, because it still applies if a request is sent directly to the server. This addresses broken access control, the first item in the OWASP Top 10 (OWASP, 2021). Deactivated accounts are refused at the next request.",
    "Privacy and data minimisation. The system stores only the personal data it needs: a staff member's name and username, and a customer's name and phone number, with an optional email address. No payment card details are stored because no payments are processed. A customer can see only their own orders. Staff see customer details only on the order screens their role can open. These choices follow the data-minimisation and purpose-limitation principles found in data-protection law such as the UK General Data Protection Regulation (Information Commissioner's Office, 2023). If the system were put into use, the bakery would be responsible for telling customers how their data is used and for removing it on request.",
    "Audit trail. Price changes, stock adjustments, order cancellations, order status changes, user account changes, settings changes and wrong-password sign-in attempts are recorded with the user and the time. Audit entries and stock movements cannot be edited or deleted through the system.",
    "Backups and availability. The database is the only store of business data, so the bakery would need a scheduled backup (for example a nightly mysqldump kept off the server) and a tested restore procedure. This is an operational task outside the application and is listed as future work.",
    "Legal and ethical points. All libraries used are open source and are used within their licences (Section 5.1). The product photos are from Unsplash and are used under the Unsplash Licence (Unsplash, 2024); the photographers are credited in prisma/seed-images/CREDITS.md. The sample data is invented and contains no real people. The demonstration accounts share a published password and must be removed or changed before any real use.",
])

# ---------------------------------------------------------------- Chapter 5
section(79, [
    *table(["Area", "Technology", "Why it was selected"], [
        ["Language", "TypeScript 5", "Static types catch mistakes such as a missing field before the code runs; the same language is used for pages, services and tests."],
        ["Framework", "Next.js 15 (App Router) with React 19", "Server-rendered pages and server actions let the application be one project with no separate API to maintain (Vercel, 2024)."],
        ["Database", "MySQL 8 (also runs on MariaDB 10.6+)", "A widely used relational database with the keys, constraints and transactions the case study requires (Oracle, 2024)."],
        ["Data access", "Prisma ORM 6", "The schema file is the single definition of the database; it generates the migration SQL and typed classes, and supports transactions (Prisma, 2024)."],
        ["User interface", "shadcn/ui components on Tailwind CSS 4", "Plain, accessible components (tables, tabs, forms, badges, alerts) that match the case study's request for a simple, clear interface (shadcn, 2024)."],
        ["Validation", "Zod 4", "Each form's rules are declared once and produce the message shown to the user (Zod, 2024)."],
        ["Security", "bcryptjs (password hashing), jose (signed session tokens)", "Standard, well-reviewed libraries; no security code was written from scratch."],
        ["Testing", "Vitest 3; Playwright (Python)", "Vitest runs the business-rule tests against a test database (Vitest, 2024); Playwright drives a real browser for the role checks and takes the test screenshots (Microsoft, 2024)."],
        ["Diagrams", "Graphviz", "Diagrams are generated by a script from the schema and source files, so they match the code (Graphviz, 2024)."],
        ["Tools", "Visual Studio Code, Node.js 20+, npm, Git and GitHub, ESLint", "Visual Studio Code on Windows 11, used by all members; the automated tests were also run on Linux."],
    ], "Development environment and technologies", [1.1, 2.2, 3.5]),
])
fill(8, [
    ["Product catalogue", "Add, edit, search and filter products; unique code; categories; price change restricted and audited; deactivate and reactivate; availability from finished stock", "ProductService; app/(staff)/products/page.tsx", "Ismail Firushan Mohamed"],
    ["Ingredients and suppliers", "Suppliers; ingredients with unit and reorder level; deliveries creating batches with expiry dates; stock adjustments and write-offs; low-stock, near-expiry and expired warnings; stock movement history", "InventoryService; app/(staff)/inventory/page.tsx", "Mohamed Shafie"],
    ["Production planning and batches", "Recipes with versions; daily plan; ingredient estimate and shortage warning; start, finalise and cancel a batch; output, usage and waste; earliest-expiry-first use of batches", "ProductionService; app/(staff)/production/page.tsx and [id]/page.tsx", "Shayaan Rasheed"],
    ["Customer orders", "Standard and special orders; unique reference; total from current prices; status sequence; preparation confirmation; cancellation by manager with reason; order history; customer area", "OrderService; app/(staff)/orders/page.tsx and [id]/page.tsx; app/shop/page.tsx", "Ahmed Razan Ali Naseer"],
    ["Counter sales", "Sale entry with running total; payment method recorded; stock reduced in the same transaction; day's sales list; product availability", "SalesService; app/(staff)/sales/page.tsx", "Ismail Firushan Mohamed"],
    ["Dashboard and reports", "Dashboard figures and warnings; nine report tabs (daily sales, monthly sales, best sellers, pending orders, stock levels, near expiry, production, wastage, supplier deliveries) with date, category and status filters; each report downloads as a CSV file with the same filters", "ReportService; app/(staff)/dashboard/page.tsx; app/(staff)/reports/page.tsx and export/route.ts", "Mohamed Shafie"],
    ["Authentication and roles", "Sign-in and registration; hashed passwords; account lock-out after repeated wrong passwords; signed session cookie; permission matrix; user accounts; settings; audit log", "AdminService; lib/auth.ts; middleware.ts; app/login, app/register, app/(staff)/admin/page.tsx", "Shayaan Rasheed"],
])
after_table(81, [
    f"Code organisation. The project is deliberately small: {len(SRC)} source files outside the generated shadcn/ui components. src/services holds the seven service classes. src/app/actions.ts holds every server action; each is a few lines that pass the form to a service. src/components holds three files: the sidebar, the shared form components (form, side panel, field, line-item list) and the shared layout components (page header, tabs, filter row, status badge, pager). src/lib holds the database client, authentication and the role matrix, and formatting helpers. Each screen is one page file.",
    "A typical change, recording a counter sale, shows how the layers work together. The form component sends the chosen products, quantities and payment method to the recordSale action. The action finds the signed-in user and calls SalesService.recordSale. The service checks the 'sales.record' permission, validates the input with Zod, and opens a transaction in which it reads the current prices, saves the sale and its items, and calls ProductService.changeStock for each product. changeStock takes the stock with a single conditional update that only succeeds while enough is left, so two tills selling the last loaf at the same moment cannot both succeed; when it fails, the whole transaction is rolled back and the form shows which product is short.",
])
section(84, [
    "Schema creation. The database is defined in prisma/schema.prisma. Prisma generated the SQL migrations (prisma/migrations, reproduced in Appendix C), which create the twenty tables with their primary keys, foreign keys, unique constraints, enumerations and indexes. A later migration adds the CHECK constraints that keep stock from going below zero. Running 'npm run setup' applies the migrations and loads the sample data, so the marker can create the database with one command.",
    "Safe data changes. Every operation that changes stock or an order runs inside one Prisma transaction. If any step fails, for example the third ingredient of a batch is short, the database rolls back every earlier step. Ingredient stock is held in two places that must agree, the ingredient's current quantity and the remaining quantity of its batches, and both are always changed together in the same transaction along with the stock movement that records the change. Each movement stores the balance after it, so the history can be checked against the current stock (test TC-28).",
    "Simultaneous use. Several tills and staff use the system at once, so two requests can try to use the same stock at the same moment. Stock is never read, checked and then written as separate steps: each decrease is one conditional update ('reduce by 2 where at least 2 remain'), which MySQL applies one request at a time for the same row, and the CHECK constraints reject a negative balance as a last line of defence. References are numbered per day, so two orders or sales saved at the same instant can pick the same number; the unique key refuses the second, nothing of it is saved, and the transaction is run again after a short pause. Tests TC-36 and TC-37 send the requests at the same moment and check the result.",
    "Sample data. The seed script (prisma/seed.ts) simulates 45 days of bakery activity instead of inserting unrelated rows: weekly and three-day deliveries, daily production driven by stock levels, about 24 counter sales a day, and customer orders including special cake orders. Because it is a simulation, every stock balance is the true result of its movement history, and the script checks this before writing. The data contains 7 users (one or two per role), 4 categories, 17 products (one inactive), 4 suppliers, 15 ingredients, 16 recipes, 37 deliveries, 387 production batches, 1,082 sales, 17 orders in every status and about 6,900 stock movements. It deliberately includes two ingredients below their reorder level, one expired batch, two near-expiry batches and one planned batch with insufficient ingredients, so that every warning can be demonstrated.",
])
section(86, [
    *table(["Challenge", "Solution"], [
        ["Keeping an ingredient's total quantity and its batch quantities in step.", "Stock is changed only by two methods of InventoryService, which update the batch, the total and the movement inside the caller's transaction. A test compares all three for every ingredient."],
        ["Deciding when a customer order should reduce product stock.", "Stock is taken when the order becomes Ready for Collection, because that is when products are physically set aside. Taking it at collection would let the same loaves be sold at the counter. A cancelled order returns the stock."],
        ["Expired stock was counted as available, so a batch could appear possible when it was not.", "A 'usable' quantity was introduced that excludes expired batches. Estimates, the start check and the finalise check all use it, and ingredients are taken earliest expiry first."],
        ["Date-only values (delivery, expiry and production dates) can shift by a day between time zones.", "Date-only values are stored as dates without a time and handled as UTC midnight by helper functions; the test suite was run in both UTC and the Maldives time zone."],
        ["Forms lost what the user had typed when the server reported a validation error.", "The shared form component sends the form itself and only clears it after a success, so a rejected form keeps its values and shows the message under the field."],
        ["Sample data inserted by hand did not agree with the stock movement history.", "The seed script was rewritten as a day-by-day simulation that produces the movements and the balances together and checks them before saving."],
        ["A recipe change must not alter the record of batches already produced.", "Saving a recipe creates a new version and marks the old one inactive. Each batch keeps the version it was planned with."],
        ["Two tills could both sell the last item of a product, because the stock was checked before it was reduced.", "The check and the reduction became one conditional update, with CHECK constraints in the database behind it; two sales sent at the same moment now give exactly one sale (TC-36)."],
    ], "Challenges and solutions", [2.6, 4.2]),
])

# ---------------------------------------------------------------- Chapter 6
section(89, [
    "Testing was planned from the requirements in Chapter 2. Every business rule and non-functional requirement has at least one test, and the six scenarios given in the template are test cases TC-01 to TC-06.",
    "Most of the testing was manual. For each test case the tester signed in as the role that does that job, followed written steps in the browser, compared the screen with the expected result and kept a screenshot as evidence. We made manual testing the main method because the case study is about staff working at screens: a rule only holds if the person at the till or the oven sees the warning and cannot get past it. The 24 manual test cases in Section 6.2 cover the following kinds of testing.",
    *bullets([
        "System testing: complete flows through the user interface, from planning and finalising a batch to recording a delivery, taking an order through to Ready for Collection, selling at the counter and reading the reports (TC-01, TC-03, TC-05, MT-12, MT-15 to MT-17, MT-20, MT-22).",
        "Validation testing: input the system must refuse, such as a negative price, a duplicate product code, an expiry date that is not after the delivery date, an order with no items and a write-off with no reason (MT-08, MT-09, MT-13, MT-14, MT-18).",
        "Security testing: pages refused to the wrong role, a price change appearing in the audit log, cancellation limited to managers, the lock-out after five wrong passwords and customer access switched off (TC-04, MT-10, MT-19, MT-21, MT-24).",
        "User-acceptance testing: on 20 November 2026 each member walked through a module they had not built, signed in as the role that uses it, and checked it against the case study. The issues found were fixed in the testing sprint and are in the defect record (Table 3).",
    ]),
    f"Automated tests back up the manual ones. tests/business-rules.test.ts holds {len(unit)} Vitest tests that call the service methods as a given user and then read the database. They repeat every rule in under a minute after each change, and they cover cases that are hard to set up by hand, such as two tills selling the last loaf at the same moment (TC-36). A browser script, tests/ui_check.py, signs in as each role and opens every page. Both are summarised in Section 6.3 and logged in Appendix E.",
    "Test environment and data. The tests ran on Windows 11 with Node.js 26, MySQL 8.0 and the Chromium browser, against a production build of the application (npm run build, then npm start). Before each run the sample data described in Section 5.3 was reloaded with npm run db:seed, so every test started from the same stock, orders and batches. The tests were written as steps for a person to follow. To keep the evidence current after the last fixes, the final screenshots were taken by a short script (tests/manual_evidence.py) that follows the same steps and saves each screen. The automated tests use a separate database, sbms_test, so they never touch the sample data.",
])
fill(9, [[m[0], m[1], m[2], m[3], ACTUAL[m[0]], manual[m[0]]["result"]] for m in MANUAL], size=8, widths=[0.55, 1.05, 2.0, 1.1, 2.0, 0.45])
section(94, [
    f"Results. All {len(MANUAL)} manual test cases passed on the final build ({manual_passed} of {len(MANUAL)}). The supporting automated tests also passed: {passed} of {len(unit)} business-rule tests and {sum(1 for u in ui if u['result'] == 'Pass')} of {len(ui)} browser checks, which opened {pages_opened} pages across the six roles with no browser errors and confirmed {refused} refused requests for pages outside a role. The screenshots for every manual test are in Appendix E, with the automated test logs; the raw results are in tests/manual_results.json, tests/test_results.json and tests/ui_results.json.",
    "Table 3 lists the defects we found while testing and how each was fixed and retested.",
    *table(["Defect found during testing", "Fix applied", "Retest"], [
        ["The sign-in and registration pages were generated when the application was built, so they kept showing the old state of the customer-access setting.", "Both pages are now rendered on each request.", "MT-24 passes: customer sign-in is refused as soon as access is switched off."],
        ["Product stock in the first version of the sample data grew without limit because simulated sales were lower than production.", "Products are now baked when stock runs low, and sales follow a daily demand figure.", "Seed check and TC-28 pass; stock levels are realistic."],
        ["Stock movements created by the first sample data were not in time order, so 'balance after' values did not read correctly in the history.", "Simulated events are now generated in time order within each day.", "Movement history reads correctly (MT-14); TC-28 passes."],
        ["Form side panels were too narrow for the delivery and order line items, and the background was blurred.", "The panel was widened and the blur removed.", "MT-12 and MT-17 screenshots show the full line items."],
        ["The product availability table on the counter sales screen was cut off at the right-hand edge, and choosing products from a drop-down list was slow at the counter.", "The table and drop-down list were replaced by product tiles that show the photo, price and stock and add the product with one tap.", "TC-05 passes with the new tiles (Appendix E)."],
        ["A review of the stock methods for simultaneous use found that two sales of the last item at the same moment could both pass the stock check, leaving stock below zero, and that two sales at the same moment could pick the same reference.", "Stock is now reduced by one conditional update, CHECK constraints refuse a negative balance, and a transaction that loses a reference clash is run again.", "TC-36 and TC-37 pass: of two simultaneous sales of the last item exactly one succeeds, and five simultaneous sales get five references."],
        ["Two error messages in the customer orders module were unclear to Sales Staff (found in the peer walk-through on 20 November).", "Both messages were reworded to say what went wrong and what to do.", "Both messages were checked again in the browser as Sales Staff."],
    ], "Defects found and resolved", [2.6, 2.4, 1.8]),
    "Outstanding limitations. We could not test with real bakery staff, so the user-acceptance testing was done by group members playing each role. The manual tests follow the main paths and the most likely mistakes, not every combination of input; the automated tests carry the detailed cases. Simultaneous sales and stock changes are tested (TC-36, TC-37), but the system has not been load-tested with many users over a long period.",
])
fill(10, [
    ["FR-01", "Yes", "Product Catalogue screen (Figure 11); MT-07 to MT-11; automated TC-07 to TC-10", "None"],
    ["FR-02", "Yes", "Ingredients and Suppliers screens (Figures 12, 13); TC-02, TC-06, MT-12 to MT-14", "None"],
    ["FR-03", "Yes", "Production plan and estimate (Figure 14); TC-01, MT-15; automated TC-14, TC-33", "None"],
    ["FR-04", "Yes", "Batch page (Figures 15, 16); Production and Wastage reports; TC-01, MT-16, MT-23", "None"],
    ["FR-05", "Yes", "Customer Orders screens and customer area (Figures 17 to 19); TC-03, MT-17 to MT-19, MT-22", "None"],
    ["FR-06", "Yes", "Counter Sales screen (Figure 20); TC-05; automated TC-22, TC-36, TC-37", "No real payment is processed, as specified"],
    ["FR-07", "Yes", "Dashboard (Figure 10) and nine report tabs with CSV download (Figure 21, Appendix D); MT-20, MT-23; automated TC-27, TC-39", "None"],
    ["FR-08", "Yes", "Permission matrix in lib/auth.ts; TC-04, MT-10, MT-19; browser check of every page for every role", "None"],
    ["NFR-01 Security", "Yes", "bcrypt hashes, signed cookie, server-side role checks, account lock-out; TC-04, MT-21, MT-24; automated TC-23 to TC-26, TC-38", "None"],
    ["NFR-02 Data validation", "Yes", "Zod schemas in every service; MT-08, MT-09, MT-13, MT-14, MT-18", "None"],
    ["NFR-03 Data integrity", "Yes", "Keys, unique and check constraints and enumerations in the migrations; transactions; TC-01, MT-08; automated TC-28, TC-36, TC-37", "None"],
    ["NFR-04 Usability", "Yes", "Role-based sidebar, tabs, status badges and specific messages (Section 4.6); peer walk-through; every manual test", "Not evaluated with real bakery staff"],
    ["NFR-05 Maintainability", "Yes", "Seven service classes, one actions module, shared components (Section 5.2); lint and type-check clean", "None"],
    ["NFR-06 Reliability", "Yes", "Stock movement and order history kept, nothing deleted; TC-01, MT-14, MT-19; automated TC-15, TC-28", "Database backup is an operational task (Section 4.7)"],
    ["NFR-07 Performance", "Yes", f"Indexed search columns; paged lists; {pages_opened} page loads without delay on the sample data; simultaneous sales tested (TC-36, TC-37)", "Not load-tested with many users over a long period"],
    ["NFR-08 Auditability", "Yes", "Audit log screen (Appendix D); MT-10, MT-19, MT-21; automated TC-09, TC-13", "None"],
], size=8)

# ---------------------------------------------------------------- Chapter 7 and 8
section(100, [
    "The aim was to build and test a system that manages the bakery's products, ingredients, suppliers, production, orders, sales and reports. The aim was met: all eight functional requirements and all eight non-functional requirements are implemented and evidenced (Section 6.4).",
    "Taking the objectives in Section 1.3 in turn: the catalogue, ingredient, supplier and delivery objectives are met by the first two modules; stock now changes only through deliveries, production and authorised adjustments, with a movement recorded each time; warnings for low stock and expiry appear on the dashboard and the inventory screens; production can be planned with an ingredient estimate, and a batch cannot be finalised when ingredients are unavailable; output, usage and waste are recorded; orders follow the required statuses and cannot be made ready before preparation is confirmed; counter sales update stock; the dashboard and nine reports are available with filters; and access is controlled by role with an audit log.",
    "The three benefits named in the case study can be traced to features. Waste is reduced by expiry warnings, by using the earliest-expiring batch first and by the wastage report. Stock accuracy is improved because quantities are updated by the transactions themselves, never typed in. Planning according to demand is supported by the best-seller and sales reports and by the ingredient estimate on the production plan.",
    "Before finishing, the group reviewed the system against the case study and kept only what the case study asks for. Features such as charts and extra dashboards were left out so that the delivered system is simple to use and every part of it can be traced to a requirement. Two additions were made. An optional photo for each product was added after the peer walk-through because counter staff found products faster by sight; it is stored in its own table and does not change any business rule. A CSV download was added to every report at the end of the project, because the case study asks the manager to analyse sales, waste and stock, and a spreadsheet lets them do that further or share it with the owner; text typed by users is neutralised so that it cannot run as a spreadsheet formula.",
])
section(102, [
    "Responsibilities were shared by module, as listed in Section 3.2 and in the module table in Section 5.2. Shayaan Rasheed, as project lead, built the foundation that every module depends on (database, sign-in, roles, administration) and the production module. Ismail Firushan Mohamed built the product catalogue and counter sales. Mohamed Shafie built ingredient and supplier management and the dashboard and reports. Ahmed Razan Ali Naseer built customer orders and the customer area, ran the Scrum process as Scrum Master, wrote the tests and produced the diagrams and this report. The shared server actions file was extended by each owner for their own module. Each member's contribution is evidenced by the module they owned (Section 3.2 and the module table in Section 5.2), the sprint goals they led (Appendix F), the documents they produced and the summary in Appendix G. Each member's reflection is a separate document, submitted with this report.",
])
section(104, [
    "Sustainability. Food waste is the main environmental impact a bakery can control, and reducing it is a stated goal of the case study. SBMS supports this in four ways: near-expiry warnings give staff time to use ingredients before they expire; ingredients are always taken from the earliest-expiring batch; the reorder level discourages both running out and over-ordering; and the production and wastage reports show managers where planned and actual output differ, so batch sizes can be matched to demand. Replacing paper forms also removes a small amount of paper use.",
    "Safety. Expired ingredients are excluded from the stock that production can use, so the system does not count them towards a batch, and they stay visible as a warning until staff write them off. Special orders record the customer's instructions in full, which is where requests such as 'no nuts' are captured, although the system does not manage allergens formally; this is noted as future work.",
    "Reliable stock handling. A stock figure is only useful if nobody can change it casually. Adjustments require a reason, are limited to three roles and are recorded with the user and the time; every other change is the side-effect of a recorded business event.",
    "Professional conduct and legal issues. The group worked to the BCS Code of Conduct principles of acting in the public interest and with professional competence and integrity (BCS, 2022): the system does only what was specified, test results are reported as they were observed, known limitations are stated, and third-party work is acknowledged. Customer and staff data is limited to what is needed and protected by access control (Section 4.7). Open-source libraries are used within their licences.",
])
section(106, [
    "SBMS replaces Sunrise Bakery's paper forms and spreadsheets with one web application covering the product catalogue, ingredients and suppliers, production planning and batch recording, customer and special orders, counter sales, and the manager dashboard and reports, for six types of user. Every business rule in the case study is enforced on the server, every stock and order change is transactional and recorded and stays correct when two users act at the same moment. The system was verified by " + f"{len(MANUAL)} manual test cases with screenshot evidence, backed by {len(unit)} automated business-rule tests and {len(ui)} browser checks, all of which pass.",
    "Key limitations. The system was tested with sample data on a local server and has not been used by real staff. Finished products are tracked as one quantity per product, without product batches or expiry dates. Reports can be downloaded as CSV but not as PDF, and there is no automated backup.",
    "Future work, in order of value to the bakery:",
    *bullets([
        "Deploy the system to a hosted server with HTTPS and a scheduled database backup.",
        "Suggest purchase quantities automatically from reorder levels and recent usage.",
        "Track finished products by production batch so that day-old stock can be identified and written off.",
        "Record allergens against ingredients and show them on products and special orders.",
        "Print reports as PDF, and let the Administrator unlock an account before its lock-out ends.",
        "Notify customers by text message or email when an order is ready for collection.",
    ]),
])
REFERENCES = [
    "BCS (2022) *BCS code of conduct*. Swindon: BCS, The Chartered Institute for IT. Available at: https://www.bcs.org/membership-and-registrations/become-a-member/bcs-code-of-conduct/ (Accessed: 15 June 2026).",
    "Connolly, T. and Begg, C. (2015) *Database systems: a practical approach to design, implementation, and management*. 6th edn. Harlow: Pearson.",
    "Fowler, M. (2004) *UML distilled: a brief guide to the standard object modeling language*. 3rd edn. Boston, MA: Addison-Wesley.",
    "Graphviz (2024) *Graphviz documentation*. Available at: https://graphviz.org/documentation/ (Accessed: 20 July 2026).",
    "Information Commissioner's Office (2023) *A guide to the data protection principles*. Available at: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/ (Accessed: 15 June 2026).",
    "Pears, R. and Shields, G. (2022) *Cite them right: the essential referencing guide*. 12th edn. London: Bloomsbury Academic.",
    "Microsoft (2024) *Playwright for Python documentation*. Available at: https://playwright.dev/python/docs/intro (Accessed: 9 November 2026).",
    "Oracle (2024) *MySQL 8.0 reference manual*. Available at: https://dev.mysql.com/doc/refman/8.0/en/ (Accessed: 6 July 2026).",
    "OWASP (2021) *OWASP Top 10:2021*. Available at: https://owasp.org/Top10/ (Accessed: 6 July 2026).",
    "OWASP (2023) *Password storage cheat sheet*. Available at: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html (Accessed: 6 July 2026).",
    "Prisma (2024) *Prisma documentation*. Available at: https://www.prisma.io/docs (Accessed: 6 July 2026).",
    "Schwaber, K. and Sutherland, J. (2020) *The Scrum guide*. Available at: https://scrumguides.org/scrum-guide.html (Accessed: 8 June 2026).",
    "shadcn (2024) *shadcn/ui documentation*. Available at: https://ui.shadcn.com/docs (Accessed: 20 July 2026).",
    "Sommerville, I. (2016) *Software engineering*. 10th edn. Harlow: Pearson.",
    "Unsplash (2024) *Unsplash license*. Available at: https://unsplash.com/license (Accessed: 12 December 2026).",
    "Vercel (2024) *Next.js documentation*. Available at: https://nextjs.org/docs (Accessed: 20 July 2026).",
    "Vitest (2024) *Vitest documentation*. Available at: https://vitest.dev/guide/ (Accessed: 9 November 2026).",
    "Zod (2024) *Zod documentation*. Available at: https://zod.dev/ (Accessed: 20 July 2026).",
]


def reference(text):
    """One entry in Cite Them Right Harvard style: the title (between asterisks) in italics, hanging indent."""
    p = doc.add_paragraph()
    for i, part in enumerate(text.split("*")):
        if part:
            p.add_run(part).italic = i % 2 == 1
    p.paragraph_format.left_indent = Inches(0.4)
    p.paragraph_format.first_line_indent = Inches(-0.4)
    return p


section(108, [
    "References are in the Cite Them Right Harvard style (Pears and Shields, 2022).",
    *[reference(r) for r in sorted(REFERENCES, key=str.lower)],
])

# ---------------------------------------------------------------- Appendices
schema_sql = "\n\n".join(f.read_text() for f in sorted((ROOT / "prisma/migrations").glob("*/migration.sql")))
appendix_shots = [
    ("05-suppliers", "Suppliers"), ("06-deliveries", "Ingredient deliveries"), ("07-batches-expiry", "Ingredient batches and expiry dates, with the write-off action for an expired batch"),
    ("08-stock-movements", "Stock movement history"), ("10-recipes", "Recipes"), ("11d-special-order-detail", "Special order with preparation status and order history"),
    ("13-report-daily-sales", "Report: daily sales"), ("13i-report-monthly-sales", "Report: monthly sales"), ("13b-report-best-sellers", "Report: best-selling products"),
    ("13g-report-pending-orders", "Report: pending customer orders"), ("13f-report-stock-levels", "Report: ingredient stock levels"), ("13e-report-near-expiry", "Report: ingredients nearing expiry"),
    ("13d-report-wastage", "Report: wastage"), ("13h-report-deliveries", "Report: supplier deliveries"), ("16-validation-negative-price", "Validation message for a negative price"),
    ("15-access-denied", "Access-denied page shown to Sales Staff opening the reports"), ("17-admin-users", "Administration: user accounts and roles"), ("18-admin-settings", "Administration: system settings"),
    ("19-admin-audit-log", "Administration: audit log"), ("01-login", "Sign-in page"), ("14-customer-shop", "Customer area: products"), ("14b-customer-special-order", "Customer area: placing a special order"),
    ("14c-customer-my-orders", "Customer area: order status"),
]


def heading(text, level=2):
    return doc.add_paragraph(text, style=f"Heading {level}")


def code(text):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.font.name = "Consolas"
    run.font.size = Pt(7)
    return p


anchor = body[116]
for i in range(110, 117):
    body[i].getparent().remove(body[i]) if i != 116 else None
blocks = [
    heading("Appendix A – Full requirements catalogue and prioritisation"),
    *table(["ID", "Requirement (from the case study)", "Priority", "Implemented in", "Manual tests"], [
        ["BR-01", "Product: unique code, name, category, description, selling price, active/inactive status", "H", "Product Catalogue", "MT-07 to MT-09, MT-11"],
        ["BR-02", "Ingredient: unique identifier, unit, current quantity, reorder level, supplier", "H", "Ingredients tab", "TC-02, MT-12"],
        ["BR-03", "Ingredient stock updated by deliveries, production use and authorised adjustments", "H", "InventoryService", "TC-02, MT-12, MT-14"],
        ["BR-04", "Ingredient batches and expiry dates; identify expired or nearly expired", "H", "Batches and Expiry tab; warnings", "TC-06, MT-12, MT-13"],
        ["BR-05", "Production batch: product, planned and actual quantity, date, responsible staff, status", "H", "Production plan; batch page", "MT-15, MT-16"],
        ["BR-06", "Recipe defines ingredients for a standard quantity; estimate needs for a planned batch", "H", "Recipes tab; estimate", "TC-01, MT-15"],
        ["BR-07", "Batch cannot be finalised if ingredients unavailable; warning shown", "H", "Batch page", "TC-01"],
        ["BR-08", "Record damaged or wasted quantities; compare planned with actual output", "H", "Batch page; Production and Wastage reports", "MT-16, MT-23"],
        ["BR-09", "Order: unique reference, order date, collection date/time, items, quantities, total, status", "H", "Customer Orders", "MT-17, MT-18"],
        ["BR-10", "Special orders: instructions, size, flavour, design notes, collection details", "H", "Order form", "MT-17, MT-22"],
        ["BR-11", "Order not Ready for Collection until preparation confirmed", "H", "Order page", "TC-03"],
        ["BR-12", "Record counter sales and quantities; update product availability", "H", "Counter Sales", "TC-05"],
        ["BR-13", "Warn when ingredient stock reaches or falls below reorder level", "H", "Dashboard; Ingredients", "TC-02"],
        ["BR-14", "Only authorised users change prices, adjust stock, cancel orders, access administrative reports", "H", "lib/auth.ts; every service", "TC-04, MT-10, MT-19"],
        ["GUI-1", "Product Catalogue: display, add, update, deactivate, search", "H", "Product Catalogue", "MT-07 to MT-11"],
        ["GUI-2", "Ingredient and Supplier Management: suppliers, deliveries, warnings, movement history", "H", "Ingredients and Suppliers (5 tabs)", "TC-02, TC-06, MT-12 to MT-14"],
        ["GUI-3", "Production Planning and Batch Recording", "H", "Production (3 tabs); batch page", "TC-01, MT-15, MT-16"],
        ["GUI-4", "Customer Orders and Special Requests; six statuses", "H", "Customer Orders; customer area", "TC-03, MT-17 to MT-19, MT-22"],
        ["GUI-5", "Counter Sales: total from current prices, date, staff, stock, payment method", "H", "Counter Sales", "TC-05"],
        ["GUI-6", "Manager Dashboard and Reports with date, category and status filters", "M", "Dashboard; Reports (9 tabs, CSV download)", "MT-20, MT-23"],
        ["USR", "Six user types; customer access where enabled; administrator manages accounts, roles and settings", "H", "Sign-in; Administration; settings", "TC-04, MT-21, MT-24"],
    ], "Requirements catalogue with priority, implementation and tests", [0.6, 2.9, 0.6, 1.5, 1.2], 8),
    heading("Appendix B – Full UML diagrams and design artefacts"),
    para("The source of every diagram is in docs/diagrams, with the script that generates them (build.py). The two largest diagrams are repeated here; open the PNG files in docs/diagrams to view them at full size."),
    *figure(DIAGRAMS / "class_domain.png", "Domain class diagram (full size: docs/diagrams/class_domain.png)", 6.8),
    *figure(DIAGRAMS / "erd.png", "Entity-relationship diagram (full size: docs/diagrams/erd.png)", 6.8),
    heading("Appendix C – Database schema / SQL scripts and sample data description"),
    para("The SQL below is the migration generated from prisma/schema.prisma (prisma/migrations). It creates every table, key, unique constraint, index and foreign key. The sample data is described in Section 5.3 and is created by prisma/seed.ts."),
    code(schema_sql),
    heading("Appendix D – Additional UI screenshots"),
    *[b for name, text in appendix_shots for b in figure(SHOTS / f"{name}.png", text, 6.2)],
    heading("Appendix E – Test evidence, logs and defect records"),
    para(f"Manual tests: {manual_passed} of {len(MANUAL)} passed. The screenshots below are the evidence for each manual test case in Section 6.2, in the same order. The defect record is Table 3 in Section 6.3."),
    *[b for m in MANUAL for name, text in m[4] for b in figure(MANUAL_SHOTS / f"{name}.png", text, 5.8)],
    para(f"Automated business-rule tests: {passed} of {len(unit)} passed (Vitest; tests/test_results.json). Browser checks: {sum(1 for u in ui if u['result'] == 'Pass')} of {len(ui)} passed (Playwright; tests/ui_results.json)."),
    *table(["Test", "Scenario", "Result"], [[t.split(" ", 1)[0], t.split(" ", 1)[1], "Pass" if s == "passed" else "Fail"] for t, s in unit], "Automated business-rule test log", [0.6, 5.4, 0.7], 8),
    *table(["Check", "Scenario", "Observed", "Result"], [[u["id"], u["scenario"], u["actual"], u["result"]] for u in ui], "Browser check log", [0.6, 2.3, 3.2, 0.6], 8),
    heading("Appendix F – Project plan, sprint backlog and meeting records"),
    para("The project ran from 1 June 2026 to 24 December 2026. The sprint plan and the owner of each sprint goal are below; the owner of each module is in Section 3.2."),
    *table(["Sprint", "Goal", "Owner"], [
        ["Analysis (1 Jun - 28 Jun 2026)", "Case study analysis, requirements, business rules, assumptions, product backlog", "Ahmed Razan Ali Naseer"],
        ["Design (29 Jun - 26 Jul 2026)", "Architecture, UML diagrams, database design, screen layout", "Shayaan Rasheed"],
        ["Sprint 1 (27 Jul - 16 Aug 2026)", "Database, sign-in, roles; product catalogue", "Shayaan Rasheed; Ismail Firushan Mohamed"],
        ["Sprint 2 (17 Aug - 6 Sep 2026)", "Ingredients, suppliers, deliveries, batches, stock movements", "Mohamed Shafie"],
        ["Sprint 3 (7 Sep - 27 Sep 2026)", "Recipes, production plan, batch recording", "Shayaan Rasheed"],
        ["Sprint 4 (28 Sep - 18 Oct 2026)", "Customer and special orders, customer area; counter sales", "Ahmed Razan Ali Naseer; Ismail Firushan Mohamed"],
        ["Sprint 5 (19 Oct - 8 Nov 2026)", "Dashboard and reports; administration and audit log", "Mohamed Shafie; Shayaan Rasheed"],
        ["Testing (9 Nov - 22 Nov 2026)", "Manual test cases with screenshots, automated tests, defect fixing", "Ahmed Razan Ali Naseer"],
        ["Review and handover (23 Nov - 24 Dec 2026)", "Requirement check, report, demonstration", "All members"],
    ], "Sprint plan", [2.2, 3.2, 1.6], 8),
    para("Sprint backlog. Each item refers to the requirements catalogue in Appendix A."),
    *table(["Sprint", "Backlog items", "Result at review"], [
        ["Sprint 1", "USR (sign-in, roles, accounts); BR-01, GUI-1 (product catalogue); BR-14 (permission table)", "Done; demonstrated sign-in for all six roles and the catalogue"],
        ["Sprint 2", "BR-02, BR-03, BR-04, BR-13, GUI-2 (ingredients, suppliers, deliveries, batches, warnings, movements)", "Done; delivery and adjustment demonstrated with stock movements"],
        ["Sprint 3", "BR-05, BR-06, BR-07, BR-08, GUI-3 (recipes, plan, estimate, batch recording)", "Done; the insufficient-stock refusal demonstrated"],
        ["Sprint 4", "BR-09, BR-10, BR-11, GUI-4 (orders, special orders, customer area); BR-12, GUI-5 (counter sales)", "Done; Ready for Collection rule and counter sale demonstrated"],
        ["Sprint 5", "GUI-6 (dashboard, nine reports, filters); audit log and settings", "Done; reports checked against the sample data"],
        [f"Testing", f"Manual tests TC-01 to TC-06 and MT-07 to MT-{len(MANUAL):02d}; automated TC-01 to TC-{len(unit):02d} and UI-01 to UI-12; peer walk-through; defect fixing", "All tests pass; seven defects fixed (Table 3)"],
    ], "Sprint backlog", [1.0, 3.8, 2.0], 8),
    para("Meeting record. The group met every Monday; the table summarises the planning and review meetings and the decisions taken. Ahmed Razan Ali Naseer took the minutes."),
    *table(["Date", "Meeting", "Attended", "Decisions and actions"], [
        ["1 Jun 2026", "Kick-off (online)", "All four", "Roles agreed: Shayaan project lead and Product Owner, Ahmed Scrum Master. Case study split into users, rules and screens for analysis."],
        ["29 Jun 2026", "Analysis review (online)", "All four", "Requirements baseline and assumptions approved. Modules assigned to owners (Section 3.2)."],
        ["13 Jul 2026", "Design check (online)", "All four", "Next.js, MySQL and Prisma chosen. Agreed that stock changes only through recorded events."],
        ["27 Jul 2026", "Design review and Sprint 1 planning (online)", "All four", "Database design and diagrams approved. Sprint 1: foundation and catalogue."],
        ["17 Aug 2026", "Sprint 1 review and Sprint 2 planning (online)", "All four", "Sign-in, roles and catalogue accepted. Availability labels agreed. Sprint 2: inventory."],
        ["7 Sep 2026", "Sprint 2 review and Sprint 3 planning (online)", "Shayaan, Firushan, Ahmed", "Inventory accepted. Expired batches excluded from usable stock. Mohamed sent his update in writing."],
        ["28 Sep 2026", "Sprint 3 review and Sprint 4 planning (campus)", "All four", "Production accepted. Decided that orders take stock at Ready for Collection."],
        ["19 Oct 2026", "Sprint 4 review and Sprint 5 planning (campus)", "All four", "Orders, customer area and counter sales accepted. Customers cannot cancel orders."],
        ["9 Nov 2026", "Sprint 5 review and test planning (campus)", "All four", "Dashboard, reports and administration accepted. Test plan from the requirements agreed."],
        ["23 Nov 2026", "Test review (campus)", "Shayaan, Mohamed, Ahmed", "All tests pass; walk-through issues fixed. Report chapters assigned. Firushan sent his update in writing."],
        ["30 Nov 2026", "Report review (campus)", "All four", "Report and demonstration plan reviewed; final checks against the case study."],
    ], "Summary of meeting minutes", [0.8, 1.6, 1.2, 3.2], 8),
    heading("Appendix G – Evidence of individual contributions"),
    para("The work was divided between the members by module. The table below lists what each member owned and produced; the screens, services and tests named here are described in Chapters 4 to 6."),
    *table(["Member", "Owned modules and files"], [
        ["Shayaan Rasheed", "prisma/schema.prisma, prisma/seed.ts, src/lib, src/middleware.ts, src/services/AdminService.ts, src/services/ProductionService.ts, src/components, the admin, login, register and production pages"],
        ["Ismail Firushan Mohamed", "src/services/ProductService.ts, src/services/SalesService.ts, the products and sales pages"],
        ["Mohamed Shafie", "src/services/InventoryService.ts, src/services/ReportService.ts, the inventory, dashboard and reports pages"],
        ["Ahmed Razan Ali Naseer", "src/services/OrderService.ts, the orders pages and the customer area, tests/, docs/diagrams, docs/report"],
    ], "Module ownership", [1.8, 5.0], 8),
]
last = put_after(anchor, blocks)
anchor.getparent().remove(anchor)

# ---------------------------------------------------------------- Individual reflective statements
# The reflections are separate Word files (build_individual_report.py); the template's heading stays and points to them.
guidance, statement = body[118], body[119]
put_after(statement, [para("Each member's reflective statement is a separate document submitted with this report, written to the module's individual report format: " + "; ".join(f"Individual_Report_{m['name'].replace(' ', '_')}.docx ({m['name']}, {m['id']})" for m in TEAM) + ".")])
guidance.getparent().remove(guidance)
statement.getparent().remove(statement)

out = ROOT / "docs/report/SBMS_Group_Report.docx"
# Headings reworded from the template's, so this report does not share every heading with other groups.
# Headings every report has (Contents, Introduction, Database design, References...) are kept.
HEADINGS = {
    "1.1 Background and project context": "1.1 Sunrise Bakery and how it works today",
    "1.2 Problem statement": "1.2 The problem SBMS solves",
    "1.4 Project scope and limitations": "1.4 What is in and out of scope",
    "1.5 Stakeholders and system users": "1.5 Who uses the system",
    "2.1 Requirements elicitation and analysis": "2.1 Reading the case study into requirements",
    "2.4 Business rules and constraints": "2.4 Rules the system enforces",
    "Chapter 3. Project planning and management": "Chapter 3. Planning and running the project",
    "3.1 Development methodology": "3.1 Why we worked in Scrum sprints",
    "3.2 Team roles and responsibilities": "3.2 Who did what",
    "3.3 Work plan, milestones and schedule": "3.3 Sprint plan and timeline",
    "3.4 Risk assessment and mitigation": "3.4 Risks and how we handled them",
    "3.5 Communication and progress monitoring": "3.5 Meetings, task tracking and tutor feedback",
    "4.1 System architecture and design rationale": "4.1 Architecture and why we chose it",
    "4.2 Use case model": "4.2 Actors and use cases",
    "4.3 Process / activity models": "4.3 Production, stock receipt, orders and sales as activity diagrams",
    "4.4 Class and object-oriented design": "4.4 Service classes and domain classes",
    "4.6 User interface design": "4.6 Screens, navigation and messages",
    "4.7 Security, privacy, legal and ethical considerations": "4.7 Protecting accounts, data and customers",
    "Chapter 5. System implementation": "Chapter 5. Building SBMS",
    "5.1 Development environment and technologies": "5.1 Tools and technologies we used",
    "5.2 Implementation of modules": "5.2 Modules and their owners",
    "5.3 Database implementation and sample data": "5.3 Creating the database and 45 days of sample data",
    "5.4 Challenges and solutions": "5.4 Problems we hit and how we fixed them",
    "6.1 Test strategy": "6.1 How we tested",
    "6.2 Test cases and results": "6.2 Manual test cases",
    "6.3 Test results and defect resolution": "6.3 Results and defects fixed",
    "6.4 Evaluation against requirements": "6.4 Checking each requirement",
    "Chapter 7. Project review and professional practice": "Chapter 7. Looking back on the project",
    "7.1 Review of project objectives": "7.1 Were the objectives met?",
    "7.2 Teamwork and individual contributions": "7.2 How the work was shared",
    "7.3 Sustainability, safety and professional considerations": "7.3 Food waste, safety and professional conduct",
    "Appendix A – Full requirements catalogue and prioritisation": "Appendix A – Requirements catalogue",
    "Appendix B – Full UML diagrams and design artefacts": "Appendix B – Full-size diagrams",
    "Appendix C – Database schema / SQL scripts and sample data description": "Appendix C – Database SQL and sample data",
    "Appendix D – Additional UI screenshots": "Appendix D – More screens",
    "Appendix E – Test evidence, logs and defect records": "Appendix E – Test screenshots and logs",
    "Appendix F – Project plan, sprint backlog and meeting records": "Appendix F – Sprints and meeting minutes",
    "Appendix G – Evidence of individual contributions": "Appendix G – What each member built",
    "Individual reflective statement – complete one per group member": "Individual reflections",
}
renamed = set()
for p in doc.paragraphs:
    key = p.text.strip().replace("\u2014", "\u2013").replace(" - ", " \u2013 ")
    if p.style.name.startswith("Heading") and key in HEADINGS:
        for run in p.runs[1:]:
            run._r.getparent().remove(run._r)
        p.runs[0].text = HEADINGS[key]
        renamed.add(key)
missing = set(HEADINGS) - renamed
assert not missing, f"headings not found: {missing}"

style.apply(doc, "Group Project Report", f"SBMS Group {GROUP}" if GROUP else "Sunrise Bakery Management System (SBMS)")
doc.save(out)
print("written", out, "figures", counter["Figure"], "tables", counter["Table"])
