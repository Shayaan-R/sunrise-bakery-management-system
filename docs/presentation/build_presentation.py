"""Builds the 15-minute group presentation (a 10-minute live demo follows it) and its run sheet.

The story: the problems Sunrise Bakery had, how we worked over six months of sprints, how we fixed each problem
(with the code that does it), how the tech stack and the database work together, and the result. Slides are
minimal; the speaker notes carry the talk. Each note gives the presenter and the time, then a plain version, what to
say, the key point, likely questions with answers, technical detail and tips.

Usage: python docs/presentation/build_presentation.py [output.pptx]
Writes docs/presentation/SBMS_Presentation.pptx (or the given path) and docs/presentation/presentation_notes.md.
Numbers (tests, pages, refusals, tables, indexes, versions) are read from the repository, so rebuild after running
the tests. Times are worked out from the spoken words at 135 words a minute plus 3 seconds a slide.
Colours are the app's "pandan and yolk" theme (src/app/globals.css). Fonts are Segoe UI and Consolas, which every
Windows PC has.
"""
import json
import re
import sys
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
WPM, GAP = 135, 3

# ---------------------------------------------------------------- facts from the repository
rules = json.loads((ROOT / "tests/test_results.json").read_text())
UNIT = [a["status"] for f in rules["testResults"] for a in f["assertionResults"]]
UI = json.loads((ROOT / "tests/ui_results.json").read_text())
UI_BY_ID = {u["id"]: u["actual"] for u in UI}
N_UNIT, N_UNIT_PASS = len(UNIT), UNIT.count("passed")
N_UI, N_UI_PASS = len(UI), sum(1 for u in UI if u["result"] == "Pass")
PAGES = int(re.match(r"(\d+)", UI_BY_ID["UI-04"]).group(1))
REFUSED = int(re.match(r"(\d+)", UI_BY_ID["UI-05"]).group(1))
SCHEMA = (ROOT / "prisma/schema.prisma").read_text()
N_TABLES = len(re.findall(r"^model ", SCHEMA, re.M))
N_INDEXES = len(re.findall(r"@@index\(", SCHEMA))
N_UNIQUE = len(re.findall(r"@@unique\(", SCHEMA)) + len(re.findall(r"\s@unique\b", SCHEMA))
PKG = json.loads((ROOT / "package.json").read_text())
DEPS = {**PKG["dependencies"], **PKG["devDependencies"]}


def major(name):
    return re.search(r"\d+", DEPS[name]).group(0)


FACTS = {"unit": f"{N_UNIT_PASS}/{N_UNIT}", "ui": f"{N_UI_PASS}/{N_UI}", "pages": PAGES, "refused": REFUSED,
         "tables": N_TABLES, "indexes": N_INDEXES, "unique": N_UNIQUE}

# ---------------------------------------------------------------- theme
PANDAN = RGBColor(0x1E, 0x6B, 0x52)
NIGHT = RGBColor(0x0F, 0x3B, 0x2E)
CODE_BG = RGBColor(0x0E, 0x2A, 0x21)
YOLK = RGBColor(0xF4, 0xB7, 0x40)
INK = RGBColor(0x17, 0x21, 0x1C)
SAGE = RGBColor(0x5D, 0x6B, 0x64)
TINT = RGBColor(0xE3, 0xF0, 0xE9)
MIST = RGBColor(0xF5, 0xF8, 0xF6)
LINE = RGBColor(0xD5, 0xE0, 0xDA)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
C_TEXT, C_KEY, C_STR, C_COMMENT = RGBColor(0xE6, 0xF0, 0xEB), RGBColor(0x8F, 0xD3, 0xB6), YOLK, RGBColor(0x86, 0xA8, 0x99)
FONT, FONT_BOLD, MONO = "Segoe UI", "Segoe UI Semibold", "Consolas"

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]
W, H = prs.slide_width, prs.slide_height

TEAM = {"Shayaan": "Shayaan Rasheed", "Ahmed": "Ahmed Razan Ali Naseer", "Mohamed": "Mohamed Shafie", "Firushan": "Ismail Firushan Mohamed"}
NOTES = []  # one dict per slide; written to the slides and the run sheet at the end


# ---------------------------------------------------------------- helpers
def box(slide, x, y, w, h, color, shape=MSO_SHAPE.RECTANGLE, radius=None):
    s = slide.shapes.add_shape(shape, x, y, w, h)
    s.fill.solid()
    s.fill.fore_color.rgb = color
    s.line.fill.background()
    s.shadow.inherit = False
    if radius is not None:
        s.adjustments[0] = radius
    return s


def text(slide, x, y, w, h, runs, size=20, color=INK, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, spacing=1.1, font=None):
    """runs: a string, or a list of paragraphs; a paragraph is a string or a list of (text, bold, color) tuples."""
    tf = slide.shapes.add_textbox(x, y, w, h).text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    for i, para in enumerate(runs if isinstance(runs, list) else [runs]):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment, p.line_spacing = align, spacing
        for t, b, c in ([(para, bold, color)] if isinstance(para, str) else para):
            r = p.add_run()
            r.text = t
            r.font.size, r.font.color.rgb = Pt(size), c
            r.font.name = font or (FONT_BOLD if b else FONT)
    return tf


def bullets(slide, x, y, w, h, items, size=20, gap=12):
    """Square bullets; "head|tail" sets the head in semibold ink and the tail in grey."""
    tf = slide.shapes.add_textbox(x, y, w, h).text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.line_spacing, p.space_after = 1.05, Pt(gap)
        pPr = p._p.get_or_add_pPr()
        pPr.set("marL", str(Emu(Inches(0.32))))
        pPr.set("indent", str(-Emu(Inches(0.32))))
        clr = pPr.makeelement(qn("a:buClr"), {})
        clr.append(clr.makeelement(qn("a:srgbClr"), {"val": "1E6B52"}))
        pPr.append(clr)
        pPr.append(pPr.makeelement(qn("a:buSzPct"), {"val": "60000"}))
        pPr.append(pPr.makeelement(qn("a:buFont"), {"typeface": "Arial"}))
        pPr.append(pPr.makeelement(qn("a:buChar"), {"char": "■"}))
        head, _, tail = item.partition("|")
        r = p.add_run()
        r.text = head
        r.font.size, r.font.name, r.font.color.rgb = Pt(size), FONT_BOLD if tail else FONT, INK
        if tail:
            r2 = p.add_run()
            r2.text = " " + tail
            r2.font.size, r2.font.name, r2.font.color.rgb = Pt(size), FONT, SAGE


def heading(slide, x, y, w, label, size=18, color=PANDAN):
    text(slide, x, y, w, Inches(0.4), label, size=size, bold=True, color=color)


TOKEN = re.compile(r"(//.*$|`[^`]*`|\"[^\"]*\"|\b(?:const|await|async|if|throw|new|for|of|return|static|export|function|model|try|catch)\b)")


def code(slide, x, y, w, caption, lines, size=13):
    """A dark code card: the file and method on top, then the code with light syntax colours."""
    line_h = size * 1.2 * 1.12 / 72
    h = Inches(0.62 + line_h * len(lines) + 0.28)
    box(slide, x, y, w, h, CODE_BG, MSO_SHAPE.ROUNDED_RECTANGLE, 0.04)
    for i, c in enumerate((RGBColor(0xE0, 0x6C, 0x5B), YOLK, RGBColor(0x5F, 0xB8, 0x8C))):
        box(slide, x + Inches(0.28 + 0.2 * i), y + Inches(0.24), Inches(0.11), Inches(0.11), c, MSO_SHAPE.OVAL)
    text(slide, x + Inches(1.0), y + Inches(0.16), w - Inches(1.2), Inches(0.3), caption, size=11, color=C_COMMENT, font=MONO)
    tf = slide.shapes.add_textbox(x + Inches(0.3), y + Inches(0.6), w - Inches(0.5), h - Inches(0.7)).text_frame
    tf.word_wrap = False
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.line_spacing = 1.12
        for part in TOKEN.split(line) or [" "]:
            if not part:
                continue
            color = C_COMMENT if part.startswith("//") else C_STR if part[0] in "`\"" else C_KEY if TOKEN.fullmatch(part) else C_TEXT
            r = p.add_run()
            r.text = part
            r.font.size, r.font.name, r.font.color.rgb = Pt(size), MONO, color
    return h


