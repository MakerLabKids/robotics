// soccer-e2e: robot soccer on the Sticks page (mecanum/sticks.html) with the game
// server of scripts/serve.js (worker/soccer.js). A referee and two players in three
// browser pages. Each player's robot link is a recorder and its sticks are held at
// half speed forward, so what reaches the "robot" shows the lockout.
// node scripts/mecanum-sim/soccer-e2e.js   (SOCCER_BASE=<url>: against a running Worker)
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "..", "node_modules", "puppeteer"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = "8215";
// SOCCER_BASE=http://127.0.0.1:8221 runs it against `wrangler dev` (the real Worker) instead of serve.js
const server = process.env.SOCCER_BASE ? { kill() {} } : spawn("node", [path.join(__dirname, "..", "serve.js"), port], { cwd: path.join(__dirname, ".."), stdio: "ignore" });
const URL = (process.env.SOCCER_BASE || "http://127.0.0.1:" + port) + "/mecanum/sticks";
let failures = 0;
function check(ok, message) { console.log((ok ? "ok   " : "FAIL ") + message); if (!ok) failures++; }

async function openPage(browser, answers) {
  const context = await browser.createBrowserContext();   // its own storage: every phone has its own player id
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("dialog", (d) => { const answer = answers.shift(); answer === undefined ? d.dismiss() : d.accept(answer); });
  await page.setViewport({ width: 800, height: 600 });
  await page.goto(URL, { waitUntil: "load" });
  await sleep(500);
  return page;
}

async function makePlayer(browser, name) {
  const page = await openPage(browser, [name]);
  await page.evaluate(() => {
    window.sentToRobot = [];
    link = { kind: "ble", label: "TestBot", write: (bytes) => { window.sentToRobot.push(new TextDecoder().decode(bytes)); return Promise.resolve(); }, close: () => {} };
    sticksToVelocity = () => ({ forward: 0.5, right: 0, spin: 0 });   // a kid holding the stick forward
  });
  await page.waitForSelector("#soccerButton:not([hidden])", { timeout: 10000 });   // shows once the game server answers
  await page.click("#soccerButton");
  await sleep(1200);
  return page;
}

const sent = (page) => page.evaluate(() => { const list = window.sentToRobot.slice(); window.sentToRobot.length = 0; return list; });
const driving = (list) => list.some((text) => /^v(?!0,0,0;)/.test(text));
const looks = (page) => page.evaluate(() => ({
  joined: document.body.classList.contains("soccer-joined"), locked: document.body.classList.contains("soccer-locked"),
  flash: document.body.classList.contains("soccer-flash"), background: getComputedStyle(document.body).backgroundColor,
  phase: document.getElementById("soccerPhase").textContent, clock: document.getElementById("soccerClock").textContent
}));

