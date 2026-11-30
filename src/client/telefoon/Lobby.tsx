// Lobby: "Je doet mee" voor iedereen; de spelleider zet hier ook het spel klaar en tikt op Start.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { ALL_GAMES, LIMITS, type GameId, type PlayerAction, type PublicState } from "../../game";
import { Avatar } from "../ui/Avatar";
import { GlasSchakelaar, GlasSegmenten } from "./glas";
import { IcMin, IcPlus } from "./iconen";
import { naamVan } from "./teksten";

type Act = (a: PlayerAction) => void;

export function Lobby({ state, act }: { state: PublicState; act: Act }) {
  const me = state.me!;
  const ik = state.players.find((p) => p.id === me.id);
  const plek = state.players.findIndex((p) => p.id === me.id);
  const tekort = Math.max(0, LIMITS.minPlayers - state.players.length);
  const [indelen, setIndelen] = useState(false);

  if (!me.isHost) {
    return (
      <div className="tel-inhoud" style={{ alignItems: "center", textAlign: "center", paddingTop: 16 }}>
        {ik && <Avatar code={state.code} speler={ik} plek={plek} maat={128} />}
        <div>
          <h1 className="titel">Je doet mee!</h1>
          <p className="lead" style={{ marginTop: 8 }}>
            Kijk naar de tv. {naamVan(state, state.hostId)} start het spel.
          </p>
        </div>
        <SpelersRaster state={state} />
      </div>
    );
  }

  return (
    <>
      <div className="tel-inhoud">
        <div style={{ paddingTop: 4 }}>
          <h1 className="titel">Zet het spel klaar</h1>
          <p className="lead" style={{ marginTop: 6 }}>Jij bent de spelleider. De tv kijkt mee.</p>
        </div>
        <Instellingen state={state} act={act} metPakjes />
        <Volgorde state={state} act={act} metStarter onIndelen={setIndelen} />
      </div>
      <div className="onder" hidden={indelen}>
        <button className="knop knop-hoofd knop-breed" disabled={tekort > 0} onClick={() => act({ type: "startGame" })}>
          Start
        </button>
        <p className="hint">
          {tekort > 0
            ? `Nog ${tekort} ${tekort === 1 ? "speler" : "spelers"} nodig`
            : `${state.players.length} spelers · ${naamVan(state, state.starterId ?? state.order[0])} begint`}
        </p>
      </div>
    </>
  );
}

