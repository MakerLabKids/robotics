// subroutines-e2e: the ready-made subroutines (readyMadeSubroutineLibrary in mecanum/blocks.html).
// 1. The bottom of the Subroutines category lists them, folded, under their group labels.
// 2. A mouse drag of one into the program lands it unfolded.
// 3. Every one runs in the simulator, called with sensible inputs, to its end without an error.
// node scripts/mecanum-sim/subroutines-e2e.js
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "..", "node_modules", "puppeteer"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = "8216";
const server = spawn("node", [path.join(__dirname, "..", "serve.js"), port], { cwd: path.join(__dirname, ".."), stdio: "ignore" });
let failures = 0;
function check(ok, message) { console.log((ok ? "ok   " : "FAIL ") + message); if (!ok) failures++; }

// name: [map, inputs, seconds allowed]
const CALLS = {
  "square": ["square", [300], 30], "shape": ["square", [5, 200], 30], "crab box": ["square", [300], 30],
  "turn around": ["square", [], 10], "spin": ["square", [1], 15], "wiggle": ["square", [], 15],
  "back and forth": ["square", [200, 2], 20], "zigzag": ["square", [150, 2], 20], "circle": ["square", [100], 40], "dance": ["square", [], 40],
  "go until wall": ["wall", [], 40], "creep to wall": ["wall", [100, 45], 40], "forward unless wall": ["wall", [1500, 300], 40],
  "forward if clear": ["wall", [800, 100, 300], 40], "back away": ["wall", [5000], 40], "wait until clear": ["wall", [5000, 1], 10],
  "turn until clear": ["wall", [200], 30], "find open side": ["square", [300], 20], "slide right until gap": ["gap", [500, 30], 40],
  "explore the room": ["square", [2], 60], "follow my hand": ["wall", [300, 2], 15], "wall distance": ["wall", [], 10],
  "wait for green": ["light", [], 15], "wait for dark": ["light", [101], 10], "face the light": ["light", [], 15],
  "go to the light": ["light", [2], 30], "go on green": ["light", [300, 100, 5], 30],
  "go until dark tile": ["tile", [], 40],
  "look to the side": ["wall", [-1], 15], "gap width": ["square", [600, 600, 60], 5],
  "find gap by looking sideways": ["square", [1, 300, 300, 100, 300], 60], "find gap by sweeping": ["square", [1, 635, 300, 5], 90], "countdown": ["square", [2], 10], "say where I am": ["square", [], 10]
};

