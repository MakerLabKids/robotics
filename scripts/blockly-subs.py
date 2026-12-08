# Writes two printable sheets in the style of Debugging with Blockly:
#   mecanum/blockly-subroutines.html  "Subroutines in Blockly": make your own (name, inputs,
#                                     giving back a number, folding), then the ready-made ones
#   mecanum/square-if.html            "Square IF, step by step": the example program block by
#                                     block, in the open and in a corner
# Pictures: img/subs-<name>.png and img/sqif-<name>.png, and the console lines in
# scripts/blockly-subs-console.json, all from scripts/blockly-subs-shots.js (the console lines
# are what the simulator really said). The two path drawings on the Square IF sheet are drawn
# here, with the shared robot (scripts/robot_svg.py).
# Run: node scripts/blockly-subs-shots.js, python3 scripts/blockly-subs.py,
# node scripts/site-nav.js, PDFs: node temp/print-subs.js (copy to resources/)
import html
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, HERE)
from robot_svg import bot_top  # noqa: E402

SUBS_PAGE = os.path.join(ROOT, "mecanum", "blockly-subroutines.html")
SQIF_PAGE = os.path.join(ROOT, "mecanum", "square-if.html")
SUBS_VERSION = "0.1.0"
SQIF_VERSION = "0.1.0"
CONSOLE = json.load(open(os.path.join(HERE, "blockly-subs-console.json"), encoding="utf-8"))


def console_lines(scene, pick):
    return [tuple(CONSOLE[scene][i]) for i in pick]


def png_size(name):
    with open(os.path.join(ROOT, "img", name + ".png"), "rb") as f:
        head = f.read(24)
    return struct.unpack(">II", head[16:24])


def console_html(lines):
    rows = "".join('<div class="c-%s">%s</div>' % (kind, html.escape(text)) for kind, text in lines)
    return '<div class="console">%s</div>' % rows


TAGS = {"key": ("try this", "Try this first")}


