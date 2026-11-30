// 500 willekeurige spellen, verdeeld over 10 bestanden zodat vitest ze parallel draait.
// Invarianten (zie harness.ts checkInvariants + leakCheck): stapel ≥ 0 en daalt alleen door worp 1/6 in ronde 1,
// een opdracht of een correctie; nooit meer dan 2 jokers; de eindtijd en andere geheimen lekken nooit; het spel eindigt altijd.
import { expect, it } from "vitest";
import { fuzzRange } from "../harness";

it("willekeurige spellen 401–450: invarianten houden en elk spel eindigt", () => {
  const totals = fuzzRange(401, 450);
  expect(totals.get("einde")).toBe(50);
  // Spelleider-chaos is echt uitgevoerd: ongedaan, overslaan, gooien voor, erbij/eraf/van plek, instellingen.
  for (const k of ["chaos:undo", "chaos:skip", "chaos:rollFor", "chaos:erbij", "chaos:eraf", "chaos:volgorde", "chaos:instellingen"])
    expect(totals.get(k) ?? 0, k).toBeGreaterThan(0);
}, 600_000);
