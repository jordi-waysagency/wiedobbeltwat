// Gerichte tests per regel uit CLAUDE.md "Spelregels" (naast de bot-test).
import { describe, expect, it } from "vitest";
import { currentUp, leftNeighbor, nextDeadline, project, T, verifyPlayer } from "../src/game";
import { botStep, leakCheck, NORMAL, Sim } from "./harness";
import { giveJoker, patch, startedSim, toRound2, up } from "./util";

describe("beurt", () => {
  it("een gewone beurt kost precies één tik; de app vraagt verder niets", () => {
    const { sim, rig } = startedSim(4);
    const first = up(sim);
    rig.die(3);
    expect(sim.act(first, { type: "roll" })).toBeNull();
    expect(sim.state.lastRoll?.value).toBe(3);
    expect(sim.state.phase).toBe("turn");
    expect(up(sim)).toBe(sim.state.order[1]);
    expect(sim.state.pile).toBe(10);
  });
  it("alleen wie aan de beurt is kan gooien", () => {
    const { sim } = startedSim(4);
    expect(sim.act(sim.state.order[2], { type: "roll" })).toMatch(/niet aan de beurt/);
  });
  it("ronde 1: worp 1 of 6 haalt automatisch één pakje van de stapel", () => {
    const { sim, rig } = startedSim(4);
    rig.die(1, 6, 2, 5);
    for (let i = 0; i < 4; i++) sim.act(up(sim), { type: "roll" });
    expect(sim.state.pile).toBe(8);
  });
  it("de spelleider tikt wie begint", () => {
    const sim = new Sim({ seed: 1, players: 4 });
    sim.act(sim.host(), { type: "setStarter", playerId: "p3" });
    sim.act(sim.host(), { type: "startGame" });
    expect(currentUp(sim.state)).toBe("p3");
  });
  it("minimaal 2 spelers, maximaal 12", () => {
    const sim = new Sim({ seed: 1, players: 1 });
    expect(sim.act(sim.host(), { type: "startGame" })).toMatch(/Minimaal 2/);
    for (let i = 0; i < 11; i++) sim.addPlayer();
    expect(sim.state.order).toHaveLength(12);
    expect(sim.addPlayer()).toBeNull();
  });
});

