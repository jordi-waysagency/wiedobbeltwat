// Duel-momenten die de engine als activiteit-stappen afhandelt (activity.kind "duel"):
//   stage "choose" → de uitdager kiest een tegenstander (chooseOpponent)
//   stage "reward" → de winnaar kiest pakje of joker (chooseReward)
// Omdat TelefoonApp tijdens een activiteit alleen <SpelTelefoon/> toont, monteert de spellen-bouwer deze twee.
import { useState } from "react";
import { motion } from "motion/react";
import type { PlayerAction, PublicState } from "../../game";
import { Avatar } from "../ui/Avatar";
import { naamVan } from "./teksten";

type Act = (a: PlayerAction) => void;

export function KiesTegenstander({ state, act }: { state: PublicState; act: Act }) {
  const a = state.activity;
  const [gekozen, setGekozen] = useState<string | null>(null);
  if (!a || a.kind !== "duel" || !state.me) return null;
  const ikKies = a.challengerId === state.me.id;
  if (!ikKies) {
    const uitdager = state.players.find((p) => p.id === a.challengerId);
    return (
      <div className="tel-inhoud" style={{ alignItems: "center", textAlign: "center", paddingTop: 32 }}>
        {uitdager && <Avatar code={state.code} speler={uitdager} plek={state.order.indexOf(uitdager.id)} maat={96} />}
        <h1 className="titel">Duel!</h1>
        <p className="lead">{naamVan(state, a.challengerId)} kiest een tegenstander…</p>
      </div>
    );
  }
  const anderen = state.players.filter((p) => p.id !== state.me!.id);
  return (
    <div className="tel-inhoud" style={{ paddingTop: 16 }}>
      <div>
        <h1 className="titel">Duel! Kies je tegenstander</h1>
        <p className="lead" style={{ marginTop: 6 }}>Wie wint, krijgt een pakje of een joker.</p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {anderen.map((p) => (
          <motion.button
            key={p.id}
            className="groep"
            whileTap={{ scale: 0.96 }}
            transition={{ type: "spring", bounce: 0, duration: 0.2 }}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
              padding: "18px 10px",
              border: 0,
              color: "inherit",
              font: "inherit",
              cursor: "pointer",
              background: gekozen === p.id ? "var(--tel-mint)" : undefined,
            }}
            disabled={!!gekozen}
            onClick={() => {
              setGekozen(p.id);
              navigator.vibrate?.(12);
              act({ type: "chooseOpponent", playerId: p.id });
            }}
          >
            <Avatar code={state.code} speler={p} plek={state.order.indexOf(p.id)} maat={72} />
            <span style={{ fontWeight: 700, fontSize: 17, color: gekozen === p.id ? "var(--tel-mint-ink)" : undefined }}>{p.name}</span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

export function KiesBeloning({ state, act }: { state: PublicState; act: Act }) {
  const a = state.activity;
  const [gekozen, setGekozen] = useState<"pakje" | "joker" | null>(null);
  if (!a || a.kind !== "duel" || !state.me) return null;
  const winnaar = state.players.find((p) => p.id === a.winnerId);
  if (a.winnerId !== state.me.id) {
    return (
      <div className="tel-inhoud" style={{ alignItems: "center", textAlign: "center", paddingTop: 32 }}>
        {winnaar && <Avatar code={state.code} speler={winnaar} plek={state.order.indexOf(winnaar.id)} maat={96} />}
        <h1 className="titel">{naamVan(state, a.winnerId)} wint!</h1>
        <p className="lead">{a.loserId === state.me.id ? "Jij verloor dit duel." : ""} {naamVan(state, a.winnerId)} kiest: een pakje of een joker.</p>
      </div>
    );
  }
  const kies = (c: "pakje" | "joker") => {
    setGekozen(c);
    navigator.vibrate?.(12);
    act({ type: "chooseReward", choice: c });
  };
  return (
    <div className="tel-inhoud" style={{ paddingTop: 16 }}>
      <div>
        <h1 className="titel titel-xl">Pak ’m!</h1>
        <p className="lead" style={{ marginTop: 6 }}>Je wint het duel: +3 pepernoten. Kies je beloning.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: "auto" }}>
        <button className="knop knop-hoofd knop-breed" disabled={!!gekozen} onClick={() => kies("pakje")}>
          Pak een pakje van {naamVan(state, a.loserId)}
        </button>
        <button className="knop knop-wit knop-breed" style={{ minHeight: 58 }} disabled={!!gekozen} onClick={() => kies("joker")}>
          Trek een joker
        </button>
      </div>
    </div>
  );
}