def pill(slide, x, y, label, bg=TINT, fg=PANDAN, size=12):
    w = Inches(0.09 * len(label) + 0.36)
    box(slide, x, y, w, Inches(0.36), bg, MSO_SHAPE.ROUNDED_RECTANGLE, 0.5)
    text(slide, x, y, w, Inches(0.36), label, size=size, bold=True, color=fg, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    return w


def step(slide, x, y, n, title, sub, tag=None, size=17):
    box(slide, x, y, Inches(0.5), Inches(0.5), PANDAN, MSO_SHAPE.OVAL)
    text(slide, x, y, Inches(0.5), Inches(0.5), str(n), size=15, bold=True, color=WHITE, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    tw = Inches(3.2) if tag else Inches(4.6)
    text(slide, x + Inches(0.7), y - Inches(0.04), tw, Inches(0.35), title, size=size, bold=True)
    text(slide, x + Inches(0.7), y + Inches(0.29), tw, Inches(0.3), sub, size=13, color=SAGE)
    if tag:  # the technology that does this step, in a fixed column
        pill(slide, x + Inches(4.0), y + Inches(0.07), tag, size=11)


def notes(slide, presenter, say, plain=None, key=None, asked=(), tech=None, tip=None):
    """Speaker notes. Only "say" is spoken and timed; the rest is there to read beforehand or answer questions."""
    NOTES.append({"slide": slide, "presenter": presenter, "say": " ".join(say.split()), "plain": plain, "key": key,
                  "asked": list(asked), "tech": tech, "tip": tip})


def frame(title, kicker=None):
    """A content slide: white page, the app's dark band on the left, an optional kicker above the title."""
    s = prs.slides.add_slide(BLANK)
    box(s, 0, 0, W, H, WHITE)
    box(s, 0, 0, Inches(0.28), H, NIGHT)
    box(s, Inches(0.08), Inches(0.62), Inches(0.12), Inches(0.12), YOLK, MSO_SHAPE.ROUNDED_RECTANGLE)
    if kicker:
        text(s, Inches(0.8), Inches(0.38), Inches(11.8), Inches(0.35), kicker, size=14, bold=True, color=PANDAN)
    text(s, Inches(0.8), Inches(0.72 if kicker else 0.45), Inches(11.8), Inches(0.7), title, size=30 if kicker else 32, bold=True)
    line = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(0.8), Inches(6.95), W - Inches(0.6), Inches(6.95))
    line.line.color.rgb = LINE
    text(s, Inches(0.8), Inches(7.03), Inches(6), Inches(0.3), "Sunrise Bakery Management System", size=11, color=SAGE)
    text(s, W - Inches(1.6), Inches(7.03), Inches(1.0), Inches(0.3), str(len(prs.slides)), size=11, color=SAGE, align=PP_ALIGN.RIGHT)
    s.title_text = title
    return s


def divider(part, title, sub):
    s = prs.slides.add_slide(BLANK)
    box(s, 0, 0, W, H, NIGHT)
    text(s, Inches(0.9), Inches(2.2), Inches(4), Inches(1.0), part, size=60, bold=True, color=YOLK)
    text(s, Inches(0.9), Inches(3.35), Inches(11.5), Inches(1.0), title, size=44, bold=True, color=WHITE)
    text(s, Inches(0.9), Inches(4.35), Inches(11.5), Inches(0.6), sub, size=20, color=TINT)
    s.title_text = title
    return s


def problem(n, title, fixes, rule, caption, lines):
    """One bakery problem: our fix on the left, the rule it enforces, and the code that does it on the right."""
    s = frame(title, kicker=f"Problem {n} of 5")
    heading(s, Inches(0.8), Inches(1.85), Inches(5.2), "How we fixed it")
    bullets(s, Inches(0.8), Inches(2.4), Inches(5.2), Inches(2.9), fixes, size=18, gap=12)
    box(s, Inches(0.8), Inches(5.25), Inches(5.2), Inches(1.4), TINT, MSO_SHAPE.ROUNDED_RECTANGLE, 0.08)
    box(s, Inches(0.8), Inches(5.25), Inches(0.09), Inches(1.4), PANDAN)
    text(s, Inches(1.1), Inches(5.4), Inches(4.7), Inches(0.3), "The rule the system enforces", size=12, bold=True, color=PANDAN)
    text(s, Inches(1.1), Inches(5.75), Inches(4.7), Inches(0.85), rule, size=16)
    code(s, Inches(6.45), Inches(1.85), Inches(6.3), caption, lines)
    return s


def cards(slide, items, cols, x0, y0, cw, ch, gap=Inches(0.2), name_size=18, body_size=14):
    """A grid of rounded cards: (title, body) or (title, body, small)."""
    for i, item in enumerate(items):
        x = x0 + (cw + gap) * (i % cols)
        y = y0 + (ch + gap) * (i // cols)
        box(slide, x, y, cw, ch, TINT if (i + i // cols) % 2 == 0 else MIST, MSO_SHAPE.ROUNDED_RECTANGLE, 0.06)
        text(slide, x + Inches(0.25), y + Inches(0.2), cw - Inches(0.45), Inches(0.4), item[0], size=name_size, bold=True, color=PANDAN)
        by = Inches(0.2 + name_size * 1.25 / 72 + 0.12)  # body starts below the title, however big it is
        text(slide, x + Inches(0.25), y + by, cw - Inches(0.45), ch - by - Inches(0.15), item[1], size=body_size, color=INK)
        if len(item) > 2:
            text(slide, x + Inches(0.25), y + ch - Inches(0.9 if body_size >= 18 else 0.62), cw - Inches(0.45), Inches(0.8), item[2], size=body_size - 1.5, color=SAGE)


# ================================================================ 1 Title
s = prs.slides.add_slide(BLANK)
box(s, 0, 0, W, H, NIGHT)
box(s, Inches(0.9), Inches(1.0), Inches(0.62), Inches(0.62), YOLK, MSO_SHAPE.ROUNDED_RECTANGLE)
text(s, Inches(1.7), Inches(1.02), Inches(8), Inches(0.6), "Sunrise Bakery", size=24, bold=True, color=WHITE, anchor=MSO_ANCHOR.MIDDLE)
text(s, Inches(0.9), Inches(2.3), Inches(11.5), Inches(1.6), ["Sunrise Bakery", "Management System"], size=50, bold=True, color=WHITE, spacing=0.95)
text(s, Inches(0.9), Inches(4.1), Inches(11.5), Inches(0.5), "From paper and spreadsheets to one system. UFCF7S-30-2 Systems Development.", size=20, color=TINT)
team_rows = [
    [("Shayaan Rasheed", True, WHITE), ("   2401381   project lead and Product Owner", False, TINT)],
    [("Ismail Firushan Mohamed", True, WHITE), ("   S2500151   developer", False, TINT)],
    [("Mohamed Shafie", True, WHITE), ("   25000523   developer", False, TINT)],
    [("Ahmed Razan Ali Naseer", True, WHITE), ("   2500743   Scrum Master, QA and documents", False, TINT)],
]
text(s, Inches(0.9), Inches(5.0), Inches(11.5), Inches(1.9), team_rows, size=17, spacing=1.25)
s.title_text = "Title"
notes(s, "Shayaan", """
Good morning. I'm Shayaan, the project lead, and with me are Firushan, Mohamed and Ahmed. Over the last six months we
built the Sunrise Bakery Management System, a web system that replaces the bakery's paper forms and spreadsheets. In
fifteen minutes we'll show you the problem, how we worked, how we fixed it and how it's built. Then a live demo.
""", tip="Smile, introduce everyone by name, and click on. Each of us presents the parts we built.")

# ================================================================ 2 Agenda
s = frame("Today")
parts = [("01", "The problem", "What was going wrong at the bakery"), ("02", "How we worked", "Six months of Scrum sprints"),
         ("03", "How we fixed it", "Five problems, five fixes, the code"), ("04", "How it works", "The stack and the database"),
         ("05", "The result", "What we proved, what's next")]
for i, (n, t, sub) in enumerate(parts):
    x = Inches(0.8) + Inches(2.42) * i
    box(s, x, Inches(1.9), Inches(2.25), Inches(3.7), TINT if i % 2 == 0 else MIST, MSO_SHAPE.ROUNDED_RECTANGLE, 0.06)
    text(s, x + Inches(0.28), Inches(2.2), Inches(1.8), Inches(0.9), n, size=40, bold=True, color=PANDAN)
    text(s, x + Inches(0.28), Inches(3.25), Inches(1.8), Inches(0.9), t, size=20, bold=True)
    text(s, x + Inches(0.28), Inches(4.25), Inches(1.8), Inches(1.2), sub, size=14, color=SAGE)
text(s, Inches(0.8), Inches(6.05), Inches(11.8), Inches(0.5), "Then a 10-minute live demo, and your questions.", size=18, color=SAGE)
notes(s, "Shayaan", """
There are five parts. First the bakery's problem. Then how we worked, because the sprints took most of this year.
Then each of us shows how we fixed one problem, with the code. Then how the stack and database fit together, and the
result. Ahmed starts.
""", tip="Don't read the cards; the five titles are enough.")

# ================================================================ 3 The bakery today
s = frame("A busy bakery, run on paper and spreadsheets", kicker="01  The problem")
cards(s, [("6", "kinds of user", "managers, bakers, sales, inventory, admin, customers"),
          ("6", "business areas", "products, stock, production, orders, sales, reports"),
          ("0", "connected systems", "every figure copied by hand")], 3, Inches(0.8), Inches(2.0), Inches(3.75), Inches(3.4), Inches(0.25), name_size=50, body_size=20)
text(s, Inches(0.8), Inches(5.8), Inches(11.8), Inches(0.8), "Our only source was the client's written case study, so we read it line by line.", size=18, color=SAGE)
notes(s, "Ahmed", """
Sunrise Bakery bakes bread, pastries and celebration cakes, and sells at the counter and to order. Six kinds of people
use its records, across six areas of the business. But nothing is connected: every delivery, batch, order and sale is
written on paper or typed into a spreadsheet by hand. We had no client to interview, so the case study was our only
source. Firushan will introduce the users.
""", plain="A real bakery with a lot going on, and every figure is copied by hand.",
    asked=[("Did you interview the bakery?", "No. The case study was the only source, so every unclear point was written down as an assumption (report Section 2.1) and decided at a Monday meeting.")],
    tip="Point at the 0: that card is the whole problem in one number.")

# ================================================================ 4 Users and roles (from PERMISSIONS in src/lib/auth.ts)
s = frame("Six kinds of user, each sees only their job", kicker="01  The problem")
areas = ["Catalogue", "Inventory", "Production", "Orders", "Till", "Reports", "Admin", "Shop"]
F, L, N = "full", "limited", None
roles = [
    ("Administrator", "accounts, settings, audit log, and everything else", [F, F, F, F, F, F, F, N]),
    ("Bakery Manager", "prices, suppliers, recipes, plans, cancellations", [F, F, F, F, F, F, N, N]),
    ("Production Staff", "start and finish batches, prepare order items", [L, N, L, L, N, N, N, N]),
    ("Sales Staff", "counter sales, customer and special orders", [L, N, N, L, F, N, N, N]),
    ("Inventory Staff", "deliveries, batches, expiry, adjustments", [L, L, N, N, N, N, N, N]),
    ("Customer", "browse, order online, track own orders", [N, N, N, N, N, N, N, F]),
]
cx0, cw, ry0, rh = Inches(5.45), Inches(0.92), Inches(2.25), Inches(0.66)
for j, a in enumerate(areas):
    text(s, cx0 + cw * j, Inches(1.8), cw, Inches(0.35), a, size=12, bold=True, color=SAGE, align=PP_ALIGN.CENTER)
for i, (role, job, cells) in enumerate(roles):
    y = ry0 + rh * i
    if i % 2 == 0:
        box(s, Inches(0.8), y, Inches(11.95), rh, MIST, MSO_SHAPE.ROUNDED_RECTANGLE, 0.2)
    text(s, Inches(1.05), y + Inches(0.08), Inches(4.3), Inches(0.3), role, size=17, bold=True)
    text(s, Inches(1.05), y + Inches(0.37), Inches(4.3), Inches(0.25), job, size=12, color=SAGE)
    for j, c in enumerate(cells):
        cx, cy, d = cx0 + cw * j + (cw - Inches(0.26)) // 2, y + (rh - Inches(0.26)) // 2, Inches(0.26)
        if c == F:
            box(s, cx, cy, d, d, PANDAN, MSO_SHAPE.OVAL)
        elif c == L:
            o = box(s, cx, cy, d, d, WHITE, MSO_SHAPE.OVAL)
            o.line.color.rgb, o.line.width = PANDAN, Pt(2.25)
        else:
            text(s, cx0 + cw * j, y, cw, rh, "–", size=14, color=LINE, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
ly = Inches(6.35)
box(s, Inches(1.05), ly + Inches(0.06), Inches(0.22), Inches(0.22), PANDAN, MSO_SHAPE.OVAL)
text(s, Inches(1.4), ly, Inches(1.8), Inches(0.35), "full control", size=13, color=SAGE)
o = box(s, Inches(3.0), ly + Inches(0.06), Inches(0.22), Inches(0.22), WHITE, MSO_SHAPE.OVAL)
o.line.color.rgb, o.line.width = PANDAN, Pt(2)
text(s, Inches(3.35), ly, Inches(2.2), Inches(0.35), "view or some actions", size=13, color=SAGE)
text(s, Inches(5.45), ly, Inches(7.3), Inches(0.35),
     [[("Checked three times: ", True, PANDAN), ("the sidebar hides it, the page refuses it, the service refuses it", False, SAGE)]], size=13)
notes(s, "Firushan", """
These are the six users, and each gets only what their job needs. The administrator manages accounts and settings,
and can do everything. The manager runs the business: prices, suppliers, recipes, plans, cancellations and reports.
Production staff start and finish batches and tick order items as prepared. Sales staff run the till and take orders,
but can't cancel them. Inventory staff record deliveries, expiry and adjustments. Customers only see the online shop.
A hollow circle means limited: for example, sales staff can see the catalogue but can't change a price. It all comes
from one permission table, checked three times, and the last check is on the server.
""", plain="Everyone logs into the same system, but each person only sees and does their own job.",
    key="Hiding a menu item is not security. The service on the server refuses the action too.",
    asked=[("Where is the role matrix in the code?", "One table, PERMISSIONS in src/lib/auth.ts. Pages check it with requireUser(); every service method checks it with assertCan()."),
           ("What happens if a sales user types the reports address?", "The page calls requireUser('reports.view') and redirects to the Access denied page. Even a direct server request is refused by the service. The browser check tried 99 such requests: all refused."),
           ("Can customers cancel their own orders?", "No. The case study limits cancelling to authorised staff, so only the manager or administrator can, with a reason, and it is audited.")],
    tech="Roles are an enum in MySQL (Role). PERMISSIONS maps each permission to the roles allowed; can(role, permission) and assertCan(actor, permission) read it. The admin can switch customer access off in System Settings.",
    tip="Walk down the rows; don't read every circle.")

# ================================================================ 5 Five problems
s = frame("Five problems we were asked to solve", kicker="01  The problem")
probs = [("Stock is never right", "updated only when someone remembers"), ("Ingredients expire unnoticed", "dates sit on delivery notes"),
         ("Production is planned blind", "no view of what's in the store room"), ("Cake orders get lost", "handwritten size, flavour, design"),
         ("No idea what sells", "or who changed what")]
for i, (t, sub) in enumerate(probs):
    x = Inches(0.8) + Inches(2.4) * i
    box(s, x, Inches(1.9), Inches(2.25), Inches(4.0), NIGHT if i == 0 else MIST, MSO_SHAPE.ROUNDED_RECTANGLE, 0.06)
    text(s, x + Inches(0.25), Inches(2.15), Inches(1.8), Inches(0.8), str(i + 1), size=40, bold=True, color=YOLK if i == 0 else PANDAN)
    text(s, x + Inches(0.25), Inches(3.2), Inches(1.85), Inches(1.4), t, size=19, bold=True, color=WHITE if i == 0 else INK)
    text(s, x + Inches(0.25), Inches(4.6), Inches(1.85), Inches(1.2), sub, size=14, color=TINT if i == 0 else SAGE)
text(s, Inches(0.8), Inches(6.2), Inches(11.8), Inches(0.5), "The result: wasted ingredients, unhappy customers and decisions made on guesswork.", size=18, color=SAGE)
notes(s, "Ahmed", """
From the case study we drew out five problems. Stock is only right when someone remembers to update it. Ingredients
expire because the dates sit on delivery notes. Production is planned without knowing what's in the store room. Cake
orders are handwritten, so details get lost. And nobody can see what sells, or who changed a price. Before the fixes,
here's how we worked.
""", key="Every fix later in the talk maps back to one of these five cards.",
    asked=[("Where did these five come from?", "Straight from the case study's description of the bakery's current process. Each became functional requirements (FR-01 to FR-08) and business rules (BR-01 to BR-14) in the report.")])

# ================================================================ 6 Divider: process
s = divider("02", "How we worked", "Six months, five sprints, one owner per module")
notes(s, "Ahmed", "The sprints took most of this year, so here's how we worked.")

# ================================================================ 7 Timeline
s = frame("Six months, from case study to working system", kicker="02  How we worked")
phases = [("Analysis", "requirements", "1 Jun"), ("Design", "diagrams, DB", "29 Jun"), ("Sprint 1", "catalogue", "27 Jul"),
          ("Sprint 2", "stock", "17 Aug"), ("Sprint 3", "production", "7 Sep"), ("Sprint 4", "orders, till", "28 Sep"),
          ("Sprint 5", "reports", "19 Oct"), ("Testing", "tests, fixes", "9 Nov"), ("Review", "report, demo", "23 Nov")]
pw = Inches(1.27)
for i, (name, what, when) in enumerate(phases):
    x = Inches(0.8) + (pw + Inches(0.05)) * i
    sprint = name.startswith("Sprint")
    box(s, x, Inches(1.85), pw, Inches(1.15), PANDAN if sprint else TINT, MSO_SHAPE.CHEVRON if i else MSO_SHAPE.PENTAGON, 0.28)
    text(s, x + Inches(0.22), Inches(2.0), pw - Inches(0.34), Inches(0.4), name, size=13, bold=True, color=WHITE if sprint else INK, align=PP_ALIGN.CENTER)
    text(s, x + Inches(0.22), Inches(2.4), pw - Inches(0.34), Inches(0.4), what, size=10.5, color=TINT if sprint else SAGE, align=PP_ALIGN.CENTER)
    text(s, x, Inches(3.1), pw, Inches(0.3), when, size=11, color=SAGE, align=PP_ALIGN.CENTER)
cards(s, [("6 months", "1 June to 6 December 2026"), ("5 sprints", "three weeks each, each ending in working software"),
          ("27 meetings", "every Monday: online in summer, on campus from term")], 3, Inches(0.8), Inches(3.75), Inches(3.75), Inches(1.6), Inches(0.25), name_size=26, body_size=15)
text(s, Inches(0.8), Inches(5.75), Inches(11.8), Inches(0.9),
     "Two months of analysis and design came before any code, so the database and the rules were agreed first.", size=16, color=SAGE)
notes(s, "Ahmed", """
The project ran for six months, from June to December. The first month was analysis: we turned the case study into
requirements, business rules and a backlog. July was design: the diagrams, the database and the screens. Then five
three-week sprints, each ending in working software, followed by two weeks of testing and two of review. We met
every Monday, twenty-seven times: online over the summer, on campus from the start of term.
""", plain="We planned for two months, then built the system in five three-week chunks, testing it as we went.",
    key="Two months of analysis and design before any code meant everyone built on the same database and the same rules.",
    asked=[("Why so long on analysis and design?", "The modules depend on each other: production needs recipes and ingredients, sales need product stock. Agreeing the database and the rules first meant four people could build in parallel without rework."),
           ("Was the timeline realistic?", "Mostly. Sprint 3 slipped a little because production needed inventory code that wasn't finished; we fixed that by agreeing method signatures first (slide 10)."),
           ("Where is the plan written down?", "Report Section 3.3 and Appendix F: the sprint plan, the sprint backlog and the meeting minutes.")],
    tech="Analysis 1-28 Jun; Design 29 Jun-26 Jul; Sprint 1 27 Jul-16 Aug; Sprint 2 17 Aug-6 Sep; Sprint 3 7-27 Sep; Sprint 4 28 Sep-18 Oct; Sprint 5 19 Oct-8 Nov; Testing 9-22 Nov; Review and handover 23 Nov-6 Dec.")

# ================================================================ 8 Sprint by sprint
s = frame("Sprint by sprint", kicker="02  How we worked")
cols = [("Sprint", 1.2), ("Dates", 1.75), ("Goal", 3.55), ("Owner", 2.1), ("Shown at the review", 3.35)]
x = Inches(0.8)
for label, w in cols:
    text(s, x + Inches(0.2), Inches(1.75), Inches(w - 0.25), Inches(0.35), label, size=12, bold=True, color=SAGE)
    x += Inches(w)
sprints = [("1", "27 Jul - 16 Aug", "Database, sign-in, roles, product catalogue", "Shayaan, Firushan", "Sign-in for all six roles; the catalogue"),
           ("2", "17 Aug - 6 Sep", "Ingredients, suppliers, deliveries, batches, movements", "Mohamed", "A delivery and an adjustment, with movements"),
           ("3", "7 - 27 Sep", "Recipes, production plan, batch recording", "Shayaan", "The insufficient-stock refusal"),
           ("4", "28 Sep - 18 Oct", "Customer and special orders, customer area, counter sales", "Ahmed, Firushan", "The Ready-for-Collection rule; a counter sale"),
           ("5", "19 Oct - 8 Nov", "Dashboard, nine reports, administration, audit log", "Mohamed, Shayaan", "Reports checked against the sample data")]
for r, row in enumerate(sprints):
    y = Inches(2.15) + Inches(0.86) * r
    box(s, Inches(0.8), y, Inches(11.95), Inches(0.76), TINT if r % 2 == 0 else MIST, MSO_SHAPE.ROUNDED_RECTANGLE, 0.15)
    x = Inches(0.8)
    for c, (cell, (_, w)) in enumerate(zip(row, cols)):
        if c == 0:
            box(s, x + Inches(0.2), y + Inches(0.14), Inches(0.48), Inches(0.48), PANDAN, MSO_SHAPE.OVAL)
            text(s, x + Inches(0.2), y + Inches(0.14), Inches(0.48), Inches(0.48), cell, size=16, bold=True, color=WHITE, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
        else:
            text(s, x + Inches(0.2), y, Inches(w - 0.3), Inches(0.76), cell, size=14 if c == 2 else 13, bold=(c == 2), color=INK if c == 2 else SAGE, anchor=MSO_ANCHOR.MIDDLE, spacing=1.0)
        x += Inches(w)
text(s, Inches(0.8), Inches(6.5), Inches(11.8), Inches(0.35), "Every sprint review was accepted: each owner demonstrated a working module against the case study.", size=14, color=SAGE)
notes(s, "Shayaan", """
Here are the five sprints. Sprint one built the foundation: the database, sign-in, the six roles, and Firushan's
catalogue. Sprint two was Mohamed's inventory: suppliers, deliveries, batches with expiry and stock movements. Sprint
three was my production module: recipes, the daily plan and recording batches. Sprint four was Ahmed's orders and
customer area, and Firushan's till. Sprint five was Mohamed's dashboard and reports, and my administration and audit
log. Each sprint ended with the owner demonstrating a working module against the case study, like the
insufficient-stock refusal in sprint three.
""", plain="Each three-week sprint added one part of the bakery, and at the end we showed it working.",
    key="The order follows the dependencies: you can't plan production without ingredients, or sell without product stock.",
    asked=[("Why this order of sprints?", "Dependencies. Roles and products first because everything uses them; inventory before production because batches consume ingredients; production before sales because sales need product stock; reports last because they read everything."),
           ("Did any sprint fail its review?", "No; all five were accepted. Sprint 3 was tight because production waited on inventory code; at the 7 September review Mohamed sent his update in writing."),
           ("How did you know a sprint was done?", "Definition of done: the backlog items worked in the browser for the right role, the business rules were enforced in the service, and the owner demonstrated it at the review."),
           ("What was in each sprint backlog?", "Sprint 1: sign-in, roles, BR-01, BR-14, GUI-1. Sprint 2: BR-02 to BR-04, BR-13, GUI-2. Sprint 3: BR-05 to BR-08, GUI-3. Sprint 4: BR-09 to BR-12, GUI-4 and GUI-5. Sprint 5: GUI-6, audit log and settings (report Appendix F).")],
    tip="Each owner can nod or say one word when their sprint comes up.")

# ================================================================ 9 Scrum routine
s = frame("Our Scrum routine, every three weeks", kicker="02  How we worked")
loop = [("Plan", "first Monday: owners pick backlog items for their module"), ("Build", "Trello: Backlog, In sprint, In progress, Review, Done"),
        ("Review", "each owner demonstrates working software"), ("Retro", "what to keep, what to change next sprint")]
for i, (t, sub) in enumerate(loop):
    x = Inches(0.8) + Inches(3.02) * i
    box(s, x, Inches(1.85), Inches(2.72), Inches(1.95), PANDAN if i == 0 else TINT, MSO_SHAPE.ROUNDED_RECTANGLE, 0.08)
    text(s, x + Inches(0.25), Inches(2.05), Inches(2.3), Inches(0.5), t, size=22, bold=True, color=WHITE if i == 0 else PANDAN)
    text(s, x + Inches(0.25), Inches(2.65), Inches(2.3), Inches(1.1), sub, size=14, color=TINT if i == 0 else INK)
    if i < 3:
        a = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, x + Inches(2.75), Inches(2.67), Inches(0.24), Inches(0.3))
        a.fill.solid()
        a.fill.fore_color.rgb = SAGE
        a.line.fill.background()
heading(s, Inches(0.8), Inches(4.2), Inches(3.8), "Roles")
bullets(s, Inches(0.8), Inches(4.7), Inches(3.8), Inches(2.1), ["Shayaan|Product Owner, lead", "Ahmed|Scrum Master", "Everyone|owns modules"], size=15, gap=6)
heading(s, Inches(4.85), Inches(4.2), Inches(3.8), "Tools")
bullets(s, Inches(4.85), Inches(4.7), Inches(3.8), Inches(2.1), ["Trello|the backlog", "Teams, then campus|meetings", "GitHub|one shared repository"], size=15, gap=6)
heading(s, Inches(8.9), Inches(4.2), Inches(3.85), "After the sprints")
bullets(s, Inches(8.9), Inches(4.7), Inches(3.85), Inches(2.1), ["Testing|2 weeks, 5 defects fixed", "User testing|a module you didn't build", "Review|report and demo"], size=15, gap=6)
notes(s, "Ahmed", """
As Scrum Master I kept the routine the same every sprint. On the first Monday, each owner picked backlog items for
their module. During the sprint, cards moved across Trello from Backlog to Done. At the review, each owner
demonstrated working software against the case study, and the retrospective decided what to change. After sprint
five came two weeks of testing, where each of us tested a module we hadn't built, and five defects were fixed.
""", plain="Every three weeks: plan, build, show it working, then talk about what to do better.",
    key="Reviewing against the case study stood in for the real customer we didn't have.",
    asked=[("Was it really Scrum without a customer?", "We kept Scrum's structure: a prioritised backlog, time-boxed sprints, a working increment, a review and a retrospective. The gap is the customer: Shayaan acted as Product Owner and the case study was the acceptance standard."),
           ("Did you do daily stand-ups?", "No. As students with other modules we met weekly on Mondays and used a WhatsApp group for blockers between meetings. That is a deliberate adaptation, written in the report."),
           ("What did a retrospective change?", "For example, after Sprint 2 we agreed to publish a small working part early so others could start, and after Sprint 3 to agree shared method signatures before building."),
           ("What documentation did you produce?", "Requirements catalogue (FR, BR, NFR, GUI), use case, activity and class diagrams, the ERD, sprint plan and backlog, meeting minutes, test evidence, the group report and individual reports.")],
    tech="Trello columns: Backlog, In sprint, In progress, Review, Done; each card was a backlog item from report Appendix A with its owner. Minutes were taken by Ahmed and kept in OneDrive. User-acceptance walk-through on 20 November 2026.")

# ================================================================ 10 Difficulties
s = frame("What went wrong, and what we did", kicker="02  How we worked")
rows_ = [("Sprint 3", "Production waited on inventory code", "Agreed the method names and inputs first"),
         ("Testing", "Sample-data stock grew without limit", "Bake when stock runs low; sales follow daily demand"),
         ("Testing", "Sign-in page showed an old setting", "Render the page on every request"),
         ("Testing", "Counter table cut off; dropdown slow", "Replaced with tap-to-add product tiles"),
         ("Testing", "Movement history out of time order", "Sample events generated in time order"),
         ("Still open", "Two tills selling the last item at once", "Needs a row lock or a check constraint")]
for i, (when, a, b) in enumerate(rows_):
    y = Inches(1.8) + Inches(0.82) * i
    last = i == len(rows_) - 1
    box(s, Inches(0.8), y, Inches(11.95), Inches(0.7), YOLK if last else (MIST if i % 2 else TINT), MSO_SHAPE.ROUNDED_RECTANGLE, 0.15)
    text(s, Inches(1.05), y, Inches(1.4), Inches(0.7), when, size=13, bold=True, color=INK if last else PANDAN, anchor=MSO_ANCHOR.MIDDLE)
    text(s, Inches(2.5), y, Inches(4.6), Inches(0.7), a, size=16, bold=True, anchor=MSO_ANCHOR.MIDDLE)
    text(s, Inches(7.2), y, Inches(5.4), Inches(0.7), b, size=15, color=INK if last else SAGE, anchor=MSO_ANCHOR.MIDDLE)
notes(s, "Shayaan", """
Not everything went smoothly. In sprint three, production needed inventory code that wasn't finished, so we agreed the
method names and inputs first and both sides carried on. Testing found that our sample data let stock grow without
limit, a sign-in page showing an old setting, and a counter table that was cut off, which became the product tiles.
And the yellow one is honest: two tills selling the last item at the same instant could both succeed. The fix is a
row lock, and it's first on our list.
""", plain="Things broke; here's what broke and how we fixed it, plus one thing we haven't fixed yet.",
    key="We'd rather name the open issue ourselves than have it found for us.",
    asked=[("Explain the two-tills problem.", "changeStock reads the stock, checks it, then decrements it. Two sales at the same instant can both read 1, both pass the check, and both decrement, leaving -1. Each sale is a transaction, but the read is not locked."),
           ("How would you fix it?", "Either an update that only succeeds while enough stock remains (UPDATE ... SET stock = stock - n WHERE id = ? AND stock >= n, then check one row changed), a row lock with SELECT ... FOR UPDATE, or a CHECK (stock_qty >= 0) constraint as a safety net."),
           ("What would you do differently?", "Agree shared interfaces in the design sprint, write tests alongside the code, and start the browser checks from Sprint 2.")],
    tech="Defects are listed in report Table 3 (Section 6.3). Dates: parseDate, today and isoDate in src/lib/utils.ts store date-only values at UTC midnight.")

# ================================================================ 11 Divider: fixes
s = divider("03", "How we fixed it", "One problem at a time, and the code that fixes it")
notes(s, "Mohamed", "Now the five fixes. Each lives in one service class on the server. I'll start with stock.")

# ================================================================ 12 Problem 1: stock
s = problem(1, "Stock is never right", [
    "Stock changes only when something happens|a delivery, batch, sale, order or write-off",
    "Every change writes a movement|with the balance after, the user and the time",
    "Low stock shows on the dashboard",
], "Stock can never go below zero, and never changes without a record.",
    "src/services/ProductService.ts  changeStock()", [
    "// the only way product stock can change",
    "if (product.stockQty + delta < 0)",
    "  throw new RuleError(`Not enough ${product.name}`);",
    "",
    "const updated = await tx.product.update({",
    "  data: { stockQty: { increment: delta } } });",
    "",
    "await tx.stockMovement.create({ data: {",
    "  type, quantity: delta, reference,",
    "  balanceAfter: updated.stockQty, userId: actor.id } });",
])
notes(s, "Mohamed", """
First, stock that's never right. Our fix is that nobody types a stock figure. Stock only changes when something
happens: a delivery, a batch, a sale, an order or a write-off. This method does it for products: it refuses to go
below zero, updates the figure, and writes a movement row with the balance afterwards and who did it. Because it's the
only way in, every figure can be traced.
""", plain="Like a bank statement: you can't edit the balance, every change is a line with who did it.",
    key="Stock is never typed in. It is the result of recorded events.",
    asked=[("Can staff just edit a quantity?", "No. There is no quantity field to edit; even a correction is an adjustment with a reason, which writes a movement (TC-13)."),
           ("Why store the stock figure at all, if movements record everything?", "Speed: every screen reads stock, and adding up thousands of movements each time would be slow. Test TC-28 checks every balance agrees with its movement history."),
           ("What does tx mean?", "The transaction. Every change in the method uses the same tx, so they are saved together or not at all.")],
    tech="Ingredients use InventoryService.consume() and addBatch(); products use ProductService.changeStock(). Movement types: DELIVERY, PRODUCTION_USE, PRODUCTION_OUTPUT, SALE, ORDER, ORDER_RETURN, ADJUSTMENT, WASTE and others in the MovementType enum.")

# ================================================================ 13 Problem 2: expiry
s = problem(2, "Ingredients expire unnoticed", [
    "Every delivery line becomes a batch|with its own batch number and expiry date",
    "Earliest expiry is always used first",
    "Near-expiry and expired batches are flagged|on the dashboard and in a report",
], "Expired ingredients can never be used in production.",
    "src/services/InventoryService.ts  usable(), consume()", [
    "// usable(): expired batches don't count",
    "where: { ingredientId, quantityRemaining: { gt: 0 },",
    "  OR: [{ expiryDate: null },",
    "       { expiryDate: { gte: today() } }] }",
    "",
    "// consume(): earliest expiry first",
    "batches.sort((x, y) => x.expiryDate - y.expiryDate);",
    "for (const batch of batches) {",
    "  const take = Math.min(left, batch.quantityRemaining);",
    "  // ...take from this batch, then the next",
])
notes(s, "Mohamed", """
Second, expiring ingredients. Each delivery line becomes a batch with its own expiry date. The top query decides
what's usable: batches with stock left that haven't expired. The bottom part takes stock out earliest expiry first,
so old flour goes before new. Expired batches stay visible until written off with a reason. Shayaan has production.
""", plain="Like a supermarket shelf: the oldest goes out first, and anything past its date is never used.",
    key="Expired stock is excluded from 'usable', so production simply can't take it.",
    asked=[("Are expired ingredients deleted automatically?", "No. They stop counting as usable at once, but stay visible until written off with a reason, so waste is recorded and audited (TC-06)."),
           ("What is 'near expiry'?", "Within the warning window set for the ingredient; it shows on the dashboard and in the near-expiry report."),
           ("Why sort in code instead of in the query?", "Batches with no expiry date (like salt) must go last; sorting in code puts nulls at the end explicitly.")],
    tech="FEFO (first expired, first out). The expiry column is indexed (@@index([expiryDate])) for the warnings and report. Dates are stored at UTC midnight so 'today' never shifts a day.")

# ================================================================ 14 Problem 3: production
s = problem(3, "Production is planned blind", [
    "Recipes list each ingredient per batch",
    "The plan works out what a batch needs|and compares it with usable stock",
    "Orders due that day appear on the plan",
], "A batch can't start, or be finalised, if any ingredient is short.",
    "src/services/ProductionService.ts  startBatch()", [
    "assertCan(actor, \"production.record\");",
    "",
    "// what the recipe needs vs. what is usable",
    "const short = (await estimate(tx, recipeId, qty))",
    "  .filter((r) => r.shortfall > 0);",
    "",
    "if (short.length)",
    "  throw new RuleError(`Cannot start this batch: ...`);",
    "",
    "await tx.productionBatch.update({ status: \"IN_PROGRESS\" });",
])
notes(s, "Shayaan", """
Third, production planned blind. Each recipe lists its ingredients for a standard batch. When the manager plans, the
system scales the recipe, compares it with usable stock and shows any shortfall at once. The plan also shows
customer orders due that day. In the code, before a batch starts, estimate works out the shortfall; if anything is
short it throws and nothing changes. Finalising checks the amounts actually used the same way.
""", plain="Before baking, the system checks the cupboard against the recipe and stops you if something's missing.",
    key="The check happens on the server inside the transaction, not just as a warning on screen.",
    asked=[("What if staff use more than the recipe says?", "They record the actual amount. It is checked against usable stock, and if it's short nothing is saved (TC-01, TC-15)."),
           ("How is the recipe scaled?", "required = recipe quantity x planned quantity / standard yield, rounded to three decimal places."),
           ("Does the system plan for demand?", "It shows open orders due that day against stock and batches still to make (TC-33). The manager still decides; automatic suggestions are future work.")])

# ================================================================ 15 Problem 4: orders
s = problem(4, "Cake orders get lost", [
    "Special orders have proper fields|size, flavour, design, instructions",
    "Each order follows a fixed path|Received to Collected",
    "Every item is ticked as it's prepared",
], "An order can't be Ready until every item is prepared; then its stock is set aside.",
    "src/services/OrderService.ts  changeStatus()", [
    "export const TRANSITIONS = {",
    "  RECEIVED: [\"CONFIRMED\", \"CANCELLED\"],",
    "  CONFIRMED: [\"IN_PREPARATION\", \"CANCELLED\"],",
    "  IN_PREPARATION: [\"READY_FOR_COLLECTION\", ...],",
    "  READY_FOR_COLLECTION: [\"COLLECTED\", ...],",
    "};",
    "",
    "const waiting = order.items.filter((i) => !i.prepared);",
    "if (waiting.length)",
    "  throw new RuleError(\"Cannot mark Ready for Collection\");",
])
notes(s, "Ahmed", """
Fourth, lost cake orders. A special order now has proper fields for size, flavour, design and instructions. Every
order follows a fixed path, and this table is that path: an order can only move to an allowed next status. Each item
is ticked as it's prepared, and the order can't be Ready until every item is done. At that moment its products leave
stock, so they can't be sold twice.
""", plain="A cake order now moves through fixed stages, like a parcel tracker, and can't skip one.",
    key="The allowed moves are data (TRANSITIONS), so the rule is one table, not scattered if-statements.",
    asked=[("Why take stock at Ready and not when the order is placed?", "Many products are baked on the day, so they don't exist when the order is confirmed. Ready is when they are physically set aside. Cancelling returns them (TC-21)."),
           ("Can an order go backwards?", "No. TRANSITIONS only lists forward moves and cancellation (TC-20)."),
           ("How does a customer see it?", "In the shop, My orders shows each order and its status.")])

# ================================================================ 16 Problem 5: sales and accountability
s = problem(5, "No idea what sells, or who changed what", [
    "A touch-screen till records every sale",
    "Nine reports and a dashboard|sales, best sellers, wastage, expiry and more",
    "Roles and an audit log|prices, cancellations, adjustments",
], "The server works out every total from today's prices, inside one transaction.",
    "src/services/SalesService.ts  recordSale()", [
    "assertCan(actor, \"sales.record\");",
    "const d = saleSchema.parse(input);       // zod",
    "",
    "return prisma.$transaction(async (tx) => {",
    "  // prices come from the database, not the browser",
    "  const total = items.reduce(",
    "    (sum, i) => sum + i.unitPrice * i.quantity, 0);",
    "  const sale = await tx.sale.create({ ... total ... });",
    "  for (const i of items) await changeStock(tx, ...);",
    "});",
])
notes(s, "Firushan", """
Fifth, nobody knew what sold or who changed what. I built the catalogue and the till. Every counter sale is recorded
on a touch screen, feeding nine reports and the dashboard. In the code, the role is checked first, then zod validates
the input. The total is worked out on the server from database prices, never from the browser, and the sale and its
stock change are saved in one transaction. Price changes and cancellations go to the audit log.
""", plain="The till adds up the bill itself from the real price list, so nobody can type in a different price.",
    key="Never trust the browser with money: the server recalculates every total.",
    asked=[("Does the system take payments?", "No. The case study rules out a payment gateway, so we record cash, card or bank transfer for the reports only."),
           ("Why store the unit price on each sale line?", "It's the price charged at the time. If the manager changes a price tomorrow, yesterday's sales and reports must not change (TC-18)."),
           ("What if two products are short?", "changeStock throws on the first one, the whole transaction rolls back, and the message names the product (TC-22).")])

# ================================================================ 17 Divider: how it works
s = divider("04", "How it works", "The tech stack and the database, working together")
notes(s, "Mohamed", "Every fix you've seen runs on the same stack. First, what each name means.")

# ================================================================ 18 Glossary
s = frame("The tools we used, in plain words", kicker="04  How it works")
gloss = [("Next.js", "Web app framework", "builds our pages and runs server code"),
         ("React", "Screen-building library", "every screen, form and the till"),
         ("TypeScript", "JavaScript with types", "mistakes caught before running"),
         ("MySQL", "Relational database", f"stores all {N_TABLES} tables"),
         ("Prisma", "ORM: talks to the database", "one schema; typed queries, transactions"),
         ("zod", "Input validation library", "checks every form on the server"),
         ("bcrypt", "Password hashing", "passwords stored one-way only"),
         ("jose", "Signed tokens (JWT)", "the sign-in session cookie"),
         ("shadcn/ui", "Ready-made UI components", "buttons, dropdowns, date picker"),
         ("Tailwind CSS", "Styling with utility classes", "our colours, spacing, layout"),
         ("Sonner", "Pop-up messages (toasts)", "\"Sale recorded\", error messages"),
         ("Vitest, Playwright", "Test runners", "rule tests; a robot browser")]
cards(s, gloss, 4, Inches(0.8), Inches(1.7), Inches(2.83), Inches(1.55), Inches(0.18), name_size=17, body_size=13.5)
notes(s, "Mohamed", """
Some of these names may be new, so here they are in plain words. Next.js and React build the screens. TypeScript is
JavaScript that catches mistakes before the app runs. MySQL is our database, and Prisma is how our code talks to it.
zod checks every form on the server. bcrypt scrambles passwords one way, and jose signs the session cookie. shadcn and
Tailwind give us the look, Sonner shows the pop-up messages, and Vitest and Playwright test it all.
""", plain="Twelve tools, each with one job. You'll see these names again on the next slides.",
    key="Every tool was chosen for one job; nothing is there for show.",
    asked=[("What is an ORM?", "Object-relational mapping: code talks to tables as objects instead of writing SQL by hand. Prisma generates the SQL, always parameterised."),
           ("What is a JWT?", "A JSON Web Token: a small piece of data (our user id) with a signature. Anyone can read it, but nobody can change it without the server's secret key."),
           ("What is a toast?", "A small message that pops up in the corner for a few seconds, like 'Sale SALE-20261214-0001 recorded.'"),
           ("Why shadcn instead of a component library like Material UI?", "shadcn copies the component code into our project, so we own it and could restyle it to the bakery's colours; it is built on Radix, which handles keyboard and screen-reader access.")],
    tip="Point at each card as you name it. Keep it quick: one breath per pair.")

# ================================================================ 19 Stack at a glance
s = frame("The stack, layer by layer", kicker="04  How it works")
layers = [
    ("Browser", ["React " + major("react"), "shadcn/ui", "Tailwind " + major("tailwindcss"), "Sonner"], "Screens, the till, forms and messages"),
    ("Next.js " + major("next"), ["Middleware", "Server components", "Server actions"], "Sign-in check, pages built on the server"),
    ("Services", ["TypeScript", "zod", "bcryptjs", "jose"], "Every business rule, one class per area"),
    ("Prisma " + major("prisma"), ["Typed queries", "Transactions", "Migrations"], "The only code that talks to the database"),
    ("MySQL 8", ["InnoDB", f"{N_TABLES} tables"], "Keys, constraints, exact decimals"),
]
y = Inches(1.75)
for i, (name, chips, role) in enumerate(layers):
    dark = i == 2
    box(s, Inches(0.8), y, Inches(11.95), Inches(0.82), PANDAN if dark else (TINT if i % 2 == 0 else MIST), MSO_SHAPE.ROUNDED_RECTANGLE, 0.15)
    text(s, Inches(1.1), y, Inches(2.2), Inches(0.82), name, size=19, bold=True, color=WHITE if dark else INK, anchor=MSO_ANCHOR.MIDDLE)
    cx = Inches(3.3)
    for c in chips:
        cx += pill(s, cx, y + Inches(0.23), c, bg=WHITE if not dark else RGBColor(0x2E, 0x84, 0x67), fg=PANDAN if not dark else WHITE) + Inches(0.12)
    text(s, Inches(8.7), y, Inches(3.9), Inches(0.82), role, size=14, color=TINT if dark else SAGE, anchor=MSO_ANCHOR.MIDDLE)
    y += Inches(0.95)
text(s, Inches(0.8), Inches(6.5), Inches(11.8), Inches(0.35),
     [[("Around it: ", True, PANDAN), (f"TypeScript {major('typescript')} and ESLint, Vitest {major('vitest')}, Playwright, Git", False, SAGE)]], size=14)
notes(s, "Shayaan", f"""
Here's how they stack up, top to bottom, all in TypeScript. React draws the screens. Next.js runs on the server: the
middleware checks for a session, pages are built on the server, and forms call server actions directly, so we never
needed a separate API. The green layer is the heart: the service classes hold every rule. Prisma is the only code that
talks to MySQL.
""", plain="The screen at the top, the rulebook in the middle, the filing cabinet at the bottom.",
    key="Rules live in one layer only, the services, so they apply whichever screen you use.",
    asked=[("Why Next.js rather than a separate front end and API?", "Server actions make it one TypeScript project with no API to design and keep in step, and the browser never talks to the database. The cost: no public API for a future mobile app."),
           ("What is a server component?", "A React component that runs on the server: it reads the database and sends finished HTML, so no database code reaches the browser."),
           ("What is a server action?", "A function that runs on the server but is called from a form, like a built-in API endpoint. Ours are all in src/app/actions.ts.")],
    tech=f"Next.js {major('next')} App Router, React {major('react')}, Prisma {major('prisma')}, MySQL 8 (MariaDB 10.6+ also works), Tailwind CSS {major('tailwindcss')}, zod {major('zod')}.")

# ================================================================ 20 One pattern
s = frame("Every change follows one pattern", kicker="04  How it works")
for i, (t, sub) in enumerate([("Check the role", "assertCan against one permission table"), ("Validate the input", "zod: wrong data never reaches the database"),
                              ("One transaction", "all the changes are saved, or none"), ("Record who did it", "audit entry in the same transaction")]):
    step(s, Inches(0.8), Inches(2.0) + Inches(1.05) * i, i + 1, t, sub, size=19)
code(s, Inches(6.45), Inches(1.85), Inches(6.3), "src/services/*.ts  the shape of every method", [
    "static async change(actor: Actor, input: unknown) {",
    "  assertCan(actor, \"area.permission\");     // 1",
    "  const d = schema.parse(input);           // 2",
    "",
    "  await prisma.$transaction(async (tx) => {  // 3",
    "    // a broken rule throws RuleError,",
    "    // and everything rolls back",
    "    await AdminService.audit(tx, actor, ...); // 4",
    "  });",
    "}",
])
text(s, Inches(0.8), Inches(6.35), Inches(5.4), Inches(0.5), "The screen can be bypassed. The service can't.", size=16, bold=True, color=PANDAN)
notes(s, "Shayaan", """
Every service method follows the same four steps. Check the role. Validate the input with zod. Make every change in
one database transaction, so if a rule fails, nothing is half saved. And write the audit entry in that same
transaction, so there's never a change without its record. Anyone can bypass a screen, but not the service.
""", plain="Who are you? Is this sensible? Do it all or nothing. Write down who did it.",
    key="A transaction means all or nothing: a sale and its stock change can never be half saved.",
    asked=[("What is a transaction?", "A group of database changes that either all happen (commit) or none do (rollback)."),
           ("What happens if the server crashes mid-sale?", "The transaction never commits, so MySQL rolls it back. Either the whole sale exists or none of it."),
           ("Why not put the rules in database triggers?", "One place, one language: rules return clear messages and are tested directly. A CHECK constraint on stock would be a cheap extra safeguard."),
           ("What is RuleError?", "Our error type for a broken business rule. The server action catches it and shows its message to the user; any other error shows a generic message.")])

# ================================================================ 21 Database: why MySQL and Prisma
s = frame("Database: MySQL 8 with Prisma", kicker="04  How it works")
heading(s, Inches(0.8), Inches(1.85), Inches(5.4), "Why MySQL")
bullets(s, Inches(0.8), Inches(2.35), Inches(5.4), Inches(2.2), [
    "Bakery data is relational|products, recipes, batches, orders",
    "Real transactions|a sale and its stock change together",
    "Exact decimals, keys, unique codes",
], size=17, gap=8)
heading(s, Inches(0.8), Inches(4.4), Inches(5.4), "Why Prisma")
bullets(s, Inches(0.8), Inches(4.9), Inches(5.4), Inches(2.0), [
    "One schema file|gives the tables and typed code",
    "Migrations kept in Git",
    "Queries are always parameterised",
], size=17, gap=8)
code(s, Inches(6.45), Inches(1.85), Inches(6.3), "prisma/schema.prisma  (shortened)", [
    "model Product {",
    "  id           Int     @id @default(autoincrement())",
    "  code         String  @unique @db.VarChar(20)",
    "  sellingPrice Decimal @db.Decimal(10, 2)",
    "  stockQty     Int     @default(0)",
    "  category     ProductCategory @relation(...)",
    "",
    "  @@index([categoryId, isActive])",
    "  @@map(\"products\")",
    "}",
], size=12.5)
notes(s, "Mohamed", """
We chose MySQL because a bakery's data is relational: a recipe links products to ingredients, an order links
customers to products. It gives us real transactions, exact decimals for money, foreign keys and unique codes. Prisma
sits on top: we describe each table once, like this product model, and Prisma creates the migration SQL and typed
code. Its queries are always parameterised, which blocks SQL injection.
""", plain="MySQL is the filing cabinet; Prisma is the clerk who files and fetches things for us, always the same safe way.",
    key="Relational data plus transactions is exactly what a stock system needs.",
    asked=[("Why not NoSQL, like MongoDB?", "The data is highly related and every stock change needs a transaction across several tables; foreign keys and unique constraints are built in to a relational database."),
           ("What is a migration?", "A versioned SQL file that changes the database structure. We have two in prisma/migrations, applied with prisma migrate deploy, so every machine's database matches."),
           ("What does @unique do?", "Creates a unique index: MySQL refuses a second row with the same value, like two products with the same code (TC-08)."),
           ("Does Prisma hide the SQL?", "It generates it, but the migration SQL is in the repository and the report's Appendix C, so the real table definitions are visible.")],
    tech="InnoDB storage engine; utf8mb4. Prisma 6 client generated on npm install (postinstall). DATABASE_URL and SESSION_SECRET come from .env, which is never committed.")

# ================================================================ 22 Database design
s = frame(f"{N_TABLES} tables, designed to stay correct", kicker="04  How it works")
groups = [("Access", "users, audit_logs, system_settings"), ("Catalogue", "product_categories, products, product_images"),
          ("Inventory", "suppliers, ingredients, deliveries, batches, stock_movements"), ("Production", "recipes, recipe_ingredients, production_batches, usage"),
          ("Orders", "customers, customer_orders, order_items"), ("Sales", "sales, sale_items")]
for i, (name, tables) in enumerate(groups):
    x = Inches(0.8) + Inches(2.55) * (i % 3)
    y = Inches(1.85) + Inches(2.15) * (i // 3)
    box(s, x, y, Inches(2.4), Inches(2.0), TINT if (i + i // 3) % 2 == 0 else MIST, MSO_SHAPE.ROUNDED_RECTANGLE, 0.06)
    text(s, x + Inches(0.25), y + Inches(0.2), Inches(2.0), Inches(0.4), name, size=18, bold=True, color=PANDAN)
    text(s, x + Inches(0.25), y + Inches(0.7), Inches(2.0), Inches(1.2), tables, size=12.5, color=SAGE)
heading(s, Inches(8.65), Inches(1.85), Inches(4.1), "Settings that matter")
bullets(s, Inches(8.65), Inches(2.4), Inches(4.1), Inches(4.4), [
    "Money: Decimal(10,2)|never floating point",
    "Quantities: Decimal(12,3)|to the gram",
    "Dates at UTC midnight|no day shift",
    f"{N_INDEXES} indexes, {N_UNIQUE} unique keys|fast and correct",
    "Normalised to 3NF|a few chosen exceptions",
], size=16, gap=9)
notes(s, "Mohamed", f"""
Here are the {N_TABLES} tables by area: seventeen from the case study, plus an audit log, settings and product photos.
Money is a fixed decimal, never floating point, so totals don't drift. Dates are stored at midnight UTC so they never
shift a day. {N_INDEXES} indexes make lookups fast, and {N_UNIQUE} unique keys stop duplicates. It's in third normal
form, with a few exceptions we chose, like storing current stock for speed.
""", plain="Each fact is stored once, money is exact to the penny, and the database itself refuses duplicates.",
    key="The database enforces what it's good at (keys, uniqueness, types); the services enforce the business rules.",
    asked=[("Is it in third normal form?", "Mostly. Each fact is stored once and many-to-many links have their own tables. Chosen exceptions: stored stock and totals (speed, fixed record), line unit prices (the price when sold), and production_batches keeping product_id as well as recipe_id (reporting)."),
           ("Why Decimal and not float?", "Floats can't store most decimal fractions exactly, so 0.1 + 0.2 isn't 0.3. Decimal(10,2) stores pence exactly."),
           ("Which indexes did you use?", "Every foreign key plus the columns we filter on: expiry date, delivery date, sale date, order status with collection time, production date with status, and stock movements by ingredient, product or type with time. Unique keys on codes, references, usernames, phone numbers and pairs like (recipe, ingredient)."),
           ("What is a surrogate key?", "An auto-increment id used as the primary key, so business codes can change without breaking foreign keys.")],
    tech="Composite unique keys: (ingredientId, batchNumber), (recipeId, ingredientId), (batchId, ingredientId), (orderId, productId), (saleId, productId).")

# ================================================================ 23 One sale through the stack
s = frame("Following one sale through the stack", kicker="04  How it works")
flow = [("Tap the tiles", "the cart lives in the browser", "React"), ("Press Record sale", "the form calls a server action", "Next.js"),
        ("Who is this?", "the session cookie is verified", "jose"), ("Allowed and valid?", "role and input checked", "zod"),
        ("Save it all at once", "sale, lines, stock, movements", "Prisma"), ("Redraw the page", "fresh stock figures", "Next.js"),
        ("Tell the user", "\"Sale SALE-... recorded.\"", "Sonner")]
for i, (t, sub, tag) in enumerate(flow):
    step(s, Inches(0.8), Inches(1.75) + Inches(0.72) * i, i + 1, t, sub, tag)
code(s, Inches(6.45), Inches(1.85), Inches(6.3), "src/app/actions.ts  recordSale()", [
    "export async function recordSale(fd: FormData) {",
    "  return run(async (actor) => {    // 3: jose",
    "    const sale = await SalesService",
    "      .recordSale(actor, fields(fd)); // 4, 5",
    "    return `Sale ${sale.reference} recorded.`;",
    "  });",
    "}",
    "",
    "// run(): after the change",
    "revalidatePath(\"/\", \"layout\");     // 6",
])
notes(s, "Firushan", """
Here's one counter sale travelling through the stack. React keeps the cart in the browser. Pressing Record sale calls
this server action. It reads the session cookie with jose to know who it is. The sales service checks the role and
validates with zod. Prisma saves the sale, its lines and the stock change in one transaction. Next.js redraws the page
with the new stock, and Sonner confirms it. All in a fraction of a second.
""", plain="Tap, press, and in under a second the sale is checked, saved, the stock drops and you get a message.",
    key="Every technology from the glossary appears in this one journey.",
    asked=[("What if stock runs out halfway through a sale?", "changeStock throws, the transaction rolls back, nothing is saved, and the toast shows the reason."),
           ("What does revalidatePath do?", "Tells Next.js the data changed, so the next render of the page reads fresh figures from the database."),
           ("How is the sale reference made?", "nextReference() builds SALE-YYYYMMDD-NNNN from the last reference that day, inside the transaction. The reference column is unique, so a clash is refused rather than duplicated.")])

# ================================================================ 24 Sign-in through the stack
s = frame("Following a sign-in through the stack", kicker="04  How it works")
flow = [("Enter username and password", "the login form posts to the server", "React"), ("Check the password", "compared with the stored hash", "bcrypt"),
        ("Issue a session", "signed token, valid for 8 hours", "jose"), ("Store it safely", "httpOnly cookie, hidden from scripts", "Next.js"),
        ("Every request after", "no valid cookie: back to sign-in", "middleware"), ("Every page", "wrong role: access denied", "requireUser")]
for i, (t, sub, tag) in enumerate(flow):
    step(s, Inches(0.8), Inches(1.8) + Inches(0.8) * i, i + 1, t, sub, tag, size=16)
code(s, Inches(6.45), Inches(1.85), Inches(6.3), "src/middleware.ts", [
    "export async function middleware(req: NextRequest) {",
    "  const token = req.cookies.get(\"sbms_session\")?.value;",
    "  try {",
    "    if (!token) throw new Error(\"no session\");",
    "    await jwtVerify(token, secret);   // jose",
    "    return NextResponse.next();",
    "  } catch {",
    "    return NextResponse.redirect(\"/login\");",
    "  }",
    "}",
], size=12.5)
notes(s, "Firushan", """
And a sign-in. The password is compared with a bcrypt hash; we never store the password itself. If it matches, jose
signs a session token that lasts eight hours, kept in a cookie that page scripts can't read. Then this middleware runs
before every request: no valid cookie, back to sign-in. Each page checks the role, and each service checks it again.
""", plain="Your password is never stored, only a scrambled fingerprint of it. After that, a signed pass gets you in for eight hours.",
    key="Three gates: the middleware (are you signed in?), the page (is it your job?), the service (are you allowed to do this?).",
    asked=[("What is hashing?", "A one-way scramble. We can check a password against the hash, but nobody can turn the hash back into the password."),
           ("Why bcrypt and not SHA-256?", "SHA-256 is fast, so attackers can try billions of guesses a second. bcrypt is deliberately slow and salted (cost 10)."),
           ("What is a salt?", "Random data mixed in before hashing, so two people with the same password get different hashes and pre-computed tables don't work."),
           ("What stops password guessing?", "Only bcrypt's slowness for now; there's no lock-out after failed attempts. That is future work."),
           ("What if an account is deactivated mid-session?", "currentUser() reads the user on every request and refuses an inactive one, so it takes effect at once.")],
    tech="Cookie sbms_session: httpOnly, SameSite=Lax, Secure in production, 8-hour expiry; token signed HS256 with SESSION_SECRET. Sign-in gives the same message for an unknown username and a wrong password.")

# ================================================================ 25 Tools behind the scenes
s = frame("The tools behind the scenes", kicker="04  How it works")
cards(s, [("TypeScript + ESLint", "mistakes caught before the app runs"), ("Prisma Migrate", "every schema change kept in Git"),
          ("Seed script", "45 days of sample data that checks itself"), (f"Vitest {major('vitest')}", f"{N_UNIT} rule tests on a separate test database"),
          ("Playwright", f"{N_UI} browser checks as all six roles"), ("Git and GitHub", "one shared repository for all four of us")],
      3, Inches(0.8), Inches(1.95), Inches(3.75), Inches(2.05), Inches(0.25), name_size=20, body_size=15)
notes(s, "Ahmed", f"""
Behind the app are the tools that kept it correct. TypeScript and ESLint catch mistakes before anything runs. Prisma
Migrate keeps every database change in Git. A seed script builds forty-five days of bakery data and checks stock adds
up. Vitest runs {N_UNIT} rule tests on a separate test database, and Playwright clicks through as all six roles.
""", plain="Robots that check our work every time we change something.",
    asked=[("Unit tests or integration tests?", "Strictly integration: they call the real services against a real MySQL test database (sbms_test) with no mocks, so transactions and rollback are tested too."),
           ("Why a separate test database?", "Tests create and refuse records; they must never touch the working data. The test setup applies the migrations and the seed to sbms_test before each run."),
           ("What does the seed check?", "Before writing, it checks every ingredient balance matches its batches and no product stock is negative; otherwise it stops with an error.")])

# ================================================================ 26 Divider: result
s = divider("05", "The result", "What we proved, and what comes next")
notes(s, "Ahmed", "Finally, what we can prove.")

# ================================================================ 27 Results
s = frame("What we can prove", kicker="05  The result")
stats = [(f"{N_UNIT_PASS}/{N_UNIT}", "rule tests pass"), (f"{N_UI_PASS}/{N_UI}", "browser checks pass"), (str(PAGES), "pages, no errors"), (str(REFUSED), "out-of-role requests refused")]
for i, (big, label) in enumerate(stats):
    x = Inches(0.8) + Inches(3.0) * i
    box(s, x, Inches(1.85), Inches(2.8), Inches(1.6), TINT if i < 2 else MIST, MSO_SHAPE.ROUNDED_RECTANGLE, 0.08)
    text(s, x + Inches(0.25), Inches(1.98), Inches(2.4), Inches(0.8), big, size=34, bold=True, color=PANDAN)
    text(s, x + Inches(0.25), Inches(2.85), Inches(2.4), Inches(0.5), label, size=14, bold=True)
pairs = [("Stock is never right", "Stock moves only by recorded events"), ("Ingredients expire unnoticed", "Batches with expiry, earliest used first"),
         ("Production planned blind", "Shortfalls shown, short batches blocked"), ("Cake orders get lost", "Structured orders on a fixed path"),
         ("No idea what sells", "Every sale recorded, nine reports, audit log")]
for i, (before, after) in enumerate(pairs):
    y = Inches(3.8) + Inches(0.58) * i
    text(s, Inches(0.8), y, Inches(4.8), Inches(0.5), before, size=16, color=SAGE, anchor=MSO_ANCHOR.MIDDLE)
    a = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(5.7), y + Inches(0.14), Inches(0.4), Inches(0.22))
    a.fill.solid()
    a.fill.fore_color.rgb = PANDAN
    a.line.fill.background()
    text(s, Inches(6.4), y, Inches(6.3), Inches(0.5), after, size=16, bold=True, anchor=MSO_ANCHOR.MIDDLE)
notes(s, "Ahmed", f"""
All {N_UNIT} business-rule tests pass, each calling a service as a real user and then checking the database. All
{N_UI} browser checks pass: {PAGES} pages with no errors, and all {REFUSED} attempts to open a page outside a role were
refused. And each of the five problems now has a fix the system enforces, not one that relies on people remembering.
""", plain="Every rule is tested automatically, and every problem from the start now has a fix.",
    asked=[("How do you know the tests test the right things?", "Each was written from a requirement, not from the code: TC-01 to TC-06 are the template scenarios and every business rule maps to at least one test. Weakness: we didn't measure code coverage."),
           ("What didn't you test?", "Load and concurrency with many users, real bakery staff, and every combination of input; accessibility was designed for but not audited with a tool.")])

# ================================================================ 28 Limitations
s = frame("Limitations and next steps", kicker="05  The result")
heading(s, Inches(0.8), Inches(1.85), Inches(5.6), "Limitations")
bullets(s, Inches(0.8), Inches(2.4), Inches(5.6), Inches(4.2), [
    "Runs locally, with sample data",
    "Not yet used by real bakery staff",
    "No row lock on simultaneous sales",
    "No report export, no sign-in lock-out",
], size=19)
heading(s, Inches(6.9), Inches(1.85), Inches(5.8), "Next steps")
bullets(s, Inches(6.9), Inches(2.4), Inches(5.8), Inches(4.2), [
    "Hosting with HTTPS and nightly backups",
    "Row lock or check constraint on stock",
    "A trial with bakery staff",
    "Report export and purchase suggestions",
], size=19)
notes(s, "Mohamed", """
To be honest about the limits: it's only run locally with sample data, real staff haven't used it, and there's the
simultaneous-sale gap. There's no report export or sign-in lock-out. Next would be hosting with HTTPS and backups, the
stock lock, and a trial with real staff. Firushan will show it working.
""", key="These are decisions and known gaps, not surprises. Say them plainly, don't apologise.",
    asked=[("Could the bakery use it tomorrow?", "Not safely: it needs hosting with HTTPS, tested backups, the demo accounts removed and a sign-in lock-out first."),
           ("How would it cope with a second branch?", "There is no branch in the schema. It would need a branch table and a branch key on stock, batches, orders and sales.")])

# ================================================================ 29 Live demo
s = frame("Live demo", kicker="About 10 minutes")
demo = [("manager", "Dashboard: alerts and today's sales"), ("inventory", "Record a delivery: a batch with expiry"), ("baker", "Batch refused: ingredients short"),
        ("baker", "Finalise a batch: stock goes up"), ("sales", "Counter sale: stock goes down"), ("sales", "Order refused: item not prepared"),
        ("customer", "Order online, track it"), ("manager", "Write-off and reports"), ("sales", "Reports: access denied")]
for i, (login, what) in enumerate(demo):
    col, row = i // 5, i % 5
    x = Inches(0.8) + Inches(6.1) * col
    y = Inches(1.85) + Inches(0.95) * row
    box(s, x, y, Inches(1.6), Inches(0.62), PANDAN, MSO_SHAPE.ROUNDED_RECTANGLE, 0.3)
    text(s, x, y, Inches(1.6), Inches(0.62), login, size=15, bold=True, color=WHITE, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    text(s, x + Inches(1.85), y, Inches(4.1), Inches(0.62), what, size=17, anchor=MSO_ANCHOR.MIDDLE)
notes(s, "Firushan", """
Now you'll see each fix from the user's side. I'll sign in as different roles, following the order of the problems,
and each of us will speak about our own module as it comes up.
""", tip="The full demo script, with what to click and what to say, is in docs/presentation/presentation_notes.md. If something fails, say so calmly and keep talking through the steps; don't debug live.")

# ================================================================ 30 Questions
s = prs.slides.add_slide(BLANK)
box(s, 0, 0, W, H, NIGHT)
box(s, Inches(0.9), Inches(2.6), Inches(0.62), Inches(0.62), YOLK, MSO_SHAPE.ROUNDED_RECTANGLE)
text(s, Inches(0.9), Inches(3.45), Inches(11), Inches(1.0), "Questions", size=50, bold=True, color=WHITE)
text(s, Inches(0.9), Inches(4.5), Inches(11.5), Inches(0.6), "Each of us answers for the part we built.", size=20, color=TINT)
s.title_text = "Questions"
notes(s, "Firushan", "Thank you. We're happy to take your questions; each of us will answer for the part we built.",
      tip="Shayaan chairs: repeat each question, then hand it to its owner (see tough_questions.md). Answer in three parts: the decision, the reason, where it is.")


# ================================================================ timings, notes and run sheet
def mmss(sec):
    return f"{int(sec) // 60}:{int(sec) % 60:02d}"


clock, rows = 0, []
for i, n in enumerate(NOTES, 1):
    words = len(n["say"].split())
    secs = round((words / WPM * 60 + GAP) / 5) * 5
    start, clock = clock, clock + secs
    body = [f"PRESENTER: {TEAM[n['presenter']]} | {mmss(start)} - {mmss(clock)}"]
    if n["plain"]:
        body.append(f"PLAIN VERSION:\n{n['plain']}")
    body.append(f"SAY:\n\"{n['say']}\"")
    if n["key"]:
        body.append(f"KEY POINT:\n{n['key']}")
    if n["asked"]:
        body.append("IF ASKED:\n" + "\n".join(f"- {q} {a}" for q, a in n["asked"]))
    if n["tech"]:
        body.append(f"TECHNICAL DETAIL:\n{n['tech']}")
    if n["tip"]:
        body.append(f"TIP:\n{n['tip']}")
    n["slide"].notes_slide.notes_text_frame.text = "\n\n".join(body)
    rows.append((mmss(start), i, n["slide"].title_text, TEAM[n["presenter"]], words))
TALK = clock

out = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HERE / "SBMS_Presentation.pptx"  # optional: another output path
prs.save(out)

# ---------------------------------------------------------------- presentation_notes.md
demo_start = TALK
timing = "\n".join(f"| {t} | {n} | {title} | {who} |" for t, n, title, who, _ in rows)
timing += f"\n| {mmss(demo_start)} | {len(prs.slides) - 1} | Live demo (script below) | Firushan drives, owners talk |"
timing += f"\n| {mmss(demo_start + 600)} | {len(prs.slides)} | Questions | All four, Shayaan chairs |"
per = {}
for _, _, _, who, words in rows:
    per[who] = per.get(who, 0) + words
NOTES_MD = f"""# SBMS presentation: notes for the team

Generated by `docs/presentation/build_presentation.py`; edit the script, not this file.

Slides: `docs/presentation/SBMS_Presentation.pptx` ({len(prs.slides)} slides). The speaker notes on each slide give the
presenter and the time, then a plain version, what to say, the key point, likely questions with answers, technical
detail and tips. Only the "SAY" part is spoken; the rest is for preparing and for questions.

Answers to the hard questions, and the simple ones about each technology: `docs/presentation/tough_questions.md`.

## Timing (15-minute talk, 10-minute demo, then questions)

Times come from the spoken words at {WPM} words a minute plus {GAP} seconds a slide. The talk runs to about
{mmss(TALK)}.

| Time | Slide | Part | Presenter |
|---|---|---|---|
{timing}

Speaking time per person: {", ".join(f"{k} about {v / WPM:.1f} min" for k, v in per.items())}.

If you are running late, shorten slide 18 (the glossary) and the "How it works" part; never cut the five problem
slides or the sprints.

## Before the presentation (the evening before, and again 15 minutes before)

1. Reset the sample data so every record in the demo is as this script expects: `npm run db:seed`. Seeding builds
   "today" from the date it runs, so reseed **on the day of the presentation**.
2. Start the app with `npm run dev`, open <http://localhost:3000> and sign in once as `admin`, so the first pages are
   already compiled. A cold page can take 20 to 30 seconds the first time.
3. Open these pages once as `manager` to warm them up: Dashboard, Ingredients, Production, Customer Orders, Counter
   Sales, Product Catalogue, Reports. Then open the shop once as `customer`.
4. **Do a full dry run** of the demo below, then reseed. Steps 2, 4 and 7 add new records, so check the wording of
   those forms on your machine.
5. Do not run `python tests/ui_check.py` after reseeding: it records sales and orders and changes the demo data.
6. Browser zoom 125%; close every other tab. Keep the slides open in a second window to return to the Questions slide.

Logins (local demo only, password `Bakery@123` for all): `admin`, `manager`, `baker`, `sales`, `inventory`, `customer`.

## Demo script (about 10 minutes, from {mmss(demo_start)})

Firushan drives the laptop; whoever built the module says the line. Sign out between steps with the icon at the
bottom of the sidebar.

**1. Dashboard (Mohamed, about 1 min).** Sign in as `manager` (Mariyam Shifa). Point at the alert cards (low stock,
near expiry, expired), today's sales and the seven-day chart. Say: "Everything the manager used to chase on paper is
on one screen."

**2. A delivery (Mohamed, 1.5 min).** Sign in as `inventory`. Ingredients: note the **Bread flour** stock. Record a
delivery from **Maldives Flour Mills**: Bread flour, 25 kg, any batch number, expiry three months ahead. Back on
Ingredients, Bread flour has risen by 25 kg and the new batch shows under Batches with its expiry. Say: "Each delivery
line is a batch with its own expiry, and stock changed because something happened."

**3. Batch refused (Shayaan, 1 min).** Sign in as `baker` (Ibrahim Naseer). Production: on today's plan, point at
**Start** greyed out on **Chocolate Fudge Cake (1 kg)** (40 units), press **Open**. A red "Insufficient stock" box:
cocoa powder needs 4 kg with 2.3 kg available; whipping cream needs 10 L with 3.8 L available. Say: "The plan checks
the recipe against usable stock, and the service refuses it too."

**4. Batch finalised (Shayaan, 1.5 min).** Still `baker`. Open the **Dinner Rolls (pack of 6)** batch (In Progress,
24 units). Record 24 produced and the amount of each ingredient used (the recipe amounts), finalise. Product
Catalogue: Dinner Rolls stock is up by 24. Say: "Ingredients came out earliest expiry first, and the rolls went into
stock, in one transaction."

**5. Counter sale (Firushan, 1 min).** Sign in as `sales` (Fathimath Nisha). Counter Sales: tap **White Sandwich
Loaf** twice, **Cash**, **Record sale**. The tile goes from 29 to 27; total MVR 50.00; a toast confirms it. Say: "The
total comes from the server, and stock fell in the same transaction."

**6. Order refused (Ahmed, 1 min).** Still `sales`. Customer Orders: open **Khadheeja Latheef's** order (In
Preparation, collection today 18:00), press **Mark as Ready for Collection**. Refused: "1 item(s) not confirmed as
prepared (Chocolate Chip Cookies (pack of 6))." Say: "Ready is when stock is set aside, so every item must be
prepared first."

**7. Customer order (Ahmed, 1 min).** Sign in as `customer` (Aminath Leena). My orders shows her Custom Celebration
Cake and its status. Place a small order, for example two croissants for tomorrow; it appears as Received. Say:
"Customers order online; staff see the same order with a reference."

**8. Write-off and reports (Mohamed, 1 min).** Sign in as `manager`. Product Catalogue: **Write off** Butter Cookies
(pack of 6), quantity 2, reason "Unsold at closing": stock 27 to 25. Reports: **Wastage** (the write-off with its
reason), then **Best sellers**. Say: "Waste is recorded with a reason and audited; the reports show what sells."

**9. Access denied (Firushan, 30 s).** Sign in as `sales`, type `localhost:3000/reports`: the Access denied page.
Say: "The server checks the role, so a direct request can't get round it."

Spare time: as `admin`, open the **Audit Log** and show the write-off from step 8 with who did it and when.

**Running over:** drop step 7 first, then step 1. **The data isn't as described:** describe what is on screen; the
numbers change, the rule doesn't. **The app won't start:** say so plainly and open the screenshots in
`docs/screenshots/` (for example `12b-counter-sale-entry.png`, `09b-batch-insufficient-stock.png`,
`11c-order-ready-blocked.png`). Afterwards run `npm run db:seed` again.

## Key numbers

- 6 roles; {N_TABLES} database tables (17 from the case study, plus audit_logs, system_settings, product_images);
  {N_INDEXES} indexes and {N_UNIQUE} unique keys; 2 migrations.
- 8 functional requirements (FR-01 to FR-08), 14 business rules (BR-01 to BR-14), 8 non-functional requirements
  (NFR-01 to NFR-08), 6 screens (GUI-1 to GUI-6).
- Project: 1 June to 6 December 2026; analysis, design, 5 three-week sprints, 2 weeks testing, 2 weeks review;
  27 Monday meetings; 5 defects fixed in testing.
- Tests: {N_UNIT_PASS} of {N_UNIT} business-rule tests pass (Vitest, real MySQL test database); {N_UI_PASS} of {N_UI}
  browser checks pass (Playwright, all six roles); {PAGES} pages opened with no errors; {REFUSED} out-of-role
  requests refused.
- Sample data: 45 simulated days.
- Security: bcrypt (cost 10), 8-hour signed session cookie (httpOnly, SameSite=Lax), permissions checked on the
  server, audit log.

## Who answers what in questions

| Topic | Owner |
|---|---|
| Architecture, database design, normalisation, indexes, security, production | Shayaan |
| Catalogue, counter sales, concurrency at the till, roles | Firushan |
| Stock, batches and expiry, transactions and consistency, reports, the tech glossary | Mohamed |
| Requirements, Scrum and sprints, testing, orders, documentation | Ahmed |

Shayaan repeats each question, then hands it to its owner. Answer in three parts: the decision, the reason, and where
it is in the code or report. Full answers: `docs/presentation/tough_questions.md`.
"""
(HERE / "presentation_notes.md").write_text(NOTES_MD, encoding="utf-8")

print(f"Saved {out}   facts: {FACTS}")
for t, n, title, who, words in rows:
    print(f"{t:>5}  {n:>2}  {who:<24} {words:>3} words  {title}")
print(f"Talk ends at {mmss(TALK)} ({sum(r[4] for r in rows)} spoken words); per person:", {k: f"{v / WPM:.1f} min" for k, v in per.items()})
