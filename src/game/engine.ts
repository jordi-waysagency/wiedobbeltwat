// Het spelverloop als pure functie: reduce(state, actie, ctx) → nieuwe state.
// Geen netwerk, geen echte klok, geen echte random: alles komt binnen via ctx.
// De Durable Object roept dit aan; de bot-test ook.

import { defaultContent, type ContentBank } from "./content";
import { gameDef, isGameDone, MINIGAMES, type MgCtx } from "./minigames";
import { randInt, shuffle, type Rng } from "./rng";
import {
  ALL_GAMES,
  ALL_JOKERS,
  DUEL_GAMES,
  GROUP_GAMES,
  LIMITS,
  PAUSE_GAP,
  PEPERNOTEN,
  T,
  type DuelActivity,
  type FeedEvent,
  type GameId,
  type GameState,
  type JokerType,
  type PauseActivity,
  type Player,
  type PlayerId,
  type RollInfo,
  type Settings,
} from "./types";

export interface Ctx {
  now: number;
  rng: Rng;
  content?: ContentBank;
}

/** Acties die alleen de server zelf (de Durable Object) mag sturen. */
export type SystemAction =
  | { type: "addPlayer"; id: PlayerId; token: string; name: string }
  /** Na een geslaagde upload (DO heeft de JPEG al opgeslagen). */
  | { type: "setPhoto"; playerId: PlayerId; version: number }
  | { type: "presence"; playerId: PlayerId; online: boolean }
  | { type: "tick" };

/** Acties van een telefoon; `by` vult de server in op basis van de geverifieerde verbinding. */
export type PlayerAction =
  | { type: "roll" }
  | { type: "playJoker"; cardId: string; targetId?: PlayerId | null }
  | { type: "resolveOffer"; discardId: string }
  | { type: "opdrachtDone"; opdrachtId: string }
  /** Stem over de opdracht van een ander: goedgekeurd of niet. */
  | { type: "keur"; keuringId: string; ok: boolean }
  | { type: "chooseOpponent"; playerId: PlayerId }
  | { type: "chooseReward"; choice: "pakje" | "joker" }
  | { type: "game"; input: unknown }
  | { type: "updateProfile"; name?: string }
  /** Foto weghalen (spelleider, of jezelf): wordt weer een monogram. */
  | { type: "removePhoto"; playerId: PlayerId }
  // Spelleider-menu:
  | { type: "setSettings"; settings: Partial<Settings> }
  | { type: "setOrder"; order: PlayerId[] }
  | { type: "setStarter"; playerId: PlayerId }
  | { type: "startGame" }
  | { type: "continue" }
  | { type: "undo" }
  | { type: "adjustPile"; delta: 1 | -1 }
  | { type: "skip" }
  | { type: "rollFor" }
  | { type: "removePlayer"; playerId: PlayerId }
  | { type: "transferHost"; playerId: PlayerId };

export type Action = SystemAction | (PlayerAction & { by: PlayerId });

