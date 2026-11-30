// Kern-types van het spel. De volledige GameState leeft alleen op de server (Durable Object).
// Clients krijgen uitsluitend wat projection.ts eruit kiest (whitelist).

import type { MinigameState } from "./minigames/types";

export type PlayerId = string;
export type Layout = "tafel" | "tv";
export type Round2Minutes = 10 | 20 | 30;
export type GameId = "omschrijf" | "tijdlijn" | "wievanons" | "pakjestoren" | "pepernotenregen";
export type Mode = "duel" | "group";
export type JokerType =
  | "schild"
  | "doorschuiven"
  | "nogeenkeer"
  | "grijp"
  | "stiekemeruil"
  | "omdraaien"
  | "uitdaging";

export const ALL_JOKERS: JokerType[] = [
  "schild",
  "doorschuiven",
  "nogeenkeer",
  "grijp",
  "stiekemeruil",
  "omdraaien",
  "uitdaging",
];

export interface Settings {
  /** Aantal pakjes op de stapel bij de start van ronde 1. */
  pakjes: number;
  round2Minutes: Round2Minutes;
  duels: boolean;
  /** Jokers aan of uit. Uit: geen nieuwe jokers (Dubbel! en winnen geven alleen pepernoten), duelwinst is altijd een pakje. */
  jokers: boolean;
  layout: Layout;
  /** Welke spellen in de rotatie zitten. */
  games: GameId[];
}

export interface JokerCard { id: string; type: JokerType }
export interface OpdrachtCard {
  id: string;
  textId: string;
  /** Aantal eigen worpen van de houder tot de opdracht stil vervalt. */
  eigenWorpenOver: number;
}

export interface Player {
  id: PlayerId;
  name: string;
  /** Versie van de selfie (cache-buster in /foto/:code/:id?v=), null = monogram. De foto zelf staat NOOIT in de state. */
  photoVersion: number | null;
  /** Geheim: alleen de eigen telefoon kent dit (voor herverbinden). */
  token: string;
  jokers: JokerCard[];
  /** Nieuwe joker terwijl de hand vol is: speler kiest welke weg moet. */
  jokerOffers: JokerCard[];
  opdrachten: OpdrachtCard[];
  pepernoten: number;
  online: boolean;
  offlineSince: number | null;
}

/** Een opdracht die de houder "gedaan" meldt, wacht op goedkeuring van de anderen. */
export interface Keuring {
  id: string;
  playerId: PlayerId;
  opdrachtId: string;
  textId: string;
  /** Stem per speler: true = goedgekeurd. De houder stemt niet. */
  votes: Record<PlayerId, boolean>;
  deadline: number;
}

export type Phase = "lobby" | "turn" | "unwrap" | "activity" | "end";

export interface RollInfo {
  seq: number;
  playerId: PlayerId;
  value: number;
  round: 1 | 2;
  at: number;
  /** Door de server gegooid (gooien-voor of na een Pietenpauze). */
  auto: boolean;
  dubbel: boolean;
  /** Gevolg dat de app zelf uitvoert. */
  effect: "stapel" | "omdraaien" | "duel" | "overslaan" | null;
  pileAfter: number;
}

export interface DuelActivity {
  kind: "duel";
  source: "roll" | "uitdaging";
  challengerId: PlayerId;
  opponentId: PlayerId | null;
  stage: "choose" | "intro" | "play" | "reward";
  deadline: number;
  gameId: GameId | null;
  game: MinigameState | null;
  tiebreak: boolean;
  winnerId: PlayerId | null;
  loserId: PlayerId | null;
}

export interface PauseActivity {
  kind: "pause";
  stage: "intro" | "play" | "result";
  deadline: number;
  gameId: GameId;
  game: MinigameState | null;
  winners: PlayerId[];
  lastId: PlayerId | null;
  /** Wie op de dobbelsteen tikte en daarmee de pauze startte; zijn worp volgt automatisch. */
  pendingRollFor: PlayerId | null;
}

export type Activity = DuelActivity | PauseActivity;

