// Omschrijf het! (duel). Tv: grote zandloper-ring + 5 vakjes die oplichten, nooit de woorden.
// Telefoon van de omschrijver: kaart omdraaien, dan 5 woorden als lijst om af te tikken.
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Gezicht, naamVan, Ring, TelWereld, TvKop, TvWereld, tril, useGame, useInvoer, useSpel } from "./gedeeld";
import type { OmschrijfView } from "./types";

const MS = { ready: 10_000, describe: 30_000 } as const; // spiegel van OMSCHRIJF in de spelmotor
const veer = { type: "spring", bounce: 0.3, duration: 0.5 } as const;

function Vakjes({ goed, groot }: { goed: boolean[]; groot?: boolean }) {
  return (
    <ol className={groot ? "vakjes groot" : "vakjes"} aria-label={`${goed.filter(Boolean).length} van 5 geraden`}>
      {goed.map((g, i) => (
        <li key={i} data-aan={g || undefined}>
          <motion.span initial={false} animate={{ scale: g ? 1 : 0.6, opacity: g ? 1 : 0 }} transition={veer}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </motion.span>
        </li>
      ))}
    </ol>
  );
}

export function OmschrijfTv() {
  const { state } = useSpel();
  const g = useGame<OmschrijfView>();
  const wie = g.describer;
  const leeg = [false, false, false, false, false];
  const goed = (wie && g.guessed[wie]) || leeg;
  return (
    <TvWereld spel="omschrijf">
      <TvKop spel="omschrijf" label="Duel" />
      <div className="omschrijf-tv">
        <div className="zandloper">
          <Ring deadline={g.deadline} totaal={g.stage === "ready" ? MS.ready : MS.describe} maat="30rem" dikte={9} getal={g.stage === "describe"} />
          {g.stage === "ready" ? (
            <div className="zandloper-midden">
              <Gezicht id={wie!} maat="12rem" />
            </div>
          ) : null}
        </div>
        <div className="omschrijf-rechts">
          {wie ? (
            <div className="wie-nu">
              {g.stage === "describe" ? <Gezicht id={wie} maat="6rem" /> : null}
              <p>
                {g.stage === "ready" ? (
                  <>
                    <b>{naamVan(state, wie)}</b> draait de kaart om
                  </>
                ) : (
                  <>
                    <b>{naamVan(state, wie)}</b> omschrijft. Raad hardop!
                  </>
                )}
              </p>
            </div>
          ) : null}
          <Vakjes goed={goed} groot />
          <ul className="stand">
            {g.players.map((id) => {
              const klaar = g.players.indexOf(id) < g.players.indexOf(wie ?? "") || g.stage === "done";
              return (
                <li key={id} data-nu={id === wie || undefined}>
                  <Gezicht id={id} maat="4.5rem" />
                  <span className="stand-naam">{naamVan(state, id)}</span>
                  <b className="stand-getal">{id === wie || klaar ? g.scores[id] ?? 0 : "–"}</b>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </TvWereld>
  );
}

export function OmschrijfTel() {
  const { state, ik } = useSpel();
  const g = useGame<OmschrijfView>();
  const stuur = useInvoer();
  const wie = g.describer;
  const ikNu = ik === wie && g.stage !== "done";
  const serverGoed = (ik && g.guessed[ik]) || [false, false, false, false, false];
  // Optimistisch afvinken: direct zichtbaar, de server bevestigt.
  const [lokaal, setLokaal] = useState<boolean[] | null>(null);
  const [omgedraaid, setOmgedraaid] = useState(false);
  const serverKey = serverGoed.join();
  useEffect(() => setLokaal(null), [serverKey, g.stage, wie]);
  useEffect(() => setOmgedraaid(false), [wie]);
  const goed = lokaal ?? serverGoed;
  const timer = g.stage !== "done" ? <Ring deadline={g.deadline} totaal={g.stage === "ready" ? MS.ready : MS.describe} maat="2.75rem" dikte={16} /> : null;

  if (ikNu && g.stage === "ready") {
    return (
      <TelWereld spel="omschrijf" timer={timer}>
        <div className="sp-inhoud midden">
          <p className="tel-zin">Jij omschrijft. De tafel raadt hardop.</p>
          <button
            type="button"
            className="omdraaikaart druk"
            data-om={omgedraaid || undefined}
            onClick={() => {
              if (omgedraaid) return;
              setOmgedraaid(true);
              tril(15);
              stuur({ t: "reveal" });
            }}
          >
            <span className="omdraaikaart-beeld" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />
              </svg>
            </span>
            <span className="omdraaikaart-tekst">Draai je kaart om</span>
            <span className="omdraaikaart-sub">30 seconden, 5 woorden</span>
          </button>
        </div>
      </TelWereld>
    );
  }

  if (ikNu && g.stage === "describe") {
    const woorden = g.myWords ?? [];
    const aantal = goed.filter(Boolean).length;
    return (
      <TelWereld spel="omschrijf" timer={timer}>
        <div className="sp-inhoud">
          <p className="tel-label">Tik af wat geraden is · {aantal} van 5</p>
          <motion.ul className="woordlijst" initial={{ rotateX: -70, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ type: "spring", bounce: 0.15, duration: 0.55 }}>
            {woorden.map((w, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="woord druk"
                  aria-pressed={goed[i]}
                  onClick={() => {
                    const n = goed.slice();
                    n[i] = !n[i];
                    setLokaal(n);
                    tril(n[i] ? 14 : 6);
                    stuur({ t: "toggle", index: i });
                  }}
                >
                  <span className="woord-tekst">{w}</span>
                  <span className="vink" data-aan={goed[i] || undefined} aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                </button>
              </li>
            ))}
          </motion.ul>
          <button type="button" className="knop-tweede druk" onClick={() => stuur({ t: "done" })}>
            Klaar, volgende
          </button>
        </div>
      </TelWereld>
    );
  }

  // Toeschouwer, of dueller die nog moet of al geweest is.
  const ikDuel = ik && g.players.includes(ik);
  const ikStraks = ikDuel && g.players.indexOf(ik!) > g.players.indexOf(wie ?? "");
  const wieGoed = (wie && g.guessed[wie]) || [false, false, false, false, false];
  return (
    <TelWereld spel="omschrijf" timer={timer} className="midden">
      <div className="tel-stil">
        {wie ? <Gezicht id={wie} maat={104} /> : null}
        <p className="tel-groot">{g.stage === "ready" ? `${naamVan(state, wie)} is aan de beurt` : `${naamVan(state, wie)} omschrijft`}</p>
        <p className="tel-zin">{ikStraks ? "Jij bent hierna. Raad nu mee!" : "Raad hardop mee!"}</p>
        <Vakjes goed={wieGoed} />
        {ikDuel && !ikStraks && g.myWords ? (
          <p className="tel-voet">Jij had er {g.scores[ik!] ?? 0} goed.</p>
        ) : null}
      </div>
    </TelWereld>
  );
}
