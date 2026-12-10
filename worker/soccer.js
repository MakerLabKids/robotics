// Robot soccer: one game for the class, run by a referee. Plain logic with no
// storage of its own: the Cloudflare Worker keeps the state in a Durable Object
// (worker/index.js), scripts/serve.js keeps it in memory for local testing.
//
// Players (the Sticks page, Robot soccer) ask GET /api/soccer?id=<id>&name=<name>
// about twice a second; that is also how the referee sees who has joined.
// The referee sends POST /api/soccer { code, action, seconds } with the
// referee code. Phases: setup (time can be set) -> running <-> paused -> over;
// reset goes back to setup with the same time.
//
// Fair starts and stops: every robot must start and stop at the same moment, though each
// phone only asks twice a second. So Start (and Resume) sets the start START_LEAD_MS ahead
// (the phones count down 3, 2, 1) and Pause and Stop take effect STOP_LEAD_MS after the
// referee presses them; each answer carries the server's clock (serverNow), the start
// (startsAt) and a coming pause or stop (pendingPhase, pendingAt), and every phone works
// out the moment on the server's clock (its clock offset from the quickest answers).
// Until the start, phase reads "starting" (a phone that does not know it stays locked).

export const REFEREE_CODE = "supersecret";
export const PLAYER_GONE_MS = 15000;      // not heard from for this long: off the list
export const START_LEAD_MS = 3000;
export const STOP_LEAD_MS = 1000;
const MAX_SECONDS = 60 * 60;

// running: remainingMs is what is left at markAt (the start, which may be still to come)
export function newGame() {
  return { phase: "setup", durationMs: 180000, remainingMs: 180000, markAt: 0, pending: null, players: {} };
}

// What is left at the time now (the clock only runs in "running", from markAt).
function remainingNow(game, now) {
  if (game.phase !== "running") { return game.remainingMs; }
  return Math.max(0, game.remainingMs - Math.max(0, now - game.markAt));
}

// A pause or stop whose moment has come, or time up: the phase changes.
function settle(game, now) {
  if (game.phase !== "running") { game.pending = null; return; }
  const endsAt = game.markAt + game.remainingMs;
  if (game.pending && game.pending.at < endsAt && now >= game.pending.at) {
    game.remainingMs = remainingNow(game, game.pending.at);
    game.phase = game.pending.phase;
    game.pending = null;
  } else if (now >= endsAt) {
    game.remainingMs = 0;
    game.phase = "over";
    game.pending = null;
  }
}

function publicView(game, now, forReferee) {
  const players = Object.keys(game.players)
    .map((id) => ({ id, name: game.players[id].name, seenMsAgo: now - game.players[id].seenAt, joinedAt: game.players[id].joinedAt }))
    .filter((player) => player.seenMsAgo < PLAYER_GONE_MS)
    .sort((a, b) => a.joinedAt - b.joinedAt);
  const starting = game.phase === "running" && now < game.markAt;
  const view = { phase: starting ? "starting" : game.phase, durationMs: game.durationMs, remainingMs: remainingNow(game, now), serverNow: now, playerCount: players.length };
  if (game.phase === "running") {
    view.startsAt = game.markAt;
    view.remainingAtStartMs = game.remainingMs;
    if (game.pending) { view.pendingPhase = game.pending.phase; view.pendingAt = game.pending.at; }
  }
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
    if (game.phase === "running") { return { status: 409, body: { error: "Pause the game first (wait a second after Pause)." }, changed: false }; }
    const seconds = Math.round(Number(body.seconds));
    if (!(seconds >= 5 && seconds <= MAX_SECONDS)) { return { status: 400, body: { error: "The time is from 5 seconds to 60 minutes." }, changed: false }; }
    game.durationMs = seconds * 1000;
    game.remainingMs = seconds * 1000;
    if (game.phase === "over") { game.phase = "setup"; }
  } else if (action === "start") {
    if (game.phase === "setup" || game.phase === "paused") { game.phase = "running"; game.markAt = now + START_LEAD_MS; game.pending = null; }
    else if (game.phase === "over") { return { status: 409, body: { error: "The game is over: Reset first." }, changed: false }; }
  } else if (action === "pause") {
    if (game.phase === "running" && !game.pending) { game.pending = { phase: "paused", at: now + STOP_LEAD_MS }; }
  } else if (action === "stop") {
    if (game.phase === "running") { game.pending = { phase: "over", at: now + STOP_LEAD_MS }; }
    else { game.phase = "over"; }
  } else if (action === "reset") {
    game.phase = "setup";
    game.pending = null;
    game.remainingMs = game.durationMs;
  } else if (action === "clear") {
    game.players = {};
  } else {
    return { status: 400, body: { error: "Unknown action." }, changed: false };
  }
  return { status: 200, body: publicView(game, now, true), changed: true };
}
