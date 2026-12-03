// Local preview that serves the site the way the Worker does: /x serves x.html,
// a folder serves its index.html. Run: node serve.js [port]   (default 8220)
const http = require("http");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const port = parseInt(process.argv[2] || "8220", 10);
const types = { ".html": "text/html", ".css": "text/css", ".js": "application/javascript", ".png": "image/png",
  ".svg": "image/svg+xml", ".json": "application/json", ".pdf": "application/pdf", ".ino": "text/plain",
  ".mp3": "audio/mpeg", ".gif": "image/gif", ".ico": "image/x-icon", ".cur": "image/x-icon", ".stl": "model/stl" };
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
http.createServer(function (request, response) {
  if (request.url.split("?")[0] === "/api/soccer" && soccer) { answerSoccer(request, response); return; }
  const wanted = decodeURIComponent(request.url.split("?")[0]);
  let file = path.join(root, wanted);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  else if (!fs.existsSync(file) && fs.existsSync(file + ".html")) file = file + ".html";
  if (!file.startsWith(root) || !fs.existsSync(file)) { response.writeHead(404); response.end("404 " + wanted); return; }
  response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(response);
}).listen(port, "0.0.0.0", function () { console.log("http://127.0.0.1:" + port + "/"); });
