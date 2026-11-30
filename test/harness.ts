// Simulator voor de bot-test: pure engine + versnelde klok + invarianten na elke stap.
import { expect } from "vitest";
import {
  ALL_JOKERS,
  createGame,
  currentUp,
  defaultContent,
  LIMITS,
  nextDeadline,
  project,
  reduce,
  seededRng,
  type Action,
  type ContentBank,
  type FeedEvent,
  type GameState,
  type PlayerAction,
  type Rng,
  type Settings,
  type Viewer,
} from "../src/game";
import type { MinigameState } from "../src/game/minigames";

export interface SimOptions {
  seed: number;
  players: number;
  settings?: Partial<Settings>;
  start?: number;
  /** Lek-controle bij elke n-de stap (0 = uit). */
  leakEvery?: number;
}

export class Sim {
  state: GameState;
  now: number;
  rng: Rng; // de "server"-random
  bot: Rng; // beslissingen van de bots (los van de server)
  content: ContentBank = defaultContent;
  steps = 0;
  errors: string[] = [];
  coverage = new Map<string, number>();
  leakEvery: number;
  private nextPlayer = 1;

  constructor(o: SimOptions) {
    this.now = o.start ?? 1_764_950_400_000; // za 5 dec, ongeveer
    this.rng = seededRng(o.seed);
    this.bot = seededRng(o.seed * 7919 + 1);
    this.leakEvery = o.leakEvery ?? 0;
    this.state = createGame("TEST", this.now, o.settings);
    for (let i = 0; i < o.players; i++) this.addPlayer();
  }

  cover(key: string) {
    this.coverage.set(key, (this.coverage.get(key) ?? 0) + 1);
  }
  covered(key: string) {
    return (this.coverage.get(key) ?? 0) > 0;
  }

  addPlayer(): string | null {
    const n = this.nextPlayer++;
    const id = `p${n}`;
    const err = this.dispatch({
      type: "addPlayer",
      id,
      token: `token-${n}-${"x".repeat(20)}`,
      name: `Bot ${n}`,
    });
    return err ? null : id;
  }

  host() {
    return this.state.hostId!;
  }

  act(by: string, action: PlayerAction): string | null {
    return this.dispatch({ ...action, by } as Action);
  }

  /** Voert een actie uit en controleert alle invarianten. */
  dispatch(action: Action): string | null {
    const prev = this.state;
    const res = reduce(prev, action, { now: this.now, rng: this.rng, content: this.content });
    this.steps++;
    if (res.error) {
      if (res.state !== prev) throw new Error("fout, maar state toch veranderd");
      return res.error;
    }
    this.state = res.state;
    this.checkInvariants(prev, res.state, action);
    this.track(prev, res.state, action);
    if (this.leakEvery > 0 && this.steps % this.leakEvery === 0) leakCheck(this.state, this.content, this.rng);
    return null;
  }

  /** Klok vooruit; alle deadlines onderweg worden netjes op hun moment afgehandeld (zoals DO-alarms). */
  advance(ms: number, cap?: number) {
    let target = this.now + ms;
    if (cap !== undefined) target = Math.min(target, cap);
    for (let guard = 0; guard < 10_000; guard++) {
      const d = nextDeadline(this.state);
      if (d === null || d > target) break;
      this.now = Math.max(this.now, d);
      const err = this.dispatch({ type: "tick" });
      if (err) throw new Error(`tick gaf fout: ${err}`);
      const after = nextDeadline(this.state);
      // Geen hot loop: na een tick ligt de volgende deadline altijd in de toekomst.
      if (after !== null && after <= this.now) throw new Error("deadline na tick ligt niet in de toekomst (alarm-hot-loop)");
    }
    this.now = Math.max(this.now, target);
  }

