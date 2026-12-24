"""Puts the hand-edited group report into the submission layout and refreshes the test screenshots in it.
Usage: python docs/report/restyle_group_report.py
Works on docs/report/SBMS_Group_Report_Corrected.docx in place; the wording is not touched."""
import io
import re
import sys
from pathlib import Path

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import style  # noqa: E402

ROOT = Path(__file__).parent.parent.parent
FILE = ROOT / "docs/report/SBMS_Group_Report_Corrected.docx"
WIDTH = Cm(21 - 2 * 2.54)
doc = Document(FILE)
body = doc.element.body

# Captions: the Caption style, with no formatting of their own.
for p in doc.paragraphs:
    if re.match(r"(Figure|Table) \d+\.", p.text):
        p.style = doc.styles["Caption"]
        p.paragraph_format.keep_with_next = p.text.startswith("Table")
        for run in p.runs:
            for tag in ("w:sz", "w:szCs", "w:color", "w:i", "w:iCs", "w:b", "w:bCs"):
                for el in run._r.rPr.findall(qn(tag)) if run._r.rPr is not None else []:
                    run._r.rPr.remove(el)

# Every script slot in Aptos (code stays Consolas); no highlighting or run shading.
for rpr in body.iter(qn("w:rPr")):
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is not None and fonts.get(qn("w:ascii")) != "Consolas":
        style._fonts(rpr)
    for tag in ("w:highlight", "w:shd"):
        for el in rpr.findall(qn(tag)):
            rpr.remove(el)

# Manual test screenshots, in the order their figures appear (files are named by test ID).
shots = sorted((ROOT / "docs/screenshots/manual").glob("*.png"), key=lambda f: int(re.search(r"\d+", f.name)[0]) * 10 + ord(f.stem[4]) % 10)
figures = []
paragraphs = doc.paragraphs
for before, p in zip(paragraphs, paragraphs[1:]):
    found = re.match(r"Figure \d+\. ((?:TC|MT)-\d\d):", p.text)
    if found:
        figures.append((found[1], before))
assert len(shots) == len(figures), (len(shots), len(figures))
for shot, (test, holder) in zip(shots, figures):
    assert shot.name.startswith(test.lower().replace("-", "")), (shot.name, test)
    image = Image.open(shot).convert("RGB")
    image.thumbnail((1500, 4000))
    data = io.BytesIO()
    image.quantize(256).save(data, "PNG", optimize=True)
    data.seek(0)
    blip = next(holder._p.iter(qn("a:blip")))
    blip.set(qn("r:embed"), doc.part.get_or_add_image(data)[0])
    for ext in list(holder._p.iter(qn("wp:extent"))) + list(holder._p.iter(qn("a:ext"))):
        if ext.get("cx"):
            ext.set("cy", str(int(int(ext.get("cx")) * image.height / image.width)))

# Nothing wider than the A4 text area.
for drawing in body.iter(qn("w:drawing")):
    for ext in list(drawing.iter(qn("wp:extent"))) + list(drawing.iter(qn("a:ext"))):
        cx, cy = ext.get("cx"), ext.get("cy")
        if cx and int(cx) > WIDTH:
            ext.set("cx", str(int(WIDTH)))
            ext.set("cy", str(int(int(cy) * WIDTH / int(cx))))
limit = int(WIDTH / 635)
for table in body.iter(qn("w:tbl")):
    grid = table.find(qn("w:tblGrid"))
    for change in grid.findall(qn("w:tblGridChange")):  # a leftover copy of the old column widths
        grid.remove(change)
    cols = grid.findall(qn("w:gridCol"))
    total = sum(int(c.get(qn("w:w"))) for c in cols)
    if total > limit:
        cells = [w for w in table.iter(qn("w:tcW")) if w.get(qn("w:type")) == "dxa"]
        widths = [w for w in table.iter(qn("w:tblW")) if w.get(qn("w:type")) == "dxa"]
        for el in cols + cells + widths:
            el.set(qn("w:w"), str(int(float(el.get(qn("w:w"))) * limit / total)))

for tab in body.iter(qn("w:tab")):  # page numbers on the contents page stop at the margin
    if tab.get(qn("w:pos")) and int(tab.get(qn("w:pos"))) > limit:
        tab.set(qn("w:pos"), str(limit))

style.submission(doc, f"{style.GROUP} Project Report", f"{style.GROUP} \u2013 {style.PROJECT}")
if doc.settings.element.find(qn("w:updateFields")) is None:
    update = OxmlElement("w:updateFields")
    update.set(qn("w:val"), "true")
    doc.settings.element.insert(0, update)
# Drop images that nothing in the document points to any more.
used = set(re.findall(r'r:(?:embed|id|link)="(\w+)"', body.xml))
for rid, rel in list(doc.part.rels.items()):
    if rel.reltype.endswith("/image") and rid not in used:
        del doc.part.rels[rid]
doc.save(FILE)
print("restyled", FILE.name)
