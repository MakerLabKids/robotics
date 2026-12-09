# Draws the user guide's pictures into guide/img/ (SVG, made to print: labels are at
# least 8 pt at the size the guide shows them, colors as on the robot, no gradients).
#   python3 -I scripts/guide-figs.py
# Reuses the site's drawings: the front-quarter robot (scripts/draw-bot3q.py) and the
# robot from above (scripts/robot_svg.py bot_top).
import math
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "guide", "img")
os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, os.path.join(ROOT, "scripts"))

# draw-bot3q.py writes its two SVGs when run; take its functions without the writes
_src = open(os.path.join(ROOT, "scripts", "draw-bot3q.py"), encoding="utf-8").read()
_src = re.sub(r'\nwrite\("mecanumbot-3q[^\n]*', "", _src)
bot3q = {"__file__": os.path.join(ROOT, "scripts", "draw-bot3q.py")}
exec(compile(_src, "draw-bot3q.py", "exec"), bot3q)
P = bot3q["P"]

INK = "#1c1f24"
DIM = "#4f5963"
FONT = "font-family=\"Atkinson Hyperlegible Next, Arial, sans-serif\""


def svg(name, view, body, label):
    text = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" role="img" aria-label="%s">\n<title>%s</title>\n%s\n</svg>\n'
            % (view, label.replace('"', "'"), label.replace("<", ""), body))
    open(os.path.join(OUT, name), "w", encoding="utf-8").write(text)
    print("wrote guide/img/" + name)


def text(x, y, s, size=14, anchor="start", weight="600", fill=INK):
    return '<text x="%.1f" y="%.1f" font-size="%s" text-anchor="%s" font-weight="%s" fill="%s" %s>%s</text>' % (x, y, size, anchor, weight, fill, FONT, s)


def callout(pt, lx, ly, label, anchor):
    """A leader line from a point on the drawing to the near edge of a label. Left labels
    end at lx (anchor end), right labels start at lx (anchor start)."""
    x, y = pt
    edge = lx + 5 if anchor == "end" else lx - 5
    return ('<path d="M%.1f %.1f L%.1f %.1f" stroke="%s" stroke-width="1.3" fill="none"/>' % (x, y, edge, ly - 5, INK) +
            '<circle cx="%.1f" cy="%.1f" r="3.2" fill="%s" stroke="#fff" stroke-width="1"/>' % (x, y, INK) +
            text(lx, ly, label, 19, anchor))


# ---- 1. the robot, its parts named --------------------------------------------------
def meet_robot():
    body = bot3q["robot"](True)
    L, R = 42, 362
    marks = [
        (P(15, 91, 78), L, 62, "IR receiver", "end"),
        (P(0, 112, 62), L, 108, "Distance sensor", "end"),
        (P(50, 112, 42), L, 160, "Light sensor", "end"),
        (P(-93, 60, 8), L, 244, "Mecanum wheel", "end"),
        (P(-38, 71, 64), R, 214, "Bluetooth", "start"),
        (P(-6, -14, 104), R, 58, "Motor shield", "start"),
        (P(-27, -10, 86), R, 108, "Arduino Uno", "start"),
        (P(-44, -40, 70), R, 160, "Brass pillar", "start"),
    ]
    out = [body]
    for pt, lx, ly, lab, anc in marks:
        out.append(callout(pt, lx, ly, lab, anc))
    svg("meet-robot.svg", "-120 36 625 250", "\n".join(out),
        "Our robot from the front left, with its parts named: distance sensor at the front with the IR receiver on its back, a light sensor on each front corner, four mecanum wheels each with its own motor, the Bluetooth module behind the distance sensor, the Arduino Uno with the motor shield on top (wires from it to the distance sensor and the Bluetooth module, and red and black motor wires down through the deck) and the brass pillars between the decks. The battery box is underneath, out of sight.")




# ---- 1b. the photo of a class robot, its parts named (img/robot-parts-photo.jpg, a crop
# of the user's photo made by temp/crop.js). The photo is inside the SVG as data: an SVG
# shown with <img> loads nothing from outside. Points are the crop's pixels (1400 x 1067).
def meet_photo():
    import base64
    jpg = base64.b64encode(open(os.path.join(ROOT, "img", "robot-parts-photo.jpg"), "rb").read()).decode()
    out = ['<image href="data:image/jpeg;base64,%s" x="0" y="0" width="1400" height="1067"/>' % jpg]
    L, R, size = -30, 1430, 46
    marks = [
        ((481, 364), L, 330, "Motor shield", "end"),
        ((376, 471), L, 520, "Arduino Uno, under it", "end"),
        ((333, 835), L, 900, "Mecanum wheel", "end"),
        ((724, 252), R, 150, "Bluetooth, behind", "start"),
        ((665, 421), R, 420, "Distance sensor", "start"),
        ((1007, 775), R, 720, "Motor", "start"),
        ((590, 795), R, 900, "Light sensor", "start"),
    ]
    for (x, y), lx, ly, lab, anc in marks:
        edge = lx + 12 if anc == "end" else lx - 12
        line = "M%d %d L%d %d" % (x, y, edge, ly - 14)
        out.append('<path d="%s" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round"/>' % line)
        out.append('<path d="%s" stroke="%s" stroke-width="4" fill="none" stroke-linecap="round"/>' % (line, INK))
        out.append('<circle cx="%d" cy="%d" r="11" fill="%s" stroke="#fff" stroke-width="4"/>' % (x, y, INK))
        out.append(text(lx, ly, lab, size, anc, "700"))
    svg("meet-photo.svg", "-560 0 2560 1067", "\n".join(out),
        "Photo of a class robot from the front, its parts named: the motor shield on top with the Arduino Uno under it, the Bluetooth module standing behind the distance sensor, the distance sensor's two round eyes at the front, a light sensor on the front corner, a yellow motor, and a mecanum wheel. The battery box is underneath, out of sight.")

# ---- 2. the battery holder ------------------------------------------------------
def cell(x, y, w, h, plus_right):
    """An 18650 cell lying down: wrapper, the bumped + cap at one end, flat - at the other."""
    body = '<rect x="%d" y="%d" width="%d" height="%d" rx="10" fill="#2a6fd0" stroke="#163f86" stroke-width="2"/>' % (x, y, w, h)
    cap_x = x + w if plus_right else x - 8
    body += '<rect x="%d" y="%d" width="8" height="%d" rx="3" fill="#c9ced6" stroke="#7d848c" stroke-width="1.5"/>' % (cap_x, y + h / 2 - 9, 18)
    px = x + w - 26 if plus_right else x + 26
    mx = x + 26 if plus_right else x + w - 26
    body += text(px, y + h / 2 + 8, "+", 26, "middle", "700", "#fff") + text(mx, y + h / 2 + 8, "&#8722;", 26, "middle", "700", "#fff")
    return body