  private checkInvariants(prev: GameState, s: GameState, action: Action) {
    // Gewone checks i.p.v. expect(): dit draait honderdduizenden keren in de fuzz.
    const must = (ok: boolean, msg: string) => {
      if (!ok) throw new Error(`Invariant geschonden na ${action.type}: ${msg}`);
    };
    must(s.pile >= 0, "stapel onder 0");
    for (const p of Object.values(s.players)) {
      must(p.jokers.length <= LIMITS.maxJokers, `meer dan 2 jokers bij ${p.id}`);
      must(p.jokerOffers.length <= LIMITS.maxOffers, "te veel joker-aanbiedingen");
    }
    must((s.phase === "activity") === (s.activity !== null), "fase en activiteit lopen uit de pas");
    if (s.phase === "turn") must(!!currentUp(s) && !!s.players[currentUp(s)!], "niemand (geldig) aan de beurt");
    if (s.hostId) must(!!s.players[s.hostId], "spelleider bestaat niet");
    must(s.order.length === Object.keys(s.players).length, "volgorde en spelers lopen uit de pas");
    // Stapel daalt alleen door worp 1/6 in ronde 1, een opdracht of een correctie (of ongedaan maken).
    const events = s.feed.filter((e) => e.seq > prev.seq);
    const undone = events.some((e) => e.kind === "ongedaan");
    if (action.type === "startGame") {
      must(s.pile === s.settings.pakjes, "stapel niet gevuld bij de start");
    } else if (!undone) {
      let expected = 0;
      for (const e of events) {
        if (e.kind === "roll" && e.roll.effect === "stapel") {
          must(e.roll.round === 1 && (e.roll.value === 1 || e.roll.value === 6), "stapel daalt door verkeerde worp");
          expected -= 1;
        }
        if (e.kind === "opdrachtGedaan" && e.reward === "stapel") expected -= 1;
        if (e.kind === "stapel") expected += e.delta;
      }
      must(s.pile - prev.pile === expected, `stapel veranderde ${s.pile - prev.pile}, verwacht ${expected}`);
    } else {
      must(action.type === "undo", "ongedaan zonder undo");
    }
    if (s.round === 2 && s.phase !== "end") must(s.alarmAt !== null, "eindtijd kwijt");
  }

  private track(prev: GameState, s: GameState, action: Action) {
    const events: FeedEvent[] = s.feed.filter((e) => e.seq > prev.seq);
    for (const e of events) {
      switch (e.kind) {
        case "roll":
          this.cover(`actie:r${e.roll.round}-${e.roll.value}`);
          if (e.roll.auto) this.cover("worp:auto");
          break;
        case "dubbel":
          this.cover("dubbel");
          break;
        case "joker":
          this.cover(`joker:${e.joker}`);
          if (e.effect) this.cover(`jokerEffect:${e.effect}`);
          break;
        case "opdrachtGekregen":
          this.cover("opdracht:gekregen");
          break;
        case "opdrachtGedaan":
          this.cover(`opdracht:${e.reward}`);
          break;
        case "duelUitslag":
          this.cover(`duel:${e.gameId}`);
          break;
        case "duelBeloning":
          this.cover(`beloning:${e.choice}`);
          break;
        case "groepUitslag":
          this.cover(`groep:${e.gameId}`);
          break;
        case "wekker":
          this.cover("wekker");
          if (prev.phase === "activity") this.cover("wekker:tijdensSpel");
          break;
        case "einde":
          this.cover("einde");
          break;
        case "uitpakken":
          this.cover("uitpakken");
          break;
        case "overslaan":
          this.cover("overslaan");
          break;
        case "duelAfgebroken":
          this.cover(`duelAfgebroken:${e.reason}`);
          break;
      }
    }
    if (!prev.activity && s.activity?.kind === "pause") this.cover("pietenpauze");
    if (prev.activity?.kind === "duel" && prev.activity.tiebreak === false && s.activity?.kind === "duel" && s.activity.tiebreak)
      this.cover("omschrijf:gelijk→pakjestoren");
    if (prev.alarmRung && prev.phase === "activity" && s.phase === "end") this.cover("wekker:spelAfgemaaktDanEinde");
    void action;
  }
}

