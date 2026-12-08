# Draws our mecanum bot (the LAFVIN 4WD kit) in a stylized front-quarter view, the
# way the product photo img/mecanumbot.png shows it: front to the lower left, left
# side toward you, seen a little from above. Writes two SVGs for instruction pages:
#   img/mecanumbot-3q.svg        the robot as it comes
#   img/mecanumbot-3q-light.svg  the same with a light sensor on each front corner
# Run: python3 scripts/draw-bot3q.py
# Robot coordinates are millimeters: x to the robot's right, y forward, z up.
import math
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SCALE = 0.85
CX, CY = 200, 196


def P(x, y, z):
    """Robot millimeters to screen pixels, seen from the front left corner, above: the
    front faces the lower left, the left side the lower right (like the photo)."""
    return (CX + SCALE * (-0.85 * x - 0.75 * y), CY + SCALE * (-0.42 * x + 0.55 * y - 0.9 * z))


def poly(points, fill, stroke=None, width=1.2, extra=""):
    d = " ".join(f"{x:.1f},{y:.1f}" for x, y in points)
    s = f' stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round"' if stroke else ""
    return f'<polygon points="{d}" fill="{fill}"{s}{extra}/>'


def path(points, stroke, width, closed=False, fill="none"):
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in points) + (" Z" if closed else "")
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'


def rounded_rect(x0, x1, y0, y1, r, z, steps=6):
    """A rounded rectangle in the plane z, as a list of screen points."""
    pts = []
    for cx, cy, a0 in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)):
        for i in range(steps + 1):
            a = math.radians(a0 + 90 * i / steps)
            pts.append(P(cx + r * math.cos(a), cy + r * math.sin(a), z))
    return pts


def prism(x0, x1, y0, y1, z0, z1, top, front, side):
    """A box: its left side (x0), front (y1) and top are the faces we see."""
    out = [poly([P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1)], side),
           poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], front),
           poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], top)]
    return "".join(out)


def closeness(x, y, z):
    """How near a robot point is to us (bigger = nearer): along the view direction of P()."""
    return -x + 1.133 * y + 1.159 * z


def disc(xf, yc, zc, radius, n=40):
    return [P(xf, yc + radius * math.cos(t), zc + radius * math.sin(t)) for t in [2 * math.pi * k / n for k in range(n)]]


def wheel(xc, yc, roller_sign):
    """A mecanum wheel on an axle along x at (xc, yc), like the kit's: two yellow side
    plates and nine fat black rollers between them, each set at 45 degrees and standing
    out past the plates. We see its -x face (the outside of a left wheel, the inside of a
    right one), so it is drawn back to front: the far plate, the rollers nearest-last,
    then the near plate. roller_sign: +1 or -1, which way the rollers lean (the four make
    an X from above)."""
    r, half = 32, 15
    zc = r
    near_x, far_x = xc - half, xc + half
    plate_r = r * 0.80
    n = 9
    twist = roller_sign * 0.55                 # how far round the tread a roller leans, end to end
    out = [poly(disc(far_x + 2, yc, zc, plate_r), "#d9a400", "#a77f00", 1)]
    rollers = []
    span = 2 * math.pi / n * 0.80              # a roller's width round the wheel (small gaps between)
    for i in range(n):
        mid = 2 * math.pi * (i + 0.5) / n
        steps = 10
        pts1, pts2, spine = [], [], []
        for k in range(steps + 1):
            u = k / steps                      # 0 at the far end, 1 at the near end
            x = far_x + (near_x - far_x) * u
            fat = 0.5 + 0.5 * math.sin(math.pi * u)       # a barrel: round, thin at the ends
            rr = plate_r + (r - plate_r) * (0.35 + 0.65 * math.sin(math.pi * u))
            a = mid + twist * (u - 0.5)
            pts1.append(P(x, yc + rr * math.cos(a - span / 2 * fat), zc + rr * math.sin(a - span / 2 * fat)))
            pts2.append(P(x, yc + rr * math.cos(a + span / 2 * fat), zc + rr * math.sin(a + span / 2 * fat)))
            spine.append(P(x, yc + rr * math.cos(a), zc + rr * math.sin(a)))
        depth = closeness(xc, yc + r * math.cos(mid), zc + r * math.sin(mid))
        svg = poly(pts1 + pts2[::-1], "#24272d", "#0b0c0f", 0.9) + path(spine[2:-2], "#4b515b", 1.6)
        rollers.append((depth, svg))
    for _depth, svg in sorted(rollers):
        out.append(svg)
    out.append(poly(disc(near_x - 1, yc, zc, plate_r), "#f6c21c", "#a77f00", 1.2))       # the yellow side plate
    for i in range(n):                         # the plate's lobes that hold each roller's end
        t = 2 * math.pi * (i + 0.5) / n
        out.append(poly(disc_at(near_x - 1.2, yc + plate_r * 0.86 * math.cos(t), zc + plate_r * 0.86 * math.sin(t), 2.4, 10), "#c99a00"))
    out.append(poly(disc(near_x - 1.5, yc, zc, r * 0.5, 32), "#f9cf3a", "#c99a00", 0.8))     # its raised center
    out.append(poly(disc(near_x - 2, yc, zc, r * 0.24, 24), "#17191d", "#000", 0.8))      # the black hub
    out.append(poly(disc(near_x - 2.5, yc, zc, r * 0.08, 12), "#3a3e45"))
    return "".join(out)


