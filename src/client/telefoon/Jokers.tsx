// Geheime kaarten op je eigen telefoon: jokers (mag-kaarten, max 2, als Wallet-kaarten) en opdrachten (moet-kaarten).
// Geëxporteerd zodat de spellen-bouwer ze ook tijdens een duel kan tonen (Schild/Doorschuiven werken alleen dan).
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { JokerType, PlayerAction, PublicState } from "../../game";
import { IcSlot, JokerFiguur } from "./iconen";
import { JOKERS } from "./teksten";

type Act = (a: PlayerAction) => void;

export function AlleenJij() {
  return (
    <span className="geheim">
      <IcSlot /> Alleen jij ziet dit
    </span>
  );
}

/** Mag de joker nu? Uitdaging alleen tijdens een gewone beurt en met duels aan. */
function magNu(state: PublicState, type: JokerType): boolean {
  if (!(state.phase === "turn" || state.phase === "activity" || state.phase === "unwrap")) return false;
  if (type === "uitdaging") return state.phase === "turn" && !state.activity && state.settings.duels;
  return true;
}

export function JokerHand({ state, act }: { state: PublicState; act: Act }) {
  const me = state.me;
  const rustig = useReducedMotion();
  const [gespeeld, setGespeeld] = useState<string | null>(null);
  useEffect(() => {
    if (gespeeld && !me?.jokers.some((j) => j.id === gespeeld)) setGespeeld(null);
  }, [me?.jokers, gespeeld]);
  useEffect(() => {
    if (!gespeeld) return;
    const t = setTimeout(() => setGespeeld(null), 4000); // fout of geen antwoord: knop weer vrij
    return () => clearTimeout(t);
  }, [gespeeld]);
  if (!me || me.jokers.length === 0) return null;
  return (
    <section aria-label="Jouw jokers">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "0 4px 10px" }}>
        <h2 className="sectie" style={{ margin: 0 }}>
          {me.jokers.length === 1 ? "Jouw joker" : "Jouw jokers"}
        </h2>
        <AlleenJij />
      </div>
      <AnimatePresence initial={false}>
        {me.jokers.map((j) => {
          const info = JOKERS[j.type];
          const kan = magNu(state, j.type);
          return (
            <motion.article
              key={j.id}
              className="joker"
              style={{ background: info.kleur }}
              layout={rustig ? false : "position"}
              initial={{ opacity: 0, y: rustig ? 0 : 40, scale: rustig ? 1 : 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: rustig ? 0 : -30, scale: rustig ? 1 : 0.96, transition: { duration: 0.2 } }}
              transition={{ type: "spring", bounce: 0.15, duration: 0.45 }}
            >
              <JokerFiguur type={j.type} />
              <div>
                <div className="joker-merk">Joker</div>
                <div className="joker-naam">{info.naam}</div>
              </div>
              <div className="joker-onder">
                <div className="joker-uitleg">{info.uitleg}</div>
                <button
                  className="knop joker-speel"
                  disabled={!kan || gespeeld === j.id}
                  onClick={() => {
                    setGespeeld(j.id);
                    navigator.vibrate?.(12);
                    act({ type: "playJoker", cardId: j.id });
                  }}
                >
                  {gespeeld === j.id ? "Gespeeld…" : "Speel"}
                </button>
              </div>
            </motion.article>
          );
        })}
      </AnimatePresence>
    </section>
  );
}

/** Nieuwe joker terwijl je hand vol is: kies welke weg moet (ook de nieuwe mag). */
export function JokerAanbod({ state, act }: { state: PublicState; act: Act }) {
  const aanbod = state.me?.jokerOffers[0];
  if (!state.me || !aanbod) return null;
  const opties = [aanbod, ...state.me.jokers];
  return (
    <motion.section className="melding" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} aria-label="Nieuwe joker">
      <div style={{ fontWeight: 800, fontSize: 20, letterSpacing: "-0.015em" }}>Nieuwe joker: {JOKERS[aanbod.type].naam}!</div>
      <p style={{ margin: "4px 0 12px", fontSize: 15, opacity: 0.75 }}>Je mag er twee houden. Welke gooi je weg?</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {opties.map((j) => (
          <button key={j.id} className="knop knop-breed" style={{ justifyContent: "space-between" }} onClick={() => act({ type: "resolveOffer", discardId: j.id })}>
            <span>{JOKERS[j.type].naam}</span>
            <span style={{ fontWeight: 600, opacity: 0.6 }}>{j.id === aanbod.id ? "nieuw · weg" : "weg"}</span>
          </button>
        ))}
      </div>
    </motion.section>
  );
}

/** Geheime opdracht: uitvoeren, de tafel klapt, dan "Gedaan". */
export function Opdrachten({ state, act }: { state: PublicState; act: Act }) {
  const [klaar, setKlaar] = useState<string | null>(null);
  if (!state.me || state.me.opdrachten.length === 0) return null;
  const beloning =
    state.round === 1 && (state.pile ?? 0) > 0 ? "Dan pak je een pakje van de stapel." : "Dan pak je een pakje van wie je wilt.";
  return (
    <>
      {state.me.opdrachten.map((o) => (
        <motion.section key={o.id} className="opdracht" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} aria-label="Geheime opdracht">
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span className="joker-merk">Geheime opdracht</span>
            <span className="geheim" style={{ color: "oklch(36% 0.08 60)" }}>
              <IcSlot /> Alleen jij
            </span>
          </div>
          <p className="opdracht-tekst">{o.text}</p>
          <p className="opdracht-beloning">Klapt de tafel? Tik op Gedaan. {beloning}</p>
          <button
            className="knop knop-breed"
            disabled={klaar === o.id}
            onClick={() => {
              setKlaar(o.id);
              act({ type: "opdrachtDone", opdrachtId: o.id });
            }}
          >
            Gedaan
          </button>
        </motion.section>
      ))}
    </>
  );
}