(async () => {
  await sleep(800);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });

  // a wrong referee code is turned away
  const stranger = await openPage(browser, ["Kid", "letmein"]);
  await stranger.click("#soccerButton"); await sleep(400);
  await stranger.click("#refereeButton"); await sleep(600);
  check(await stranger.evaluate(() => document.getElementById("refereePanel").hidden), "a wrong referee code does not open the referee panel");
  await stranger.click("#soccerLeaveButton");

  const referee = await openPage(browser, ["Ms. Ref", "supersecret"]);
  await referee.click("#soccerButton"); await sleep(400);
  await referee.click("#refereeButton"); await sleep(800);
  check(await referee.evaluate(() => !document.getElementById("refereePanel").hidden), "supersecret opens the referee panel");
  const refClick = async (id) => { await referee.click("#" + id); await sleep(300); };
  await refClick("refReset");

  const zippy = await makePlayer(browser, "Zippy");
  const bolt = await makePlayer(browser, "Bolt");
  let z = await looks(zippy);
  check(z.joined && z.background !== "rgb(21, 24, 28)", "a joined phone changes color: " + z.background);
  check(z.locked && /Wait for the start/.test(z.phase), "before the start the sticks are locked: " + z.phase + " " + z.clock);
  await sent(zippy);   // (drive commands from before joining do not count)
  await sleep(1000);
  check(!driving(await sent(zippy)), "  and nothing but stop reaches the robot");
  const names = await referee.evaluate(() => [...document.querySelectorAll("#refPlayers li")].map((li) => li.textContent));
  check(names.join(",") === "Zippy,Bolt", "the referee sees who joined: " + names.join(", "));

  // set the time, start
  await referee.evaluate(() => { document.getElementById("refMinutes").value = 0; document.getElementById("refSeconds").value = 12; });
  await refClick("refSetTime");
  await refClick("refStart");
  await sleep(1200);
  z = await looks(zippy);
  check(!z.locked && /GO/.test(z.phase), "Start: the sticks drive: " + z.phase + " " + z.clock);
  check(driving(await sent(zippy)) && driving(await sent(bolt)), "  and both robots get drive commands");
  check(await referee.evaluate(() => document.getElementById("refSetTime").disabled), "  the time cannot be changed while running");

  // pause: locked, stop sent, the clock stands still
  await refClick("refPause");
  await sleep(1000);
  await sent(zippy);
  const pausedAt = (await looks(zippy)).clock;
  await sleep(1500);
  z = await looks(zippy);
  const whilePaused = await sent(zippy);
  check(z.locked && /Paused/.test(z.phase) && z.clock === pausedAt, "Pause: locked and the clock stops at " + z.clock);
  check(!driving(whilePaused), "  no drive commands while paused");
  await refClick("refStart");   // Resume
  await sleep(600);
  check(!(await looks(zippy)).locked, "Resume: driving again");

  // the last 5 seconds flash, then game over locks
  let flashed = false;
  for (let i = 0; i < 40 && !flashed; i++) { await sleep(250); flashed = (await looks(zippy)).flash; }
  check(flashed, "the screen flashes in the last 5 seconds: " + (await looks(zippy)).clock);
  for (let i = 0; i < 60; i++) { await sleep(250); if ((await looks(zippy)).locked) break; }
  await sleep(300);
  await sent(zippy);
  await sleep(1000);
  z = await looks(zippy);
  check(z.locked && /Game over/.test(z.phase) && z.clock === "0:00" && !z.flash, "time up: game over, locked, 0:00");
  check(!driving(await sent(zippy)), "  nothing but stop after the end");
  const refPhase = await referee.evaluate(() => document.getElementById("refPhase").textContent);
  check(/Game over/.test(refPhase), "the referee sees Game over");

  // Stop during a game
  await refClick("refReset"); await refClick("refStart"); await sleep(800);
  check(!(await looks(bolt)).locked, "Reset, Start: driving");
  await refClick("refStop"); await sleep(800);
  check((await looks(bolt)).locked, "Stop: locked at once");

  // no word from the server: locked
  await refClick("refReset"); await refClick("refStart"); await sleep(800);
  await bolt.setRequestInterception(true);
  bolt.on("request", (request) => (request.url().includes("/api/soccer") ? request.abort() : request.continue()));
  await sleep(3200);
  const b = await looks(bolt);
  check(b.locked && /No word/.test(b.phase), "no answer from the server for 2.5 s: locked (" + b.phase + ")");
  await sent(bolt); await sleep(800);
  check(!driving(await sent(bolt)), "  and the robot gets only stop");
  check(!(await looks(zippy)).locked, "  the other player still drives");

  // leaving: the referee's list shrinks
  await zippy.click("#soccerLeaveButton");
  await sleep(1500);
  const after = await referee.evaluate(() => [...document.querySelectorAll("#refPlayers li")].map((li) => li.textContent));
  check(!after.includes("Zippy") && !(await looks(zippy)).joined, "Leave: off the referee's list, back to normal: " + after.join(", "));

  const errors = [].concat(stranger.errors, referee.errors, zippy.errors, bolt.errors);
  check(errors.length === 0, "no page errors " + JSON.stringify(errors));
  await browser.close();
  server.kill();
  console.log(failures ? failures + " FAILED" : "all passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); server.kill(); process.exit(1); });
