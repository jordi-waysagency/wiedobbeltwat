// Het spel zelf: beurt (één tik op de dobbelsteen), uitpakken en het eindscherm.
// Eén Dobbelsteen3D blijft gemonteerd (elke nieuwe steen kost een WebGL-context): hij staat altijd op dezelfde plek in de boom.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import NumberFlow from "@number-flow/react";
import type { PlayerAction, PublicState } from "../../game";
import { Avatar } from "../ui/Avatar";
import { Dobbelsteen3D } from "../ui/Dobbelsteen3D";
import { JokerAanbod, JokerHand, Opdrachten } from "./Jokers";
import { ACTIES, laatsteGebeurtenis, naamVan } from "./teksten";

type Act = (a: PlayerAction) => void;

export function Beurt({ state, act, fout }: { state: PublicState; act: Act; fout: number }) {
  const me = state.me!;
  const isUp = me.isUp;
  const up = state.players.find((p) => p.id === state.up);
  const [bezig, setBezig] = useState(false);
  const rustig = useReducedMotion();

  // Na de tik: dicht tot er iets verandert (worp, fase, activiteit), er een fout komt of na 5 s.
  const sleutel = `${state.lastRoll?.seq}|${state.phase}|${!!state.activity}|${state.up}|${state.pauseDue}`;
  useEffect(() => setBezig(false), [sleutel, fout]);
  useEffect(() => {
    if (!bezig) return;
    const t = setTimeout(() => setBezig(false), 5000);
    return () => clearTimeout(t);
  }, [bezig]);

  const gooi = () => {
    if (bezig || !isUp) return;
    setBezig(true);
    navigator.vibrate?.(15);
    act({ type: "roll" });
  };

  const roll = state.lastRoll && state.lastRoll.round === state.round ? state.lastRoll : null; // oude worp uit ronde 1 niet tonen in ronde 2
  const ikGooide = roll?.playerId === me.id;
  const actie = roll ? ACTIES[roll.round][roll.value] : null;
  const uitleg = roll?.effect === "overslaan" ? "De volgende slaat over" : actie?.uitleg;
  const gebeurtenis = laatsteGebeurtenis(state);
  const stalled = me.isHost && state.stalled && !isUp && up;

  return (
    <>
      <div className="tel-inhoud" style={{ gap: 16 }}>
        {stalled ? (
          <motion.section className="melding" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 18 }}>{up!.name} gooit niet</div>
            <p style={{ margin: "2px 0 12px", fontSize: 15, opacity: 0.75 }}>Even helpen?</p>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="knop knop-hoofd" style={{ flex: 1, minHeight: 48, fontSize: 16 }} onClick={() => act({ type: "rollFor" })}>
                Gooi voor {up!.name}
              </button>
              <button className="knop" style={{ minHeight: 48, fontSize: 16 }} onClick={() => act({ type: "skip" })}>
                Sla over
              </button>
            </div>
          </motion.section>
        ) : null}
        <JokerAanbod state={state} act={act} />

        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={isUp ? "ik" : `ander-${state.up}`}
            initial={{ opacity: 0, y: rustig ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ type: "spring", bounce: 0, duration: 0.4 }}
            style={{ textAlign: "center", paddingTop: 4 }}
          >
            {isUp ? (
              <>
                <h1 className="titel titel-xl">Jij bent aan de beurt</h1>
                <p className="lead" style={{ marginTop: 8 }}>Tik op de dobbelsteen</p>
              </>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 14, textAlign: "left" }}>
                {up && <Avatar code={state.code} speler={up} plek={state.order.indexOf(up.id)} maat={64} />}
                <div style={{ minWidth: 0 }}>
                  <div className="sectie" style={{ margin: 0 }}>Aan de beurt</div>
                  <div className="titel" style={{ fontSize: 30, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {up?.name ?? "…"}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <Steen state={state} groot={isUp} bezig={bezig} onTik={gooi} />

        {!isUp && roll && actie ? (
          <motion.div key={roll.seq} className="actie" initial={{ opacity: 0, y: rustig ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: rustig ? 0 : 0.7, type: "spring", bounce: 0, duration: 0.4 }}>
            <span className="worp-blokje" aria-hidden="true">{roll.value}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--tel-tekst-3)" }}>
                {ikGooide ? "Jij gooide" : `${naamVan(state, roll.playerId)} gooide`} {roll.value}
                {roll.dubbel ? " · Dubbel!" : ""}
              </div>
              <div className="actie-titel">{actie.titel}</div>
              <div className="actie-uitleg">{uitleg}</div>
            </div>
          </motion.div>
        ) : null}
        {!isUp && gebeurtenis ? <p className="hint">{gebeurtenis}</p> : null}

        <Opdrachten state={state} act={act} />
        <JokerHand state={state} act={act} />
      </div>
      {isUp ? (
        <div className="onder">
          {roll && actie && !ikGooide ? (
            <p className="hint">
              {naamVan(state, roll.playerId)} gooide {roll.value}: {actie.titel}. Daarna jij.
            </p>
          ) : null}
          <button className="knop knop-hoofd knop-breed" onClick={gooi} disabled={bezig} aria-busy={bezig}>
            Gooi
          </button>
        </div>
      ) : null}
    </>
  );
}