/** Publieke gebeurtenissen voor tv-animaties. Bevatten nooit geheime info. */
export type FeedEvent =
  | { seq: number; at: number; kind: "roll"; roll: RollInfo }
  | { seq: number; at: number; kind: "dubbel"; playerId: PlayerId }
  | { seq: number; at: number; kind: "jokerDrawn"; playerId: PlayerId; reason: "dubbel" | "duel" | "groep" }
  | {
      seq: number;
      at: number;
      kind: "joker";
      playerId: PlayerId;
      joker: JokerType;
      targetId: PlayerId | null;
      effect: "afgeketst" | "doorgeschoven" | "extraBeurt" | "omgedraaid" | "duel" | null;
    }
  | { seq: number; at: number; kind: "opdrachtGekregen"; playerId: PlayerId }
  | { seq: number; at: number; kind: "opdrachtGedaan"; playerId: PlayerId; reward: "stapel" | "kies" }
  | { seq: number; at: number; kind: "opdrachtKeuring"; playerId: PlayerId; keuringId: string }
  | { seq: number; at: number; kind: "opdrachtAfgekeurd"; playerId: PlayerId }
  | { seq: number; at: number; kind: "duelUitslag"; winnerId: PlayerId; loserId: PlayerId; gameId: GameId }
  | { seq: number; at: number; kind: "duelBeloning"; winnerId: PlayerId; loserId: PlayerId; choice: "pakje" | "joker" }
  | { seq: number; at: number; kind: "duelAfgebroken"; reason: string }
  | { seq: number; at: number; kind: "groepUitslag"; winners: PlayerId[]; lastId: PlayerId | null; gameId: GameId }
  | { seq: number; at: number; kind: "overslaan"; playerId: PlayerId }
  | { seq: number; at: number; kind: "ongedaan" }
  | { seq: number; at: number; kind: "stapel"; delta: number; pile: number }
  | { seq: number; at: number; kind: "uitpakken" }
  | { seq: number; at: number; kind: "ronde2" }
  | { seq: number; at: number; kind: "wekker" }
  | { seq: number; at: number; kind: "spelleider"; playerId: PlayerId }
  | { seq: number; at: number; kind: "spelerErbij"; playerId: PlayerId }
  | { seq: number; at: number; kind: "spelerWeg"; playerId: PlayerId }
  | { seq: number; at: number; kind: "einde" };

export interface GameState {
  v: 1;
  code: string;
  createdAt: number;
  phase: Phase;
  round: 0 | 1 | 2;
  settings: Settings;
  players: Record<PlayerId, Player>;
  /** Volgorde aan tafel (tafel: met de klok mee) of op de tv (links → rechts). Beurtrichting 1 = deze volgorde. */
  order: PlayerId[];
  hostId: PlayerId | null;
  starterId: PlayerId | null;
  direction: 1 | -1;
  pile: number;
  /** Wie er (normaal) aan de beurt is. */
  up: PlayerId | null;
  /** Wachtrij van extra beurten (joker "Nog een keer"); gaat vóór `up`. */
  extraTurns: PlayerId[];
  /** Laatste speler met een gewone beurt; basis voor "volgorde draait om". */
  lastTurnBy: PlayerId | null;
  turnKey: string;
  turnStartedAt: number;
  stalled: boolean;
  lastRoll: RollInfo | null;
  rollCount: number;
  pause: { countdown: number; due: boolean };
  activity: Activity | null;
  /** Opdracht die nu gekeurd wordt (hooguit één tegelijk). Ontbreekt in oude opgeslagen kamers. */
  keuring?: Keuring | null;
  round2StartedAt: number | null;
  /** GEHEIM: verborgen eindtijd van ronde 2. Verlaat de server nooit. */
  alarmAt: number | null;
  alarmRung: boolean;
  decks: { duel: GameId[]; group: GameId[] };
  used: { woorden: string[]; vragen: string[]; opdrachten: string[] };
  feed: FeedEvent[];
  seq: number;
  nextId: number;
  /** Snapshots voor "laatste worp ongedaan maken" (JSON, zonder eigen snapshots). */
  snapshots: string[];
  endedAt: number | null;
  /** Laatste actie van een mens (niet de klok); basis voor opruimen van verlaten kamers. */
  lastActiveAt: number;
}

export const DUEL_GAMES: GameId[] = ["omschrijf", "tijdlijn", "wievanons", "pakjestoren"];
export const GROUP_GAMES: GameId[] = ["tijdlijn", "wievanons", "pakjestoren", "pepernotenregen"];
export const ALL_GAMES: GameId[] = ["omschrijf", "tijdlijn", "wievanons", "pakjestoren", "pepernotenregen"];

/** Alle tijden in ms. Eén plek, zodat het ritme makkelijk te tunen is. */
export const T = {
  stall: 20_000,
  hostOffline: 30_000,
  chooseOpponent: 20_000,
  duelIntro: 6_000,
  pauseIntro: 5_000,
  reward: 15_000,
  pauseResult: 6_000,
  keuring: 20_000,
  alarmJitter: 60_000,
  minAlarmFromNow: 30_000,
} as const;

/** Pietenpauze: aantal beurten tot de volgende (inclusief grenzen). Gemiddeld 5,5 resp. 3,5. */
export const PAUSE_GAP = { 1: [4, 7], 2: [3, 4] } as const;

export const LIMITS = {
  minPlayers: 2, // 2 kan (handig voor testen); het spel is bedoeld voor 3–12
  maxPlayers: 12,
  maxJokers: 2,
  maxOffers: 2,
  maxSnapshots: 12,
  feed: 40,
  minPakjes: 1,
  maxPakjes: 200,
  nameMax: 16,
} as const;

export const PEPERNOTEN = { duel: 3, group: 2 } as const;
