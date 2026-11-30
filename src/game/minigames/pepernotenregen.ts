// Pepernotenregen (alleen groep, snel)
// Aftellen → 3 s regen (tv én telefoons, zelfde druppels, door de server bepaald) → schatten → onthulling.
// Dichtstbij wint (gelijk = samen winnen); verst weg krijgt de opdracht (gelijk = lot).
// Wie niets invult, telt als verst weg.
import type { Mode, PlayerId } from "../types";
import { randInt } from "../rng";
import { asObj, type MgResult, type MinigameDef } from "./types";

export const PEPERNOTENREGEN = {
  countdownMs: 3_000,
  rainMs: 3_000,
  guessMs: 12_000,
  revealMs: 5_000,
  min: 12,
  max: 45,
} as const;

export interface PepernotenregenState {
  id: "pepernotenregen";
  mode: Mode;
  players: PlayerId[];
  stage: "countdown" | "rain" | "guess" | "reveal" | "done";
  deadline: number | null;
  count: number;
  /** x in [0,1], vertraging in ms binnen de regen. Lengte = count. */
  drops: { x: number; delay: number }[];
  guesses: Record<PlayerId, number>;
  result: MgResult | null;
}

function computeResult(s: PepernotenregenState, rngNext: () => number): MgResult {
  const dist = (p: PlayerId) => (p in s.guesses ? Math.abs(s.guesses[p] - s.count) : Number.POSITIVE_INFINITY);
  const finite = s.players.filter((p) => Number.isFinite(dist(p)));
  if (finite.length === 0) return { winners: [], lastId: null };
  const best = Math.min(...finite.map(dist));
  const winners = finite.filter((p) => dist(p) === best);
  const losers = s.players.filter((p) => !winners.includes(p));
  if (losers.length === 0) return { winners, lastId: null };
  const worst = Math.max(...losers.map(dist));
  const worstOnes = losers.filter((p) => dist(p) === worst);
  return { winners, lastId: worstOnes[Math.floor(rngNext() * worstOnes.length)] };
}

export const pepernotenregen: MinigameDef<PepernotenregenState> = {
  id: "pepernotenregen",
  modes: ["group"],
  start(setup, ctx) {
    const count = randInt(ctx.rng, PEPERNOTENREGEN.min, PEPERNOTENREGEN.max);
    const drops = Array.from({ length: count }, () => ({
      x: Math.round(ctx.rng.next() * 1000) / 1000,
      delay: Math.floor(ctx.rng.next() * (PEPERNOTENREGEN.rainMs - 600)),
    }));
    return {
      id: "pepernotenregen",
      mode: setup.mode,
      players: setup.players.slice(),
      stage: "countdown",
      deadline: ctx.now + PEPERNOTENREGEN.countdownMs,
      count,
      drops,
      guesses: {},
      result: null,
    };
  },
  input(s, by, input, ctx) {
    if (s.stage !== "guess") return "Je kunt nu niet schatten.";
    if (!s.players.includes(by)) return "Je speelt niet mee.";
    const i = asObj(input);
    if (i.t !== "guess") return "Onbekende invoer.";
    const n = Number(i.n);
    if (!Number.isInteger(n) || n < 0 || n > 999) return "Vul een getal in.";
    s.guesses[by] = n;
    if (s.players.every((p) => p in s.guesses)) {
      s.stage = "reveal";
      s.deadline = ctx.now + PEPERNOTENREGEN.revealMs;
      s.result = computeResult(s, () => ctx.rng.next());
    }
    return null;
  },
  tick(s, ctx) {
    while (s.deadline !== null && ctx.now >= s.deadline) {
      const at = s.deadline;
      if (s.stage === "countdown") {
        s.stage = "rain";
        s.deadline = at + PEPERNOTENREGEN.rainMs;
      } else if (s.stage === "rain") {
        s.stage = "guess";
        s.deadline = at + PEPERNOTENREGEN.guessMs;
      } else if (s.stage === "guess") {
        s.stage = "reveal";
        s.deadline = at + PEPERNOTENREGEN.revealMs;
        s.result = computeResult(s, () => ctx.rng.next());
      } else if (s.stage === "reveal") {
        s.stage = "done";
        s.deadline = null;
      } else s.deadline = null;
    }
  },
  deadline: (s) => s.deadline,
  removePlayer(s, id, ctx) {
    if (!s.players.includes(id) || s.stage === "done") return;
    s.players = s.players.filter((p) => p !== id);
    delete s.guesses[id];
    if (s.result) s.result = computeResult(s, () => ctx.rng.next());
    if (s.players.length === 0) {
      s.stage = "done";
      s.deadline = null;
      s.result = { winners: [], lastId: null };
    }
  },
  view(s, viewer) {
    const raining = s.stage !== "countdown";
    const revealed = s.stage === "reveal" || s.stage === "done";
    return {
      id: s.id,
      mode: s.mode,
      stage: s.stage,
      deadline: s.deadline,
      players: s.players,
      // De druppels zijn nodig om te tekenen; het getal zelf pas bij de onthulling.
      drops: raining ? s.drops : null,
      count: revealed ? s.count : null,
      hasGuessed: s.players.filter((p) => p in s.guesses),
      myGuess: viewer && viewer in s.guesses ? s.guesses[viewer] : null,
      guesses: revealed ? s.guesses : null,
      result: revealed ? s.result : null,
    };
  },
};