// ───────────────────────────── bots ─────────────────────────────

export interface BotPolicy {
  /** Kans per stap dat de speler aan de beurt gooit. */
  rollChance: number;
  jokerChance: number;
  opdrachtChance: number;
  /** Spelleider-chaos (fuzz): ongedaan maken, stapel, overslaan, spelers erbij/eraf, volgorde, instellingen. */
  chaos: number;
  /** Stuur op dekking (6-bot-test): bewaar Schild/Doorschuiven voor een duel en kies zulke spelers uit. */
  steer: boolean;
}

export const NORMAL: BotPolicy = { rollChance: 0.85, jokerChance: 0.25, opdrachtChance: 0.08, chaos: 0, steer: true };

const pickOf = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng.next() * xs.length)];

/** Eén simulatiestap: klok vooruit, dan doet iedere bot misschien iets. */
export function botStep(sim: Sim, policy: BotPolicy, opts: { holdAlarmUntilGame?: boolean } = {}) {
  const s = sim.state;
  const r = sim.bot;
  const inGame = s.phase === "activity";
  const dt = inGame ? 300 + Math.floor(r.next() * 1700) : 800 + Math.floor(r.next() * 3000);
  // Sturen: de wekker pas laten gaan als er een spel loopt (zodat "wekker tijdens een spel" gegarandeerd gebeurt).
  let cap: number | undefined;
  if (opts.holdAlarmUntilGame && s.round === 2 && !s.alarmRung && s.alarmAt !== null && s.phase !== "activity") cap = s.alarmAt - 1;
  sim.advance(dt, cap);

  const st = sim.state;
  if (st.phase === "end") return;
  const ids = st.order.slice();

  if (policy.chaos > 0 && r.next() < policy.chaos) chaosStep(sim);
  if (sim.state.phase === "end") return;

  switch (sim.state.phase) {
    case "lobby":
      if (sim.state.hostId) sim.act(sim.state.hostId, { type: "startGame" });
      return;
    case "unwrap":
      if (r.next() < 0.3 && sim.state.hostId) sim.act(sim.state.hostId, { type: "continue" });
      break;
    case "turn": {
      const up = currentUp(sim.state);
      if (up && r.next() < policy.rollChance) sim.act(up, { type: "roll" });
      else if (sim.state.stalled && sim.state.hostId)
        sim.act(sim.state.hostId, r.next() < 0.5 ? { type: "rollFor" } : { type: "skip" });
      break;
    }
    case "activity":
      activityBots(sim, policy);
      break;
  }

  // Los van de fase: jokers spelen, aanbiedingen oplossen, opdrachten afronden.
  for (const id of ids) {
    const p = sim.state.players[id];
    if (!p || (sim.state.phase as string) === "end") continue;
    if (p.jokerOffers.length > 0) {
      const options = [p.jokerOffers[0].id, ...p.jokers.map((j) => j.id)];
      sim.act(id, { type: "resolveOffer", discardId: pickOf(r, options) });
    }
    if (p.opdrachten.length > 0 && r.next() < policy.opdrachtChance) {
      sim.act(id, { type: "opdrachtDone", opdrachtId: p.opdrachten[0].id });
    }
    const k = sim.state.keuring;
    // Stemmen zonder de bot-random te gebruiken, zodat vaste-seed-spellen hetzelfde blijven verlopen.
    if (k && k.playerId !== id && !(id in k.votes)) {
      const ok = (sim.state.seq + id.length) % 6 !== 0;
      if (sim.act(id, { type: "keur", keuringId: k.id, ok }) === null) sim.cover("keuring");
    }
    const card = p.jokers.length ? pickOf(r, p.jokers) : null;
    if (card && r.next() < policy.jokerChance) {
      const keepForDuel = policy.steer && (card.type === "schild" || card.type === "doorschuiven");
      const a = sim.state.activity;
      const targeted = a?.kind === "duel" && a.stage === "intro" && a.opponentId === id;
      if (keepForDuel && !targeted) continue;
      const others = sim.state.order.filter((x) => x !== id);
      const target = others.length ? pickOf(r, others) : null;
      sim.act(id, { type: "playJoker", cardId: card.id, targetId: target });
    }
  }
  // Wie een duel aangedaan krijgt en Schild/Doorschuiven heeft, speelt die (sturen op dekking).
  const a = sim.state.activity;
  if (a?.kind === "duel" && a.stage === "intro" && a.opponentId) {
    const p = sim.state.players[a.opponentId];
    const shield = p?.jokers.find((j) => j.type === "schild" || j.type === "doorschuiven");
    if (shield && r.next() < 0.8) sim.act(p.id, { type: "playJoker", cardId: shield.id });
  }
}

