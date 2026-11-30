// Momenten uit de feed: kleine meldingen bovenin (Dubbel!, opdracht gedaan, overslaan, …) en grote onthullingen
// over het hele scherm (joker gespeeld, ronde 2, de wekker). Na (her)laden wordt niets nagespeeld.
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { FeedEvent, JokerType, PublicState } from "../../game";
import { Icoon, JOKERS, type IcoonNaam } from "./acties";
import { naamVan } from "./Beurt";

type Moment =
  | { id: number; soort: "melding"; icoon: IcoonNaam; tekst: ReactNode; tweede?: string; vanaf: number }
  | { id: number; soort: "joker"; naam: string; joker: JokerType; uitleg: string; vanaf: number }
  | { id: number; soort: "ronde2"; vanaf: number }
  | { id: number; soort: "wekker"; vanaf: number };

const DUUR = { melding: 3400, joker: 5600, ronde2: 4200, wekker: 4200 } as const;
/** Meldingen bij een worp wachten tot de steen ligt. */
const NA_WORP = 1500;

function jokerUitleg(state: PublicState, e: Extract<FeedEvent, { kind: "joker" }>) {
  const doel = naamVan(state, e.targetId);
  switch (e.joker) {
    case "schild": return e.effect === "afgeketst" ? "Het duel ketst af" : "Die actie ketst af";
    case "doorschuiven": return e.effect === "doorgeschoven" && doel ? `Het duel gaat naar ${doel}` : "Die actie gaat naar de linkerbuur";
    case "nogeenkeer": return `${naamVan(state, e.playerId)} gooit nog een keer`;
    case "grijp": return "Pak een pakje van wie je wilt";
    case "stiekemeruil": return "Ruil een pakje met wie je wilt";
    case "omdraaien": return "De beurt draait om";
    case "uitdaging": return doel ? `Duel met ${doel}` : "Kies een tegenstander";
  }
}

function naarMomenten(state: PublicState, nieuw: FeedEvent[], nu: number): Moment[] {
  const metWorp = nieuw.find((e) => e.kind === "roll");
  const vanaf = metWorp ? nu + NA_WORP : nu;
  const n = (id: string | null | undefined) => <b>{naamVan(state, id)}</b>;
  const uit: Moment[] = [];
  for (const e of nieuw) {
    const id = e.seq;
    switch (e.kind) {
      case "joker":
        uit.push({ id, soort: "joker", naam: naamVan(state, e.playerId), joker: e.joker, uitleg: jokerUitleg(state, e), vanaf: nu });
        break;
      case "ronde2":
        uit.push({ id, soort: "ronde2", vanaf: nu });
        break;
      case "wekker":
        uit.push({ id, soort: "wekker", vanaf: nu });
        break;
      case "dubbel":
        uit.push({ id, soort: "melding", icoon: "dobbel", tekst: <><b>Dubbel!</b> {naamVan(state, e.playerId)} krijgt een joker</>, vanaf });
        break;
      case "opdrachtGedaan":
        uit.push({
          id, soort: "melding", icoon: "vinkje", tekst: <>{n(e.playerId)} deed de opdracht</>,
          tweede: e.reward === "stapel" ? "Pak een pakje van de stapel" : "Pak een pakje van wie je wilt", vanaf,
        });
        break;
      case "opdrachtAfgekeurd":
        uit.push({ id, soort: "melding", icoon: "overslaan", tekst: <>Nog niet goedgekeurd</>, tweede: `${naamVan(state, e.playerId)} mag het nog een keer proberen`, vanaf });
        break;
      case "overslaan":
        // Bij een worp staat het al op de plaat.
        if (!(metWorp?.kind === "roll" && metWorp.roll.effect === "overslaan"))
          uit.push({ id, soort: "melding", icoon: "overslaan", tekst: <>{n(e.playerId)} slaat over</>, vanaf });
        break;
      case "ongedaan":
        uit.push({ id, soort: "melding", icoon: "nogeenkeer", tekst: "Laatste worp teruggedraaid", vanaf });
        break;
      case "duelBeloning":
        uit.push({
          id, soort: "melding", icoon: e.choice === "pakje" ? "steel" : "ster",
          tekst: e.choice === "pakje" ? <><b>Pak ’m!</b> {naamVan(state, e.winnerId)} pakt een pakje van {naamVan(state, e.loserId)}</> : <>{n(e.winnerId)} trekt een joker</>, vanaf,
        });
        break;
      case "duelAfgebroken":
        if (e.reason !== "schild") uit.push({ id, soort: "melding", icoon: "duel", tekst: "Het duel gaat niet door", vanaf });
        break;
      case "spelleider":
        uit.push({ id, soort: "melding", icoon: "ster", tekst: <>{n(e.playerId)} is nu spelleider</>, vanaf });
        break;
      case "spelerErbij":
        if (state.phase !== "lobby") uit.push({ id, soort: "melding", icoon: "ster", tekst: <>{n(e.playerId)} doet mee</>, vanaf });
        break;
    }
  }
  return uit;
}

