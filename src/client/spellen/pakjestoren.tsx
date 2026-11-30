// Pakjestoren (duel en groep). Telefoon: boven je toren schuift een pakje heen en weer; tik = laten vallen.
// De telefoon rekent de overlap meteen zelf uit (zelfde regels als de server) voor directe respons; de server
// beslist. Tv: alle torens naast elkaar.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { PAKJESTOREN } from "../../game/minigames/pakjestoren";
import { Gezicht, naamVan, Ring, TelWereld, TvKop, TvWereld, tril, useGame, useInvoer, useNu, useSpel, VERMINDERD } from "./gedeeld";
import type { Blok, PakjestorenView } from "./types";

/** Zichtbare wereld in spel-eenheden (de basis is x 0..100). */
const LINKS = -130;
const BREED = 360;
const LAAG = 30; // hoogte van één pakje in eenheden
const KLEUREN = ["rood", "goud", "groen", "blauw", "roze", "oranje"] as const;

function kleurVan(i: number) {
  return KLEUREN[(i - 1 + KLEUREN.length * 10) % KLEUREN.length];
}

/** Zelfde regels als de server (pakjestoren.ts): geeft het nieuwe blok, of null bij mis. */
function laatVallen(prev: Blok, xIn: number): { blok: Blok | null; x: number; perfect: boolean } {
  let x = Math.max(-PAKJESTOREN.maxX, Math.min(PAKJESTOREN.maxX, xIn));
  const perfect = Math.abs(x - prev.x) <= PAKJESTOREN.snap;
  if (perfect) x = prev.x;
  const left = Math.max(x, prev.x);
  const right = Math.min(x + prev.w, prev.x + prev.w);
  const w = right - left;
  return { blok: w < PAKJESTOREN.minWidth ? null : { x: left, w }, x, perfect };
}

function Pakje({ blok, laag, schaal, vSchaal = schaal, links = LINKS, basis }: { blok: Blok; laag: number; schaal: number; vSchaal?: number; links?: number; basis?: boolean }) {
  const stijl: CSSProperties = {
    width: blok.w * schaal,
    height: LAAG * vSchaal,
    transform: `translate(${(blok.x - links) * schaal}px, ${-laag * LAAG * vSchaal}px)`,
  };
  return <span className={basis ? "pakje basis" : `pakje ${kleurVan(laag)}`} style={stijl} />;
}

function Toren({ blokken, schaal, vSchaal, hoogte, links = LINKS, breed = BREED }: { blokken: Blok[]; schaal: number; vSchaal?: number; hoogte?: number; links?: number; breed?: number }) {
  return (
    <div className="toren" style={{ width: breed * schaal, height: hoogte }}>
      {blokken.map((b, i) => (
        <Pakje key={i} blok={b} laag={i} schaal={schaal} vSchaal={vSchaal} links={links} basis={i === 0} />
      ))}
    </div>
  );
}

/** Grote 3-2-1 bij het aftellen. */
function Aftellen({ deadline, klein }: { deadline: number | null; klein?: boolean }) {
  const nu = useNu(100);
  const n = deadline ? Math.ceil((deadline - nu) / 1000) : 0;
  if (n <= 0) return null;
  return (
    <div className={klein ? "aftellen klein" : "aftellen"} aria-live="assertive">
      <AnimatePresence mode="popLayout">
        <motion.span key={n} initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ type: "spring", bounce: 0.3, duration: 0.45 }}>
          {n}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

// ───────────────────────────── tv ─────────────────────────────

