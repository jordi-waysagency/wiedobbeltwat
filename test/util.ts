import { seededRng, type Rng } from "../src/game";
import { Sim } from "./harness";

/** Random die je kunt sturen: eerst de waarden uit de wachtrij, daarna een vaste seed. */
export class RiggedRng implements Rng {
  queue: number[] = [];
  private fallback = seededRng(42);
  next() {
    return this.queue.length ? this.queue.shift()! : this.fallback.next();
  }
  /** Volgende dobbelworp wordt `v` (1–6). */
  die(...vs: number[]) {
    for (const v of vs) this.queue.push((v - 1) / 6 + 0.01);
    return this;
  }
}

/** Sim met gestuurde random, gestart in ronde 1. */
export function startedSim(players = 4, settings: ConstructorParameters<typeof Sim>[0]["settings"] = {}) {
  const sim = new Sim({ seed: 7, players, settings: { pakjes: 10, ...settings } });
  const rig = new RiggedRng();
  sim.rng = rig;
  const err = sim.act(sim.host(), { type: "startGame" });
  if (err) throw new Error(err);
  return { sim, rig };
}

/** Speel ronde 1 snel leeg (stapel → 0, via de spelleider-correctie) en start ronde 2. */
export function toRound2(sim: Sim) {
  while (sim.state.pile > 0) sim.act(sim.host(), { type: "adjustPile", delta: -1 });
  if (sim.state.phase !== "unwrap") throw new Error("geen uitpak-moment");
  sim.act(sim.host(), { type: "continue" });
}

export function up(sim: Sim) {
  return sim.state.extraTurns[0] ?? sim.state.up!;
}

export function giveJoker(sim: Sim, id: string, type: import("../src/game").JokerType) {
  const s = structuredClone(sim.state);
  s.players[id].jokers.push({ id: `test-${type}-${s.nextId++}`, type });
  sim.state = { ...s, snapshots: sim.state.snapshots };
  return s.players[id].jokers[s.players[id].jokers.length - 1].id;
}

export function patch(sim: Sim, fn: (s: import("../src/game").GameState) => void) {
  const s = structuredClone(sim.state);
  fn(s);
  sim.state = s;
}