(async () => {
  await sleep(700);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const page = await browser.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.dismiss());
  await page.setViewport({ width: 1300, height: 900 });
  await page.goto("http://127.0.0.1:" + port + "/mecanum/blocks", { waitUntil: "load" });
  await sleep(1500);

  const library = await page.evaluate(() => readyMadeSubroutineLibrary().subroutines.map((s) => ({ name: s.name, group: s.group, inputs: s.inputs, returns: s.definition.type === "procedures_defreturn" })));
  check(library.length >= 25, "the library has " + library.length + " subroutines");
  const missing = library.filter((s) => !CALLS[s.name]).map((s) => s.name);
  check(missing.length === 0, "this test calls every one" + (missing.length ? " (missing: " + missing.join(", ") + ")" : ""));

  // 1. the category
  const flyout = await page.evaluate(() => {
    const toolbox = blockWorkspace.getToolbox();
    const item = toolbox.getToolboxItems().filter((i) => i.getName && i.getName() === "Subroutines")[0];
    toolbox.setSelectedItem(item);
    const blocks = toolbox.getFlyout().getWorkspace().getTopBlocks(true);
    const readyMade = blocks.filter((b) => b.data === "ready-made");
    return { count: readyMade.length, folded: readyMade.every((b) => b.isCollapsed()), standard: blocks.filter((b) => b.data !== "ready-made").map((b) => b.type) };
  });
  check(flyout.count === library.length && flyout.folded, "Subroutines lists all " + flyout.count + " ready-made ones, folded");
  check(flyout.standard.includes("procedures_defnoreturn"), "and still starts with Blockly's own subroutine blocks: " + flyout.standard.join(", "));

  // 2. a real mouse drag
  const from = await page.evaluate(() => {
    const block = blockWorkspace.getToolbox().getFlyout().getWorkspace().getTopBlocks(true).filter((b) => b.data === "ready-made")[0];
    const box = block.getSvgRoot().getBoundingClientRect();
    return { x: box.left + 30, y: box.top + box.height / 2, name: block.getFieldValue("NAME") };
  });
  const area = await page.evaluate(() => { const r = document.getElementById("blocklyDiv").getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height * 0.5 }; });
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  for (let step = 1; step <= 12; step++) { await page.mouse.move(from.x + (area.x - from.x) * step / 12, from.y + (area.y - from.y) * step / 12); await sleep(30); }
  await page.mouse.up(); await sleep(400);
  const dropped = await page.evaluate((name) => {
    const block = blockWorkspace.getTopBlocks(false).filter((b) => b.type.startsWith("procedures_def") && b.getFieldValue("NAME") === name)[0];
    return block ? { collapsed: block.isCollapsed(), data: block.data } : null;
  }, from.name);
  check(dropped && !dropped.collapsed && !dropped.data, 'a drag puts "' + from.name + '" in the program, opened: ' + JSON.stringify(dropped));

  const brought = await page.evaluate(() => {
    const entry = readyMadeSubroutineLibrary().subroutines.filter((s) => s.name === "find gap by sweeping")[0];
    const definition = JSON.parse(JSON.stringify(entry.definition)); definition.x = 50; definition.y = 900;
    addSubroutinesItUses(Blockly.serialization.blocks.append(definition, blockWorkspace));
    return blockWorkspace.getTopBlocks(false).filter((b) => /^procedures_def/.test(b.type)).map((b) => b.getFieldValue("NAME"));
  });
  check(["wall distance", "gap width"].every((n) => brought.includes(n)), "dropping find gap by sweeping brings wall distance and gap width along: " + brought.join(", "));
  // 3. every one runs
  for (const item of library) {
    const [map, inputs, seconds] = CALLS[item.name] || ["square", [], 10];
    await page.evaluate((item, map, inputs) => {
      chooseSimulatorMap(map);
      const library = readyMadeSubroutineLibrary();
      const entry = library.subroutines.filter((s) => s.name === item.name)[0];
      const definition = JSON.parse(JSON.stringify(entry.definition)); definition.x = 400; definition.y = 0;
      const helpers = entry.uses.map((name, i) => { const d = JSON.parse(JSON.stringify(library.subroutines.filter((s) => s.name === name)[0].definition)); d.x = 900; d.y = i * 400; return d; });
      const call = { type: item.returns ? "procedures_callreturn" : "procedures_callnoreturn", extraState: { name: item.name, params: item.inputs }, inputs: {} };
      inputs.forEach((v, i) => { call.inputs["ARG" + i] = { block: { type: "math_number", fields: { NUM: v } } }; });
      const body = item.returns ? { type: "text_print", inputs: { TEXT: { block: { type: "text_join", extraState: { itemCount: 2 }, inputs: { ADD0: { block: { type: "text", fields: { TEXT: "gave back " } } }, ADD1: { block: call } } } } } } : call;
      body.next = { block: { type: "text_print", inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "finished" } } } } } };
      addProgram("Test " + item.name, { blocks: { languageVersion: 0, blocks: [{ type: "robot_start", x: 0, y: 0, next: { block: body } }, definition].concat(helpers) }, variables: library.variables });
      const sp = document.getElementById("simulatorSpeedSelect"); sp.value = "60"; sp.dispatchEvent(new Event("change"));
      clearConsoleLines();
      const realRandom = Math.random; Math.random = () => 0.5;
      document.getElementById("runButton").click();
      Math.random = realRandom;
    }, item, map, inputs);
    const started = Date.now();
    while (Date.now() - started < seconds * 1000) { await sleep(200); if (await page.evaluate(() => activeRun === null)) break; }
    const stillRunning = await page.evaluate(() => activeRun !== null);
    if (stillRunning) await page.evaluate(() => document.getElementById("stopButton").click());
    const result = await page.evaluate(() => ({
      text: document.getElementById("consoleLines").innerText,
      errors: [...document.querySelectorAll("#consoleLines .console-line-error")].map((l) => l.textContent)
    }));
    const finished = /says: finished/.test(result.text);
    const gave = (result.text.match(/gave back [^\n]*/) || [""])[0];
    const ok = finished && !stillRunning && result.errors.length === 0;
    check(ok, item.group + ": " + item.name + "(" + inputs.join(", ") + ") on " + map + (gave ? ", " + gave : "") + (stillRunning ? " (still running, stopped)" : "") + (result.errors.length ? " " + result.errors.join(" / ") : ""));
    if (!ok) console.log("   " + result.text.split("\n").slice(-6).join("\n   "));
  }
  // 4. the two gap finders on map 7, the gap pinned (randomBetween(-650, 650): 0.1 -> -520, 0.3 -> -260, 0.5 -> 0, 0.9 -> 520)
  const GAP_RUNS = [
    // sideways: face the wall 300 away, go to the left end (100 from it), turn round, look left while driving right
    ["sideways", 0.1, "creep:300,45|turn:-1:90|creep:100,45|turn:1:180|find gap by looking sideways:-1,300,300,50,1700"],
    ["sideways", 0.3, "creep:300,45|turn:-1:90|creep:100,45|turn:1:180|find gap by looking sideways:-1,300,300,50,1700"],
    ["sideways", 0.9, "creep:300,45|turn:-1:90|creep:100,45|turn:1:180|find gap by looking sideways:-1,300,300,50,1700"],
    // sweeping: from the start, 750 mm in front of the wall (the sonar is at the nose, 635 mm from it)
    ["sweep", 0.1, "find gap by sweeping:1,635,300,5"],
    ["sweep", 0.5, "find gap by sweeping:1,635,300,5"],
    ["sweep", 0.9, "find gap by sweeping:1,635,300,5"],
    ["sweep right to left", 0.9, "find gap by sweeping:-1,635,300,5"]
  ];
  for (const [kind, random, steps] of GAP_RUNS) {
    await page.evaluate((random, steps) => {
      chooseSimulatorMap("gap");
      const library = readyMadeSubroutineLibrary();
      const definitions = library.subroutines.map((s, i) => { const d = JSON.parse(JSON.stringify(s.definition)); d.x = 600 + (i % 4) * 500; d.y = Math.floor(i / 4) * 600; return d; });
      const num = (v) => ({ shadow: { type: "math_number", fields: { NUM: Number(v) } } });
      const body = steps.split("|").map((text) => {
        const [what, a, b] = text.split(":");
        if (what === "turn") return { type: "robot_turn", fields: { DIRECTION: a }, inputs: { ANGLE: num(b) } };
        const name = what === "creep" ? "creep to wall" : what;
        const values = (what === "creep" ? a : a).split(",");
        const entry = library.subroutines.filter((s) => s.name === name)[0];
        const block = { type: "procedures_callnoreturn", extraState: { name, params: entry.inputs }, inputs: {} };
        values.forEach((v, i) => { block.inputs["ARG" + i] = { block: { type: "math_number", fields: { NUM: Number(v) } } }; });
        return block;
      });
      body.push({ type: "robot_drive", fields: { DIRECTION: "0" }, inputs: { DISTANCE: num(1200) } });   // then straight through
      for (let i = body.length - 2; i >= 0; i--) body[i].next = { block: body[i + 1] };
      addProgram("Gap test", { blocks: { languageVersion: 0, blocks: [{ type: "robot_start", x: 0, y: 0, next: { block: body[0] } }].concat(definitions) }, variables: library.variables });
      const sp = document.getElementById("simulatorSpeedSelect"); sp.value = "60"; sp.dispatchEvent(new Event("change"));
      clearConsoleLines();
      const realRandom = Math.random; Math.random = () => random;
      document.getElementById("runButton").click();
      Math.random = realRandom;
    }, random, steps);
    const started = Date.now();
    while (Date.now() - started < 150000) { await sleep(250); if (await page.evaluate(() => activeRun === null)) break; }
    const stillRunning = await page.evaluate(() => activeRun !== null);
    if (stillRunning) await page.evaluate(() => document.getElementById("stopButton").click());
    const gapAt = Math.round((-650 + 1300 * random) / 10) * 10;
    const pose = await page.evaluate(() => ({ x: simulatorWorld.rightMm, y: simulatorWorld.forwardMm, h: simulatorWorld.headingDegrees, text: document.getElementById("consoleLines").innerText }));
    // facing the gap (the last 900 mm drive keeps the heading, so the final pose is on the same line): the line straight ahead crosses the wall (forward 0) inside the gap, 110 mm (the robot's half width) from both edges
    const radians = pose.h * Math.PI / 180;
    const ahead = Math.cos(radians) > 0.2 ? pose.x + Math.tan(radians) * (0 - pose.y) : NaN;
    const inside = Math.abs(ahead - gapAt) <= 225 - 110;
    const said = (pose.text.match(/says: (found a gap[^\n]*|facing the middle[^\n]*|no gap[^\n]*)/) || ["", "(nothing)"])[1];
    const bumped = /bumped the wall|pushing against the wall/.test(pose.text);
    const driven = { y: pose.y };
    const ok = !stillRunning && inside && driven.y > 100 && !bumped;
    check(ok, kind + ", gap at " + gapAt + ": said \"" + said + "\", robot at (" + Math.round(pose.x) + ", " + Math.round(pose.y) + ") facing " + Math.round(pose.h) + " deg, aims at " + Math.round(ahead) + ", then 1200 mm ahead to forward " + Math.round(driven.y) + (bumped ? " BUMPED" : "") + (stillRunning ? " (still running)" : ""));
    if (!ok || process.env.SHOW_SAYS) console.log("   " + pose.text.split("\n").filter((l) => /says:/.test(l)).join("\n   "));
  }
  check(errors.length === 0, "no page errors " + JSON.stringify(errors));
  await browser.close();
  server.kill();
  console.log(failures ? failures + " FAILED" : "all passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); server.kill(); process.exit(1); });
