// Gedeelde bouwstenen voor alle spellen: context (state + act), spelkaart (naam, kleur, beeld), de timer als
// activiteitsring, spelers, en de schermschillen voor tv en telefoon.
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { GameId, PlayerAction, PublicPlayer, PublicState } from "../../game";
import { Avatar } from "../ui/Avatar";

// ───────────────────────────── context ─────────────────────────────

export interface SpelCtx {
  state: PublicState;
  act: (a: PlayerAction) => void;
  /** Eigen speler-id, null op de tv. */
  ik: string | null;
}
const Ctx = createContext<SpelCtx | null>(null);
export const SpelProvider = Ctx.Provider;
export function useSpel(): SpelCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSpel buiten SpelProvider");
  return c;
}
export function useGame<T>(): T {
  return useSpel().state.activity!.game as T;
}
/** Stuur invoer naar het lopende spel. */
export function useInvoer() {
  const { act } = useSpel();
  return (input: Record<string, unknown>) => act({ type: "game", input });
}

export function useSpeler(id: string | null | undefined): PublicPlayer | null {
  const { state } = useSpel();
  return (id && state.players.find((p) => p.id === id)) || null;
}
export function naamVan(state: PublicState, id: string | null | undefined) {
  return (id && state.players.find((p) => p.id === id)?.name) || "Iemand";
}

// ───────────────────────────── spelkaarten ─────────────────────────────

export interface SpelMeta {
  titel: string;
  regel: string;
  /** Kleuren van de spelwereld: diepte, midden, gloed, sleutelkleur (en de inkt daarop). */
  kleur: { diep: string; mid: string; gloed: string; sleutel: string; inkt: string };
}

export const SPELLEN: Record<GameId, SpelMeta> = {
  omschrijf: {
    titel: "Omschrijf het!",
    regel: "Omschrijf 5 woorden. De tafel raadt.",
    kleur: { diep: "oklch(19% 0.045 210)", mid: "oklch(31% 0.075 205)", gloed: "oklch(50% 0.09 195)", sleutel: "oklch(85% 0.13 82)", inkt: "oklch(30% 0.07 70)" },
  },
  tijdlijn: {
    titel: "Tijdlijn",
    regel: "Leg de krantenkoppen op volgorde.",
    kleur: { diep: "oklch(18% 0.05 258)", mid: "oklch(31% 0.1 256)", gloed: "oklch(50% 0.14 250)", sleutel: "oklch(84% 0.09 232)", inkt: "oklch(28% 0.08 255)" },
  },
  wievanons: {
    titel: "Wie van ons?",
    regel: "Stem geheim. Wie krijgt de meeste stemmen?",
    kleur: { diep: "oklch(19% 0.07 345)", mid: "oklch(33% 0.13 348)", gloed: "oklch(54% 0.18 355)", sleutel: "oklch(84% 0.1 350)", inkt: "oklch(32% 0.12 350)" },
  },
  pakjestoren: {
    titel: "Pakjestoren",
    regel: "Tik om je pakje te laten vallen.",
    kleur: { diep: "oklch(18% 0.06 292)", mid: "oklch(31% 0.11 292)", gloed: "oklch(50% 0.15 298)", sleutel: "oklch(84% 0.09 300)", inkt: "oklch(30% 0.1 295)" },
  },
  pepernotenregen: {
    titel: "Pepernotenregen",
    regel: "Hoeveel pepernoten vallen er?",
    kleur: { diep: "oklch(19% 0.04 52)", mid: "oklch(33% 0.07 55)", gloed: "oklch(54% 0.1 60)", sleutel: "oklch(86% 0.09 75)", inkt: "oklch(32% 0.07 55)" },
  },
};

/** Duel-wereld zonder spel (tegenstander kiezen) en de Pietenpauze-wereld. */
const DUEL_KLEUR: SpelMeta["kleur"] = { diep: "oklch(19% 0.07 22)", mid: "oklch(34% 0.13 26)", gloed: "oklch(55% 0.17 34)", sleutel: "oklch(86% 0.1 70)", inkt: "oklch(30% 0.08 30)" };
const PAUZE_KLEUR: SpelMeta["kleur"] = { diep: "oklch(20% 0.06 48)", mid: "oklch(36% 0.11 58)", gloed: "oklch(62% 0.14 72)", sleutel: "oklch(88% 0.1 85)", inkt: "oklch(32% 0.07 60)" };

export function wereldStijl(spel: GameId | null, soort: "duel" | "pause" = "duel"): CSSProperties {
  const k = spel ? SPELLEN[spel].kleur : soort === "pause" ? PAUZE_KLEUR : DUEL_KLEUR;
  return {
    ["--spel-diep" as string]: k.diep,
    ["--spel-mid" as string]: k.mid,
    ["--spel-gloed" as string]: k.gloed,
    ["--spel-sleutel" as string]: k.sleutel,
    ["--spel-inkt" as string]: k.inkt,
  };
}

