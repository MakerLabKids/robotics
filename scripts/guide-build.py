# Builds the robotics user guide: scripts/guide-src/*.html (one file per section) ->
# guide/index.html, the whole book as one page, printed two-sided on US letter.
#
#   python3 -I scripts/guide-build.py      then: node scripts/site-nav.js
#   node scripts/guide-check.js [--pdf]     page fit, pictures, PDF (resources/robotics-guide.pdf)
#
# Book rules (NOTES.md, "User guide"): the cover is a front page and its back is empty;
# then the book's one detailed contents (every section and every page) on the front and
# back of the next sheet; every section starts on a front page with its cover (number,
# name, one line), and its first page of content is on the back of that cover; when a
# section ends on a front page its back is left empty. Front pages have the wide margin
# on the left, back pages on the right (css/guide.css).
# Page numbers are section-page: 7-3 is page 3 of section 7 (7-1 is its cover).
#
# Source format (scripts/guide-src/NN-name.html):
#   <section-meta n="7" name="Blockly" blurb="One line about the section (kept in the source; not printed since the section covers went, 2026-12-09)">
#   <page id="blockly-first" title="Your first program" sub="Optional line under the title" toc="Optional contents line">
#     ...html...
#   </page>
# Shorthand inside a page:
#   <note k="check" t="Check it">...</note>      a box with its label in the border (k: need part check help warn tip adult sec)
#   <ref to="page-id">  -> 7-3     <ref to="page-id" t> -> 7-3 Title of that page   (unknown id = build error)
#   <fig src="name.svg" alt="..." h="1.3in">     a drawing from guide/img/ (or src="/img/..." for site images)
#   <qr url="https://...">                         a QR code (SVG)
#   <photo h="1.2in">What the photo shows</photo>  a place for a photo the user takes
#   <photo h="1.2in" src="/img/guide-photo-x.jpg">alt text</photo>   the photo itself (4:3)
#   <k>*</k>                                       a remote key
#   <seq slot="1">*▲50 *3 *84</seq>                the whole remote sequence, each part boxed in its own
#       color: start *** / each step / finish *** / try OK / save: slot digit ** / run: * slot digit
#   <flow> <q go="yes|no|none">question <yes>..</yes> <no>..</no></q> ... </flow>
#       go = the answer that leads on to the next question (drawn going down); the other
#       answer ends the search (drawn to the right). "none" = both end it (last question).
import html as htmlmod
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.join(ROOT, "scripts", "guide-src")
OUT = os.path.join(ROOT, "guide", "index.html")
LIVE = "https://robotics.makerlabkids.com"
LOCKUP = '<img class="lockup" src="/img/lockup.png" alt="Maker Lab Kids" width="300" height="99">'


def fail(msg):
    print("guide-build: " + msg)
    sys.exit(1)


def _attrs(text):
    out = {}
    for m in re.finditer(r'([\w-]+)(?:="([^"]*)")?', text):
        out[m.group(1)] = m.group(2) if m.group(2) is not None else True
    return out


# ---- read the sections ---------------------------------------------------------
sections = []
for name in sorted(os.listdir(SRC)):
    if not name.endswith(".html"):
        continue
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    meta = re.search(r"<section-meta([^>]*)>", text)
    if not meta:
        fail(name + ": no <section-meta>")
    m = _attrs(meta.group(1))
    pages = []
    for pm in re.finditer(r"<page([^>]*)>(.*?)</page>", text, re.S):
        pa = _attrs(pm.group(1))
        if "id" not in pa or "title" not in pa:
            fail(name + ": a <page> needs id and title")
        pages.append({"id": pa["id"], "title": pa["title"], "sub": pa.get("sub", ""),
                      "toc": pa.get("toc", ""), "body": pm.group(2), "cls": pa.get("class", "")})
    sections.append({"n": m.get("n", ""), "name": m.get("name", ""), "blurb": m.get("blurb", ""),
                     "kind": m.get("kind", "section"), "pages": pages, "file": name})

cover = [s for s in sections if s["kind"] == "cover"]
body_sections = [s for s in sections if s["kind"] == "section"]

# section-page numbers: no section covers (2026-12-09, to save paper), page 1 is the first page
number = {}
for s in body_sections:
    for i, p in enumerate(s["pages"], 1):
        if p["id"] in number:
            fail("page id used twice: " + p["id"])
        number[p["id"]] = (s["n"], i, p["title"])

