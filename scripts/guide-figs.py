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
        (P(0, 112, 62), L, 104, "Distance sensor", "end"),
        (P(50, 112, 42), L, 160, "Light sensor", "end"),
        (P(-95, 64, 32), L, 238, "Mecanum wheel", "end"),
        (P(20, -50, 124), R, 58, "Bluetooth", "start"),
        (P(0, -84, 66), R, 104, "Batteries", "start"),
        (P(-6, -14, 104), R, 150, "Motor shield", "start"),
        (P(-27, -42, 88), R, 196, "Arduino Uno", "start"),
        (P(44, 40, 60), R, 244, "Brass pillar", "start"),
    ]
    out = [body]
    for pt, lx, ly, lab, anc in marks:
        out.append(callout(pt, lx, ly, lab, anc))
    svg("meet-robot.svg", "-120 36 625 250", "\n".join(out),
        "Our robot from the front left, with its parts named: distance sensor at the front, a light sensor on each front corner, four mecanum wheels each with its own motor, the Arduino Uno with the motor shield on top, the Bluetooth module, the two batteries, and the brass pillars between the decks.")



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
    out.append(text(185, 212, "the flat end (&#8722;) goes against the spring", 15, "middle", "600", INK))
    # the switch on the side
    out.append('<rect x="350" y="86" width="14" height="38" rx="3" fill="#444b55" stroke="#000" stroke-width="1.5"/><rect x="352" y="90" width="10" height="14" rx="2" fill="#e8ecef"/>')
    out.append(text(372, 100, "switch", 14, "start", "600", INK))
    svg("battery-holder.svg", "10 10 420 215", "\n".join(out),
        "The battery holder from above: two 18650 cells side by side, pointing opposite ways. Each flat minus end sits against a spring, the bumped plus end at the other side. The switch is on the side of the holder.")


meet_robot()
battery_holder()