function activityBots(sim: Sim, policy: BotPolicy) {
  const s = sim.state;
  const a = s.activity!;
  const r = sim.bot;
  if (a.kind === "duel") {
    if (a.stage === "choose" && r.next() < 0.7) {
      const others = s.order.filter((p) => p !== a.challengerId);
      let target = pickOf(r, others);
      if (policy.steer) {
        const wanted = (["schild", "doorschuiven"] as const).find((t) => !sim.covered(`jokerEffect:${t === "schild" ? "afgeketst" : "doorgeschoven"}`));
        const holder = wanted && others.find((o) => s.players[o].jokers.some((j) => j.type === wanted));
        if (holder) target = holder;
      }
      sim.act(a.challengerId, { type: "chooseOpponent", playerId: target });
    }
    if (a.stage === "reward" && a.winnerId && r.next() < 0.6) {
      sim.act(a.winnerId, { type: "chooseReward", choice: r.next() < 0.5 ? "pakje" : "joker" });
    }
  }
  if (a.stage === "play" && a.game) playMinigame(sim, a.game);
}

function playMinigame(sim: Sim, g: MinigameState) {
  const r = sim.bot;
  const s = sim.state;
  const ids = s.order.slice();
  switch (g.id) {
    case "omschrijf": {
      const d = g.players[g.turn];
      if (!d) return;
      if (g.stage === "ready" && r.next() < 0.6) sim.act(d, { type: "game", input: { t: "reveal" } });
      else if (g.stage === "describe") {
        const roll = r.next();
        if (roll < 0.4) sim.act(d, { type: "game", input: { t: "toggle", index: Math.floor(r.next() * 5) } });
        else if (roll < 0.45) sim.act(d, { type: "game", input: { t: "done" } });
      }
      return;
    }
    case "tijdlijn":
      for (const id of g.players) {
        const line = g.lines[id];
        if (!line || r.next() < 0.3) continue;
        if (!line.pending) sim.act(id, { type: "game", input: { t: "pull" } });
        else {
          const ev = sim.content.gebeurtenissen.find((e) => e.id === line.pending)!;
          const correct = line.cards.findIndex((c) => c.year > ev.year);
          const right = correct < 0 ? line.cards.length : correct;
          const index = r.next() < 0.6 ? right : Math.floor(r.next() * (line.cards.length + 1));
          sim.act(id, { type: "game", input: { t: "place", index } });
        }
        if (sim.state.activity?.game !== undefined && sim.state.activity?.game?.stage === "done") return;
      }
      return;
    case "wievanons":
      if (g.stage !== "vote") return;
      for (const id of ids) {
        if (r.next() < 0.5 && g.voters.includes(id)) sim.act(id, { type: "game", input: { t: "vote", target: pickOf(r, g.voters) } });
        const cur = sim.state.activity?.game;
        if (!cur || cur.id !== "wievanons" || cur.stage !== "vote") return;
        if (r.next() < 0.5 && cur.predictors.includes(id)) sim.act(id, { type: "game", input: { t: "predict", target: pickOf(r, cur.voters) } });
        const cur2 = sim.state.activity?.game;
        if (!cur2 || cur2.id !== "wievanons" || cur2.stage !== "vote") return;
      }
      return;
    case "pakjestoren":
      if (g.stage !== "play") return;
      for (const id of g.players) {
        const t = g.towers[id];
        if (!t || t.fallen || r.next() < 0.3) continue;
        const top = t.blocks[t.blocks.length - 1];
        const x = top.x + (r.next() - 0.5) * 50;
        sim.act(id, { type: "game", input: { t: "drop", x } });
        const cur = sim.state.activity?.game;
        if (!cur || cur.id !== "pakjestoren" || cur.stage !== "play") return;
      }
      return;
    case "pepernotenregen":
      if (g.stage !== "guess") return;
      for (const id of g.players) {
        if (id in g.guesses || r.next() < 0.3) continue;
        sim.act(id, { type: "game", input: { t: "guess", n: Math.max(0, g.count + Math.round((r.next() - 0.5) * 20)) } });
        const cur = sim.state.activity?.game;
        if (!cur || cur.id !== "pepernotenregen" || cur.stage !== "guess") return;
      }
      return;
  }
}