export function PakjestorenTv() {
  const { state } = useSpel();
  const g = useGame<PakjestorenView>();
  const tiebreak = state.activity?.kind === "duel" && state.activity.tiebreak;
  const n = g.players.length;
  // Kolombreedte in px op 1920 (rem schaalt mee); hoogte past de hoogste toren in.
  const rem = typeof window !== "undefined" ? window.innerWidth / 120 : 16;
  const kolom = Math.min(30 * rem, (window.innerWidth - 12 * rem - (n - 1) * 1.5 * rem) / n);
  // Op de tv een smallere wereld (de toren staat toch rond de basis): grotere pakjes.
  const TV_BREED = 200;
  const TV_LINKS = 50 - TV_BREED / 2;
  const breedSchaal = kolom / TV_BREED;
  const hoogst = Math.max(1, ...g.players.map((id) => g.towers[id]?.blocks.length ?? 1));
  const beschikbaar = window.innerHeight - 25 * rem;
  // Breedte volgt de kolom; hoogte mag dikker (tot 2,2×) zolang de hoogste toren past.
  const schaal = breedSchaal;
  const vSchaal = Math.min(Math.max(breedSchaal * 2.2, 1.6 * (rem / 16)), beschikbaar / (hoogst * LAAG));
  const label = tiebreak ? "Gelijk! Dit beslist" : g.mode === "duel" ? "Duel" : undefined;
  return (
    <TvWereld spel="pakjestoren">
      <TvKop spel="pakjestoren" label={label} rechts={g.stage === "play" ? <Ring deadline={g.deadline} totaal={PAKJESTOREN.playMs} maat="7rem" /> : null} />
      <div className="torens" style={{ gap: `${1.5 * rem}px` }}>
        {g.players.map((id) => {
          const t = g.towers[id];
          if (!t) return null;
          return (
            <div key={id} className="toren-kolom" data-af={t.fallen || undefined} style={{ width: kolom }}>
              <Toren blokken={t.blocks} schaal={schaal} vSchaal={vSchaal} hoogte={beschikbaar} links={TV_LINKS} breed={TV_BREED} />
              <div className="toren-voet">
                <Gezicht id={id} maat={n > 6 ? "3.5rem" : "5rem"} />
                <b>{t.height}</b>
              </div>
              {n <= 4 ? <span className="toren-naam">{naamVan(state, id)}</span> : null}
            </div>
          );
        })}
      </div>
      {g.stage === "countdown" ? <Aftellen deadline={g.deadline} /> : null}
    </TvWereld>
  );
}

// ───────────────────────────── telefoon ─────────────────────────────

interface Valstuk {
  k: number;
  blok: Blok;
  laag: number;
  links: boolean;
}

