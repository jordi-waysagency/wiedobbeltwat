// Tijdlijn (duel en groep). Telefoon: trek de hendel van de krantenpers omlaag, leg de kop op de juiste plek.
// Tv: de krant rolt uit de pers met de kop; per speler een rij knipsels met jaartallen.
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Gezicht, naamVan, Ring, TelWereld, TvKop, TvWereld, tril, useGame, useInvoer, useSpel } from "./gedeeld";
import type { TijdlijnLijn, TijdlijnView } from "./types";

const MS = { duel: 60_000, group: 40_000 } as const; // spiegel van TIJDLIJN in de spelmotor
const zacht = { type: "spring", bounce: 0, duration: 0.45 } as const;

// ───────────────────────────── tv ─────────────────────────────

/** Onthoud welke kop het laatst uit de pers kwam (van wie dan ook). */
function useLaatsteKop(g: TijdlijnView) {
  const vorige = useRef<Record<string, string | null>>({});
  const [kop, setKop] = useState<{ id: string; headline: string } | null>(null);
  useEffect(() => {
    let nieuw: { id: string; headline: string } | null = null;
    for (const id of g.players) {
      const h = g.lines[id]?.pending?.headline ?? null;
      if (h && vorige.current[id] !== h) nieuw = { id, headline: h };
      vorige.current[id] = h;
    }
    if (nieuw) setKop(nieuw);
    else if (!kop) {
      const iemand = g.players.find((id) => g.lines[id]?.pending);
      if (iemand) setKop({ id: iemand, headline: g.lines[iemand].pending!.headline });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g]);
  return kop;
}

function Knipsels({ lijn, doel, groot }: { lijn: TijdlijnLijn; doel: number; groot?: boolean }) {
  const leeg = Math.max(0, doel - lijn.cards.length);
  return (
    <ol className={groot ? "knipsels groot" : "knipsels"}>
      {lijn.cards.map((c) => (
        <motion.li key={c.headline} layout className="knipsel" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={zacht}>
          {c.year}
        </motion.li>
      ))}
      {Array.from({ length: leeg }, (_, i) => (
        <li key={`leeg${i}`} className="knipsel leeg" aria-hidden="true" />
      ))}
    </ol>
  );
}

export function TijdlijnTv() {
  const { state } = useSpel();
  const g = useGame<TijdlijnView>();
  const kop = useLaatsteKop(g);
  const veel = g.players.length > 6;
  return (
    <TvWereld spel="tijdlijn">
      <TvKop spel="tijdlijn" label={g.mode === "duel" ? "Duel" : undefined} rechts={<Ring deadline={g.deadline} totaal={MS[g.mode]} maat="7rem" />} />
      <div className="pers">
        <div className="pers-rollen" aria-hidden="true">
          <span />
          <span />
        </div>
        <div className="pers-uitvoer">
          <AnimatePresence mode="popLayout" initial={false}>
            {kop ? (
              <motion.article
                key={kop.headline}
                className="krant"
                initial={{ clipPath: "inset(0 0 100% 0)", y: -30 }}
                animate={{ clipPath: "inset(0 0 0% 0)", y: 0 }}
                exit={{ opacity: 0, y: 30 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              >
                <p className="krant-kop">{kop.headline}</p>
                <p className="krant-voet">
                  <Gezicht id={kop.id} maat="3rem" /> {naamVan(state, kop.id)} trok aan de hendel
                </p>
              </motion.article>
            ) : (
              <motion.article key="leeg" className="krant leeg" exit={{ opacity: 0 }}>
                <p className="krant-kop">Trek aan de hendel op je telefoon</p>
              </motion.article>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className={veel ? "banen twee" : "banen"}>
        {g.players.map((id) => {
          const l = g.lines[id];
          if (!l) return null;
          return (
            <div key={id} className="baan">
              <Gezicht id={id} maat={veel ? "3.5rem" : "4.5rem"} />
              {!veel ? <span className="baan-naam">{naamVan(state, id)}</span> : null}
              <Knipsels lijn={l} doel={g.target} groot={!veel} />
              <b className="baan-stand">
                {l.cards.length - 1}
                <span>/{g.target - 1}</span>
              </b>
            </div>
          );
        })}
      </div>
    </TvWereld>
  );
}

// ───────────────────────────── telefoon ─────────────────────────────

/** De hendel van de krantenpers: omlaag vegen (1:1 met de vinger), loslaten = trekken. Tikken mag ook. */
function Hendel({ onTrek }: { onTrek: () => void }) {
  const y = useMotionValue(0);
  const BEREIK = 150;
  const vulling = useTransform(y, [0, BEREIK], [0, 1]);
  const voorbij = useRef(false);
  const trek = () => {
    tril([8, 30, 20]);
    onTrek();
  };
  return (
    <div className="hendel">
      <div className="hendel-gleuf" aria-hidden="true">
        <motion.span className="hendel-spoor" style={{ scaleY: vulling }} />
      </div>
      <motion.button
        type="button"
        className="hendel-knop"
        aria-label="Trek aan de hendel"
        style={{ y }}
        drag="y"
        dragConstraints={{ top: 0, bottom: BEREIK }}
        dragElastic={0.12}
        dragMomentum={false}
        onDrag={() => {
          const over = y.get() > BEREIK * 0.6;
          if (over && !voorbij.current) tril(8);
          voorbij.current = over;
        }}
        onDragEnd={(_, info) => {
          const raak = y.get() > BEREIK * 0.6 || info.velocity.y > 600;
          animate(y, 0, { type: "spring", bounce: 0.35, duration: 0.5, velocity: info.velocity.y });
          voorbij.current = false;
          if (raak) trek();
        }}
        onTap={() => {
          if (Math.abs(y.get()) < 4) {
            animate(y, [0, BEREIK, 0], { duration: 0.45, times: [0, 0.4, 1], ease: [0.23, 1, 0.32, 1] });
            trek();
          }
        }}
      >
        <span className="hendel-greep" />
      </motion.button>
      <p className="hendel-uitleg">Trek de hendel omlaag</p>
    </div>
  );
}

export function TijdlijnTel() {
  const { ik } = useSpel();
  const g = useGame<TijdlijnView>();
  const stuur = useInvoer();
  const mijn = ik ? g.lines[ik] : undefined;
  const timer = <Ring deadline={g.deadline} totaal={MS[g.mode]} maat="2.75rem" dikte={16} />;

  // Goed of fout afleiden uit het verschil in kaarten en missers.
  const vorig = useRef<{ n: number; mis: number } | null>(null);
  const [melding, setMelding] = useState<{ goed: boolean; k: number } | null>(null);
  const [bezig, setBezig] = useState<"trek" | "leg" | null>(null);
  useEffect(() => {
    // Een verloren of geweigerd bericht mag de hendel niet blokkeren.
    if (!bezig) return;
    const t = setTimeout(() => setBezig(null), 2000);
    return () => clearTimeout(t);
  }, [bezig]);
  useEffect(() => {
    if (!mijn) return;
    const nu = { n: mijn.cards.length, mis: mijn.wrong };
    const v = vorig.current;
    if (v && nu.n > v.n) {
      setMelding({ goed: true, k: Date.now() });
      tril([12, 40, 12]);
    } else if (v && nu.mis > v.mis) {
      setMelding({ goed: false, k: Date.now() });
      tril(60);
    }
    vorig.current = nu;
    setBezig(null);
  }, [mijn?.cards.length, mijn?.wrong, mijn?.pending?.headline]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!melding) return;
    const t = setTimeout(() => setMelding(null), 1800);
    return () => clearTimeout(t);
  }, [melding]);

  if (!mijn) {
    return (
      <TelWereld spel="tijdlijn" timer={timer} className="midden">
        <div className="tel-stil">
          <p className="tel-groot">Tijdlijn-duel</p>
          <p className="tel-zin">Kijk op de tv wie de koppen het snelst op volgorde legt.</p>
        </div>
      </TelWereld>
    );
  }

  const anderen = g.players.filter((p) => p !== ik);
  const stand = mijn.cards.length - 1;
  const pending = mijn.pending;
  return (
    <TelWereld spel="tijdlijn" timer={timer}>
      <div className="sp-inhoud tijdlijn-tel">
        <div className="tijdlijn-stand">
          <div className="stipjes-rij">
            <ol className="stipjes" aria-hidden="true">
              {Array.from({ length: g.target - 1 }, (_, i) => (
                <li key={i} data-aan={i < stand || undefined} />
              ))}
            </ol>
            <span className="stipjes-label">
              {stand} van {g.target - 1} goed
            </span>
          </div>
          {anderen.length <= 3 ? (
            <div className="tegenstand">
              {anderen.map((id) => (
                <span key={id}>
                  <Gezicht id={id} maat={28} /> {(g.lines[id]?.cards.length ?? 1) - 1}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {pending ? (
            <motion.div
              key={pending.headline}
              className="krant klein"
              initial={{ clipPath: "inset(0 0 100% 0)", y: -16 }}
              animate={{ clipPath: "inset(0 0 0% 0)", y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            >
              <p className="krant-kop">{pending.headline}</p>
              <p className="krant-vraag">Waar hoort deze? Tik een plek.</p>
            </motion.div>
          ) : (
            <motion.div key="hendel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <Hendel
                onTrek={() => {
                  if (bezig) return;
                  setBezig("trek");
                  stuur({ t: "pull" });
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <ol className="lijn">
          {pending ? <Plek index={0} bezig={bezig === "leg"} onKies={(i) => { setBezig("leg"); tril(10); stuur({ t: "place", index: i }); }} /> : null}
          {mijn.cards.map((c, i) => (
            <li key={c.headline} className="lijn-item">
              <motion.div layout className="lijn-kaart" data-start={i === 0 && mijn.cards.length === 1 ? true : undefined} transition={zacht}>
                <b>{c.year}</b>
                <span>{c.headline}</span>
              </motion.div>
              {pending ? <Plek index={i + 1} bezig={bezig === "leg"} onKies={(j) => { setBezig("leg"); tril(10); stuur({ t: "place", index: j }); }} /> : null}
            </li>
          ))}
        </ol>
      </div>
      <AnimatePresence>
        {melding ? (
          <motion.div
            key={melding.k}
            className={melding.goed ? "sp-melding goed" : "sp-melding mis"}
            initial={{ y: 30, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 10, opacity: 0 }}
            transition={{ type: "spring", bounce: melding.goed ? 0.35 : 0, duration: 0.45 }}
          >
            {melding.goed ? "Goed!" : "Mis! Die kaart is weg."}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </TelWereld>
  );
}

function Plek({ index, onKies, bezig }: { index: number; onKies: (i: number) => void; bezig: boolean }) {
  return (
    <button type="button" className="plek druk" disabled={bezig} onClick={() => onKies(index)} aria-label={`Leg hier (plek ${index + 1})`}>
      <span>Hier</span>
    </button>
  );
}
