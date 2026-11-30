import type { ContentBank } from "../content";
import type { Rng } from "../rng";
import type { GameId, GameState, Mode, PlayerId } from "../types";
import type { OmschrijfState } from "./omschrijf";
import type { TijdlijnState } from "./tijdlijn";
import type { WieVanOnsState } from "./wievanons";
import type { PakjestorenState } from "./pakjestoren";
import type { PepernotenregenState } from "./pepernotenregen";

export type MinigameState =
  | OmschrijfState
  | TijdlijnState
  | WieVanOnsState
  | PakjestorenState
  | PepernotenregenState;

export interface MgCtx {
  now: number;
  rng: Rng;
  content: ContentBank;
  /** Al gebruikte inhoud deze avond (wordt gemuteerd om herhaling te voorkomen). */
  used: GameState["used"];
}

export interface MgSetup {
  mode: Mode;
  /** De spelers die echt meespelen (2 bij een duel, iedereen bij een groepsspel). */
  players: PlayerId[];
  /** Iedereen aan tafel (bijv. stemmers bij "Wie van ons?"). */
  everyone: PlayerId[];
}

export interface MgResult {
  /** Winnaar(s). Bij een duel precies één, tenzij `tie` gezet is. */
  winners: PlayerId[];
  /** Wie laatste werd (krijgt in een groepsspel een opdracht). Nooit ook winnaar. */
  lastId: PlayerId | null;
  /** Gelijkspel dat door een ander spel beslist moet worden. */
  tie?: "pakjestoren";
}

export interface MinigameDef<S extends { id: GameId; result: MgResult | null }> {
  id: GameId;
  modes: Mode[];
  start(setup: MgSetup, ctx: MgCtx): S;
  /** Muteert de state; geeft een foutmelding terug of null. */
  input(s: S, by: PlayerId, input: unknown, ctx: MgCtx): string | null;
  /** Verwerkt alle deadlines t/m ctx.now. */
  tick(s: S, ctx: MgCtx): void;
  /** Eerstvolgende moment waarop tick() iets doet, of null. */
  deadline(s: S): number | null;
  /** Speler verdwijnt midden in het spel. */
  removePlayer(s: S, id: PlayerId, ctx: MgCtx): void;
  /** Wat een kijker mag zien. viewer null = tv. Nooit geheimen van anderen. */
  view(s: S, viewer: PlayerId | null, content: ContentBank): unknown;
}

/** Klein hulpje om input veilig uit te pakken. */
export function asObj(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? (input as Record<string, unknown>) : {};
}

/** Kies een element uit `pool` dat nog niet in `used` staat; reset `used` als alles op is. */
export function drawFresh(rng: Rng, pool: string[], used: string[], exclude: string[] = []): string {
  let options = pool.filter((id) => !used.includes(id) && !exclude.includes(id));
  if (options.length === 0) {
    used.length = 0;
    options = pool.filter((id) => !exclude.includes(id));
  }
  if (options.length === 0) options = pool.slice();
  const id = options[Math.floor(rng.next() * options.length)];
  used.push(id);
  return id;
}
