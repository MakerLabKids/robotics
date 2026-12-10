// The site's service worker: the robot pages keep working with no internet.
//
// Registered by robot-host.js (the shell, robot.html, where every robot page opens) and by
// index.html (Home). It keeps a copy of every page and file the site served, and of PRECACHE at
// once, so Sticks, Blockly, Tune and the shell open with no internet once they have been
// opened (or installed as an app: manifest.webmanifest) on that phone.
//
// Every page and file: the network first, so a phone online always gets today's page and the
//   scripts that go with it; the kept copy when the network fails or takes longer than
//   NETWORK_WAIT_MS (a Wi-Fi with no internet can hang a request a long time).
// Never kept: /api/* (soccer must be live) and /survey*.
// Old addresses (the printed guide's /mecanum/... QR codes): with no network the worker follows
// _redirects itself (REDIRECTS, copied in by scripts/sw-redirects.js) to the kept page.
//
// Change VERSION when PRECACHE changes; old copies are deleted when the new worker starts.

var VERSION = "mlk-2026-12-10b";
var NETWORK_WAIT_MS = 3000;
var PRECACHE = [
  "/", "/robot", "/sticks", "/blocks", "/tune", "/ir", "/bluetooth",
  "/robot-client.js", "/robot-host.js", "/css/nav.css", "/css/site.css",
  "/favicon.png", "/img/lockup.png", "/img/app/icon-192.png", "/img/app/icon-512.png", "/manifest.webmanifest",
  "/vendor/blockly/blockly_compressed.js", "/vendor/blockly/blocks_compressed.js",
  "/vendor/blockly/javascript_compressed.js", "/vendor/blockly/msg/en.js",
  "/vendor/blockly/media/sprites.svg",
  "/vendor/js-interpreter/acorn_interpreter.js", "/vendor/qrcode/qrcode.js"
];

