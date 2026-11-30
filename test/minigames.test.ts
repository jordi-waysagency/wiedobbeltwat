// Spellen los getest: toestandsmachine, timers, score en gelijkspel-regels.
import { describe, expect, it } from "vitest";
import { defaultContent, seededRng, T } from "../src/game";
import { omschrijf, OMSCHRIJF } from "../src/game/minigames/omschrijf";
import { tijdlijn, TIJDLIJN } from "../src/game/minigames/tijdlijn";
import { wievanons, WIEVANONS } from "../src/game/minigames/wievanons";
import { pakjestoren, PAKJESTOREN } from "../src/game/minigames/pakjestoren";
import { pepernotenregen, PEPERNOTENREGEN } from "../src/game/minigames/pepernotenregen";
import type { MgCtx } from "../src/game/minigames";
import { giveJoker, startedSim } from "./util";

function ctx(now = 0, seed = 1): MgCtx {
  return { now, rng: seededRng(seed), content: defaultContent, used: { woorden: [], vragen: [], opdrachten: [] } };
}
const at = (c: MgCtx, now: number) => ({ ...c, now });

describe("Omschrijf het!", () => {
  it("5 woorden per dueller, geen overlap; meeste goed wint", () => {
    const c = ctx();
    const s = omschrijf.start({ mode: "duel", players: ["a", "b"], everyone: ["a", "b", "c"] }, c);
    expect(s.words.a).toHaveLength(5);
    expect(new Set([...s.words.a, ...s.words.b]).size).toBe(10);
    expect(omschrijf.input(s, "b", { t: "reveal" }, c)).toMatch(/niet aan de beurt/);
    omschrijf.input(s, "a", { t: "reveal" }, c);
    omschrijf.input(s, "a", { t: "toggle", index: 0 }, c);
    omschrijf.input(s, "a", { t: "toggle", index: 1 }, c);
    omschrijf.tick(s, at(c, OMSCHRIJF.describeMs + 1)); // tijd op → b klaarzetten
    expect(s.stage).toBe("ready");
    omschrijf.tick(s, at(c, OMSCHRIJF.describeMs + OMSCHRIJF.readyMs + 2)); // b draait niet om → gaat vanzelf
    expect(s.stage).toBe("describe");
    omschrijf.input(s, "b", { t: "toggle", index: 3 }, c);
    omschrijf.input(s, "b", { t: "done" }, c);
    expect(s.result).toEqual({ winners: ["a"], lastId: "b" });
  });
  it("tv en tegenstander zien nooit de woorden", () => {
    const c = ctx();
    const s = omschrijf.start({ mode: "duel", players: ["a", "b"], everyone: ["a", "b"] }, c);
    omschrijf.input(s, "a", { t: "reveal" }, c);
    const tv = JSON.stringify(omschrijf.view(s, null, defaultContent));
    const b = JSON.stringify(omschrijf.view(s, "b", defaultContent));
    const a = omschrijf.view(s, "a", defaultContent) as { myWords: string[] };
    for (const w of a.myWords) {
      expect(tv).not.toContain(`"${w}"`);
      expect(b).not.toContain(`"${w}"`);
    }
  });
  it("gelijk → Pakjestoren beslist (in de engine)", () => {
    const { sim } = startedSim(4, { games: ["omschrijf"] }); // Pakjestoren beslist ook als hij uit de rotatie is
    const [a, b] = sim.state.order;
    giveJoker(sim, a, "uitdaging");
    sim.act(a, { type: "playJoker", cardId: sim.state.players[a].jokers[0].id, targetId: b });
    sim.advance(T.duelIntro);
    const act = () => sim.state.activity!;
    expect(act().game?.id).toBe("omschrijf");
    // Niemand tikt iets af → 0–0 → gelijk.
    for (let i = 0; i < 20 && act().game?.id === "omschrijf"; i++) sim.advance(10_000);
    const a2 = act();
    expect(a2.kind === "duel" && a2.tiebreak).toBe(true);
    expect(a2.game?.id).toBe("pakjestoren");
  });
});