# ---- shorthand ---------------------------------------------------------------
qr_cache = {}


def qr(url):
    if url not in qr_cache:
        qr_cache[url] = subprocess.run(["node", os.path.join(ROOT, "scripts", "qr-svg.js"), url],
                                       capture_output=True, text=True, check=True).stdout.strip()
    return qr_cache[url]


KEY_CLASS = {"*": "star", "#": "pound", "OK": "ok", "&#9650;": "arrow", "&#9660;": "arrow",
             "&#9664;": "arrow", "&#9654;": "arrow", "▲": "arrow", "▼": "arrow", "◀": "arrow", "▶": "arrow"}


def flow(inner, page_id):
    out = []
    qs = list(re.finditer(r"<q([^>]*)>(.*?)</q>", inner, re.S))
    if not qs:
        fail(page_id + ": <flow> without <q>")
    for i, qm in enumerate(qs, 1):
        qa = _attrs(qm.group(1))
        go = qa.get("go", "yes")
        body = qm.group(2)
        yes = re.search(r"<yes>(.*?)</yes>", body, re.S)
        no = re.search(r"<no>(.*?)</no>", body, re.S)
        if not yes or not no:
            fail(page_id + ": a <q> needs <yes> and <no>")
        question = re.sub(r"<(yes|no)>.*?</\1>", "", body, flags=re.S).strip()
        ans = {"yes": yes.group(1).strip(), "no": no.group(1).strip()}
        if go == "none":
            side, down = "no", "yes"
            if qa.get("down") == "no":
                side, down = "yes", "no"
        else:
            down = go
            side = "no" if go == "yes" else "yes"
        end = go == "none"
        out.append(
            '<div class="fstep">'
            '<div class="fq"><span class="num">%d</span><p>%s</p></div>' % (i, question) +
            '<div class="farrow %s" aria-hidden="true"><span>%s</span></div>' % (side, side.title()) +
            '<div class="fside %s" data-tag="%s"><span class="sr">%s: </span>%s</div>' % (side, side.title(), side.title(), ans[side]) +
            '<div class="fdown %s%s"><div class="body"><span class="tag">%s</span> %s</div></div>' % (down, " end" if end else "", down.title(), ans[down]) +
            "</div>")
    return '<div class="flow">' + "".join(out) + "</div>"