describe("Dubbel! en jokers", () => {
  it("zelfde worp als de speler vóór jou → joker bovenop je actie", () => {
    const { sim, rig } = startedSim(4);
    rig.die(2, 2);
    sim.act(up(sim), { type: "roll" });
    const second = up(sim);
    sim.act(second, { type: "roll" });
    expect(sim.state.lastRoll?.dubbel).toBe(true);
    expect(sim.state.players[second].jokers).toHaveLength(1);
  });
  it("maximaal 2 in je hand: bij een derde kies je welke weg moet", () => {
    const { sim, rig } = startedSim(4);
    const p = sim.state.order[1];
    giveJoker(sim, p, "grijp");
    const keepOut = giveJoker(sim, p, "schild");
    rig.die(5, 5);
    sim.act(up(sim), { type: "roll" });
    sim.act(p, { type: "roll" }); // dubbel
    const pl = sim.state.players[p];
    expect(pl.jokers).toHaveLength(2);
    expect(pl.jokerOffers).toHaveLength(1);
    const offered = pl.jokerOffers[0];
    expect(sim.act(p, { type: "resolveOffer", discardId: keepOut })).toBeNull();
    expect(sim.state.players[p].jokers.map((j) => j.id)).toContain(offered.id);
    expect(sim.state.players[p].jokers.map((j) => j.id)).not.toContain(keepOut);
    expect(sim.state.players[p].jokerOffers).toHaveLength(0);
  });
  it("Nog een keer: de app geeft direct een extra beurt", () => {
    const { sim, rig } = startedSim(4);
    const a = up(sim);
    const card = giveJoker(sim, a, "nogeenkeer");
    rig.die(3, 4);
    sim.act(a, { type: "roll" });
    expect(sim.act(a, { type: "playJoker", cardId: card })).toBeNull();
    expect(up(sim)).toBe(a);
    sim.act(a, { type: "roll" });
    expect(up(sim)).toBe(sim.state.order[1]); // daarna gewoon verder
  });
  it("Omdraaien: de beurtvolgorde draait om", () => {
    const { sim, rig } = startedSim(4);
    const [a, , , d] = sim.state.order;
    rig.die(3);
    sim.act(a, { type: "roll" }); // nu b
    const card = giveJoker(sim, a, "omdraaien");
    sim.act(a, { type: "playJoker", cardId: card });
    expect(sim.state.direction).toBe(-1);
    expect(up(sim)).toBe(d); // na a komt nu d
  });
  it("Grijp en Stiekeme ruil: de tv toont het, de kamer voert het uit", () => {
    const { sim } = startedSim(4);
    const [a, b] = sim.state.order;
    const card = giveJoker(sim, a, "grijp");
    sim.act(a, { type: "playJoker", cardId: card, targetId: b });
    const ev = sim.state.feed.at(-1)!;
    expect(ev).toMatchObject({ kind: "joker", joker: "grijp", playerId: a, targetId: b });
  });
  it("Uitdaging: duel ook in ronde 1; niet als duels uit staan", () => {
    const { sim } = startedSim(4);
    const [a, b] = sim.state.order;
    const card = giveJoker(sim, a, "uitdaging");
    expect(sim.act(a, { type: "playJoker", cardId: card, targetId: b })).toBeNull();
    expect(sim.state.activity).toMatchObject({ kind: "duel", source: "uitdaging", challengerId: a, opponentId: b, stage: "intro" });

    const { sim: sim2 } = startedSim(4, { duels: false });
    const c2 = giveJoker(sim2, "p1", "uitdaging");
    expect(sim2.act("p1", { type: "playJoker", cardId: c2, targetId: "p2" })).toMatch(/Duels staan uit/);
    expect(sim2.state.players.p1.jokers.map((j) => j.id)).toContain(c2); // kaart blijft
  });
  it("Schild: een duel tegen jou ketst af", () => {
    const { sim } = startedSim(4);
    const [a, b] = sim.state.order;
    giveJoker(sim, a, "uitdaging");
    const shield = giveJoker(sim, b, "schild");
    sim.act(a, { type: "playJoker", cardId: sim.state.players[a].jokers[0].id, targetId: b });
    expect(sim.act(b, { type: "playJoker", cardId: shield })).toBeNull();
    expect(sim.state.activity).toBeNull();
    expect(sim.state.phase).toBe("turn");
    expect(sim.state.feed.some((e) => e.kind === "joker" && e.effect === "afgeketst")).toBe(true);
  });
  it.each([
    ["tafel", "volgende in de volgorde"],
    ["tv", "vorige in de rij (schermlinks)"],
  ] as const)("Doorschuiven (%s): het duel gaat naar de linkerbuur = %s, nooit naar de uitdager", (layout, _uitleg) => {
    const { sim } = startedSim(5, { layout });
    const [a, b, c, , e] = sim.state.order;
    giveJoker(sim, a, "uitdaging");
    const pass = giveJoker(sim, b, "doorschuiven");
    sim.act(a, { type: "playJoker", cardId: sim.state.players[a].jokers[0].id, targetId: b });
    sim.act(b, { type: "playJoker", cardId: pass });
    const act = sim.state.activity;
    if (act?.kind !== "duel") throw new Error("geen duel");
    // tafel: linkerbuur van b = c. tv: linkerbuur van b = a (uitdager) → doorschuiven naar diens linkerbuur = e.
    expect(act.opponentId).toBe(layout === "tafel" ? c : e);
    expect(act.opponentId).not.toBe(a);
  });
  it("linkerbuur hangt af van de opstelling, niet van de beurtrichting", () => {
    const { sim } = startedSim(4, { layout: "tafel" });
    const [a, b, , d] = sim.state.order;
    expect(leftNeighbor(sim.state, a)).toBe(b);
    patch(sim, (s) => (s.direction = -1));
    expect(leftNeighbor(sim.state, a)).toBe(b);
    patch(sim, (s) => (s.settings.layout = "tv"));
    expect(leftNeighbor(sim.state, a)).toBe(d); // helemaal links geeft door aan helemaal rechts
  });
});