/** Spelleider-chaos voor de fuzz-test. */
function chaosStep(sim: Sim) {
  const r = sim.bot;
  const s = sim.state;
  const host = s.hostId;
  if (!host) return;
  const roll = r.next();
  if (roll < 0.2) {
    if (sim.act(host, { type: "undo" }) === null) sim.cover("chaos:undo");
  } else if (roll < 0.3) {
    if (sim.act(host, { type: "adjustPile", delta: r.next() < 0.5 ? 1 : -1 }) === null) sim.cover("chaos:stapel");
  } else if (roll < 0.4) {
    if (sim.act(host, { type: "skip" }) === null) sim.cover("chaos:skip");
  } else if (roll < 0.5) {
    if (sim.act(host, { type: "rollFor" }) === null) sim.cover("chaos:rollFor");
  } else if (roll < 0.58) {
    if (sim.addPlayer()) sim.cover("chaos:erbij");
  } else if (roll < 0.66) {
    if (s.order.length > 3) {
      const victim = pickOf(r, s.order);
      if (sim.act(host, { type: "removePlayer", playerId: victim }) === null) sim.cover("chaos:eraf");
    }
  } else if (roll < 0.76) {
    const order = s.order.slice();
    const i = Math.floor(r.next() * order.length);
    const j = Math.floor(r.next() * order.length);
    [order[i], order[j]] = [order[j], order[i]];
    if (sim.act(host, { type: "setOrder", order }) === null) sim.cover("chaos:volgorde");
  } else if (roll < 0.86) {
    const patch: Partial<Settings> = {};
    const k = r.next();
    if (k < 0.25) patch.duels = r.next() < 0.5;
    else if (k < 0.5) patch.round2Minutes = pickOf(r, [10, 20, 30] as const);
    else if (k < 0.75) patch.layout = r.next() < 0.5 ? "tafel" : "tv";
    else patch.games = ["omschrijf", "tijdlijn", "wievanons", "pakjestoren", "pepernotenregen"].filter(() => r.next() < 0.7) as Settings["games"];
    if (sim.act(host, { type: "setSettings", settings: patch }) === null) sim.cover("chaos:instellingen");
  } else if (roll < 0.92) {
    const other = pickOf(r, s.order);
    if (sim.act(host, { type: "transferHost", playerId: other }) === null) sim.cover("chaos:spelleider");
  } else {
    // Telefoon valt weg of komt terug.
    const who = pickOf(r, s.order);
    sim.dispatch({ type: "presence", playerId: who, online: r.next() < 0.5 });
  }
}

/** Speel tot het einde (of tot maxSteps). */
export function playUntilEnd(sim: Sim, policy: BotPolicy, maxSteps = 50_000, opts: { holdAlarmUntilGame?: boolean } = {}) {
  let i = 0;
  while (sim.state.phase !== "end" && i++ < maxSteps) botStep(sim, policy, opts);
  return sim.state.phase === "end";
}

