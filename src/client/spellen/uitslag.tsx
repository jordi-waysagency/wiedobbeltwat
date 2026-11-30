// Uitslag: duelwinnaar kiest zijn beloning; Pietenpauze toont winnaars (joker) en wie de opdracht krijgt.
import { motion } from "motion/react";
import { useState } from "react";
import { PEPERNOTEN, T } from "../../game/types";
import { Gezicht, naamVan, Ring, TelWereld, tril, TvWereld, useSpel } from "./gedeeld";

const veer = { type: "spring", bounce: 0.3, duration: 0.7 } as const;
const zacht = { type: "spring", bounce: 0, duration: 0.5 } as const;

function Pepernoot({ className }: { className?: string }) {
  return <span className={["pepernoot-icoon", className].filter(Boolean).join(" ")} aria-hidden="true" />;
}

// ───────────────────────────── duel ─────────────────────────────

export function BeloningTv() {
  const { state } = useSpel();
  const a = state.activity!;
  return (
    <TvWereld spel={a.gameId} className="midden">
      <Ring deadline={a.deadline} totaal={T.reward} maat="7rem" className="tv-ring-hoek" />
      <motion.div className="winnaar" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={veer}>
        <span className="winnaar-gloed" aria-hidden="true" />
        <Gezicht id={a.winnerId!} maat="16rem" />
      </motion.div>
      <motion.h1 className="winnaar-naam" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.2 }}>
        {naamVan(state, a.winnerId)} wint!
      </motion.h1>
      <motion.p className="winnaar-sub" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.35 }}>
        <Pepernoot /> +{PEPERNOTEN.duel} <span className="punt">·</span> kiest: een pakje van {naamVan(state, a.loserId)} of een joker
      </motion.p>
    </TvWereld>
  );
}

export function BeloningTel() {
  const { state, act, ik } = useSpel();
  const a = state.activity!;
  const [keuze, setKeuze] = useState<"pakje" | "joker" | null>(null);
  if (ik === a.winnerId) {
    const kies = (c: "pakje" | "joker") => {
      if (keuze) return;
      setKeuze(c);
      tril([10, 40, 18]);
      act({ type: "chooseReward", choice: c });
    };
    return (
      <TelWereld spel={a.gameId}>
        <div className="sp-inhoud">
          <div className="tel-titelrij">
            <h1 className="tel-titel">Je wint! Kies:</h1>
            <Ring deadline={a.deadline} totaal={T.reward} maat="2.75rem" dikte={16} />
          </div>
          <div className="beloningen">
            <button type="button" className="beloning druk" data-gekozen={keuze === "pakje" || undefined} disabled={!!keuze} onClick={() => kies("pakje")}>
              <Gezicht id={a.loserId!} maat={72} />
              <span className="beloning-titel">Pak een pakje</span>
              <span className="beloning-sub">van {naamVan(state, a.loserId)}</span>
            </button>
            <button type="button" className="beloning druk" data-gekozen={keuze === "joker" || undefined} disabled={!!keuze} onClick={() => kies("joker")}>
              <span className="beloning-joker" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />
                </svg>
              </span>
              <span className="beloning-titel">Trek een joker</span>
              <span className="beloning-sub">geheim, voor later</span>
            </button>
          </div>
          <p className="tel-voet">Niets gekozen? Dan pak je een pakje.</p>
        </div>
      </TelWereld>
    );
  }
  const ikVerloor = ik === a.loserId;
  return (
    <TelWereld spel={a.gameId} className="midden">
      <div className="tel-stil">
        <Gezicht id={a.winnerId!} maat={120} />
        <p className="tel-groot">{naamVan(state, a.winnerId)} wint!</p>
        <p className="tel-zin">{ikVerloor ? "Kiest een pakje van jou, of een joker…" : "Kiest een pakje of een joker…"}</p>
      </div>
    </TelWereld>
  );
}

// ───────────────────────────── Pietenpauze ─────────────────────────────

export function PauzeUitslagTv() {
  const { state } = useSpel();
  const a = state.activity!;
  const winners = a.winners ?? [];
  const groot = winners.length <= 3 ? "11rem" : winners.length <= 6 ? "7.5rem" : "5.5rem";
  return (
    <TvWereld spel={a.gameId} soort="pause" className="midden">
      {winners.length ? (
        <>
          <div className="winnaars">
            {winners.map((id, i) => (
              <motion.div key={id} className="winnaars-een" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...veer, delay: 0.1 + Math.sqrt(i) * 0.12 }}>
                <Gezicht id={id} maat={groot} />
                <p>{naamVan(state, id)}</p>
              </motion.div>
            ))}
          </div>
          <motion.p className="winnaar-sub" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.45 }}>
            {winners.length === 1 ? "wint" : "winnen"} een joker <span className="punt">·</span> <Pepernoot /> +{PEPERNOTEN.group}
          </motion.p>
        </>
      ) : (
        <h1 className="winnaar-naam">Niemand wint deze keer</h1>
      )}
      {a.lastId ? (
        <motion.div className="opdracht-regel" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...zacht, delay: 0.9 }}>
          <Gezicht id={a.lastId} maat="4.5rem" />
          <p>
            <b>{naamVan(state, a.lastId)}</b> krijgt een geheime opdracht
          </p>
        </motion.div>
      ) : null}
    </TvWereld>
  );
}

export function PauzeUitslagTel() {
  const { state, ik } = useSpel();
  const a = state.activity!;
  const winners = a.winners ?? [];
  const opdracht = state.me?.opdrachten[state.me.opdrachten.length - 1];
  if (ik && winners.includes(ik)) {
    return (
      <TelWereld spel={a.gameId} soort="pause" className="midden">
        <div className="tel-stil">
          <motion.span className="beloning-joker groot" initial={{ rotate: -12, scale: 0.8, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={veer} aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />
            </svg>
          </motion.span>
          <p className="tel-groot">Je wint!</p>
          <p className="tel-zin">Je krijgt een joker. Alleen jij ziet hem.</p>
        </div>
      </TelWereld>
    );
  }
  if (ik && ik === a.lastId) {
    return (
      <TelWereld spel={a.gameId} soort="pause" className="midden">
        <div className="tel-stil">
          <p className="tel-label">Geheime opdracht · alleen jij ziet dit</p>
          <motion.div className="opdrachtkaart" initial={{ rotateY: -90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={zacht}>
            {opdracht?.text ?? "Je krijgt een opdracht."}
          </motion.div>
          <p className="tel-zin">Gedaan? Dan tik je straks bij je opdrachten op ‘gedaan’.</p>
        </div>
      </TelWereld>
    );
  }
  return (
    <TelWereld spel={a.gameId} soort="pause" className="midden">
      <div className="tel-stil">
        {winners.length ? (
          <>
            <div className="tel-versus">
              {winners.slice(0, 4).map((id) => (
                <Gezicht key={id} id={id} maat={72} />
              ))}
            </div>
            <p className="tel-groot">{winners.length === 1 ? `${naamVan(state, winners[0])} wint` : `${winners.length} winnaars`}</p>
          </>
        ) : (
          <p className="tel-groot">Niemand wint</p>
        )}
        <p className="tel-zin">Het spel gaat zo verder.</p>
      </div>
    </TelWereld>
  );
}