describe("opdrachten", () => {
  const keurGoed = (sim: Sim, door: string[]) => {
    const id = sim.state.keuring!.id;
    for (const p of door) expect(sim.act(p, { type: "keur", keuringId: id, ok: true })).toBeNull();
  };
  it("gedaan + goedgekeurd: ronde 1 → pakje van de stapel (app telt mee); ronde 2 → van iemand naar keuze", () => {
    const { sim } = startedSim(4);
    patch(sim, (s) => s.players.p2.opdrachten.push({ id: "o-test", textId: "o01", eigenWorpenOver: 3 }, { id: "o-test2", textId: "o02", eigenWorpenOver: 3 }));
    sim.act("p2", { type: "opdrachtDone", opdrachtId: "o-test" });
    expect(sim.state.pile).toBe(10); // nog niet: eerst keuren
    expect(sim.state.feed.at(-1)).toMatchObject({ kind: "opdrachtKeuring", playerId: "p2" });
    expect(project(sim.state, { kind: "tv" }).keuring).toMatchObject({ playerId: "p2", keurders: 3, ja: 0 });
    keurGoed(sim, ["p1", "p3"]); // 2 van 3 keurders
    expect(sim.state.pile).toBe(9);
    expect(sim.state.keuring).toBeNull();
    expect(sim.state.feed.at(-1)).toMatchObject({ kind: "opdrachtGedaan", reward: "stapel" });
    toRound2(sim);
    sim.act("p2", { type: "opdrachtDone", opdrachtId: "o-test2" });
    keurGoed(sim, ["p1", "p4"]);
    expect(sim.state.feed.at(-1)).toMatchObject({ kind: "opdrachtGedaan", reward: "kies" });
  });
  it("je eigen opdracht keur je niet; een meerderheid nee keurt af en de opdracht blijft", () => {
    const { sim } = startedSim(4);
    patch(sim, (s) => s.players.p2.opdrachten.push({ id: "o-test", textId: "o01", eigenWorpenOver: 3 }));
    sim.act("p2", { type: "opdrachtDone", opdrachtId: "o-test" });
    const id = sim.state.keuring!.id;
    expect(sim.act("p2", { type: "keur", keuringId: id, ok: true })).toMatch(/anderen/);
    sim.act("p1", { type: "keur", keuringId: id, ok: false });
    sim.act("p3", { type: "keur", keuringId: id, ok: false });
    expect(sim.state.keuring).toBeNull();
    expect(sim.state.feed.at(-1)).toMatchObject({ kind: "opdrachtAfgekeurd", playerId: "p2" });
    expect(sim.state.players.p2.opdrachten).toHaveLength(1);
    expect(sim.state.pile).toBe(10);
  });
  it("niemand keurt binnen de tijd → afgekeurd (opnieuw proberen mag); meer ja dan nee → goed", () => {
    const { sim } = startedSim(4);
    patch(sim, (s) => s.players.p2.opdrachten.push({ id: "o-test", textId: "o01", eigenWorpenOver: 3 }));
    sim.act("p2", { type: "opdrachtDone", opdrachtId: "o-test" });
    sim.advance(T.keuring + 1);
    expect(sim.state.feed.at(-1)).toMatchObject({ kind: "opdrachtAfgekeurd" });
    sim.act("p2", { type: "opdrachtDone", opdrachtId: "o-test" });
    sim.act("p1", { type: "keur", keuringId: sim.state.keuring!.id, ok: true });
    // 1 van 3 is nog niet genoeg, maar bij de deadline wint ja van nee
    expect(sim.state.keuring).not.toBeNull();
    sim.advance(T.keuring + 1);
    expect(sim.state.feed.at(-1)).toMatchObject({ kind: "opdrachtGedaan" });
  });
  it("met 2 spelers is één ja genoeg", () => {
    const { sim } = startedSim(2);
    patch(sim, (s) => s.players.p2.opdrachten.push({ id: "o-test", textId: "o01", eigenWorpenOver: 3 }));
    sim.act("p2", { type: "opdrachtDone", opdrachtId: "o-test" });
    keurGoed(sim, ["p1"]);
    expect(sim.state.feed.at(-1)).toMatchObject({ kind: "opdrachtGedaan" });
  });
});

