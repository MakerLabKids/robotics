// The site with no internet (sw.js, manifest.webmanifest): open the shell once with the
// server up, then stop the server and open Sticks, Blockly and Home again from the kept
// copies; /api/soccer is never kept; a page never seen says so; the manifest is the app's.
// Run: node scripts/offline-e2e.js
const path = require("path");
const { spawn } = require("child_process");
const puppeteer = require(path.join(__dirname, "node_modules", "puppeteer"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 8217;
const BASE = "http://127.0.0.1:" + PORT;
let failures = 0;
function check(ok, what) { if (!ok) failures++; console.log((ok ? "ok   " : "FAIL ") + what); }
function startServer() { return spawn("node", [path.join(__dirname, "serve.js"), String(PORT)], { cwd: __dirname, stdio: "ignore" }); }

(async () => {
  let server = startServer();
  await sleep(700);
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 1200, height: 800 });

  const manifest = await page.goto(BASE + "/manifest.webmanifest").then((r) => r.json());
  check(manifest.start_url === "/robot#/sticks" && manifest.icons.length === 3 && manifest.display === "standalone", "manifest: " + manifest.name + ", starts at " + manifest.start_url);

  // online: the shell with Sticks, then Blockly, so both are kept
  await page.goto(BASE + "/robot?sw=1#/sticks", { waitUntil: "load" });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 15000 }).catch(() => {});
  check(await page.evaluate(() => navigator.serviceWorker.controller !== null), "online: the service worker runs the shell");
  await page.reload({ waitUntil: "load" });   // now through the worker: the pages it serves are kept
  await sleep(1500);
  await page.goto(BASE + "/robot?sw=1#/blocks", { waitUntil: "load" });
  await sleep(2500);
  await page.goto(BASE + "/", { waitUntil: "load" });
  await sleep(500);
  const kept = await page.evaluate(() => caches.keys().then((names) => caches.open(names[0])).then((cache) => cache.keys()).then((keys) => keys.map((k) => new URL(k.url).pathname)));
  check(kept.includes("/sticks") && kept.includes("/blocks") && kept.includes("/vendor/blockly/blockly_compressed.js") && !kept.some((p) => p.startsWith("/api/")), "kept " + kept.length + " files, none from /api/");

  // offline: the server is gone
  server.kill();
  await sleep(500);
  async function frameTitle() {
    const frame = page.frames().find((f) => f !== page.mainFrame());
    return frame ? frame.evaluate(() => document.title) : "(no frame)";
  }
  await page.goto(BASE + "/robot?sw=1#/sticks", { waitUntil: "load" });
  await sleep(1500);
  check(/Sticks/.test(await frameTitle()), "offline: the shell opens Sticks: " + await frameTitle());
  await page.goto(BASE + "/robot?sw=1#/blocks", { waitUntil: "load" });
  await sleep(3000);
  const blockly = await page.frames().find((f) => f !== page.mainFrame()).evaluate(() => typeof Blockly !== "undefined" && typeof blockWorkspace !== "undefined" && blockWorkspace !== null);
  check(/Blocks/.test(await frameTitle()) && blockly, "offline: Blockly opens with its workspace: " + await frameTitle());
  await page.goto(BASE + "/", { waitUntil: "load" });
  check(/Robotics/.test(await page.title()), "offline: Home: " + await page.title());
  // the printed guide's QR codes still say /mecanum/...: followed to the kept page
  await page.goto(BASE + "/mecanum/sticks", { waitUntil: "load" });
  check(new URL(page.url()).pathname === "/sticks" && /Sticks/.test(await page.title()), "offline: the printed /mecanum/sticks opens the kept Sticks: " + page.url().replace(BASE, ""));
  await page.goto(BASE + "/mecanum/robot?sw=1#/mecanum/blocks", { waitUntil: "load" });
  await sleep(3000);
  check(new URL(page.url()).pathname === "/robot" && /Blocks/.test(await frameTitle()), "offline: the printed /mecanum/robot#/mecanum/blocks opens Blockly in the shell: " + page.url().replace(BASE, ""));
  const soccer = await page.evaluate(() => fetch("/api/soccer").then((r) => "answered " + r.status, () => "no answer"));
  check(soccer === "no answer", "offline: /api/soccer is not kept: " + soccer);
  await page.goto(BASE + "/wiring", { waitUntil: "load" });
  check(/not been opened on this device/.test(await page.evaluate(() => document.body.innerText)), "offline: a page never opened here says so");

  // back online: today's page again (the network comes first)
  server = startServer();
  await sleep(700);
  await page.goto(BASE + "/wiring", { waitUntil: "load" });
  check(/Wiring/i.test(await page.title()), "online again: the page itself: " + await page.title());

  check(errors.length === 0, "no page errors " + JSON.stringify(errors));
  await browser.close();
  server.kill();
  console.log(failures ? failures + " FAILED" : "all passed");
  process.exit(failures ? 1 : 0);
})();
