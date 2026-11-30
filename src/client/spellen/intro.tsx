// Duel: tegenstander kiezen en de versus-intro. Pietenpauze: de intro voor iedereen.
import { motion } from "motion/react";
import { useState } from "react";
import type { GameId } from "../../game";
import { T } from "../../game/types";
import { Gezicht, naamVan, Ring, SPELLEN, SpelBeeld, TelWereld, tril, TvWereld, useSpel, VERMINDERD } from "./gedeeld";

const veer = { type: "spring", bounce: 0.25, duration: 0.7 } as const;
const zacht = { type: "spring", bounce: 0, duration: 0.5 } as const;

// ───────────────────────────── kiezen ─────────────────────────────

export function KiezenTv() {
  const { state } = useSpel();
  const a = state.activity!;
  return (
    <TvWereld spel={null} soort="duel" className="midden">
      <Ring deadline={a.deadline} totaal={T.chooseOpponent} maat="7rem" className="tv-ring-hoek" />
      <div className="sp-stapel">
        <motion.p className="duel-woord" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={veer}>
          Duel!
        </motion.p>
        <motion.div className="kiest" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.15 }}>
          <Gezicht id={a.challengerId!} maat="7rem" />
          <p>
            <b>{naamVan(state, a.challengerId)}</b> kiest een tegenstander
          </p>
        </motion.div>
      </div>
    </TvWereld>
  );
}

export function KiezenTel() {
  const { state, act, ik } = useSpel();
  const a = state.activity!;
  const [gekozen, setGekozen] = useState<string | null>(null);
  if (a.challengerId !== ik) {
    return (
      <TelWereld spel={null} soort="duel" className="midden">
        <div className="tel-stil">
          <p className="tel-groot">Duel!</p>
          <Gezicht id={a.challengerId!} maat={96} />
          <p className="tel-zin">
            <b>{naamVan(state, a.challengerId)}</b> kiest een tegenstander…
          </p>
        </div>
      </TelWereld>
    );
  }
  const anderen = state.order.filter((id) => id !== ik);
  return (
    <TelWereld spel={null} soort="duel">
      <div className="sp-inhoud">
        <div className="tel-titelrij">
          <h1 className="tel-titel">Kies je tegenstander</h1>
          <Ring deadline={a.deadline} totaal={T.chooseOpponent} maat="2.75rem" dikte={16} />
        </div>
        <div className="kiesrooster">
          {anderen.map((id) => (
            <button
              key={id}
              type="button"
              className="kies druk"
              data-gekozen={gekozen === id || undefined}
              disabled={gekozen !== null}
              onPointerDown={() => tril()}
              onClick={() => {
                setGekozen(id);
                act({ type: "chooseOpponent", playerId: id });
              }}
            >
              <Gezicht id={id} maat={anderen.length > 9 ? 58 : 84} />
              <span>{naamVan(state, id)}</span>
            </button>
          ))}
        </div>
      </div>
    </TelWereld>
  );
}

// ───────────────────────────── versus ─────────────────────────────

function Titelkaart({ spel, groot }: { spel: GameId; groot?: boolean }) {
  const m = SPELLEN[spel];
  return (
    <div className={groot ? "titelkaart groot" : "titelkaart"}>
      <span className="titelkaart-beeld">
        <SpelBeeld spel={spel} />
      </span>
      <div>
        <p className="titelkaart-naam">{m.titel}</p>
        <p className="titelkaart-regel">{m.regel}</p>
      </div>
    </div>
  );
}

export function DuelIntroTv() {
  const { state } = useSpel();
  const a = state.activity!;
  const spel = a.gameId!;
  const rm = VERMINDERD();
  return (
    <TvWereld spel={spel} className="midden">
      <div className="versus">
        <motion.div className="versus-kant" initial={rm ? { opacity: 0 } : { x: "-40vw", opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={zacht}>
          <Gezicht id={a.challengerId!} maat="13rem" />
          <p>{naamVan(state, a.challengerId)}</p>
        </motion.div>
        <motion.p className="duel-woord" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...veer, delay: 0.35 }}>
          Duel!
        </motion.p>
        <motion.div className="versus-kant" initial={rm ? { opacity: 0 } : { x: "40vw", opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={zacht}>
          <Gezicht id={a.opponentId!} maat="13rem" />
          <p>{naamVan(state, a.opponentId)}</p>
        </motion.div>
      </div>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.8 }}>
        <Titelkaart spel={spel} groot />
      </motion.div>
    </TvWereld>
  );
}

export function DuelIntroTel() {
  const { state, ik } = useSpel();
  const a = state.activity!;
  const spel = a.gameId!;
  const ikDoeMee = ik === a.challengerId || ik === a.opponentId;
  const tegen = ik === a.challengerId ? a.opponentId : a.challengerId;
  return (
    <TelWereld spel={spel} className="midden">
      <div className="tel-stil">
        {ikDoeMee ? (
          <>
            <p className="tel-label">Jij speelt tegen</p>
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={veer}>
              <Gezicht id={tegen!} maat={120} />
            </motion.div>
            <p className="tel-groot">{naamVan(state, tegen)}</p>
          </>
        ) : (
          <>
            <div className="tel-versus">
              <Gezicht id={a.challengerId!} maat={88} />
              <span>tegen</span>
              <Gezicht id={a.opponentId!} maat={88} />
            </div>
            <p className="tel-zin">
              <b>{naamVan(state, a.challengerId)}</b> en <b>{naamVan(state, a.opponentId)}</b> duelleren
            </p>
          </>
        )}
        <Titelkaart spel={spel} />
      </div>
    </TelWereld>
  );
}

// ───────────────────────────── Pietenpauze ─────────────────────────────

export function PauzeIntroTv() {
  const { state } = useSpel();
  const a = state.activity!;
  const spel = a.gameId!;
  return (
    <TvWereld spel={spel} soort="pause" className="midden">
      <motion.p className="pauze-woord" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={veer}>
        Pietenpauze!
      </motion.p>
      <motion.p className="pauze-sub" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.25 }}>
        Iedereen doet mee
      </motion.p>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.55 }}>
        <Titelkaart spel={spel} groot />
      </motion.div>
      <div className="pauze-gezichten">
        {state.order.map((id, i) => (
          <motion.span key={id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.7 + Math.sqrt(i) * 0.08 }}>
            <Gezicht id={id} maat="4.5rem" />
          </motion.span>
        ))}
      </div>
    </TvWereld>
  );
}

export function PauzeIntroTel() {
  const { state } = useSpel();
  const spel = state.activity!.gameId!;
  return (
    <TelWereld spel={spel} soort="pause" className="midden">
      <div className="tel-stil">
        <motion.p className="tel-groot" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={veer}>
          Pietenpauze!
        </motion.p>
        <p className="tel-zin">Iedereen doet mee. Kijk op je telefoon.</p>
        <Titelkaart spel={spel} />
      </div>
    </TelWereld>
  );
}
