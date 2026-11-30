// Wie van ons? (duel en groep). Tv stelt de vraag; iedereen stemt geheim; voorspellers raden wie de meeste
// stemmen krijgt. Onthulling: de tellingen draaien één voor één om.
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Gezicht, naamVan, Ring, TelWereld, TvKop, TvWereld, tril, useGame, useInvoer, useSpel } from "./gedeeld";
import type { WieVanOnsView } from "./types";

const MS = { vote: 25_000, reveal: 5_000 } as const; // spiegel van WIEVANONS in de spelmotor
const zacht = { type: "spring", bounce: 0, duration: 0.5 } as const;

function Vink() {
  return (
    <span className="gestemd" aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}

export function WieVanOnsTv() {
  const { state } = useSpel();
  const g = useGame<WieVanOnsView>();
  const label = g.mode === "duel" ? (g.questionNumber > 1 ? `Duel · vraag ${g.questionNumber}` : "Duel") : undefined;
  const timer = g.stage === "vote" ? <Ring deadline={g.deadline} totaal={MS.vote} maat="7rem" /> : null;

  if (g.stage === "vote") {
    const klaar = (id: string) => g.hasVoted.includes(id) && (!g.predictors.includes(id) || g.hasPredicted.includes(id));
    return (
      <TvWereld spel="wievanons">
        <TvKop spel="wievanons" label={label} rechts={timer} />
        <div className="vraag-blok">
          <motion.h1 key={g.questionNumber} className="vraag" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={zacht}>
            {g.question}
          </motion.h1>
          <p className="vraag-sub">
            {g.mode === "duel" ? (
              <>
                Iedereen stemt geheim. <b>{naamVan(state, g.predictors[0])}</b> en <b>{naamVan(state, g.predictors[1])}</b> voorspellen wie wint.
              </>
            ) : (
              "Stem geheim en voorspel wie de meeste stemmen krijgt."
            )}
          </p>
        </div>
        <ul className="stemmers">
          {g.voters.map((id) => (
            <li key={id} data-klaar={klaar(id) || undefined} data-voorspeller={(g.mode === "duel" && g.predictors.includes(id)) || undefined}>
              <Gezicht id={id} maat={g.voters.length > 8 ? "5rem" : "6.5rem"} />
              {klaar(id) ? <Vink /> : null}
            </li>
          ))}
        </ul>
      </TvWereld>
    );
  }

  // Onthulling: kandidaten met stemmen, van veel naar weinig, één voor één omgedraaid.
  const tally = g.tally ?? {};
  // Iedereen met stemmen, plus wie voorspeld werd (ook met 0 stemmen: dan zie je wie ernaast zat).
  const voorspeldeIds = Object.values(g.predictions ?? {});
  const kandidaten = g.voters
    .filter((id) => (tally[id] ?? 0) > 0 || voorspeldeIds.includes(id))
    .sort((a, b) => (tally[a] ?? 0) - (tally[b] ?? 0)); // oplopend: de spanning loopt op naar de winnaar
  const voorspeld = (kandidaat: string) => Object.entries(g.predictions ?? {}).filter(([, t]) => t === kandidaat).map(([p]) => p);
  const groot = kandidaten.length <= 4;
  // De onthulling duurt 5 s: de stappen krimpen mee met het aantal kandidaten.
  const stap = Math.min(0.55, 3 / Math.max(1, kandidaten.length));
  const duel = g.mode === "duel";
  return (
    <TvWereld spel="wievanons">
      <TvKop spel="wievanons" label={label} />
      <div className="vraag-blok klein">
        <h1 className="vraag klein">{g.question}</h1>
      </div>
      {kandidaten.length === 0 ? (
        <p className="leeg-melding">Niemand stemde</p>
      ) : (
        <ol className={groot ? "onthulling groot" : "onthulling"}>
          {kandidaten.map((id, i) => {
            const top = g.top?.includes(id);
            return (
              <li key={id} className="kandidaat" data-top={top || undefined}>
                <motion.div
                  className="kandidaat-kaart"
                  initial={{ rotateY: 180 }}
                  animate={{ rotateY: 0 }}
                  transition={{ type: "spring", bounce: 0.2, duration: 0.8, delay: 0.3 + i * stap }}
                >
                  <Gezicht id={id} maat={groot ? "9rem" : "6rem"} />
                  <b className="kandidaat-getal">{tally[id] ?? 0}</b>
                  <span className="kandidaat-naam">{naamVan(state, id)}</span>
                </motion.div>
                <motion.div className="voorspellers" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.5 + kandidaten.length * stap }} hidden={duel}>
                  {voorspeld(id).map((p) => (
                    <Gezicht key={p} id={p} maat="3rem" />
                  ))}
                </motion.div>
              </li>
            );
          })}
        </ol>
      )}
      {duel && g.predictions ? (
        <motion.ul className="duel-voorspellingen" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", bounce: 0, duration: 0.5, delay: 0.5 + kandidaten.length * stap }}>
          {g.predictors.map((p) => {
            const t = g.predictions?.[p];
            const goed = !!t && !!g.top?.includes(t);
            return (
              <li key={p} data-goed={goed || undefined}>
                <Gezicht id={p} maat="5rem" />
                <span className="dv-tekst">
                  <b>{naamVan(state, p)}</b> zei
                </span>
                {t ? <Gezicht id={t} maat="5rem" /> : <span className="dv-tekst">niets</span>}
                <span className="dv-uitkomst">{goed ? "goed" : "mis"}</span>
              </li>
            );
          })}
        </motion.ul>
      ) : null}
    </TvWereld>
  );
}

