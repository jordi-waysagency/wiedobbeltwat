// Selfie als avatar: upload-regels, projectie zonder fotodata, verwijderen en opruimen na 24 uur.
import { describe, expect, it } from "vitest";
import { project } from "../src/game";
import { alarmAt, MemoryPhotoStore, PHOTO, purgeAt, readPhoto, runRetention, syncPhotos, uploadPhoto } from "../src/game/photos";
import { startedSim, toRound2 } from "./util";

/** Nep-JPEG: juiste kop (FF D8 FF) + opvulling. */
function jpeg(size = 20_000, fill = 0x42) {
  const b = new Uint8Array(size).fill(fill);
  b[0] = 0xff;
  b[1] = 0xd8;
  b[2] = 0xff;
  return b;
}

function setup() {
  const { sim } = startedSim(4);
  const store = new MemoryPhotoStore();
  const up = (playerId: string, token: string | null, contentType: string | null, bytes: Uint8Array) => {
    const res = uploadPhoto(sim.state, store, { playerId, token, contentType, bytes }, sim.now);
    if (res.ok) sim.dispatch(res.action);
    syncPhotos(sim.state, store);
    return res;
  };
  return { sim, store, up, token: (id: string) => sim.state.players[id].token };
}

describe("foto-upload", () => {
  it("eigen speler met eigen token: opgeslagen, versie in de state", () => {
    const { sim, store, up, token } = setup();
    const res = up("p2", token("p2"), "image/jpeg", jpeg());
    expect(res.ok).toBe(true);
    expect(sim.state.players.p2.photoVersion).toBe(res.ok ? res.version : -1);
    expect(readPhoto(sim.state, store, "p2")?.bytes.length).toBe(20_000);
  });
  it("upload door een andere speler (of zonder/fout token) wordt geweigerd", () => {
    const { sim, store, up, token } = setup();
    expect(up("p2", token("p3"), "image/jpeg", jpeg())).toMatchObject({ ok: false, status: 401 });
    expect(up("p2", null, "image/jpeg", jpeg())).toMatchObject({ ok: false, status: 401 });
    expect(up("p2", "verzonnen-token-1234567890", "image/jpeg", jpeg())).toMatchObject({ ok: false, status: 401 });
    expect(up("p99", token("p2"), "image/jpeg", jpeg())).toMatchObject({ ok: false, status: 404 });
    expect(store.ids()).toEqual([]);
    expect(sim.state.players.p2.photoVersion).toBeNull();
  });
  it("te groot of verkeerd type wordt geweigerd", () => {
    const { store, up, token } = setup();
    expect(up("p2", token("p2"), "image/jpeg", jpeg(PHOTO.maxBytes + 1))).toMatchObject({ ok: false, status: 413 });
    expect(up("p2", token("p2"), "image/png", jpeg())).toMatchObject({ ok: false, status: 415 });
    expect(up("p2", token("p2"), null, jpeg())).toMatchObject({ ok: false, status: 415 });
    // Juiste header, maar de inhoud is geen JPEG.
    expect(up("p2", token("p2"), "image/jpeg", new Uint8Array(1000).fill(0x89))).toMatchObject({ ok: false, status: 415 });
    expect(up("p2", token("p2"), "image/jpeg", jpeg(PHOTO.maxBytes))).toMatchObject({ ok: true });
    expect(store.ids()).toEqual(["p2"]);
  });
  it("opnieuw uploaden geeft een hogere versie (geen oude foto uit de cache)", () => {
    const { sim, up, token } = setup();
    const a = up("p2", token("p2"), "image/jpeg", jpeg());
    const b = up("p2", token("p2"), "image/jpeg", jpeg(1000, 0x11));
    expect(a.ok && b.ok && b.version > a.version).toBe(true);
    void sim;
  });
});

