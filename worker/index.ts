import { getServerByName, routePartykitRequest } from "partyserver";
import { cryptoRng, generateCode, normalizeCode } from "../src/game";
import { PHOTO } from "../src/game/photos";

export { Room } from "./room";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // "Nieuw spel" op de tv: vrije, schone code uitdelen.
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const rng = cryptoRng();
      for (let i = 0; i < 20; i++) {
        const code = generateCode(rng);
        const stub = await getServerByName(env.Room, code);
        if (await stub.claim()) return Response.json({ code });
      }
      return Response.json({ error: "Geen vrije code gevonden, probeer opnieuw." }, { status: 503 });
    }

    // Selfies: PUT (alleen eigen speler, token in Authorization: Bearer …) en GET /foto/<CODE>/<spelerId>?v=<versie>
    const foto = url.pathname.match(/^\/foto\/([A-Za-z]{4})\/([a-z0-9]{1,32})$/);
    if (foto) {
      const code = normalizeCode(foto[1]);
      if (!code) return new Response("Onbekende code", { status: 404 });
      const stub = await getServerByName(env.Room, code);
      const playerId = foto[2];
      if (request.method === "PUT" || request.method === "POST") {
        const len = Number(request.headers.get("content-length") ?? "0");
        if (len > PHOTO.maxBytes) {
          await request.body?.cancel(); // body niet inlezen, wel netjes afsluiten
          return Response.json({ error: "Foto te groot (max 60 kB)." }, { status: 413 });
        }
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
        const res = await stub.putPhoto(playerId, token, request.headers.get("content-type"), await request.arrayBuffer());
        return Response.json(res, { status: res.status });
      }
      if (request.method === "GET") {
        const p = await stub.getPhoto(playerId);
        if (!p) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
        const v = Number(url.searchParams.get("v"));
        return new Response(p.bytes, {
          headers: {
            "content-type": PHOTO.contentType,
            // Versie in de URL klopt → mag lang in de cache; anders niet (oude/geen versie).
            "cache-control": v === p.version ? "private, max-age=86400, immutable" : "no-store",
            "x-content-type-options": "nosniff",
          },
        });
      }
      return new Response(null, { status: 405 });
    }

    // WebSockets: /parties/room/<CODE>
    const res = await routePartykitRequest(request, env, {
      onBeforeConnect: (_req, lobby) => {
        if (normalizeCode(lobby.name) !== lobby.name) return new Response("Onbekende code", { status: 404 });
      },
    });
    if (res) return res;

    return new Response("Niet gevonden", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
