"""House style shared by the report builders: Aptos throughout, black bold headings, grey italic captions,
a three-part header with a rule under it and a footer with the author on the left and "Page X of Y" on the right.
"""
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

FONT = "Aptos"
BLACK = RGBColor(0, 0, 0)
GREY = RGBColor(0x74, 0x74, 0x74)
MODULE_CODE = "UFCF7S-30-2"
MODULE_NAME = "Systems Development Group Project"


def _fonts(rpr, name=FONT):
    """Points every script slot of a run or style at one font, so Word's theme fonts do not take over."""
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.insert(0, fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        fonts.set(qn(attr), name)
    for attr in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
        fonts.attrib.pop(qn(attr), None)


def _style(doc, name, size, bold=None, italic=None, color=BLACK, before=None, after=None):
    try:
        s = doc.styles[name]
    except KeyError:
        return
    s.font.name = FONT
    _fonts(s.element.get_or_add_rPr())
    s.font.size = Pt(size)
    if bold is not None:
        s.font.bold = bold
    if italic is not None:
        s.font.italic = italic
    s.font.color.rgb = color
    pf = s.paragraph_format
    if before is not None:
        pf.space_before = Pt(before)
    if after is not None:
        pf.space_after = Pt(after)


def _border(paragraph, side):
    ppr = paragraph._p.get_or_add_pPr()
    borders = OxmlElement("w:pBdr")
    line = OxmlElement(f"w:{side}")
    for k, v in (("w:val", "single"), ("w:sz", "6"), ("w:space", "4"), ("w:color", "000000")):
        line.set(qn(k), v)
    borders.append(line)
    ppr.append(borders)


def _field(paragraph, code, size):
    """Adds a Word field (PAGE, NUMPAGES) that Word fills in when the document is opened or printed."""
    run = paragraph.add_run()
    run.font.size = Pt(size)
    for kind, text in (("begin", None), (None, code), ("separate", None), (None, "1"), ("end", None)):
        if kind:
            el = OxmlElement("w:fldChar")
            el.set(qn("w:fldCharType"), kind)
        elif text == code:
            el = OxmlElement("w:instrText")
            el.set(qn("xml:space"), "preserve")
            el.text = f" {code} "
        else:
            el = OxmlElement("w:t")
            el.text = text
        run._r.append(el)


def _clear(part):
    for p in part.paragraphs[1:]:
        p._p.getparent().remove(p._p)
    p = part.paragraphs[0]
    for r in list(p.runs):
        r._r.getparent().remove(r._r)
    return p


def _tabs(paragraph, section):
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.tab_stops.clear_all()
    width = section.page_width - section.left_margin - section.right_margin
    stops = paragraph.paragraph_format.tab_stops
    stops.add_tab_stop(int(width / 2), WD_TAB_ALIGNMENT.CENTER)
    stops.add_tab_stop(width, WD_TAB_ALIGNMENT.RIGHT)


def header_footer(doc, title, author, first_page_plain=True):
    for name in ("Header", "Footer"):  # Word's default stops (6.5 in) sit past an A4 margin and push text off
        try:
            doc.styles[name].paragraph_format.tab_stops.clear_all()
        except KeyError:
            pass
    for section in doc.sections:
        section.different_first_page_header_footer = first_page_plain
        head = _clear(section.header)
        _tabs(head, section)
        for i, text in enumerate([f"Module Code: {MODULE_CODE}", f"Module Name: {MODULE_NAME}", title]):
            run = head.add_run(("\t" if i else "") + text)
            run.bold, run.font.size = True, Pt(8)
        _border(head, "bottom")
        foot = _clear(section.footer)
        _tabs(foot, section)
        foot.add_run(author + "\t\tPage ").font.size = Pt(8)
        _field(foot, "PAGE", 8)
        foot.add_run(" of ").font.size = Pt(8)
        _field(foot, "NUMPAGES", 8)
        _border(foot, "top")
        if first_page_plain:
            _clear(section.first_page_header)
            _clear(section.first_page_footer)


def apply(doc, title, author, first_page_plain=True):
    """Applies the house style to a finished document."""
    _style(doc, "Normal", 12, after=6)
    doc.styles["Normal"].paragraph_format.line_spacing = 1.15
    _style(doc, "Title", 24, bold=True, after=6)
    _style(doc, "Heading 1", 16, bold=True, italic=False, before=18, after=6)
    _style(doc, "Heading 2", 13, bold=True, italic=False, before=12, after=4)
    _style(doc, "Heading 3", 12, bold=True, italic=False, before=8, after=4)
    _style(doc, "Caption", 10, bold=False, italic=True, color=GREY, before=2, after=10)
    for name in ("List Bullet", "List Number", "List Paragraph", "TOC Heading", "TOC 1", "TOC 2"):
        _style(doc, name, 12)
    # Runs that name a font of their own (the template's Arial) follow the house font; code keeps Consolas.
    for rpr in doc.element.body.iter(qn("w:rPr")):
        fonts = rpr.find(qn("w:rFonts"))
        if fonts is not None and fonts.get(qn("w:ascii")) == "Consolas":
            continue
        _fonts(rpr)
        color = rpr.find(qn("w:color"))
        if color is not None and color.get(qn("w:val")) not in ("000000", "auto", "C00000"):
            color.set(qn("w:val"), "000000")
    header_footer(doc, title, author, first_page_plain)


# ---- Submission layout: A4, centred headings, justified text ----

PROJECT = "Sunrise Bakery Management System"
GROUP = "[Group number]"
PRACTICE_NOTE = "Practice project: names, dates, meetings and reflections are sample content, prepared with AI assistance."
DARK_GREY = RGBColor(0x40, 0x40, 0x40)
AFTER_BORDERS = ("w:shd", "w:tabs", "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap", "w:overflowPunct", "w:topLinePunct",
                 "w:autoSpaceDE", "w:autoSpaceDN", "w:bidi", "w:adjustRightInd", "w:snapToGrid", "w:spacing", "w:ind",
                 "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc", "w:textDirection", "w:textAlignment",
                 "w:textboxTightWrap", "w:outlineLvl", "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr", "w:pPrChange")


def cover(doc, lines, before=None):
    """Centred cover block of (bold label, plain value) lines; returns the paragraphs in order."""
    out = []
    for i, (label, value, size) in enumerate(lines):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(120 if i == 0 else 0)
        p.paragraph_format.space_after = Pt(10)
        for text, bold in ((label, True), (value, False)):
            if text:
                run = p.add_run(text)
                run.bold, run.font.size = bold, Pt(size)
        if before is not None:
            before.addprevious(p._p)
        out.append(p)
    return out


def _page_field(paragraph, code):
    """A PAGE or NUMPAGES field with each part in its own run, so the number takes the run's size and weight."""
    _field(paragraph, code, 9)
    whole = paragraph.runs[-1]._r
    for el in [e for e in whole if e.tag != qn("w:rPr")]:
        paragraph.add_run()._r.append(el)
    paragraph._p.remove(whole)


def submission(doc, right_header, author):
    """The layout used for the documents handed in. Call after the content is complete."""
    normal = next(s for s in doc.styles if s.name.lower() == "normal")
    _style(doc, normal.name, 12, after=6)
    colour = normal.element.rPr.find(qn("w:color"))
    if colour is not None:  # automatic colour stays readable on dark table headings
        normal.element.rPr.remove(colour)
    normal.paragraph_format.line_spacing = 1.15
    for name, size, before in (("Heading 1", 16, 18), ("Heading 2", 13, 12), ("Heading 3", 12, 8)):
        _style(doc, name, size, bold=True, italic=False, before=before, after=6)
        if name in [s.name for s in doc.styles]:
            doc.styles[name].paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    _style(doc, "Caption", 10, bold=False, italic=True, color=DARK_GREY, before=2, after=10)
    doc.styles["Caption"].paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER

    for section in doc.sections:
        section.page_width, section.page_height = Cm(21), Cm(29.7)
        section.left_margin = section.right_margin = section.top_margin = section.bottom_margin = Cm(2.54)

    chapter = ""
    for p in doc.paragraphs:
        name = p.style.name
        if name.startswith("Heading"):
            p.paragraph_format.alignment = None
            chapter = p.text if name == "Heading 1" else chapter
        elif name == "Caption":
            p.paragraph_format.alignment = None
        elif len(p.text) > 90 and p.alignment in (None, WD_ALIGN_PARAGRAPH.LEFT) and chapter != "References" \
                and not any(f.get(qn("w:ascii")) == "Consolas" for f in p._p.iter(qn("w:rFonts"))) \
                and not any(b.get(qn("w:type")) is None for b in p._p.iter(qn("w:br"))):
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    for name in ("Header", "Footer"):
        if name in [s.name for s in doc.styles]:
            doc.styles[name].paragraph_format.tab_stops.clear_all()
    for section in doc.sections:
        section.different_first_page_header_footer = True
        width = section.page_width - section.left_margin - section.right_margin
        head, foot = _clear(section.header), _clear(section.footer)
        for p in (head, foot):
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.tab_stops.clear_all()
            p.paragraph_format.tab_stops.add_tab_stop(width, WD_TAB_ALIGNMENT.RIGHT)
            for old in p._p.pPr.findall(qn("w:pBdr")):
                p._p.pPr.remove(old)
        head.paragraph_format.tab_stops.add_tab_stop(int(width * 0.53), WD_TAB_ALIGNMENT.CENTER)
        run = head.add_run(f"Module Code: {MODULE_CODE}\tModule Name: {MODULE_NAME}\t{right_header}")
        run.bold, run.font.size = True, Pt(8.5)
        foot.add_run(author + "\tPage ")
        _page_field(foot, "PAGE")
        foot.add_run(" of ")
        _page_field(foot, "NUMPAGES")
        for run in foot.runs:
            run.bold, run.font.size = True, Pt(9)
        for p, side in ((head, "bottom"), (foot, "top")):
            borders = OxmlElement("w:pBdr")
            line = OxmlElement(f"w:{side}")
            for k, v in (("w:val", "single"), ("w:sz", "6"), ("w:space", "4"), ("w:color", "000000")):
                line.set(qn(k), v)
            borders.append(line)
            p._p.pPr.insert_element_before(borders, *AFTER_BORDERS)
        _clear(section.first_page_header)
        _clear(section.first_page_footer)
