// Eindscherm: "Tel je pakjes!" (de kamer telt hardop), de Spellenkampioen met de meeste pepernoten,
// en de ongeschreven regel. Rustige confetti, één keer; klaar voor de fanfare zodra er geluid is.
import NumberFlow from "@number-flow/react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { PublicState } from "../../game";
import { Avatar } from "../ui/Avatar";
import { useGlas } from "../ui/useGlas";
import { Icoon } from "./acties";

/** `wacht`: seconden tot de opkomst begint (als eerst "De wekker gaat!" over het scherm gaat). */
export function Einde({ state, wacht = 0 }: { state: PublicState; wacht?: number }) {
  const rustig = useReducedMotion();
  const kampioenen = (state.standings?.champions ?? [])
    .map((id) => ({ p: state.players.find((x) => x.id === id), plek: state.order.indexOf(id) }))
    .filter((k): k is { p: NonNullable<typeof k.p>; plek: number } => !!k.p);
  const pepernoten = kampioenen[0]?.p.pepernoten ?? 0;
  const in1 = rustig ? { duration: 0.25, delay: wacht } : { type: "spring" as const, bounce: 0, duration: 0.8, delay: wacht };

  return (
    <div className={kampioenen.length ? "tv-einde" : "tv-einde zonder"}>
      <p className="tv-beeldmerk">Wie dobbelt wat?</p>
      {!rustig && <Confetti wacht={wacht} />}
      <div className="tv-einde-tekst">
        <motion.h1 className="tv-titel-xl" initial={{ opacity: 0, y: rustig ? 0 : 32 }} animate={{ opacity: 1, y: 0 }} transition={in1}>
          Tel je pakjes!
        </motion.h1>
        <motion.p className="tv-uitleg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: wacht + 0.3 }}>
          Hardop, allemaal tegelijk
        </motion.p>
        <motion.p className="tv-straks regel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: wacht + 0.7 }}>
          Wie veel heeft, deelt een beetje.
        </motion.p>
      </div>
      {kampioenen.length > 0 && (
        <Kampioen code={state.code} kampioenen={kampioenen} pepernoten={pepernoten} wacht={wacht} />
      )}
      <p className="tv-bron">Stem en geluid: ElevenLabs</p>
    </div>
  );
}

function Kampioen({ code, kampioenen, pepernoten, wacht }: { code: string; kampioenen: { p: PublicState["players"][number]; plek: number }[]; pepernoten: number; wacht: number }) {
  const rustig = useReducedMotion();
  const plaat = useGlas<HTMLDivElement>({ refraction: 24, bezel: 0.3, curvature: 4, chroma: 0.1, specular: 0.5 });
  const [teller, setTeller] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setTeller(pepernoten), (wacht + (rustig ? 0.4 : 1.1)) * 1000);
    return () => window.clearTimeout(t);
  }, [pepernoten, rustig, wacht]);
  const maat = kampioenen.length === 1 ? 10 : kampioenen.length === 2 ? 8 : 6;
  return (
    <motion.section
      ref={plaat}
      className="tv-kampioen"
      initial={{ opacity: 0, y: rustig ? 0 : 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={rustig ? { duration: 0.25, delay: wacht + 0.4 } : { type: "spring", bounce: 0.2, duration: 0.9, delay: wacht + 0.6 }}
    >
      <p className="tv-kampioen-label">
        <Icoon naam="ster" />
        {kampioenen.length === 1 ? "Spellenkampioen" : "Spellenkampioenen"}
      </p>
      <div className="tv-kampioen-gezichten">
        {kampioenen.slice(0, 4).map(({ p, plek }) => (
          <div key={p.id} className="tv-kampioen-een">
            <Avatar code={code} speler={p} plek={plek} maat={`${maat}rem`} />
            <span className="naam">{p.name}</span>
          </div>
        ))}
      </div>
      <p className="tv-pepernoten">
        <b><NumberFlow value={teller} /></b> pepernoten
      </p>
    </motion.section>
  );
}

/** Papiertjes in de huisstijl die één keer rustig neerdwarrelen. Geen flitsen, geen herhaling. */
function Confetti({ wacht }: { wacht: number }) {
  const doek = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = doek.current!;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(devicePixelRatio, 2);
    const maat = () => { c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; };
    maat();
    const stijl = getComputedStyle(c);
    const kleuren = ["--tint-1-b", "--tint-2-b", "--tint-3-b", "--tint-4-b", "--tint-5-b", "--color-ink"].map((v) => stijl.getPropertyValue(v).trim() || "#fff");
    const W = () => c.width, H = () => c.height;
    const stukjes = Array.from({ length: 110 }, () => ({
      x: Math.random() * W(),
      y: -Math.random() * H() * 0.7 - 20 * dpr,
      w: (10 + Math.random() * 10) * dpr,
      h: (16 + Math.random() * 12) * dpr,
      vy: (90 + Math.random() * 60) * dpr,
      vx: (Math.random() - 0.5) * 30 * dpr,
      hoek: Math.random() * Math.PI,
      draai: (Math.random() - 0.5) * 2.2,
      fase: Math.random() * Math.PI * 2,
      kleur: kleuren[Math.floor(Math.random() * kleuren.length)],
    }));
    let frame = 0, start = 0;
    // Plek volgt uit de verstreken tijd (niet per frame opgeteld): ook bij een haperende laptop valt alles even snel.
    const stap = (nu: number) => {
      if (!start) start = nu;
      const t = (nu - start) / 1000;
      ctx.clearRect(0, 0, W(), H());
      let bezig = false;
      for (const s of stukjes) {
        const y = s.y + s.vy * t;
        const x = s.x + s.vx * t + Math.sin(t * 1.1 + s.fase) * 28 * dpr;
        if (y < H() + 40 * dpr) bezig = true;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.hoek + s.draai * t);
        // kantelen zoals papier: smaller worden, nooit knipperen
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(nu / 1200 + s.fase)));
        ctx.fillStyle = s.kleur;
        ctx.globalAlpha = 0.92;
        ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
        ctx.restore();
      }
      if (bezig && t < 16) frame = requestAnimationFrame(stap);
      else ctx.clearRect(0, 0, W(), H());
    };
    const t = window.setTimeout(() => { frame = requestAnimationFrame(stap); }, 600 + wacht * 1000);
    return () => { window.clearTimeout(t); cancelAnimationFrame(frame); };
  }, []);
  return <canvas ref={doek} className="tv-confetti" aria-hidden="true" />;
}
