"""Builds a short summary of the project: six slides, a few minutes to read or present.

Usage: python docs/presentation/build_summary.py
Writes docs/presentation/SBMS_Summary.pptx. Numbers are read from the repository, so rebuild after running the tests.
Same look as SBMS_Presentation.pptx (build_presentation.py): the app's pandan and yolk colours, Segoe UI.
"""
import json
import re
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

HERE = Path(__file__).parent
ROOT = HERE.parent.parent

rules = json.loads((ROOT / "tests/test_results.json").read_text())
N_UNIT = sum(len(f["assertionResults"]) for f in rules["testResults"])
N_UNIT_PASS = sum(1 for f in rules["testResults"] for a in f["assertionResults"] if a["status"] == "passed")
UI = json.loads((ROOT / "tests/ui_results.json").read_text())
N_UI, N_UI_PASS = len(UI), sum(1 for u in UI if u["result"] == "Pass")
N_TABLES = len(re.findall(r"^model ", (ROOT / "prisma/schema.prisma").read_text(), re.M))

PANDAN, NIGHT, YOLK = RGBColor(0x1E, 0x6B, 0x52), RGBColor(0x0F, 0x3B, 0x2E), RGBColor(0xF4, 0xB7, 0x40)
INK, SAGE, TINT = RGBColor(0x17, 0x21, 0x1C), RGBColor(0x5D, 0x6B, 0x64), RGBColor(0xE3, 0xF0, 0xE9)
MIST, LINE, WHITE = RGBColor(0xF5, 0xF8, 0xF6), RGBColor(0xD5, 0xE0, 0xDA), RGBColor(0xFF, 0xFF, 0xFF)
FONT, FONT_BOLD = "Segoe UI", "Segoe UI Semibold"

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]
W, H = prs.slide_width, prs.slide_height


def box(slide, x, y, w, h, color, shape=MSO_SHAPE.RECTANGLE, radius=None):
    s = slide.shapes.add_shape(shape, x, y, w, h)
    s.fill.solid()
    s.fill.fore_color.rgb = color
    s.line.fill.background()
    s.shadow.inherit = False
    if radius is not None:
        s.adjustments[0] = radius
    return s


def text(slide, x, y, w, h, runs, size=20, color=INK, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, spacing=1.1):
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
            r.font.size, r.font.name, r.font.color.rgb = Pt(size), FONT_BOLD if b else FONT, c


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


def heading(slide, x, y, w, label):
    text(slide, x, y, w, Inches(0.4), label, size=18, bold=True, color=PANDAN)


def notes(slide, spoken):
    slide.notes_slide.notes_text_frame.text = " ".join(spoken.split())


def frame(title, number):
    s = prs.slides.add_slide(BLANK)
    box(s, 0, 0, W, H, WHITE)
    box(s, 0, 0, Inches(0.28), H, NIGHT)
    box(s, Inches(0.08), Inches(0.62), Inches(0.12), Inches(0.12), YOLK, MSO_SHAPE.ROUNDED_RECTANGLE)
    text(s, Inches(0.8), Inches(0.42), Inches(11.8), Inches(0.7), title, size=32, bold=True)
    line = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(0.8), Inches(6.92), W - Inches(0.6), Inches(6.92))
    line.line.color.rgb = LINE
    text(s, Inches(0.8), Inches(7.0), Inches(6), Inches(0.3), "Sunrise Bakery Management System: summary", size=11, color=SAGE)
    text(s, W - Inches(1.6), Inches(7.0), Inches(1.0), Inches(0.3), str(number), size=11, color=SAGE, align=PP_ALIGN.RIGHT)
    return s


# ---------------------------------------------------------------- 1 Title
s = prs.slides.add_slide(BLANK)
box(s, 0, 0, W, H, NIGHT)
box(s, Inches(0.9), Inches(1.0), Inches(0.62), Inches(0.62), YOLK, MSO_SHAPE.ROUNDED_RECTANGLE)
text(s, Inches(1.7), Inches(1.02), Inches(8), Inches(0.6), "Sunrise Bakery", size=24, bold=True, color=WHITE, anchor=MSO_ANCHOR.MIDDLE)
text(s, Inches(0.9), Inches(2.4), Inches(11.5), Inches(1.6), ["Sunrise Bakery", "Management System"], size=48, bold=True, color=WHITE, spacing=0.95)
text(s, Inches(0.9), Inches(4.15), Inches(11.5), Inches(0.5), "Project summary: UFCF7S-30-2 Systems Development, group project", size=20, color=TINT)
text(s, Inches(0.9), Inches(5.2), Inches(11.5), Inches(1.0),
     "Shayaan Rasheed, Ismail Firushan Mohamed, Mohamed Shafie, Ahmed Razan Ali Naseer", size=17, color=WHITE)
notes(s, "A short summary of the Sunrise Bakery Management System, our group project for Systems Development.")

# ---------------------------------------------------------------- 2 Problem and solution
s = frame("The problem and our answer", 2)
heading(s, Inches(0.8), Inches(1.5), Inches(5.6), "Before")
bullets(s, Inches(0.8), Inches(2.05), Inches(5.6), Inches(4.6), [
    "Paper forms and spreadsheets",
    "Stock right only when someone updates it",
    "Expiry dates and cake orders lost",
    "No view of what sells",
])
box(s, Inches(6.9), Inches(1.4), Inches(5.8), Inches(3.6), TINT, MSO_SHAPE.ROUNDED_RECTANGLE, 0.05)
heading(s, Inches(7.25), Inches(1.7), Inches(5.1), "After: one web system")
bullets(s, Inches(7.25), Inches(2.25), Inches(5.1), Inches(4.2), [
    "Stock that updates itself",
    "Expiry tracked by batch",
    "Orders and sales recorded once",
    "Rules the system enforces",
    "Reports for managers",
])
notes(s, """The bakery ran on paper and spreadsheets, so stock was rarely right, expiry dates and cake orders got lost,
and nobody could see what sold. We built one web system where stock updates itself and the rules are enforced.""")

