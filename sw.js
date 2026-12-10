// The site's service worker: the robot pages keep working with no internet.
//
// Installed by robot-client.js and robot-host.js (every robot page and the shell) and by
// index.html. It keeps a copy of every page and file the site served, and of PRECACHE at
// once, so Sticks, Blockly, Tune and the shell open with no internet once they have been
// opened (or installed as an app: manifest.webmanifest) on that phone.
//
// Every page and file: the network first, so a phone online always gets today's page and the
//   scripts that go with it; the kept copy when the network fails or takes longer than
//   NETWORK_WAIT_MS (a Wi-Fi with no internet can hang a request a long time).
// Never kept: /api/* (soccer must be live) and /survey*.
//
// Change VERSION when PRECACHE changes; old copies are deleted when the new worker starts.

var VERSION = "mlk-2026-12-10a";
var NETWORK_WAIT_MS = 3000;
var PRECACHE = [
  "/", "/robot", "/sticks", "/blocks", "/tune", "/ir", "/bluetooth",
  "/robot-client.js", "/robot-host.js", "/css/nav.css", "/css/site.css",
  "/favicon.png", "/img/lockup.png", "/img/app/icon-192.png", "/img/app/icon-512.png", "/manifest.webmanifest",
  "/vendor/blockly/blockly_compressed.js", "/vendor/blockly/blocks_compressed.js",
  "/vendor/blockly/javascript_compressed.js", "/vendor/blockly/msg/en.js",
  "/vendor/blockly/media/sprites.png", "/vendor/blockly/media/sprites.svg",
  "/vendor/js-interpreter/acorn_interpreter.js", "/vendor/qrcode/qrcode.js"
];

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
        if (found) { settled = true; resolve(found); }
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
