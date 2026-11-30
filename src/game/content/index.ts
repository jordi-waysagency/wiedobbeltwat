// Inhoud voor de spellen: het definitieve materiaal uit /content (200 woorden, 60 tijdlijnkoppen met bron,
// 60 "Wie van ons"-vragen, 30 opdrachten). Hier omgezet naar het formaat van de spelmotor.
import woordenBron from "../../../content/woorden.json";
import tijdlijnBron from "../../../content/tijdlijn.json";
import vragenBron from "../../../content/wievanons.json";
import opdrachtenBron from "../../../content/opdrachten.json";

export interface Woord { id: string; text: string; level: "makkelijk" | "medium" }
export interface Gebeurtenis { id: string; headline: string; year: number; source: string }
export interface Vraag { id: string; text: string }
export interface OpdrachtTekst { id: string; text: string }

export interface ContentBank {
  woorden: Woord[];
  gebeurtenissen: Gebeurtenis[];
  vragen: Vraag[];
  opdrachten: OpdrachtTekst[];
}

/** Controleert het formaat; gooit een fout met een duidelijke melding bij rommel. */
export function validateContent(c: ContentBank): ContentBank {
  const ids = new Set<string>();
  const need = (ok: boolean, msg: string) => {
    if (!ok) throw new Error(`Inhoud ongeldig: ${msg}`);
  };
  const uniq = (id: string) => {
    need(typeof id === "string" && id.length > 0, "lege id");
    need(!ids.has(id), `dubbele id ${id}`);
    ids.add(id);
  };
  for (const w of c.woorden) {
    uniq(w.id);
    need(w.text.trim().length > 0, `woord ${w.id} leeg`);
    need(w.level === "makkelijk" || w.level === "medium", `woord ${w.id} niveau`);
  }
  for (const e of c.gebeurtenissen) {
    uniq(e.id);
    need(Number.isInteger(e.year) && e.year > 1800 && e.year < 2100, `gebeurtenis ${e.id} jaartal`);
    need(e.headline.trim().length > 0, `gebeurtenis ${e.id} kop`);
    need(typeof e.source === "string" && e.source.length > 0, `gebeurtenis ${e.id} bron`);
  }
  for (const v of c.vragen) { uniq(v.id); need(v.text.trim().length > 0, `vraag ${v.id} leeg`); }
  for (const o of c.opdrachten) { uniq(o.id); need(o.text.trim().length > 0, `opdracht ${o.id} leeg`); }
  need(c.woorden.length >= 10, "minimaal 10 woorden nodig (2 x 5 per duel)");
  need(c.gebeurtenissen.length >= 2, "minimaal 2 gebeurtenissen nodig");
  need(c.vragen.length >= 1, "minimaal 1 vraag nodig");
  need(c.opdrachten.length >= 1, "minimaal 1 opdracht nodig");
  return c;
}

export const defaultContent: ContentBank = validateContent({
  woorden: woordenBron.map((w, i) => ({ id: `wd${String(i + 1).padStart(3, "0")}`, text: w.woord, level: w.niveau as Woord["level"] })),
  gebeurtenissen: tijdlijnBron.map((e) => ({ id: e.id, headline: e.kop, year: e.jaar, source: e.bron })),
  vragen: vragenBron.map((v) => ({ id: v.id, text: v.vraag })),
  opdrachten: opdrachtenBron.map((o) => ({ id: o.id, text: o.tekst })),
});

export const woordById = (c: ContentBank, id: string) => c.woorden.find((w) => w.id === id);
export const gebeurtenisById = (c: ContentBank, id: string) => c.gebeurtenissen.find((e) => e.id === id);
export const vraagById = (c: ContentBank, id: string) => c.vragen.find((v) => v.id === id);
export const opdrachtById = (c: ContentBank, id: string) => c.opdrachten.find((o) => o.id === id);