export function PakjestorenTel() {
  const { state, ik } = useSpel();
  const g = useGame<PakjestorenView>();
  const stuur = useInvoer();
  const tiebreak = state.activity?.kind === "duel" && state.activity.tiebreak;
  const server = ik ? g.towers[ik] : undefined;

  const [blokken, setBlokken] = useState<Blok[]>(() => server?.blocks ?? [{ x: 0, w: 100 }]);
  const [af, setAf] = useState(!!server?.fallen);
  const [vallend, setVallend] = useState<Valstuk[]>([]);
  const [perfect, setPerfect] = useState(0);
  const laatste = useRef(0);
  const start = useRef(performance.now()); // fase van het schuivende pakje

  // Server is de baas: neem zijn toren over zodra hij minstens zo ver is als wij.
  const serverLen = server?.blocks.length ?? 0;
  useEffect(() => {
    if (!server) return;
    if (server.blocks.length >= blokken.length) setBlokken(server.blocks);
    if (server.fallen) setAf(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverLen, server?.fallen]);

  // Maat van het speelveld.
  const veld = useRef<HTMLDivElement>(null);
  const [maat, setMaat] = useState({ w: 360, h: 560 });
  useLayoutEffect(() => {
    const el = veld.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMaat({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setMaat({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const schaal = maat.w / BREED;
  const top = blokken[blokken.length - 1];
  const hoogte = blokken.length - 1;
  // Camera: de top van de toren blijft rond 55% van het veld.
  const torenPx = blokken.length * LAAG * schaal;
  const camera = Math.max(0, torenPx - maat.h * 0.55);

  // Het schuivende pakje: per frame, zonder React.
  const schuif = useRef<HTMLSpanElement>(null);
  const xNu = useRef(0);
  const speelt = g.stage === "play" && !af && !!server;
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const w = top.w;
      const min = LINKS + 6;
      const max = LINKS + BREED - 6 - w;
      const span = Math.max(1, max - min);
      const snelheid = Math.min(150 + hoogte * 16, 420); // eenheden per seconde
      const s = (((performance.now() - start.current) / 1000) * snelheid) % (2 * span);
      const x = min + (s < span ? s : 2 * span - s);
      xNu.current = x;
      if (schuif.current) schuif.current.style.transform = `translate(${(x - LINKS) * schaal}px, ${-(blokken.length + 0.6) * LAAG * schaal}px)`;
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [top.w, hoogte, schaal, blokken.length]);

  // Controle achteraf: bevestigt de server een lokale worp niet (bijv. geweigerd door netwerk-jitter),
  // dan nemen we zijn toren over, zodat telefoon en tv nooit blijvend uit elkaar lopen.
  const serverRef = useRef(server);
  serverRef.current = server;
  const controles = useRef<number[]>([]);
  useEffect(() => () => controles.current.forEach((t) => clearTimeout(t)), []);
  const controleer = (verwacht: number, valt: boolean) => {
    const t = window.setTimeout(() => {
      const sv = serverRef.current;
      if (!sv) return;
      const bevestigd = valt ? sv.fallen : sv.fallen || sv.blocks.length >= verwacht;
      if (!bevestigd) {
        setBlokken(sv.blocks);
        setAf(sv.fallen);
      }
    }, 900);
    controles.current.push(t);
  };

  const tik = () => {
    if (!speelt) return;
    const nu = performance.now();
    // Iets ruimer dan de server (200 ms), zodat een tik nooit lokaal telt maar daar geweigerd wordt.
    if (nu - laatste.current < PAKJESTOREN.minDropIntervalMs + 100) return;
    laatste.current = nu;
    const x = xNu.current;
    const r = laatVallen(top, x);
    stuur({ t: "drop", x: Math.round(r.x * 100) / 100 });
    controleer(blokken.length + 1, !r.blok);
    start.current = nu; // volgende pakje start weer links
    if (!r.blok) {
      setVallend((v) => [...v, { k: nu, blok: { x: r.x, w: top.w }, laag: blokken.length, links: r.x < top.x }]);
      setAf(true);
      tril([30, 50, 60]);
      return;
    }
    if (r.perfect) {
      setPerfect(nu);
      tril([10, 30, 10]);
    } else {
      tril(14);
      const overLinks = r.x < top.x;
      const stuk: Blok = overLinks ? { x: r.x, w: top.x - r.x } : { x: r.blok.x + r.blok.w, w: r.x + top.w - (r.blok.x + r.blok.w) };
      if (stuk.w > 0.5) setVallend((v) => [...v, { k: nu, blok: stuk, laag: blokken.length, links: overLinks }]);
    }
    setBlokken((b) => [...b, r.blok!]);
  };

  const timer = g.stage === "play" ? <Ring deadline={g.deadline} totaal={PAKJESTOREN.playMs} maat="2.75rem" dikte={16} /> : null;

  if (!server) {
    return (
      <TelWereld spel="pakjestoren" timer={timer} className="midden">
        <div className="tel-stil">
          <p className="tel-groot">{tiebreak ? "Gelijk! De toren beslist" : "Pakjestoren-duel"}</p>
          <p className="tel-zin">Kijk op de tv wie het hoogst bouwt.</p>
        </div>
      </TelWereld>
    );
  }

  const rm = VERMINDERD();
  return (
    <TelWereld spel="pakjestoren" timer={timer}>
      <div className="toren-kop">
        <p className="toren-hoogte">
          <b>{hoogte}</b> hoog
        </p>
        <p className="toren-tip">{af ? "Mis! Je toren blijft staan." : tiebreak ? "Gelijk! Hoogste toren wint." : g.stage === "countdown" ? "Klaar voor de start…" : "Tik om te laten vallen"}</p>
      </div>
      <div
        ref={veld}
        className="toren-veld"
        role="button"
        tabIndex={0}
        aria-label="Laat het pakje vallen"
        onPointerDown={(e) => {
          e.preventDefault();
          tik();
        }}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") tik();
        }}
      >
        <div className="toren-wereld" style={{ transform: `translateY(${camera}px)` }}>
          <Toren blokken={blokken} schaal={schaal} />
          {speelt || g.stage === "countdown" ? (
            <span ref={schuif} className={`pakje zwevend ${kleurVan(blokken.length)}`} style={{ width: top.w * schaal, height: LAAG * schaal }} />
          ) : null}
          {vallend.map((v) => (
            <motion.span
              key={v.k}
              className={`pakje ${kleurVan(v.laag)}`}
              style={{ width: v.blok.w * schaal, height: LAAG * schaal, left: (v.blok.x - LINKS) * schaal, bottom: v.laag * LAAG * schaal, transformOrigin: v.links ? "right bottom" : "left bottom" }}
              initial={{ y: 0, rotate: 0, opacity: 1 }}
              animate={rm ? { opacity: 0 } : { y: maat.h, rotate: v.links ? -50 : 50, opacity: 0.2 }}
              transition={{ duration: 0.9, ease: [0.55, 0, 1, 0.45] }}
              onAnimationComplete={() => setVallend((l) => l.filter((x) => x.k !== v.k))}
            />
          ))}
        </div>
        <AnimatePresence>
          {perfect ? (
            <motion.span
              key={perfect}
              className="perfect"
              initial={{ y: 10, opacity: 0, scale: 0.9 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", bounce: 0.4, duration: 0.4 }}
              onAnimationComplete={() => setTimeout(() => setPerfect((p) => (p === perfect ? 0 : p)), 500)}
            >
              Perfect!
            </motion.span>
          ) : null}
        </AnimatePresence>
        {g.stage === "countdown" ? <Aftellen deadline={g.deadline} klein /> : null}
      </div>
    </TelWereld>
  );
}
