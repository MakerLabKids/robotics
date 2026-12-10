// Local preview that serves the site the way the Worker does: _redirects first (exact rules and
// /folder/* with :splat, in order), then /x serves x.html, a folder serves its index.html.
// Run: node serve.js [port]   (default 8220)
//
// Field mode (robot soccer with no internet, scripts/field-mode.md): the same site and the
// same soccer game over https with a real certificate, so the phones on the field's Wi-Fi
// keep Web Bluetooth (it needs https) and all hear the one referee:
//   node serve.js 443 --cert <fullchain.pem> --key <privkey.pem> [--http 80]
// --http also answers plain http on that port by sending the phone to the https address.
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
function option(name) { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : null; }
const port = parseInt(args[0] && !args[0].startsWith("--") ? args[0] : "8220", 10);
const certFile = option("--cert"), keyFile = option("--key"), httpPort = option("--http");
const types = { ".html": "text/html", ".css": "text/css", ".js": "application/javascript", ".png": "image/png",
  ".svg": "image/svg+xml", ".json": "application/json", ".pdf": "application/pdf", ".ino": "text/plain",
  ".mp3": "audio/mpeg", ".gif": "image/gif", ".ico": "image/x-icon", ".cur": "image/x-icon", ".stl": "model/stl",
  ".webmanifest": "application/manifest+json" };
// /api/soccer as the Worker answers it (worker/soccer.js), the game kept in memory
let soccer = null;
const soccerGame = { game: null };
import(path.join(root, "worker", "soccer.js")).then((module) => { soccer = module; soccerGame.game = module.newGame(); });
function answerSoccer(request, response) {
  let text = "";
  request.on("data", (chunk) => { text += chunk; });
  request.on("end", () => {
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (error) { body = null; }
    const query = Object.fromEntries(new URL(request.url, "http://x").searchParams);
    const result = soccer.handleSoccer(soccerGame.game, { method: request.method, query, body, now: Date.now() });
    response.writeHead(result.status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify(result.body));
  });
}
const redirects = fs.readFileSync(path.join(root, "_redirects"), "utf8").split("\n")
  .map((line) => line.trim()).filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(/\s+/)).map(([from, to, status]) => ({ from, to, status: parseInt(status || "302", 10) }));
// as Cloudflare does it (wrangler's constructRedirects): the exact rules above the first * rule are checked
// first; every rule from the first * rule on is checked after them, in order. _redirects keeps every * rule
// at the end (scripts/check-redirects.js checks that).
function matches(rule, pathname) {
  if (!rule.from.includes("*")) return rule.from === pathname ? rule.to : null;
  const prefix = rule.from.slice(0, rule.from.indexOf("*"));
  return pathname.startsWith(prefix) ? rule.to.replace(":splat", pathname.slice(prefix.length)) : null;
}
function redirectFor(pathname) {
  const firstStar = redirects.findIndex((rule) => rule.from.includes("*"));
  const exact = firstStar < 0 ? redirects : redirects.slice(0, firstStar);
  const rest = firstStar < 0 ? [] : redirects.slice(firstStar);
  for (const rule of exact.concat(rest)) {
    const to = matches(rule, pathname);
    if (to !== null) return { to, status: rule.status };
  }
  return null;
}
function answer(request, response) {
  const [pathname, query] = request.url.split(/\?(.*)/s);
  let moved = redirectFor(pathname);
  // as Cloudflare's html handling: /sticks/ goes to /sticks when sticks.html exists
  if (moved === null && pathname.length > 1 && pathname.endsWith("/") && fs.existsSync(path.join(root, decodeURIComponent(pathname.slice(0, -1)) + ".html"))) moved = { to: pathname.slice(0, -1), status: 307 };
  if (moved !== null) {
    response.writeHead(moved.status, { Location: moved.to + (query ? "?" + query : ""), "Cache-Control": "no-store" });
    response.end();
    return;
  }
  if (request.url.split("?")[0] === "/api/soccer" && soccer) { answerSoccer(request, response); return; }
  const wanted = decodeURIComponent(request.url.split("?")[0]);
  let file = path.join(root, wanted);
  if (!wanted.endsWith("/") && fs.existsSync(file + ".html")) file = file + ".html";   // /calibration: the page, not the sketch folder
  else if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!file.startsWith(root) || !fs.existsSync(file)) { response.writeHead(404); response.end("404 " + wanted); return; }
  response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(response);
}
if (certFile && keyFile) {
  https.createServer({ cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile) }, answer)
    .listen(port, "0.0.0.0", function () { console.log("field mode: https on port " + port + " for every address of this computer"); });
  if (httpPort) {
    http.createServer(function (request, response) {
      const host = String(request.headers.host || "").replace(/:\d+$/, "");
      response.writeHead(301, { Location: "https://" + host + (port === 443 ? "" : ":" + port) + request.url });
      response.end();
    }).listen(parseInt(httpPort, 10), "0.0.0.0", function () { console.log("http on port " + httpPort + " sends phones to https"); });
  }
} else {
  http.createServer(answer).listen(port, "0.0.0.0", function () { console.log("http://127.0.0.1:" + port + "/"); });
}