describe("jokers uit", () => {
  it("geen nieuwe jokers bij Dubbel!; duelwinst kan alleen een pakje zijn", () => {
    const { sim, rig } = startedSim(4);
    patch(sim, (s) => (s.settings.jokers = false));
    rig.die(3);
    sim.act(up(sim), { type: "roll" });
    rig.die(3);
    const wie = up(sim);
    sim.act(wie, { type: "roll" });
    expect(sim.state.players[wie].jokers).toHaveLength(0);
    expect(sim.state.feed.some((e) => e.kind === "jokerDrawn")).toBe(false);
  });
  it("de spelleider zet jokers aan of uit in de instellingen", () => {
    const { sim } = startedSim(4);
    expect(sim.act(sim.state.hostId!, { type: "setSettings", settings: { jokers: false } })).toBeNull();
    expect(project(sim.state, { kind: "tv" }).settings.jokers).toBe(false);
  });
});

describe("Pietenpauze", () => {
  it("de tik van wie aan de beurt is start de pauze; zijn worp volgt automatisch daarna", () => {
    const { sim, rig } = startedSim(4);
    patch(sim, (s) => (s.pause.countdown = 1));
    rig.die(3);
    sim.act(up(sim), { type: "roll" });
    expect(sim.state.pause.due).toBe(true);
    const tapper = up(sim);
    const rolls = sim.state.rollCount;
    sim.act(tapper, { type: "roll" });
    expect(sim.state.activity?.kind).toBe("pause");
    expect(sim.state.rollCount).toBe(rolls); // nog niet gegooid
    // Niemand doet iets: alle timers lopen af en het spel gaat vanzelf verder.
    for (let i = 0; i < 40 && sim.state.phase === "activity"; i++) sim.advance(5_000);
    expect(sim.state.phase).toBe("turn");
    expect(sim.state.lastRoll).toMatchObject({ playerId: tapper, auto: true });
  });
  it("nooit twee keer achter elkaar (minimaal 3 worpen ertussen), ronde 1 en 2", () => {
    const sim = new Sim({ seed: 99, players: 5, settings: { pakjes: 30, round2Minutes: 10 } });
    let lastPauseAt = -100;
    let pauses = 0;
    for (let i = 0; i < 20_000 && sim.state.phase !== "end"; i++) {
      const wasPause = sim.state.activity?.kind === "pause";
      botStep(sim, { ...NORMAL, jokerChance: 0 });
      if (!wasPause && sim.state.activity?.kind === "pause") {
        expect(sim.state.rollCount - lastPauseAt).toBeGreaterThanOrEqual(3);
        lastPauseAt = sim.state.rollCount;
        pauses++;
      }
    }
    expect(pauses).toBeGreaterThan(5);
  });
});

