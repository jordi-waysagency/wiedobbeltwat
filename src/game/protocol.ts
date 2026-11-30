// Berichten tussen client en Durable Object (JSON over WebSocket).
import type { PlayerAction } from "./engine";
import type { PublicState } from "./projection";

export type ClientMessage =
  | { t: "hello"; role: "tv" }
  | { t: "hello"; role: "player"; playerId: string; token: string }
  | { t: "join"; name: string }
  | { t: "act"; action: PlayerAction; /** optioneel: om een fout aan een tik te koppelen */ rid?: number };

export type ServerMessage =
  | { t: "state"; state: PublicState }
  /** Alleen naar de verbinding die net meedeed. Bewaar in localStorage per kamercode. */
  | { t: "welcome"; playerId: string; token: string }
  | { t: "error"; message: string; rid?: number }
  /** Token klopt niet (meer): telefoon moet opnieuw meedoen. */
  | { t: "unknownPlayer" }
  /** Deze kamer bestaat niet (geen tv heeft hem aangemaakt). */
  | { t: "noRoom" };

const PLAYER_ACTION_TYPES = new Set<PlayerAction["type"]>([
  "roll",
  "playJoker",
  "resolveOffer",
  "opdrachtDone",
  "keur",
  "chooseOpponent",
  "chooseReward",
  "game",
  "updateProfile",
  "removePhoto",
  "setSettings",
  "setOrder",
  "setStarter",
  "startGame",
  "continue",
  "undo",
  "adjustPile",
  "skip",
  "rollFor",
  "removePlayer",
  "transferHost",
]);

/** Parse en valideer een binnenkomend bericht. Systeemacties (tick, addPlayer, presence) komen er nooit door. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== "string" || raw.length > 10_000) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  if (o.t === "hello") {
    if (o.role === "tv") return { t: "hello", role: "tv" };
    if (o.role === "player" && typeof o.playerId === "string" && typeof o.token === "string")
      return { t: "hello", role: "player", playerId: o.playerId, token: o.token };
    return null;
  }
  if (o.t === "join" && typeof o.name === "string") {
    return { t: "join", name: o.name };
  }
  if (o.t === "act" && o.action && typeof o.action === "object") {
    const action = o.action as Record<string, unknown>;
    if (typeof action.type !== "string" || !PLAYER_ACTION_TYPES.has(action.type as PlayerAction["type"])) return null;
    // `by` wordt door de server ingevuld; een meegestuurde `by` negeren we.
    const { by: _ignored, ...rest } = action;
    void _ignored;
    return { t: "act", action: rest as unknown as PlayerAction, rid: typeof o.rid === "number" ? o.rid : undefined };
  }
  return null;
}
