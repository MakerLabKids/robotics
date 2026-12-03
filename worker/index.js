// The robotics site's Worker: the static files as before (the ASSETS binding),
// plus /api/soccer, the robot soccer game (worker/soccer.js), whose state lives
// in one Durable Object so every phone sees the same game.
import { DurableObject } from "cloudflare:workers";
import { newGame, handleSoccer } from "./soccer.js";

export class SoccerGame extends DurableObject {
  async fetch(request) {
    if (!this.game) { this.game = (await this.ctx.storage.get("game")) || newGame(); }
    const url = new URL(request.url);
    let body = null;
    if (request.method === "POST") { try { body = await request.json(); } catch (error) { body = null; } }
    const result = handleSoccer(this.game, { method: request.method, query: Object.fromEntries(url.searchParams), body, now: Date.now() });
    if (result.changed) { await this.ctx.storage.put("game", this.game); }
    return Response.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/soccer") {
      return env.SOCCER.get(env.SOCCER.idFromName("class")).fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};
