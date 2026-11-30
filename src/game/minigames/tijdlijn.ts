// Tijdlijn (duel en groep)
// Iedereen begint met 1 open kaart. Trek aan de krantenpers → nieuwe kop (jaartal geheim).
// Schuif hem op de juiste plek: goed = blijft liggen. Eerst TARGET kaarten wint, anders na de tijd de meeste.
// Gelijk → wie zijn laatste goede kaart het eerst plaatste.
import { gebeurtenisById, type ContentBank } from "../content";
import type { Mode, PlayerId } from "../types";
import { shuffle } from "../rng";
import { asObj, type MgResult, type MinigameDef } from "./types";

export const TIJDLIJN = {
  target: 5, // kaarten in je tijdlijn om te winnen: de startkaart + 4 goed geplaatste (besluit Jordi 30 nov)
  duelMs: 60_000,
  groupMs: 40_000, // Pietenpauze: 20–40 s
} as const;

interface Line {
  cards: { eventId: string; year: number }[]; // altijd oplopend gesorteerd
  pending: string | null; // eventId van de getrokken krant (jaartal geheim)
  seen: string[]; // al getrokken of in bezit, niet opnieuw trekken
  lastCorrectAt: number | null;
  wrong: number;
}

export interface TijdlijnState {
  id: "tijdlijn";
  mode: Mode;
  players: PlayerId[];
  stage: "play" | "done";
  deadline: number | null;
  lines: Record<PlayerId, Line>;
  result: MgResult | null;
}

function rank(s: TijdlijnState, rngNext: () => number): PlayerId[] {
  // Sorteer van beste naar slechtste: meeste kaarten, dan vroegste laatste plaatsing, dan random.
  const tiebreak = new Map(s.players.map((p) => [p, rngNext()]));
  return s.players.slice().sort((a, b) => {
    const la = s.lines[a];
    const lb = s.lines[b];
    if (lb.cards.length !== la.cards.length) return lb.cards.length - la.cards.length;
    const ta = la.lastCorrectAt ?? Number.POSITIVE_INFINITY;
    const tb = lb.lastCorrectAt ?? Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    return tiebreak.get(a)! - tiebreak.get(b)!;
  });
}

function finish(s: TijdlijnState, rngNext: () => number, firstToTarget: PlayerId | null) {
  s.stage = "done";
  s.deadline = null;
  for (const p of s.players) s.lines[p].pending = null;
  const order = rank(s, rngNext);
  const winner = firstToTarget ?? order[0];
  const rest = order.filter((p) => p !== winner);
  s.result = { winners: winner ? [winner] : [], lastId: rest.length ? rest[rest.length - 1] : null };
}

export const tijdlijn: MinigameDef<TijdlijnState> = {
  id: "tijdlijn",
  modes: ["duel", "group"],
  start(setup, ctx) {
    const all = ctx.content.gebeurtenissen;
    const lines: Record<PlayerId, Line> = {};
    let deck = shuffle(ctx.rng, all.map((e) => e.id));
    for (const p of setup.players) {
      if (deck.length === 0) deck = shuffle(ctx.rng, all.map((e) => e.id));
      const eventId = deck.pop()!;
      const ev = all.find((e) => e.id === eventId)!;
      lines[p] = { cards: [{ eventId, year: ev.year }], pending: null, seen: [eventId], lastCorrectAt: null, wrong: 0 };
    }
    return {
      id: "tijdlijn",
      mode: setup.mode,
      players: setup.players.slice(),
      stage: "play",
      deadline: ctx.now + (setup.mode === "duel" ? TIJDLIJN.duelMs : TIJDLIJN.groupMs),
      lines,
      result: null,
    };
  },
  input(s, by, input, ctx) {
    if (s.stage !== "play") return "Het spel is al klaar.";
    const line = s.lines[by];
    if (!line) return "Je speelt niet mee.";
    const i = asObj(input);
    if (i.t === "pull") {
      if (line.pending) return "Leg eerst je krant neer.";
      const options = ctx.content.gebeurtenissen.filter((e) => !line.seen.includes(e.id));
      if (options.length === 0) return "De krantenpers is leeg.";
      const ev = options[Math.floor(ctx.rng.next() * options.length)];
      line.pending = ev.id;
      line.seen.push(ev.id);
      return null;
    }
    if (i.t === "place") {
      if (!line.pending) return "Trek eerst aan de krantenpers.";
      const idx = Number(i.index);
      if (!Number.isInteger(idx) || idx < 0 || idx > line.cards.length) return "Onbekende plek.";
      const ev = gebeurtenisById(ctx.content, line.pending);
      line.pending = null;
      if (!ev) return null;
      const before = line.cards[idx - 1];
      const after = line.cards[idx];
      const ok = (!before || before.year <= ev.year) && (!after || ev.year <= after.year);
      if (ok) {
        line.cards.splice(idx, 0, { eventId: ev.id, year: ev.year });
        line.lastCorrectAt = ctx.now;
        if (line.cards.length >= TIJDLIJN.target) finish(s, () => ctx.rng.next(), by);
      } else {
        line.wrong += 1;
      }
      return null;
    }
    return "Onbekende invoer.";
  },
  tick(s, ctx) {
    if (s.stage === "play" && s.deadline !== null && ctx.now >= s.deadline) finish(s, () => ctx.rng.next(), null);
  },
  deadline: (s) => (s.stage === "play" ? s.deadline : null),
  removePlayer(s, id, ctx) {
    if (!s.players.includes(id) || s.stage === "done") return;
    s.players = s.players.filter((p) => p !== id);
    delete s.lines[id];
    if (s.mode === "duel" || s.players.length <= 1) finish(s, () => ctx.rng.next(), s.mode === "duel" ? s.players[0] ?? null : null);
  },
  view(s, viewer, content: ContentBank) {
    const lines: Record<string, unknown> = {};
    for (const p of s.players) {
      const l = s.lines[p];
      const pend = l.pending ? gebeurtenisById(content, l.pending) : null;
      lines[p] = {
        // Geplaatste kaarten zijn open (kop + jaartal).
        cards: l.cards.map((c) => ({ headline: gebeurtenisById(content, c.eventId)?.headline ?? "?", year: c.year })),
        // De getrokken krant: kop is openbaar (rolt uit de pers op tv), jaartal NOOIT.
        pending: pend ? { headline: pend.headline } : null,
        wrong: l.wrong,
        mine: viewer === p,
      };
    }
    return { id: s.id, mode: s.mode, stage: s.stage, deadline: s.deadline, target: TIJDLIJN.target, players: s.players, lines, result: s.result };
  },
};