def spring(x, y, h, facing_right):
    pts = []
    for k in range(9):
        pts.append("%.1f %.1f" % (x + (10 if k % 2 else 0) * (1 if facing_right else -1), y + k * h / 8))
    return '<path d="M%s" fill="none" stroke="#7d848c" stroke-width="2.5" stroke-linejoin="round"/>' % " L".join(pts)


def battery_holder():
    out = ['<rect x="20" y="20" width="330" height="170" rx="12" fill="#1c1f24" stroke="#000" stroke-width="2"/>']
    # top cell: + to the right, spring at the left; bottom cell the other way round
    out.append(spring(40, 40, 50, True))
    out.append(cell(58, 40, 252, 50, True))
    out.append(spring(330, 120, 50, False))
    out.append(cell(68, 120, 252, 50, False))
    out.append(text(185, 212, "the flat end (&#8722;) goes against the spring", 18, "middle", "600", INK))
    # the switch on the side
    out.append('<rect x="350" y="86" width="14" height="38" rx="3" fill="#444b55" stroke="#000" stroke-width="1.5"/><rect x="352" y="90" width="10" height="14" rx="2" fill="#e8ecef"/>')
    out.append(text(372, 100, "switch", 18, "start", "600", INK))
    svg("battery-holder.svg", "10 10 420 215", "\n".join(out),
        "The battery holder from above: two 18650 cells side by side, pointing opposite ways. Each flat minus end sits against a spring, the bumped plus end at the other side. The switch is on the side of the holder.")



# ---- 3. assembly: the plate from above (or below), one step at a time --------------
# Millimeters, front (the sonar end) up, the robot's left on the left when seen from above.
# Parts in their real colors; the step's new parts get a thick orange outline, parts
# already on are faded, parts under the plate are dashed outlines when seen from above.
ORANGE = "#d24a00"


def plate_outline():
    return ("M-58 -111 Q-58 -122 -46 -122 L46 -122 Q58 -122 58 -111 L58 -34 L74 -30 L74 30 L58 34 "
            "L58 111 Q58 122 46 122 L-46 122 Q-58 122 -58 111 L-58 34 L-74 30 L-74 -30 L-58 -34 Z")


def R(x, y, w, h, fill, stroke="#0c0e11", sw=1.2, rx=2):
    return '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%s" fill="%s" stroke="%s" stroke-width="%s"/>' % (x, y, w, h, rx, fill, stroke, sw)


