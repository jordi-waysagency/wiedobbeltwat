import { describe, expect, it } from "vitest";
import { defaultContent, generateCode, isCleanCode, normalizeCode, parseClientMessage, seededRng, validateContent } from "../src/game";
import gebeurtenissen from "../src/game/content/gebeurtenissen.json";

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
  it("placeholder-sets zijn geldig en duidelijk gemarkeerd als TODO", () => {
    expect(() => validateContent(defaultContent)).not.toThrow();
    expect(gebeurtenissen._todo).toMatch(/TODO/);
    for (const e of defaultContent.gebeurtenissen) expect(e.headline).toMatch(/TODO/); // geen verzonnen geschiedenis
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
