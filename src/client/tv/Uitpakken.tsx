// Tussenstap: de stapel is leeg, iedereen pakt alles uit. De spelleider tikt "verder" voor ronde 2.
import { motion, useReducedMotion } from "motion/react";
import type { PublicState } from "../../game";
import { naamVan } from "./Beurt";

export function Pakje({ open }: { open: boolean }) {
  const rustig = useReducedMotion();
  return (
    <svg className="tv-pakje" viewBox="0 0 200 200" aria-hidden="true">
      <ellipse cx="100" cy="186" rx="70" ry="9" className="schaduw" />
      <rect x="38" y="92" width="124" height="92" rx="10" className="doos" />
      <rect x="90" y="92" width="20" height="92" className="lint" />
      <motion.g
        initial={false}
        animate={open && !rustig ? { y: -26, rotate: -9 } : { y: 0, rotate: 0 }}
        transition={{ type: "spring", bounce: 0.35, duration: 0.9, delay: 0.35 }}
        style={{ originX: "20%", originY: "100%" }}
      >
        <rect x="30" y="66" width="140" height="30" rx="8" className="deksel" />
        <rect x="90" y="66" width="20" height="30" className="lint" />
        <path d="M100 66c-10-22-40-30-44-14-3 12 22 16 44 14Z" className="strik" />
        <path d="M100 66c10-22 40-30 44-14 3 12-22 16-44 14Z" className="strik" />
      </motion.g>
    </svg>
  );
}

export function Uitpakken({ state }: { state: PublicState }) {
  const rustig = useReducedMotion();
  const in1 = rustig ? { duration: 0.25 } : { type: "spring" as const, bounce: 0, duration: 0.7 };
  return (
    <div className="tv-moment">
      <Pakje open />
      <motion.h1 className="tv-titel-xl" initial={{ opacity: 0, y: rustig ? 0 : 24 }} animate={{ opacity: 1, y: 0 }} transition={in1}>
        Uitpakken!
      </motion.h1>
      <motion.p className="tv-uitleg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.25 }}>
        Iedereen pakt alles uit
      </motion.p>
      <motion.p className="tv-straks" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.5 }}>
        <b>{naamVan(state, state.hostId)}</b> tikt verder als iedereen klaar is
      </motion.p>
    </div>
  );
}
