// Omschrijf het! (alleen duel)
// Dueller 1 draait zijn kaart om (5 woorden), omschrijft 30 s, tikt af wat geraden is. Dan dueller 2.
// Meeste goed wint; gelijk → Pakjestoren beslist. Tv ziet nooit de woorden, alleen de vakjes.
import { woordById, type ContentBank } from "../content";
import type { PlayerId } from "../types";
import { asObj, drawFresh, type MgResult, type MinigameDef } from "./types";

export const OMSCHRIJF = {
  words: 5,
  readyMs: 10_000, // tijd om de kaart om te draaien; daarna gaat hij vanzelf
  describeMs: 30_000,
} as const;

export interface OmschrijfState {
  id: "omschrijf";
  players: PlayerId[];
  turn: number; // index in players
  stage: "ready" | "describe" | "done";
  deadline: number | null;
  words: Record<PlayerId, string[]>;
  guessed: Record<PlayerId, boolean[]>;
  result: MgResult | null;
}

function nextTurnOrFinish(s: OmschrijfState, now: number) {
  if (s.turn + 1 < s.players.length) {
    s.turn += 1;
    s.stage = "ready";
    s.deadline = now + OMSCHRIJF.readyMs;
  } else {
    finish(s);
  }
}

function score(s: OmschrijfState, id: PlayerId) {
  return (s.guessed[id] ?? []).filter(Boolean).length;
}

function finish(s: OmschrijfState) {
  s.stage = "done";
  s.deadline = null;
  const [a, b] = s.players;
  if (b === undefined) {
    s.result = { winners: a ? [a] : [], lastId: null };
    return;
  }
  const sa = score(s, a);
  const sb = score(s, b);
  if (sa === sb) s.result = { winners: [], lastId: null, tie: "pakjestoren" };
  else s.result = sa > sb ? { winners: [a], lastId: b } : { winners: [b], lastId: a };
}

export const omschrijf: MinigameDef<OmschrijfState> = {
  id: "omschrijf",
  modes: ["duel"],
  start(setup, ctx) {
    const pool = ctx.content.woorden.map((w) => w.id);
    const words: Record<PlayerId, string[]> = {};
    const guessed: Record<PlayerId, boolean[]> = {};
    const taken: string[] = [];
    for (const p of setup.players) {
      words[p] = [];
      for (let i = 0; i < OMSCHRIJF.words; i++) {
        const id = drawFresh(ctx.rng, pool, ctx.used.woorden, taken);
        taken.push(id);
        words[p].push(id);
      }
      guessed[p] = new Array(OMSCHRIJF.words).fill(false);
    }
    return {
      id: "omschrijf",
      players: setup.players.slice(0, 2),
      turn: 0,
      stage: "ready",
      deadline: ctx.now + OMSCHRIJF.readyMs,
      words,
      guessed,
      result: null,
    };
  },
  input(s, by, input, ctx) {
    const i = asObj(input);
    const current = s.players[s.turn];
    if (s.stage === "done") return "Het spel is al klaar.";
    if (by !== current) return "Je bent nu niet aan de beurt om te omschrijven.";
    switch (i.t) {
      case "reveal":
        if (s.stage !== "ready") return "De kaart is al omgedraaid.";
        s.stage = "describe";
        s.deadline = ctx.now + OMSCHRIJF.describeMs;
        return null;
      case "toggle": {
        if (s.stage !== "describe") return "Draai eerst je kaart om.";
        const idx = Number(i.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= OMSCHRIJF.words) return "Onbekend woord.";
        s.guessed[by][idx] = !s.guessed[by][idx];
        if (s.guessed[by].every(Boolean)) nextTurnOrFinish(s, ctx.now);
        return null;
      }
      case "done":
        if (s.stage !== "describe") return "Draai eerst je kaart om.";
        nextTurnOrFinish(s, ctx.now);
        return null;
      default:
        return "Onbekende invoer.";
    }
  },
  tick(s, ctx) {
    // Een lus: bij een flinke klokstap kunnen meerdere deadlines tegelijk verlopen.
    while (s.deadline !== null && ctx.now >= s.deadline) {
      if (s.stage === "ready") {
        s.stage = "describe";
        s.deadline = s.deadline + OMSCHRIJF.describeMs;
      } else if (s.stage === "describe") {
        const at = s.deadline;
        nextTurnOrFinish(s, at);
      } else {
        s.deadline = null;
      }
    }
  },
  deadline: (s) => s.deadline,
  removePlayer(s, id) {
    if (!s.players.includes(id) || s.stage === "done") return;
    const other = s.players.find((p) => p !== id);
    s.stage = "done";
    s.deadline = null;
    s.result = { winners: other ? [other] : [], lastId: null };
  },
  view(s, viewer, content: ContentBank) {
    const current = s.players[s.turn] ?? null;
    const showWordsTo = viewer && s.players.includes(viewer) ? viewer : null;
    return {
      id: s.id,
      players: s.players,
      describer: current,
      stage: s.stage,
      deadline: s.deadline,
      guessed: s.guessed,
      scores: Object.fromEntries(s.players.map((p) => [p, score(s, p)])),
      // Alleen je eigen kaart, en pas als je hem hebt omgedraaid (of als je al geweest bent).
      myWords:
        showWordsTo &&
        (s.players.indexOf(showWordsTo) < s.turn || (showWordsTo === current && s.stage === "describe") || s.stage === "done")
          ? s.words[showWordsTo].map((id) => woordById(content, id)?.text ?? "?")
          : null,
      result: s.result,
    };
  },
};