export function SpelersRaster({ state }: { state: PublicState }) {
  return (
    <div className="spelers" style={{ width: "100%", marginTop: 8 }}>
      {state.players.map((p, i) => (
        <motion.div key={p.id} className="speler" data-offline={p.online ? "nee" : "ja"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <Avatar code={state.code} speler={p} plek={i} maat={64} />
          <span>{p.name}</span>
        </motion.div>
      ))}
    </div>
  );
}

/** Pakjes, ronde 2, duels en opstelling. Ook in het spelleider-menu (zonder pakjes zodra het spel loopt). */
export function Instellingen({ state, act, metPakjes, metSpellen }: { state: PublicState; act: Act; metPakjes?: boolean; metSpellen?: boolean }) {
  const s = state.settings;
  const zetSpel = (g: GameId, aan: boolean) => {
    const nu = new Set(s.games);
    if (aan) nu.add(g);
    else nu.delete(g);
    act({ type: "setSettings", settings: { games: ALL_GAMES.filter((x) => nu.has(x)) } });
  };
  return (
    <>
    <section>
      <h2 className="sectie">Spel</h2>
      <div className="groep">
        {metPakjes && (
          <div className="rij">
            <span className="rij-label">
              Pakjes op tafel<small>De app telt de stapel af</small>
            </span>
            <Stepper waarde={s.pakjes} min={LIMITS.minPakjes} max={LIMITS.maxPakjes} onChange={(n) => act({ type: "setSettings", settings: { pakjes: n } })} />
          </div>
        )}
        <div className="rij" style={{ flexWrap: "wrap" }}>
          <span className="rij-label">
            Ronde 2<small>Daarna gaat de wekker</small>
          </span>
          <GlasSegmenten
            label="Tijd ronde 2"
            waarde={String(s.round2Minutes) as "10" | "20" | "30"}
            opties={[
              { waarde: "10", label: "10 min" },
              { waarde: "20", label: "20 min" },
              { waarde: "30", label: "30 min" },
            ]}
            onChange={(w) => act({ type: "setSettings", settings: { round2Minutes: Number(w) as 10 | 20 | 30 } })}
          />
        </div>
        <div className="rij">
          <span className="rij-label">
            Duels<small>Spelletjes tussendoor</small>
          </span>
          <GlasSchakelaar label="Duels" aan={s.duels} onChange={(aan) => act({ type: "setSettings", settings: { duels: aan } })} />
        </div>
      </div>
    </section>
    {metSpellen ? (
      <section style={{ marginTop: 24 }}>
        <h2 className="sectie">Spellen</h2>
        <div className="groep">
          {ALL_GAMES.map((g) => (
            <div className="rij" key={g}>
              <span className="rij-label">{SPELNAMEN[g]}</span>
              <GlasSchakelaar label={SPELNAMEN[g]} aan={s.games.includes(g)} onChange={(aan) => zetSpel(g, aan)} />
            </div>
          ))}
        </div>
        <p className="hint" style={{ marginTop: 8, textAlign: "left", padding: "0 4px" }}>Werkt een spel niet goed? Zet het hier uit.</p>
      </section>
    ) : null}
    </>
  );
}

const SPELNAMEN: Record<GameId, string> = {
  omschrijf: "Omschrijf het!",
  tijdlijn: "Tijdlijn",
  wievanons: "Wie van ons?",
  pakjestoren: "Pakjestoren",
  pepernotenregen: "Pepernotenregen",
};

/** Opstelling + volgorde: tik de spelers in de goede volgorde; de tv toont het meteen. */
export function Volgorde({ state, act, metStarter, onIndelen }: { state: PublicState; act: Act; metStarter?: boolean; onIndelen?: (bezig: boolean) => void }) {
  const [tikken, setTikken] = useState<string[] | null>(null);
  useEffect(() => onIndelen?.(tikken !== null), [tikken, onIndelen]);
  const rustig = useReducedMotion();
  const tafel = state.layout === "tafel";
  const starter = state.starterId ?? state.order[0];
  const plekVan = (id: string) => state.order.indexOf(id);
  const spelers = state.order.map((id) => state.players.find((p) => p.id === id)!).filter(Boolean);

  // Spelers die erbij komen of weggaan tijdens het indelen: lijst opschonen.
  useEffect(() => {
    if (tikken && tikken.some((id) => !state.order.includes(id))) setTikken(tikken.filter((id) => state.order.includes(id)));
  }, [state.order, tikken]);

  const tik = (id: string) => {
    if (!tikken || tikken.includes(id)) return;
    const nieuw = [...tikken, id];
    const rest = state.order.filter((p) => !nieuw.includes(p));
    act({ type: "setOrder", order: [...nieuw, ...rest] });
    setTikken(rest.length <= 1 ? null : nieuw); // de laatste valt vanzelf op zijn plek
  };

  return (
    <section>
      <h2 className="sectie">Opstelling</h2>
      <div className="groep">
        <div className="rij">
          <GlasSegmenten
            className="glas-segmenten--breed"
            label="Opstelling"
            waarde={state.layout}
            opties={[
              { waarde: "tafel", label: "Aan tafel" },
              { waarde: "tv", label: "Voor de tv" },
            ]}
            onChange={(w) => act({ type: "setSettings", settings: { layout: w } })}
          />
        </div>
        <div className="rij">
          <span className="rij-label" style={{ fontWeight: 500, fontSize: 15, color: "var(--tel-tekst-2)" }}>
            {tikken
              ? tafel
                ? "Tik iedereen met de klok mee."
                : "Tik iedereen van links naar rechts, zoals jullie naar de tv kijken."
              : tafel
                ? "Volgorde met de klok mee."
                : "Volgorde van links naar rechts, zoals jullie naar de tv kijken."}
          </span>
          <button className="knop knop-klein" onClick={() => setTikken(tikken ? null : [])}>
            {tikken ? "Klaar" : "Indelen"}
          </button>
        </div>
        {spelers.map((p) => {
          const getikt = tikken ? tikken.indexOf(p.id) : -1;
          const leeg = !!tikken && getikt < 0;
          return (
            <motion.div
              layout={rustig ? false : "position"}
              transition={{ type: "spring", bounce: 0, duration: 0.35 }}
              key={p.id}
              className="rij"
              style={{ position: "relative" }}
            >
              <button
                className="rij-knop"
                style={{ display: "flex", alignItems: "center", gap: 12, padding: 0, flex: 1, minWidth: 0, minHeight: 44 }}
                onClick={() => tik(p.id)}
                disabled={!tikken}
                aria-label={tikken ? `${p.name} is de volgende` : p.name}
              >
                <span className="nummer" data-leeg={leeg ? "ja" : "nee"}>
                  {plekVan(p.id) + 1}
                </span>
                <Avatar code={state.code} speler={p} plek={plekVan(p.id)} maat={40} />
                <span className="rij-label" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {p.name}
                </span>
              </button>
              {metStarter && state.phase === "lobby" && !tikken && (
                <button className="begint" aria-pressed={starter === p.id} onClick={() => act({ type: "setStarter", playerId: p.id })}>
                  {starter === p.id ? "Begint" : "Begin"}
                </button>
              )}
            </motion.div>
          );
        })}
        {metStarter && state.phase === "lobby" && !tikken && spelers.length > 1 && (
          <div className="rij">
            <span className="rij-label" style={{ fontWeight: 500, fontSize: 15, color: "var(--tel-tekst-3)" }}>
              De jongste begint.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

/** − getal +, met vasthouden om snel te tellen. */
export function Stepper({ waarde, min, max, onChange }: { waarde: number; min: number; max: number; onChange: (n: number) => void }) {
  const [lokaal, setLokaal] = useState(waarde);
  const vast = useRef<{ t?: ReturnType<typeof setTimeout>; i?: ReturnType<typeof setInterval> }>({});
  const huidig = useRef(waarde);
  const ingedrukt = useRef(false);
  useEffect(() => {
    if (!ingedrukt.current) {
      setLokaal(waarde);
      huidig.current = waarde;
    }
  }, [waarde]);
  const zet = (n: number) => {
    const v = Math.min(max, Math.max(min, n));
    if (v === huidig.current) return;
    huidig.current = v;
    setLokaal(v);
    onChange(v);
  };
  const stop = () => {
    ingedrukt.current = false;
    clearTimeout(vast.current.t);
    clearInterval(vast.current.i);
  };
  const start = (d: number) => {
    ingedrukt.current = true;
    zet(huidig.current + d);
    vast.current.t = setTimeout(() => {
      vast.current.i = setInterval(() => zet(huidig.current + d), 90);
    }, 420);
  };
  useEffect(() => stop, []);
  const knop = (d: number, label: string, icoon: ReactNode, uit: boolean) => (
    <button
      className="stepper-knop"
      aria-label={label}
      disabled={uit}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start(d);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          zet(huidig.current + d);
        }
      }}
    >
      {icoon}
    </button>
  );
  return (
    <span className="stepper">
      {knop(-1, "Eén minder", <IcMin />, lokaal <= min)}
      <span className="stepper-getal" aria-live="polite">
        <NumberFlow value={lokaal} />
      </span>
      {knop(1, "Eén meer", <IcPlus />, lokaal >= max)}
    </span>
  );
}