export const HOST_ACTIONS = new Set<PlayerAction["type"]>([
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

export interface ReduceResult {
  state: GameState;
  error: string | null;
}

// ───────────────────────────── aanmaken ─────────────────────────────

export const DEFAULT_SETTINGS: Settings = {
  pakjes: 20,
  round2Minutes: 20,
  duels: true,
  jokers: true,
  layout: "tafel",
  games: ALL_GAMES.slice(),
};

export function createGame(code: string, now: number, settings: Partial<Settings> = {}): GameState {
  return {
    v: 1,
    code,
    createdAt: now,
    phase: "lobby",
    round: 0,
    settings: { ...DEFAULT_SETTINGS, ...settings, games: (settings.games ?? DEFAULT_SETTINGS.games).slice() },
    players: {},
    order: [],
    hostId: null,
    starterId: null,
    direction: 1,
    pile: 0,
    up: null,
    extraTurns: [],
    lastTurnBy: null,
    turnKey: "",
    turnStartedAt: now,
    stalled: false,
    lastRoll: null,
    rollCount: 0,
    pause: { countdown: 0, due: false },
    activity: null,
    keuring: null,
    round2StartedAt: null,
    alarmAt: null,
    alarmRung: false,
    decks: { duel: [], group: [] },
    used: { woorden: [], vragen: [], opdrachten: [] },
    feed: [],
    seq: 0,
    nextId: 1,
    snapshots: [],
    endedAt: null,
    lastActiveAt: now,
  };
}

// ───────────────────────────── hoofdingang ─────────────────────────────

export function reduce(prev: GameState, action: Action, ctx: Ctx): ReduceResult {
  // Snapshots zijn onveranderlijke strings in een copy-on-write array; de rest klonen we.
  const { snapshots, ...rest } = prev;
  // JSON-kloon: sneller dan structuredClone en dwingt af dat de state puur JSON blijft (DO-opslag).
  const s: GameState = { ...(JSON.parse(JSON.stringify(rest)) as Omit<GameState, "snapshots">), snapshots };
  const err = apply(s, action, ctx);
  if (err) return { state: prev, error: err };
  if (action.type !== "tick" && action.type !== "presence") s.lastActiveAt = ctx.now;
  settle(s, ctx);
  return { state: s, error: null };
}

/** Eerstvolgende moment waarop een `tick` iets verandert, of null. Nooit de wekker na het rinkelen. */
export function nextDeadline(s: GameState): number | null {
  const c: number[] = [];
  if (s.phase === "turn" && !s.stalled) c.push(s.turnStartedAt + T.stall);
  if (s.round === 2 && !s.alarmRung && s.alarmAt !== null && (s.phase === "turn" || s.phase === "activity")) c.push(s.alarmAt);
  const a = s.activity;
  if (a) {
    if (a.stage === "play" && a.game) {
      const d = gameDef(a.game).deadline(a.game);
      if (d !== null) c.push(d);
    } else c.push(a.deadline);
  }
  if (s.keuring) c.push(s.keuring.deadline);
  const host = s.hostId ? s.players[s.hostId] : null;
  if (host && !host.online && host.offlineSince !== null && onlineCandidates(s).length > 0) {
    c.push(host.offlineSince + T.hostOffline);
  }
  return c.length ? Math.min(...c) : null;
}

export function currentUp(s: GameState): PlayerId | null {
  return s.extraTurns[0] ?? s.up;
}

export function verifyPlayer(s: GameState, id: unknown, token: unknown): boolean {
  if (typeof id !== "string" || typeof token !== "string") return false;
  const p = s.players[id];
  return !!p && p.token.length > 0 && p.token === token;
}

/** Linkerbuur volgens de opstelling (niet volgens de beurtrichting). */
export function leftNeighbor(s: GameState, id: PlayerId): PlayerId | null {
  const n = s.order.length;
  const i = s.order.indexOf(id);
  if (i < 0 || n < 2) return null;
  // Aan tafel: links = met de klok mee = volgende in de volgorde.
  // Voor de tv: links = schermlinkerkant = vorige in de rij; helemaal links geeft door aan helemaal rechts.
  return s.settings.layout === "tafel" ? s.order[(i + 1) % n] : s.order[(i - 1 + n) % n];
}

// ───────────────────────────── acties ─────────────────────────────

function apply(s: GameState, a: Action, ctx: Ctx): string | null {
  if (a.type === "tick") return tick(s, ctx);
  if (a.type === "addPlayer") return addPlayer(s, a, ctx);
  if (a.type === "setPhoto") {
    const p = s.players[a.playerId];
    if (!p) return "Onbekende speler.";
    if (!Number.isInteger(a.version) || a.version <= 0) return "Ongeldige fotoversie.";
    p.photoVersion = a.version;
    return null;
  }
  if (a.type === "presence") {
    const p = s.players[a.playerId];
    if (!p) return "Onbekende speler.";
    if (p.online !== a.online) {
      p.online = a.online;
      p.offlineSince = a.online ? null : ctx.now;
    }
    return null;
  }

  const by = a.by;
  const me = s.players[by];
  if (!me) return "Onbekende speler.";
  if (HOST_ACTIONS.has(a.type) && by !== s.hostId) return "Alleen de spelleider kan dit.";

  switch (a.type) {
    case "roll":
      if (s.phase !== "turn") return "Nu kan er niet gegooid worden.";
      if (currentUp(s) !== by) return "Je bent niet aan de beurt.";
      return doRoll(s, by, ctx, { auto: false, afterPause: false });
    case "rollFor": {
      if (s.phase !== "turn") return "Nu kan er niet gegooid worden.";
      const who = currentUp(s);
      if (!who) return "Niemand is aan de beurt.";
      return doRoll(s, who, ctx, { auto: true, afterPause: false });
    }
    case "playJoker":
      return playJoker(s, by, a.cardId, a.targetId ?? null, ctx);
    case "resolveOffer":
      return resolveOffer(me, a.discardId);
    case "opdrachtDone":
      return opdrachtDone(s, me, a.opdrachtId, ctx);
    case "keur":
      return keur(s, by, a.keuringId, a.ok, ctx);
    case "chooseOpponent":
      return chooseOpponent(s, by, a.playerId, ctx);
    case "chooseReward":
      return chooseReward(s, by, a.choice, ctx);
    case "game":
      return gameInput(s, by, a.input, ctx);
    case "updateProfile": {
      if (a.name !== undefined) {
        const name = cleanName(a.name);
        if (!name) return "Vul een naam in.";
        me.name = name;
      }
      return null;
    }
    case "setSettings":
      return setSettings(s, a.settings, ctx);
    case "setOrder": {
      const o = a.order;
      if (!Array.isArray(o) || o.length !== s.order.length || new Set(o).size !== o.length || !o.every((id) => s.players[id]))
        return "Volgorde moet alle spelers precies één keer bevatten.";
      s.order = o.slice();
      return null;
    }
    case "setStarter":
      if (s.phase !== "lobby") return "Het spel is al begonnen.";
      if (!s.players[a.playerId]) return "Onbekende speler.";
      s.starterId = a.playerId;
      return null;
    case "startGame":
      return startGame(s, ctx);
    case "continue":
      if (s.phase !== "unwrap") return "Er valt nu niets te vervolgen.";
      startRound2(s, ctx);
      return null;
    case "undo":
      return undo(s, ctx);
    case "adjustPile": {
      if (a.delta !== 1 && a.delta !== -1) return "Alleen +1 of −1.";
      if (s.round !== 1 || !(s.phase === "turn" || s.phase === "activity" || s.phase === "unwrap"))
        return "De stapel telt alleen in ronde 1.";
      if (s.pile + a.delta < 0) return "De stapel kan niet onder 0.";
      s.pile += a.delta;
      feed(s, ctx, { kind: "stapel", delta: a.delta, pile: s.pile });
      if (s.phase === "unwrap" && s.pile > 0) s.phase = "turn"; // toch nog pakjes: terug naar ronde 1
      return null;
    }
    case "skip": {
      if (s.phase !== "turn") return "Er valt nu geen beurt over te slaan.";
      const who = currentUp(s);
      if (!who) return "Niemand is aan de beurt.";
      consumeTurn(s, who);
      feed(s, ctx, { kind: "overslaan", playerId: who });
      return null;
    }
    case "removePlayer":
      return removePlayer(s, a.playerId, ctx);
    case "removePhoto": {
      if (by !== s.hostId && by !== a.playerId) return "Alleen de spelleider kan andermans foto weghalen.";
      const target = s.players[a.playerId];
      if (!target) return "Onbekende speler.";
      target.photoVersion = null;
      return null;
    }
    case "transferHost":
      if (!s.players[a.playerId]) return "Onbekende speler.";
      s.hostId = a.playerId;
      feed(s, ctx, { kind: "spelleider", playerId: a.playerId });
      return null;
  }
  return "Onbekende actie.";
}

// ───────────────────────────── spelers ─────────────────────────────

function cleanName(n: unknown): string {
  return typeof n === "string" ? n.replace(/\s+/g, " ").trim().slice(0, LIMITS.nameMax) : "";
}

function addPlayer(s: GameState, a: Extract<SystemAction, { type: "addPlayer" }>, ctx: Ctx): string | null {
  if (s.phase === "end") return "Dit spel is afgelopen.";
  if (s.order.length >= LIMITS.maxPlayers) return `Maximaal ${LIMITS.maxPlayers} spelers.`;
  if (s.players[a.id]) return "Speler bestaat al.";
  const name = cleanName(a.name);
  if (!name) return "Vul een naam in.";
  if (!a.token || a.token.length < 16) return "Ongeldig token.";
  const p: Player = {
    id: a.id,
    name,
    photoVersion: null,
    token: a.token,
    jokers: [],
    jokerOffers: [],
    opdrachten: [],
    pepernoten: 0,
    online: true,
    offlineSince: null,
  };
  s.players[a.id] = p;
  s.order.push(a.id);
  if (!s.hostId) s.hostId = a.id; // de eerste die aanschuift is spelleider
  if (s.phase !== "lobby") feed(s, ctx, { kind: "spelerErbij", playerId: a.id });
  return null;
}

function removePlayer(s: GameState, id: PlayerId, ctx: Ctx): string | null {
  if (!s.players[id]) return "Onbekende speler.";
  const mg = mgCtx(s, ctx);
  // Beurtwijzer eerst verplaatsen, dan pas uit de volgorde halen.
  if (s.up === id) {
    const nxt = step(s, id, s.direction);
    s.up = nxt === id ? null : nxt;
  }
  if (s.lastTurnBy === id) {
    const prev = step(s, id, -s.direction as 1 | -1);
    s.lastTurnBy = prev === id ? null : prev;
  }
  s.extraTurns = s.extraTurns.filter((p) => p !== id);

  const a = s.activity;
  if (a?.kind === "duel") {
    const isDueller = a.challengerId === id || a.opponentId === id;
    if (a.stage === "choose" || a.stage === "intro") {
      if (isDueller) {
        feed(s, ctx, { kind: "duelAfgebroken", reason: "speler weg" });
        s.activity = null;
        s.phase = "turn";
      }
    } else if (a.stage === "play" && a.game) {
      gameDef(a.game).removePlayer(a.game, id, mg);
    } else if (a.stage === "reward" && a.winnerId === id) {
      s.activity = null;
      s.phase = "turn";
    }
  } else if (a?.kind === "pause") {
    if (a.game) gameDef(a.game).removePlayer(a.game, id, mg);
    a.winners = a.winners.filter((p) => p !== id);
    if (a.lastId === id) a.lastId = null;
    if (a.pendingRollFor === id) a.pendingRollFor = null;
  }

  delete s.players[id];
  s.order = s.order.filter((p) => p !== id);
  // Houder weg → keuring vervalt; keurder weg → opnieuw tellen.
  if (s.keuring) beslisKeuring(s, ctx, false);
  if (s.starterId === id) s.starterId = null;
  if (s.hostId === id) s.hostId = s.order[0] ?? null;
  if (s.phase !== "lobby") feed(s, ctx, { kind: "spelerWeg", playerId: id });
  // Een duel waarvan het spel nu klaar is, meteen afhandelen.
  if (s.activity) runActivity(s, ctx);
  return null;
}

function onlineCandidates(s: GameState): PlayerId[] {
  return s.order.filter((id) => id !== s.hostId && s.players[id]?.online);
}

// ───────────────────────────── start / rondes / einde ─────────────────────────────

function setSettings(s: GameState, patch: Partial<Settings>, ctx: Ctx): string | null {
  if (!patch || typeof patch !== "object") return "Ongeldige instellingen.";
  const next = { ...s.settings };
  if (patch.pakjes !== undefined) {
    if (!Number.isInteger(patch.pakjes) || patch.pakjes < LIMITS.minPakjes || patch.pakjes > LIMITS.maxPakjes)
      return `Aantal pakjes tussen ${LIMITS.minPakjes} en ${LIMITS.maxPakjes}.`;
    next.pakjes = patch.pakjes;
  }
  if (patch.round2Minutes !== undefined) {
    if (![10, 20, 30].includes(patch.round2Minutes)) return "Kies 10, 20 of 30 minuten.";
    next.round2Minutes = patch.round2Minutes;
  }
  if (patch.duels !== undefined) {
    if (typeof patch.duels !== "boolean") return "Duels aan of uit.";
    next.duels = patch.duels;
  }
  if (patch.jokers !== undefined) {
    if (typeof patch.jokers !== "boolean") return "Jokers aan of uit.";
    next.jokers = patch.jokers;
  }
  if (patch.layout !== undefined) {
    if (patch.layout !== "tafel" && patch.layout !== "tv") return "Opstelling: aan tafel of voor de tv.";
    next.layout = patch.layout;
  }
  if (patch.games !== undefined) {
    if (!Array.isArray(patch.games) || !patch.games.every((g) => ALL_GAMES.includes(g))) return "Onbekend spel.";
    next.games = ALL_GAMES.filter((g) => patch.games!.includes(g));
  }
  const minutesChanged = next.round2Minutes !== s.settings.round2Minutes;
  s.settings = next;
  if (minutesChanged && s.round === 2 && !s.alarmRung && s.round2StartedAt !== null) {
    // Nieuwe verborgen eindtijd, gerekend vanaf de start van ronde 2, maar nooit (bijna) meteen.
    s.alarmAt = Math.max(
      s.round2StartedAt + s.settings.round2Minutes * 60_000 + randInt(ctx.rng, -T.alarmJitter, T.alarmJitter),
      ctx.now + T.minAlarmFromNow + randInt(ctx.rng, 0, T.alarmJitter),
    );
  }
  return null;
}

function startGame(s: GameState, ctx: Ctx): string | null {
  if (s.phase !== "lobby") return "Het spel is al begonnen.";
  if (s.order.length < LIMITS.minPlayers) return `Minimaal ${LIMITS.minPlayers} spelers.`;
  s.round = 1;
  s.phase = "turn";
  s.pile = s.settings.pakjes;
  s.direction = 1;
  s.up = s.starterId && s.players[s.starterId] ? s.starterId : s.order[0];
  s.extraTurns = [];
  s.lastTurnBy = null;
  s.lastRoll = null;
  s.pause = { countdown: pauseGap(s, ctx), due: false };
  return null;
}

function startRound2(s: GameState, ctx: Ctx) {
  s.round = 2;
  s.phase = "turn";
  s.round2StartedAt = ctx.now;
  s.alarmAt = ctx.now + s.settings.round2Minutes * 60_000 + randInt(ctx.rng, -T.alarmJitter, T.alarmJitter);
  s.alarmRung = false;
  s.pause = { countdown: pauseGap(s, ctx), due: false };
  feed(s, ctx, { kind: "ronde2" });
}

function endGame(s: GameState, ctx: Ctx) {
  s.phase = "end";
  s.activity = null;
  s.keuring = null;
  s.pause.due = false;
  s.extraTurns = [];
  s.endedAt = ctx.now;
  feed(s, ctx, { kind: "einde" });
}

/** Na elke actie: afgeleide overgangen en opruimen. */
function settle(s: GameState, ctx: Ctx) {
  // Ongeldige verwijzingen herstellen.
  if (s.up && !s.players[s.up]) s.up = s.order[0] ?? null;
  if (!s.up && s.phase !== "lobby") s.up = s.order[0] ?? null;
  s.extraTurns = s.extraTurns.filter((p) => s.players[p]);
  if (s.hostId && !s.players[s.hostId]) s.hostId = s.order[0] ?? null;

  if (s.phase !== "lobby" && s.phase !== "end" && s.order.length < 2) endGame(s, ctx);

  if (s.phase === "turn") {
    if (s.round === 2 && s.alarmRung) endGame(s, ctx);
    else if (s.round === 1 && s.pile <= 0) {
      s.phase = "unwrap";
      s.pause.due = false;
      feed(s, ctx, { kind: "uitpakken" });
    }
  }
  if (!canPause(s)) s.pause.due = false;

  // Spelleider weg (telefoon op slot/uit) → na 30 s gaat de rol naar de volgende die online is.
  const host = s.hostId ? s.players[s.hostId] : null;
  if (host && !host.online && host.offlineSince !== null && ctx.now >= host.offlineSince + T.hostOffline) {
    const cand = onlineCandidates(s)[0];
    if (cand) {
      s.hostId = cand;
      feed(s, ctx, { kind: "spelleider", playerId: cand });
    }
  }

  // Wachttijd-detectie: na 20 s niet gooien verschijnt "overslaan / gooien voor" bij de spelleider.
  const key = `${s.phase}|${currentUp(s)}|${s.rollCount}`;
  if (key !== s.turnKey) {
    s.turnKey = key;
    s.turnStartedAt = ctx.now;
    s.stalled = false;
  }
  if (s.phase === "turn" && !s.stalled && ctx.now >= s.turnStartedAt + T.stall) s.stalled = true;
}

// ───────────────────────────── beurt ─────────────────────────────

function step(s: GameState, from: PlayerId, dir: 1 | -1): PlayerId {
  const n = s.order.length;
  const i = s.order.indexOf(from);
  if (n === 0) return from;
  if (i < 0) return s.order[0];
  return s.order[(i + dir + n) % n];
}

/** De beurt van `who` is voorbij (gegooid of overgeslagen). */
function consumeTurn(s: GameState, who: PlayerId) {
  if (s.extraTurns[0] === who) {
    s.extraTurns.shift();
  } else {
    s.lastTurnBy = who;
    s.up = step(s, who, s.direction);
  }
}

function canPause(s: GameState): boolean {
  return (
    s.order.length >= 2 &&
    (s.round === 1 || s.round === 2) &&
    !s.alarmRung &&
    s.settings.games.some((g) => GROUP_GAMES.includes(g))
  );
}

function canDuel(s: GameState): boolean {
  return s.settings.duels && s.order.length >= 2 && !s.alarmRung && s.settings.games.some((g) => DUEL_GAMES.includes(g));
}

function pauseGap(s: GameState, ctx: Ctx): number {
  const [lo, hi] = s.round === 2 ? PAUSE_GAP[2] : PAUSE_GAP[1];
  return randInt(ctx.rng, lo, hi);
}

function pushSnapshot(s: GameState) {
  const json = JSON.stringify({ ...s, snapshots: [] });
  const next = s.snapshots.concat(json);
  s.snapshots = next.length > LIMITS.maxSnapshots ? next.slice(next.length - LIMITS.maxSnapshots) : next;
}

function doRoll(s: GameState, who: PlayerId, ctx: Ctx, opts: { auto: boolean; afterPause: boolean }): string | null {
  // Pietenpauze klaar om te starten: deze tik start de pauze; de worp volgt automatisch erna.
  if (s.pause.due && !opts.afterPause && canPause(s)) {
    startPause(s, who, ctx);
    return null;
  }
  pushSnapshot(s);
  const value = randInt(ctx.rng, 1, 6);
  const round = s.round === 2 ? 2 : 1;
  // Dubbel!: dezelfde waarde als de vorige worp (wie die ook gooide).
  const dubbel = s.lastRoll !== null && s.lastRoll.value === value;
  consumeTurn(s, who);

  let effect: RollInfo["effect"] = null;
  if (round === 1) {
    if ((value === 1 || value === 6) && s.pile > 0) {
      s.pile -= 1;
      effect = "stapel";
    }
  } else if (value === 1) {
    s.direction = s.direction === 1 ? -1 : 1;
    if (s.lastTurnBy) s.up = step(s, s.lastTurnBy, s.direction);
    effect = "omdraaien";
  } else if (value === 4) {
    if (canDuel(s)) {
      effect = "duel";
    } else if (s.up) {
      // Duels uit (origineel): de volgende speler slaat over.
      effect = "overslaan";
    }
  }

  s.rollCount += 1;
  // Opdrachten verlopen stil: bij de derde eigen worp na het krijgen is de kans voorbij. Niemand wordt afgerekend.
  const gooier = s.players[who];
  if (gooier) {
    for (const o of gooier.opdrachten) o.eigenWorpenOver -= 1;
    gooier.opdrachten = gooier.opdrachten.filter((o) => o.eigenWorpenOver > 0);
  }
  s.lastRoll = { seq: s.seq + 1, playerId: who, value, round, at: ctx.now, auto: opts.auto, dubbel, effect, pileAfter: s.pile };
  feed(s, ctx, { kind: "roll", roll: s.lastRoll });
  if (dubbel) {
    feed(s, ctx, { kind: "dubbel", playerId: who });
    awardJoker(s, who, "dubbel", ctx);
  }
  if (effect === "overslaan" && s.up) {
    const skipped = s.up;
    s.lastTurnBy = skipped;
    s.up = step(s, skipped, s.direction);
    feed(s, ctx, { kind: "overslaan", playerId: skipped });
  }
  if (effect === "duel") startDuel(s, who, "roll", null, ctx);

  if (!s.pause.due && canPause(s)) {
    s.pause.countdown -= 1;
    if (s.pause.countdown <= 0) s.pause.due = true;
  }
  return null;
}

// ───────────────────────────── jokers & opdrachten ─────────────────────────────

function drawJokerType(s: GameState, ctx: Ctx): JokerType {
  const weights = ALL_JOKERS.map((j): number => {
    if (j !== "uitdaging") return 1;
    if (!s.settings.duels) return 0;
    return s.round === 2 ? 2 : 1; // ronde 2: uitdagingen vaker
  });
  const total = weights.reduce((x, y) => x + y, 0);
  let r = ctx.rng.next() * total;
  for (let i = 0; i < ALL_JOKERS.length; i++) {
    r -= weights[i];
    if (r < 0) return ALL_JOKERS[i];
  }
  return ALL_JOKERS[0];
}

/** Oude opgeslagen kamers kennen de instelling nog niet: daar staan jokers aan. */
export function jokersAan(s: GameState): boolean {
  return s.settings.jokers !== false;
}

export function awardJoker(s: GameState, pid: PlayerId, reason: "dubbel" | "duel" | "groep", ctx: Ctx) {
  const p = s.players[pid];
  if (!p || !jokersAan(s)) return;
  const card = { id: `j${s.nextId++}`, type: drawJokerType(s, ctx) };
  if (p.jokers.length < LIMITS.maxJokers) p.jokers.push(card);
  else {
    // Hand vol: speler kiest welke weg moet. Hand blijft altijd ≤ 2.
    p.jokerOffers.push(card);
    if (p.jokerOffers.length > LIMITS.maxOffers) p.jokerOffers.shift();
  }
  feed(s, ctx, { kind: "jokerDrawn", playerId: pid, reason });
}

/** Een opdracht vervalt bij de zoveelste eigen worp van de houder (3 = "binnen 2 beurten" plus speling). */
export const OPDRACHT_EIGEN_WORPEN = 3;

function assignOpdracht(s: GameState, pid: PlayerId, ctx: Ctx) {
  const p = s.players[pid];
  if (!p) return;
  const content = ctx.content ?? defaultContent;
  const pool = content.opdrachten.map((o) => o.id);
  let options = pool.filter((id) => !s.used.opdrachten.includes(id));
  if (options.length === 0) {
    s.used.opdrachten = [];
    options = pool;
  }
  const textId = options[Math.floor(ctx.rng.next() * options.length)];
  s.used.opdrachten.push(textId);
  p.opdrachten.push({ id: `o${s.nextId++}`, textId, eigenWorpenOver: OPDRACHT_EIGEN_WORPEN });
  feed(s, ctx, { kind: "opdrachtGekregen", playerId: pid });
}

function resolveOffer(p: Player, discardId: string): string | null {
  const offer = p.jokerOffers[0];
  if (!offer) return "Er valt niets te kiezen.";
  if (discardId === offer.id) {
    p.jokerOffers.shift();
    return null;
  }
  const idx = p.jokers.findIndex((j) => j.id === discardId);
  if (idx < 0) return "Die joker heb je niet.";
  p.jokers.splice(idx, 1);
  p.jokers.push(offer);
  p.jokerOffers.shift();
  return null;
}

function playJoker(s: GameState, by: PlayerId, cardId: string, targetId: PlayerId | null, ctx: Ctx): string | null {
  if (!(s.phase === "turn" || s.phase === "activity" || s.phase === "unwrap")) return "Nu kun je geen joker spelen.";
  const p = s.players[by];
  const idx = p.jokers.findIndex((j) => j.id === cardId);
  if (idx < 0) return "Die joker heb je niet.";
  const card = p.jokers[idx];
  if (targetId !== null && (!s.players[targetId] || targetId === by)) return "Kies iemand anders.";

  let effect: Extract<FeedEvent, { kind: "joker" }>["effect"] = null;
  let shownTarget = targetId;
  const a = s.activity;
  const iAmDuelTarget = a?.kind === "duel" && a.stage === "intro" && a.opponentId === by;

  switch (card.type) {
    case "schild":
      if (iAmDuelTarget) effect = "afgeketst";
      break;
    case "doorschuiven":
      if (iAmDuelTarget && a?.kind === "duel") {
        let next = leftNeighbor(s, by);
        if (next === a.challengerId) next = leftNeighbor(s, next);
        if (next && next !== by && next !== a.challengerId) {
          a.opponentId = next;
          a.deadline = ctx.now + T.duelIntro; // nieuw doelwit krijgt ook bedenktijd
          effect = "doorgeschoven";
          shownTarget = next;
        }
      }
      break;
    case "nogeenkeer":
      s.extraTurns.push(by);
      effect = "extraBeurt";
      break;
    case "omdraaien":
      s.direction = s.direction === 1 ? -1 : 1;
      if (s.lastTurnBy) s.up = step(s, s.lastTurnBy, s.direction);
      effect = "omgedraaid";
      break;
    case "uitdaging":
      if (!s.settings.duels) return "Duels staan uit.";
      if (s.phase !== "turn" || s.activity) return "Wacht tot het huidige spel klaar is.";
      if (!canDuel(s)) return "Er kan nu geen duel.";
      effect = "duel";
      break;
    case "grijp":
    case "stiekemeruil":
      break; // de kamer voert het uit; de tv toont het groot
  }

  p.jokers.splice(idx, 1);
  if (p.jokerOffers.length > 0) p.jokers.push(p.jokerOffers.shift()!);
  feed(s, ctx, { kind: "joker", playerId: by, joker: card.type, targetId: shownTarget, effect });

  if (effect === "afgeketst") {
    feed(s, ctx, { kind: "duelAfgebroken", reason: "schild" });
    closeActivity(s, ctx);
  }
  if (effect === "duel") startDuel(s, by, "uitdaging", targetId, ctx);
  return null;
}

function opdrachtDone(s: GameState, p: Player, opdrachtId: string, ctx: Ctx): string | null {
  const o = p.opdrachten.find((x) => x.id === opdrachtId);
  if (!o) return "Die opdracht heb je niet.";
  if (s.phase === "lobby" || s.phase === "end") return "Nu kan dat niet.";
  const k = s.keuring ?? null;
  if (k) return k.playerId === p.id ? "De anderen keuren je opdracht al." : "Even wachten: er wordt al een opdracht gekeurd.";
  // De anderen keuren goed. Is er niemand online om te keuren, dan geldt hij meteen.
  if (keurders(s, p.id).length === 0) {
    beloonOpdracht(s, p, opdrachtId, ctx);
    return null;
  }
  s.keuring = { id: `k${s.nextId++}`, playerId: p.id, opdrachtId, textId: o.textId, votes: {}, deadline: ctx.now + T.keuring };
  feed(s, ctx, { kind: "opdrachtKeuring", playerId: p.id, keuringId: s.keuring.id });
  return null;
}

/** Wie mag keuren: iedereen die online is, behalve de houder. */
function keurders(s: GameState, houder: PlayerId): PlayerId[] {
  return s.order.filter((id) => id !== houder && s.players[id]?.online);
}

function keur(s: GameState, by: PlayerId, keuringId: string, ok: boolean, ctx: Ctx): string | null {
  const k = s.keuring ?? null;
  if (!k || k.id !== keuringId) return "Deze opdracht is al gekeurd.";
  if (by === k.playerId) return "Je eigen opdracht keuren de anderen.";
  if (typeof ok !== "boolean") return "Goed of niet goed?";
  k.votes[by] = ok;
  beslisKeuring(s, ctx, false);
  return null;
}

/**
 * Lief beslissen: goedgekeurd zodra minstens de helft van de keurders ja zegt; afgekeurd zodra een echte meerderheid nee zegt.
 * Bij de deadline: goed als er meer ja dan nee is. Afgekeurd → de opdracht blijft, opnieuw proberen mag.
 */
function beslisKeuring(s: GameState, ctx: Ctx, deadline: boolean) {
  const k = s.keuring ?? null;
  if (!k) return;
  const p = s.players[k.playerId];
  if (!p || !p.opdrachten.some((o) => o.id === k.opdrachtId)) {
    s.keuring = null;
    return;
  }
  const wie = keurders(s, k.playerId);
  const ja = wie.filter((id) => k.votes[id] === true).length;
  const nee = wie.filter((id) => k.votes[id] === false).length;
  const n = wie.length;
  if (n === 0 || ja * 2 >= n && ja > 0 || (deadline && ja > nee)) {
    s.keuring = null;
    beloonOpdracht(s, p, k.opdrachtId, ctx);
  } else if (nee * 2 > n || deadline) {
    s.keuring = null;
    feed(s, ctx, { kind: "opdrachtAfgekeurd", playerId: p.id });
  }
}

function beloonOpdracht(s: GameState, p: Player, opdrachtId: string, ctx: Ctx) {
  const idx = p.opdrachten.findIndex((o) => o.id === opdrachtId);
  if (idx < 0) return;
  p.opdrachten.splice(idx, 1);
  // Beloning: ronde 1 een pakje van de stapel (app telt mee), ronde 2 een pakje van iemand naar keuze.
  if (s.round === 1 && (s.phase === "turn" || s.phase === "activity") && s.pile > 0) {
    s.pile -= 1;
    feed(s, ctx, { kind: "opdrachtGedaan", playerId: p.id, reward: "stapel" });
  } else {
    feed(s, ctx, { kind: "opdrachtGedaan", playerId: p.id, reward: "kies" });
  }
}

// ───────────────────────────── duels & Pietenpauze ─────────────────────────────

function drawGame(s: GameState, kind: "duel" | "group", ctx: Ctx): GameId {
  const allowed = s.settings.games.filter((g) => (kind === "duel" ? DUEL_GAMES : GROUP_GAMES).includes(g));
  const pool = allowed.length ? allowed : kind === "duel" ? ["pakjestoren" as GameId] : ["pepernotenregen" as GameId];
  let deck = s.decks[kind].filter((g) => pool.includes(g));
  if (deck.length === 0) deck = shuffle(ctx.rng, pool);
  const g = deck.shift()!;
  s.decks[kind] = deck;
  return g;
}

function mgCtx(s: GameState, ctx: Ctx): MgCtx {
  return { now: ctx.now, rng: ctx.rng, content: ctx.content ?? defaultContent, used: s.used };
}

function startDuel(s: GameState, challenger: PlayerId, source: DuelActivity["source"], opponent: PlayerId | null, ctx: Ctx) {
  const a: DuelActivity = {
    kind: "duel",
    source,
    challengerId: challenger,
    opponentId: null,
    stage: "choose",
    deadline: ctx.now + T.chooseOpponent,
    gameId: null,
    game: null,
    tiebreak: false,
    winnerId: null,
    loserId: null,
  };
  s.activity = a;
  s.phase = "activity";
  if (opponent && opponent !== challenger && s.players[opponent]) setOpponent(s, a, opponent, ctx);
}

function setOpponent(s: GameState, a: DuelActivity, opponent: PlayerId, ctx: Ctx) {
  a.opponentId = opponent;
  a.stage = "intro";
  a.deadline = ctx.now + T.duelIntro; // tv-intro; ook het moment voor Schild/Doorschuiven
  a.gameId = drawGame(s, "duel", ctx);
}

function chooseOpponent(s: GameState, by: PlayerId, target: PlayerId, ctx: Ctx): string | null {
  const a = s.activity;
  if (a?.kind !== "duel" || a.stage !== "choose") return "Er valt nu niemand te kiezen.";
  if (a.challengerId !== by) return "Alleen de uitdager kiest.";
  if (!s.players[target] || target === by) return "Kies iemand anders.";
  setOpponent(s, a, target, ctx);
  return null;
}

function chooseReward(s: GameState, by: PlayerId, choice: "pakje" | "joker", ctx: Ctx): string | null {
  const a = s.activity;
  if (a?.kind !== "duel" || a.stage !== "reward") return "Er valt nu niets te kiezen.";
  if (a.winnerId !== by) return "Alleen de winnaar kiest.";
  if (choice !== "pakje" && choice !== "joker") return "Kies pakje of joker.";
  if (choice === "joker" && !jokersAan(s)) return "Jokers staan uit.";
  giveReward(s, a, choice, ctx);
  return null;
}

function giveReward(s: GameState, a: DuelActivity, choice: "pakje" | "joker", ctx: Ctx) {
  if (a.winnerId && a.loserId) {
    if (choice === "joker") awardJoker(s, a.winnerId, "duel", ctx);
    feed(s, ctx, { kind: "duelBeloning", winnerId: a.winnerId, loserId: a.loserId, choice });
  }
  closeActivity(s, ctx);
}

function startPause(s: GameState, tapper: PlayerId, ctx: Ctx) {
  const a: PauseActivity = {
    kind: "pause",
    stage: "intro",
    deadline: ctx.now + T.pauseIntro,
    gameId: drawGame(s, "group", ctx),
    game: null,
    winners: [],
    lastId: null,
    pendingRollFor: tapper,
  };
  s.activity = a;
  s.phase = "activity";
  s.pause.due = false;
  s.pause.countdown = pauseGap(s, ctx);
}

function gameInput(s: GameState, by: PlayerId, input: unknown, ctx: Ctx): string | null {
  const a = s.activity;
  if (!a || a.stage !== "play" || !a.game) return "Er loopt nu geen spel.";
  const err = gameDef(a.game).input(a.game, by, input, mgCtx(s, ctx));
  if (err) return err;
  runActivity(s, ctx);
  return null;
}

function closeActivity(s: GameState, ctx: Ctx) {
  const a = s.activity;
  s.activity = null;
  s.phase = "turn";
  if (a?.kind !== "pause" || !a.pendingRollFor) return;
  // Na de Pietenpauze gooit de app automatisch voor wie de pauze startte (dat was zijn tik).
  if (s.alarmRung) return;
  if (s.round === 1 && s.pile <= 0) return;
  if (currentUp(s) === a.pendingRollFor) doRoll(s, a.pendingRollFor, ctx, { auto: true, afterPause: true });
}

/** Zet de activiteit zo ver door als de klok (ctx.now) toelaat. */
function runActivity(s: GameState, ctx: Ctx) {
  for (let guard = 0; guard < 50 && s.activity; guard++) {
    if (!advanceActivity(s, ctx)) break;
  }
}

/** Eén stap; geeft true als er iets veranderde. */
function advanceActivity(s: GameState, ctx: Ctx): boolean {
  const a = s.activity;
  if (!a) return false;
  const now = ctx.now;
  const mg = mgCtx(s, ctx);
  const everyone = s.order.slice();

  if (a.kind === "duel") {
    switch (a.stage) {
      case "choose": {
        if (now < a.deadline) return false;
        const others = s.order.filter((p) => p !== a.challengerId);
        if (others.length === 0) {
          closeActivity(s, ctx);
          return true;
        }
        setOpponent(s, a, others[Math.floor(ctx.rng.next() * others.length)], ctx);
        return true;
      }
      case "intro": {
        if (now < a.deadline) return false;
        if (!a.opponentId || !s.players[a.opponentId] || !s.players[a.challengerId]) {
          closeActivity(s, ctx);
          return true;
        }
        a.stage = "play";
        a.game = MINIGAMES[a.gameId!].start({ mode: "duel", players: [a.challengerId, a.opponentId], everyone }, mg);
        return true;
      }
      case "play": {
        if (!a.game) return false;
        gameDef(a.game).tick(a.game, mg);
        if (!isGameDone(a.game)) return false;
        const res = a.game.result!;
        const duellers = [a.challengerId, a.opponentId!].filter((p) => s.players[p]);
        if (res.tie === "pakjestoren" && duellers.length === 2) {
          // Gelijkspel bij Omschrijf het! → Pakjestoren beslist (hoort bij hetzelfde lopende spel).
          a.tiebreak = true;
          a.gameId = "pakjestoren";
          a.game = MINIGAMES.pakjestoren.start({ mode: "duel", players: duellers, everyone }, mg);
          return true;
        }
        let winner = res.winners.find((p) => duellers.includes(p)) ?? null;
        if (!winner && duellers.length) winner = duellers[Math.floor(ctx.rng.next() * duellers.length)];
        const loser = duellers.find((p) => p !== winner) ?? null;
        if (!winner || !loser) {
          // Walkover (tegenstander weg): pepernoten + automatisch een joker, want er is geen verliezer om van te pakken.
          if (winner && s.players[winner]) {
            s.players[winner].pepernoten += PEPERNOTEN.duel;
            awardJoker(s, winner, "duel", ctx);
          }
          closeActivity(s, ctx);
          return true;
        }
        a.winnerId = winner;
        a.loserId = loser;
        s.players[winner].pepernoten += PEPERNOTEN.duel;
        feed(s, ctx, { kind: "duelUitslag", winnerId: winner, loserId: loser, gameId: a.gameId! });
        a.stage = "reward";
        a.deadline = now + T.reward;
        return true;
      }
      case "reward": {
        if (now < a.deadline) return false;
        giveReward(s, a, "pakje", ctx); // niet gekozen → standaard het pakje
        return true;
      }
    }
  } else {
    switch (a.stage) {
      case "intro": {
        if (now < a.deadline) return false;
        a.stage = "play";
        a.game = MINIGAMES[a.gameId].start({ mode: "group", players: everyone, everyone }, mg);
        return true;
      }
      case "play": {
        if (!a.game) return false;
        gameDef(a.game).tick(a.game, mg);
        if (!isGameDone(a.game)) return false;
        const res = a.game.result!;
        a.winners = res.winners.filter((p) => s.players[p]);
        a.lastId = res.lastId && s.players[res.lastId] && !a.winners.includes(res.lastId) ? res.lastId : null;
        for (const w of a.winners) {
          s.players[w].pepernoten += PEPERNOTEN.group;
          awardJoker(s, w, "groep", ctx);
        }
        if (a.lastId) assignOpdracht(s, a.lastId, ctx);
        feed(s, ctx, { kind: "groepUitslag", winners: a.winners, lastId: a.lastId, gameId: a.gameId });
        a.stage = "result";
        a.deadline = now + T.pauseResult;
        return true;
      }
      case "result": {
        if (now < a.deadline) return false;
        closeActivity(s, ctx);
        return true;
      }
    }
  }
  return false;
}

// ───────────────────────────── klok ─────────────────────────────

function tick(s: GameState, ctx: Ctx): string | null {
  // De wekker: verborgen eindtijd verstreken → het lopende spel wordt afgemaakt, dan einde (in settle).
  if (s.round === 2 && !s.alarmRung && s.alarmAt !== null && ctx.now >= s.alarmAt && (s.phase === "turn" || s.phase === "activity")) {
    s.alarmRung = true;
    s.pause.due = false;
    feed(s, ctx, { kind: "wekker" });
  }
  if (s.activity) runActivity(s, ctx);
  if (s.keuring && ctx.now >= s.keuring.deadline) beslisKeuring(s, ctx, true);
  return null;
}

// ───────────────────────────── ongedaan maken ─────────────────────────────

function undo(s: GameState, ctx: Ctx): string | null {
  if (!(s.phase === "turn" || s.phase === "activity" || s.phase === "unwrap")) return "Nu kan er niets ongedaan worden.";
  const json = s.snapshots[s.snapshots.length - 1];
  if (!json) return "Er is geen worp om ongedaan te maken.";
  const snap = JSON.parse(json) as GameState;
  s.snapshots = s.snapshots.slice(0, -1);

  // Spelers: spelstand (jokers, opdrachten, pepernoten) terug, maar identiteit en aanwezigheid blijven.
  // Wie sindsdien is bijgekomen blijft; wie is weggegaan blijft weg.
  for (const id of Object.keys(s.players)) {
    const cur = s.players[id];
    const old = snap.players[id];
    if (old) {
      s.players[id] = {
        ...cur,
        jokers: old.jokers,
        jokerOffers: old.jokerOffers,
        opdrachten: old.opdrachten,
        pepernoten: old.pepernoten,
      };
    }
  }
  s.phase = snap.phase;
  s.round = snap.round;
  s.pile = snap.pile;
  s.up = snap.up;
  s.extraTurns = snap.extraTurns;
  s.lastTurnBy = snap.lastTurnBy && s.players[snap.lastTurnBy] ? snap.lastTurnBy : null;
  s.direction = snap.direction;
  s.lastRoll = snap.lastRoll;
  s.rollCount = snap.rollCount;
  s.pause = snap.pause;
  s.activity = null; // snapshots worden alleen genomen in de beurtfase
  s.decks = snap.decks;
  // De wekker kun je niet terugdraaien: in ronde 2 blijft de huidige eindtijd staan.
  if (snap.round !== 2) {
    s.round2StartedAt = snap.round2StartedAt;
    s.alarmAt = snap.alarmAt;
    s.alarmRung = snap.alarmRung;
  }
  // Instellingen, volgorde, spelleider, nextId en gebruikte inhoud blijven zoals ze nu zijn.
  feed(s, ctx, { kind: "ongedaan" });
  return null;
}

// ───────────────────────────── feed ─────────────────────────────

type FeedInput = FeedEvent extends infer E ? (E extends FeedEvent ? Omit<E, "seq" | "at"> : never) : never;

function feed(s: GameState, ctx: Ctx, ev: FeedInput) {
  s.seq += 1;
  s.feed.push({ ...ev, seq: s.seq, at: ctx.now } as FeedEvent);
  if (s.feed.length > LIMITS.feed) s.feed.splice(0, s.feed.length - LIMITS.feed);
}
