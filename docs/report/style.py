"""House style shared by the report builders: Aptos throughout, black bold headings, grey italic captions,
a three-part header with a rule under it and a footer with the author on the left and "Page X of Y" on the right.
"""
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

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
