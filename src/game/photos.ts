// Selfies als avatar (CLAUDE.md "Selfie als avatar").
// De JPEG staat alleen in de SQLite van de kamer-DO; de state kent alleen een versienummer.
// Deze module is puur (geen Workers-API's), zodat upload-regels en opruimen zonder netwerk te testen zijn.

import { nextDeadline, verifyPlayer, type Action } from "./engine";
import type { GameState, PlayerId } from "./types";

export const PHOTO = {
  maxBytes: 60_000,
  contentType: "image/jpeg",
  /** Kamerdata en foto's verdwijnen 24 uur na het einde (of na 24 uur zonder menselijke actie). */
  retentionMs: 24 * 60 * 60 * 1000,
} as const;

export interface StoredPhoto {
  version: number;
  bytes: Uint8Array;
}

/** Opslag-abstractie: in de DO is dit SQLite, in tests een Map. */
export interface PhotoStore {
  put(playerId: PlayerId, version: number, bytes: Uint8Array): void;
  get(playerId: PlayerId): StoredPhoto | null;
  delete(playerId: PlayerId): void;
  ids(): PlayerId[];
  clear(): void;
}

export class MemoryPhotoStore implements PhotoStore {
  private m = new Map<PlayerId, StoredPhoto>();
  put(id: PlayerId, version: number, bytes: Uint8Array) {
    this.m.set(id, { version, bytes: bytes.slice() });
  }
  get(id: PlayerId) {
    return this.m.get(id) ?? null;
  }
  delete(id: PlayerId) {
    this.m.delete(id);
  }
  ids() {
    return [...this.m.keys()];
  }
  clear() {
    this.m.clear();
  }
}

/** JPEG begint altijd met FF D8 FF. */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export interface UploadInput {
  playerId: PlayerId;
  token: string | null;
  contentType: string | null;
  bytes: Uint8Array;
}

export type UploadResult =
  | { ok: true; version: number; action: Action }
  | { ok: false; status: 401 | 404 | 413 | 415; error: string };

/**
 * Controleert een upload en slaat hem op. Alleen de speler zelf (met zijn geheime token) mag
 * zijn eigen foto zetten. Geeft de engine-actie terug die de versie in de state zet.
 */
export function uploadPhoto(state: GameState | null, store: PhotoStore, input: UploadInput, now: number): UploadResult {
  if (!state || !state.players[input.playerId]) return { ok: false, status: 404, error: "Onbekende speler." };
  if (state.phase === "end") return { ok: false, status: 404, error: "Dit spel is afgelopen." };
  if (!verifyPlayer(state, input.playerId, input.token)) return { ok: false, status: 401, error: "Alleen je eigen foto." };
  const type = (input.contentType ?? "").split(";")[0].trim().toLowerCase();
  if (type !== PHOTO.contentType || !isJpeg(input.bytes)) return { ok: false, status: 415, error: "Alleen JPEG." };
  if (input.bytes.length > PHOTO.maxBytes) return { ok: false, status: 413, error: "Foto te groot (max 60 kB)." };
  // Versie = tijdstip (ms), strikt oplopend per speler: nooit een oude foto uit de cache na opnieuw uploaden.
  const prev = state.players[input.playerId].photoVersion ?? 0;
  const version = Math.max(now, prev + 1);
  store.put(input.playerId, version, input.bytes);
  return { ok: true, version, action: { type: "setPhoto", playerId: input.playerId, version } };
}

/** Foto voor GET /foto/:code/:id?v=… — alleen als de speler nog bestaat en de foto nog actueel is. */
export function readPhoto(state: GameState | null, store: PhotoStore, playerId: PlayerId): StoredPhoto | null {
  const v = state?.players[playerId]?.photoVersion ?? null;
  if (v === null) return null;
  const p = store.get(playerId);
  return p && p.version === v ? p : null;
}

/** Haalt foto's weg van spelers die weg zijn of hun foto lieten verwijderen. Na elke actie aanroepen. */
export function syncPhotos(state: GameState | null, store: PhotoStore) {
  for (const id of store.ids()) {
    const v = state?.players[id]?.photoVersion ?? null;
    if (v === null || store.get(id)?.version !== v) store.delete(id);
  }
}

/** Wanneer kamerdata + foto's weg moeten: 24 uur na het einde, of 24 uur na de laatste menselijke actie. */
export function purgeAt(state: GameState | null): number | null {
  if (!state) return null;
  return (state.endedAt ?? state.lastActiveAt) + PHOTO.retentionMs;
}

export function shouldPurge(state: GameState | null, now: number): boolean {
  const at = purgeAt(state);
  return at !== null && now >= at;
}

/**
 * Wat het DO-alarm doet. purged=true: alle foto's zijn gewist en de DO moet de rest van de opslag wissen
 * (deleteAll) en zichzelf leeg zetten. purged=false: gewoon een tick van de spelklok.
 */
export function runRetention(state: GameState | null, store: PhotoStore, now: number): { purged: boolean } {
  if (!shouldPurge(state, now)) return { purged: false };
  store.clear();
  return { purged: true };
}

/** Tijdstip waarop het (enige) DO-alarm moet afgaan: eerstvolgende speldeadline of het opruimen. */
export function alarmAt(state: GameState | null): number | null {
  if (!state) return null;
  const c = [nextDeadline(state), purgeAt(state)].filter((x): x is number => x !== null);
  return c.length ? Math.min(...c) : null;
}
