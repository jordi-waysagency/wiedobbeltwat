// Wie van ons? (duel en groep)
// Vraag op de tv; iedereen stemt geheim op iemand. Voorspellers (duel: de 2 duellers; groep: iedereen)
// voorspellen wie de meeste stemmen krijgt. Goed = jouw voorspelling hoort bij de (gedeelde) hoogste.
// Duel: precies één dueller goed → die wint; anders volgende vraag (max MAX_QUESTIONS, daarna lot).
// Groep: alle goede voorspellers winnen; de laatste wordt willekeurig gekozen uit de fout-voorspellers
// (wie niets voorspelde telt als fout).
import { vraagById, type ContentBank } from "../content";
import type { Mode, PlayerId } from "../types";
import { asObj, drawFresh, type MgResult, type MinigameDef } from "./types";

export const WIEVANONS = {
  voteMs: 25_000,
  revealMs: 5_000,
  maxQuestions: 3,
} as const;

interface QRound {
  questionId: string;
  votes: Record<PlayerId, PlayerId>;
  predictions: Record<PlayerId, PlayerId>;
  top: PlayerId[]; // pas gevuld bij onthulling
}

export interface WieVanOnsState {
  id: "wievanons";
  mode: Mode;
  voters: PlayerId[];
  predictors: PlayerId[];
  stage: "vote" | "reveal" | "done";
  deadline: number | null;
  rounds: QRound[];
  result: MgResult | null;
}

const cur = (s: WieVanOnsState) => s.rounds[s.rounds.length - 1];

function tally(r: QRound, voters: PlayerId[]): Record<PlayerId, number> {
  const t: Record<PlayerId, number> = {};
  for (const v of voters) {
    const target = r.votes[v];
    if (target && voters.includes(target)) t[target] = (t[target] ?? 0) + 1;
  }
  return t;
}

function reveal(s: WieVanOnsState, at: number) {
  const r = cur(s);
  const t = tally(r, s.voters);
  const max = Math.max(0, ...Object.values(t));
  r.top = max > 0 ? Object.keys(t).filter((k) => t[k] === max) : [];
  s.stage = "reveal";
  s.deadline = at + WIEVANONS.revealMs;
}

function newQuestion(s: WieVanOnsState, at: number, rng: { next(): number }, pool: string[], used: string[]) {
  const exclude = s.rounds.map((r) => r.questionId);
  s.rounds.push({ questionId: drawFresh(rng, pool, used, exclude), votes: {}, predictions: {}, top: [] });
  s.stage = "vote";
  s.deadline = at + WIEVANONS.voteMs;
}

function afterReveal(s: WieVanOnsState, at: number, rng: { next(): number }, pool: string[], used: string[]) {
  const r = cur(s);
  const correct = (p: PlayerId) => !!r.predictions[p] && r.top.includes(r.predictions[p]);
  if (s.mode === "duel") {
    const right = s.predictors.filter(correct);
    if (right.length === 1) {
      done(s, { winners: right, lastId: s.predictors.find((p) => p !== right[0]) ?? null });
    } else if (s.rounds.length < WIEVANONS.maxQuestions) {
      newQuestion(s, at, rng, pool, used);
    } else {
      // Na MAX vragen nog steeds gelijk: het lot (door de server) beslist.
      const w = s.predictors[Math.floor(rng.next() * s.predictors.length)];
      done(s, { winners: w ? [w] : [], lastId: s.predictors.find((p) => p !== w) ?? null });
    }
  } else {
    const winners = s.predictors.filter(correct);
    const wrong = s.predictors.filter((p) => !correct(p));
    const lastId = wrong.length ? wrong[Math.floor(rng.next() * wrong.length)] : null;
    done(s, { winners, lastId });
  }
}

function done(s: WieVanOnsState, result: MgResult) {
  s.stage = "done";
  s.deadline = null;
  s.result = result;
}

function everyoneIn(s: WieVanOnsState) {
  const r = cur(s);
  return s.voters.every((v) => r.votes[v]) && s.predictors.every((p) => r.predictions[p]);
}

export const wievanons: MinigameDef<WieVanOnsState> = {
  id: "wievanons",
  modes: ["duel", "group"],
  start(setup, ctx) {
    const s: WieVanOnsState = {
      id: "wievanons",
      mode: setup.mode,
      voters: setup.everyone.slice(),
      predictors: setup.players.slice(),
      stage: "vote",
      deadline: null,
      rounds: [],
      result: null,
    };
    newQuestion(s, ctx.now, ctx.rng, ctx.content.vragen.map((v) => v.id), ctx.used.vragen);
    return s;
  },
  input(s, by, input, ctx) {
    if (s.stage !== "vote") return "Er wordt nu niet gestemd.";
    const i = asObj(input);
    const target = String(i.target ?? "");
    if (!s.voters.includes(target)) return "Onbekende speler.";
    const r = cur(s);
    if (i.t === "vote") {
      if (!s.voters.includes(by)) return "Je stemt niet mee.";
      r.votes[by] = target;
    } else if (i.t === "predict") {
      if (!s.predictors.includes(by)) return "Je voorspelt niet mee.";
      r.predictions[by] = target;
    } else return "Onbekende invoer.";
    if (everyoneIn(s)) reveal(s, ctx.now);
    return null;
  },
  tick(s, ctx) {
    const pool = ctx.content.vragen.map((v) => v.id);
    while (s.deadline !== null && ctx.now >= s.deadline) {
      const at = s.deadline;
      if (s.stage === "vote") reveal(s, at);
      else if (s.stage === "reveal") afterReveal(s, at, ctx.rng, pool, ctx.used.vragen);
      else s.deadline = null;
    }
  },
  deadline: (s) => s.deadline,
  removePlayer(s, id, ctx) {
    if (s.stage === "done") return;
    const wasPredictor = s.predictors.includes(id);
    s.voters = s.voters.filter((p) => p !== id);
    s.predictors = s.predictors.filter((p) => p !== id);
    for (const r of s.rounds) {
      delete r.votes[id];
      delete r.predictions[id];
      for (const k of Object.keys(r.votes)) if (r.votes[k] === id) delete r.votes[k];
      for (const k of Object.keys(r.predictions)) if (r.predictions[k] === id) delete r.predictions[k];
      r.top = r.top.filter((p) => p !== id);
    }
    if (s.mode === "duel" && wasPredictor) {
      done(s, { winners: s.predictors.slice(0, 1), lastId: null });
    } else if (s.predictors.length === 0) {
      done(s, { winners: [], lastId: null });
    } else if (s.stage === "vote" && everyoneIn(s)) {
      reveal(s, ctx.now);
    }
  },
  view(s, viewer, content: ContentBank) {
    const r = cur(s);
    const revealed = s.stage !== "vote";
    return {
      id: s.id,
      mode: s.mode,
      stage: s.stage,
      deadline: s.deadline,
      question: vraagById(content, r.questionId)?.text ?? "?",
      questionNumber: s.rounds.length,
      voters: s.voters,
      predictors: s.predictors,
      // Wie heeft al iets ingevuld (niet wat).
      hasVoted: s.voters.filter((v) => r.votes[v]),
      hasPredicted: s.predictors.filter((p) => r.predictions[p]),
      myVote: viewer ? r.votes[viewer] ?? null : null,
      myPrediction: viewer ? r.predictions[viewer] ?? null : null,
      // Na de onthulling: alleen de telling (stemmen blijven anoniem) en de voorspellingen.
      tally: revealed ? tally(r, s.voters) : null,
      top: revealed ? r.top : null,
      predictions: revealed ? r.predictions : null,
      result: s.result,
    };
  },
};