// REDIRECTS (from _redirects by scripts/sw-redirects.js; do not edit by hand)
var REDIRECTS = [
  ["/2wd","/archive/2wd/2wd"],
  ["/2wd.html","/archive/2wd/2wd"],
  ["/workshop","/archive/2wd/workshop"],
  ["/workshop.html","/archive/2wd/workshop"],
  ["/MazeLab","/archive/2wd/MazeLab"],
  ["/MazeLab.html","/archive/2wd/MazeLab"],
  ["/cheatsheet","/archive/2wd/cheatsheet"],
  ["/cheatsheet.html","/archive/2wd/cheatsheet"],
  ["/setup","/archive/2wd/setup"],
  ["/setup.html","/archive/2wd/setup"],
  ["/lessons/01-robot-or-not","/archive/2wd/lessons/01-robot-or-not"],
  ["/lessons/01-robot-or-not.html","/archive/2wd/lessons/01-robot-or-not"],
  ["/lessons/02-driving-and-the-remote","/archive/2wd/lessons/02-driving-and-the-remote"],
  ["/lessons/02-driving-and-the-remote.html","/archive/2wd/lessons/02-driving-and-the-remote"],
  ["/lessons/03-sensors","/archive/2wd/lessons/03-sensors"],
  ["/lessons/03-sensors.html","/archive/2wd/lessons/03-sensors"],
  ["/lessons/04-calibration","/archive/2wd/lessons/04-calibration"],
  ["/lessons/04-calibration.html","/archive/2wd/lessons/04-calibration"],
  ["/lessons/05-first-program","/archive/2wd/lessons/05-first-program"],
  ["/lessons/05-first-program.html","/archive/2wd/lessons/05-first-program"],
  ["/lessons/06-loops","/archive/2wd/lessons/06-loops"],
  ["/lessons/06-loops.html","/archive/2wd/lessons/06-loops"],
  ["/lessons/07-if-sensor","/archive/2wd/lessons/07-if-sensor"],
  ["/lessons/07-if-sensor.html","/archive/2wd/lessons/07-if-sensor"],
  ["/lessons/08-line-following","/archive/2wd/lessons/08-line-following"],
  ["/lessons/08-line-following.html","/archive/2wd/lessons/08-line-following"],
  ["/lessons/09-avoid-and-seek","/archive/2wd/lessons/09-avoid-and-seek"],
  ["/lessons/09-avoid-and-seek.html","/archive/2wd/lessons/09-avoid-and-seek"],
  ["/lessons/10-maze-race","/archive/2wd/lessons/10-maze-race"],
  ["/lessons/10-maze-race.html","/archive/2wd/lessons/10-maze-race"],
  ["/lessons/11-speed-and-traction","/archive/2wd/lessons/11-speed-and-traction"],
  ["/lessons/11-speed-and-traction.html","/archive/2wd/lessons/11-speed-and-traction"],
  ["/lessons/12-when-sensors-lie","/archive/2wd/lessons/12-when-sensors-lie"],
  ["/lessons/12-when-sensors-lie.html","/archive/2wd/lessons/12-when-sensors-lie"],
  ["/lessons/13-two-robots-one-room","/archive/2wd/lessons/13-two-robots-one-room"],
  ["/lessons/13-two-robots-one-room.html","/archive/2wd/lessons/13-two-robots-one-room"],
  ["/lessons/14-design-your-own-behaviour","/archive/2wd/lessons/14-design-your-own-behaviour"],
  ["/lessons/14-design-your-own-behaviour.html","/archive/2wd/lessons/14-design-your-own-behaviour"],
  ["/lessons/15-show-and-tell","/archive/2wd/lessons/15-show-and-tell"],
  ["/lessons/15-show-and-tell.html","/archive/2wd/lessons/15-show-and-tell"],
  ["/robot_kernel.ino","/archive/robot_kernel-0.1.13.ino"],
  ["/mecanum/lessons/01-robot-or-not","/lessons/robot-or-not"],
  ["/mecanum/lessons/01-robot-or-not/","/lessons/robot-or-not"],
  ["/mecanum/lessons/01-robot-or-not.html","/lessons/robot-or-not"],
  ["/mecanum/lessons/02-sensing","/lessons/sensing"],
  ["/mecanum/lessons/02-sensing/","/lessons/sensing"],
  ["/mecanum/lessons/02-sensing.html","/lessons/sensing"],
  ["/mecanum/lessons/03-open-and-closed-loop","/lessons/open-and-closed-loop"],
  ["/mecanum/lessons/03-open-and-closed-loop/","/lessons/open-and-closed-loop"],
  ["/mecanum/lessons/03-open-and-closed-loop.html","/lessons/open-and-closed-loop"],
  ["/mecanum/lessons/04-calibration","/lessons/calibration"],
  ["/mecanum/lessons/04-calibration/","/lessons/calibration"],
  ["/mecanum/lessons/04-calibration.html","/lessons/calibration"],
  ["/mecanum/lessons/05-moving-in-new-ways","/lessons/moving-in-new-ways"],
  ["/mecanum/lessons/05-moving-in-new-ways/","/lessons/moving-in-new-ways"],
  ["/mecanum/lessons/05-moving-in-new-ways.html","/lessons/moving-in-new-ways"],
  ["/mecanum/lessons/06-feedback-tuning","/lessons/feedback-tuning"],
  ["/mecanum/lessons/06-feedback-tuning/","/lessons/feedback-tuning"],
  ["/mecanum/lessons/06-feedback-tuning.html","/lessons/feedback-tuning"],
  ["/mecanum/lessons/07-buses-and-addresses","/lessons/buses-and-addresses"],
  ["/mecanum/lessons/07-buses-and-addresses/","/lessons/buses-and-addresses"],
  ["/mecanum/lessons/07-buses-and-addresses.html","/lessons/buses-and-addresses"],
  ["/mecanum/lessons/08-failing-safely","/lessons/failing-safely"],
  ["/mecanum/lessons/08-failing-safely/","/lessons/failing-safely"],
  ["/mecanum/lessons/08-failing-safely.html","/lessons/failing-safely"],
  ["/mecanum/lessons/09-robots-go-wrong","/lessons/robots-go-wrong"],
  ["/mecanum/lessons/09-robots-go-wrong/","/lessons/robots-go-wrong"],
  ["/mecanum/lessons/09-robots-go-wrong.html","/lessons/robots-go-wrong"],
  ["/mecanum/lessons/10-trade-offs","/lessons/trade-offs"],
  ["/mecanum/lessons/10-trade-offs/","/lessons/trade-offs"],
  ["/mecanum/lessons/10-trade-offs.html","/lessons/trade-offs"],
  ["/mecanum","/app"],
  ["/mecanum/","/app"],
  ["/mecanum/index","/app"],
  ["/mecanum/index/","/app"],
  ["/mecanum/index.html","/app"],
  ["/mecanum/lessons/","/lessons/"],
  ["/mecanum/lessons/index","/lessons/"],
  ["/mecanum/lessons/index/","/lessons/"],
  ["/mecanum/blockly-debug","/blockly-debug"],
  ["/mecanum/blockly-debug/","/blockly-debug"],
  ["/mecanum/blockly-debug.html","/blockly-debug"],
  ["/mecanum/blockly-guide","/blockly-guide"],
  ["/mecanum/blockly-guide/","/blockly-guide"],
  ["/mecanum/blockly-guide.html","/blockly-guide"],
  ["/mecanum/blockly-subroutines","/blockly-subroutines"],
  ["/mecanum/blockly-subroutines/","/blockly-subroutines"],
  ["/mecanum/blockly-subroutines.html","/blockly-subroutines"],
  ["/mecanum/blockly-tips","/blockly-tips"],
  ["/mecanum/blockly-tips/","/blockly-tips"],
  ["/mecanum/blockly-tips.html","/blockly-tips"],
  ["/mecanum/blocks","/blocks"],
  ["/mecanum/blocks/","/blocks"],
  ["/mecanum/blocks.html","/blocks"],
  ["/mecanum/bluetooth-build","/bluetooth-build"],
  ["/mecanum/bluetooth-build/","/bluetooth-build"],
  ["/mecanum/bluetooth-build.html","/bluetooth-build"],
  ["/mecanum/bluetooth","/bluetooth"],
  ["/mecanum/bluetooth/","/bluetooth"],
  ["/mecanum/bluetooth.html","/bluetooth"],
  ["/mecanum/calibration","/calibration"],
  ["/mecanum/calibration/","/calibration"],
  ["/mecanum/calibration.html","/calibration"],
  ["/mecanum/challenges","/challenges"],
  ["/mecanum/challenges/","/challenges"],
  ["/mecanum/challenges.html","/challenges"],
  ["/mecanum/holonomic","/holonomic"],
  ["/mecanum/holonomic/","/holonomic"],
  ["/mecanum/holonomic.html","/holonomic"],
  ["/mecanum/ir","/ir"],
  ["/mecanum/ir/","/ir"],
  ["/mecanum/ir.html","/ir"],
  ["/mecanum/lessons/buses-and-addresses","/lessons/buses-and-addresses"],
  ["/mecanum/lessons/buses-and-addresses/","/lessons/buses-and-addresses"],
  ["/mecanum/lessons/buses-and-addresses.html","/lessons/buses-and-addresses"],
  ["/mecanum/lessons/calibration","/lessons/calibration"],
  ["/mecanum/lessons/calibration/","/lessons/calibration"],
  ["/mecanum/lessons/calibration.html","/lessons/calibration"],
  ["/mecanum/lessons/failing-safely","/lessons/failing-safely"],
  ["/mecanum/lessons/failing-safely/","/lessons/failing-safely"],
  ["/mecanum/lessons/failing-safely.html","/lessons/failing-safely"],
  ["/mecanum/lessons/feedback-tuning","/lessons/feedback-tuning"],
  ["/mecanum/lessons/feedback-tuning/","/lessons/feedback-tuning"],
  ["/mecanum/lessons/feedback-tuning.html","/lessons/feedback-tuning"],
  ["/mecanum/lessons","/lessons/"],
  ["/mecanum/lessons/index.html","/lessons/"],
  ["/mecanum/lessons/moving-in-new-ways","/lessons/moving-in-new-ways"],
  ["/mecanum/lessons/moving-in-new-ways/","/lessons/moving-in-new-ways"],
  ["/mecanum/lessons/moving-in-new-ways.html","/lessons/moving-in-new-ways"],
  ["/mecanum/lessons/open-and-closed-loop","/lessons/open-and-closed-loop"],
  ["/mecanum/lessons/open-and-closed-loop/","/lessons/open-and-closed-loop"],
  ["/mecanum/lessons/open-and-closed-loop.html","/lessons/open-and-closed-loop"],
  ["/mecanum/lessons/robot-or-not","/lessons/robot-or-not"],
  ["/mecanum/lessons/robot-or-not/","/lessons/robot-or-not"],
  ["/mecanum/lessons/robot-or-not.html","/lessons/robot-or-not"],
  ["/mecanum/lessons/robots-go-wrong","/lessons/robots-go-wrong"],
  ["/mecanum/lessons/robots-go-wrong/","/lessons/robots-go-wrong"],
  ["/mecanum/lessons/robots-go-wrong.html","/lessons/robots-go-wrong"],
  ["/mecanum/lessons/sensing","/lessons/sensing"],
  ["/mecanum/lessons/sensing/","/lessons/sensing"],
  ["/mecanum/lessons/sensing.html","/lessons/sensing"],
  ["/mecanum/lessons/trade-offs","/lessons/trade-offs"],
  ["/mecanum/lessons/trade-offs/","/lessons/trade-offs"],
  ["/mecanum/lessons/trade-offs.html","/lessons/trade-offs"],
  ["/mecanum/light-build","/light-build"],
  ["/mecanum/light-build/","/light-build"],
  ["/mecanum/light-build.html","/light-build"],
  ["/mecanum/blockly-tour","/blockly-tour"],
  ["/mecanum/blockly-tour/","/blockly-tour"],
  ["/mecanum/blockly-tour.html","/blockly-tour"],
  ["/mecanum/light","/light"],
  ["/mecanum/light/","/light"],
  ["/mecanum/light.html","/light"],
  ["/mecanum/remote-guide","/remote-guide"],
  ["/mecanum/remote-guide/","/remote-guide"],
  ["/mecanum/remote-guide.html","/remote-guide"],
  ["/mecanum/rename","/rename"],
  ["/mecanum/rename/","/rename"],
  ["/mecanum/rename.html","/rename"],
  ["/mecanum/robot-client.js","/robot-client.js"],
  ["/mecanum/robot-host.js","/robot-host.js"],
  ["/mecanum/robot","/robot"],
  ["/mecanum/robot/","/robot"],
  ["/mecanum/robot.html","/robot"],
  ["/mecanum/sonar-build","/sonar-build"],
  ["/mecanum/sonar-build/","/sonar-build"],
  ["/mecanum/sonar-build.html","/sonar-build"],
  ["/mecanum/square-if","/square-if"],
  ["/mecanum/square-if/","/square-if"],
  ["/mecanum/square-if.html","/square-if"],
  ["/mecanum/square","/square"],
  ["/mecanum/square/","/square"],
  ["/mecanum/square.html","/square"],
  ["/mecanum/sticks","/sticks"],
  ["/mecanum/sticks/","/sticks"],
  ["/mecanum/sticks.html","/sticks"],
  ["/mecanum/tune","/tune"],
  ["/mecanum/tune/","/tune"],
  ["/mecanum/tune.html","/tune"],
  ["/mecanum/versions.json","/versions.json"],
  ["/mecanum/wiring","/wiring"],
  ["/mecanum/wiring/","/wiring"],
  ["/mecanum/wiring.html","/wiring"],
  ["/robot_kernel/*","/archive/2wd/robot_kernel/:splat"],
  ["/flyers/*","/archive/flyers/:splat"],
  ["/parts/*","/guide/#ref-parts"],
  ["/ir/*","/archive/ir/:splat"],
  ["/mecanum/hardware/*","/hardware/:splat"],
  ["/mecanum/vendor/*","/vendor/:splat"],
  ["/mecanum/*","/:splat"]
];
// END REDIRECTS