def card(index, title, image, lines, text, tag="", size="", extra_class=""):
    """image: a png name in img/, or raw svg markup (starts with <svg)."""
    parts = []
    if image and image.startswith("<svg"):
        parts.append('<div class="pic%s">%s</div>' % (size, image))
    elif image:
        w, h = png_size(image)
        if not size and lines:
            size = " small"
        parts.append('<div class="pic%s"><img class="blocks" src="../img/%s.png" alt="Blocks: %s" width="%d" height="%d"></div>' % (size, image, html.escape(title), w // 2, h // 2))
    if lines:
        parts.append(console_html(lines))
    body = text if text.startswith("<ol") or text.startswith("<ul") else "<p>%s</p>" % text
    flag = '<span class="tag tag-%s" title="%s">%s</span>' % (tag, TAGS[tag][1], TAGS[tag][0]) if tag else ""
    num = '<span class="num">%s</span>' % index if index != "" else ""
    return ('    <div class="step%s">\n      <div class="step-head">%s%s%s</div>\n      %s\n      %s\n    </div>\n'
            % (extra_class, num, title, flag, "\n      ".join(parts), body))


# ---------------------------------------------------------------- Subroutines in Blockly
SUBS1 = [
    ("A name for some blocks", "subs-jobs", None,
     'A <b>subroutine</b> is a stack of blocks with a <b>name</b>. Build it once, then use it as often as you like: the main program gets short and easy to read.', ""),
    ("Make one", "subs-new", None,
     'Open <b>Subroutines</b> in the toolbox and drag <b>subroutine my move</b> out. Click the name and type what it does: <b>square</b>.', ""),
    ("Fill it", "subs-named", None,
     'Snap the blocks it should do <b>inside</b> it. On its own it does nothing: it waits until something <b>calls</b> it.', ""),
    ("Call it", "subs-call", None,
     'Open <b>Subroutines</b> again: there is a new block, <b>square</b>. Put it under <b>when RUN</b>. RUN runs the blocks inside the subroutine.', "key"),
    ("Use it again", "subs-twice", console_lines("subs-twice", [1, 2, 9, 10]),
     'Two <b>square</b> blocks, two squares. Change the subroutine once and <b>every</b> call changes with it.', ""),
    ("Give it an input", "subs-gear", None,
     'Click the <b>gear</b> on the subroutine. Drag <b>input name</b> into <b>inputs</b> and name it: <b>size</b>. Click the gear again to close it.', ""),
    ("Use the input", "subs-input", None,
     'The input is a variable: find <b>size</b> in <b>Variables</b> and put it where the number was. Now the square can be any size.', ""),
    ("A number for each call", "subs-numbers", console_lines("subs-numbers", [1, 9]),
     'The call block now has a <b>size</b> slot. One program, two squares: <b>200</b> and <b>500</b>.', "key"),
    ("Give back a number", "subs-return", console_lines("subs-return", [1, 5]),
     '<b>subroutine my number</b> has a <b>return</b>: it answers with a number, like a sensor block. <b>wall distance</b> measures three times and gives back the average.', ""),
    ("Fold it up", "subs-folded", None,
     'Done with a subroutine? Right-click it, <b>Collapse Block</b>: it shrinks to one line. <b>Expand Block</b> opens it again. It still works folded.', ""),
    ("Names that say what it does", None, None,
     '<b>go to wall</b>, <b>turn around</b>, <b>find the light</b>: not <b>thing</b> or <b>a</b>. The main program then reads like a list of jobs.', ""),
    ("Test it alone", None, None,
     'Put just the one call under <b>when RUN</b> and try it in the simulator. Works? Then use it in the big program. Bugs are easy to find in a small piece.', ""),
]

GROUPS = [("Moves", "square, shape, crab box, turn around, spin, wiggle, zigzag, circle, dance..."),
          ("Sonar", "go until wall, creep to wall, back away, wait until clear, turn until clear, wall distance..."),
          ("Find the gap", "look to the side, gap width, find gap by looking sideways, find gap by sweeping"),
          ("Light", "wait for green, wait for dark, face the light, go to the light, go on green"),
          ("Line sensor", "go until dark tile (in the simulator)"),
          ("Handy", "countdown, say where I am")]


def groups_html():
    rows = "".join("<tr><td><b>%s</b></td><td>%s</td></tr>" % (g, what) for g, what in GROUPS)
    return '<table class="keys">%s</table>' % rows


SUBS2 = [
    ("Ready-made ones", "subs-flyout", None,
     'Scroll to the bottom of <b>Subroutines</b>: <b>Ready-made</b>, in groups. More than 30 of them, folded up so the list stays short.', "key"),
    ("Drag one in", "subs-dropped", None,
     'Drop it in your program: it opens up so you can see how it works. Press its <b>?</b> to read what it does and what to put in.', ""),
    ("Call it with your numbers", "subs-wall", console_lines("subs-wall", [1, 2, 3]),
     'Its call block is in <b>Subroutines</b> now, like one you made. <b>creep to wall</b>: fast, then slow, then stop <b>100 mm</b> from the wall.', ""),
    ("Helpers come along", "subs-helpers", None,
     'Some use other subroutines. Drop <b>find gap by sweeping</b> and <b>wall distance</b> and <b>gap width</b> come with it: it needs them.', ""),
    ("Find the gap", "subs-gap", console_lines("subs-gap", [25, 27]),
     'Map <b>7</b>: it sweeps the wall with the sonar, finds an opening wide enough (<b>need</b> 300 mm), turns to its middle. Then drive through.', ""),
    ("What is there", "groups", None, "", ""),
    ("It is yours now", None, None,
     'The copy in your program is <b>yours</b>: change a number, add a <b>say</b>, rename it. The ready-made one in the toolbox stays the same for everyone.', ""),
    ("Too slow? Too close?", None, None,
     'The numbers inside are a start, not the answer. Floors, batteries and robots differ: test, then change <b>one</b> number at a time.', "key"),
    ("A program full of them", None, None,
     '<b>+ New</b>, <b>Toolbox: subroutines</b>: every sensor subroutine in one tab. Copy one (select, Ctrl+C), go to your tab, Ctrl+V.', ""),
    ("Stuck on a map?", None, None,
     'Click the <b>star</b> on the map three times, fast: it offers a possible solution in a new tab, built from these subroutines. You will still need to change its numbers and test.', ""),
    ("Make your own ready-made", None, None,
     'Built a subroutine you are proud of? Keep it in its own tab, with a name that says what it does, and copy it into new programs.', ""),
    ("Read one", None, None,
     'Pick a ready-made one and read it block by block. Can you say what each block does? That is how you learn new tricks.', ""),
]

STYLE = """
  :root { --ink: #1c1f24; --dim: #5b6670; --orange: #c24400; --blue: #0b6fb3; --purple: #6b3fa0; --green: #1d7a46; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #e9ecef; }
  body { color: var(--ink); font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-size: 14px; line-height: 1.35; }
  .sheet { background: #fff; max-width: 8.5in; margin: 16px auto; padding: 0.4in 0.45in; box-shadow: 0 2px 14px rgba(0,0,0,0.15); }
  .top { display: flex; align-items: center; gap: 14px; margin-bottom: 6px; }
  .top img { height: 64px; width: auto; }
  .top h1 { font-size: 24px; margin: 0; line-height: 1.1; }
  .top .sub { color: var(--dim); font-size: 13px; }
  .note { background: #fff4e5; border-left: 4px solid var(--orange); padding: 6px 10px; margin: 8px 0 12px; font-size: 13px; }
  .steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 10px; }
  .step { border: 1.5px solid #c9ced4; border-radius: 10px; padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; }
  .step.tall { grid-row: span 2; }
  .step.tall .pic { height: 2.75in; }
  .step-head { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 6px; line-height: 1.15; }
  .num { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: var(--orange); color: #fff; font-size: 13px; flex: none; }
  .tag { margin-left: auto; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; border: 1.5px solid; border-radius: 9px; padding: 0 5px; flex: none; }
  .tag-key { color: var(--green); }
  .pic { display: flex; align-items: center; justify-content: center; height: 1.2in; overflow: hidden; }
  .pic.small { height: 1.0in; }
  .pic.tiny { height: 0.45in; }
  .pic.map { height: 1.55in; }
  .pic img.blocks, .pic svg { max-width: 100%; max-height: 100%; width: auto; height: auto; }
  .pic svg { height: 100%; }
  .pic.table-pic { height: auto; display: block; }
  .console { font: 10.5px/1.3 ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; background: #f4f6f8; border: 1px solid #d5dbe1; border-radius: 6px; padding: 3px 6px; white-space: pre-wrap; }
  .console .c-say { color: #8a5a00; font-weight: 700; }
  .console .c-simulator { color: #2b3f87; }
  .console .c-app { color: var(--dim); }
  .keys { border-collapse: collapse; font-size: 11.5px; width: 100%; line-height: 1.25; }
  .keys td { padding: 1px 3px; vertical-align: top; }
  .keys td:first-child { white-space: nowrap; }
  .step p { margin: 0; font-size: 12px; line-height: 1.28; }
  .step ol, .step ul { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.3; }
  .sheet a { color: var(--blue); }
  @media (max-width: 760px) { .steps { grid-template-columns: repeat(2, 1fr); } .sheet { padding: 16px; } .top img { height: 44px; } }
  @media (max-width: 420px) { .steps { grid-template-columns: 1fr; } .step.tall { grid-row: auto; } }
  @media print {
    @page { size: letter; margin: 0.3in 0.3in 0.45in;
      @bottom-center { content: "Maker Lab Kids \\00B7  robotics.makerlabkids.com"; font: 10px system-ui, sans-serif; color: #555; } }
    .sheet a { color: inherit; }
    .print-link { display: none; }
    .top img { height: 46px; }
    .note { margin: 6px 0 8px; padding: 4px 10px; background: none; }
    html, body { background: #fff; }
    .sheet { box-shadow: none; margin: 0; padding: 0; max-width: none; }
    .sheet + .sheet { break-before: page; page-break-before: always; }
    .num { background: none; color: var(--orange); border: 2px solid var(--orange); }
    .console { background: none; }
  }
"""


def page(title, version, description, source, sheets):
    body = "".join(sheets)
    return """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>%(title)s %(version)s - Maker Lab Kids</title>
<meta name="description" content="%(description)s">
<!-- written by scripts/blockly-subs.py: edit that, then run it and node scripts/site-nav.js -->
<style>%(style)s</style>
<link rel="stylesheet" href="/css/nav.css">
</head>
<body>
<!-- mlk-nav: written by scripts/site-nav.js, do not edit here -->
<!-- /mlk-nav -->
%(body)s<!-- mlk-foot -->
<!-- /mlk-foot -->
</body>
</html>
""" % dict(title=title, version=version, description=description, style=STYLE, body=body)


def sheet(h1, sub, note, cards):
    return """<div class="sheet">
  <div class="top">
    <img src="../img/lockup.png" alt="Maker Lab Kids" width="300" height="99">
    <div><h1>%s</h1><div class="sub">%s</div></div>
  </div>
  <div class="note">%s</div>
  <div class="steps">
%s  </div>
</div>
""" % (h1, sub, note, cards)


def subs_card(i, c):
    title, image, lines, text, tag = c
    if image == "groups":
        return ('    <div class="step">\n      <div class="step-head"><span class="num">%d</span>%s</div>\n      <div class="pic table-pic">%s</div>\n    </div>\n'
                % (i, title, groups_html()))
    return card(i, title, image, lines, text, tag)


def build_subs():
    page1 = "".join(subs_card(i + 1, c) for i, c in enumerate(SUBS1))
    page2 = "".join(subs_card(i + 13, c) for i, c in enumerate(SUBS2))
    return page("Subroutines in Blockly", SUBS_VERSION,
                "How to make and use subroutines in the Blockly editor for the mecanum robot: naming a stack of blocks, inputs, giving back a number, folding, and the ready-made subroutines for the sonar, light and finding a gap.",
                "", [
                    sheet("Subroutines in Blockly",
                          'Build it once, use it often. <span class="print-link">Print it: <a href="../resources/blockly-subroutines.pdf">PDF</a>. Open <a href="/mecanum/blocks">Blockly</a>. Next: <a href="/mecanum/square-if">Square IF, step by step</a>.</span>',
                          'A long program is hard to read and hard to fix. Cut it into <b>jobs</b>, give each job a <b>name</b>: that is a subroutine. '
                          'Every picture here is from the real Blockly page, and the console lines are what the simulator said. Cards marked <span class="tag tag-key">try this</span> are the ones to try first.',
                          page1),
                    sheet("Ready-made subroutines",
                          "Dozens of subroutines that already work: drag one in, give it your numbers.",
                          'At the bottom of <b>Subroutines</b> in the toolbox. They use the sensors the way the maps need: try them in the <b>simulator</b> first, then on the robot.',
                          page2),
                ])


# ---------------------------------------------------------------- Square IF, step by step
def arrow(x1, y1, x2, y2, color, label=None, lx=0, ly=0, dashed=False):
    dash = ' stroke-dasharray="14 10"' if dashed else ""
    out = '<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="9"%s marker-end="url(#head-%s)"/>' % (x1, y1, x2, y2, color, dash, color.strip("#"))
    if label:
        out += badge((x1 + x2) / 2 + lx, (y1 + y2) / 2 + ly, label, color)
    return out


def badge(x, y, label, color):
    return ('<circle cx="%d" cy="%d" r="30" fill="#fff" stroke="%s" stroke-width="6"/>'
            '<text x="%d" y="%d" font-size="38" font-weight="700" text-anchor="middle" fill="%s" font-family="system-ui, sans-serif">%s</text>'
            % (x, y, color, x, y + 13, color, label))


def path_svg(kind):
    green, red, gray = "#1d7a46", "#c0392b", "#5b6670"
    heads = "".join('<marker id="head-%s" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="%s"/></marker>' % (c.strip("#"), c) for c in (green, red))
    parts = ['<defs>%s</defs>' % heads]
    if kind == "open":
        # start facing up at (300, 500): up, right, down, left: back where it started
        parts.append('<rect x="20" y="20" width="760" height="760" fill="#f4f6f8" stroke="#c9ced4" stroke-width="4" stroke-dasharray="12 10"/>')
        parts.append('<text x="400" y="760" font-size="34" text-anchor="middle" fill="%s" font-family="system-ui, sans-serif">nothing in the way</text>' % gray)
        a, b, c, d = (250, 550), (250, 250), (550, 250), (550, 550)
        parts.append(arrow(a[0], a[1] - 70, b[0], b[1] + 10, green, "1", -60, 0))
        parts.append(arrow(b[0] + 10, b[1], c[0] - 10, c[1], green, "2", 0, -60))
        parts.append(arrow(c[0], c[1] + 10, d[0], d[1] - 10, green, "3", 60, 0))
        parts.append(arrow(d[0] - 10, d[1], a[0] + 70, a[1], green, "4", 0, 60))
        parts.append(bot_top(a[0], a[1], 0, 0.5, False, "sqopen"))
        view = "0 0 800 800"
    else:
        # top right corner, facing the top wall: rounds 1 and 2 look and turn, 3 and 4 drive
        parts.append('<rect x="0" y="0" width="800" height="800" fill="#f4f6f8"/>')
        parts.append('<path d="M0 22 H778 V800" fill="none" stroke="#3a4048" stroke-width="22"/>')
        parts.append('<text x="40" y="80" font-size="34" fill="%s" font-family="system-ui, sans-serif">wall</text>' % gray)
        s = (500, 300)
        parts.append(arrow(s[0], s[1] - 60, s[0], 60, red, None, dashed=True))
        parts.append(badge(s[0] - 60, 140, "1", red))
        parts.append(arrow(s[0] + 55, s[1], 740, s[1], red, None, dashed=True))
        parts.append(badge(660, s[1] - 60, "2", red))
        e1, e2 = (500, 560), (240, 560)
        parts.append(arrow(s[0], s[1] + 70, e1[0], e1[1], green, "3", 60, 0))
        parts.append(arrow(e1[0] - 10, e1[1], e2[0] + 70, e2[1], green, "4", 0, 60))
        parts.append(bot_top(s[0], s[1], 0, 0.5, False, "sqcorner0").replace("<g transform", '<g opacity="0.45" transform', 1))
        parts.append(bot_top(e2[0], e2[1], 0, 0.5, False, "sqcorner1"))
        parts.append('<text x="240" y="700" font-size="34" text-anchor="middle" fill="%s" font-family="system-ui, sans-serif">ends here</text>' % gray)
        view = "0 0 800 800"
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" role="img" aria-label="The robot\'s path, seen from above">%s</svg>' % (view, "".join(parts))


SQIF = [
    ("The whole program", "sqif-program", None,
     'Open it: <b>Examples &#9662;</b>, <b>Square IF</b>. Four rounds. Each round asks the sonar one question, then turns. Press the <b>?</b> on <b>when RUN</b> for a short note.', "", " tall-pic", " tall"),
    ("repeat 4 times", "sqif-repeat", None,
     'Everything inside runs <b>4 times</b>: one round for each side of a square.', "", "", ""),
    ("if ... else: one question", "sqif-if", None,
     'Is something <b>closer than 250 mm</b>? <b>Yes</b>: do the blocks next to <b>do</b>. <b>No</b>: do the blocks next to <b>else</b>. Never both.', "key", "", ""),
    ("Yes: blocked", "sqif-blocked", None,
     'Something is in the way. Only <b>say</b> it: no driving. (Without the say, this part would be empty.)', "", " tiny", ""),
    ("No: clear", "sqif-clear", None,
     'The way is clear: say so and <b>drive forward 200 mm</b>, one side of the square.', "", "", ""),
    ("turn right 90: every round", "sqif-turn", None,
     'This block is <b>under</b> the if, not inside it, so it runs <b>every</b> round, blocked or not. Look at where it snaps in: that decides.', "key", " tiny", ""),
    ("In the open: a square", path_svg("open"), console_lines("sqif-open", [1, 2, 3]),
     'Nothing in the way: <b>clear</b> four times. Forward, turn, four times: a 200 mm square, back where it started.', "", " map", ""),
    ("In a corner: two sides", path_svg("corner"), console_lines("sqif-corner", [1, 2, 3, 4, 5, 6]),
     'Start in a corner, <b>facing the wall</b>. Rounds <b>1</b> and <b>2</b> see a wall: only turn. Rounds <b>3</b> and <b>4</b> are clear: drive and turn.', "", " map", ""),
    ("Why 250 and not 200?", None, None,
     'The sonar is on the <b>nose</b>. If the wall is 260 mm away it says <b>clear</b> and drives 200: the nose stops <b>60 mm</b> from the wall. With 200, a wall 210 mm away would leave just 10 mm.', "", "", ""),
    ("Try this", None, None,
     '<ul><li><b>repeat 8</b>: twice round.</li><li><b>closer than 100</b>: what happens in the corner?</li><li><b>turn left</b>: start it in the other corner.</li><li>On the real robot: put a book in its way. Which side does it skip?</li></ul>', "key", "", ""),
    ("On the real robot", None, None,
     'Connect, <b>Run on: Robot</b>, RUN. Same blocks, real sonar. The console shows what it decided. Watch the robot and the console together.', "", "", ""),
    ("Make it a subroutine", None, None,
     'Put the <b>repeat</b> inside a subroutine <b>square if</b> with an input <b>size</b>, and use it everywhere. See <a href="/mecanum/blockly-subroutines">Subroutines in Blockly</a>.', "", "", ""),
]


def build_sqif():
    cards = "".join(card(i + 1, title, image, lines, text, tag, size.replace(" tall-pic", ""), extra)
                    for i, (title, image, lines, text, tag, size, extra) in enumerate(SQIF))
    return page("Square IF, step by step", SQIF_VERSION,
                "The Square IF example in the Blockly editor for the mecanum robot, block by block: repeat, if and else with the sonar, and why the turn is outside the if. With its path in the open and in a corner.",
                "", [
                    sheet("Square IF, step by step",
                          'A 200 mm square that skips a side when something is in the way. <span class="print-link">Print it: <a href="../resources/square-if.pdf">PDF</a>. Open <a href="/mecanum/blocks">Blockly</a>, <b>Examples &#9662;</b>, <b>Square IF</b>.</span>',
                          'Every round: <b>look</b> (is something closer than 250 mm?), <b>decide</b> (drive or not), <b>turn</b>. '
                          'Try it in the simulator first: drag the robot into a corner, facing the wall, then RUN. The console lines here are what the simulator said.',
                          cards),
                ])


with open(SUBS_PAGE, "w", encoding="utf-8") as f:
    f.write(build_subs())
with open(SQIF_PAGE, "w", encoding="utf-8") as f:
    f.write(build_sqif())
print("wrote mecanum/blockly-subroutines.html and mecanum/square-if.html")