describe("rondes, tussenstap en wekker", () => {
  it("stapel 0 → uitpakken; spelleider tikt verder → ronde 2 met verborgen eindtijd", () => {
    const { sim } = startedSim(4);
    toRound2(sim);
    expect(sim.state.round).toBe(2);
    const s = sim.state;
    expect(s.alarmAt! - s.round2StartedAt!).toBeGreaterThanOrEqual(20 * 60_000 - 60_000);
    expect(s.alarmAt! - s.round2StartedAt!).toBeLessThanOrEqual(20 * 60_000 + 60_000);
  });
  it("uitpak-correctie: +1 in de tussenstap = toch nog ronde 1", () => {
    const { sim } = startedSim(4);
    while (sim.state.pile > 0) sim.act(sim.host(), { type: "adjustPile", delta: -1 });
    expect(sim.state.phase).toBe("unwrap");
    expect(sim.act(sim.host(), { type: "adjustPile", delta: -1 })).toMatch(/onder 0/);
    sim.act(sim.host(), { type: "adjustPile", delta: 1 });
    expect(sim.state.phase).toBe("turn");
    expect(sim.state.round).toBe(1);
  });
  it("ronde 2: worp 1 draait de volgorde om; worp 4 = duel (kies tegenstander)", () => {
    const { sim, rig } = startedSim(4);
    toRound2(sim);
    const a = up(sim);
    const before = sim.state.direction;
    rig.die(1);
    sim.act(a, { type: "roll" });
    expect(sim.state.direction).toBe(-before);
    const b = up(sim);
    rig.die(4);
    sim.act(b, { type: "roll" });
    expect(sim.state.activity).toMatchObject({ kind: "duel", stage: "choose", challengerId: b });
    const target = sim.state.order.find((p) => p !== b)!;
    sim.act(b, { type: "chooseOpponent", playerId: target });
    expect(sim.state.activity).toMatchObject({ stage: "intro", opponentId: target });
    sim.advance(T.duelIntro);
    expect(sim.state.activity?.stage).toBe("play");
  });
  it("ronde 2 met duels uit: worp 4 → volgende speler slaat over", () => {
    const { sim, rig } = startedSim(4, { duels: false });
    toRound2(sim);
    const a = up(sim);
    const i = sim.state.order.indexOf(a);
    rig.die(4);
    sim.act(a, { type: "roll" });
    expect(sim.state.activity).toBeNull();
    expect(up(sim)).toBe(sim.state.order[(i + 2) % 4]);
  });
  it("wekker tijdens een beurt → meteen eindscherm", () => {
    const { sim } = startedSim(4);
    toRound2(sim);
    patch(sim, (s) => (s.pause.countdown = 99));
    sim.advance(sim.state.alarmAt! - sim.now + 1);
    expect(sim.state.phase).toBe("end");
  });
  it("wekker tijdens een duel → het duel wordt afgemaakt (incl. beloning), dan eindscherm", () => {
    const { sim, rig } = startedSim(4);
    toRound2(sim);
    patch(sim, (s) => (s.pause.countdown = 99));
    rig.die(4);
    const a = up(sim);
    sim.act(a, { type: "roll" });
    sim.act(a, { type: "chooseOpponent", playerId: sim.state.order.find((p) => p !== a)! });
    sim.now = sim.state.alarmAt! - 1;
    sim.advance(2);
    expect(sim.state.alarmRung).toBe(true);
    expect(sim.state.phase).toBe("activity");
    for (let i = 0; i < 100 && sim.state.phase === "activity"; i++) sim.advance(5_000);
    expect(sim.state.phase).toBe("end");
    expect(sim.state.feed.some((e) => e.kind === "duelBeloning")).toBe(true);
  });
  it("wekker gegaan en Pietenpauze klaar → geen nieuwe pauze, maar einde", () => {
    const { sim } = startedSim(4);
    toRound2(sim);
    patch(sim, (s) => {
      s.pause.due = true;
      s.alarmAt = sim.now + 1000;
    });
    sim.advance(2000);
    expect(sim.state.phase).toBe("end");
  });
  it("tijd ronde 2 aanpassen midden in het spel → nieuwe verborgen eindtijd, nooit meteen", () => {
    const { sim } = startedSim(4);
    toRound2(sim);
    sim.advance(12 * 60_000);
    const old = sim.state.alarmAt!;
    sim.act(sim.host(), { type: "setSettings", settings: { round2Minutes: 10 } });
    expect(sim.state.alarmAt).not.toBe(old);
    expect(sim.state.alarmAt!).toBeGreaterThanOrEqual(sim.now + T.minAlarmFromNow);
  });
  it("na een tick ligt de volgende deadline altijd in de toekomst (geen alarm-hot-loop)", () => {
    const { sim } = startedSim(4);
    toRound2(sim);
    sim.advance(60 * 60_000);
    expect(sim.state.phase).toBe("end");
    expect(nextDeadline(sim.state)).toBeNull();
  });
});

