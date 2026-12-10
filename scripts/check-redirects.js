// Old links must keep working. Follows _redirects the way Cloudflare applies them (every * rule first,
// in order, its * matching at least one character; then the exact rules) and checks that each address
// ends on a real file:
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

function redirect(pathname) {
  for (const rule of rules) {
    if (!rule.from.endsWith("*")) continue;
    const prefix = rule.from.slice(0, -1);
    if (pathname.startsWith(prefix) && pathname.length > prefix.length) return rule.to.replace(":splat", pathname.slice(prefix.length));
  }
  const exact = rules.find((rule) => rule.from === pathname);
  return exact ? exact.to : null;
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
    const next = redirect(pathname);
    if (next === null) break;
    pathname = next.split("#")[0];
  }
  return { pathname, file: served(pathname) };
}

let failures = 0;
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
}
expect("/mecanum/", "the Workshop app", "/app");
expect("/mecanum", "the Workshop app", "/app");
expect("/mecanum/robot", "the shell", "/robot");
expect("/mecanum/sticks", "printed QR code", "/sticks");
for (const [numbered, name] of [["01-robot-or-not", "robot-or-not"], ["04-calibration", "calibration"], ["10-trade-offs", "trade-offs"]]) {
  expect("/mecanum/lessons/" + numbered, "a numbered lesson", "/lessons/" + name);
  expect("/mecanum/lessons/" + numbered + ".html", "a numbered lesson", "/lessons/" + name);
}
expect("/lessons/04-calibration", "a 2WD lesson", "/archive/2wd/lessons/04-calibration");

if (failures) { console.log(failures + " old address" + (failures > 1 ? "es" : "") + " broken"); process.exit(1); }
console.log("redirects ok: " + printed.size + " addresses from the printed guide and " + before.length + " files from mecanum/ all land on a page");
