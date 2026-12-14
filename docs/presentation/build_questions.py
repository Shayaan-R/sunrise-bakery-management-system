"""Builds the tough questions paper: examiner-style questions with model answers, evidence and an owner.

Usage: python docs/presentation/build_questions.py
Writes docs/presentation/SBMS_Tough_Questions.docx. Test counts are read from tests/test_results.json and
tests/ui_results.json, so the paper always quotes the same numbers as the slides.
"""
import json
import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
rules = json.loads((ROOT / "tests/test_results.json").read_text())
UNIT = [(a["title"], a["status"]) for f in rules["testResults"] for a in f["assertionResults"]]
UI = json.loads((ROOT / "tests/ui_results.json").read_text())
UI_BY_ID = {u["id"]: u["actual"] for u in UI}
N_UNIT, N_UI = len(UNIT), len(UI)
PAGES = int(re.match(r"(\d+)", UI_BY_ID["UI-04"]).group(1))
REFUSED = int(re.match(r"(\d+)", UI_BY_ID["UI-05"]).group(1))
N_TABLES = len(re.findall(r"^model ", (ROOT / "prisma/schema.prisma").read_text(), re.M))

PANDAN, INK, SAGE = RGBColor(0x1E, 0x6B, 0x52), RGBColor(0x17, 0x21, 0x1C), RGBColor(0x5D, 0x6B, 0x64)
S, F, M, A = "Shayaan Rasheed", "Ismail Firushan Mohamed", "Mohamed Shafie", "Ahmed Razan Ali Naseer"

