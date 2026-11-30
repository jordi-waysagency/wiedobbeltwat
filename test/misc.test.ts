import { describe, expect, it } from "vitest";
import { defaultContent, generateCode, isCleanCode, normalizeCode, parseClientMessage, seededRng, validateContent } from "../src/game";

describe("kamercodes", () => {
  it("4 letters, geen O/I/L, geen scheldwoorden", () => {
    const rng = seededRng(5);
    for (let i = 0; i < 5000; i++) {
      const c = generateCode(rng);
      expect(c).toMatch(/^[A-Z]{4}$/);
      expect(c).not.toMatch(/[OIL]/);
      expect(isCleanCode(c)).toBe(true);
    }
    expect(isCleanCode("KUTS")).toBe(false);
    expect(isCleanCode("FUCK")).toBe(false);
    expect(normalizeCode(" abcd ")).toBe("ABCD");
    expect(normalizeCode("ABCO")).toBeNull();
  });
});

describe("inhoud", () => {
  it("het definitieve materiaal is geldig en compleet", () => {
    expect(() => validateContent(defaultContent)).not.toThrow();
    expect(defaultContent.woorden).toHaveLength(200);
    expect(defaultContent.gebeurtenissen).toHaveLength(60);
    expect(defaultContent.vragen).toHaveLength(60);
    expect(defaultContent.opdrachten).toHaveLength(30);
    for (const e of defaultContent.gebeurtenissen) {
      expect(e.source).toMatch(/^https:\/\//); // elk jaartal heeft een bron
      expect(e.headline).not.toMatch(/\d{4}/); // de kop verraadt het jaartal niet
    }
  });
});

describe("protocol", () => {
  it("clients kunnen geen systeemacties sturen en geen `by` vervalsen", () => {
    expect(parseClientMessage(JSON.stringify({ t: "act", action: { type: "tick" } }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: "act", action: { type: "addPlayer" } }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: "act", action: { type: "presence" } }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: "act", action: { type: "setPhoto", playerId: "x", version: 1 } }))).toBeNull();
    const m = parseClientMessage(JSON.stringify({ t: "act", action: { type: "roll", by: "iemand-anders" } }));
    expect(m).toEqual({ t: "act", action: { type: "roll" }, rid: undefined });
    expect(parseClientMessage("geen json")).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: "hello", role: "player", playerId: "x" }))).toBeNull();
  });
});