def draw_part(name):
    """(drawing, outline rects for highlight/dash)"""
    if name == "battery":
        # the cells lie across the robot (left to right); the switch and both cables are on
        # the box's left end (the robot's left): bare wires to EXT_PWR, a barrel plug to the Arduino
        d = R(-40, -21, 80, 42, "#16191e", rx=5) + R(-36, -17, 72, 15, "#2a6fd0", rx=6) + R(-36, 2, 72, 15, "#2a6fd0", rx=6)
        d += R(-46, -14, 7, 11, "#f4f6f8", "#555", rx=1.5)
        d += '<path d="M-40 6 C-52 6 -56 10 -68 12" fill="none" stroke="#e33b2e" stroke-width="2.5"/><path d="M-40 10 C-52 10 -56 14 -68 16" fill="none" stroke="#111" stroke-width="2.5"/>'
        return d, [(-46, -21, 86, 42)]
    if name == "pillars":
        d = "".join('<circle cx="%d" cy="%d" r="4.5" fill="#c9a227" stroke="#7a5c00" stroke-width="1.2"/>' % (x, y) for x, y in ((-24, -32), (24, -32), (-24, 28), (24, 28)))
        return d, [(x - 6, y - 6, 12, 12) for x, y in ((-24, -32), (24, -32), (-24, 28), (24, 28))]
    if name == "arduino":
        d = R(-27, -40, 54, 74, "#1d5fa8") + R(-33, -34, 14, 12, "#c9ced6", "#6b7480") + R(-31, -8, 10, 10, "#16191e")
        d += R(-24, 22, 48, 4, "#111") + R(-24, -37, 48, 4, "#111")
        return d, [(-33, -40, 60, 74)]
    if name == "shield":
        d = R(-26, -38, 52, 68, "#2c7be5") + R(-26, -30, 9, 26, "#3d8ce6", "#1a4f9c") + R(17, -30, 9, 26, "#3d8ce6", "#1a4f9c")
        d += R(4, 10, 18, 8, "#f2f2f2", "#888") + R(-9, -24, 9, 22, "#111") + R(3, -24, 9, 22, "#111")
        return d, [(-26, -38, 52, 68)]
    if name == "sonar":
        d = R(-24, -112, 48, 6, "#16191e") + R(-23, -121, 46, 9, "#1f62c4") + R(-19, -129, 14, 8, "#c9ced6", "#6b7480", rx=3) + R(5, -129, 14, 8, "#c9ced6", "#6b7480", rx=3)
        d += R(-10, -106, 20, 14, "#16191e")
        return d, [(-24, -129, 48, 37)]
    if name == "brackets":
        rects = [(-50, -78, 5, 26), (45, -78, 5, 26), (-50, 52, 5, 26), (45, 52, 5, 26)]
        return "".join(R(x, y, w, h, "#cdd2d8", "#6b7480") for x, y, w, h in rects), rects
    if name == "motors":
        d = ""
        rects = []
        for side in (-1, 1):
            for end in (-1, 1):
                x0 = -70 if side < 0 else 50          # on the outside of the bracket
                gy = -96 if end < 0 else 56           # gearbox at the wheel
                cy = -56 if end < 0 else 32           # silver can toward the middle
                d += R(x0, gy, 20, 40, "#f6c21c", "#a77f00")
                d += R(x0 + 2, cy, 16, 24, "#c9ced6", "#6b7480", rx=6)
                d += R(x0 - 12 if side < 0 else x0 + 20, (gy + 12), 12, 8, "#f4f6f8", "#888")      # shaft
                wy = cy + (24 if end < 0 else 0)
                d += '<path d="M%d %d l%d %d" stroke="#e33b2e" stroke-width="2"/><path d="M%d %d l%d %d" stroke="#111" stroke-width="2"/>' % (x0 + 7, wy, 0, 8 * -end * -1, x0 + 13, wy, 0, 8 * -end * -1)
                rects.append((x0 - (12 if side < 0 else 0), gy, 32, 64))
        return d, rects
    if name == "wheels":
        d = ""
        rects = []
        for n, (side, end) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
            wx, wy = side * 96 - (0 if side > 0 else 0), end * 64
            x, y = (wx - 17.5 if side > 0 else wx - 17.5), wy - 32
            slope = side * end
            clip = "whclip%d" % n
            d += '<clipPath id="%s"><rect x="%.1f" y="%.1f" width="35" height="64" rx="7"/></clipPath>' % (clip, x, y)
            d += R(x, y, 35, 64, "#f6c21c", "#7a5c00", rx=7)
            d += '<g clip-path="url(#%s)" stroke="#15181c" stroke-width="7" stroke-linecap="round">%s</g>' % (clip, "".join(
                '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (wx - 9, wy + i * 15.5 - slope * 9, wx + 9, wy + i * 15.5 + slope * 9) for i in range(-3, 4)))
            rects.append((x, y, 35, 64))
        return d, rects
    if name == "bluetooth":
        return R(12, 40, 22, 6, "#1f62c4"), [(12, 40, 22, 6)]
    raise KeyError(name)


UNDER = {"battery", "brackets", "motors"}
ORDER = ["battery", "brackets", "motors", "wheels", "pillars", "arduino", "shield", "sonar", "bluetooth"]


def asm_view(name, new, done, labels, from_below=False, alt="", view="-255 -168 510 336", extra=""):
    """labels: (part_x, part_y, label_x, label_y, text, anchor) in plate millimeters as
    seen in the picture (from below the picture is mirrored, so give picture coordinates)."""
    # the plate seen from below is drawn in another color, so the upside-down steps never
    # look like the steps seen from above
    g = ['<path d="%s" fill="%s" stroke="#0c0e11" stroke-width="2"/>' % (plate_outline(), "#2f5a43" if from_below else "#2b3038")]
    hidden, shown = [], []
    for part in ORDER:
        if part not in new and part not in done:
            continue
        drawing, rects = draw_part(part)
        is_hidden = (part in UNDER) != from_below
        if is_hidden:
            hidden.extend('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="4" fill="none" stroke="#9aa3ad" stroke-width="2" stroke-dasharray="6 4"/>' % r for r in rects)
            continue
        if part in new:
            shown.append(drawing + "".join('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="5" fill="none" stroke="%s" stroke-width="3.5"/>' % (x - 3, y - 3, w + 6, h + 6, ORANGE) for x, y, w, h in rects))
        else:
            shown.append('<g opacity="0.5">%s</g>' % drawing)
    flip = ' transform="scale(-1 1)"' if from_below else ""
    out = ['<g%s>%s%s%s</g>' % (flip, g[0], "".join(hidden), "".join(shown))]
    out.append(extra)
    out.append(text(0, -137, "FRONT", 25, "middle", "700", DIM))
    left, right = ("RIGHT", "LEFT") if from_below else ("LEFT", "RIGHT")
    out.append(text(-80, 8, left, 23, "end", "700", DIM) + text(80, 8, right, 23, "start", "700", DIM))
    if from_below:
        out.append(text(0, 160, "upside down, seen from below", 25, "middle", "700", DIM))
    for px, py, lx, ly, t, anc in labels:
        out.append(callout((px, py), lx, ly, t, anc).replace('font-size="19"', 'font-size="27"'))
    svg(name, view, "\n".join(out), alt)


def assembly():
    asm_view("asm-battery.svg", {"battery"}, set(), [(64, 12, 100, 70, "wires", "start"), (43, -9, 100, -60, "switch", "start"), (-14, 18, -92, 100, "battery box", "end")], True,
             "Upside down, seen from below, the plate drawn green: the battery box across the middle of the plate, the cells lying left to right, its switch and wires at the end toward the robot's left wing.")
    asm_view("asm-arduino.svg", {"pillars", "arduino"}, {"battery"}, [(24, 28, 96, 96, "brass pillar", "start"), (-26, -28, -96, -96, "USB plug", "end"), (-26, -3, -96, 60, "power jack", "end")], False,
             "From above: four brass pillars in the middle, the Arduino screwed on top, its USB plug and power jack toward the robot's left.")
    asm_view("asm-shield.svg", {"shield"}, {"battery", "pillars", "arduino"}, [(22, -16, 96, -96, "terminals", "start"), (14, 14, 96, 96, "pins", "start")], False,
             "From above: the motor shield pushed down onto the Arduino, its motor terminals on the left and right edges.")
    asm_view("asm-sonar.svg", {"sonar"}, {"battery", "pillars", "arduino", "shield"}, [(12, -125, 84, -66, "eyes", "start")], False,
             "From above: the sonar on its bracket at the front edge of the plate, its eyes looking forward.")
    asm_view("asm-brackets.svg", {"brackets"}, {"battery", "sonar"}, [(47, -65, 96, -100, "bracket", "start")], True,
             "Upside down, seen from below: a metal motor bracket near each corner, its flat faces toward the sides.")
    asm_view("asm-motors.svg", {"motors"}, {"battery", "brackets", "sonar"}, [(60, -44, 104, -46, "silver end", "start"), (60, -76, 120, -96, "gearbox", "start"), (-64, -84, -120, -96, "shaft", "end")], True,
             "Upside down, seen from below: a motor on the outside of each bracket, gearbox at the corner, silver end toward the middle, the shaft sticking out sideways.")
    x = ('<path d="M-96 -64 L96 64 M96 -64 L-96 64" stroke="%s" stroke-width="3" stroke-dasharray="9 6" fill="none"/>' % ORANGE)
    for (wx, wy, letter) in ((-96, -64, "L"), (96, -64, "R"), (-96, 64, "R"), (96, 64, "L")):
        bx = wx + (-34 if wx < 0 else 34)
        x += '<circle cx="%d" cy="%d" r="16" fill="#fff" stroke="%s" stroke-width="2.5"/>' % (bx, wy, INK) + text(bx, wy + 8, letter, 22, "middle", "700")
    asm_view("asm-wheels.svg", {"wheels"}, {"battery", "pillars", "arduino", "shield", "sonar", "brackets", "motors"}, [], False,
             "From above: the four mecanum wheels. The wheels marked L go front left and back right, the ones marked R front right and back left. The top rollers of all four point toward the middle and make an X.", extra=x)


def closeups():
    # the shield going onto the Arduino: side view, every pin over a socket
    g = []
    g.append(R(20, 150, 300, 14, "#1d5fa8", "#0c2f5c", 1.5))                       # Arduino board
    for i in range(14):
        g.append(R(34 + i * 19, 132, 13, 18, "#16191e", "#000", 1))                    # its sockets
    g.append(R(20, 60, 300, 12, "#2c7be5", "#1a4f9c", 1.5))                         # shield
    for i in range(14):
        g.append('<path d="M%d 72 V118" stroke="#9aa3ad" stroke-width="3"/>' % (40 + i * 19))   # its pins
    g.append('<path d="M335 60 V128 M326 116 l9 12 l9 -12" stroke="%s" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' % ORANGE)
    g.append(text(20, 44, "shield: every pin over a socket", 22))
    g.append(text(20, 200, "Arduino: push down until flat", 22))
    svg("shield-pins.svg", "0 18 370 192", "\n".join(g),
        "Side view: the motor shield above the Arduino. Each of the shield's pins sits right over a socket, and the shield goes straight down until it is flat.")

    # the sonar on its bracket: board, spacer, bracket, nut
    g = []
    g.append(R(40, 40, 16, 150, "#1f62c4", "#0c2f5c", 1.5))        # sonar board (edge on)
    g.append(R(20, 70, 20, 34, "#c9ced6", "#6b7480", 1.2, 4))      # an eye
    g.append(R(20, 128, 20, 34, "#c9ced6", "#6b7480", 1.2, 4))
    g.append(R(56, 52, 18, 14, "#16191e", "#000", 1) + R(56, 164, 18, 14, "#16191e", "#000", 1))   # spacers
    g.append(R(74, 30, 12, 172, "#2b3038", "#000", 1.5))           # bracket
    g.append(R(74, 190, 120, 12, "#2b3038", "#000", 1.5))          # its foot
    g.append(R(86, 52, 12, 14, "#9aa3ad", "#555", 1) + R(86, 164, 12, 14, "#9aa3ad", "#555", 1))   # nuts
    g.append('<path d="M18 59 H104 M18 171 H104" stroke="#555" stroke-width="2.5"/>')
    for (y, lab) in ((40, "sonar board"), (100, "spacer between board and bracket"), (148, "bracket"), (226, "tiny nut behind")):
        pass
    g.append(callout((65, 59), 150, 74, "spacer", "start").replace('font-size="19"', 'font-size="22"'))
    g.append(callout((80, 120), 150, 122, "bracket", "start").replace('font-size="19"', 'font-size="22"'))
    g.append(callout((92, 171), 150, 170, "tiny nut", "start").replace('font-size="19"', 'font-size="22"'))
    g.append(callout((22, 76), 2, 22, "eyes face out", "start").replace('font-size="19"', 'font-size="22"'))
    g.append(text(-6, 230, "pins point down", 20, "start", "600", DIM))
    g.append('<path d="M48 190 V208" stroke="#9aa3ad" stroke-width="4"/>')
    svg("sonar-spacers.svg", "-10 0 300 248", "\n".join(g),
        "Side view of the sonar on its bracket: the eyes face out, a small spacer sits between the board and the bracket at each screw, a tiny nut goes on behind, and the pins point down.")


def terminals():
    # the shield from above with the two motor terminal blocks and where each motor goes
    g = [R(110, 40, 160, 220, "#2c7be5", "#1a4f9c", 2, 6)]
    rows = [("M1", "back left"), ("M1", None), ("Gnd", "empty"), ("M2", "back right"), ("M2", None)]
    rows_r = [("M4", "front left"), ("M4", None), ("Gnd", "empty"), ("M3", "front right"), ("M3", None)]
    for side, rr, x in (("left", rows, 110), ("right", rows_r, 240)):
        g.append(R(x, 70, 30, 160, "#3d8ce6", "#1a4f9c", 1.5, 3))
        for i, (m, where) in enumerate(rr):
            y = 86 + i * 32
            g.append('<circle cx="%d" cy="%d" r="9" fill="#cdd2d8" stroke="#555" stroke-width="1.5"/><path d="M%d %d h12" stroke="#555" stroke-width="2"/>' % (x + 15, y, x + 9, y))
            if where:
                lx = x - 14 if side == "left" else x + 44
                anc = "end" if side == "left" else "start"
                lab = "%s: %s" % (m, where) if m != "Gnd" else "middle: leave empty"
                g.append(text(lx, y + 13 if m != "Gnd" else y + 6, lab, 16, anc, "700" if m != "Gnd" else "600", INK if m != "Gnd" else DIM))
    g.append(text(190, 30, "motor shield from above, front of the robot up", 15, "middle", "600", DIM))
    svg("motor-terminals.svg", "-90 10 560 260", "\n".join(g),
        "The motor shield from above. Its left terminal block takes M1, the back left motor, on the top two screws and M2, the back right motor, on the bottom two. The right block takes M4, front left, on top and M3, front right, at the bottom. The middle screw of each block stays empty.")


def wheel_test():
    # which way each wheel turns when the robot drives forward: all four roll forward
    g = []
    g.append('<path d="%s" fill="#2b3038" stroke="#0c0e11" stroke-width="2"/>' % plate_outline())
    g.append(draw_part("wheels")[0])
    for wx, wy in ((-96, -64), (96, -64), (-96, 64), (96, 64)):
        ax = wx + (-40 if wx < 0 else 40)
        g.append('<path d="M%d %d V%d m-9 13 l9 -13 l9 13" stroke="%s" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' % (ax, wy + 22, wy - 22, ORANGE))
    g.append(text(0, -140, "FRONT", 20, "middle", "700", DIM))
    svg("wheel-test.svg", "-160 -165 320 300", "\n".join(g),
        "The robot from above with an arrow beside each wheel: when it drives forward, the top of every wheel rolls toward the front.")




# ---- 3. wiring: the analog header, the servo header, the light sensor plug ----------
# one color per part, the same in the pictures and in the guide's tables (css .sw)
PART_COLORS = {"bt": "#1f62c4", "sonar": "#0d8a5f", "ldrL": "#966800", "ldrR": "#8e44ad"}
PART_NAMES = {"bt": "Bluetooth", "sonar": "distance", "ldrL": "left light", "ldrR": "right light"}
# (column, row) -> part; rows 0 +5V, 1 Gnd, 2 A pin
PLUGS = {(0, 0): "bt", (0, 1): "bt", (0, 2): "bt", (1, 2): "bt",
         (2, 0): "sonar", (2, 1): "sonar", (2, 2): "sonar", (3, 2): "sonar",
         (4, 0): "ldrL", (4, 1): "ldrL", (4, 2): "ldrL", (5, 0): "ldrR", (5, 1): "ldrR", (5, 2): "ldrR"}
ALL_PARTS = {"bt", "sonar", "ldrL", "ldrR"}
PIN_NAMES = {(0, 0): "VCC", (0, 1): "GND", (0, 2): "TXD", (1, 2): "RXD",
             (2, 0): "VCC", (2, 1): "GND", (2, 2): "Echo", (3, 2): "Trig"}


def header(name, show, focus=None, alt=""):
    """The analog header from above, board edge at the bottom. show: parts plugged in;
    focus: the one part drawn strong (others faded), its pins named."""
    xs = [40 + i * 62 for i in range(6)]
    ys = [70, 130, 190]
    g = ['<rect x="0" y="10" width="440" height="222" rx="8" fill="#2c7be5" stroke="#1a4f9c" stroke-width="2"/>',
         '<path d="M0 232 H440" stroke="#0c2f5c" stroke-width="4"/>',
         R(xs[0] - 30, ys[0] - 30, xs[5] - xs[0] + 60, ys[2] - ys[0] + 60, "#f2d33c", "#a88d12", 1.5, 3)]
    for y in ys:
        for x in xs:
            g.append(R(x - 7, y - 7, 14, 14, "#6b5a12", "#4a3d0a", 1, 1))
    for (col, row), part in PLUGS.items():
        if part not in show:
            continue
        faded = focus and not part.startswith(focus)
        op = ' opacity="0.35"' if faded else ""
        g.append('<g%s>%s<circle cx="%d" cy="%d" r="13" fill="%s" stroke="#fff" stroke-width="2"/></g>' % (
            op, R(xs[col] - 25, ys[row] - 25, 50, 50, "#202326", "#4a5058", 1.5, 4), xs[col], ys[row], PART_COLORS[part]))
        if focus == part and (col, row) in PIN_NAMES:
            pass
    if focus in ("bt", "sonar"):
        c = 0 if focus == "bt" else 2
        g.append('<path d="M%d %d H%d V%d H%d V%d H%d Z" fill="none" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (
            xs[c] - 30, ys[0] - 30, xs[c] + 30, ys[2] - 30, xs[c + 1] + 30, ys[2] + 30, xs[c] - 30, ORANGE))
    for label, y in (("+5V", ys[0]), ("Gnd", ys[1]), ("A", ys[2])):
        g.append(text(xs[5] + 38, y + 8, label, 23, "start", "700", "#ffffff"))
    for i, x in enumerate(xs):
        g.append(text(x, 264, "A%d" % i, 23, "middle", "700"))
    if focus in ("bt", "sonar"):
        c = 0 if focus == "bt" else 2
        for (col, row), pin in PIN_NAMES.items():
            if PLUGS[(col, row)] != focus:
                continue
            if row == 2:
                g.append(text(xs[col], 294, pin, 21, "middle", "700", ORANGE))

    if focus is None:
        # the overview: every part outlined in its color, the A pin's job under each
        # column, and a bracket naming the part
        for c, part in ((0, "bt"), (2, "sonar")):
            for color, width in (("#ffffff", 9), (PART_COLORS[part], 4.5)):
                g.append('<path d="M%d %d H%d V%d H%d V%d H%d Z" fill="none" stroke="%s" stroke-width="%s" stroke-linejoin="round"/>' % (
                    xs[c] - 29, ys[0] - 29, xs[c] + 29, ys[2] - 29, xs[c + 1] + 29, ys[2] + 29, xs[c] - 29, color, width))
        for c, part in ((4, "ldrL"), (5, "ldrR")):
            for color, width in (("#ffffff", 9), (PART_COLORS[part], 4.5)):
                g.append('<rect x="%d" y="%d" width="56" height="176" rx="5" fill="none" stroke="%s" stroke-width="%s"/>' % (xs[c] - 28, ys[0] - 28, color, width))
        for col, (job, part) in enumerate((("TXD", "bt"), ("RXD", "bt"), ("Echo", "sonar"), ("Trig", "sonar"), ("left", "ldrL"), ("right", "ldrR"))):
            g.append(text(xs[col], 294, job, 20, "middle", "700", PART_COLORS[part]))
        for c0, c1, group, part in ((0, 1, "Bluetooth", "bt"), (2, 3, "Distance", "sonar"), (4, 5, "Light sensors", "ldrL")):
            x0, x1 = xs[c0] - 26, xs[c1] + 26
            col = PART_COLORS[part]
            g.append('<path d="M%d 304 V312 H%d V304" fill="none" stroke="%s" stroke-width="3"/>' % (x0, x1, col if c0 < 4 else INK))
            g.append(text((x0 + x1) / 2, 336, group, 20, "middle", "700", col if c0 < 4 else INK))
    view = "-30 0 540 %d" % (305 if focus in ("bt", "sonar") else 345 if focus is None else 275)
    svg(name, view, "\n".join(g), alt)


def wiring_figs():
    header("hdr-all.svg", ALL_PARTS, None,
           "The analog header from above, board edge at the bottom: six columns A0 to A5, rows +5V, Gnd and A. "
           "Bluetooth, in blue, makes an L at A0 and A1: TXD on A0, RXD on A1. The distance sensor, in green, an L at A2 and A3: Echo on A2, Trig on A3. "
           "The left light sensor, in gold, fills the A4 column, the right one, in purple, the A5 column.")
    header("hdr-bt.svg", ALL_PARTS, "bt",
           "The analog header: the Bluetooth L. VCC on +5V and GND on Gnd in the A0 column, TXD on A0 and RXD on A1 along the board edge.")
    header("hdr-sonar.svg", ALL_PARTS, "sonar",
           "The analog header: the distance sensor L. VCC on +5V and GND on Gnd in the A2 column, Echo on A2 and Trig on A3 along the board edge.")
    header("hdr-ldr.svg", ALL_PARTS, "ldr",
           "The analog header: the two light sensor plugs, the left one on the A4 column and the right one on A5, each covering all three rows.")

    # the IR receiver on the SER1 servo header
    g = []
    g.append(R(0, 20, 220, 210, "#2c7be5", "#1a4f9c", 2, 8))
    g.append(text(110, 56, "motor shield", 18, "middle", "700", "#ffffff"))
    for i, (pin, lab) in enumerate((("S", "S"), ("+", "+"), ("-", "-"))):
        y = 90 + i * 42
        g.append(R(150, y - 14, 28, 28, "#202326", "#000", 1, 3) + R(158, y - 6, 12, 12, "#c9a227", "#7a5c00", 1, 1))
        g.append(text(136, y + 7, lab, 22, "end", "700", "#ffffff"))
    g.append(text(164, 222, "SER1", 20, "middle", "700", "#ffffff"))
    # receiver module
    g.append(R(420, 60, 70, 130, "#1d5fa8", "#0c2f5c", 1.5, 4))
    g.append('<path d="M490 95 h30 a22 22 0 0 1 0 60 h-30 z" fill="#16191e"/>')     # the dark bulb
    for i, lab in enumerate(("S", "+", "-")):
        y = 90 + i * 42
        g.append(R(392, y - 4, 28, 8, "#c9ced6", "#6b7480", 1, 1))
        g.append(text(432, y + 7, lab, 20, "start", "700", "#ffffff"))
        g.append('<path d="M178 %d C 280 %d 300 %d 392 %d" fill="none" stroke="%s" stroke-width="5" stroke-linecap="round"/>' % (y, y, y, y, ["#7a3fb8", "#c0392b", "#222"][i]))
    g.append(text(455, 222, "IR receiver", 18, "middle", "700"))
    g.append(text(530, 80, "bulb", 18, "start", "600", DIM))
    svg("ir-ser1.svg", "-10 10 600 230", "\n".join(g),
        "Three wires from the motor shield's SER1 header to the IR receiver: S to S, + to +, minus to minus. The receiver's dark bulb faces out.")

    # the light sensor plug and how it sits on its column (side view of the header)
    g = []
    g.append(R(40, 30, 36, 120, "#202326", "#000", 1.5, 4))
    for i, (row, col) in enumerate((("+5V", "#222"), ("Gnd", "#c0392b"), ("A", "#e9e2c9"))):
        y = 50 + i * 40
        g.append('<path d="M76 %d C 150 %d 170 %d 250 %d" fill="none" stroke="%s" stroke-width="7" stroke-linecap="round"/>' % (y, y, 90, 90, col))
        g.append('<path d="M76 %d C 150 %d 170 %d 250 %d" fill="none" stroke="#555" stroke-width="1" stroke-linecap="round"/>' % (y, y, 90, 90))
        g.append(text(30, y + 7, row, 19, "end", "700"))
    g.append(R(250, 74, 110, 32, "#2a6fd0", "#173f78", 1.5, 10))
    g.append(text(305, 128, "heat shrink", 16, "middle", "600", DIM))
    g.append('<path d="M360 82 h22 M360 98 h22" stroke="#9aa3ad" stroke-width="3"/>')
    g.append('<circle cx="396" cy="90" r="15" fill="#e8c86a" stroke="#8a6d1c" stroke-width="2"/><path d="M387 84 q9 -5 18 0 M387 90 q9 -5 18 0 M387 96 q9 -5 18 0" stroke="#b0412e" stroke-width="2" fill="none"/>')
    g.append(text(396, 60, "light sensor", 18, "middle", "700"))
    g.append(text(40, 176, "board edge", 16, "start", "600", DIM))
    g.append('<path d="M40 160 H76" stroke="#0c2f5c" stroke-width="4"/>')
    svg("ldr-plug.svg", "-30 20 500 170", "\n".join(g),
        "The light sensor's three-wire plug from the side: its top wire on +5V, the middle one on Gnd, the light-colored wire on the A row at the board edge. The wires run into heat shrink and end at the light sensor.")


# ---- 4. the remote ------------------------------------------------------------------
def remote(name, marks, alt, legend=False):
    """The kit's 17-key remote. marks: key -> label text beside it (left column keys get
    their label on the left, others on the right)."""
    g = [R(0, 0, 200, 420, "#f4f6f8", "#4a5058", 2.5, 26)]
    keys = {}
    keys["up"] = (100, 52); keys["left"] = (52, 100); keys["ok"] = (100, 100); keys["right"] = (148, 100); keys["down"] = (100, 148)
    grid = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"]
    for i, k in enumerate(grid):
        keys[k] = (46 + (i % 3) * 54, 206 + (i // 3) * 52)
    sym = {"up": "&#9650;", "down": "&#9660;", "left": "&#9664;", "right": "&#9654;", "ok": "OK"}
    for k, (x, y) in keys.items():
        on = k in marks
        stroke = ORANGE if on else "#6b7480"
        g.append('<circle cx="%d" cy="%d" r="21" fill="#ffffff" stroke="%s" stroke-width="%s"/>' % (x, y, stroke, 4 if on else 1.6))
        g.append(text(x, y + 8, sym.get(k, k), 20, "middle", "700"))
    out = ['<g>%s</g>' % "".join(g)]
    if legend:
        for i, (k, lab) in enumerate(marks.items()):
            y = 22 + i * 34
            out.append('<circle cx="252" cy="%d" r="16" fill="#fff" stroke="%s" stroke-width="3"/>' % (y, ORANGE))
            out.append(text(252, y + 7, sym.get(k, k), 18, "middle", "700"))
            out.append(text(278, y + 8, lab, 23, "start", "600"))
        svg(name, "-10 -10 510 440", "\n".join(out), alt)
        return
    for k, lab in marks.items():
        x, y = keys[k]
        left = x < 80 if k not in ("left",) else True
        if lab:
            if left:
                out.append(text(-14, y + 7, lab, 19, "end", "700"))
                out.append('<path d="M-8 %d H%d" stroke="%s" stroke-width="1.5"/>' % (y, x - 23, "#9aa3ad"))
            else:
                out.append(text(214, y + 7, lab, 19, "start", "700"))
                out.append('<path d="M%d %d H208" stroke="%s" stroke-width="1.5"/>' % (x + 23, y, "#9aa3ad"))
    svg(name, "-200 -10 600 440", "\n".join(out), alt)


def remotes():
    remote("remote-drive.svg", {"up": "forward", "down": "back", "left": "slide left", "right": "slide right",
                                "ok": "", "1": "turn left", "3": "turn right", "7": "diagonal left", "9": "diagonal right", "0": "stop"},
           "The remote: hold the up arrow to drive forward, down for back, left and right arrows to slide sideways, 1 and 3 to turn left and right, 7 and 9 to drive diagonally, 0 or OK to stop.")
    remote("remote-steps.svg", {"up": "forward (cm)", "down": "back (cm)", "left": "slide left (cm)", "right": "slide right (cm)",
                                "1": "turn left (degrees)", "3": "turn right (degrees)", "7": "diagonal left (cm)", "9": "diagonal right (cm)",
                                "5": "pause (seconds)", "8": "repeat (times)", "2": "run program (slot)", "0": "circle (cm across)"},
           "The remote's step keys in a program: arrows move a number of centimeters, 1 and 3 turn a number of degrees, 7 and 9 go diagonally, 5 pauses, 8 repeats, 2 runs another program, 0 drives a circle.", legend=True)


# ---- 5. light bot: teaching the flashlight ------------------------------------------
def light_figs():
    from robot_svg import bot_top
    panels = [("left", "shine on one", "tick"), (None, "light away", ""), ("right", "shine on the other", "tick"), (None, "light away", "nod: ready")]
    g = []
    for i, (side, lab, ans) in enumerate(panels):
        cx = 110 + i * 230
        g.append(R(cx - 105, 10, 210, 300, "#ffffff", "#c9ced6", 2, 14))
        g.append(bot_top(cx, 212, 0, 0.6, True, "lt%d" % i))
        if side:
            sx = cx + (-46 if side == "left" else 46) * 0.6
            sy = 212 - 104 * 0.6
            fx, fy = sx + (-22 if side == "left" else 22), sy - 52
            g.append('<path d="M%.1f %.1f L%.1f %.1f L%.1f %.1f Z" fill="#ffd54a" opacity="0.55"/>' % (fx - 14, fy, fx + 14, fy, sx, sy))
            g.append('<path d="M%.1f %.1f L%.1f %.1f L%.1f %.1f Z" fill="none" stroke="#c99a00" stroke-width="2"/>' % (fx - 14, fy, fx + 14, fy, sx, sy))
            g.append(R(fx - 12, fy - 40, 24, 40, "#4a5058", "#222", 1.5, 5))
        else:
            g.append(text(cx, 80, "(nothing)", 20, "middle", "600", DIM))
        g.append(text(cx, 300 - 4, lab, 21, "middle", "700"))
        if ans:
            g.append(text(cx + 10, 36, ans, 21, "middle", "700", ORANGE))
        g.append(text(cx - 92, 36, str(i + 1), 22, "start", "700", DIM))
    svg("light-teach.svg", "0 0 920 320", "\n".join(g),
        "Teaching the flashlight in four steps: 1 shine on one light sensor, the robot ticks; 2 take the light away; 3 shine on the other sensor, a tick; 4 take the light away, the robot nods and is ready.")


# ---- 6. Sticks: what each thumb does -------------------------------------------------
def sticks_fig():
    g = [R(0, 0, 900, 380, "#ffffff", "#4a5058", 3, 40)]
    def arrow(x1, y1, x2, y2):
        import math as m
        a = m.atan2(y2 - y1, x2 - x1)
        hx1, hy1 = x2 - 16 * m.cos(a - 0.5), y2 - 16 * m.sin(a - 0.5)
        hx2, hy2 = x2 - 16 * m.cos(a + 0.5), y2 - 16 * m.sin(a + 0.5)
        return ('<path d="M%.1f %.1f L%.1f %.1f M%.1f %.1f L%.1f %.1f L%.1f %.1f" fill="none" stroke="%s" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
                % (x1, y1, x2, y2, hx1, hy1, x2, y2, hx2, hy2, ORANGE))
    for cx, labels in ((225, ("faster", "slower (bottom: stop)", "turn left", "turn right")),
                       (675, ("forward", "back", "slide left", "slide right"))):
        cy = 200
        g.append('<circle cx="%d" cy="%d" r="100" fill="none" stroke="#9aa3ad" stroke-width="3"/>' % (cx, cy))
        g.append('<circle cx="%d" cy="%d" r="34" fill="#c9ced6" stroke="#6b7480" stroke-width="2"/>' % (cx, cy))
        g.append(arrow(cx, cy - 40, cx, cy - 88) + arrow(cx, cy + 40, cx, cy + 88) + arrow(cx - 40, cy, cx - 88, cy) + arrow(cx + 40, cy, cx + 88, cy))
        up, down, left, right = labels
        g.append(text(cx, cy - 112, up, 24, "middle", "700"))
        g.append(text(cx, cy + 132, down, 24, "middle", "700"))
        g.append(text(cx - 108, cy + 8, left, 22, "end", "700"))
        g.append(text(cx + 108, cy + 8, right, 22, "start", "700"))
    g.append(text(225, 34, "LEFT THUMB", 20, "middle", "700", DIM))
    g.append(text(675, 34, "RIGHT THUMB", 20, "middle", "700", DIM))
    g.append('<path d="M450 20 V360" stroke="#c9ced6" stroke-width="2"/>')
    svg("sticks.svg", "-20 -10 940 400", "\n".join(g),
        "The phone sideways with two sticks. Left thumb: up is faster, down is slower and all the way down stops, left and right turn. Right thumb: up is forward, down is back, left and right slide sideways.")


def bt_list_fig():
    g = [R(0, 0, 420, 330, "#ffffff", "#4a5058", 2.5, 16)]
    g.append(text(24, 44, "robotics.makerlabkids.com wants to pair", 19, "start", "700"))
    rows = [("Comet", 2), ("Pixel", 4), ("HC-06", 1)]
    for i, (name, bars) in enumerate(rows):
        y = 70 + i * 62
        pick = bars == 4
        g.append(R(16, y, 388, 52, "#ffffff", ORANGE if pick else "#c9ced6", 4 if pick else 1.5, 8))
        g.append(text(36, y + 34, name, 22, "start", "700" if pick else "600"))
        for b in range(4):
            h = 8 + b * 7
            g.append(R(330 + b * 14, y + 40 - h, 9, h, "#1c1f24" if b < bars else "#e1e5ea", "none", 0, 1))
        if pick:
            g.append(text(130, y + 34, "your robot's name", 19, "start", "700", ORANGE))
    g.append(R(220, 270, 84, 40, "#ffffff", "#9aa3ad", 1.5, 8) + text(262, 297, "Cancel", 18, "middle", "600"))
    g.append(R(316, 270, 84, 40, "#1f62c4", "#1f62c4", 1.5, 8) + text(358, 297, "Pair", 18, "middle", "700", "#ffffff"))
    svg("bt-list.svg", "-4 -4 428 338", "\n".join(g),
        "The phone's Bluetooth list with three robots: Comet, Pixel and one called HC-06 (a new module nobody has named yet). Pick your robot's name, here Pixel, the one with the most signal bars when the phone is right next to it. Then press Pair.")


# ---- 8. calibration ------------------------------------------------------------------
def cal_figs():
    from robot_svg import bot_top
    # turn: on the line, four right turns, where it points after
    g = ['<path d="M20 170 H620" stroke="#c99a00" stroke-width="10" stroke-linecap="round" opacity="0.7"/>']
    g.append(bot_top(140, 170, 90, 0.5, False, "ct0"))
    g.append('<path d="M140 92 a78 78 0 1 1 -1 0" fill="none" stroke="%s" stroke-width="4" stroke-dasharray="10 8"/>' % ORANGE)
    g.append('<path d="M131 84 l10 8 l-10 8" fill="none" stroke="%s" stroke-width="4"/>' % ORANGE)
    g.append(text(140, 282, "before: nose", 20, "middle", "700") + text(140, 306, "along the line", 20, "middle", "700"))
    g.append(text(140, 70, "turn right x 4", 20, "middle", "700", ORANGE))
    g.append(bot_top(450, 170, 102, 0.5, False, "ct1"))
    g.append('<path d="M450 170 L620 170" stroke="#6b7480" stroke-width="2" stroke-dasharray="6 5"/><path d="M450 170 L616 205" stroke="%s" stroke-width="3"/>' % ORANGE)
    g.append(text(620, 240, "12 degrees too far", 19, "end", "700", ORANGE))
    g.append(text(450, 282, "after: match the", 20, "middle", "700") + text(450, 306, "picture on the page", 20, "middle", "700"))
    svg("cal-turn.svg", "0 40 640 280", "\n".join(g),
        "Turn test: the robot starts with its nose along a line and turns right four times. If it ends up pointing a little past the line, it turned too far; you match the picture on the page to it.")

    # meter: start line, 1 m line, the path drifting right
    g = []
    g.append('<path d="M40 440 H360" stroke="#1c1f24" stroke-width="4"/><path d="M40 60 H360" stroke="#1c1f24" stroke-width="4"/>')
    g.append(text(370, 448, "start line", 26, "start", "700") + text(370, 68, "1 meter", 26, "start", "700"))
    g.append('<path d="M150 440 V40" stroke="#6b7480" stroke-width="2" stroke-dasharray="8 6"/>')
    g.append('<path d="M150 440 Q150 220 198 82" fill="none" stroke="%s" stroke-width="4"/>' % ORANGE)
    g.append(bot_top(200, 92, 14, 0.42, False, "cm0"))
    g.append('<path d="M150 22 H200" stroke="#1c1f24" stroke-width="2.5"/><path d="M150 14 v16 M200 14 v16" stroke="#1c1f24" stroke-width="2.5"/>')
    g.append(text(214, 30, "how far to the side", 26, "start", "700"))
    g.append('<path d="M60 440 V60" stroke="#1c1f24" stroke-width="2.5"/><path d="M52 440 h16 M52 60 h16" stroke="#1c1f24" stroke-width="2.5"/>')
    g.append(text(48, 260, "how far", 26, "end", "700"))
    g.append(bot_top(150, 478, 0, 0.42, False, "cm1"))
    svg("cal-meter.svg", "-70 0 610 540", "\n".join(g),
        "One meter test: the robot starts with its front on the start line. Measure how far its front went, and how far the middle of its front ended up to the side of the straight line ahead.")

    # a square that does not close: ONLY the turn is off (15 degrees too far at every
    # corner), the sides are the right length and straight, so the error adds up: 15, 30,
    # 45, and the robot ends pointing 60 degrees off (the user, 2026-12-08)
    side, err = 200, 15
    pts, heading = [(60.0, 300.0)], 0.0             # heading: degrees clockwise from up
    for k in range(4):
        x, y = pts[-1]
        pts.append((x + side * math.sin(math.radians(heading)), y - side * math.cos(math.radians(heading))))
        heading += 90 + err
    g = ['<path d="M60 300 V100 H260 V300 Z" fill="none" stroke="#9aa3ad" stroke-width="4" stroke-dasharray="12 9"/>']
    g.append('<path d="M%s" fill="none" stroke="%s" stroke-width="5" stroke-linejoin="round"/>' % (" L".join("%.1f %.1f" % q for q in pts), ORANGE))
    # where it points at the end: 60 degrees past where it started
    ex, ey = pts[-1]
    hx, hy = ex + 46 * math.sin(math.radians(heading)), ey - 46 * math.cos(math.radians(heading))
    g.append('<path d="M%.1f %.1f L%.1f %.1f" stroke="%s" stroke-width="4"/>' % (ex, ey, hx, hy, ORANGE))
    g.append('<path d="M%.1f %.1f V%.1f" stroke="#6b7480" stroke-width="2.5" stroke-dasharray="6 5"/>' % (ex, ey, ey - 46))
    a2 = math.radians(heading)
    g.append('<path d="M%.1f %.1f l%.1f %.1f M%.1f %.1f l%.1f %.1f" stroke="%s" stroke-width="4" stroke-linecap="round"/>' % (
        hx, hy, -12 * math.sin(a2 - 0.5), 12 * math.cos(a2 - 0.5), hx, hy, -12 * math.sin(a2 + 0.5), 12 * math.cos(a2 + 0.5), ORANGE))
    g.append('<circle cx="60" cy="300" r="9" fill="#1c1f24"/><circle cx="%.1f" cy="%.1f" r="8" fill="none" stroke="%s" stroke-width="4"/>' % (ex, ey, ORANGE))
    g.append(text(60, 336, "start", 24, "middle", "700"))
    # how far off it points after each corner
    for (x, y), lab, dx, dy, anc in ((pts[1], "15&#176; off", -14, -10, "end"), (pts[2], "30&#176; off", 14, -8, "start"),
                                     (pts[3], "45&#176; off", 10, 30, "start"), (pts[4], "60&#176; off", -14, 30, "end")):
        g.append(text(x + dx, y + dy, lab, 24, anc, "700", ORANGE))
    g.append(text(160, 60, "what it should do", 22, "middle", "700", DIM))
    g.append(text(44, 262, "what it", 22, "end", "700", ORANGE) + text(44, 288, "actually does", 22, "end", "700", ORANGE))
    svg("cal-square.svg", "-115 30 490 340", "\n".join(g),
        "A square program with only its turn off: every right turn goes 15 degrees too far. The sides are the right length, but the error adds up corner by corner: 15, 30, 45 degrees off, and it ends pointing 60 degrees off, away from where it started.")

    # slide pairs: the two diagonal pairs
    g = []
    g.append(bot_top(0, 0, 0, 0.9, False, "cs0"))
    for (x, y, col) in ((-70, -58, ORANGE), (70, 58, ORANGE), (70, -58, "#1f62c4"), (-70, 58, "#1f62c4")):
        g.append('<rect x="%d" y="%d" width="44" height="70" rx="10" fill="none" stroke="%s" stroke-width="6"/>' % (x - 22, y - 35, col))
    g.append('<path d="M-70 -58 L70 58" stroke="%s" stroke-width="4" stroke-dasharray="10 7"/><path d="M70 -58 L-70 58" stroke="#1f62c4" stroke-width="4" stroke-dasharray="10 7"/>' % ORANGE)
    g.append(text(-130, -54, "orange", 22, "end", "700", ORANGE) + text(130, 66, "orange", 22, "start", "700", ORANGE))
    g.append(text(130, -54, "blue", 22, "start", "700", "#1f62c4") + text(-130, 66, "blue", 22, "end", "700", "#1f62c4"))
    g.append(text(0, -128, "FRONT", 20, "middle", "700", DIM))
    svg("cal-pairs.svg", "-240 -150 480 260", "\n".join(g),
        "The robot from above with its two wheel pairs: orange is front left and back right, blue is front right and back left.")


meet_robot()
meet_photo()
battery_holder()
assembly()
closeups()
terminals()
wheel_test()
wiring_figs()
remotes()
light_figs()
sticks_fig()
bt_list_fig()
cal_figs()