# Each question: (topic, star, question, answer, evidence, owner, difficulty)
Q = [
    # ------------------------------------------------ Requirements and scope
    ("Requirements and scope", True,
     "Which parts of the case study did you not build, and how do you justify leaving them out?",
     "We built all six screens and every business rule the case study lists. What we left out is what the case study does not ask for: no payment gateway (it says so explicitly; we only record cash, card or bank transfer), no report export, no notifications, no delivery tracking and a single bakery site. Customers cannot cancel their own orders, because the case study limits cancelling to authorised users. The trade-off is a smaller system where every feature traces to a requirement, at the cost of some things a real bakery would eventually want.",
     "Group report Section 1.4 (scope) and Section 6.4 (requirement-by-requirement check); docs/PROJECT_SUMMARY.md section 5", A, "Medium"),
    ("Requirements and scope", False,
     "Your only source of requirements was a written case study. How do you know you understood the client correctly?",
     "We can't know for certain, and that is a real weakness: there was no client to interview. We reduced the risk by reading the case study line by line, sorting every sentence into users, functional requirements, business rules and non-functional requirements, and rewording each as a testable statement. Where the text was ambiguous we wrote the decision down as an assumption, for example what 'preparation confirmed' means. Those assumptions are the first things we would check with a real client.",
     "Group report Section 2.1 (elicitation and the five assumptions)", A, "Medium"),
    ("Requirements and scope", True,
     "The case study asks staff to 'plan production according to demand'. How does your system actually do that?",
     "The Daily Plan shows the open customer orders due on the plan date against product stock now and the batches still to be made, and flags any product that is not covered. The best-seller and sales reports show what usually sells. But the plan itself is still made by the manager: the system does not forecast demand or suggest batch sizes. We chose to support the manager's decision rather than automate it, and automatic suggestions are listed as future work.",
     "src/services/ProductionService.ts demandForDate(); test TC-33; docs/PROJECT_SUMMARY.md section 5", S, "Hard"),
    ("Requirements and scope", False,
     f"The case study suggests seventeen tables but you have {N_TABLES}. Isn't that scope creep?",
     "Two of the extra tables come straight from the requirements: audit_logs for the auditability requirement, and system_settings for the Administrator's settings, such as switching customer access on and off. The third, product_images, holds an optional product photo. That one is a genuine addition: it was added because counter staff found products faster by sight. It sits in its own table so it changes no business rule and product lists never load image bytes.",
     "prisma/schema.prisma; group report Section 4.5 and Chapter 7; docs/PROJECT_SUMMARY.md section 5", S, "Medium"),

    # ------------------------------------------------ Design and UML
    ("Design and UML", False,
     "Your service classes only have static methods. Is that really object-oriented design?",
     "It is a deliberate, simpler style of object orientation. The services are stateless because each web request is independent and all state lives in the database, so there is nothing to keep in an instance. Behaviour is grouped by business area, one class each, and the domain classes that carry the data are generated by Prisma from the schema. The trade-off is that we don't have a rich domain model with behaviour on the entities, which a larger system might want.",
     "docs/diagrams/class_services.png and class_domain.png; group report Section 4.4", S, "Hard"),
    ("Design and UML", False,
     "Were your UML diagrams drawn before you wrote the code, or after?",
     "The final diagrams are generated by a script from the real schema and service files, so they always match the code. That is the honest answer: they document what was built rather than being a separate design artefact that could drift. The script is kept beside the diagrams so anyone can regenerate them. The trade-off is that the diagrams show the final design, not how it changed during the sprints.",
     "docs/diagrams/build.py", A, "Medium"),
    ("Design and UML", False,
     "Explain the include relationships on your use case diagram.",
     "'Check stock against recipe' is included by both 'Plan production' and 'Record batch', because the same estimate warns the manager when planning and stops production staff finalising a batch. 'Sign in' is included by every other use case; we drew it once to keep the diagram readable. The Administrator can also do everything the Bakery Manager can.",
     "docs/diagrams/usecase.png; group report Section 4.2", A, "Medium"),
    ("Design and UML", False,
     "On the order activity diagram, where exactly is 'preparation confirmed' enforced?",
     "Each order item has a prepared flag, which staff tick as they prepare it. OrderService refuses the change to Ready for Collection while any item is not prepared, and shows which items are missing. Because the check is in the service on the server, it applies from every screen. We also added 'mark all prepared', which only works while the order is In Preparation.",
     "src/services/OrderService.ts; order_items.prepared; tests TC-03 and TC-31; browser check UI-08", A, "Medium"),

    # ------------------------------------------------ Architecture and tech
    ("Architecture and tech choices", True,
     "Why put every business rule in service classes, rather than in the database or the user interface?",
     "The user interface can be bypassed, so a rule there is only a convenience. Putting the rules in one service layer on the server means they apply whichever screen is used, and we can test them without a browser. The database still enforces what it is good at: keys, foreign keys, unique codes and enumerations. The trade-off is that someone writing SQL directly to the database would bypass the rules, because we used no triggers or check constraints.",
     "src/services/; group report Section 4.1 (design rationale); docs/diagrams/architecture.png", S, "Hard"),
    ("Architecture and tech choices", False,
     "Why Next.js server actions instead of a separate REST API?",
     "Server actions let the whole system be one TypeScript project, with no separate API to design, document and keep in step with the front end. Pages render on the server, so the browser never talks to the database. The trade-off is that there is no public API, so a future mobile app or till hardware would need one added.",
     "src/app/actions.ts; group report Section 5.1", S, "Medium"),
    ("Architecture and tech choices", False,
     "Why Prisma? Doesn't an ORM hide the SQL that actually runs?",
     "Prisma gives us one schema file that generates both the migration SQL and typed code, and it supports transactions, which every stock change needs. It does hide the generated queries, which can matter for performance tuning. We kept the generated migration SQL in the repository and in Appendix C of the report, so the actual table definitions are visible.",
     "prisma/schema.prisma; prisma/migrations; group report Appendix C", S, "Medium"),
    ("Architecture and tech choices", False,
     "Why a relational database and not NoSQL?",
     "The data is highly related, and the requirements ask for keys, unique constraints and transactions, which a relational database gives directly. A sale, its items and the stock change must succeed or fail together, which is exactly what a database transaction is for. NoSQL would have made those guarantees our job instead of the database's.",
     "Group report Section 4.1 (design rationale)", S, "Medium"),

    # ------------------------------------------------ Database
    ("Database", True,
     "Is your database in third normal form? Show me.",
     "Mostly, with a few deliberate exceptions, and we chose 3NF so each fact is stored once and updates can't leave copies out of step. Repeated data has its own table: categories, suppliers, customers and users. Many-to-many links have their own tables with unique pairs: recipe_ingredients, order_items and sale_items. The exceptions are stored totals and stock figures, kept for speed and as a fixed record, and production_batches keeping product_id as well as recipe_id. Each exception changes only through one service method.",
     "prisma/schema.prisma; docs/diagrams/erd.png; group report Section 4.5 (tables and keys; the report does not discuss normal forms)", S, "Very hard"),
    ("Database", True,
     "products.stock_qty and ingredients.current_qty can be worked out from the stock movements. Why store them, and how do you stop them drifting?",
     "Stock is read on almost every screen, so adding up thousands of movements each time would be slow. We accept the redundancy but make it safe. These figures change in only three methods: consume and addBatch for ingredients, and changeStock for products. Each one writes a movement with the balance afterwards, inside the same transaction. Test TC-28 checks that every balance agrees with its batches and its movement history, and the seed script checks the same before writing.",
     "src/services/InventoryService.ts and ProductService.ts; test TC-28; prisma/seed.ts", M, "Very hard"),
    ("Database", False,
     "production_batches stores both product_id and recipe_id, but the recipe already says which product it is for. Isn't that a transitive dependency?",
     "Yes, strictly speaking it breaks 3NF: product_id depends on recipe_id. We kept it because almost every production query and report filters by product, and recipes are versioned, so joining through the recipe every time adds complexity. The risk of the two disagreeing is controlled because planBatch takes the recipe from the product's active recipe and sets both together. A stricter design would drop product_id and join through recipes.",
     "prisma/schema.prisma (ProductionBatch); src/services/ProductionService.ts planBatch()", S, "Very hard"),
    ("Database", False,
     "Why store unit_price on order and sale lines when the product already has a price?",
     "That isn't redundancy: it is a different fact. The product's price is today's price; the line's unit price is what the customer was charged at the time. Without it, a later price change would rewrite the value of past sales and break the reports.",
     "prisma/schema.prisma (OrderItem, SaleItem); test TC-18", F, "Medium"),
    ("Database", False,
     "A stock movement can point to an ingredient or a product. What stops a row having both, or neither?",
     "Nothing in the database itself: both columns are optional foreign keys and we did not add a check constraint. The rule is kept by the service layer, because movements are written only by consume, addBatch and changeStock, and each sets exactly one. It is a known weak spot; a stricter design would add a check constraint or use two movement tables.",
     "prisma/schema.prisma (StockMovement); src/services/InventoryService.ts; ProductService.changeStock()", M, "Hard"),
    ("Database", False,
     "Why surrogate integer keys instead of using the product code as the primary key?",
     "Business codes can change, and changing a primary key means changing every foreign key that points at it. With a surrogate id the code is just a column with a unique constraint, so it can be shown to users and still be corrected. The same applies to usernames, supplier names and references.",
     "Group report Section 4.5 (primary keys); test TC-08", S, "Medium"),

    # ------------------------------------------------ Security
    ("Security", True,
     "How are passwords stored, and what happens if someone steals the database?",
     "Passwords are stored only as bcrypt hashes with a random salt, at a cost of 10, and must be at least 8 characters. A stolen database would not reveal them directly, and the salt stops pre-computed tables working. Sign-in shows the same message for an unknown username and a wrong password. The weak points are that the demo accounts share a published password, and there is no lock-out after repeated failed attempts.",
     "src/services/AdminService.ts; test TC-23; group report Section 4.7", S, "Medium"),
    ("Security", True,
     "Could a Sales user change a price by sending the request straight to the server, skipping the screen?",
     f"No. Every service method that changes data starts with assertCan, which checks the signed-in user's role against one permission table, so a direct request is refused with 'Access denied'. The sidebar and the page checks are only for convenience; the service check is the one that matters. The browser check confirmed {REFUSED} refused requests for pages outside each role.",
     f"src/lib/auth.ts (PERMISSIONS, assertCan); tests TC-04, TC-09, TC-24, TC-25; browser check UI-05", S, "Hard"),
    ("Security", False,
     "If the administrator deactivates someone, or a user changes their password, are existing sessions ended?",
     "Deactivation is immediate: the user record is read on every request, and an inactive account is refused. A password change is weaker: the session is a signed token that stays valid until it expires after eight hours, so a session opened before the change keeps working until then. The fix would be a session version on the user that is checked with the token; we have not built it.",
     "src/lib/auth.ts (8-hour signed cookie, isActive check); test TC-34", S, "Very hard"),
    ("Security", False,
     "What protects the sign-in page against someone guessing passwords?",
     "Honestly, only bcrypt's slowness: there is no lock-out or rate limit after repeated failed sign-ins. We list it as a limitation and as future work. On a hosted system it should be added before real use, together with HTTPS.",
     "Group report Section 6.4 (NFR-01 note) and Chapter 8", S, "Hard"),
    ("Security", False,
     "How do you protect against cross-site request forgery and cross-site scripting?",
     "The session cookie is httpOnly, so scripts in the page can't read it, and SameSite=Lax, so other sites can't send it with a cross-site form post. React escapes everything it displays, so user text such as order notes is shown as text, not run as code. Next.js server actions also check the request's origin, but that is framework behaviour we relied on and did not test ourselves.",
     "src/lib/auth.ts (cookie settings); framework behaviour is not evidenced in the repository", S, "Very hard"),

    # ------------------------------------------------ Business rules
    ("Business rules", True,
     "What stops two tills selling the last croissant at the same moment?",
     "Each sale runs in one transaction, and changeStock refuses to take stock below zero. But changeStock reads the current stock and then updates it without locking the row, so two truly simultaneous sales could both pass the check. We have not load-tested concurrent use, and that is a real gap. The fix is an update that only succeeds when enough stock remains, a row lock, or a database check constraint.",
     "src/services/ProductService.ts changeStock(); test TC-22 (single-user refusal); group report Section 6.3 (not load-tested)", F, "Very hard"),
    ("Business rules", False,
     "Why does an order take stock only at Ready for Collection, not when it is confirmed?",
     "Many products are baked fresh on the day, so they don't exist yet when the order is confirmed. Ready for Collection is when they are physically set aside, and from then on they can't be sold at the counter. If the order is cancelled, the stock comes back. The trade-off is that confirmed orders don't reserve stock, which is why the Daily Plan flags orders that stock plus planned batches won't cover.",
     "docs/PROJECT_SUMMARY.md section 5; src/services/OrderService.ts; tests TC-03, TC-21, TC-33", A, "Hard"),
    ("Business rules", False,
     "What happens if production staff record using more of an ingredient than the recipe says?",
     "They record the actual quantity used, because real usage differs from the recipe. The system checks each actual quantity against usable stock, which excludes expired batches. If any ingredient is short, nothing is saved and the batch stays In Progress. In TC-01 the recipe needed 5 kg, staff entered 6 kg with only 5 kg in stock, and finalising was refused.",
     "src/services/ProductionService.ts completeBatch(); tests TC-01 and TC-15", S, "Hard"),
    ("Business rules", False,
     "Are expired ingredients removed automatically?",
     "No, and that is deliberate. Expired batches stop counting as usable stock straight away, so production can't use them, but they stay visible as a warning until inventory staff write them off with a reason. That way the waste is recorded and audited instead of disappearing silently. Production always uses the batch that expires first.",
     "src/services/InventoryService.ts usable(); test TC-06", M, "Medium"),
    ("Business rules", False,
     "Can a user change the total of an order or a sale from the browser?",
     "No. The screen shows a running total for convenience, but the server ignores it. The service reads the current prices from the database and calculates the total itself, inside the same transaction that saves the order or sale.",
     "src/services/OrderService.ts and SalesService.ts; tests TC-05 and TC-18", F, "Medium"),

    # ------------------------------------------------ Testing
    ("Testing", True,
     f"All {N_UNIT} of your tests pass. How do you know they test the right things?",
     "Each test was written from a requirement, not from the code: the six template scenarios are TC-01 to TC-06, and every business rule and non-functional requirement maps to at least one named test. Each test calls a service as a particular user and then reads the database, so it checks the real outcome, not a mock. The weakness is that we wrote the tests ourselves and did not measure code coverage, so we can show every rule is tested but not that every line is.",
     "tests/business-rules.test.ts; tests/test_results.json; group report Section 6.4", A, "Hard"),
    ("Testing", False,
     "Are these unit tests or integration tests?",
     "Strictly, integration tests. They run the service methods against a real MySQL test database, sbms_test, with no mocks, so they test the rule, the database constraints and the transaction rollback together. That is slower than pure unit tests, but the rules we care about most, such as nothing being saved when one step fails, only exist when the database is involved.",
     "tests/business-rules.test.ts; vitest.config.ts; tests/setup.ts", A, "Medium"),
    ("Testing", False,
     "What did you not test?",
     f"We did not load-test with many users at once, so concurrency is untested. Real bakery staff never used it. The {N_UI} browser checks cover the main flows and every role's pages, not every combination of input, and they ran in one browser engine only. Accessibility was designed for, with WCAG AA colour contrast, but not audited with a tool.",
     "Group report Section 6.3 (outstanding limitations); tests/ui_check.py", A, "Hard"),
    ("Testing", False,
     "Walk me through one test from start to finish.",
     "TC-03: we create an order with two items, move it to In Preparation and confirm only one item as prepared. We then try to mark it Ready for Collection as sales staff. The test expects the refusal message naming the unprepared item, checks the status hasn't changed, then confirms the second item and checks that the change is now accepted and product stock fell.",
     "tests/business-rules.test.ts (TC-03); group report Section 6.2 (test case 3)", A, "Medium"),

    # ------------------------------------------------ Agile process and teamwork
    ("Agile process and teamwork", True,
     "How can we tell what each member actually contributed?",
     "Each of us owned specific modules from the start: Shayaan the foundation and production, Firushan the catalogue and counter sales, Mohamed inventory and reports, Ahmed orders, testing and documents. The owner of each module is listed in TEAM.md and the report, and each of us presents and answers for our own part today. The repository's commit history is not a reliable measure on its own, because work was combined into one shared code base.",
     "docs/TEAM.md; group report Section 3.2 and Appendix G", S, "Very hard"),
    ("Agile process and teamwork", False,
     "Was this really Scrum? Who was your Product Owner, and where was the customer?",
     "We followed Scrum's structure: a prioritised backlog, three-week sprints each ending in a working increment, a review against the case study and a retrospective. Shayaan acted as Product Owner as well as lead, and Ahmed as Scrum Master. The honest gap is that there was no real customer, so sprint reviews compared the product with the case study instead of with a user's feedback.",
     "Group report Chapter 3; docs/TEAM.md (sprints)", A, "Hard"),
    ("Agile process and teamwork", False,
     "What would you do differently next time?",
     "Agree the shared interfaces in the design sprint, not in Sprint 1, because production waited on inventory in Sprint 3 until we agreed the method signatures. Write each module's tests alongside the code, instead of collecting them for the testing sprint. And start the browser checks from Sprint 2, so defects are found while the module owner is still working on it.",
     "Individual reflective statements (docs/report/build_report.py, REFLECT)", S, "Medium"),

    # ------------------------------------------------ Limitations and future work
    ("Limitations and future work", False,
     "Could the bakery start using this tomorrow?",
     "Not safely. It has only run on a local server with sample data. Before real use it needs hosting with HTTPS, a scheduled database backup with a tested restore, the demo accounts removed, and a sign-in lock-out. It also needs a trial with real staff, because usability was only checked by the team.",
     "Group report Section 4.7 (backups) and Chapter 8", M, "Hard"),
    ("Limitations and future work", False,
     "How would the system cope with a second branch, or many more users?",
     "It is designed for one site: there is no branch in the schema, so stock, orders and sales are all for one bakery. Adding branches would mean a branch table and a branch key on stock, batches, orders and sales. For more users, lists are paged and searched columns are indexed, but we haven't measured performance under load.",
     "prisma/schema.prisma; group report Section 1.4 and NFR-07", M, "Hard"),

    # ------------------------------------------------ Why didn't you...?
    ("Why didn't you...?", False,
     "Why didn't you track finished products by batch, with expiry dates?",
     "The case study leaves the stock-tracking approach to us, so we chose one stock figure per product: up when a batch is finalised, down when sold or when an order is ready. It is simple and matches products that are baked and sold the same day. The cost is that the system can't tell yesterday's loaves from today's. Staff write unsold stock off at closing instead, and tracking by batch is future work.",
     "Group report Section 2.1 (assumption 1) and Chapter 8; test TC-32", F, "Hard"),
    ("Why didn't you...?", False,
     "Why didn't you add charts or let managers export reports?",
     "The case study asks for a dashboard and reports with filters, not for export or charts, and we chose to build exactly what was specified. The dashboard has one chart, the last seven days of sales, and the nine reports are tables on screen. Export to a spreadsheet or PDF is the first item a manager would ask for next, and it is in our future work.",
     "docs/PROJECT_SUMMARY.md section 5; group report Chapter 8", M, "Medium"),
    ("Why didn't you...?", False,
     "Why didn't you use triggers or check constraints in MySQL to enforce the stock rules?",
     "We wanted every rule in one place, in TypeScript, where it can return a clear message and be tested directly. Triggers would split the rules between two languages and give the user database errors instead of messages. The trade-off is that the database alone does not stop stock going negative if someone bypasses the application; a check constraint on the stock columns would be a cheap extra safeguard.",
     "src/services/; prisma/migrations", S, "Hard"),
]