// Where _redirects sends this path, as Cloudflare reads it: the exact rules before the first
// * rule first, then the rest in order (* matches the rest of the path, :splat puts it back).
function redirectFor(pathname) {
  var firstStar = REDIRECTS.findIndex(function (rule) { return rule[0].indexOf("*") >= 0; });
  var exact = firstStar < 0 ? REDIRECTS : REDIRECTS.slice(0, firstStar);
  var rest = firstStar < 0 ? [] : REDIRECTS.slice(firstStar);
  var rules = exact.concat(rest);
  for (var index = 0; index < rules.length; index++) {
    var from = rules[index][0], to = rules[index][1];
    if (from.indexOf("*") < 0) { if (from === pathname) { return to; } continue; }
    var prefix = from.slice(0, from.indexOf("*"));
    if (pathname.indexOf(prefix) === 0) { return to.replace(":splat", pathname.slice(prefix.length)); }
  }
  return null;
}

function neverKept(url) {
  return url.origin !== self.location.origin || url.pathname.indexOf("/api/") === 0 || url.pathname.indexOf("/survey") === 0 || url.pathname === "/sw.js";
}

// A copy worth keeping: a plain 200 (a redirected answer cannot stand in for a page).
function keepable(response) { return response && response.ok && !response.redirected && response.type === "basic"; }

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(VERSION).then(function (cache) {
    // one at a time and forgiving: one missing file must not stop the rest
    return Promise.all(PRECACHE.map(function (address) {
      return fetch(address, { cache: "no-store" }).then(function (response) {
        if (keepable(response)) { return cache.put(address, response); }
      }).catch(function () { /* offline while installing: kept when next seen */ });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (name) { return name !== VERSION; }).map(function (name) { return caches.delete(name); }));
  }).then(function () { return self.clients.claim(); }));
});