// ───────────────────────────── lek-controle ─────────────────────────────

const viewersOf = (s: GameState): Viewer[] => [{ kind: "tv" }, ...s.order.map((id) => ({ kind: "player", id }) as Viewer)];

function projectAll(s: GameState, content: ContentBank) {
  return viewersOf(s).map((v) => JSON.stringify(project(s, v, content)));
}

/**
 * Differentieel: verander alleen een geheim en controleer dat wat een kijker ziet exact gelijk blijft
 * (voor iedereen die dat geheim niet hoort te kennen).
 */
export function leakCheck(s: GameState, content: ContentBank, rng: Rng) {
  const base = projectAll(s, content);
  const viewers = viewersOf(s);
  const same = (mut: GameState, allowedViewer: string | null, label: string, c: ContentBank = content) => {
    const after = viewers.map((v) => JSON.stringify(project(mut, v, c)));
    viewers.forEach((v, i) => {
      if (v.kind === "player" && v.id === allowedViewer) return;
      if (after[i] !== base[i]) throw new Error(`LEK (${label}) naar ${v.kind === "tv" ? "tv" : v.id}`);
    });
  };
  const clone = () => structuredClone(s);

  // 1. Verborgen eindtijd: niemand mag verschil zien. Ook niet als rauwe string.
  {
    const m = clone();
    m.alarmAt = (m.alarmAt ?? s.createdAt) + 12_345 + Math.floor(rng.next() * 100_000);
    same(m, null, "alarmAt");
    // Na het rinkelen is het moment openbaar (de wekker-gebeurtenis draagt dat tijdstip); daarvóór nooit.
    // Komt het getal toch voor, dan moet het een ander, openbaar tijdstip zijn dat toevallig gelijk valt (bijv. de deadline
    // van een minispel): het staat er dan ook nog als de eindtijd verschuift. Anders is het een lek.
    if (s.alarmAt !== null && !s.alarmRung) {
      const verschoven = projectAll(m, content);
      base.forEach((b, i) => {
        const at = b.indexOf(String(s.alarmAt));
        if (at >= 0 && !verschoven[i].includes(String(s.alarmAt)))
          throw new Error(`LEK (alarmAt als tekst) bij: ${b.slice(Math.max(0, at - 160), at + 40)}`);
      });
    }
    for (const b of base) expect(b.includes("alarmAt")).toBe(false);
  }
  // 2. Tokens, snapshots-inhoud, decks, gebruikte inhoud.
  {
    const m = clone();
    for (const p of Object.values(m.players)) p.token = `ander-${p.token}`;
    m.snapshots = m.snapshots.map((x) => x + " ");
    m.decks = { duel: m.decks.duel.slice().reverse(), group: m.decks.group.slice().reverse() };
    m.used = { woorden: [], vragen: [], opdrachten: [] };
    same(m, null, "tokens/snapshots/decks");
    for (const b of base) for (const p of Object.values(s.players)) expect(b.includes(p.token)).toBe(false);
  }
  // 3. Geheime kaarten van elke speler: zelfde aantal, ander soort → alleen de eigenaar ziet verschil.
  for (const id of s.order) {
    const p = s.players[id];
    if (p.jokers.length + p.jokerOffers.length + p.opdrachten.length === 0) continue;
    const m = clone();
    const mp = m.players[id];
    mp.jokers = mp.jokers.map((j) => ({ id: j.id + "x", type: ALL_JOKERS[(ALL_JOKERS.indexOf(j.type) + 1) % ALL_JOKERS.length] }));
    mp.jokerOffers = mp.jokerOffers.map((j) => ({ id: j.id + "x", type: ALL_JOKERS[(ALL_JOKERS.indexOf(j.type) + 3) % ALL_JOKERS.length] }));
    mp.opdrachten = mp.opdrachten.map((o) => ({ ...o, id: o.id + "x", textId: o.textId === "o01" ? "o02" : "o01" }));
    same(m, id, `kaarten van ${id}`);
  }
  // 4. Spelgeheimen.
  const g = s.activity?.game;
  if (g) {
    if (g.id === "omschrijf") {
      for (const pid of g.players) {
        const m = clone();
        const mg = m.activity!.game as typeof g;
        mg.words[pid] = mg.words[pid].slice().reverse();
        same(m, pid, `woorden van ${pid}`);
      }
    }
    if (g.id === "tijdlijn") {
      // Jaartallen van nog niet geplaatste kranten: verschuif alle jaartallen in de inhoud.
      // Geplaatste kaarten dragen hun jaartal in de state zelf, dus alleen geheimen kunnen verschillen.
      const shifted: ContentBank = { ...content, gebeurtenissen: content.gebeurtenissen.map((e) => ({ ...e, year: e.year + 3 })) };
      same(s, null, "tijdlijn-jaartallen", shifted);
    }
    if (g.id === "wievanons" && g.stage === "vote") {
      const r0 = g.rounds[g.rounds.length - 1];
      for (const pid of g.voters) {
        if (!r0.votes[pid] && !r0.predictions[pid]) continue;
        const m = clone();
        const mg = m.activity!.game as typeof g;
        const mr = mg.rounds[mg.rounds.length - 1];
        const other = g.voters.find((v) => v !== r0.votes[pid]) ?? pid;
        if (mr.votes[pid]) mr.votes[pid] = other;
        if (mr.predictions[pid]) mr.predictions[pid] = g.voters.find((v) => v !== r0.predictions[pid]) ?? pid;
        same(m, pid, `stem van ${pid}`);
      }
    }
    if (g.id === "pepernotenregen" && (g.stage === "countdown" || g.stage === "rain" || g.stage === "guess")) {
      for (const pid of Object.keys(g.guesses)) {
        const m = clone();
        (m.activity!.game as typeof g).guesses[pid] += 7;
        same(m, pid, `schatting van ${pid}`);
      }
      if (g.stage === "countdown") {
        const m = clone();
        (m.activity!.game as typeof g).count += 5;
        same(m, null, "aantal pepernoten");
      }
    }
  }
}

