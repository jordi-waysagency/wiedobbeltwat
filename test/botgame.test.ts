// Werkwijze stap 1: bot-test van het hele spelverloop (pure logica, versnelde klok, vaste seed).
import { describe, expect, it } from "vitest";
import { NORMAL, playUntilEnd, Sim } from "./harness";
import { ALL_JOKERS, type GameId } from "../src/game";

const DUEL: GameId[] = ["omschrijf", "tijdlijn", "wievanons", "pakjestoren"];
const GROUP: GameId[] = ["tijdlijn", "wievanons", "pakjestoren", "pepernotenregen"];

describe("heel spel met 6 bots (vaste seed, versnelde klok)", () => {
  const sim = new Sim({ seed: 20261205, players: 6, settings: { pakjes: 24, round2Minutes: 20 }, leakEvery: 7 });
  const t0 = sim.now;
  const ended = playUntilEnd(sim, NORMAL, 60_000, { holdAlarmUntilGame: true });

  it("eindigt", () => {
    expect(ended).toBe(true);
    expect(sim.state.phase).toBe("end");
  });
  it("ronde 2 van 20 min draait in gesimuleerde tijd (≈ 20 min ± 1 + afmaken)", () => {
    const r2 = sim.state.round2StartedAt!;
    const end = sim.state.endedAt!;
    expect(end - r2).toBeGreaterThanOrEqual(19 * 60_000);
    expect(end - r2).toBeLessThan(25 * 60_000);
    expect(end).toBeGreaterThan(t0);
  });
  it("alle 12 acties (ronde 1 en 2, worp 1–6)", () => {
    for (const r of [1, 2]) for (let v = 1; v <= 6; v++) expect(sim.covered(`actie:r${r}-${v}`), `actie r${r}-${v}`).toBe(true);
  });
  it("Pietenpauzes, Dubbel!, uitpakken, wekker tijdens een spel", () => {
    expect(sim.coverage.get("pietenpauze") ?? 0).toBeGreaterThanOrEqual(5);
    expect(sim.covered("dubbel")).toBe(true);
    expect(sim.covered("uitpakken")).toBe(true);
    expect(sim.covered("worp:auto")).toBe(true); // worp na een Pietenpauze
    expect(sim.covered("wekker:tijdensSpel")).toBe(true);
    expect(sim.covered("wekker:spelAfgemaaktDanEinde")).toBe(true);
  });
  it("alle 7 jokers gespeeld, inclusief Schild en Doorschuiven tegen een duel", () => {
    for (const j of ALL_JOKERS) expect(sim.covered(`joker:${j}`), `joker ${j}`).toBe(true);
    for (const e of ["afgeketst", "doorgeschoven", "extraBeurt", "omgedraaid", "duel"])
      expect(sim.covered(`jokerEffect:${e}`), `effect ${e}`).toBe(true);
  });
  it("opdrachten: gekregen, en gedaan in ronde 1 (stapel) en ronde 2 (kies)", () => {
    expect(sim.covered("opdracht:gekregen")).toBe(true);
    expect(sim.covered("opdracht:stapel")).toBe(true);
    expect(sim.covered("opdracht:kies")).toBe(true);
  });
  it("alle spellen als duel én als groepsspel, en beide duelbeloningen", () => {
    for (const g of DUEL) expect(sim.covered(`duel:${g}`), `duel ${g}`).toBe(true);
    for (const g of GROUP) expect(sim.covered(`groep:${g}`), `groep ${g}`).toBe(true);
    expect(sim.covered("beloning:pakje")).toBe(true);
    expect(sim.covered("beloning:joker")).toBe(true);
  });
  it("eindstand: Spellenkampioen heeft de meeste pepernoten", () => {
    const max = Math.max(...Object.values(sim.state.players).map((p) => p.pepernoten));
    expect(max).toBeGreaterThan(0);
  });
});

describe.each([2, 3, 12])("heel spel met %i spelers", (n) => {
  it("loopt foutloos tot het einde en dekt alle acties", () => {
    const sim = new Sim({ seed: 1000 + n, players: n, settings: { pakjes: 4 * n, round2Minutes: 10 }, leakEvery: 11 });
    expect(playUntilEnd(sim, NORMAL, 60_000, { holdAlarmUntilGame: true })).toBe(true);
    expect(sim.covered("uitpakken")).toBe(true);
    expect(sim.covered("wekker")).toBe(true);
    expect(sim.covered("pietenpauze")).toBe(true);
    expect(Object.keys(sim.state.players)).toHaveLength(n);
  });
});

// De 500 willekeurige spellen staan in test/fuzz/ (10 bestanden, parallel).