def disc_at(xf, yc, zc, radius, n=12):
    return disc(xf, yc, zc, radius, n)


def motor(xc, yc):
    """The yellow gear motor, mounted under the lower deck from the wheel in toward the middle."""
    x_in = -20 if xc < 0 else 20
    x0, x1 = (min(xc + 17, x_in), max(xc + 17, x_in)) if xc < 0 else (min(x_in, xc - 17), max(x_in, xc - 17))
    return prism(x0, x1, yc - 11, yc + 11, 14, 35, "#f6c21c", "#e3ad12", "#c9960b")


def ldr(x, y, z):
    """A light sensor on a front corner, leaning out and down, with its two legs."""
    head = [P(x + 7 * math.cos(t), y + 9, z + 7 * math.sin(t)) for t in [2 * math.pi * k / 20 for k in range(20)]]
    legs = path([P(x - 2, y, z + 10), P(x - 2, y + 7, z + 2)], "#9aa3ad", 1.6) + path([P(x + 2, y, z + 10), P(x + 2, y + 7, z + 2)], "#9aa3ad", 1.6)
    zig = path([P(x - 4, y + 9.5, z + 2), P(x + 4, y + 9.5, z + 1), P(x - 4, y + 9.5, z), P(x + 4, y + 9.5, z - 1), P(x - 4, y + 9.5, z - 2)], "#c0541a", 1.4)
    return legs + poly(head, "#f1e9d6", "#b9a47a", 1.4) + zig


