// Robot soccer: one game for the class, run by a referee. Plain logic with no
// storage of its own: the Cloudflare Worker keeps the state in a Durable Object
// (worker/index.js), scripts/serve.js keeps it in memory for local testing.
//
// Players (the Sticks page, Robot soccer) ask GET /api/soccer?id=<id>&name=<name>
// about twice a second; that is also how the referee sees who has joined.
// The referee sends POST /api/soccer { code, action, seconds } with the
// referee code. Phases: setup (time can be set) -> running <-> paused -> over;
// reset goes back to setup with the same time.

export const REFEREE_CODE = "supersecret";
export const PLAYER_GONE_MS = 15000;      // not heard from for this long: off the list
const MAX_SECONDS = 60 * 60;

export function newGame() {
  return { phase: "setup", durationMs: 180000, remainingMs: 180000, markAt: 0, players: {} };
}

// What is left right now (the clock only runs in "running").
function remainingNow(game, now) {
  if (game.phase !== "running") { return game.remainingMs; }
  return Math.max(0, game.remainingMs - (now - game.markAt));
}

// Time up: the game is over.
function settle(game, now) {
  if (game.phase === "running" && remainingNow(game, now) <= 0) {
    game.remainingMs = 0;
    game.phase = "over";
  }
}

function publicView(game, now, forReferee) {
  const players = Object.keys(game.players)
    .map((id) => ({ id, name: game.players[id].name, seenMsAgo: now - game.players[id].seenAt, joinedAt: game.players[id].joinedAt }))
    .filter((player) => player.seenMsAgo < PLAYER_GONE_MS)
    .sort((a, b) => a.joinedAt - b.joinedAt);
  const view = { phase: game.phase, durationMs: game.durationMs, remainingMs: remainingNow(game, now), serverNow: now, playerCount: players.length };
  if (forReferee) { view.players = players.map((p) => ({ name: p.name, seenMsAgo: p.seenMsAgo })); }
  return view;
}

function tidyName(text) {
  return String(text || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 24) || "player";
}

// One request. game is changed in place; returns { status, body, changed }.
export function handleSoccer(game, { method, query, body, now }) {
  settle(game, now);
  Object.keys(game.players).forEach((id) => { if (now - game.players[id].seenAt > PLAYER_GONE_MS * 4) { delete game.players[id]; } });
  if (method === "GET") {
    const id = String(query.id || "").slice(0, 40);
    if (id && query.leave) {
      delete game.players[id];
      return { status: 200, body: publicView(game, now, false), changed: true };
    }
    if (id) {
      const known = game.players[id];
      game.players[id] = { name: tidyName(query.name), seenAt: now, joinedAt: known ? known.joinedAt : now };
    }
    return { status: 200, body: publicView(game, now, false), changed: Boolean(id) };
  }
  if (method !== "POST") { return { status: 405, body: { error: "GET or POST" }, changed: false }; }
  if (!body || body.code !== REFEREE_CODE) { return { status: 403, body: { error: "That is not the referee code." }, changed: false }; }
  const action = body.action;
  if (action === "look") { return { status: 200, body: publicView(game, now, true), changed: false }; }
  if (action === "time") {
    if (game.phase === "running") { return { status: 409, body: { error: "Pause the game first." }, changed: false }; }
    const seconds = Math.round(Number(body.seconds));
    if (!(seconds >= 5 && seconds <= MAX_SECONDS)) { return { status: 400, body: { error: "The time is from 5 seconds to 60 minutes." }, changed: false }; }
    game.durationMs = seconds * 1000;
    game.remainingMs = seconds * 1000;
    if (game.phase === "over") { game.phase = "setup"; }
  } else if (action === "start") {
    if (game.phase === "setup" || game.phase === "paused") { game.phase = "running"; game.markAt = now; }
    else if (game.phase === "over") { return { status: 409, body: { error: "The game is over: Reset first." }, changed: false }; }
  } else if (action === "pause") {
    if (game.phase === "running") { game.remainingMs = remainingNow(game, now); game.phase = "paused"; }
  } else if (action === "stop") {
    game.remainingMs = remainingNow(game, now);
    game.phase = "over";
  } else if (action === "reset") {
    game.phase = "setup";
    game.remainingMs = game.durationMs;
  } else if (action === "clear") {
    game.players = {};
  } else {
    return { status: 400, body: { error: "Unknown action." }, changed: false };
  }
  return { status: 200, body: publicView(game, now, true), changed: true };
}
