// Wat een client mag zien. WHITELIST: alleen velden die hier expliciet worden overgenomen gaan de deur uit.
// Nooit: alarmAt (verborgen eindtijd), tokens, snapshots, decks, gebruikte inhoud, of geheime kaarten
// (jokers/opdrachten) van anderen, of nog niet onthulde spelgeheimen (woorden, stemmen, schattingen, jaartallen).

import { defaultContent, opdrachtById, type ContentBank } from "./content";
import { currentUp, leftNeighbor } from "./engine";
import { gameDef } from "./minigames";
import type { FeedEvent, GameId, GameState, JokerType, Layout, Phase, PlayerId, RollInfo, Settings } from "./types";

export type Viewer = { kind: "tv" } | { kind: "player"; id: PlayerId };

export interface PublicPlayer {
  id: PlayerId;
  name: string;
  /** null = monogram. Foto ophalen via /foto/:code/:id?v=<photoVersion>. */
  photoVersion: number | null;
  pepernoten: number;
  online: boolean;
  isHost: boolean;
  /** Alleen aantallen; welke kaarten blijft geheim. */
  jokerCount: number;
  opdrachtCount: number;
  leftNeighbor: PlayerId | null;
}

export interface PublicActivity {
  kind: "duel" | "pause";
  stage: string;
  deadline: number;
  gameId: GameId | null;
  challengerId?: PlayerId;
  opponentId?: PlayerId | null;
  tiebreak?: boolean;
  winnerId?: PlayerId | null;
  loserId?: PlayerId | null;
  winners?: PlayerId[];
  lastId?: PlayerId | null;
  /** Projectie van het lopende spel (al gefilterd per kijker). */
  game: unknown;
}

export interface PrivateInfo {
  id: PlayerId;
  isHost: boolean;
  jokers: { id: string; type: JokerType }[];
  jokerOffers: { id: string; type: JokerType }[];
  opdrachten: { id: string; text: string }[];
  isUp: boolean;
}

export interface PublicState {
  code: string;
  phase: Phase;
  round: 0 | 1 | 2;
  settings: Settings;
  layout: Layout;
  hostId: PlayerId | null;
  starterId: PlayerId | null;
  order: PlayerId[];
  players: PublicPlayer[];
  direction: 1 | -1;
  pile: number | null;
  up: PlayerId | null;
  stalled: boolean;
  /** Pietenpauze staat klaar: de tik van de speler aan de beurt start hem. */
  pauseDue: boolean;
  lastRoll: RollInfo | null;
  activity: PublicActivity | null;
  /** Opdracht die de anderen nu keuren (de tekst is openbaar zodra hij gedaan is). */
  keuring: {
    id: string;
    playerId: PlayerId;
    text: string;
    ja: number;
    nee: number;
    /** Aantal keurders (online, zonder de houder). */
    keurders: number;
    /** Wie al gestemd heeft (niet wat). */
    gestemd: PlayerId[];
    deadline: number;
  } | null;
  alarmRung: boolean;
  canUndo: boolean;
  feed: FeedEvent[];
  seq: number;
  /** Alleen op het eindscherm. */
  standings: { champions: PlayerId[]; byPepernoten: { id: PlayerId; pepernoten: number }[] } | null;
  me: PrivateInfo | null;
}

export function project(s: GameState, viewer: Viewer, content: ContentBank = defaultContent): PublicState {
  const viewerId = viewer.kind === "player" && s.players[viewer.id] ? viewer.id : null;
  const players: PublicPlayer[] = s.order
    .filter((id) => s.players[id])
    .map((id) => {
      const p = s.players[id];
      return {
        id: p.id,
        name: p.name,
        photoVersion: p.photoVersion,
        pepernoten: p.pepernoten,
        online: p.online,
        isHost: p.id === s.hostId,
        jokerCount: p.jokers.length,
        opdrachtCount: p.opdrachten.length,
        leftNeighbor: leftNeighbor(s, p.id),
      };
    });

  let activity: PublicActivity | null = null;
  const a = s.activity;
  if (a) {
    const game = a.game ? gameDef(a.game).view(a.game, viewerId, content) : null;
    activity =
      a.kind === "duel"
        ? {
            kind: "duel",
            stage: a.stage,
            deadline: a.deadline,
            gameId: a.gameId,
            challengerId: a.challengerId,
            opponentId: a.opponentId,
            tiebreak: a.tiebreak,
            winnerId: a.winnerId,
            loserId: a.loserId,
            game,
          }
        : {
            kind: "pause",
            stage: a.stage,
            deadline: a.deadline,
            gameId: a.gameId,
            winners: a.winners.slice(),
            lastId: a.lastId,
            game,
          };
  }

  let me: PrivateInfo | null = null;
  if (viewerId) {
    const p = s.players[viewerId];
    me = {
      id: p.id,
      isHost: p.id === s.hostId,
      jokers: p.jokers.map((j) => ({ id: j.id, type: j.type })),
      jokerOffers: p.jokerOffers.map((j) => ({ id: j.id, type: j.type })),
      opdrachten: p.opdrachten.map((o) => ({ id: o.id, text: opdrachtById(content, o.textId)?.text ?? "?" })),
      isUp: s.phase === "turn" && currentUp(s) === p.id,
    };
  }

  let standings: PublicState["standings"] = null;
  if (s.phase === "end") {
    const by = players.map((p) => ({ id: p.id, pepernoten: p.pepernoten })).sort((x, y) => y.pepernoten - x.pepernoten);
    const max = by.length ? by[0].pepernoten : 0;
    standings = { champions: max > 0 ? by.filter((b) => b.pepernoten === max).map((b) => b.id) : [], byPepernoten: by };
  }

  return {
    code: s.code,
    phase: s.phase,
    round: s.round,
    settings: { ...s.settings, games: s.settings.games.slice() },
    layout: s.settings.layout,
    hostId: s.hostId,
    starterId: s.starterId,
    order: s.order.slice(),
    players,
    direction: s.direction,
    pile: s.round === 1 ? s.pile : null,
    up: s.phase === "turn" || s.phase === "activity" ? currentUp(s) : null,
    stalled: s.stalled,
    pauseDue: s.pause.due,
    lastRoll: s.lastRoll ? { ...s.lastRoll } : null,
    activity,
    keuring: projectKeuring(s, content),
    alarmRung: s.alarmRung,
    canUndo: s.snapshots.length > 0 && (s.phase === "turn" || s.phase === "activity" || s.phase === "unwrap"),
    feed: s.feed.map((e) => ({ ...e })),
    seq: s.seq,
    standings,
    me,
  };
}

function projectKeuring(s: GameState, content: ContentBank): PublicState["keuring"] {
  const k = s.keuring ?? null;
  if (!k) return null;
  const stemmen = Object.entries(k.votes).filter(([id]) => id !== k.playerId);
  return {
    id: k.id,
    playerId: k.playerId,
    text: opdrachtById(content, k.textId)?.text ?? "?",
    ja: stemmen.filter(([, v]) => v).length,
    nee: stemmen.filter(([, v]) => !v).length,
    keurders: s.order.filter((id) => id !== k.playerId && s.players[id]?.online).length,
    gestemd: stemmen.map(([id]) => id),
    deadline: k.deadline,
  };
}
