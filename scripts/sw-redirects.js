// Copies _redirects into sw.js (between the REDIRECTS markers), so a phone with no internet
// still follows the old addresses (the printed guide's /mecanum/... QR codes) to the kept page:
// Cloudflare does not serve _redirects itself. Run after changing _redirects:
//   node scripts/sw-redirects.js          (writes sw.js)
//   node scripts/sw-redirects.js --check  (fails if sw.js is out of step; in test:site)
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const rules = fs.readFileSync(path.join(root, "_redirects"), "utf8").split("\n")
  .map((line) => line.trim()).filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(/\s+/).slice(0, 2));
const block = "// REDIRECTS (from _redirects by scripts/sw-redirects.js; do not edit by hand)\n" +
  "var REDIRECTS = " + JSON.stringify(rules).replace(/\],\[/g, "],\n  [").replace(/^\[\[/, "[\n  [").replace(/\]\]$/, "]\n]") + ";\n" +
  "// END REDIRECTS\n";
const file = path.join(root, "sw.js");
const text = fs.readFileSync(file, "utf8");
const start = text.indexOf("// REDIRECTS ("), end = text.indexOf("// END REDIRECTS\n");
if (start < 0 || end < 0) { console.error("sw.js has no REDIRECTS markers"); process.exit(1); }
const updated = text.slice(0, start) + block + text.slice(end + "// END REDIRECTS\n".length);
if (process.argv.includes("--check")) {
  if (updated !== text) { console.error("sw.js REDIRECTS is out of step with _redirects: run node scripts/sw-redirects.js"); process.exit(1); }
  console.log("sw.js redirects ok: " + rules.length + " rules, as in _redirects");
} else {
  fs.writeFileSync(file, updated);
  console.log("sw.js: " + rules.length + " redirect rules");
}
