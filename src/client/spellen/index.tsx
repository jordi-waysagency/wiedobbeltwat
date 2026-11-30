// Ingang voor de minispellen. TvApp en TelefoonApp tonen tijdens een duel of Pietenpauze (state.activity)
// alleen <SpelTv/> of <SpelTelefoon/>; alles per spel staat in deze map (eigenaar: de spellen-bouwer).
//   gedeeld.tsx   context, spelkaarten (naam, kleur, beeld), timer-ring, schillen voor tv en telefoon
//   intro.tsx     duel: tegenstander kiezen + versus; Pietenpauze-intro
//   uitslag.tsx   duel: beloning kiezen; Pietenpauze: winnaars en opdracht
//   <spel>.tsx    per spel de tv- en telefoonkant
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import type { GameId, PlayerAction, PublicState } from "../../game";
import { SpelProvider } from "./gedeeld";
import { DuelIntroTel, DuelIntroTv, KiezenTel, KiezenTv, PauzeIntroTel, PauzeIntroTv } from "./intro";
import { OmschrijfTel, OmschrijfTv } from "./omschrijf";
import { PakjestorenTel, PakjestorenTv } from "./pakjestoren";
import { PepernotenTel, PepernotenTv } from "./pepernotenregen";
import { TijdlijnTel, TijdlijnTv } from "./tijdlijn";
import { BeloningTel, BeloningTv, PauzeUitslagTel, PauzeUitslagTv } from "./uitslag";
import { WieVanOnsTel, WieVanOnsTv } from "./wievanons";
import "./spellen.css";
export { SpelMomentTelefoon, SpelMomentTv } from "./moment";

export interface SpelTvProps {
  state: PublicState;
}
export interface SpelTelefoonProps {
  state: PublicState;
  act: (action: PlayerAction) => void;
}

const TV: Record<GameId, () => ReactNode> = {
  omschrijf: OmschrijfTv,
  tijdlijn: TijdlijnTv,
  wievanons: WieVanOnsTv,
  pakjestoren: PakjestorenTv,
  pepernotenregen: PepernotenTv,
};
const TEL: Record<GameId, () => ReactNode> = {
  omschrijf: OmschrijfTel,
  tijdlijn: TijdlijnTel,
  wievanons: WieVanOnsTel,
  pakjestoren: PakjestorenTel,
  pepernotenregen: PepernotenTel,
};

/** Welk scherm hoort bij deze stand. De sleutel bepaalt wanneer er overgevloeid wordt. */
function kies(state: PublicState, kant: "tv" | "tel"): { sleutel: string; Scherm: () => ReactNode } | null {
  const a = state.activity;
  if (!a) return null;
  const spellen = kant === "tv" ? TV : TEL;
  if (a.kind === "duel") {
    if (a.stage === "choose") return { sleutel: "kiezen", Scherm: kant === "tv" ? KiezenTv : KiezenTel };
    if (a.stage === "intro") return { sleutel: "intro", Scherm: kant === "tv" ? DuelIntroTv : DuelIntroTel };
    if (a.stage === "reward") return { sleutel: "beloning", Scherm: kant === "tv" ? BeloningTv : BeloningTel };
  } else {
    if (a.stage === "intro") return { sleutel: "intro", Scherm: kant === "tv" ? PauzeIntroTv : PauzeIntroTel };
    if (a.stage === "result") return { sleutel: "uitslag", Scherm: kant === "tv" ? PauzeUitslagTv : PauzeUitslagTel };
  }
  if (a.stage === "play" && a.game && a.gameId) return { sleutel: `spel-${a.gameId}`, Scherm: spellen[a.gameId] };
  return null;
}

function Overvloeier({ sleutel, children }: { sleutel: string; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      <motion.div key={sleutel} className="spel-laag" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Tv-kant van de lopende activiteit (duel-intro, spel, uitslag). */
export function SpelTv({ state }: SpelTvProps) {
  const k = kies(state, "tv");
  if (!k) return null;
  const { Scherm } = k;
  // De provider zit ín de laag: een scherm dat wegvloeit houdt zo zijn eigen (oude) stand.
  return (
    <Overvloeier sleutel={`${state.activity!.kind}-${k.sleutel}`}>
      <SpelProvider value={{ state, act: () => {}, ik: null }}>
        <Scherm />
      </SpelProvider>
    </Overvloeier>
  );
}

/** Telefoonkant van de lopende activiteit. */
export function SpelTelefoon({ state, act }: SpelTelefoonProps) {
  const k = kies(state, "tel");
  if (!k) return null;
  const { Scherm } = k;
  return (
    <Overvloeier sleutel={`${state.activity!.kind}-${k.sleutel}`}>
      <SpelProvider value={{ state, act, ik: state.me?.id ?? null }}>
        <Scherm />
      </SpelProvider>
    </Overvloeier>
  );
}