/** `opSpel`: er staat een minispel in beeld. Kleine meldingen wachten dan (ze zouden over het spel vallen); grote onthullingen niet. */
export function Momenten({ state, rolt, opSpel }: { state: PublicState; rolt: boolean; opSpel: boolean }) {
  const gezien = useRef<number | null>(null);
  const [rij, setRij] = useState<Moment[]>([]);
  const [nu, setNu] = useState<Moment | null>(null);
  const [, tik] = useState(0);

  // Nieuwe gebeurtenissen in de rij zetten (de eerste stand is de nullijn).
  useEffect(() => {
    if (gezien.current === null) {
      gezien.current = state.seq;
      return;
    }
    const nieuw = state.feed.filter((e) => e.seq > gezien.current!);
    gezien.current = Math.max(gezien.current, state.seq);
    if (nieuw.length) setRij((r) => [...r, ...naarMomenten(state, nieuw, Date.now())]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.seq]);

  // Eén moment tegelijk, in volgorde.
  useEffect(() => {
    if (nu || !rij.length) return;
    if (opSpel && rij[0].soort === "melding") return;
    const wacht = rij[0].vanaf - Date.now();
    if (wacht > 0) {
      const t = window.setTimeout(() => tik((x) => x + 1), wacht);
      return () => window.clearTimeout(t);
    }
    const volgende = rij[0];
    setRij((r) => r.slice(1));
    // Een melding die door een minispel te lang moest wachten, is geen nieuws meer.
    if (volgende.soort === "melding" && Date.now() - volgende.vanaf > 10_000) return;
    setNu(volgende);
  }, [nu, rij, opSpel]);

  useEffect(() => {
    if (!nu) return;
    const t = window.setTimeout(() => setNu(null), DUUR[nu.soort]);
    return () => window.clearTimeout(t);
  }, [nu]);

  const groot = nu && nu.soort !== "melding" ? nu : null;
  const melding = nu?.soort === "melding" && !opSpel ? nu : null;
  // Een opdracht die gekeurd wordt, blijft staan tot de kamer gestemd heeft (gaat vóór "wachten op").
  const keuring = !nu && !opSpel ? state.keuring : null;
  const wachtOp = !keuring && !nu && !rolt && state.stalled && state.phase === "turn" && !state.activity ? state.up : null;

  return (
    <>
      <div className="tv-meldplek" aria-live="polite">
        <AnimatePresence mode="popLayout">
          {melding ? (
            <Melding key={melding.id} icoon={melding.icoon} tweede={melding.tweede}>{melding.tekst}</Melding>
          ) : keuring ? (
            <Melding key={`keuring-${keuring.id}`} icoon="vinkje" lang tweede={`Goed gedaan? Stem op je telefoon (${keuring.ja} van ${keuring.keurders})`}>
              <b>{naamVan(state, keuring.playerId)}</b> deed: “{keuring.text}”
            </Melding>
          ) : wachtOp ? (
            <Melding key={`wacht-${wachtOp}`} icoon="zandloper" zacht>
              Wachten op <b>{naamVan(state, wachtOp)}</b>
            </Melding>
          ) : null}
        </AnimatePresence>
      </div>
      <AnimatePresence>{groot && <Groot key={groot.id} m={groot} />}</AnimatePresence>
    </>
  );
}

function Melding({ icoon, tweede, zacht, lang, children }: { icoon: IcoonNaam; tweede?: string; zacht?: boolean; lang?: boolean; children: ReactNode }) {
  const rustig = useReducedMotion();
  return (
    <motion.div
      className={clsx("tv-melding", zacht && "zacht", lang && "lang")}
      initial={{ opacity: 0, y: rustig ? 0 : -24, scale: rustig ? 1 : 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: rustig ? 0 : -16, transition: { duration: 0.22 } }}
      transition={rustig ? { duration: 0.2 } : { type: "spring", bounce: 0.2, duration: 0.6 }}
    >
      <span className="tv-melding-icoon"><Icoon naam={icoon} /></span>
      <span className="tv-melding-tekst">
        <span>{children}</span>
        {tweede && <span className="tweede">{tweede}</span>}
      </span>
    </motion.div>
  );
}

function Groot({ m }: { m: Exclude<Moment, { soort: "melding" }> }) {
  const rustig = useReducedMotion();
  const zacht = { duration: 0.25 };
  return (
    <motion.div
      className="tv-groot"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3 } }}
      transition={{ duration: 0.3 }}
      role="status"
    >
      {m.soort === "joker" && (
        <div className="tv-joker">
          <div className="tv-jokerkaart-plek">
            <motion.div
              className="tv-jokerkaart"
              initial={{ rotateY: rustig ? 0 : 180, y: rustig ? 0 : 40, opacity: rustig ? 0 : 1 }}
              animate={{ rotateY: 0, y: 0, opacity: 1 }}
              transition={rustig ? { ...zacht, delay: 1.2 } : { type: "spring", bounce: 0.25, duration: 1.1, delay: 1.2 }}
            >
              <div className="voor"><Icoon naam={JOKERS[m.joker].icoon} /></div>
              <div className="achter" aria-hidden="true" />
            </motion.div>
          </div>
          <div className="tv-joker-tekst">
            <motion.p className="tv-speelt" initial={{ opacity: 0, y: rustig ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} transition={rustig ? zacht : { type: "spring", bounce: 0, duration: 0.6 }}>
              {m.naam} speelt…
            </motion.p>
            <motion.p className="tv-jokernaam" initial={{ opacity: 0, scale: rustig ? 1 : 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={rustig ? { ...zacht, delay: 1.4 } : { type: "spring", bounce: 0.3, duration: 0.7, delay: 1.5 }}>
              {JOKERS[m.joker].naam}!
            </motion.p>
            <motion.p className="tv-uitleg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 2.1 }}>
              {m.uitleg}
            </motion.p>
          </div>
        </div>
      )}
      {(m.soort === "ronde2" || m.soort === "wekker") && (
        <div className="tv-aankondiging">
          <motion.span
            className={m.soort === "wekker" ? "tv-groot-icoon rinkel" : "tv-groot-icoon"}
            initial={{ opacity: 0, scale: rustig ? 1 : 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={rustig ? zacht : { type: "spring", bounce: 0.3, duration: 0.7 }}
          >
            <Icoon naam="wekker" />
          </motion.span>
          <motion.h2 className="tv-titel-xl" initial={{ opacity: 0, y: rustig ? 0 : 24 }} animate={{ opacity: 1, y: 0 }} transition={rustig ? zacht : { type: "spring", bounce: 0, duration: 0.7, delay: 0.1 }}>
            {m.soort === "wekker" ? "De wekker gaat!" : "Ronde 2"}
          </motion.h2>
          <motion.p className="tv-uitleg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.45 }}>
            {m.soort === "wekker" ? "De tijd is om" : "De wekker loopt. Niemand weet tot wanneer."}
          </motion.p>
        </div>
      )}
    </motion.div>
  );
}
