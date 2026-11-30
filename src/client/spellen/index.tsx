// Ingang voor de minispellen. TvApp en TelefoonApp tonen tijdens een duel of Pietenpauze (state.activity)
// alleen <SpelTv/> of <SpelTelefoon/>; alles per spel staat in deze map (eigenaar: de spellen-bouwer).
import type { PlayerAction, PublicState } from "../../game";

export interface SpelTvProps {
  state: PublicState;
}
export interface SpelTelefoonProps {
  state: PublicState;
  act: (action: PlayerAction) => void;
}

/** Tv-kant van de lopende activiteit (duel-intro, spel, uitslag). */
export function SpelTv({ state }: SpelTvProps) {
  const a = state.activity;
  return (
    <div className="grid h-full place-items-center text-[var(--tv-s)]">
      {a ? `${a.kind === "duel" ? "Duel" : "Pietenpauze"}: ${a.gameId ?? "kiezen"} (${a.stage})` : null}
    </div>
  );
}

/** Telefoonkant van de lopende activiteit. */
export function SpelTelefoon({ state }: SpelTelefoonProps) {
  const a = state.activity;
  return <div className="p-6">{a ? `${a.kind}: ${a.gameId ?? "…"} (${a.stage})` : null}</div>;
}