function Kiesrooster({ titel, sub, gekozen, onKies, ids }: { titel: string; sub: string; gekozen: string | null; onKies: (id: string) => void; ids: string[] }) {
  const { state } = useSpel();
  return (
    <>
      <p className="tel-label">{sub}</p>
      <h2 className="tel-titel">{titel}</h2>
      <div className="kiesrooster">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            className="kies druk"
            data-gekozen={gekozen === id || undefined}
            onPointerDown={() => tril(8)}
            onClick={() => onKies(id)}
          >
            <Gezicht id={id} maat={ids.length > 9 ? 58 : 84} />
            <span>{id === state.me?.id ? "Ikzelf" : naamVan(state, id)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function WieVanOnsTel() {
  const { state, ik } = useSpel();
  const g = useGame<WieVanOnsView>();
  const stuur = useInvoer();
  const [stem, setStem] = useState<string | null>(null);
  const [voorspelling, setVoorspelling] = useState<string | null>(null);
  useEffect(() => {
    setStem(null);
    setVoorspelling(null);
  }, [g.questionNumber]);
  const mijnStem = g.myVote ?? stem;
  const mijnVoorspelling = g.myPrediction ?? voorspelling;
  const ikVoorspel = !!ik && g.predictors.includes(ik);
  const timer = g.stage === "vote" ? <Ring deadline={g.deadline} totaal={MS.vote} maat="2.75rem" dikte={16} /> : null;

  if (g.stage === "vote" && ik && g.voters.includes(ik)) {
    const stap = !mijnStem ? "stem" : ikVoorspel && !mijnVoorspelling ? "voorspel" : "klaar";
    return (
      <TelWereld spel="wievanons" timer={timer}>
        <div className="sp-inhoud">
          <p className="vraag-tel">{g.question}</p>
          {stap === "stem" ? (
            <Kiesrooster
              sub="Stap 1 · geheim"
              titel="Op wie stem jij?"
              gekozen={mijnStem}
              ids={g.voters}
              onKies={(id) => {
                setStem(id);
                stuur({ t: "vote", target: id });
              }}
            />
          ) : stap === "voorspel" ? (
            <Kiesrooster
              sub={g.mode === "duel" ? "Stap 2 · dit beslist het duel" : "Stap 2 · goed voorspeld = winnen"}
              titel="Wie krijgt de meeste stemmen?"
              gekozen={mijnVoorspelling}
              ids={g.voters}
              onKies={(id) => {
                setVoorspelling(id);
                stuur({ t: "predict", target: id });
              }}
            />
          ) : (
            <div className="tel-stil">
              <div className="tel-versus">
                <span className="tel-keuze">
                  <Gezicht id={mijnStem!} maat={72} />
                  <small>gestemd</small>
                </span>
                {ikVoorspel ? (
                  <span className="tel-keuze">
                    <Gezicht id={mijnVoorspelling!} maat={72} />
                    <small>voorspeld</small>
                  </span>
                ) : null}
              </div>
              <p className="tel-groot">Klaar!</p>
              <p className="tel-zin">
                {g.hasVoted.length} van {g.voters.length} hebben gestemd
              </p>
            </div>
          )}
        </div>
      </TelWereld>
    );
  }

  if (g.stage === "vote") {
    return (
      <TelWereld spel="wievanons" timer={timer} className="midden">
        <div className="tel-stil">
          <p className="vraag-tel">{g.question}</p>
          <p className="tel-zin">De tafel stemt…</p>
        </div>
      </TelWereld>
    );
  }

  // Onthulling op de telefoon: wie won de stemming, en klopte jouw voorspelling?
  const top = g.top ?? [];
  const goed = ikVoorspel && !!g.myPrediction && top.includes(g.myPrediction);
  return (
    <TelWereld spel="wievanons" className="midden">
      <div className="tel-stil">
        <p className="vraag-tel">{g.question}</p>
        {top.length ? (
          <>
            <div className="tel-versus">
              {top.slice(0, 3).map((id) => (
                <Gezicht key={id} id={id} maat={96} />
              ))}
            </div>
            <p className="tel-groot">{top.map((id) => naamVan(state, id)).join(" & ")}</p>
            <p className="tel-zin">{g.tally && top[0] ? `${g.tally[top[0]]} stemmen` : ""}</p>
          </>
        ) : (
          <p className="tel-groot">Niemand stemde</p>
        )}
        {ikVoorspel ? <p className={goed ? "uitkomst goed" : "uitkomst mis"}>{goed ? "Goed voorspeld!" : "Mis voorspeld"}</p> : null}
      </div>
    </TelWereld>
  );
}
