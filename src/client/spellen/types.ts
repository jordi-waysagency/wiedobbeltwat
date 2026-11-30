// Wat de telefoon en de tv per spel binnenkrijgen (activity.game). Spiegelt de view() van elk spel in
// src/game/minigames/*.ts. Alleen types: de spellogica zelf (met woorden en jaartallen) hoort niet in de bundel.
import type { MgResult } from "../../game/minigames/types";

export type Id = string;

export interface OmschrijfView {
  id: "omschrijf";
  players: Id[];
  describer: Id | null;
  stage: "ready" | "describe" | "done";
  deadline: number | null;
  guessed: Record<Id, boolean[]>;
  scores: Record<Id, number>;
  myWords: string[] | null;
  result: MgResult | null;
}

export interface TijdlijnLijn {
  cards: { headline: string; year: number }[];
  pending: { headline: string } | null;
  wrong: number;
  mine: boolean;
}
export interface TijdlijnView {
  id: "tijdlijn";
  mode: "duel" | "group";
  stage: "play" | "done";
  deadline: number | null;
  target: number;
  players: Id[];
  lines: Record<Id, TijdlijnLijn>;
  result: MgResult | null;
}

export interface WieVanOnsView {
  id: "wievanons";
  mode: "duel" | "group";
  stage: "vote" | "reveal" | "done";
  deadline: number | null;
  question: string;
  questionNumber: number;
  voters: Id[];
  predictors: Id[];
  hasVoted: Id[];
  hasPredicted: Id[];
  myVote: Id | null;
  myPrediction: Id | null;
  tally: Record<Id, number> | null;
  top: Id[] | null;
  predictions: Record<Id, Id> | null;
  result: MgResult | null;
}

export interface Blok { x: number; w: number }
export interface PakjestorenView {
  id: "pakjestoren";
  mode: "duel" | "group";
  stage: "countdown" | "play" | "done";
  deadline: number | null;
  players: Id[];
  towers: Record<Id, { blocks: Blok[]; fallen: boolean; height: number }>;
  result: MgResult | null;
}

export interface PepernotenView {
  id: "pepernotenregen";
  mode: "group";
  stage: "countdown" | "rain" | "guess" | "reveal" | "done";
  deadline: number | null;
  players: Id[];
  drops: { x: number; delay: number }[] | null;
  count: number | null;
  hasGuessed: Id[];
  myGuess: number | null;
  guesses: Record<Id, number> | null;
  result: MgResult | null;
}

export type SpelView = OmschrijfView | TijdlijnView | WieVanOnsView | PakjestorenView | PepernotenView;
