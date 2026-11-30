// Het beurtscherm, een getrouwe port van design/tv-beurt: de 3D-steen links in de lichtbundel,
// één glazen plaat rechts met wat iedereen nu doet, de stapel linksboven en de spelers onderin.
import type { PublicState } from "../../game";
import { Dobbelsteen3D } from "../ui/Dobbelsteen3D";
import { useGlas } from "../ui/useGlas";
import { Icoon, kaartVoor } from "./acties";
import type { Worp } from "./useWorp";

export function naamVan(state: PublicState, id: string | null | undefined) {
  return state.players.find((p) => p.id === id)?.name ?? "";
}

/** Wie er na `id` aan de beurt is als er nog niets gegooid is (geen extra beurten aan het begin). */
function volgendeNa(state: PublicState, id: string | null) {
  const i = id ? state.order.indexOf(id) : -1;
  if (i < 0 || state.order.length < 2) return null;
  return state.order[(i + state.direction + state.order.length) % state.order.length];
}

/** Begin van een ronde: nog geen worp in deze ronde. Dan noemt de plaat wie moet tikken. */
export function isStart(state: PublicState, worp: Worp) {
  const g = worp.getoond;
  return !g || (state.round === 2 && g.round === 1);
}

export function Beurt({ state, worp }: { state: PublicState; worp: Worp }) {
  const plaat = useGlas<HTMLElement>({ refraction: 24, bezel: 0.3, curvature: 4, chroma: 0.1, specular: 0.5 });
  const g = worp.getoond;
  const start = isStart(state, worp);

  let inhoud;
  if (start || !g) {
    const wie = worp.up;
    const daarna = volgendeNa(state, wie);
    inhoud = (
      <div className="regels" key={`start-${state.round}`}>
        <div className="koprij">
          <p className="worp">{state.round === 2 ? "Ronde 2" : "Ronde 1"}</p>
          <span className="icoon" aria-hidden="true"><Icoon naam="dobbel" /></span>
        </div>
        <h1 className="titel">{naamVan(state, wie)}</h1>
        <p className="uitleg">Tik de dobbelsteen op je telefoon</p>
        <p className="straks">{daarna ? <><b>{naamVan(state, daarna)}</b> is hierna</> : " "}</p>
      </div>
    );
  } else {
    let overgeslagen: string | null = null;
    if (g.effect === "overslaan") {
      const ev = state.feed.find((e) => e.kind === "overslaan" && e.seq > g.seq);
      if (ev?.kind === "overslaan") overgeslagen = naamVan(state, ev.playerId);
    }
    const kaart = kaartVoor(g, overgeslagen);
    inhoud = (
      <div className="regels wissel" key={g.seq}>
        <div className="koprij">
          <p className="worp">
            <span><span className="wie">{naamVan(state, g.playerId)}</span> gooide</span>
            <b>{g.value}</b>
          </p>
          <span className="icoon" aria-hidden="true"><Icoon naam={kaart.icoon} /></span>
        </div>
        <h1 className="titel">{kaart.titel}</h1>
        <p className="uitleg">{kaart.uitleg}</p>
        <p className="straks">{worp.up ? <><b>{naamVan(state, worp.up)}</b> is hierna</> : " "}</p>
      </div>
    );
  }

  return (
    <div className="tv-beurt">
      <Dobbelsteen3D
        className="tv-steen"
        worp={state.lastRoll?.value ?? null}
        rolId={worp.rolSleutel}
        onGeland={worp.geland}
      />
      <section ref={plaat} className="tv-plaat" aria-live="polite">
        {!start && <span className="tv-glans" key={`glans-${g?.seq}`} aria-hidden="true" />}
        {inhoud}
      </section>
    </div>
  );
}