/** De mini-3D-steen. Rolt naar de worp van de server zodra die binnenkomt; wiebelt zolang we wachten. */
function Steen({ state, groot, bezig, onTik }: { state: PublicState; groot: boolean; bezig: boolean; onTik: () => void }) {
  const maat = groot ? 270 : 150;
  return (
    <div className="steen-vak">
      <button
        className="steen-knop"
        onClick={onTik}
        disabled={!groot || bezig}
        data-bezig={bezig ? "ja" : "nee"}
        aria-label="Gooi de dobbelsteen"
        tabIndex={groot ? 0 : -1}
        style={{ cursor: groot ? "pointer" : "default" }}
      >
        <span className="steen" style={{ width: maat, height: maat }}>
          <Dobbelsteen3D className="steen-doek" kader="dicht" worp={state.lastRoll?.value ?? 5} rolId={state.lastRoll?.seq ?? null} />
        </span>
      </button>
    </div>
  );
}

export function Uitpakken({ state, act }: { state: PublicState; act: Act }) {
  const me = state.me!;
  const [verder, setVerder] = useState(false);
  return (
    <>
      <div className="tel-inhoud" style={{ textAlign: "center", paddingTop: 24 }}>
        <div>
          <h1 className="titel titel-xl">Uitpakken!</h1>
          <p className="lead" style={{ marginTop: 10 }}>De stapel is op. Iedereen pakt nu al zijn pakjes uit.</p>
        </div>
        <p className="lead" style={{ fontSize: 15 }}>Daarna begint ronde 2: de wekker loopt, maar niemand weet hoe lang.</p>
        <Opdrachten state={state} act={act} />
        <div style={{ textAlign: "left" }}>
          <JokerHand state={state} act={act} />
        </div>
      </div>
      <div className="onder">
        {me.isHost ? (
          <button
            className="knop knop-hoofd knop-breed"
            disabled={verder}
            onClick={() => {
              setVerder(true);
              act({ type: "continue" });
              setTimeout(() => setVerder(false), 4000);
            }}
          >
            Verder naar ronde 2
          </button>
        ) : (
          <p className="hint">{naamVan(state, state.hostId)} tikt op Verder als iedereen klaar is.</p>
        )}
      </div>
    </>
  );
}

export function Einde({ state }: { state: PublicState }) {
  const me = state.me!;
  const ik = state.players.find((p) => p.id === me.id);
  const kampioenen = state.standings?.champions ?? [];
  const ikKampioen = kampioenen.includes(me.id);
  const [getal, setGetal] = useState(0);
  const eerste = useRef(true);
  useEffect(() => {
    // tel even op naar je pepernoten (NumberFlow animeert)
    const t = setTimeout(() => setGetal(ik?.pepernoten ?? 0), eerste.current ? 400 : 0);
    eerste.current = false;
    return () => clearTimeout(t);
  }, [ik?.pepernoten]);
  return (
    <div className="tel-inhoud" style={{ textAlign: "center", paddingTop: 24 }}>
      <div>
        <h1 className="titel titel-xl">Tel je pakjes!</h1>
        <p className="lead" style={{ marginTop: 10 }}>De wekker ging. Tel hardop mee aan tafel.</p>
      </div>
      <div className="groep" style={{ padding: "22px 16px" }}>
        <div style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: 64, letterSpacing: "-0.04em", lineHeight: 1 }}>
          <NumberFlow value={getal} />
        </div>
        <div style={{ fontWeight: 700, color: "var(--tel-tekst-2)", marginTop: 4 }}>{getal === 1 ? "pepernoot" : "pepernoten"} gewonnen</div>
        {ikKampioen ? <div style={{ marginTop: 10, fontWeight: 800, color: "var(--tel-goud)" }}>Jij bent de Spellenkampioen!</div> : null}
      </div>
      {kampioenen.length > 0 && !ikKampioen ? (
        <div className="groep">
          {kampioenen.map((id) => {
            const p = state.players.find((x) => x.id === id);
            return p ? (
              <div className="rij" key={id}>
                <Avatar code={state.code} speler={p} plek={state.order.indexOf(id)} maat={44} />
                <span className="rij-label" style={{ textAlign: "left" }}>
                  {p.name}
                  <small>Spellenkampioen · {p.pepernoten} pepernoten</small>
                </span>
              </div>
            ) : null;
          })}
        </div>
      ) : null}
      <p className="lead" style={{ marginTop: "auto", fontWeight: 600 }}>Wie veel heeft, deelt een beetje.</p>
    </div>
  );
}
