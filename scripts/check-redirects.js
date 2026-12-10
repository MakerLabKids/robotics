// Old links must keep working. Checks _redirects is laid out so Cloudflare deploys it and reads it as
// meant, then follows it the way Cloudflare does and checks that each address ends on a real file:
//  - every robotics.makerlabkids.com address in the printed guide (guide/index.html), which has QR codes
//    to /mecanum/... (printed 2026-12-09, before the pages moved to the site root on 2026-12-10)
//  - every file that was under mecanum/ until 2026-12-10, with and without .html
//  - the numbered lesson addresses from before 2026-10-22
// Run: node scripts/check-redirects.js
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const root = path.resolve(__dirname, "..");

const rules = fs.readFileSync(path.join(root, "_redirects"), "utf8").split("\n")
  .map((line) => line.trim()).filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(/\s+/)).map(([from, to]) => ({ from, to }));

// Cloudflare (wrangler's constructRedirects): exact rules above the first * rule are "static", checked
// first; every rule from the first * rule on is "dynamic" (an exact one too), checked after, in order, and
// there may be at most 100 of them. So _redirects keeps every * rule at the end.
let failures = 0;
const firstStar = rules.findIndex((rule) => rule.from.includes("*"));
const dynamic = firstStar < 0 ? [] : rules.slice(firstStar);
const exactAfterStar = dynamic.filter((rule) => !rule.from.includes("*"));
if (exactAfterStar.length) {
  failures++;
  console.log("FAIL _redirects: exact rules below the first * rule count as wildcard rules (move them up): " + exactAfterStar.map((rule) => rule.from).join(", "));
}
if (dynamic.length > 100) { failures++; console.log("FAIL _redirects: " + dynamic.length + " wildcard rules, Cloudflare allows 100 (the deploy fails)"); }
if (rules.length - dynamic.length > 2000) { failures++; console.log("FAIL _redirects: more than 2000 exact rules"); }

function redirect(pathname) {
  for (const rule of rules.slice(0, firstStar < 0 ? rules.length : firstStar).concat(dynamic)) {
    if (!rule.from.includes("*")) { if (rule.from === pathname) return rule.to; continue; }
    const prefix = rule.from.slice(0, rule.from.indexOf("*"));
    if (pathname.startsWith(prefix)) return rule.to.replace(":splat", pathname.slice(prefix.length));
  }
  return null;
}

// the file a path serves, as Cloudflare's html handling does (and scripts/serve.js)
function served(pathname) {
  const file = path.join(root, decodeURIComponent(pathname));
  if (!pathname.endsWith("/") && fs.existsSync(file + ".html")) return file + ".html";
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) return fs.existsSync(path.join(file, "index.html")) ? path.join(file, "index.html") : null;
  if (pathname.endsWith(".html") && fs.existsSync(file)) return file;
  return fs.existsSync(file) ? file : null;
}

function land(address) {
  let pathname = address.split("#")[0].split("?")[0];
  for (let hop = 0; hop < 4; hop++) {
    let next = redirect(pathname);
    // Cloudflare's html handling: /sticks/ goes to /sticks when sticks.html exists
    if (next === null && pathname.length > 1 && pathname.endsWith("/") && fs.existsSync(path.join(root, pathname.slice(0, -1) + ".html"))) next = pathname.slice(0, -1);
    if (next === null) break;
    pathname = next.split("#")[0];
  }
  return { pathname, file: served(pathname) };
}

function expect(address, why, wanted) {
  const { pathname, file } = land(address);
  if (!file || (wanted && pathname !== wanted)) {
    failures++;
    console.log("FAIL " + address + " (" + why + ") ends on " + pathname + (file ? "" : ", which is not a file") + (wanted ? ", not " + wanted : ""));
  }
}

const guide = fs.readFileSync(path.join(root, "guide", "index.html"), "utf8");
const printed = new Set((guide.match(/https:\/\/robotics\.makerlabkids\.com\/[^"'<\s)]*/g) || []).map((url) => url.slice("https://robotics.makerlabkids.com".length) || "/"));
for (const address of printed) expect(address, "in the printed guide");

const before = execFileSync("git", ["ls-tree", "-r", "--name-only", "84f5268", "--", "mecanum"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
for (const file of before) {
  if (/README\.md$/.test(file)) continue;
  expect("/" + file, "under mecanum/ until 2026-12-10");
  if (file.endsWith(".html")) expect("/" + file.slice(0, -5), "under mecanum/ until 2026-12-10");
  if (file.endsWith(".html") && !file.endsWith("index.html")) expect("/" + file.slice(0, -5) + "/", "with a slash on the end, as phones and QR apps send it");
}
expect("/mecanum/", "the Workshop app", "/app");
expect("/mecanum", "the Workshop app", "/app");
expect("/mecanum/robot", "the shell", "/robot");
expect("/mecanum/sticks", "printed QR code", "/sticks");
expect("/mecanum/sticks/", "printed QR code with a slash on the end", "/sticks");
expect("/mecanum/lessons/04-calibration/", "a numbered lesson with a slash on the end");
for (const [numbered, name] of [["01-robot-or-not", "robot-or-not"], ["04-calibration", "calibration"], ["10-trade-offs", "trade-offs"]]) {
  expect("/mecanum/lessons/" + numbered, "a numbered lesson", "/lessons/" + name);
  expect("/mecanum/lessons/" + numbered + ".html", "a numbered lesson", "/lessons/" + name);
}
expect("/lessons/04-calibration", "a 2WD lesson", "/archive/2wd/lessons/04-calibration");

if (failures) { console.log(failures + " old address" + (failures > 1 ? "es" : "") + " broken"); process.exit(1); }
console.log("redirects ok: " + printed.size + " addresses from the printed guide and " + before.length + " files from mecanum/ all land on a page");
