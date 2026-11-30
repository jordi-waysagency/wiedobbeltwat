// Het slotmoment van een duel, ná de activiteit: de server sluit het duel zodra de winnaar kiest, dus dit
// leest het feed-event `duelBeloning`. Pakje → groot "Pak 'm!" (winnaar pakt bij de verliezer); joker → "Joker!".
// Bedoeld om altijd gemonteerd te zijn in TvApp/TelefoonApp (rendert niets als er geen vers moment is).
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { PublicState } from "../../game";
import { Gezicht, SpelProvider, naamVan, tril } from "./gedeeld";

const DUUR = 3200;

type Beloning = Extract<PublicState["feed"][number], { kind: "duelBeloning" }>;

function useVersMoment(state: PublicState) {
  const gezien = useRef<number | null>(null);
  const [moment, setMoment] = useState<Beloning | null>(null);
  useEffect(() => {
    const e = [...state.feed].reverse().find((x): x is Beloning => x.kind === "duelBeloning");
    if (!e || (gezien.current !== null && e.seq <= gezien.current)) return;
    const eerste = gezien.current === null;
    gezien.current = e.seq;
    // Bij het monteren alleen een vers moment tonen (na herladen niet opnieuw afspelen); daarna telt alleen seq.
    if (eerste && Date.now() - e.at > DUUR) return;
    setMoment(e);
    const t = setTimeout(() => setMoment((m) => (m?.seq === e.seq ? null : m)), DUUR);
    return () => clearTimeout(t);
  }, [state.feed]);
  return moment;
}

function Inhoud({ state, m, tv }: { state: PublicState; m: Beloning; tv: boolean }) {
  const pakje = m.choice === "pakje";
  const maat = tv ? "11rem" : 96;
  return (
    <div className={tv ? "moment moment-tv" : "moment moment-tel"}>
      <motion.p className="moment-kreet" initial={{ scale: 0.7, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", bounce: 0.45, duration: 0.6 }}>
        {pakje ? "Pak ’m!" : "Joker!"}
      </motion.p>
      <motion.div className="moment-rij" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", bounce: 0, duration: 0.5, delay: 0.2 }}>
        <Gezicht id={m.winnerId} maat={maat} />
        {pakje ? (
          <>
            <span className="moment-pijl" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M19 12H5M11 6l-6 6 6 6" />
              </svg>
            </span>
            <Gezicht id={m.loserId} maat={maat} />
          </>
        ) : null}
      </motion.div>
      <motion.p className="moment-zin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.35 }}>
        {pakje ? (
          <>
            <b>{naamVan(state, m.winnerId)}</b> pakt een pakje van <b>{naamVan(state, m.loserId)}</b>
          </>
        ) : (
          <>
            <b>{naamVan(state, m.winnerId)}</b> trekt een joker
          </>
        )}
      </motion.p>
    </div>
  );
}

function Moment({ state, tv }: { state: PublicState; tv: boolean }) {
  const m = useVersMoment(state);
  useEffect(() => {
    if (m && !tv) tril([12, 40, 24]);
  }, [m, tv]);
  return (
    <SpelProvider value={{ state, act: () => {}, ik: state.me?.id ?? null }}>
      <AnimatePresence>
        {m ? (
          <motion.div key={m.seq} className="moment-laag" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <Inhoud state={state} m={m} tv={tv} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </SpelProvider>
  );
}

/** Tv: altijd monteren (buiten de activiteit). */
export function SpelMomentTv({ state }: { state: PublicState }) {
  return <Moment state={state} tv />;
}
/** Telefoon: altijd monteren (buiten de activiteit). */
export function SpelMomentTelefoon({ state }: { state: PublicState }) {
  return <Moment state={state} tv={false} />;
}
