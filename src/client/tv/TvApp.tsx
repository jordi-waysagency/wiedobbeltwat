// Tv-hub: kiest het scherm op basis van de state van de server. Het beurtscherm blijft onder een minispel en het
// uitpakmoment gemonteerd, zodat de steen ook rolt na een Pietenpauze; een worp die een duel of het uitpakken
// start, blijft eerst even staan zodat iedereen hem ziet.
import { useEffect, useRef, useState } from "react";
import type { PublicState } from "../../game";
import { SpelMomentTv, SpelTv } from "../spellen";
import { GeluidRegie } from "./GeluidRegie";
import { useRoom } from "../useRoom";
import { Icoon, doorgeefRichting } from "./acties";
import { Beurt, isStart } from "./Beurt";
import { Einde } from "./Einde";
import { useGeluid, useWakker } from "./geluid";
import { Lobby } from "./Lobby";
import { Meter } from "./Meter";
import { Momenten } from "./Momenten";
import { Spelersbalk } from "./Spelersbalk";
import { Toneel } from "./Toneel";
import { Uitpakken } from "./Uitpakken";
import { useWorp, type Worp } from "./useWorp";
import "./tv.css";

type Scherm = "lobby" | "beurt" | "spel" | "uitpakken" | "einde";

function kiesScherm(state: PublicState, worp: Worp, nu: number): Scherm {
  if (state.phase === "lobby") return "lobby";
  if (state.phase === "end") return "einde";
  // Alleen een duel dat door deze worp begon wacht; een Pietenpauze start op een eigen tik en mag meteen.
  const duelDoorWorp = state.activity?.kind === "duel" && state.lastRoll?.effect === "duel";
  const vast = nu < worp.vastTot && (state.phase === "unwrap" || duelDoorWorp);
  if (vast) return "beurt";
  if (state.activity) return "spel";
  if (state.phase === "unwrap") return "uitpakken";
  return "beurt";
}

export function TvApp({ code }: { code: string }) {
  const { state, noRoom } = useRoom(code, "tv");
  const worp = useWorp(state);
  const [nu, setNu] = useState(() => Date.now());
  useWakker();

  useEffect(() => {
    document.documentElement.classList.add("tv");
    const titel = document.title;
    document.title = "Wie dobbelt wat? · tv";
    return () => {
      document.documentElement.classList.remove("tv");
      document.title = titel;
    };
  }, []);

  // Na de leestijd opnieuw kiezen (uitpakken of duel neemt het over).
  useEffect(() => {
    const over = worp.vastTot - Date.now();
    setNu(Date.now());
    if (over <= 0) return;
    const t = window.setTimeout(() => setNu(Date.now()), over + 20);
    return () => window.clearTimeout(t);
  }, [worp.vastTot]);

  if (noRoom) {
    return (
      <main className="tv-app">
        <Toneel toon={1} />
        <div className="tv-moment">
          <h1 className="tv-titel-xl">Onbekende code</h1>
          <p className="tv-uitleg">Start een nieuw spel op {location.host}</p>
        </div>
      </main>
    );
  }
  if (!state) return <main className="tv-app" aria-busy="true"><Toneel toon={1} /></main>;

  const scherm = kiesScherm(state, worp, Math.max(nu, Date.now()));
  return <Hub state={state} worp={worp} scherm={scherm} />;
}