def expand(body, page_id):
    def ref(m):
        a = _attrs(m.group(1))
        to = a.get("to")
        if to not in number:
            # while the book is being written: a warning here, a failure in guide-check.js
            print("guide-build: WARNING %s: <ref to=\"%s\"> points at no page yet" % (page_id, to))
            return '<a class="ref todo" href="#%s">?-?</a>' % to
        n, i, title = number[to]
        label = "%s-%d" % (n, i) + (" " + title if a.get("t") else "")
        return '<a class="ref" href="#%s">%s</a>' % (to, label)
    body = re.sub(r"<ref(\s[^>]*)>", ref, body)
    # step titles are h2: a page's steps sit right under its h1 title (heading order)
    body = re.sub(r'(<figure class="step">\s*)<h3>(.*?)</h3>', r"\1<h2>\2</h2>", body, flags=re.S)

    def fig(m):
        a = _attrs(m.group(1))
        src = a.get("src", "")
        if not a.get("alt"):
            fail(page_id + ": <fig src=\"%s\"> needs alt text" % src)
        path = src if src.startswith("/") else "/guide/img/" + src
        disk = os.path.join(ROOT, path.lstrip("/"))
        if not os.path.exists(disk):
            fail(page_id + ": missing picture " + path)
        style = ' style="--h:%s"' % a["h"] if a.get("h") else ""
        cls = "plate" + (" " + a["class"] if a.get("class") else "")
        return '<div class="%s"%s><img src="%s" alt="%s"></div>' % (cls, style, path, a["alt"])
    body = re.sub(r"<fig(\s[^>]*)>", fig, body)
    body = re.sub(r'<qr url="([^"]+)">', lambda m: qr(m.group(1)), body)

    def photo(m):
        a = _attrs(m.group(1))
        style = ' style="--h:%s"' % a["h"] if a.get("h") else ""
        if a.get("src"):     # a real photo: img/guide-photo-*.jpg, cropped 4:3 by temp/photo-crops.js
            return '<img class="photo real"%s src="%s" width="1200" height="900" alt="%s">' % (
                style, a["src"], htmlmod.escape(m.group(2).strip(), quote=True))
        return '<div class="photo"%s><span><b>Photo:</b> %s</span></div>' % (style, m.group(2).strip())
    body = re.sub(r"<photo(\s[^>]*)?>(.*?)</photo>", photo, body, flags=re.S)

    def note(m):
        a = _attrs(m.group(1))
        return '<fieldset class="note %s"><legend>%s</legend>%s</fieldset>' % (a.get("k", ""), a.get("t", ""), m.group(2))
    body = re.sub(r"<note(\s[^>]*)>(.*?)</note>", note, body, flags=re.S)
    def seq(m):
        slot = _attrs(m.group(1))["slot"]
        def box(kind, keys):
            return '<span class="sq sq-%s">%s</span>' % (kind, "".join(keys))
        def keys(text):
            return ["<k>%s</k>" % c for c in text]
        slotkey = '<span class="key slot">%s</span>' % slot
        parts = [box("go", keys("***"))]
        parts += [box("step", keys(step)) for step in m.group(2).split()]
        parts += [box("go", keys("***")), box("try", ["<k>OK</k>"]),
                  box("save", [slotkey] + keys("**")), box("run", keys("*") + [slotkey])]
        return '<span class="keyseq">%s</span>' % " ".join(parts)
    body = re.sub(r"<seq(\s[^>]*)>(.*?)</seq>", seq, body, flags=re.S)
    body = re.sub(r"<k>(.*?)</k>", lambda m: '<span class="key %s">%s</span>' % (KEY_CLASS.get(m.group(1), ""), m.group(1)), body)
    body = re.sub(r"<flow>(.*?)</flow>", lambda m: flow(m.group(1), page_id), body, flags=re.S)
    if re.search(r"<(note|ref|fig|qr|photo|flow|q|yes|no|k|seq)[\s>]", body):
        fail(page_id + ": shorthand left unexpanded (check nesting)")
    return body


# ---- pages -----------------------------------------------------------------------
def head(sec, title, sub, plain=False):
    kicker = "Section %s &middot; %s" % (sec["n"], sec["name"]) if sec else "Robotics guide"
    secno = '<p class="secno" aria-hidden="true">%s</p>' % sec["n"] if sec else ""
    return ('<header class="page-head%s">%s<div class="titles"><p class="kicker">%s</p><h1>%s</h1>%s</div>%s</header>'
            % (" plain" if plain else "", LOCKUP, kicker, title, '<p class="sub">%s</p>' % sub if sub else "", secno))


def foot(pno=""):
    return ('<footer class="page-foot"><span>Robotics guide &middot; robotics.makerlabkids.com/guide</span>'
            '<span class="pno">%s</span></footer>' % pno)


def page_html(sec, p, i):
    cls = "page s%s %s" % (sec["n"], p["cls"])
    return ('<section class="%s" id="%s" aria-label="%s">%s%s%s</section>'
            % (cls.strip(), p["id"], htmlmod.escape(re.sub("<[^>]+>", "", p["title"]), quote=True),
               head(sec, p["title"], p["sub"]), expand(p["body"], p["id"]), foot("%s-%d" % (sec["n"], i))))


def book_contents():
    """The one contents of the book: every section and every page, on the front and back
    of the sheet after the cover (split between sections, as evenly as the rows allow)."""
    def block(s):
        rows = ['<li class="toc-sec s%s"><span class="toc-n">%s</span><a href="#%s"><span class="toc-name">%s</span></a><span class="toc-p">%s-1</span></li>'
                % (s["n"], s["n"], s["pages"][0]["id"], s["name"], s["n"])]
        for i, p in enumerate(s["pages"], 1):
            rows.append('<li class="toc-pg s%s"><a href="#%s"><span class="toc-name">%s%s</span></a><span class="toc-p">%s-%d</span></li>'
                        % (s["n"], p["id"], p["title"], " <small>%s</small>" % p["toc"] if p["toc"] else "", s["n"], i))
        return rows
    blocks = [block(s) for s in body_sections]
    total = sum(len(b) for b in blocks)
    # split at the section boundary that leaves the longer of the two pages shortest
    def longer(i):
        first = sum(len(b) for b in blocks[:i])
        return max(first, total - first)
    split = min(range(1, len(blocks)), key=longer)
    parts = [blocks[:split], blocks[split:]]
    sub = "Page 9-2 means page 2 of section 9. This is guide {{VERSION}}, December 2026."
    out = []
    for i, bl in enumerate(parts):
        title = "Contents" if i == 0 else "Contents, continued"
        out.append('<section class="page toc toc-book" id="%s" aria-label="%s">%s<ol class="toc-list">%s</ol>%s</section>'
                   % ("contents" if i == 0 else "contents-2", title, head(None, title, sub if i == 0 else "", plain=True),
                      "".join(r for b in bl for r in b), foot()))
    return out