/** Eigen beeld per spel (stroke-iconen, zoals SF Symbols). */
export function SpelBeeld({ spel, className }: { spel: GameId; className?: string }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {spel === "omschrijf" && (
        <g {...p}>
          <path d="M6 3h12M6 21h12" />
          <path d="M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />
          <path d="M9.5 18.5h5" />
        </g>
      )}
      {spel === "tijdlijn" && (
        <g {...p}>
          <rect x="3" y="4" width="15" height="16" rx="2" />
          <path d="M18 8h2a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H6" />
          <path d="M6.5 8h8M6.5 11.5h8M6.5 15h4.5" />
        </g>
      )}
      {spel === "wievanons" && (
        <g {...p}>
          <circle cx="8" cy="9" r="3" />
          <circle cx="16.5" cy="9" r="3" />
          <path d="M2.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5M11.5 19c.8-3 2.6-4.5 5-4.5s4.2 1.5 5 4.5" />
        </g>
      )}
      {spel === "pakjestoren" && (
        <g {...p}>
          <rect x="5" y="14" width="14" height="7" rx="1.2" />
          <rect x="7" y="8" width="10" height="6" rx="1.2" />
          <rect x="9" y="3" width="6" height="5" rx="1.2" />
          <path d="M12 3v18" />
        </g>
      )}
      {spel === "pepernotenregen" && (
        <g {...p}>
          <circle cx="12" cy="15" r="5.5" />
          <path d="M9.5 13.5l.01 0M13.5 12.5l.01 0M12 16.8l.01 0M14.6 16l.01 0" strokeWidth="2.4" />
          <path d="M6 3.5l-.8 2.5M12 2.5l-.8 2.5M18 3.5l-.8 2.5" />
        </g>
      )}
    </svg>
  );
}

// ───────────────────────────── tijd ─────────────────────────────

/** Nu, ververst elke `ms` (alleen voor tekst; ringen tekenen zelf per frame). */
export function useNu(ms = 250) {
  const [nu, setNu] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNu(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return nu;
}

export const VERMINDERD = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Timer als activiteitsring (Apple Watch): dikke ronde lijn op een donker spoor, loopt leeg.
 * Tekent per frame via refs, zonder React-renders.
 */
export function Ring({
  deadline,
  totaal,
  maat,
  dikte = 14,
  getal = true,
  className,
  children,
}: {
  deadline: number | null | undefined;
  totaal: number;
  maat: string;
  dikte?: number;
  getal?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const boog = useRef<SVGCircleElement>(null);
  const tekst = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const teken = () => {
      const rest = deadline ? Math.max(0, deadline - Date.now()) : 0;
      const frac = deadline ? Math.min(1, rest / totaal) : 0;
      if (boog.current) boog.current.style.strokeDashoffset = String(100 * (1 - frac));
      if (tekst.current) {
        const s = String(Math.ceil(rest / 1000));
        if (tekst.current.textContent !== s) tekst.current.textContent = s;
      }
      raf = requestAnimationFrame(teken);
    };
    teken();
    return () => cancelAnimationFrame(raf);
  }, [deadline, totaal]);
  const r = 50 - dikte / 2;
  return (
    <div className={["timer-ring", className].filter(Boolean).join(" ")} style={{ width: maat, height: maat }} role="timer">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ring-spoor" cx="50" cy="50" r={r} strokeWidth={dikte} fill="none" />
        <circle ref={boog} className="ring-boog" cx="50" cy="50" r={r} strokeWidth={dikte} fill="none" pathLength={100} strokeDasharray="100" strokeLinecap="round" />
      </svg>
      {children ?? (getal ? <span ref={tekst} className="ring-getal" /> : null)}
    </div>
  );
}

// ───────────────────────────── spelers ─────────────────────────────

export function Gezicht({ id, maat, className }: { id: string; maat: number | string; className?: string }) {
  const { state } = useSpel();
  const p = state.players.find((x) => x.id === id);
  const plek = Math.max(0, state.order.indexOf(id));
  if (!p) return <span className={["avatar", className].filter(Boolean).join(" ")} style={{ width: maat, height: maat }} aria-hidden="true" />;
  return <Avatar code={state.code} speler={p} plek={plek} maat={maat} className={className} />;
}

// ───────────────────────────── schillen ─────────────────────────────

/** Tv: vol scherm, eigen wereld per spel, broadcast-veilige marges. */
export function TvWereld({ spel, soort, children, className }: { spel: GameId | null; soort?: "duel" | "pause"; children: ReactNode; className?: string }) {
  useEffect(() => {
    // 1rem = 16px op 1920 breed; de tv-bouwer zet dit ook, dit is alleen een vangnet.
    document.documentElement.classList.add("tv");
  }, []);
  return (
    <main className={["spel-tv", className].filter(Boolean).join(" ")} style={wereldStijl(spel, soort)} data-spel={spel ?? soort}>
      <div className="spel-veld" aria-hidden="true" />
      {children}
    </main>
  );
}

/** Kop op de tv: spelnaam als glazen capsule linksboven, timer rechtsboven. */
export function TvKop({ spel, label, rechts }: { spel: GameId; label?: string; rechts?: ReactNode }) {
  return (
    <header className="tv-kop">
      <p className="tv-kapsel">
        <SpelBeeld spel={spel} className="tv-kapsel-beeld" />
        <span>{SPELLEN[spel].titel}</span>
        {label ? <span className="tv-kapsel-label">{label}</span> : null}
      </p>
      {rechts}
    </header>
  );
}

/** Telefoon: vol scherm met veilige zones, kleine kop met spelnaam en timer. */
export function TelWereld({
  spel,
  soort,
  timer,
  children,
  className,
}: {
  spel: GameId | null;
  soort?: "duel" | "pause";
  timer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <main className={["spel-tel", className].filter(Boolean).join(" ")} style={wereldStijl(spel, soort)} data-spel={spel ?? soort}>
      <div className="spel-veld" aria-hidden="true" />
      {spel ? (
        <header className="tel-kop">
          <p className="tel-kapsel">
            <SpelBeeld spel={spel} className="tel-kapsel-beeld" />
            {SPELLEN[spel].titel}
          </p>
          {timer}
        </header>
      ) : null}
      {children}
    </main>
  );
}

/** Kort trillen (Android). Beeld draagt altijd de feedback; dit is extra. */
export function tril(ms: number | number[] = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* niet ondersteund */
  }
}
