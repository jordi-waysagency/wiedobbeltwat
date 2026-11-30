// De spelers als iOS 26-dockbalk: Liquid Glass, app-iconen (selfie of monogram), een stip onder wie aan de beurt is,
// een glazen naamlabel erboven en het aantal jokers als stipjes. Bij doorgeven tonen pijlen boven de balk de richting.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { PlayerId, PublicPlayer } from "../../game";
import { Avatar } from "../ui/Avatar";
import { useGlas } from "../ui/useGlas";
import { Icoon } from "./acties";

export interface SpelersbalkProps {
  code: string;
  spelers: PublicPlayer[];
  /** Wie aan de beurt is: stip + naamlabel. */
  huidig?: PlayerId | null;
  /** Extra naamlabels (lobby: wie net binnenkwam). */
  welkom?: PlayerId[];
  /** Doorgeefactie: pijlen in de richting waarin de pakjes gaan. */
  richting?: "links" | "rechts" | null;
  /** Lege plekken tot het minimum (lobby). */
  lege?: number;
  /** Jokerstipjes tonen (tijdens het spel). */
  jokers?: boolean;
}

// Maten in rem: zie .tv-dock in tv.css (icoon 4.5, rand 1.5, ruimte 1).
const ICOON = 4.5, RAND = 1.5, RUIMTE = 1;

export function Spelersbalk({ code, spelers, huidig, welkom = [], richting = null, lege = 0, jokers = false }: SpelersbalkProps) {
  const plekVan = new Map(spelers.map((p, i) => [p.id, i]));
  const glas = useGlas<HTMLOListElement>({ refraction: 22, bezel: 0.45, curvature: 3, chroma: 0.15, specular: 0.6, specularWidth: 1.5 });
  const rustig = useReducedMotion();
  const veer = rustig ? { duration: 0.2 } : { type: "spring" as const, bounce: 0.35, duration: 0.6 };
  const schuif = rustig ? { duration: 0 } : { type: "spring" as const, bounce: 0, duration: 0.5 };

  const pijlen = richting ? berekenPijlen(spelers, richting) : [];
  const n = spelers.length + lege;
  const breedte = RAND * 2 + n * ICOON + Math.max(0, n - 1) * RUIMTE;

  return (
    <div className="tv-dock-plek">
      <motion.ol
        ref={glas}
        layout
        transition={schuif}
        className="tv-dock"
        style={{ borderRadius: `${ICOON * 0.25 + RAND}rem` }}
        aria-label="Spelers in beurtvolgorde"
      >
        <AnimatePresence initial={false} mode="popLayout">
          {spelers.map((p) => {
            const aanDeBeurt = p.id === huidig;
            // Bij doorgeven nemen de pijlen de plek van het naamlabel in; de stip blijft.
            const label = (aanDeBeurt && !richting) || welkom.includes(p.id);
            return (
              <motion.li
                key={p.id}
                layout="position"
                initial={{ opacity: 0, scale: 0.6, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
                transition={veer}
                aria-current={aanDeBeurt ? "true" : undefined}
                data-offline={p.online ? undefined : "true"}
              >
                <Avatar code={code} speler={p} plek={plekVan.get(p.id) ?? 0} maat="4.5rem" className="tv-app-icoon" />
                {jokers && p.jokerCount > 0 && (
                  <span className="tv-jokerstip" aria-label={`${p.jokerCount} ${p.jokerCount === 1 ? "joker" : "jokers"}`}>
                    {Array.from({ length: Math.min(2, p.jokerCount) }, (_, j) => <i key={j} />)}
                  </span>
                )}
                <span className="tv-naam" aria-hidden={label ? undefined : "true"}>{p.name}</span>
              </motion.li>
            );
          })}
          {Array.from({ length: lege }, (_, j) => (
            <motion.li key={`leeg-${spelers.length + j}`} layout="position" transition={schuif} className="tv-leeg" aria-hidden="true">
              <span />
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ol>

      <AnimatePresence>
        {pijlen.map((p, i) => (
          <motion.span
            key={`${richting}-${p.plek}`}
            className="tv-pijl"
            style={{ left: `calc(50% - ${breedte / 2}rem + ${p.x}rem)` }}
            initial={{ opacity: 0, x: rustig ? 0 : p.naar === "rechts" ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={rustig ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.6, delay: 0.05 * volgordeInGolf(i, pijlen.length, p.naar) }}
            aria-hidden="true"
          >
            <Icoon naam={p.naar === "rechts" ? "rechts" : "links"} />
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Een pijl per tussenruimte (plus de randen als het rondgaat), wijzend naar wie het pakje krijgt. */
function berekenPijlen(spelers: PublicPlayer[], richting: "links" | "rechts") {
  const ontvanger = (p: PublicPlayer): PlayerId | null =>
    richting === "links" ? p.leftNeighbor : (spelers.find((q) => q.leftNeighbor === p.id)?.id ?? null);
  const uit: { plek: string; x: number; naar: "links" | "rechts" }[] = [];
  const midden = (i: number) => RAND + (i + 1) * ICOON + i * RUIMTE + RUIMTE / 2;
  for (let i = 0; i < spelers.length - 1; i++) {
    const a = spelers[i], b = spelers[i + 1];
    if (ontvanger(a) === b.id) uit.push({ plek: `g${i}`, x: midden(i), naar: "rechts" });
    else if (ontvanger(b) === a.id) uit.push({ plek: `g${i}`, x: midden(i), naar: "links" });
  }
  const eerste = spelers[0], laatste = spelers[spelers.length - 1];
  if (eerste && laatste && spelers.length > 2) {
    const breedte = RAND * 2 + spelers.length * ICOON + (spelers.length - 1) * RUIMTE;
    // rondgaan: van de rechterrand naar de linkerrand (of andersom), getoond als een pijl aan beide randen
    if (ontvanger(laatste) === eerste.id) {
      uit.push({ plek: "r", x: breedte - RAND / 2, naar: "rechts" });
      uit.unshift({ plek: "l", x: RAND / 2, naar: "rechts" });
    } else if (ontvanger(eerste) === laatste.id) {
      uit.unshift({ plek: "l", x: RAND / 2, naar: "links" });
      uit.push({ plek: "r", x: breedte - RAND / 2, naar: "links" });
    }
  }
  return uit;
}

/** De pijlen komen binnen als een golf in de richting van het doorgeven. */
function volgordeInGolf(i: number, n: number, naar: "links" | "rechts") {
  return naar === "rechts" ? i : n - 1 - i;
}
