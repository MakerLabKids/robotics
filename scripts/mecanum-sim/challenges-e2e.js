// Challenges and Challenges with Code (mecanum/blocks.html, CHALLENGES): every challenge's
// solution says "Made it" in the simulator (random maps: two rooms), wrong programs do not,
// the menus open the map, the task and the tab, Code Samples is the old Examples, and
// ?challenge= links (with program=solution) open the same.
// Run: node scripts/mecanum-sim/challenges-e2e.js
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "..", "node_modules", "puppeteer"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 8215;
const BASE = "http://127.0.0.1:" + PORT + "/mecanum/blocks";
let failures = 0;
function check(ok, what) { if (!ok) failures++; console.log((ok ? "ok   " : "FAIL ") + what); }

(async () => {
  const server = spawn("node", [path.join(__dirname, "..", "serve.js"), String(PORT)], { cwd: path.join(__dirname, ".."), stdio: "ignore" });
  await sleep(700);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const errors = [];
  const dialogs = [];
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => { dialogs.push(d.message()); d.dismiss(); });
  await page.setViewport({ width: 1400, height: 900 });
  async function open(address) {
    await page.goto(address, { waitUntil: "load" });
    await page.waitForFunction(() => typeof blockWorkspace !== "undefined" && blockWorkspace !== null, { timeout: 15000 });
    await sleep(500);
  }
  // RUN the tab on screen at full speed; the console afterwards
  async function run(seconds, draws) {
    await page.evaluate((draws) => {
      const speed = document.getElementById("simulatorSpeedSelect"); speed.value = "60"; speed.dispatchEvent(new Event("change"));
      clearConsoleLines();
      if (draws) { mapTestDraws = draws.slice(); }
      document.getElementById("runButton").click();
    }, draws || null);
    const started = Date.now();
    await sleep(300);
    while (Date.now() - started < seconds * 1000) {
      if (await page.evaluate(() => activeRun === null)) break;
      await sleep(200);
    }
    if (await page.evaluate(() => activeRun !== null)) await page.evaluate(() => document.getElementById("stopButton").click());
    await sleep(300);
    return page.evaluate(() => document.getElementById("consoleLines").innerText);
  }
  const madeIt = (text, challenge) => text.split("\n").some((line) => line.indexOf("★ Made it! " + challenge) !== -1 || (challenge === null && line.indexOf("★ Made it!") !== -1));

  await open(BASE);
  const labels = await page.evaluate(() => ["examplesButton", "challengesButton", "challengesCodeButton"].map((id) => document.getElementById(id).innerText.trim()));
  check(labels[0] === "Code Samples ▾" && labels[1] === "Challenges ▾" && labels[2] === "Challenges with Code ▾", "the buttons: " + labels.join(" | "));

  // ---- the Challenges menu: map, task, empty tab
  await page.click("#challengesButton");
  await sleep(200);
  const entries = await page.evaluate(() => Array.from(document.querySelectorAll("#popupMenu button")).map((b) => b.firstChild.textContent));
  check(entries.length === 14 && entries[1] === "2. Four corners" && entries[13] === "14. Slalom", "Challenges lists " + entries.length + ": " + entries.slice(0, 3).join(", ") + " ... " + entries[13]);
  await page.evaluate(() => Array.from(document.querySelectorAll("#popupMenu button"))[1].click());
  await sleep(300);
  const picked = await page.evaluate(() => ({ map: chosenMapDefinition().id, task: document.getElementById("simulatorTask").textContent, tab: activeProgram().name,
    blocks: blockWorkspace.getAllBlocks(false).filter((b) => b.type !== "robot_start").length }));
  check(picked.map === "square" && /^Challenge 2\. Four corners: Visit all four corners/.test(picked.task) && picked.tab === "Challenge 2. Four corners" && picked.blocks === 0,
    "Four corners: the square room, the task under the map, an empty tab \"" + picked.tab + "\"");

  // ---- every challenge with code: Made it (random maps in two rooms)
  const results = await page.evaluate(() => CHALLENGES.map((c) => ({ id: c.id, number: c.number, name: c.name, map: c.map })));
  for (const challenge of results) {
    const rooms = ["wall", "tile", "light", "gap", "door", "redlight", "maze"].includes(challenge.map) ? [0.15, 0.85] : [null];
    for (const room of rooms) {
      await page.evaluate((id) => pickChallenge(id, true), challenge.id);
      await sleep(300);
      const tab = await page.evaluate(() => activeProgram().name);
      const text = await run(90, room === null ? null : new Array(500).fill(room));
      const ok = madeIt(text, "Challenge " + challenge.number + ", " + challenge.name);
      check(ok && tab === "Solution " + challenge.number + ". " + challenge.name, "with code: " + challenge.number + ". " + challenge.name + (room === null ? "" : " [room " + room + "]") + ": " + (ok ? text.split("\n").filter((l) => /Made it/.test(l))[0] : "no Made it\n" + text.split("\n").slice(-6).join("\n")));
    }
  }
  check(dialogs.length === 0, "Challenges with Code asks nothing (" + dialogs.length + " dialogs)");

  // ---- wrong programs must not say Made it
  async function tryWrong(challengeId, steps, what, wantWarning) {
    await page.evaluate((challengeId, steps) => {
      pickChallenge(challengeId, false);
      const blocks = steps.map(([kind, a, b]) => kind === "drive"
        ? { type: "robot_drive", fields: { DIRECTION: String(a) }, inputs: { DISTANCE: { shadow: { type: "math_number", fields: { NUM: b } } } } }
        : { type: "robot_turn", fields: { DIRECTION: String(a) }, inputs: { ANGLE: { shadow: { type: "math_number", fields: { NUM: b } } } } });
      for (let i = blocks.length - 2; i >= 0; i--) blocks[i].next = { block: blocks[i + 1] };
      Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [{ type: "robot_start", x: 0, y: 0, next: { block: blocks[0] } }] } }, blockWorkspace);
    }, challengeId, steps);
    const text = await run(60);
    check(!madeIt(text, null) && (!wantWarning || wantWarning.test(text)), "wrong program, no Made it: " + what + (wantWarning ? " (" + (text.match(wantWarning) || ["no warning"])[0] + ")" : ""));
  }
  await tryWrong("corners", [["drive", 0, 600], ["drive", 90, 600], ["drive", 180, 1200], ["drive", 270, 1200]], "three corners only");
  await tryWrong("square", [["drive", 0, 500], ["turn", 1, 90], ["drive", 0, 500], ["turn", 1, 90], ["drive", 0, 500], ["turn", 1, 90]], "three sides of the square");
  await tryWrong("roundtrip", [["drive", 270, 450], ["drive", 0, 1200], ["drive", 90, 450]], "to the star but not back");
  await tryWrong("parking", [["drive", 0, 1230], ["turn", 1, 90], ["drive", 0, 1000]], "drove into the back of the bay");
  await tryWrong("slalom", [["drive", 0, 350], ["drive", 90, 350], ["drive", 0, 700], ["drive", 270, 700], ["drive", 0, 700], ["drive", 90, 700], ["drive", 0, 700], ["drive", 270, 350], ["drive", 0, 300]], "right, left, right (the wrong sides)", /should be its left/);

  // ---- the Map dropdown leaves the challenge
  await page.evaluate(() => { pickChallenge("corners", false); const select = document.getElementById("simulatorMapSelect"); select.value = "box"; select.dispatchEvent(new Event("change")); });
  await sleep(200);
  check(await page.evaluate(() => activeChallenge() === null && /^2\. Star behind the box/.test(document.getElementById("simulatorTask").textContent)), "picking a map under the simulator leaves the challenge");

  // ---- links
  await open(BASE + "?challenge=slalom&program=solution&speed=60");
  const linked = await page.evaluate(() => ({ map: chosenMapDefinition().id, challenge: activeChallenge() && activeChallenge().id, tab: activeProgram().name, task: document.getElementById("simulatorTask").textContent }));
  check(linked.map === "slalom" && linked.challenge === "slalom" && linked.tab === "Solution 14. Slalom" && /^Challenge 14\. Slalom/.test(linked.task), "?challenge=slalom&program=solution: the map, the task, the solution tab");
  check(madeIt(await run(90), "Challenge 14, Slalom"), "  and RUN: Made it");
  await open(BASE + "?challenge=2");
  check(await page.evaluate(() => activeChallenge() && activeChallenge().id === "corners"), "?challenge=2: Four corners");
  const copied = await page.evaluate(() => { pickChallenge("roundtrip", true); return copySetupLink(); });
  check(/challenge=roundtrip/.test(copied) && /program=solution/.test(copied), "Copy link to this setup on a challenge: " + copied.replace(/^.*\?/, "?"));
  await open(BASE + "?program=wall-bounce");
  check(await page.evaluate(() => activeProgram().name === "Wall bounce"), "?program=wall-bounce: a Code Sample by its name");
  await open(BASE + "?challenge=nothing");
  check(/no challenge "nothing"/.test(await page.evaluate(() => document.getElementById("consoleLines").innerText)), "?challenge=nothing: a warning");

  // ---- a phone: no room for Challenges with Code, so Challenges holds both lists
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await open(BASE);
  const phone = await page.evaluate(() => ({ codeShown: document.getElementById("challengesCodeButton").offsetWidth > 0,
    rows: new Set(Array.from(document.querySelectorAll(".program-bar-button")).filter((b) => b.offsetWidth).map((b) => Math.round(b.getBoundingClientRect().top))).size }));
  await page.evaluate(() => document.getElementById("challengesButton").click());
  await sleep(300);
  const phoneEntries = await page.evaluate(() => Array.from(document.querySelectorAll("#popupMenu .menu-heading")).map((h) => h.textContent));
  check(!phone.codeShown && phone.rows === 1 && phoneEntries.length === 2 && /Challenges with Code/.test(phoneEntries[1]), "phone: the buttons on one row, Challenges holds both lists: " + phoneEntries.join(" / "));
  await page.evaluate(() => Array.from(document.querySelectorAll("#popupMenu button"))[14 + 13].click());
  await sleep(300);
  check(await page.evaluate(() => activeProgram().name === "Solution 14. Slalom"), "  its last entry: Slalom with code");

  check(errors.length === 0, "no page errors " + JSON.stringify(errors));
  await browser.close();
  server.kill();
  console.log(failures ? failures + " FAILED" : "all passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