# ---------------------------------------------------------------- 3 What it does
s = frame("What it does", 3)
areas = [("Catalogue", "products, prices, photos"), ("Inventory", "suppliers, deliveries, expiry"), ("Production", "recipes, daily plan, batches"),
         ("Orders", "customer and special cake orders"), ("Counter sales", "touch-screen till"), ("Reports", "dashboard and nine reports")]
for i, (name, what) in enumerate(areas):
    x = Inches(0.8) + Inches(4.0) * (i % 3)
    y = Inches(1.5) + Inches(1.55) * (i // 3)
    box(s, x, y, Inches(3.75), Inches(1.35), MIST if i % 2 else TINT, MSO_SHAPE.ROUNDED_RECTANGLE, 0.08)
    text(s, x + Inches(0.25), y + Inches(0.2), Inches(3.3), Inches(0.45), name, size=20, bold=True, color=PANDAN)
    text(s, x + Inches(0.25), y + Inches(0.72), Inches(3.3), Inches(0.5), what, size=15, color=SAGE)
heading(s, Inches(0.8), Inches(4.8), Inches(11.8), "Six roles, each sees only their job")
text(s, Inches(0.8), Inches(5.35), Inches(11.8), Inches(1.2),
     "Administrator, Bakery Manager, Production Staff, Sales Staff, Inventory Staff and Customer", size=19)
notes(s, """It covers six areas, from the catalogue to reports, for six roles. Each role sees only the screens for its
job, and the server checks every request against one permission table.""")

# ---------------------------------------------------------------- 4 How it is built
s = frame("How it is built", 4)
heading(s, Inches(0.8), Inches(1.5), Inches(5.6), "Tech stack")
bullets(s, Inches(0.8), Inches(2.05), Inches(5.6), Inches(4.7), [
    "Next.js 15, React 19|TypeScript throughout",
    "MySQL 8 with Prisma 6",
    "shadcn/ui on Tailwind CSS 4",
    "zod, bcryptjs, jose|validation and security",
    "Vitest and Playwright|tests",
], size=18, gap=10)
heading(s, Inches(6.9), Inches(1.5), Inches(5.8), "Key design decisions")
bullets(s, Inches(6.9), Inches(2.05), Inches(5.8), Inches(4.7), [
    "All rules in server-side services|one class per area",
    "Every change in one transaction|all or nothing",
    f"{N_TABLES} tables, normalised to 3NF|with a few deliberate exceptions",
    "Stock changes only by recorded events|each writes a movement",
    "Totals calculated on the server",
], size=18, gap=10)
notes(s, f"""A Next.js and MySQL web application written in TypeScript. Every business rule sits in a service class on the
server, and each change runs in one transaction. The database has {N_TABLES} tables, and stock only changes through
recorded events, so every figure can be traced.""")

# ---------------------------------------------------------------- 5 Process and results
s = frame("How we worked, and the result", 5)
heading(s, Inches(0.8), Inches(1.5), Inches(5.6), "Process")
bullets(s, Inches(0.8), Inches(2.05), Inches(5.6), Inches(4.7), [
    "Scrum, June to December 2026",
    "Five three-week sprints",
    "One owner per module",
    "Weekly meeting, Trello backlog",
], size=18, gap=10)
stats = [(f"{N_UNIT_PASS} / {N_UNIT}", "business-rule tests pass"), (f"{N_UI_PASS} / {N_UI}", "browser checks pass, all six roles")]
for i, (big, label) in enumerate(stats):
    y = Inches(1.5) + Inches(1.75) * i
    box(s, Inches(6.9), y, Inches(5.8), Inches(1.5), TINT, MSO_SHAPE.ROUNDED_RECTANGLE, 0.08)
    text(s, Inches(7.2), y + Inches(0.15), Inches(5.2), Inches(0.75), big, size=36, bold=True, color=PANDAN)
    text(s, Inches(7.2), y + Inches(0.9), Inches(5.2), Inches(0.45), label, size=16, bold=True)
text(s, Inches(6.9), Inches(5.15), Inches(5.8), Inches(1.4),
     "Every business rule in the case study has a named test, run against a real database.", size=16, color=SAGE)
notes(s, f"""We worked in Scrum with five three-week sprints, each of us owning a module. All {N_UNIT} business-rule tests
and all {N_UI} browser checks pass.""")

# ---------------------------------------------------------------- 6 Next steps
s = frame("Limitations and next steps", 6)
heading(s, Inches(0.8), Inches(1.5), Inches(5.6), "Limitations")
bullets(s, Inches(0.8), Inches(2.05), Inches(5.6), Inches(4.6), [
    "Local server, sample data only",
    "Not yet used by real staff",
    "No lock for two simultaneous sales",
], size=19)
heading(s, Inches(6.9), Inches(1.5), Inches(5.8), "Next steps")
bullets(s, Inches(6.9), Inches(2.05), Inches(5.8), Inches(4.6), [
    "Hosting with HTTPS and backups",
    "A trial with bakery staff",
    "Report export and purchase suggestions",
], size=19)
notes(s, """It has only run locally with sample data. Next comes hosting with HTTPS and backups, a trial with real staff,
then report export and purchase suggestions.""")

out = HERE / "SBMS_Summary.pptx"
prs.save(out)
print(f"Saved {out.relative_to(ROOT)}: {len(prs.slides)} slides")
