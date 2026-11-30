// Lobby: grote code + QR, spelers springen in de balk. Vanaf 3 spelers (genoeg om te starten) wordt het de
// opstelling: de spelers in een kring (aan tafel) of op een rij (voor de tv), live mee met wat de spelleider kiest.
// Alles volgt uit de state, zodat herladen op hetzelfde scherm uitkomt.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { PublicPlayer, PublicState } from "../../game";
import { Avatar } from "../ui/Avatar";
import { useGlas } from "../ui/useGlas";
import { Icoon } from "./acties";
import { naamVan } from "./Beurt";
import { QrCode } from "./QrCode";
import { Spelersbalk } from "./Spelersbalk";

const MINIMUM = 3;

/** Wie de afgelopen 3 s binnenkwam: hun naam staat even boven het icoon. */
function useWelkom(spelers: PublicPlayer[]) {
  const [welkom, setWelkom] = useState<string[]>([]);
  const bekend = useRef<Set<string> | null>(null);
  // Eén klok per binnenkomer; een volgende binnenkomer mag die niet wegvegen.
  const klokken = useRef<number[]>([]);
  useEffect(() => () => klokken.current.forEach((t) => window.clearTimeout(t)), []);
  const sleutel = spelers.map((p) => p.id).join();
  useEffect(() => {
    const nu = spelers.map((p) => p.id);
    if (!bekend.current) {
      bekend.current = new Set(nu);
      return;
    }
    const nieuw = nu.filter((id) => !bekend.current!.has(id));
    bekend.current = new Set(nu);
    if (!nieuw.length) return;
    setWelkom((w) => [...w, ...nieuw]);
    klokken.current.push(window.setTimeout(() => setWelkom((w) => w.filter((id) => !nieuw.includes(id))), 3000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel]);
  return welkom;
}

export function Lobby({ state }: { state: PublicState }) {
  const welkom = useWelkom(state.players);
  return state.players.length >= MINIMUM ? <Opstelling state={state} /> : <Verzamelen state={state} welkom={welkom} />;
}

function meedoenUrl(code: string) {
  return `${location.origin}/${code}`;
}

function Verzamelen({ state, welkom }: { state: PublicState; welkom: string[] }) {
  const n = state.players.length;
  const nodig = MINIMUM - n;
  return (
    <div className="tv-lobby">
      <p className="tv-beeldmerk">Wie dobbelt wat?</p>
      <div className="tv-meedoen">
        <p className="tv-label">Doe mee op je telefoon</p>
        <p className="tv-code" aria-label={`Code ${state.code.split("").join(" ")}`}>{state.code}</p>
        <p className="tv-adres">
          Scan de code of ga naar <b>{location.host}</b>
        </p>
        <p className="tv-status" aria-live="polite">
          {n === 0 ? "Wie het eerst meedoet, is de spelleider" : `Nog ${nodig} ${nodig === 1 ? "speler" : "spelers"} nodig`}
        </p>
      </div>
      <div className="tv-qr-kaart">
        <QrCode tekst={meedoenUrl(state.code)} className="tv-qr" />
      </div>
      <Spelersbalk code={state.code} spelers={state.players} welkom={welkom} lege={Math.max(0, nodig)} />
    </div>
  );
}

function Opstelling({ state }: { state: PublicState }) {
  const kaart = useGlas<HTMLDivElement>({ refraction: 20, bezel: 0.3, curvature: 4, chroma: 0.1, specular: 0.5 });
  const rustig = useReducedMotion();
  const tafel = state.layout === "tafel";
  const n = state.players.length;
  const plekken = state.players.map((p, i) => ({ p, i, ...(tafel ? opKring(i, n) : opRij(i, n)) }));
  // Kleinere iconen naarmate de kring of rij voller wordt, zodat namen nooit over elkaar vallen.
  const maat = tafel ? (n <= 6 ? 7 : n <= 8 ? 6 : 5) : Math.min(7, 96 / n - 2.5);
  const veer = rustig ? { duration: 0.2 } : { type: "spring" as const, bounce: 0, duration: 0.7 };

  return (
    <div className="tv-lobby tv-opstelling" data-opstelling={state.layout}>
      <div ref={kaart} className="tv-meedoen-klein">
        <div className="tv-qr-kaart klein"><QrCode tekst={meedoenUrl(state.code)} className="tv-qr" /></div>
        <div>
          <p className="tv-label">Meedoen</p>
          <p className="tv-code klein">{state.code}</p>
        </div>
      </div>

      <div className="tv-opstelling-kop" data-plek={tafel ? "midden" : "boven"}>
        <h1 className="tv-titel-l">{tafel ? "Aan tafel" : "Voor de tv"}</h1>
        <p className="tv-uitleg">
          {tafel ? (
            <>Naar links is met de klok mee</>
          ) : (
            <>Zoals jullie zitten, gezien vanaf de bank</>
          )}
        </p>
      </div>

      {tafel ? <KringPijlen n={n} /> : <RijPijlen n={n} />}

      <AnimatePresence initial={false}>
        {plekken.map(({ p, i, x, y }) => (
          <motion.div
            key={p.id}
            className="tv-stoel"
            initial={{ opacity: 0, scale: 0.6, left: `${x}%`, top: `${y}%` }}
            animate={{ opacity: 1, scale: 1, left: `${x}%`, top: `${y}%` }}
            exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
            transition={veer}
            style={{ ["--stoel" as string]: `${maat}rem` }}
          >
            {state.starterId === p.id && <span className="tv-begint">begint</span>}
            <Avatar code={state.code} speler={p} plek={i} maat={`${maat}rem`} />
            <span className="tv-stoel-naam">{p.name}</span>
          </motion.div>
        ))}
      </AnimatePresence>

      <p className="tv-status onder" aria-live="polite">
        {state.starterId ? (
          <><b>{naamVan(state, state.hostId)}</b> start het spel</>
        ) : (
          <><b>{naamVan(state, state.hostId)}</b> kiest wie begint</>
        )}
      </p>
    </div>
  );
}

// Kring: midden van het scherm, ellips. Hoeken met de klok mee vanaf boven (y loopt naar beneden).
const KRING = { cx: 50, cy: 52, rx: 34, ry: 24 }; // in % van breedte/hoogte
function opKring(i: number, n: number) {
  const a = (-90 + (i * 360) / n) * (Math.PI / 180);
  return { x: KRING.cx + KRING.rx * Math.cos(a), y: KRING.cy + KRING.ry * Math.sin(a) };
}
function opRij(i: number, n: number) {
  const links = 10, rechts = 90;
  return { x: n === 1 ? 50 : links + ((rechts - links) * i) / (n - 1), y: 54 };
}

/** Pijltjes tussen de stoelen, met de klok mee (= naar links = de beurtvolgorde). */
function KringPijlen({ n }: { n: number }) {
  return (
    <div className="tv-pijlen" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const a = (-90 + ((i + 0.5) * 360) / n) * (Math.PI / 180);
        const x = KRING.cx + KRING.rx * Math.cos(a), y = KRING.cy + KRING.ry * Math.sin(a);
        // raaklijn in schermpixels (16:9), zodat de pijl met de kring meeloopt
        const hoek = (Math.atan2(KRING.ry * 9 * Math.cos(a), -KRING.rx * 16 * Math.sin(a)) * 180) / Math.PI;
        return (
          <span key={`${n}-${i}`} className="tv-kringpijl" style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%) rotate(${hoek}deg)` }}>
            <Icoon naam="rechts" />
          </span>
        );
      })}
    </div>
  );
}

/** Voor de tv: naar links = naar de buur aan de schermlinkerkant; wie helemaal links zit geeft aan wie helemaal rechts zit. */
function RijPijlen({ n }: { n: number }) {
  return (
    <div className="tv-pijlen" aria-hidden="true">
      {Array.from({ length: Math.max(0, n - 1) }, (_, i) => {
        const a = opRij(i, n), b = opRij(i + 1, n);
        return (
          <span key={`${n}-${i}`} className="tv-kringpijl" style={{ left: `${(a.x + b.x) / 2}%`, top: `${a.y}%`, transform: "translate(-50%, -50%)" }}>
            <Icoon naam="links" />
          </span>
        );
      })}
      {n > 2 && (
        <svg className="tv-rijpijlen" viewBox="0 0 1200 675">
          <path d="M120 470 C 120 560, 1080 560, 1080 470" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 16" />
          <path d="M1066 482l14-14 14 14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}