// ───────────────────────────── fuzz ─────────────────────────────

/** Speelt willekeurige spellen voor de seeds [from, to]; gooit bij de eerste geschonden invariant. */
export function fuzzRange(from: number, to: number) {
  const totals = new Map<string, number>();
  const games5 = ["omschrijf", "tijdlijn", "wievanons", "pakjestoren", "pepernotenregen"] as const;
  for (let seed = from; seed <= to; seed++) {
    const bot = seededRng(seed * 101 + 3); // alleen voor instellingen en bot-gedrag
    const players = 3 + Math.floor(bot.next() * 10);
    const settings: Partial<Settings> = {
      pakjes: 3 + Math.floor(bot.next() * 25),
      round2Minutes: ([10, 20, 30] as const)[Math.floor(bot.next() * 3)],
      duels: bot.next() < 0.75,
      layout: bot.next() < 0.5 ? "tafel" : "tv",
      games: games5.filter(() => bot.next() < 0.8),
    };
    const policy: BotPolicy = {
      rollChance: 0.5 + bot.next() * 0.5,
      jokerChance: bot.next() * 0.4,
      opdrachtChance: bot.next() * 0.2,
      chaos: bot.next() * 0.15,
      steer: false,
    };
    // Lek-controle: elke 5e stap bij elk 10e spel, anders elke 50e stap.
    const sim = new Sim({ seed, players, settings, leakEvery: seed % 10 === 0 ? 5 : 50 });
    const ended = playUntilEnd(sim, policy, 40_000);
    if (!ended) throw new Error(`spel ${seed} eindigde niet (fase ${sim.state.phase})`);
    for (const [k, v] of sim.coverage) totals.set(k, (totals.get(k) ?? 0) + v);
  }
  return totals;
}