BLANK = '<section class="page blank" aria-label="Blank page"></section>'

pages = []
if cover:
    for p in cover[0]["pages"]:
        pages.append('<section class="page cover" id="%s" aria-label="Cover">%s</section>' % (p["id"], expand(p["body"], p["id"])))
pages.extend(book_contents())          # on the back of the cover; sections follow on, no covers, no blanks
for s in body_sections:
    for i, p in enumerate(s["pages"], 1):
        pages.append(page_html(s, p, i))
back = [s for s in sections if s["kind"] == "back"]
if back:                               # the back cover (2026-12-09): always the last page, on a back
    if len(pages) % 2 == 0:
        pages.append(BLANK)
    for p in back[0]["pages"]:
        pages.append('<section class="page back-cover" id="%s" aria-label="Back cover">%s</section>' % (p["id"], expand(p["body"], p["id"])))
if len(pages) % 2:
    pages.append(BLANK)

out = []
for i, pg in enumerate(pages):
    side = "recto" if i % 2 == 0 else "verso"
    pg = pg.replace('<section class="page', '<section class="page ' + side, 1)
    label = "Sheet %d, %s" % (i // 2 + 1, "front" if side == "recto" else "back")
    out.append('<p class="side-label" aria-hidden="true">%s</p>\n%s' % (label, pg))

# ---- the document, with a build number that moves only when the content does ----
old = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
# VERSION is the edition (1.0 = the first printing, 2026-12-09); the last number is the build,
# which moves only when the content does and starts again at 0 when VERSION changes
VERSION = "1.0"
vm = re.search(r"<title>Robotics Guide (\d+\.\d+)\.(\d+)", old)
new_edition = not vm or vm.group(1) != VERSION
build = 0 if new_edition else int(vm.group(2))


def document(build_no):
    return """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="The companion guide for students who built and programmed a mecanum robot in a Maker Lab Kids class: build, drive, program and fix it. Printable, two-sided, US letter.">
<title>Robotics Guide %s - Maker Lab Kids</title>
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="/css/guide.css">
<link rel="stylesheet" href="/css/nav.css">
</head>
<body class="guide">
<main>
<div class="guide-bar"><span><b>Robotics guide %s</b></span><a href="/resources/robotics-guide.pdf">PDF to print</a><span class="dim">Print two-sided (flip on the long edge), US letter, at 100%%.</span></div>
%s
</main>
</body>
</html>
""" % (v(build_no), v(build_no), "\n".join(out).replace("{{VERSION}}", v(build_no)))


def v(build_no):
    return "%s.%d" % (VERSION, build_no)


def strip(doc):
    doc = re.sub(r"<!-- mlk-nav.*?<!-- /mlk-nav -->\n?", "", doc, flags=re.S)
    doc = re.sub(r"\n?<!-- mlk-foot -->.*?<!-- /mlk-foot -->", "", doc, flags=re.S)
    return re.sub(r"\b\d+\.\d+\.\d+\b(?= - Maker Lab Kids</title>|</b></span>|, December)", "", doc)


new = document(build)
if new_edition or strip(new) != strip(old):
    if not new_edition:
        build += 1
    new = document(build)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, "w", encoding="utf-8").write(new)
    print("guide-build: wrote guide/index.html, Robotics Guide %s, %d pages (%d sheets)" % (v(build), len(pages), len(pages) // 2))
    subprocess.run(["node", os.path.join(ROOT, "scripts", "site-nav.js")], check=True, stdout=subprocess.DEVNULL)
else:
    print("guide-build: no change (%s, %d pages)" % (v(build), len(pages)))