describe("spelleider-menu", () => {
  it("laatste worp ongedaan maken", () => {
    const { sim, rig } = startedSim(4);
    const a = up(sim);
    rig.die(6);
    sim.act(a, { type: "roll" });
    expect(sim.state.pile).toBe(9);
    expect(sim.act(sim.host(), { type: "undo" })).toBeNull();
    expect(sim.state.pile).toBe(10);
    expect(up(sim)).toBe(a);
    expect(sim.state.lastRoll).toBeNull();
    expect(sim.act(sim.host(), { type: "undo" })).toMatch(/geen worp/);
  });
  it("ongedaan maken laat nieuwe spelers, spelleider en instellingen staan", () => {
    const { sim } = startedSim(4);
    sim.act(up(sim), { type: "roll" });
    const late = sim.addPlayer()!;
    sim.act(sim.host(), { type: "transferHost", playerId: "p2" });
    sim.act("p2", { type: "setSettings", settings: { duels: false } });
    sim.act("p2", { type: "undo" });
    expect(sim.state.players[late]).toBeDefined();
    expect(sim.state.order).toContain(late);
    expect(sim.state.hostId).toBe("p2");
    expect(sim.state.settings.duels).toBe(false);
  });
  it("ongedaan maken van de worp die de stapel leegmaakte → terug in ronde 1", () => {
    const { sim, rig } = startedSim(4, { pakjes: 1 });
    rig.die(1);
    sim.act(up(sim), { type: "roll" });
    expect(sim.state.phase).toBe("unwrap");
    sim.act(sim.host(), { type: "undo" });
    expect(sim.state.phase).toBe("turn");
    expect(sim.state.round).toBe(1);
    expect(sim.state.pile).toBe(1);
  });
  it("ongedaan maken in ronde 2 verandert de wekker niet", () => {
    const { sim } = startedSim(4);
    toRound2(sim);
    const alarm = sim.state.alarmAt;
    patch(sim, (s) => (s.pause.countdown = 99));
    sim.act(up(sim), { type: "roll" });
    sim.act(sim.host(), { type: "undo" });
    expect(sim.state.alarmAt).toBe(alarm);
  });
  it("stapel corrigeren +1/−1, nooit onder 0", () => {
    const { sim } = startedSim(4, { pakjes: 1 });
    sim.act(sim.host(), { type: "adjustPile", delta: 1 });
    expect(sim.state.pile).toBe(2);
    expect(sim.act("p2", { type: "adjustPile", delta: -1 })).toMatch(/spelleider/);
  });
  it("na 20 s niet gooien → keuze overslaan / gooien voor verschijnt; beide werken", () => {
    const { sim } = startedSim(4);
    const a = up(sim);
    sim.advance(T.stall - 1);
    expect(sim.state.stalled).toBe(false);
    sim.advance(2);
    expect(sim.state.stalled).toBe(true);
    expect(project(sim.state, { kind: "player", id: sim.host() }).stalled).toBe(true);
    sim.act(sim.host(), { type: "skip" });
    expect(up(sim)).not.toBe(a);
    expect(sim.state.stalled).toBe(false);
    const b = up(sim);
    sim.act(sim.host(), { type: "rollFor" });
    expect(sim.state.lastRoll).toMatchObject({ playerId: b, auto: true });
  });
  it("midden in het spel: speler erbij, eruit (ook wie aan de beurt is) en van plek wisselen", () => {
    const { sim } = startedSim(4);
    const late = sim.addPlayer()!;
    expect(sim.state.order.at(-1)).toBe(late);
    // Van plek wisselen: volgorde bepaalt de beurt.
    const order = [sim.state.order[0], late, ...sim.state.order.slice(1, 4)];
    expect(sim.act(sim.host(), { type: "setOrder", order })).toBeNull();
    sim.act(up(sim), { type: "roll" });
    expect(up(sim)).toBe(late);
    // Wie aan de beurt is gaat weg → de volgende is aan de beurt.
    sim.act(sim.host(), { type: "removePlayer", playerId: late });
    expect(up(sim)).toBe(order[2]);
    // Spelleider gaat weg → rol gaat naar de eerste in de volgorde.
    const host = sim.host();
    sim.act(host, { type: "removePlayer", playerId: host });
    expect(sim.state.hostId).not.toBe(host);
    expect(sim.state.players[sim.state.hostId!]).toBeDefined();
  });
  it("dueller verdwijnt tijdens het spel → de ander wint walkover", () => {
    const { sim } = startedSim(4);
    const [a, b] = sim.state.order;
    giveJoker(sim, a, "uitdaging");
    sim.act(a, { type: "playJoker", cardId: sim.state.players[a].jokers[0].id, targetId: b });
    sim.advance(T.duelIntro);
    expect(sim.state.activity?.stage).toBe("play");
    sim.act(sim.host() === b ? a : sim.host(), { type: "removePlayer", playerId: b });
    if (sim.state.hostId === b) throw new Error("host verwijderd");
    expect(sim.state.activity).toBeNull();
    expect(sim.state.phase).toBe("turn");
    expect(sim.state.players[a].pepernoten).toBe(3);
    expect(sim.state.players[a].jokers).toHaveLength(1); // walkover: automatisch een joker
  });
  it("spelleider 30 s offline → rol gaat naar iemand die online is", () => {
    const { sim } = startedSim(4);
    const host = sim.host();
    sim.dispatch({ type: "presence", playerId: host, online: false });
    sim.advance(T.hostOffline + 1);
    expect(sim.state.hostId).not.toBe(host);
  });
  it("alleen de spelleider bedient het menu", () => {
    const { sim } = startedSim(4);
    for (const type of ["undo", "skip", "rollFor", "continue"] as const)
      expect(sim.act("p3", { type } as never)).toMatch(/spelleider/);
  });
});