NOT_IN_REPO = [
    "Measured code coverage: no coverage report exists in the repository.",
    "Load or concurrency test results: the report states the system was not load-tested.",
    "Evidence that Next.js server actions reject cross-site requests: this is framework behaviour and was not tested by the team.",
    "Real user feedback from bakery staff: the case study was the only source, and no user trial took place.",
    "Meeting minutes, Trello board and tutor feedback beyond what the group report states: the report describes them, but the documents themselves are not in the repository.",
]

# ---------------------------------------------------------------- document
doc = Document()
for s in doc.sections:
    s.left_margin = s.right_margin = Cm(2.0)
    s.top_margin = s.bottom_margin = Cm(1.8)
st = doc.styles["Normal"]
st.font.name, st.font.size = "Segoe UI", Pt(10)
st.element.rPr.rFonts.set(qn("w:eastAsia"), "Segoe UI")
for name, size in [("Heading 1", 16), ("Heading 2", 13)]:
    h = doc.styles[name]
    h.font.name, h.font.size, h.font.color.rgb, h.font.bold = "Segoe UI Semibold", Pt(size), PANDAN, False
    h.element.rPr.rFonts.set(qn("w:eastAsia"), "Segoe UI Semibold")


def para(text="", size=10, bold=False, color=INK, after=4, italic=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    r = p.add_run(text)
    r.font.size, r.bold, r.italic, r.font.color.rgb = Pt(size), bold, italic, color
    return p


def shade(cell, hex_fill):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement("w:shd")
    sh.set(qn("w:val"), "clear")
    sh.set(qn("w:color"), "auto")
    sh.set(qn("w:fill"), hex_fill)
    tcPr.append(sh)


def question(n, q):
    topic, star, text, answer, evidence, owner, difficulty = q
    t = doc.add_table(rows=2, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.style = "Table Grid"
    head, body = t.rows[0].cells[0], t.rows[1].cells[0]
    for row in t.rows:  # a question never breaks across a page
        trPr = row._tr.get_or_add_trPr()
        trPr.append(OxmlElement("w:cantSplit"))
    shade(head, "E3F0E9")
    p = head.paragraphs[0]
    r = p.add_run(f"Q{n}{'  ★' if star else ''}   ")
    r.bold, r.font.color.rgb = True, PANDAN
    r2 = p.add_run(text)
    r2.bold = True
    meta = head.add_paragraph()
    m = meta.add_run(f"{topic}   |   Answered by {owner}   |   {difficulty}")
    m.font.size, m.font.color.rgb = Pt(8.5), SAGE
    bp = body.paragraphs[0]
    bp.add_run("Model answer. ").bold = True
    bp.add_run(answer)
    ep = body.add_paragraph()
    ep.paragraph_format.space_before = Pt(3)
    e1 = ep.add_run("Evidence: ")
    e1.bold, e1.font.size = True, Pt(9)
    e2 = ep.add_run(evidence)
    e2.font.size, e2.font.color.rgb = Pt(9), SAGE
    for para_ in head.paragraphs:
        para_.paragraph_format.keep_with_next = True
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


doc.add_heading("Sunrise Bakery Management System", 0).runs[0].font.color.rgb = PANDAN
para("Tough questions paper for the presentation Q&A", 13, True)
para(f"{len(Q)} questions a marker could ask, with model answers in plain spoken English, the evidence in the repository, "
     f"who answers, and how hard each one is. Numbers match the slides: {N_UNIT} business-rule tests and {N_UI} browser checks, "
     f"all passing; {PAGES} pages opened with no browser errors; {REFUSED} out-of-role requests refused; {N_TABLES} database tables.", after=8)
para("How to use it: learn the ten starred questions first. Answer in your own words; the model answers show the content and "
     "the honest trade-off, not a script. Name the evidence when you can: a test number or a file is more convincing than a claim.", after=10, color=SAGE)

doc.add_heading("The ten most likely questions", 1)
numbered = {id(q): i + 1 for i, q in enumerate(sorted(Q, key=lambda q: not q[1]))}
for q in [q for q in Q if q[1]]:
    question(numbered[id(q)], q)

topics = list(dict.fromkeys(q[0] for q in Q))
for topic in topics:
    rest = [q for q in Q if q[0] == topic and not q[1]]
    if not rest:
        continue
    doc.add_heading(topic, 1)
    for q in rest:
        question(numbered[id(q)], q)

doc.add_heading("If you don't know", 1)
for line in [
    "Say so plainly: \"I'm not sure, and I don't want to guess.\" A confident wrong answer costs more than an honest gap.",
    "Hand over if it's someone else's module: \"That's Mohamed's part, he built the stock rules.\" Each answer above names its owner.",
    "Point to the evidence: \"The rule is in OrderService, and test TC-03 checks it; I can show you after.\" A file or test number turns a gap into a lead.",
    "Say what you would check: \"I'd look at changeStock to see whether it locks the row.\" It shows you know where the answer lives.",
    "Name the trade-off if you know it: most hard questions are about a choice we made. Say what we chose, what it costs, and what we'd do next.",
    "Never invent a number. Every figure we quote comes from the test results or the schema.",
]:
    p = doc.add_paragraph(line, style="List Bullet")
    p.paragraph_format.space_after = Pt(4)

doc.add_heading("Not found in the repository", 1)
para("These came up while writing the paper. The answers above say so where they rely on them; don't claim more than this.", after=6, color=SAGE)
for line in NOT_IN_REPO:
    doc.add_paragraph(line, style="List Bullet")

out = HERE / "SBMS_Tough_Questions.docx"
doc.save(out)
by_topic = {t: sum(1 for q in Q if q[0] == t) for t in topics}
print(f"Saved {out.relative_to(ROOT)}: {len(Q)} questions, {sum(q[1] for q in Q)} starred")
for t, n in by_topic.items():
    print(f"  {n:>2}  {t}")