function keep(request, response) {
  if (!keepable(response)) { return; }
  var copy = response.clone();
  caches.open(VERSION).then(function (cache) { cache.put(request, copy); });
}

// the kept copy of a page: as asked, or without its ?query (/blocks?map=maze is /blocks)
function keptPage(request) {
  return caches.match(request).then(function (found) {
    return found || caches.match(new URL(request.url).pathname);
  });
}

function pageFromNetworkOrKept(request) {
  return new Promise(function (resolve) {
    var settled = false;
    function useKept() {
      if (settled) { return; }
      keptPage(request).then(function (found) {
        if (settled) { return; }
        if (found) { settled = true; resolve(found); return; }
        var url = new URL(request.url);
        var moved = redirectFor(url.pathname);   // an old address whose page is kept under its new one
        if (moved !== null) { settled = true; resolve(Response.redirect(new URL(moved, url.origin).href + url.search, 302)); }
      });
    }
    var timer = setTimeout(useKept, NETWORK_WAIT_MS);
    fetch(request).then(function (response) {
      clearTimeout(timer);
      keep(request, response);
      if (!settled) { settled = true; resolve(response); }
    }).catch(function () {
      clearTimeout(timer);
      keptPage(request).then(function (found) {
        if (settled) { return; }
        settled = true;
        if (found) { resolve(found); return; }
        var url = new URL(request.url);
        var moved = redirectFor(url.pathname);
        if (moved !== null) { resolve(Response.redirect(new URL(moved, url.origin).href + url.search, 302)); return; }
        if (request.mode !== "navigate") { resolve(Response.error()); return; }
        resolve(new Response("<!DOCTYPE html><meta name=viewport content='width=device-width'><title>Offline</title>" +
          "<p style='font:18px system-ui;padding:24px'>This page has not been opened on this device before, so there is no copy of it here. " +
          "Connect to the internet once and open it, and it will work offline after that.</p>",
          { status: 503, headers: { "Content-Type": "text/html" } }));
      });
    });
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") { return; }
  var url = new URL(request.url);
  if (neverKept(url)) { return; }
  event.respondWith(pageFromNetworkOrKept(request));
});