describe("herstel na herladen (identiteit)", () => {
  it("id + geheim token → zelfde plek, zelfde jokers; fout token → niet", () => {
    const { sim } = startedSim(4);
    giveJoker(sim, "p2", "schild");
    const tok = sim.state.players.p2.token;
    expect(verifyPlayer(sim.state, "p2", tok)).toBe(true);
    expect(verifyPlayer(sim.state, "p2", tok + "x")).toBe(false);
    expect(verifyPlayer(sim.state, "p9", tok)).toBe(false);
    expect(verifyPlayer(sim.state, "p2", "")).toBe(false);
    const view = project(sim.state, { kind: "player", id: "p2" });
    expect(view.me?.jokers.map((j) => j.type)).toEqual(["schild"]);
  });
});

describe("projectie naar clients", () => {
  it("tv en andere spelers zien nooit de eindtijd, tokens of andermans kaarten", () => {
    const { sim } = startedSim(5);
    toRound2(sim);
    giveJoker(sim, "p1", "schild");
    giveJoker(sim, "p2", "grijp");
    patch(sim, (s) => s.players.p3.opdrachten.push({ id: "ox", textId: "o03", eigenWorpenOver: 3 }));
    const tv = JSON.stringify(project(sim.state, { kind: "tv" }));
    expect(tv).not.toContain(String(sim.state.alarmAt));
    expect(tv).not.toContain("alarmAt");
    expect(tv).not.toContain("schild");
    expect(tv).not.toContain("token");
    const p2 = project(sim.state, { kind: "player", id: "p2" });
    expect(JSON.stringify(p2)).not.toContain("schild");
    expect(p2.me?.jokers.map((j) => j.type)).toEqual(["grijp"]);
    expect(p2.players.find((p) => p.id === "p1")?.jokerCount).toBe(1);
    leakCheck(sim.state, sim.content, sim.rng);
  });
  it("tijdens elk spel: differentiële lek-controle op woorden, stemmen, schattingen en jaartallen", () => {
    for (const game of ["omschrijf", "tijdlijn", "wievanons", "pakjestoren"] as const) {
      const { sim } = startedSim(4, { games: [game] });
      const [a, b] = sim.state.order;
      giveJoker(sim, a, "uitdaging");
      sim.act(a, { type: "playJoker", cardId: sim.state.players[a].jokers[0].id, targetId: b });
      sim.advance(T.duelIntro);
      const g = sim.state.activity!.game!;
      if (g.id === "omschrijf") sim.act(a, { type: "game", input: { t: "reveal" } });
      if (g.id === "tijdlijn") sim.act(a, { type: "game", input: { t: "pull" } });
      if (g.id === "wievanons") {
        sim.act("p3", { type: "game", input: { t: "vote", target: a } });
        sim.act(a, { type: "game", input: { t: "predict", target: b } });
      }
      leakCheck(sim.state, sim.content, sim.rng);
    }
    const { sim } = startedSim(4, { games: ["pepernotenregen"] });
    patch(sim, (s) => (s.pause.countdown = 1));
    sim.act(up(sim), { type: "roll" });
    sim.act(up(sim), { type: "roll" }); // start de pauze
    sim.advance(T.pauseIntro);
    leakCheck(sim.state, sim.content, sim.rng); // aftellen: aantal geheim
    sim.advance(6_100);
    sim.act("p1", { type: "game", input: { t: "guess", n: 20 } });
    leakCheck(sim.state, sim.content, sim.rng); // schattingen geheim
  });
});
