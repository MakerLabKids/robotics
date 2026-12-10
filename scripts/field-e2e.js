// Field mode (scripts/field-mode.md): serve.js with --cert/--key answers https with the site
// and the soccer game, and --http sends plain http to https. A self-signed certificate made
// here stands in for the real one; Chrome maps the field's name to this computer as the
// field router's DNS would. Checks: a secure page (Web Bluetooth needs one), the soccer game,
// the http -> https move, and the app's service worker over https.
// Run: node scripts/field-e2e.js
const path = require("path");
const fs = require("fs");
const { spawn, execFileSync } = require("child_process");
const puppeteer = require(path.join(__dirname, "node_modules", "puppeteer"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NAME = "field.robotics.makerlabkids.com";
const HTTPS_PORT = 8218, HTTP_PORT = 8219;
let failures = 0;
function check(ok, what) { if (!ok) failures++; console.log((ok ? "ok   " : "FAIL ") + what); }

(async () => {
  const dir = path.join(__dirname, "..", "temp", "field-e2e");
  fs.mkdirSync(dir, { recursive: true });
  const cert = path.join(dir, "cert.pem"), key = path.join(dir, "key.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=" + NAME,
    "-addext", "subjectAltName=DNS:" + NAME, "-keyout", key, "-out", cert], { stdio: "ignore" });
  const server = spawn("node", [path.join(__dirname, "serve.js"), String(HTTPS_PORT), "--cert", cert, "--key", key, "--http", String(HTTP_PORT)], { cwd: __dirname, stdio: "ignore" });
  await sleep(800);
  const browser = await puppeteer.launch({ headless: true, acceptInsecureCerts: true,
    args: ["--no-sandbox", "--disable-gpu", "--host-resolver-rules=MAP " + NAME + " 127.0.0.1", "--ignore-certificate-errors"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const base = "https://" + NAME + ":" + HTTPS_PORT;

  await page.goto(base + "/sticks?shell=0", { waitUntil: "load" });
  const sticks = await page.evaluate(() => ({ title: document.title, secure: window.isSecureContext, protocol: location.protocol }));
  check(/Sticks/.test(sticks.title) && sticks.secure && sticks.protocol === "https:", "https: " + sticks.title + ", a secure page (Web Bluetooth allowed)");

  const game = await page.evaluate(() => fetch("/api/soccer?id=fieldtest&name=Field").then((r) => r.json()));
  check(game.phase === "setup" && game.playerCount === 1 && typeof game.serverNow === "number", "the soccer game answers over https: " + game.phase + ", " + game.playerCount + " player");
  await page.waitForSelector("#soccerButton:not([hidden])", { timeout: 10000 }).catch(() => {});
  check(await page.evaluate(() => !document.getElementById("soccerButton").hidden), "Sticks shows Robot soccer (the field server has the game)");

  const moved = await page.goto("http://" + NAME + ":" + HTTP_PORT + "/robot?sw=1#/sticks", { waitUntil: "load" });
  check(page.url().startsWith(base + "/robot") && moved.ok(), "http is sent to https: " + page.url());
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 15000 }).catch(() => {});
  check(await page.evaluate(() => navigator.serviceWorker.controller !== null), "the app's service worker runs over https on the field server");

  check(errors.length === 0, "no page errors " + JSON.stringify(errors));
  await browser.close();
  server.kill();
  console.log(failures ? failures + " FAILED" : "all passed");
  process.exit(failures ? 1 : 0);
})();
