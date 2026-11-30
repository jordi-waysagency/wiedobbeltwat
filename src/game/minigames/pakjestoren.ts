// Pakjestoren (duel en groep)
// Boven je toren schuift een pakje heen en weer (animatie op de telefoon). Tik = laten vallen.
// De telefoon stuurt de positie (x) op het moment van tikken; de server rekent de overlap uit
// (wat uitsteekt valt eraf). Mis je helemaal, dan is je toren af. Hoogste toren na 30 s wint.
// Gelijk → breedste bovenste pakje → wie die hoogte het eerst haalde → lot.
import type { Mode, PlayerId } from "../types";
import { asObj, type MgResult, type MinigameDef } from "./types";

export const PAKJESTOREN = {
  countdownMs: 3_000,
  playMs: 30_000,
  baseWidth: 100,
  minWidth: 2, // smaller dan dit = mis
  snap: 1.5, // bijna perfect = perfect (fijn gevoel)
  minDropIntervalMs: 200,
  maxX: 300,
} as const;

interface Tower {
  blocks: { x: number; w: number }[]; // blocks[0] is de basis
  fallen: boolean;
  lastAt: number | null;
  lastDropAt: number | null;
}

export interface PakjestorenState {
  id: "pakjestoren";
  mode: Mode;
  players: PlayerId[];
  stage: "countdown" | "play" | "done";
  deadline: number | null;
  towers: Record<PlayerId, Tower>;
  result: MgResult | null;
}

const height = (t: Tower) => t.blocks.length - 1;
const top = (t: Tower) => t.blocks[t.blocks.length - 1];

function finish(s: PakjestorenState, rngNext: () => number) {
  s.stage = "done";
  s.deadline = null;
  const tie = new Map(s.players.map((p) => [p, rngNext()]));
  const ranked = s.players.slice().sort((a, b) => {
    const ta = s.towers[a];
    const tb = s.towers[b];
    if (height(tb) !== height(ta)) return height(tb) - height(ta);
    if (top(tb).w !== top(ta).w) return top(tb).w - top(ta).w;
    const la = ta.lastAt ?? Number.POSITIVE_INFINITY;
    const lb = tb.lastAt ?? Number.POSITIVE_INFINITY;
    if (la !== lb) return la - lb;
    return tie.get(a)! - tie.get(b)!;
  });
  const winner = ranked[0];
  const rest = ranked.slice(1);
  s.result = { winners: winner ? [winner] : [], lastId: rest.length ? rest[rest.length - 1] : null };
}

export const pakjestoren: MinigameDef<PakjestorenState> = {
  id: "pakjestoren",
  modes: ["duel", "group"],
  start(setup, ctx) {
    const towers: Record<PlayerId, Tower> = {};
    for (const p of setup.players) {
      towers[p] = { blocks: [{ x: 0, w: PAKJESTOREN.baseWidth }], fallen: false, lastAt: null, lastDropAt: null };
    }
    return {
      id: "pakjestoren",
      mode: setup.mode,
      players: setup.players.slice(),
      stage: "countdown",
      deadline: ctx.now + PAKJESTOREN.countdownMs,
      towers,
      result: null,
    };
  },
  input(s, by, input, ctx) {
    if (s.stage !== "play") return s.stage === "countdown" ? "Nog even wachten…" : "Het spel is al klaar.";
    const t = s.towers[by];
    if (!t) return "Je speelt niet mee.";
    if (t.fallen) return "Je toren is af.";
    const i = asObj(input);
    if (i.t !== "drop") return "Onbekende invoer.";
    let x = Number(i.x);
    if (!Number.isFinite(x)) return "Ongeldige positie.";
    if (t.lastDropAt !== null && ctx.now - t.lastDropAt < PAKJESTOREN.minDropIntervalMs) return "Rustig aan!";
    x = Math.max(-PAKJESTOREN.maxX, Math.min(PAKJESTOREN.maxX, x));
    t.lastDropAt = ctx.now;
    const prev = top(t);
    if (Math.abs(x - prev.x) <= PAKJESTOREN.snap) x = prev.x;
    const left = Math.max(x, prev.x);
    const right = Math.min(x + prev.w, prev.x + prev.w);
    const w = right - left;
    if (w < PAKJESTOREN.minWidth) {
      t.fallen = true;
    } else {
      t.blocks.push({ x: left, w });
      t.lastAt = ctx.now;
    }
    if (s.players.every((p) => s.towers[p].fallen)) finish(s, () => ctx.rng.next());
    return null;
  },
  tick(s, ctx) {
    while (s.deadline !== null && ctx.now >= s.deadline) {
      if (s.stage === "countdown") {
        s.stage = "play";
        s.deadline = s.deadline + PAKJESTOREN.playMs;
      } else if (s.stage === "play") {
        finish(s, () => ctx.rng.next());
      } else s.deadline = null;
    }
  },
  deadline: (s) => s.deadline,
  removePlayer(s, id, ctx) {
    if (!s.players.includes(id) || s.stage === "done") return;
    s.players = s.players.filter((p) => p !== id);
    delete s.towers[id];
    if (s.mode === "duel" || s.players.length <= 1 || s.players.every((p) => s.towers[p].fallen)) {
      finish(s, () => ctx.rng.next());
    }
  },
  view(s) {
    // Alles is openbaar: de tv spiegelt de torens.
    return {
      id: s.id,
      mode: s.mode,
      stage: s.stage,
      deadline: s.deadline,
      players: s.players,
      towers: Object.fromEntries(
        s.players.map((p) => [p, { blocks: s.towers[p].blocks, fallen: s.towers[p].fallen, height: height(s.towers[p]) }]),
      ),
      result: s.result,
    };
  },
};
