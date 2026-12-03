// Links that set up the Blockly page (mecanum/blocks.html, LINKS): ?map= &room= &program=
// &view=big &zoom= &speed= &start= &menu=off, the room number under the map, Keep this room,
// Copy link to this setup, and that a link's settings are for that visit only.
// Run: node scripts/mecanum-sim/links-e2e.js
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "..", "node_modules", "puppeteer"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 8214;
const BASE = "http://127.0.0.1:" + PORT + "/mecanum/blocks";
let failures = 0;
function check(ok, what) { if (!ok) failures++; console.log((ok ? "ok   " : "FAIL ") + what); }

(async () => {
  const server = spawn("node", [path.join(__dirname, "..", "serve.js"), String(PORT)], { cwd: path.join(__dirname, ".."), stdio: "ignore" });
  await sleep(700);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const errors = [];
  const dialogs = [];
  async function newPage(context) {
    const page = await (context || browser).newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("dialog", (d) => { dialogs.push(d.message()); d.dismiss(); });
    await page.setViewport({ width: 1400, height: 900 });
    return page;
  }
  async function open(page, address) {
    await page.goto(address, { waitUntil: "load" });
    await page.waitForFunction(() => typeof blockWorkspace !== "undefined" && blockWorkspace !== null, { timeout: 15000 });
    await sleep(600);
  }
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}"));
  const room = (page) => page.evaluate(() => JSON.stringify({ walls: simulatorMap.walls, doors: simulatorMap.doors, tiles: simulatorMap.tiles, lamp: simulatorMap.lamp, goal: simulatorMap.goal }));
  const consoleText = (page) => page.evaluate(() => document.getElementById("consoleLines").innerText);

  // ---- a kid's own settings first
  const context = await browser.createBrowserContext();
  const page = await newPage(context);
  await open(page, BASE);
  await page.evaluate(() => {
    chooseSimulatorMap("square");
    const speed = document.getElementById("simulatorSpeedSelect"); speed.value = "3"; speed.dispatchEvent(new Event("change"));
  });
  const own = await stored(page);
  check(own.simulatorMap === "square" && own.simulatorSpeed === "3" && !own.moreRoom, "the kid's own settings: square room, speed 3, site menu shown");

  // ---- no link: maps 4 to 10 get a new room number on every build, shown under the map
  await page.evaluate(() => chooseSimulatorMap("maze"));
  const firstNumber = await page.evaluate(() => currentRoomNumber);
  const firstRoom = await room(page);
  await page.evaluate(() => document.getElementById("simulatorResetButton").click());
  await sleep(200);
  const secondNumber = await page.evaluate(() => currentRoomNumber);
  const shownNumber = await page.evaluate(() => document.getElementById("simulatorRoomNumber").textContent);
  check(/^\d{4}$/.test(firstNumber) && firstNumber !== secondNumber && shownNumber === "Room " + secondNumber, "maze: a new room number on every build, shown: " + firstNumber + ", then " + shownNumber);
  await page.evaluate(() => chooseSimulatorMap("square"));
  check(await page.evaluate(() => currentRoomNumber === null && document.getElementById("simulatorKeepRoomLabel").hidden), "the square room has no random choices: no room number, no Keep box");

  // ---- Keep this room
  await page.evaluate(() => chooseSimulatorMap("maze"));
  const keptNumber = await page.evaluate(() => currentRoomNumber);
  const keptRoom = await room(page);
  await page.click("#simulatorKeepRoomCheckbox");
  await page.evaluate(() => document.getElementById("simulatorResetButton").click());
  await sleep(200);
  check((await page.evaluate(() => currentRoomNumber)) === keptNumber && (await room(page)) === keptRoom, "Keep this room: Back to start builds room " + keptNumber + " again");
  await page.click("#simulatorKeepRoomCheckbox");
  await page.evaluate(() => chooseSimulatorMap("square"));

  // ---- a link with everything
  const tabsBefore = await page.evaluate(() => programStore.programs.length);
  const everything = BASE + "?map=maze&room=4821&speed=0.5&view=big&zoom=close&start=0,-1000,90&menu=off&program=square-if";
  await open(page, everything);
  const seen = await page.evaluate(() => {
    const work = document.querySelector(".work-area");
    return {
      map: chosenMapDefinition().id, number: currentRoomNumber, kept: document.getElementById("simulatorKeepRoomCheckbox").checked,
      at: [simulatorWorld.rightMm, simulatorWorld.forwardMm, simulatorWorld.headingDegrees],
      speed: document.getElementById("simulatorSpeedSelect").value, speedText: document.getElementById("simulatorSpeedSelect").selectedOptions[0].textContent,
      zoom: document.getElementById("simulatorViewSelect").value,
      sideShare: document.getElementById("sidePanel").offsetWidth / work.clientWidth,
      menuHidden: document.body.classList.contains("more-room"),
      tab: activeProgram().name, tabs: programStore.programs.length
    };
  });
  check(seen.map === "maze" && seen.number === "4821" && seen.kept, "map=maze&room=4821: the maze, room 4821, kept");
  check(seen.at[0] === 0 && seen.at[1] === -1000 && seen.at[2] === 90, "start=0,-1000,90: the robot there, facing right: " + seen.at.join(", "));
  check(seen.speed === "0.5" && /slow motion/.test(seen.speedText), "speed=0.5: " + seen.speedText);
  check(seen.zoom === "closeUp", "zoom=close: the close-up view");
  check(seen.sideShare > 0.6, "view=big: the simulator takes " + Math.round(seen.sideShare * 100) + "% of the width");
  check(seen.menuHidden, "menu=off: no site menu");
  check(seen.tab === "Square IF" && seen.tabs === tabsBefore + 1, "program=square-if: a new tab Square IF");
  check(/From the link: map 10\. The maze, room 4821/.test(await consoleText(page)), "the console says what the link set");
  const ownAfter = await stored(page);
  check(ownAfter.simulatorMap === "square" && ownAfter.simulatorSpeed === "3" && !ownAfter.moreRoom && !ownAfter.sideWidthPx, "the link's settings are not stored: still square, speed 3, menu shown, own width");

  // the same room on every RUN, and the same room on another computer
  const linkRoom = await room(page);
  await page.evaluate(() => document.getElementById("simulatorResetButton").click());
  await sleep(200);
  check((await room(page)) === linkRoom, "room 4821: the same maze after Back to start");
  const other = await newPage(await browser.createBrowserContext());
  await open(other, BASE + "?map=maze&room=4821");
  check((await room(other)) === linkRoom, "room 4821 on another computer: the same maze");
  await open(other, BASE + "?map=maze&room=4822");
  check((await room(other)) !== linkRoom, "room 4822: a different maze");

  // opening the same link again: no second Square IF tab
  await open(page, everything);
  check((await page.evaluate(() => programStore.programs.length)) === tabsBefore + 1 && (await page.evaluate(() => activeProgram().name)) === "Square IF", "the same link again: the Square IF tab is reused, not copied");

  // the kid changes a setting during a link visit: that one is theirs and is stored
  await page.evaluate(() => { const speed = document.getElementById("simulatorSpeedSelect"); speed.value = "10"; speed.dispatchEvent(new Event("change")); });
  const ownChanged = await stored(page);
  check(ownChanged.simulatorSpeed === "10" && ownChanged.simulatorMap === "square", "changed by the kid during the visit: speed 10 is stored, the link's map is still not");

  // ---- program=solution: no prompt, a runnable tab
  dialogs.length = 0;
  await open(page, BASE + "?map=gap&program=solution");
  const solution = await page.evaluate(() => ({ tab: activeProgram().name, map: chosenMapDefinition().id }));
  check(solution.map === "gap" && /^Solution 7/.test(solution.tab) && dialogs.length === 0, "map=gap&program=solution: tab \"" + solution.tab + "\", no prompt");
  await page.evaluate(() => { const speed = document.getElementById("simulatorSpeedSelect"); speed.value = "60"; speed.dispatchEvent(new Event("change")); document.getElementById("runButton").click(); });
  await page.waitForFunction(() => activeRun === null, { timeout: 60000 });
  check(/Made it/.test(await consoleText(page)), "  and it runs: Made it");

  // ---- Copy link to this setup, opened on another computer
  await open(page, BASE);
  await page.evaluate(() => {
    chooseSimulatorMap("door");
    addProgram("My door program", { blocks: { languageVersion: 0, blocks: [{ type: "robot_start", x: 0, y: 0, next: { block: { type: "robot_drive", fields: { DIRECTION: "0" }, inputs: { DISTANCE: { shadow: { type: "math_number", fields: { NUM: 123 } } } } } } }] } });
  });
  const doorNumber = await page.evaluate(() => currentRoomNumber);
  const doorRoom = await room(page);
  const copied = await page.evaluate(() => copySetupLink());
  check(copied.indexOf("map=door") > 0 && copied.indexOf("room=" + doorNumber) > 0 && /#z=/.test(copied), "Copy link to this setup: " + copied.slice(0, 90) + "...");
  const third = await newPage(await browser.createBrowserContext());
  await open(third, copied);
  const opened = await third.evaluate(() => ({ map: chosenMapDefinition().id, number: currentRoomNumber, tab: activeProgram().name,
    distance: blockWorkspace.getAllBlocks(false).filter((b) => b.type === "math_number").map((b) => b.getFieldValue("NUM"))[0] }));
  check(opened.map === "door" && opened.number === doorNumber && (await room(third)) === doorRoom && opened.tab === "My door program" && Number(opened.distance) === 123,
    "  opened elsewhere: the door map, room " + opened.number + ", the same room, the program \"" + opened.tab + "\"");
  await open(third, copied);
  check((await third.evaluate(() => programStore.programs.filter((p) => p.name.indexOf("My door program") === 0).length)) === 1, "  opened twice: still one tab");
  // a built-in program goes in by name
  await page.evaluate(() => { const example = listLiveExamplePrograms().filter((e) => e.name === "Wall bounce")[0]; addProgram("Wall bounce", example.state); });
  const named = await page.evaluate(() => copySetupLink());
  check(/program=wall-bounce/.test(named) && !/#z=/.test(named), "a built-in program goes in the link by name: " + named.replace(/^.*\?/, "?"));

  // ---- the share dialog's choices
  await page.evaluate(() => openShareDialog());
  await sleep(500);
  await page.click("#shareWithBig");
  await sleep(500);
  const shareLink = await page.$eval("#shareLinkInput", (input) => input.value);
  check(/view=big/.test(shareLink) && /program=wall-bounce/.test(shareLink), "share dialog: ticking a big simulator puts view=big in the link");

  // ---- every tab has a close button (the x): untouched tabs close at once, own work asks first
  const tabsPage = await newPage(await browser.createBrowserContext());
  await open(tabsPage, BASE);
  await tabsPage.evaluate(() => {
    addProgram("Wall bounce", listLiveExamplePrograms().filter((e) => e.name === "Wall bounce")[0].state);
    addProgram("Mine", { blocks: { languageVersion: 0, blocks: [{ type: "robot_start", x: 0, y: 0, next: { block: { type: "robot_turn", fields: { DIRECTION: "1" }, inputs: { ANGLE: { shadow: { type: "math_number", fields: { NUM: 77 } } } } } } }] } });
  });
  const closers = await tabsPage.evaluate(() => Array.from(document.querySelectorAll("#programTabs .program-tab")).map((tab) => Boolean(tab.querySelector(".tab-close"))));
  check(closers.length >= 3 && closers.every(Boolean), "every tab has a close button (" + closers.length + " tabs)");
  const tabNames = () => tabsPage.evaluate(() => programStore.programs.map((p) => p.name));
  const closeTab = (name) => tabsPage.evaluate((name) => {
    const index = programStore.programs.findIndex((p) => p.name === name);
    document.querySelectorAll("#programTabs .program-tab")[index].querySelector(".tab-close").click();
  }, name);
  dialogs.length = 0;
  await closeTab("Wall bounce");
  await sleep(200);
  check(!(await tabNames()).includes("Wall bounce") && dialogs.length === 0 && (await tabsPage.evaluate(() => activeProgram().name)) === "Mine", "an example as it came closes at once, no question; the tab on screen stays");
  await closeTab("Mine");
  await sleep(200);
  check((await tabNames()).includes("Mine") && dialogs.length === 1 && /Close "Mine"\?/.test(dialogs[0]), "a tab with the kid's own work asks first (dismissed: still there)");
  tabsPage.removeAllListeners("dialog");
  tabsPage.on("dialog", (d) => d.accept());
  await closeTab("Mine");
  await sleep(200);
  check(!(await tabNames()).includes("Mine"), "  and said yes: closed");
  while ((await tabNames()).length > 1) { await closeTab((await tabNames())[0]); await sleep(150); }
  await closeTab((await tabNames())[0]);
  await sleep(200);
  const last = await tabNames();
  check(last.length === 1 && last[0] === "New program", "closing the last tab leaves an empty New program: " + JSON.stringify(last));
  const barButtons = await tabsPage.evaluate(() => Array.from(document.querySelectorAll(".program-bar-button")).map((b) => getComputedStyle(b).borderBottomLeftRadius));
  check(barButtons.every((r) => parseFloat(r) > 0), "the bar's buttons are rounded all round, not tab-shaped");

  // ---- mistakes in a link: warnings, nothing breaks
  await open(page, BASE + "?map=nowhere&speed=fast&start=1,2,3,4&program=no-such-thing&view=huge");
  const warned = await consoleText(page);
  check(/no map "nowhere"/.test(warned) && /speed must be/.test(warned) && /start must be/.test(warned) && /no program "no-such-thing"/.test(warned) && /view can only be big/.test(warned), "a link with mistakes: a warning for each");
  check(errors.length === 0, "no page errors " + JSON.stringify(errors));

  await browser.close();
  server.kill();
  console.log(failures ? failures + " FAILED" : "all passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