def robot(light=False):
    track, base = 156, 128
    parts = []
    # far side first: the right wheels sit behind the chassis
    for y in (-base / 2, base / 2):
        parts.append(wheel(track / 2, y, -1 if y > 0 else 1))
    for x in (track / 2, -track / 2):          # the motors, under the deck
        for y in (-base / 2, base / 2):
            parts.append(motor(x, y))
    # the battery box hangs UNDER the lower plate, in the middle, its cells lying across
    # the robot (left to right); its switch and wires are at the robot's left end
    parts.append(prism(-40, 40, -21, 21, 22, 36, "#0f1216", "#1a1e24", "#14171c"))
    parts.append(prism(-46, -40, -10, 0, 26, 33, "#f4f6f8", "#d5d9de", "#c4c9cf"))
    # lower plate (z 40), with a little thickness
    lower = (-58, 58, -111, 111, 16)
    parts.append(poly(rounded_rect(*lower[:4], lower[4], 36), "#0c0d10"))
    parts.append(poly(rounded_rect(*lower[:4], lower[4], 40), "#22262d", "#0c0d10", 1.2))
    for x, y in ((-46, -92), (46, -92), (-46, 0), (46, 0), (-46, 92), (46, 92)):
        parts.append(poly(rounded_rect(x - 2.5, x + 2.5, y - 10, y + 10, 2.4, 40.2, 3), "#3a414b"))
    # brass standoffs up to the upper plate
    for x, y in ((-44, -40), (44, -40), (-44, 40), (44, 40)):
        parts.append(path([P(x, y, 40), P(x, y, 82)], "#c9a227", 3.2))
    # upper plate (z 84)
    upper = (-50, 50, -60, 58, 14)
    parts.append(poly(rounded_rect(*upper[:4], upper[4], 81), "#0c0d10"))
    parts.append(poly(rounded_rect(*upper[:4], upper[4], 84), "#22262d", "#0c0d10", 1.2))
    # the Arduino (teal) with the motor shield (blue) stacked on it
    parts.append(prism(-27, 27, -48, 22, 84, 90, "#0d8a99", "#0b7480", "#09636d"))
    parts.append(prism(-27, 27, -46, 18, 96, 99, "#1b4fa6", "#163f86", "#123570"))
    for x0 in (-27, 27 - 3.4):    # header strips down the shield's edges
        parts.append(prism(x0, x0 + 3.4, -42, 14, 99, 104, "#0b0d10", "#0b0d10", "#0b0d10"))
    for x in (-13, 4):            # two chips
        parts.append(prism(x, x + 9, -30, -8, 99, 103, "#0b0d10", "#16181c", "#111317"))
    for x, y in ((-20, 12), (2, 12), (-20, -44), (2, -44)):   # blue terminal blocks
        parts.append(prism(x, x + 18, y, y + 8, 99, 108, "#3d8ce6", "#2f75c8", "#2a68b2"))
    parts.append(prism(16, 26, -18, -6, 99, 106, "#f2d33c", "#d9bb2a", "#c4a822"))   # the analog header
    # red and black motor wires: out of the shield's front terminal blocks, down through
    # holes in the upper deck to the motors (out of sight below)
    for bx, hx in ((-11, -36), (11, 36)):
        for dx, color in ((-2.5, "#e33b2e"), (2.5, "#1a1c20")):
            a, b, c = P(bx + dx, 20, 108), P(bx + dx + (hx - bx) * 0.5, 34, 112), P(hx + dx, 34, 84)
            parts.append(f'<path d="M{a[0]:.1f} {a[1]:.1f} Q{b[0]:.1f} {b[1]:.1f} {c[0]:.1f} {c[1]:.1f}" fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round"/>')
        h = P(hx, 34, 84)
        parts.append(f'<ellipse cx="{h[0]:.1f}" cy="{h[1]:.1f}" rx="5" ry="2.6" fill="#050608"/>')
    # the Bluetooth module stands on the lower deck, in front of the upper deck and behind
    # the distance sensor, its pins at the top
    bt = (-46, -30, 68, 71, 42, 74)
    parts.append(prism(bt[0], bt[1], bt[2], bt[3], bt[4], bt[5], "#1f62c4", "#2a6fd0", "#1a53a6"))
    parts.append(prism(bt[0] + 2, bt[1] - 2, 73, 74, 50, 64, "#11151b", "#2b3038", "#11151b"))   # its chip
    def ribbon(starts, mid, end, gap):
        """Four dupont wires: they leave the header spread out, come together into a flat
        ribbon and run side by side to the part's pins."""
        colors = ("#e33b2e", "#f6c21c", "#f4f6f8", "#2fa866")
        for i, (color, st) in enumerate(zip(colors, starts)):
            off = (i - 1.5) * gap
            m = (mid[0] + off, mid[1], mid[2])
            e = (end[0] + off, end[1], end[2])
            p0, p1 = P(*st), P(st[0], st[1], st[2] + 10)
            pm, pe = P(*m), P(*e)
            pc = P(m[0], (m[1] + e[1]) / 2, m[2] + 4)
            parts.append(f'<path d="M{p0[0]:.1f} {p0[1]:.1f} C{p1[0]:.1f} {p1[1]:.1f} {pm[0]:.1f} {pm[1] - 10:.1f} {pm[0]:.1f} {pm[1]:.1f} Q{pc[0]:.1f} {pc[1]:.1f} {pe[0]:.1f} {pe[1]:.1f}" fill="none" stroke="#0b0c0f" stroke-width="3.2" stroke-linecap="round"/>')
            parts.append(f'<path d="M{p0[0]:.1f} {p0[1]:.1f} C{p1[0]:.1f} {p1[1]:.1f} {pm[0]:.1f} {pm[1] - 10:.1f} {pm[0]:.1f} {pm[1]:.1f} Q{pc[0]:.1f} {pc[1]:.1f} {pe[0]:.1f} {pe[1]:.1f}" fill="none" stroke="{color}" stroke-width="2" stroke-linecap="round"/>')
    # four from the shield's left-hand header to the Bluetooth module's pins
    ribbon([(-25.5, y, 104) for y in (-30, -18, -6, 6)], (-34, 44, 100), (-38, 69.5, 74), 2.4)
    # the IR receiver: a small board on the back of the distance sensor, its black dome up
    parts.append(prism(8, 22, 90, 96, 54, 72, "#1f62c4", "#2a6fd0", "#1a53a6"))
    parts.append(prism(11, 19, 90, 93, 72, 80, "#16181c", "#202329", "#121418"))
    # four from the shield's right-hand header, bunched into a ribbon, down into the back
    # of the distance sensor
    ribbon([(25.5, y, 104) for y in (-30, -18, -6, 6)], (8, 44, 104), (-6, 97, 66), 2.4)
    # sonar on the front of the lower plate: a board facing forward with two eyes
    parts.append(prism(-26, 26, 96, 100, 40, 66, "#1f62c4", "#2a6fd0", "#1a53a6"))
    for ex in (-13, 13):
        rim = [P(ex + 9 * math.cos(t), 100, 53 + 9 * math.sin(t)) for t in [2 * math.pi * k / 24 for k in range(24)]]
        face = [P(ex + 9 * math.cos(t), 112, 53 + 9 * math.sin(t)) for t in [2 * math.pi * k / 24 for k in range(24)]]
        parts.append(poly(rim, "#9aa1a9"))
        side = [P(ex - 9, 100, 53), P(ex - 9, 112, 53)]
        parts.append(poly([P(ex + 9 * math.cos(t), 100 + 12 * s, 53 + 9 * math.sin(t)) for s, t in
                           [(0, 2 * math.pi * k / 24) for k in range(13)] + [(1, 2 * math.pi * k / 24) for k in range(12, -1, -1)]], "#b8bec6"))
        parts.append(poly(face, "#cdd2d8", "#8f969e", 1))
        mesh = [P(ex + 6 * math.cos(t), 112.5, 53 + 6 * math.sin(t)) for t in [2 * math.pi * k / 20 for k in range(20)]]
        parts.append(poly(mesh, "#2a2f36"))
    if light:
        parts.append(ldr(50, 104, 42))     # right front corner first (behind)
    # near side last: the left wheels and their motors are closest to us
    for y in (-base / 2, base / 2):
        parts.append(wheel(-track / 2, y, 1 if y > 0 else -1))
    if light:
        parts.append(ldr(-50, 104, 42))
    return "\n".join(parts)


def write(name, light):
    title = "Our mecanum robot" + (" with its two light sensors" if light else "")
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="55 58 290 228" role="img" aria-label="{title}, seen from the front left: '
           'four yellow mecanum wheels, a black two-deck chassis, the blue motor shield on top, the sonar\'s two eyes on the front with the IR receiver behind it, the Bluetooth module behind them and a ribbon of wires from the shield to each'
           + (', and a light sensor on each front corner' if light else '') + '.">\n<title>' + title + '</title>\n' + robot(light) + "\n</svg>\n")
    open(os.path.join(ROOT, "img", name), "w").write(svg)
    print("wrote img/" + name)


write("mecanumbot-3q.svg", False)
write("mecanumbot-3q-light.svg", True)
