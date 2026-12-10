# CLAUDE.md

This repository is robotics.makerlabkids.com: the robot workshop pages and firmware
that used to live under /abot/ on makerlabkids.com. The site root here is what
/abot/ was there. The pages sit at the site root, so `ir.html` is https://robotics.makerlabkids.com/ir.
Until 2026-12-10 they were under mecanum/ (/mecanum/ir); `_redirects` sends every old /mecanum/ address
(one exact rule per file; every * rule stays at the END of _redirects: Cloudflare counts every rule
after the first * rule as a wildcard rule and fails the deploy past 100) to the root and /mecanum/ to /app (the Workshop app, app.html), and robot.html drops an old /mecanum/ from
its # part; `scripts/check-redirects.js` (in test:site) checks them all. The printed guide 1.0.0 and the PDF sheets in resources/ still say /mecanum/...: keep
those redirects for good. A root page and a sketch folder can share a name (calibration.html and
calibration/): /calibration serves the page (Cloudflare, scripts/serve.js and test-site.js agree).
Links to the main site are absolute (https://makerlabkids.com/...).

**Read NOTES.md next**: where things stand, open items, the robot troubleshooting log,
setting up a fresh container, and how the user likes to work. Keep it current.

This repository is the source (since 2026-10-21): edit and commit here. The main
repo's `_redirects` sends makerlabkids.com/abot/* here; there is no staging step any more.
Large local-only files (the assembly video, the kit PDFs, lafvin/) sit in this
folder but are gitignored. `wiring.html` is the wiring page (robot + LDRs):
keep it in step with the pin plan in the sketches.

Static site, no build. A Cloudflare Worker named robotics deploys main from the GitHub repository
MakerLabKids/robotics to https://robotics.makerlabkids.com (Workers Builds runs `npx wrangler deploy`;
`wrangler.jsonc` keeps the name robotics: another name would deploy a second worker). The files are
static assets; the Worker script (worker/index.js) answers only /api/*: robot soccer
(worker/soccer.js, state in one Durable Object, referee code "supersecret" checked there, never in a
page). `scripts/serve.js` answers /api/soccer the same way for local testing. `_headers` sets a
Content-Security-Policy without unsafe-eval: never add eval or new Function to a page.
The site is an installable app that works offline (manifest.webmanifest, sw.js: network
first, a kept copy offline; change its VERSION when its PRECACHE list changes; it follows _redirects
itself offline: run `node scripts/sw-redirects.js` after changing _redirects, test:site checks). Robot soccer
with no internet: field mode, scripts/field-mode.md (serve.js over https on a laptop on a
no-internet router). Soccer starts and stops on the server's clock (Start 3 s ahead, Pause/Stop
1 s ahead) so every robot moves at the same moment: keep that in worker/soccer.js and sticks.html.
`.assetsignore` lists the repo files the site does not serve (this file, READMEs,
scripts/, the git folder). Retired pages and files go in `archive/`, not the bin.

## What the site shows (2026-10-22)

The live site is for the ONE current class, at where it is now: nothing that reads
like a schedule. Three tiers:

- **Live (in the nav):** Home, IR Remote (since 2026-11-10 a section: Remote guide,
  Programming with IR Remote = ir.html, Program a square, Challenges), Light bot
  (moth mode `# # 1`, cockroach mode `# # 2`), Sticks (labeled Bluetooth until 2026-11-10; its subnav is
  still titled Bluetooth; since 2026-11-05: Plug in the module, How to connect,
  bluetooth.html, and Drive with Sticks, sticks.html), Calibration
  (tune.html, its own top-level item since 2026-11-10, no subnav; the set-aside
  Calibrate page is a different one), Wiring, Blockly (blocks.html, labeled Blocks until 2026-11-10; taught
  since 2026-11-10: the lead tile on Home, programs run or saved over Bluetooth), Lessons (talking points: no numbers, no order, no "next week").
- **Set aside (comes back later):** the Workshop app (app.html),
  Calibrate, Rename, Holonomic notes. They stay where they are, out of the nav, with a
  "Set aside for now" subnav and a row on /archive/.
- **Retired:** the 2WD robot in archive/2wd/, its flyers in archive/flyers/. `_redirects`
  sends the old URLs there. Retire by moving into archive/, never by deleting.

Every page gets the same nav bar and footer from `scripts/site-nav.js` (markup copied
between marker comments, styled by css/nav.css). Change the nav there and run
`node scripts/site-nav.js`; `npm run test:site` fails if a page's copy drifts. A new
page needs an entry in its PAGES list. Nav links use clean URLs (/ir).
`FEATURED` there is this week's lesson: its nav item breathes (slow orange glow, still
under reduced motion) on every page but its own; "" turns it off.

## Robot pictures

- `img/mecanumbot.png`: the kit's product photo (front quarter view), for when a photo is right.
- `img/mecanumbot-3q.svg` and `img/mecanumbot-3q-light.svg` (with the two front light sensors):
  a stylized front-quarter drawing for instruction pages, made by `scripts/draw-bot3q.py`.
- From above: `bot_top()` in `scripts/ldr-figs.py` is the Blocks simulator's drawing
  (`drawRobotPicture` in blocks.html) as SVG. Use these, not new one-off robots.

## Mecanum calibration sketch

`calibration/calibration.ino` is a small sketch for calibrating BY HAND,
one number at a time: `o<mode>,<power>,<ms>;` measuring runs (all wheels at
one power, no curve/trims/ramp) and `m...` moves exactly as the robot drives
them. Each measured number goes into the CONFIG constants of BOTH
`mecanum_holonomic.ino` and `calibration.ino`; flash, rerun the test, then the
next number. No EEPROM numbers: `mecanum_holonomic.ino` has
`CALIBRATION_IN_EEPROM 0`. The code both use (motor shield, speed curve, wheel
math, move timing, the constants) must stay identical:

```bash
node scripts/check-mecanum-shared.js   # fails if the shared functions or constants differ
```

**Firmware and app versions.** The middle number is the protocol line: every
0.10.x sketch speaks the same language to the app. A sketch change that breaks
the app <-> robot protocol starts a new line (0.11.0) - ask the user first.
Before changing the app for it, freeze the outgoing app so robots still on
the old line get the app that matches them:

```bash
node scripts/snapshot-mecanum-app.js          # copies the app to v/<version>/, lists it in versions.json
# ...change the app, raise FIRMWARE_COMPAT to the new line...
node scripts/snapshot-mecanum-app.js --list   # refresh the current app's entry and latestFirmware
```

At connect the app compares the robot's firmware with its FIRMWARE_COMPAT
line and, if it does not fit, offers the matching app from
`versions.json`. Run `--list` after any firmware version bump.

`rename/rename.ino` + `rename.html` name a robot: the HC-06
module gets the robot's name (AT+NAME, no line end). Over USB it renames on
the spot; over Bluetooth it saves the name (EEPROM 1040) and renames at the
next power-on. Flash rename.ino, rename, flash mecanum_holonomic.ino back.

`calibration.html` is the step-by-step page for calibration.ino
(written for a second grader): one step open at a time (connect, name + floor,
smallest push, how fast, drive straight, distance check), no sensors needed
(the gyro is an optional extra), each step shows its numbers and whether the
robot is using them, with Undo (one level) and Reset (fleet defaults: keep its
FLEET_DEFAULTS in step with the sketch's MOTION_DEFAULTS; calpage-e2e checks).

The two programs share the motion calibration through EEPROM (uploads keep
it). Simulator suites: `npm run test:mecanum` (sensors, program, sticks; USB and Bluetooth, 4 at
a time; `MECANUM_JOBS=n` changes that; failures rerun alone once and a pass on
the rerun is reported as flaky).

## ir.ino: retired (2026-12-08)

`ir.ino`, the remote-only sketch (programming.ino plus nine built-in demo programs in
empty slots and a `# # #` calibration from the remote), was retired by the user's
decision on 2026-12-08: it is in `archive/ir/` (a row on /archive/; `_redirects` sends
/ir/* there). programming.ino is the one IR + Bluetooth sketch; calibration is the Tune
page. Do not offer ir.ino on a page; ir.html (the Programming with IR Remote
page) is about programming.ino.

## Distance sensor sheet (sonar-build.html)

`sonar-build.html` (2026-11-10, Wiring subnav "Plug in the distance sensor") is the
one-page printable sheet for the HC-SR04, in the Bluetooth sheet's style: a side view (step 2) shows the wires starting just behind the sonar, over the chassis, under the Arduino, looping up into the driver board; the sonar's four
wires make an L at A2 (+5V, Gnd, A2 = Echo down the A2 column, A3 = Trig beside it), next
to the Bluetooth L at A0/A1; the LDRs stay on A4/A5. Shield pictures and step 6's robot:
`python3 scripts/sonar-figs.py`. Blockly screenshot: `node temp/shot-sonar.js`
(img/blocks-if-light.png); PDF: `node temp/print-sonar.js`, copy temp/sonar-build.pdf to
resources/sonar-sheet.pdf; keep it one page. The sonar is ON in programming.ino
since 0.10.87 (`USE_LIGHT_BACK 0`; the back LDR on A3 is gone from the pages). I2C is A4/A5
on the Uno, the LDRs' pins: an I2C part and the LDRs cannot both be plugged in.

## Remote + Bluetooth programming robot (programming.ino)

`programming/programming.ino` (2026-11-04) is the class's sketch: the mecanum robot driven
and programmed from the kit's 17-key IR remote and over Bluetooth. Remote: hold arrows /
1 3 to drive and turn, `* * *` enters program mode (wiggle), `* <direction> <digits>` per
step (nod; 7 9 diagonals, 5 pause s, 8 repeat times: after its steps, or before them since
0.10.85; 2 run the program in that slot, then carry on, since 0.10.86), `* * *` ends, slot
digit + `* *` saves, `* <digit>` runs (an empty slot is empty: a "no"), `* 0` the 1 m
circle, `* * * * <digit>` adds to a saved slot, `#` cancels, OK after `* * *` tries the
draft, `# # 1` / `# # 2` the light modes. Slot text letters: f b l r q e t p n g (g = run
that slot). HC-SR04 (A2/A3 as shipped): readings only since 0.10.89 (SONAR_SAFETY_STOP false, the user:
"remove the safeties"; it stopped forward motion under 250 mm, so the Blocks box challenges
'drive until 145 mm' could never finish); light following still stops short of the torch. Over
USB/Bluetooth it takes m moves, v keep-driving, u sonar, b light, p slot lines, i remote
keys and the k motion commands. It reads the motion numbers saved on the robot (set by the
Tune page), so uploading it keeps the calibration and the saved slots. Bluetooth is how
the class programs it: the Sticks page drives it from a phone (`v`), the Blocks page runs a
program live (`m` moves) or stores it in a slot (`p<n>=<steps>;`, repeats written as `n`, a
"run program <tab>" block as `g<slot>`). The HC-05/06 on SoftwareSerial is half-duplex: one
command at a time, and stop is sent three times. Receiver on any pin (`IR_RECEIVER_PIN`,
default D10 = the shield's SER1 servo header): the decoder samples the pin from a Timer1
tick because SoftwareSerial owns the pin-change interrupts. Bluetooth output is buffered
and sent only while the IR line is quiet (SoftwareSerial TX blocks interrupts and would
lose keys). It shares the motor/motion code with mecanum_holonomic.ino and calibration.ino:
`node scripts/check-mecanum-shared.js` compares the three. Tests without hardware
(script-mode simavr, in run-all): `node scripts/mecanum-sim/remote-e2e.js` (the remote
grammar, sonar, light modes, Bluetooth; was ir-e2e.js) and `node
scripts/mecanum-sim/programming-e2e.js` (Bluetooth programming; saves a motion number and
a slot, then "uploads" programming.ino again to show both survive). Page: `ir.html`
(kid instructions + instructor console, version in its title). Simulator note: simavr
forces a pulled-up INPUT high on every PORT write, so the IR pin is a plain INPUT (the
receiver drives its line). Status and next steps: NOTES.md, "programming.ino".

## Blockly simulator maps and the subroutine toolbox (2026-11-10)

blocks.html has ten simulator maps (Map, under the simulator; SIMULATOR_MAPS):
square room, star behind the box, hallway, stop at the wall, stop on the dark tile, find
the light, find the gap, the door, red light green light, the maze. From map 4 on the map
is built again on every RUN / Back to start with random choices (wall distance, dark tile,
lamp corner, gap, door and lamp timing, maze layout), so only sensor programs win; a goal
star says "Made it" in the console, bumps and "caught" are counted. The map clock follows
the simulated time. + New has "Toolbox: subroutines" (toolboxExampleState): simple and
tunable sensor subroutines. Test: `node scripts/mecanum-sim/maps-e2e.js` (in run-all) runs
a toolbox solution on every map with the random choices pinned, plus lazy programs that
must fail.

Links (2026-12-03, LINKS section): `?map= &room= &program= &view=big &zoom=close &speed= &start=
&menu=off` (all optional, settings for that visit only) and the room number under the map
(Keep this room, Copy link to this setup). Map randomness goes through mapRandom() (seeded by
the room number); tests pin it with `mapTestDraws`, never Math.random. Test: links-e2e.

## Tune the robot (tune.html)

`tune.html` (2026-11-05) calibrates a robot running programming.ino from
a phone over Bluetooth, with NO firmware of its own: it runs test moves (`m`), changes a
motion number (`km<i>=<v>;`) and saves it (`kw;`). Three cards: turn (four right 90s, the
kid turns a picture to match, spin efficiency x (360 + error) / 360), 1 meter (since
2026-12-08 ONE run with two answers and one Fix: how far forward, cm with +/- buttons,
every speed x cm / 100 and the turn and strafe efficiencies / the same factor so turns and
slides keep the same motor power and time; and how far it drifted left or right, the wheel
gains km10-13 one side up and the other down by f/2, f = 2 x track x drift / distance^2
with the distance it really went), slide (the diagonal bias: more power to the FL+RR
"orange" pair or the FR+RL "blue" pair; the user finds it weak: a to-do in NOTES.md). The number indexes
in the page (I_SPIN 6, I_DIAG 21, ...) are the sketches' M_ enum order: keep them in step.
Its two robot pictures come from `python3 scripts/tune-figs.py` (the shared bot_top
drawing). Test: `node scripts/mecanum-sim/tune-e2e.js [bt]` (in run-all).

## Robot shell: one connection for every robot page (2026-12-08)

Web Bluetooth and Web Serial connections belong to the page that made them and die when
it navigates, so going from Sticks to Blockly used to mean connecting again. Now
`robot.html` (the shell, /robot#<page address>) shows the robot pages in a
full-screen frame and keeps the one link: `robot-host.js` owns the serial port (one
reader, one writer, bytes handed to the page in the frame) or the Bluetooth LE device.
`robot-client.js` is the FIRST script on every page that connects (sticks.html,
blocks.html, tune.html, ir.html): in the shell it replaces navigator.serial and
navigator.bluetooth with stand-ins that lead to the shell's objects (and takes the page's
listeners off them on pagehide), sets window.mlkShell, and each page calls
`mlkShell.adopt({ usb: <its connect>, ble: <its connect> })` at start so it picks up the
shell's link with no list and no Uno reset. In the shell the pages skip their own "close
the link before following a link" code; the shell closes the link only when the whole
window leaves the site. A link page opened on its own (QR, bookmark, the nav from a page
outside the shell) moves itself into the shell (location.replace), except with ?shell=0 or
in a test browser (navigator.webdriver): every other e2e suite sees the pages as before.
A new page that connects to the robot needs the client script and the adopt call. The set-aside
pages (rename, calibration, Workshop app) do not use it. Test: `node
scripts/mecanum-sim/shell-e2e.js` (in run-all; a fake port and a fake Bluetooth device in
the shell's window bridged to programming.ino in simavr; counts requests, opens, closes
and listeners across five pages; Chrome launched with AutomationControlled off so the
move into the shell is tested too). Not yet seen on a real Android phone.

## Writing Style

- **American English.** Flashlight (never torch), color, center, meter, gray, behavior, canceled, labeled, -ize. Third-party API names stay as they are (Blockly's `colour:`).
- **Never use emdashes anywhere** - not in HTML content, commit messages, comments, or any text. Use a regular dash (-) if needed. Emdashes are an obvious AI tell. Applies to `&mdash;`, `—`, `&#8212;`, and any other form.
- **Never use left/right (smart/curly) quotes** - use straight quotes (`"` and `'`) instead. They render reliably everywhere. Applies to `&ldquo;`, `&rdquo;`, `&lsquo;`, `&rsquo;`, `"`, `"`, `'`, `'`, `&#8220;`-`&#8221;`, `&#8216;`-`&#8217;`, and any other form.

## Working Style

- Push directly to main when asked - no need to confirm. Commit + push in one step.
- Don't ask clarifying questions when the intent is clear - just do it and let the user correct.
- Apply changes across all affected files (all 6 launcher pages share patterns).
- Large multi-feature commits are fine for this project.
- No co-author bylines in commits.
- **Every URL in a chat reply is a full, clickable link with its scheme**: https://robotics.makerlabkids.com/guide,
  never a bare robotics.makerlabkids.com/guide (the user, 2026-12-09: a link without https:// is "totally
  worthless"). Local links too: http://127.0.0.1:8220/... Printed guide text may keep short forms.

## Bash Style: Be Boring

The sandbox auto-allows simple single commands and prompts for compound shell programs. The user also reads tool calls when reviewing or after an interrupt. So default to boring:

- Avoid `while`/`for`/`if` loops in Bash tool calls. They prompt regardless of what the body does.
- Avoid command substitution `$(cmd)` and process substitution `<(cmd)` / `>(cmd)`. They prompt and are fragile on edge cases.
- Prefer single-flag solutions: `grep -L` over a loop that filters out grep matches; `grep -rl` over chained finds.
- For cheap reads, **run the command twice** rather than write a temp file. `grep` over the repo is milliseconds; a `>` redirection is a write that prompts. Re-running is faster than the temp-file dance.
- When a temp file is genuinely needed (reused 3+ times, or combining two outputs via `comm`/`diff`), put it in `temp/` (in-project, gitignored). **Not** `tmp/` (deprecated) and **not** `/tmp/` (outside project = harder sandbox prompt).
- If the task genuinely needs iteration or conditionals, write a node or python script to `temp/*.js` and run that. Don't try to inline logic into shell.
- Boring is also auditable: a sequence of plain `grep`/`comm`/`diff` calls is instantly legible; a chained pipeline with `<()` and `$()` requires mentally parsing shell precedence.

## Git Conventions

- No co-author bylines in commits
- No file over 20 MB in git: `git config core.hooksPath .githooks` once per clone
- Push: `sh scripts/push.sh` (reads the token `makerlabkids_robotics` from /workspace/.env; never print it)