describe("Tijdlijn", () => {
  it("goed geplaatst blijft liggen, fout verdwijnt; jaartal pas zichtbaar na plaatsen", () => {
    const c = ctx();
    const s = tijdlijn.start({ mode: "duel", players: ["a", "b"], everyone: ["a", "b"] }, c);
    expect(s.lines.a.cards).toHaveLength(1);
    tijdlijn.input(s, "a", { t: "pull" }, c);
    const pending = defaultContent.gebeurtenissen.find((e) => e.id === s.lines.a.pending)!;
    const view = tijdlijn.view(s, "a", defaultContent) as { lines: Record<string, { pending: Record<string, unknown> | null }> };
    expect(view.lines.a.pending).toEqual({ headline: pending.headline }); // geen jaartal
    const right = s.lines.a.cards[0].year <= pending.year ? 1 : 0;
    tijdlijn.input(s, "a", { t: "place", index: right }, c);
    expect(s.lines.a.cards).toHaveLength(2);
    tijdlijn.input(s, "a", { t: "pull" }, c);
    const p2 = defaultContent.gebeurtenissen.find((e) => e.id === s.lines.a.pending)!;
    // Kies bewust een foute plek.
    const correct = s.lines.a.cards.findIndex((x) => x.year > p2.year);
    const wrongIdx = (correct < 0 ? s.lines.a.cards.length : correct) === 0 ? s.lines.a.cards.length : 0;
    tijdlijn.input(s, "a", { t: "place", index: wrongIdx }, c);
    expect(s.lines.a.cards).toHaveLength(2);
    expect(s.lines.a.wrong).toBe(1);
  });
  it(`eerst ${TIJDLIJN.target} kaarten wint meteen`, () => {
    const c = ctx();
    const s = tijdlijn.start({ mode: "group", players: ["a", "b", "c"], everyone: ["a", "b", "c"] }, c);
    for (let i = 0; i < 10 && s.stage === "play"; i++) {
      tijdlijn.input(s, "b", { t: "pull" }, c);
      const ev = defaultContent.gebeurtenissen.find((e) => e.id === s.lines.b.pending);
      if (!ev) break;
      const idx = s.lines.b.cards.findIndex((x) => x.year > ev.year);
      tijdlijn.input(s, "b", { t: "place", index: idx < 0 ? s.lines.b.cards.length : idx }, c);
    }
    expect(s.stage).toBe("done");
    expect(s.result?.winners).toEqual(["b"]);
    expect(s.result?.lastId).not.toBe("b");
  });
  it("na de tijd: meeste kaarten; gelijk → wie het snelst plaatste", () => {
    const c = ctx();
    const s = tijdlijn.start({ mode: "duel", players: ["a", "b"], everyone: ["a", "b"] }, c);
    s.lines.a.cards.push({ eventId: "x", year: 3000 });
    s.lines.a.lastCorrectAt = 5_000;
    s.lines.b.cards.push({ eventId: "y", year: 3000 });
    s.lines.b.lastCorrectAt = 3_000;
    tijdlijn.tick(s, at(c, TIJDLIJN.duelMs));
    expect(s.result).toEqual({ winners: ["b"], lastId: "a" });
  });
});

describe("Wie van ons?", () => {
  it("duel: precies één dueller goed → die wint", () => {
    const c = ctx();
    const s = wievanons.start({ mode: "duel", players: ["a", "b"], everyone: ["a", "b", "c", "d"] }, c);
    for (const v of ["a", "b", "c", "d"]) wievanons.input(s, v, { t: "vote", target: "c" }, c);
    wievanons.input(s, "a", { t: "predict", target: "c" }, c);
    wievanons.input(s, "b", { t: "predict", target: "d" }, c);
    expect(s.stage).toBe("reveal"); // iedereen ingevuld → meteen onthullen
    wievanons.tick(s, at(c, WIEVANONS.revealMs));
    expect(s.result).toEqual({ winners: ["a"], lastId: "b" });
  });
  it("duel: beiden goed → volgende vraag; na 3 vragen beslist het lot", () => {
    const c = ctx();
    const s = wievanons.start({ mode: "duel", players: ["a", "b"], everyone: ["a", "b", "c"] }, c);
    let now = 0;
    for (let q = 0; q < WIEVANONS.maxQuestions; q++) {
      expect(s.stage).toBe("vote");
      for (const v of ["a", "b", "c"]) wievanons.input(s, v, { t: "vote", target: "c" }, at(c, now));
      wievanons.input(s, "a", { t: "predict", target: "c" }, at(c, now));
      wievanons.input(s, "b", { t: "predict", target: "c" }, at(c, now));
      now += WIEVANONS.revealMs;
      wievanons.tick(s, at(c, now));
    }
    expect(s.stage).toBe("done");
    expect(s.rounds).toHaveLength(3);
    expect(new Set(s.rounds.map((r) => r.questionId)).size).toBe(3);
    expect(s.result?.winners).toHaveLength(1);
  });
  it("groep: goede voorspellers delen de winst; laatste uit de fout-voorspellers", () => {
    const c = ctx();
    const all = ["a", "b", "c", "d"];
    const s = wievanons.start({ mode: "group", players: all, everyone: all }, c);
    for (const v of all) wievanons.input(s, v, { t: "vote", target: v === "a" ? "b" : "a" }, c);
    // a krijgt 3 stemmen
    wievanons.input(s, "a", { t: "predict", target: "a" }, c);
    wievanons.input(s, "b", { t: "predict", target: "a" }, c);
    wievanons.input(s, "c", { t: "predict", target: "b" }, c);
    wievanons.tick(s, at(c, WIEVANONS.voteMs + WIEVANONS.revealMs));
    expect(s.result?.winners.sort()).toEqual(["a", "b"]);
    expect(["c", "d"]).toContain(s.result?.lastId); // d voorspelde niets = fout
  });
  it("stemmen blijven anoniem, ook na de onthulling (alleen de telling)", () => {
    const c = ctx();
    const all = ["a", "b", "c"];
    const s = wievanons.start({ mode: "group", players: all, everyone: all }, c);
    wievanons.input(s, "a", { t: "vote", target: "b" }, c);
    const before = wievanons.view(s, "c", defaultContent) as Record<string, unknown>;
    expect(before.tally).toBeNull();
    expect(before.myVote).toBeNull();
    wievanons.tick(s, at(c, WIEVANONS.voteMs));
    const after = wievanons.view(s, "c", defaultContent) as Record<string, unknown>;
    expect(after.tally).toEqual({ b: 1 });
    expect(JSON.stringify(after)).not.toContain('"votes"');
  });
});

