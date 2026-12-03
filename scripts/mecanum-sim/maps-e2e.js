// maps-e2e: runs a solution on each Blockly simulator map, built from the subroutine
// toolbox (toolboxExampleState in mecanum/blocks.html), with the maps' random choices
// pinned, and checks that every run reaches the star. Also checks that lazy programs
// do not (they bump the wall or the door). node scripts/mecanum-sim/maps-e2e.js
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "..", "node_modules", "puppeteer"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = "8218";
const server = spawn("node", [path.join(__dirname, "..", "serve.js"), port], { cwd: path.join(__dirname, ".."), stdio: "ignore" });

// [map id, Math.random values for the build, main program (in page terms), seconds allowed]
const CASES = [
  ["box", [], "drive:270:450|drive:0:1200|drive:90:450", 30],
  ["hallway", [], "drive:0:1450|drive:90:650|drive:180:1450|drive:90:650|drive:0:1450", 60],
  ["wall", [0.2], "call:creep to wall:100,45", 40],
  ["wall", [0.9], "call:creep to wall:100,45", 40],
  ["tile", [0.5], "call:go until dark tile", 40],
  ["tile", [0.0], "call:go until dark tile", 40],
  ["light", [0.1], "repeat:12:call:face the light;drive:0:150", 60],
  ["light", [0.8], "repeat:12:call:face the light;drive:0:150", 60],
  ["gap", [0.8], "call:go until wall|call:slide right until gap:500,30|drive:0:1050", 60],
  ["door", [0.3, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], "call:creep to wall:80,40|call:wait until clear:200,30|drive:0:1500", 60],
  ["redlight", [], "call:go on green:2500,100,20", 120],
  ["maze", [0.1], "maze", 200],
  ["maze", [0.5], "maze", 200],
  ["maze", [0.9], "maze", 200],
  ["door", [0.9], "drive:0:1800", 40, "lazy"],
  ["wall", [0.5], "drive:0:2500", 40, "lazy"]
];