describe("foto en projectie", () => {
  it("de projectie bevat nooit fotodata, alleen de versie", () => {
    const { sim, store, up, token } = setup();
    up("p2", token("p2"), "image/jpeg", jpeg(30_000, 0x5a));
    const bytes = store.get("p2")!.bytes;
    const b64 = Buffer.from(bytes).toString("base64").slice(0, 40);
    for (const v of [{ kind: "tv" } as const, ...sim.state.order.map((id) => ({ kind: "player" as const, id }))]) {
      const view = project(sim.state, v);
      const json = JSON.stringify(view);
      expect(json).not.toContain(b64);
      expect(json.length).toBeLessThan(15_000); // state-berichten blijven klein
      expect(view.players.find((p) => p.id === "p2")?.photoVersion).toBe(sim.state.players.p2.photoVersion);
      expect(view.players.find((p) => p.id === "p3")?.photoVersion).toBeNull(); // monogram
    }
    // Ook in de volledige server-state staat geen foto (die zit alleen in de DO-SQLite).
    expect(JSON.stringify(sim.state)).not.toContain(b64);
  });
});

describe("foto verwijderen", () => {
  it("de spelleider kan een foto weghalen → monogram, blob weg; een gewone speler niet bij een ander", () => {
    const { sim, store, up, token } = setup();
    up("p2", token("p2"), "image/jpeg", jpeg());
    expect(sim.act("p3", { type: "removePhoto", playerId: "p2" })).toMatch(/spelleider/);
    expect(sim.act(sim.host(), { type: "removePhoto", playerId: "p2" })).toBeNull();
    syncPhotos(sim.state, store);
    expect(sim.state.players.p2.photoVersion).toBeNull();
    expect(store.ids()).toEqual([]);
    expect(readPhoto(sim.state, store, "p2")).toBeNull();
  });
  it("een speler kan zijn eigen foto weghalen; een vertrokken speler verliest zijn foto", () => {
    const { sim, store, up, token } = setup();
    up("p2", token("p2"), "image/jpeg", jpeg());
    up("p3", token("p3"), "image/jpeg", jpeg());
    expect(sim.act("p2", { type: "removePhoto", playerId: "p2" })).toBeNull();
    sim.act(sim.host(), { type: "removePlayer", playerId: "p3" });
    syncPhotos(sim.state, store);
    expect(store.ids()).toEqual([]);
  });
});

describe("opruimen", () => {
  it("24 uur na het einde: kamerdata en foto's weg", () => {
    const { sim, store, up, token } = setup();
    up("p2", token("p2"), "image/jpeg", jpeg());
    toRound2(sim);
    sim.advance(60 * 60_000); // wekker gaat → einde
    expect(sim.state.phase).toBe("end");
    const end = sim.state.endedAt!;
    expect(purgeAt(sim.state)).toBe(end + PHOTO.retentionMs);
    // Het DO-alarm staat na het einde precies op het opruimmoment (geen speldeadlines meer).
    expect(alarmAt(sim.state)).toBe(end + PHOTO.retentionMs);
    // Na afloop: upload niet meer mogelijk.
    expect(uploadPhoto(sim.state, store, { playerId: "p2", token: token("p2"), contentType: "image/jpeg", bytes: jpeg() }, sim.now)).toMatchObject({ ok: false });
    // Eén ms te vroeg: niets weg, gewoon een tick.
    expect(runRetention(sim.state, store, end + PHOTO.retentionMs - 1)).toEqual({ purged: false });
    expect(store.ids()).toEqual(["p2"]);
    // Op het moment zelf: foto's weg, DO wist daarna de rest (deleteAll).
    expect(runRetention(sim.state, store, end + PHOTO.retentionMs)).toEqual({ purged: true });
    expect(store.ids()).toEqual([]);
    expect(readPhoto(sim.state, store, "p2")).toBeNull();
  });
  it("verlaten kamer (geen einde): 24 uur na de laatste menselijke actie, ticks tellen niet", () => {
    const { sim } = startedSim(4);
    const last = sim.state.lastActiveAt;
    // Tijdens het spel gaat het alarm eerst af voor de spelklok (wachttijd 20 s), niet voor het opruimen.
    expect(alarmAt(sim.state)!).toBeLessThan(purgeAt(sim.state)!);
    sim.advance(3 * 60_000); // alleen klok-ticks
    expect(sim.state.lastActiveAt).toBe(last);
    expect(purgeAt(sim.state)).toBe(last + PHOTO.retentionMs);
    sim.act(sim.state.up!, { type: "roll" });
    expect(purgeAt(sim.state)).toBe(sim.now + PHOTO.retentionMs);
  });
});