describe("Pakjestoren", () => {
  it("wat uitsteekt valt eraf; helemaal mis = toren af", () => {
    const c = ctx();
    const s = pakjestoren.start({ mode: "duel", players: ["a", "b"], everyone: ["a", "b"] }, c);
    expect(pakjestoren.input(s, "a", { t: "drop", x: 0 }, c)).toMatch(/wachten/);
    pakjestoren.tick(s, at(c, PAKJESTOREN.countdownMs));
    const c2 = at(c, PAKJESTOREN.countdownMs + 1000);
    pakjestoren.input(s, "a", { t: "drop", x: 30 }, c2);
    expect(s.towers.a.blocks.at(-1)).toEqual({ x: 30, w: 70 });
    pakjestoren.input(s, "a", { t: "drop", x: 30.8 }, at(c, PAKJESTOREN.countdownMs + 2000)); // bijna perfect = perfect
    expect(s.towers.a.blocks.at(-1)).toEqual({ x: 30, w: 70 });
    pakjestoren.input(s, "a", { t: "drop", x: 200 }, at(c, PAKJESTOREN.countdownMs + 3000));
    expect(s.towers.a.fallen).toBe(true);
    expect(pakjestoren.input(s, "a", { t: "drop", x: 0 }, at(c, PAKJESTOREN.countdownMs + 4000))).toMatch(/af/);
  });
  it("hoogste wint; gelijk → breedste bovenste pakje", () => {
    const c = ctx();
    const s = pakjestoren.start({ mode: "group", players: ["a", "b", "c"], everyone: ["a", "b", "c"] }, c);
    pakjestoren.tick(s, at(c, PAKJESTOREN.countdownMs));
    let t = PAKJESTOREN.countdownMs;
    const drop = (p: string, x: number) => pakjestoren.input(s, p, { t: "drop", x }, at(c, (t += 300)));
    drop("a", 10);
    drop("b", 5);
    drop("c", 40);
    pakjestoren.tick(s, at(c, PAKJESTOREN.countdownMs + PAKJESTOREN.playMs));
    expect(s.result).toEqual({ winners: ["b"], lastId: "c" });
  });
});

describe("Pepernotenregen", () => {
  it("dichtstbij wint (gelijk = samen), verst weg krijgt de opdracht; niet invullen = verst", () => {
    const c = ctx();
    const s = pepernotenregen.start({ mode: "group", players: ["a", "b", "c", "d"], everyone: ["a", "b", "c", "d"] }, c);
    expect(s.drops).toHaveLength(s.count);
    expect(s.count).toBeGreaterThanOrEqual(PEPERNOTENREGEN.min);
    expect((pepernotenregen.view(s, null, defaultContent) as { drops: unknown }).drops).toBeNull(); // pas bij de regen
    pepernotenregen.tick(s, at(c, PEPERNOTENREGEN.countdownMs + PEPERNOTENREGEN.rainMs));
    expect(s.stage).toBe("guess");
    pepernotenregen.input(s, "a", { t: "guess", n: s.count + 2 }, c);
    pepernotenregen.input(s, "b", { t: "guess", n: s.count - 2 }, c);
    pepernotenregen.input(s, "c", { t: "guess", n: s.count + 9 }, c);
    pepernotenregen.tick(s, at(c, 60_000));
    expect(s.stage).toBe("done");
    expect(s.result?.winners.sort()).toEqual(["a", "b"]);
    expect(s.result?.lastId).toBe("d");
  });
});