function Hub({ state, worp, scherm }: { state: PublicState; worp: Worp; scherm: Scherm }) {
  const start = isStart(state, worp);

  // Gaat de wekker tijdens een beurt, dan komen "De wekker gaat!" en het einde in hetzelfde bericht.
  // Het eindscherm wacht dan tot dat moment voorbij is, anders valt de opkomst achter het donkere vlak.
  const vorige = useRef({ fase: state.phase, seq: state.seq });
  const eindeWacht = useRef(0);
  if (state.phase === "end" && vorige.current.fase !== "end") {
    const wekkerNu = state.feed.some((e) => e.kind === "wekker" && e.seq > vorige.current.seq);
    eindeWacht.current = wekkerNu ? 4.4 : 0;
  }
  useEffect(() => {
    vorige.current = { fase: state.phase, seq: state.seq };
  });

  const beurtGemonteerd = state.phase === "turn" || state.phase === "activity" || state.phase === "unwrap";

  // De stapel telt pas af als de steen ligt.
  const stapelRef = useRef(state.pile ?? 0);
  if (!worp.rolt && state.pile !== null) stapelRef.current = state.pile;
  const stapel = worp.rolt ? stapelRef.current : (state.pile ?? 0);

  const toon = scherm === "lobby" ? 1 : scherm === "uitpakken" ? 6 : scherm === "einde" ? 2 : start ? 4 : (worp.getoond?.value ?? 4);
  const huidig = worp.rolt ? (state.lastRoll?.playerId ?? null) : start ? worp.up : (worp.getoond?.playerId ?? worp.up);
  // Pijlen op de balk alleen "voor de tv": daar is de balk de echte rij, dus wijst links ook echt naar links.
  // Aan tafel weet iedereen zelf waar links is; een pijl die in de balk naar rechts wijst bij "Naar links" zou verwarren.
  const richting = scherm === "beurt" && state.layout === "tv" && !start && !worp.rolt ? doorgeefRichting(worp.getoond) : null;

  return (
    <main className="tv-app" data-scherm={scherm}>
      <Toneel toon={toon} />

      {scherm === "lobby" && <Lobby state={state} />}

      {beurtGemonteerd && (
        <div className="tv-laag" data-zichtbaar={scherm === "beurt" ? "true" : "false"} aria-hidden={scherm !== "beurt"}>
          <Beurt state={state} worp={worp} />
          <Meter ronde={state.round === 2 ? 2 : 1} stapel={stapel} totaal={state.settings.pakjes} />
        </div>
      )}

      {scherm === "uitpakken" && <Uitpakken state={state} />}
      {scherm === "einde" && <Einde state={state} wacht={eindeWacht.current} />}

      {(scherm === "beurt" || scherm === "uitpakken" || scherm === "einde") && (
        <Spelersbalk
          code={state.code}
          spelers={state.players}
          huidig={scherm === "beurt" ? huidig : null}
          richting={richting}
          jokers={scherm !== "einde" && state.settings.jokers !== false}
        />
      )}

      {scherm === "spel" && (
        <div className="tv-spel">
          <SpelTv state={state} />
        </div>
      )}

      {scherm !== "lobby" && <Momenten state={state} rolt={worp.rolt} opSpel={scherm === "spel"} />}
      <SpelMomentTv state={state} />
      <GeluidRegie state={state} worp={worp} />
      {scherm !== "spel" && <GeluidKnop scherm={scherm} />}
    </main>
  );
}

/** Eén tik zet het geluid aan (browsers vereisen een gebaar). Elke klik op de tv-pagina telt. */
function GeluidKnop({ scherm }: { scherm: Scherm }) {
  const { audioEnabled, zetAan } = useGeluid();
  useEffect(() => {
    if (audioEnabled) return;
    const aan = () => zetAan();
    window.addEventListener("pointerdown", aan, { once: true });
    window.addEventListener("keydown", aan, { once: true });
    return () => {
      window.removeEventListener("pointerdown", aan);
      window.removeEventListener("keydown", aan);
    };
  }, [audioEnabled, zetAan]);
  // Nooit over een minispel heen; daarbuiten één keer zichtbaar tot het geluid aan staat.
  if (scherm === "spel" || (audioEnabled && scherm !== "lobby")) return null;
  return (
    <button type="button" className={audioEnabled ? "tv-geluid aan" : "tv-geluid"} onClick={zetAan} aria-pressed={audioEnabled}>
      <Icoon naam={audioEnabled ? "geluid" : "stil"} />
      <span>{audioEnabled ? "Geluid aan" : "Tik voor geluid"}</span>
    </button>
  );
}