(async () => {
  await sleep(700);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const page = await browser.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.dismiss());
  await page.setViewport({ width: 1300, height: 900 });
  await page.goto("http://127.0.0.1:" + port + "/mecanum/blocks", { waitUntil: "load" });
  await sleep(1500);
  let failures = 0;
  for (const [mapId, randoms, main, seconds, lazy] of CASES) {
    await page.evaluate((mapId, randoms, main) => {
      chooseSimulatorMap(mapId);
      const state = toolboxExampleState();
      const params = {}; state.blocks.blocks.forEach((b) => { if (b.fields && b.fields.NAME) params[b.fields.NAME] = (b.extraState && b.extraState.params || []).map((p) => p.name); });
      const num = (v) => ({ shadow: { type: "math_number", fields: { NUM: Number(v) } } });
      function step(text) {
        const parts = text.split(":");
        if (parts[0] === "drive") return { type: "robot_drive", fields: { DIRECTION: parts[1] }, inputs: { DISTANCE: num(parts[2]) } };
        if (parts[0] === "turn") return { type: "robot_turn", fields: { DIRECTION: parts[1] }, inputs: { ANGLE: num(parts[2]) } };
        if (parts[0] === "call") {
          const values = parts[2] ? parts[2].split(",") : [];
          const block = { type: "procedures_callnoreturn", extraState: { name: parts[1], params: params[parts[1]] }, inputs: {} };
          values.forEach((v, i) => { block.inputs["ARG" + i] = { block: { type: "math_number", fields: { NUM: Number(v) } } }; });
          return block;
        }
        if (parts[0] === "repeat") { return { type: "controls_repeat_ext", inputs: { TIMES: num(parts[1]), DO: { block: chain(parts.slice(2).join(":").split(";").map(step)) } } }; }
        throw new Error("step " + text);
      }
      function chain(list) { for (let i = list.length - 2; i >= 0; i--) list[i].next = { block: list[i + 1] }; return list[0]; }
      let body;
      if (main === "maze") {
        // the right-hand rule, one cell at a time: right if open, else ahead, else left, else back
        const closer = { type: "robot_sees_closer", fields: { SENSOR: "sonar" }, inputs: { DISTANCE: num(500) } };
        const c = () => JSON.parse(JSON.stringify(closer));
        body = [{ type: "controls_repeat_ext", inputs: { TIMES: num(14), DO: { block: chain([
          step("turn:1:90"),
          { type: "controls_if", inputs: { IF0: { block: c() }, DO0: { block: chain([step("turn:-1:90"),
            { type: "controls_if", inputs: { IF0: { block: c() }, DO0: { block: chain([step("turn:-1:90"),
              { type: "controls_if", inputs: { IF0: { block: c() }, DO0: { block: step("turn:-1:90") } } }]) } } }]) } } },
          step("drive:0:800")
        ]) } } }];
      } else {
        body = main.split("|").map(step);
      }
      state.blocks.blocks[0] = { type: "robot_start", x: 600, y: 0, next: { block: chain(body) } };
      addProgram("Test " + mapId, state);
      const sp = document.getElementById("simulatorSpeedSelect"); sp.value = "60"; sp.dispatchEvent(new Event("change"));
      clearConsoleLines();
      const queue = randoms.slice();
      const realRandom = Math.random;
      Math.random = () => (queue.length ? queue.shift() : realRandom());
      document.getElementById("runButton").click();
      Math.random = realRandom;
    }, mapId, randoms, main);
    const started = Date.now();
    while (Date.now() - started < seconds * 1000) {
      await sleep(250);
      if (await page.evaluate(() => activeRun === null)) break;
    }
    const stillRunning = await page.evaluate(() => activeRun !== null);
    if (stillRunning) await page.evaluate(() => document.getElementById("stopButton").click());
    const text = await page.evaluate(() => document.getElementById("consoleLines").innerText);
    const made = (text.match(/★[^\n]*/) || [""])[0];
    const caught = (text.match(/Caught[^\n]*/g) || []).length;
    const bumps = (text.match(/bumped the wall|pushing against the wall/g) || []).length;
    const ok = lazy ? !made && bumps > 0 : Boolean(made);
    if (!ok) failures++;
    console.log((ok ? "ok   " : "FAIL ") + (lazy ? "(lazy, must not make it) " : "") + mapId + " " + JSON.stringify(randoms.slice(0, 1)) + ": " + (made || "no star") + (stillRunning ? " (still running, stopped)" : "") + (caught ? ", caught x" + caught : "") + (bumps ? ", bump lines " + bumps : ""));
    if (!ok) console.log(text.split("\n").slice(-6).join("\n   "));
  }
  // The + New example "Forward unless wall" (sonar + loop + subroutine with inputs): on the
  // wall map it must stop short of 1500 mm without bumping, then turn, go on and say done.
  await page.evaluate(() => {
    chooseSimulatorMap("wall");
    const example = listLiveExamplePrograms().filter((e) => e.name === "Forward unless wall")[0];
    addProgram("Test forward unless wall", example.state);
    const sp = document.getElementById("simulatorSpeedSelect"); sp.value = "60"; sp.dispatchEvent(new Event("change"));
    clearConsoleLines();
    const realRandom = Math.random; Math.random = () => 0.5;
    document.getElementById("runButton").click();
    Math.random = realRandom;
  });
  const exampleStarted = Date.now();
  while (Date.now() - exampleStarted < 60000) { await sleep(250); if (await page.evaluate(() => activeRun === null)) break; }
  const exampleText = await page.evaluate(() => document.getElementById("consoleLines").innerText);
  const went = (exampleText.match(/went (\d+)/g) || []).map((line) => Number(line.slice(5)));
  const exampleBumps = (exampleText.match(/bumped the wall|pushing against the wall/g) || []).length;
  const exampleOk = went.length === 2 && went[0] < 1500 && /\bdone\b/.test(exampleText) && exampleBumps === 0;
  if (!exampleOk) failures++;
  console.log((exampleOk ? "ok   " : "FAIL ") + "example Forward unless wall on the wall map: went " + JSON.stringify(went) + (exampleBumps ? ", bump lines " + exampleBumps : ""));
  if (!exampleOk) console.log(exampleText.split("\n").slice(-8).join("\n   "));
  // The Examples program "Square IF" (4 rounds: forward 200 only if nothing is within 250 mm, then turn
  // right 90 either way): started in the top right corner facing the wall, rounds 1 and 2 only turn,
  // rounds 3 and 4 drive; four turns, no bumps.
  const squareIf = await page.evaluate(() => new Promise((resolve) => {
    chooseSimulatorMap("square");
    editorSettings.simulatorStartRightMm = 650; editorSettings.simulatorStartForwardMm = 650;
    resetSimulatorWorld(true);
    const start = { x: simulatorWorld.rightMm, y: simulatorWorld.forwardMm, h: simulatorWorld.headingDegrees };
    addProgram("Test Square IF", listLiveExamplePrograms().filter((e) => e.name === "Square IF")[0].state);
    const sp = document.getElementById("simulatorSpeedSelect"); sp.value = "60"; sp.dispatchEvent(new Event("change"));
    clearConsoleLines();
    document.getElementById("runButton").click();
    const timer = setInterval(() => {
      if (activeRun !== null) return;
      clearInterval(timer);
      resolve({ start, end: { x: simulatorWorld.rightMm, y: simulatorWorld.forwardMm, h: simulatorWorld.headingDegrees }, text: document.getElementById("consoleLines").innerText });
    }, 100);
  }));
  const decisions = (squareIf.text.match(/says: (blocked: no forward|clear: forward)/g) || []).map((l) => l.replace("says: ", ""));
  const turns = (squareIf.text.match(/turn right 90°/g) || []).length;
  const squareBumps = (squareIf.text.match(/bumped the wall|pushing against the wall/g) || []).length;
  const squareOk = JSON.stringify(decisions) === JSON.stringify(["blocked: no forward", "blocked: no forward", "clear: forward", "clear: forward"]) && turns === 4 && squareBumps === 0;
  if (!squareOk) failures++;
  console.log((squareOk ? "ok   " : "FAIL ") + "example Square IF from the corner (" + Math.round(squareIf.start.x) + ", " + Math.round(squareIf.start.y) + "): " + decisions.join(", ") + "; " + turns + " turns; ends at (" + Math.round(squareIf.end.x) + ", " + Math.round(squareIf.end.y) + ") heading " + Math.round(squareIf.end.h) + (squareBumps ? ", bumps " + squareBumps : ", no bumps"));
  if (!squareOk) console.log("   " + squareIf.text.split("\n").slice(-10).join("\n   "));
  // The hidden solutions (mapSolutionState): each one, with the map's random choices pinned, reaches the star.
  const SOLUTION_CASES = [["square", []], ["box", []], ["hallway", []], ["wall", [0.2]], ["wall", [0.9]], ["tile", [0.5]], ["tile", [0.0]],
    ["light", [0.1]], ["light", [0.8]], ["gap", [0.1]], ["gap", [0.5]], ["gap", [0.9]], ["door", [0.3, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]],
    ["redlight", []], ["maze", [0.1]], ["maze", [0.5]], ["maze", [0.9]]];
  for (const [mapId, randoms] of SOLUTION_CASES) {
    await page.evaluate((mapId, randoms) => {
      chooseSimulatorMap(mapId);
      addProgram("Solution test " + mapId, mapSolutionState(mapId));
      const sp = document.getElementById("simulatorSpeedSelect"); sp.value = "60"; sp.dispatchEvent(new Event("change"));
      clearConsoleLines();
      const queue = randoms.slice(); const realRandom = Math.random;
      Math.random = () => (queue.length ? queue.shift() : realRandom());
      document.getElementById("runButton").click();
      Math.random = realRandom;
    }, mapId, randoms);
    const started = Date.now();
    while (Date.now() - started < 200000) { await sleep(250); if (await page.evaluate(() => activeRun === null)) break; }
    const stillRunning = await page.evaluate(() => activeRun !== null);
    if (stillRunning) await page.evaluate(() => document.getElementById("stopButton").click());
    const text = await page.evaluate(() => document.getElementById("consoleLines").innerText);
    const made = (text.match(/★[^\n]*/) || [""])[0];
    const errorsShown = await page.evaluate(() => document.querySelectorAll("#consoleLines .console-line-error").length);
    const ok = !stillRunning && errorsShown === 0 && (mapId === "square" ? /Program finished/.test(text) : Boolean(made));
    if (!ok) failures++;
    console.log((ok ? "ok   " : "FAIL ") + "solution " + mapId + " " + JSON.stringify(randoms.slice(0, 1)) + ": " + (made || (mapId === "square" ? "drove its square" : "no star")) + (stillRunning ? " (still running, stopped)" : ""));
    if (!ok) console.log("   " + text.split("\n").slice(-8).join("\n   "));
  }
  // Three clicks on the star offer the solution: yes copies it into a new tab and says the numbers need adjusting
  const dialogs = [];
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => { dialogs.push(d.type() + ": " + d.message()); d.type() === "confirm" ? d.accept() : d.dismiss(); });
  const star = await page.evaluate(() => {
    chooseSimulatorMap("box");
    const view = lastSimulatorView, box = document.getElementById("simulatorCanvas").getBoundingClientRect();
    return { x: box.left + view.cssWidth / 2 + (simulatorMap.goal.rightMm - view.centreRight) * view.pixelsPerMm, y: box.top + view.cssHeight / 2 - (simulatorMap.goal.forwardMm - view.centreForward) * view.pixelsPerMm, tabs: programStore.programs.length };
  });
  for (let i = 0; i < 3; i++) { await page.mouse.click(star.x, star.y); await sleep(120); }
  await sleep(500);
  const after = await page.evaluate(() => ({ tabs: programStore.programs.length, name: activeProgram().name }));
  const clickOk = after.tabs === star.tabs + 1 && /^Solution 2/.test(after.name) && dialogs.some((d) => /^confirm: Copy a possible solution/.test(d)) && dialogs.some((d) => /^alert: .*adjust the numbers/.test(d));
  if (!clickOk) failures++;
  console.log((clickOk ? "ok   " : "FAIL ") + "three clicks on the star: " + dialogs.map((d) => d.slice(0, 60)).join(" | ") + ", new tab \"" + after.name + "\"");
  // the solution tab: no block on top of another, the note closed (the ? opens it), and an opened note's text fills its bubble
  const tidy = await page.evaluate(() => new Promise((resolve) => {
    const boxes = blockWorkspace.getTopBlocks(false).map((b) => b.getBoundingRectangle());
    let overlaps = 0;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlaps++;
    }
    const start = blockWorkspace.getTopBlocks(true).filter((b) => b.type === "robot_start")[0];
    const icon = start.getIcon(Blockly.icons.IconType.COMMENT);
    const closed = !icon.bubbleIsVisible();
    icon.setBubbleVisible(true);
    setTimeout(() => {
      const text = [...document.querySelectorAll("textarea.blocklyCommentText")].pop();
      const body = text && text.parentElement;
      resolve({ overlaps, closed, text: text ? text.offsetHeight : -1, body: body ? body.offsetHeight : -1 });
      icon.setBubbleVisible(false);
    }, 400);
  }));
  const tidyOk = tidy.overlaps === 0 && tidy.closed && tidy.text > 0 && Math.abs(tidy.text - tidy.body) <= 2;
  if (!tidyOk) failures++;
  console.log((tidyOk ? "ok   " : "FAIL ") + "the solution tab: " + tidy.overlaps + " blocks on top of others, note " + (tidy.closed ? "closed" : "OPEN") + ", opened its text is " + tidy.text + " of " + tidy.body + " px tall");
  console.log("errors:", JSON.stringify(errors), "failures:", failures);
  await browser.close();
  server.kill();
  process.exit(failures || errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
