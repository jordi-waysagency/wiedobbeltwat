import { describe, expect, it } from "vitest";
import { OPDRACHT_EIGEN_WORPEN } from "../src/game/engine";
import { TIJDLIJN } from "../src/game/minigames/tijdlijn";
import { patch, startedSim, up } from "./util";

// Besluiten van Jordi (30 nov) op de open vragen van de server-agent.

describe("opdrachten verlopen stil", () => {
  it("een opdracht verdwijnt bij de derde eigen worp van de houder, zonder melding", () => {
    const { sim, rig } = startedSim(3);
    const houder = up(sim);
    patch(sim, (s) => {
      s.players[houder].opdrachten.push({ id: "o-test", textId: "o01", eigenWorpenOver: OPDRACHT_EIGEN_WORPEN });
    });
    let eigenWorpen = 0;
    let feedVoor = 0;
    for (let i = 0; i < 40 && eigenWorpen < OPDRACHT_EIGEN_WORPEN; i++) {
      patch(sim, (s) => { s.pause.due = false; });
      const wie = up(sim);
      rig.die(i % 2 === 0 ? 2 : 3); // gewone acties, geen stapel en geen Dubbel!
      if (wie === houder) {
        expect(sim.state.players[houder].opdrachten.some((o) => o.id === "o-test")).toBe(true);
        eigenWorpen += 1;
        feedVoor = sim.state.feed?.length ?? 0;
      }
      const err = sim.act(wie, { type: "roll" });
      expect(err).toBeNull();
    }
    expect(eigenWorpen).toBe(OPDRACHT_EIGEN_WORPEN);
    expect(sim.state.players[houder].opdrachten.some((o) => o.id === "o-test")).toBe(false);
    // stil: geen speciaal feed-bericht over het verlopen
    const nieuw = (sim.state.feed ?? []).slice(feedVoor);
    expect(nieuw.some((e: { kind: string }) => e.kind.toLowerCase().includes("verlop"))).toBe(false);
  });
});

describe("Tijdlijn", () => {
  it("de startkaart telt niet mee: je hebt 4 extra goed geplaatste kaarten nodig", () => {
    expect(TIJDLIJN.target).toBe(5);
  });
});
