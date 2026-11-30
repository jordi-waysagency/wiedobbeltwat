// Pepernotenregen (groep). 3 s regen op tv én telefoons (zelfde druppels van de server), dan schatten met een
// groot cijferblok, dan onthult de tv het aantal en wie het dichtst zat.
import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { useEffect, useState, type CSSProperties } from "react";
import { PEPERNOTENREGEN } from "../../game/minigames/pepernotenregen";
import { Gezicht, naamVan, Ring, TelWereld, TvKop, TvWereld, tril, useGame, useInvoer, useNu, useSpel, VERMINDERD } from "./gedeeld";
import type { PepernotenView } from "./types";

const VAL_MS = 600; // elke pepernoot valt binnen de regen (laatste vertraging = regen − 600 ms)

/** De regen. Synchroon met de server-tijd: na herladen loopt hij gewoon door waar hij was. */
function Regen({ g }: { g: PepernotenView }) {
  // Eén keer vastleggen: een nieuwe render tijdens de regen mag de lopende animaties niet verschuiven.
  const [verstreken] = useState(() => Date.now() - ((g.deadline ?? Date.now()) - PEPERNOTENREGEN.rainMs));
  if (!g.drops || g.stage !== "rain") return null;
  const rm = VERMINDERD();
  return (
    <div className="regen" aria-hidden="true">
      {g.drops.map((d, i) => (
        <span
          key={i}
          className={rm ? "noot stil" : "noot"}
          style={
            {
              left: `${4 + d.x * 92}%`,
              animationDelay: `${d.delay - verstreken}ms`,
              animationDuration: rm ? "450ms" : `${VAL_MS}ms`,
              ["--draai" as string]: `${Math.round(d.x * 720) - 360}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Groot321({ deadline }: { deadline: number | null }) {
  const nu = useNu(100);
  const n = deadline ? Math.max(1, Math.ceil((deadline - nu) / 1000)) : 1;
  return (
    <motion.p key={n} className="groot-getal" initial={{ scale: 1.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", bounce: 0.3, duration: 0.4 }}>
      {n}
    </motion.p>
  );
}

function afstanden(g: PepernotenView) {
  const count = g.count ?? 0;
  const lijst = g.players.map((id) => ({ id, schatting: g.guesses?.[id] ?? null }));
  return lijst
    .map((r) => ({ ...r, af: r.schatting === null ? Infinity : Math.abs(r.schatting - count) }))
    .sort((a, b) => a.af - b.af);
}

// ───────────────────────────── tv ─────────────────────────────

export function PepernotenTv() {
  const { state } = useSpel();
  const g = useGame<PepernotenView>();
  const [getoond, setGetoond] = useState(0);
  useEffect(() => {
    if (g.count !== null) {
      const t = setTimeout(() => setGetoond(g.count!), 150);
      return () => clearTimeout(t);
    }
  }, [g.count]);

  return (
    <TvWereld spel="pepernotenregen">
      <TvKop spel="pepernotenregen" rechts={g.stage === "guess" ? <Ring deadline={g.deadline} totaal={PEPERNOTENREGEN.guessMs} maat="7rem" /> : null} />
      {g.stage === "countdown" ? (
        <div className="regen-midden">
          <p className="regen-zin">Tel mee!</p>
          <Groot321 deadline={g.deadline} />
        </div>
      ) : null}
      <Regen key={g.stage} g={g} />
      {g.stage === "guess" ? (
        <div className="regen-midden">
          <p className="regen-vraag">Hoeveel waren het?</p>
          <p className="regen-zin">Vul je schatting in op je telefoon</p>
          <ul className="stemmers">
            {g.players.map((id) => (
              <li key={id} data-klaar={g.hasGuessed.includes(id) || undefined}>
                <Gezicht id={id} maat={g.players.length > 8 ? "5rem" : "6rem"} />
                {g.hasGuessed.includes(id) ? (
                  <span className="gestemd" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {g.stage === "reveal" || g.stage === "done" ? (
        <div className="regen-uitslag">
          <div className="regen-telling">
            <span className="pepernoot-icoon groot" aria-hidden="true" />
            <NumberFlow value={getoond} className="regen-getal" transformTiming={{ duration: 1200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }} spinTiming={{ duration: 1200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }} />
          </div>
          <ol className="schattingen" data-veel={g.players.length > 6 || undefined}>
            {afstanden(g).map((r, i) => {
              const wint = g.result?.winners.includes(r.id);
              return (
                <motion.li
                  key={r.id}
                  data-wint={wint || undefined}
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.5, delay: 1.3 + Math.sqrt(i) * 0.15 }}
                >
                  <Gezicht id={r.id} maat="4rem" />
                  <span className="schatting-naam">{naamVan(state, r.id)}</span>
                  <b>{r.schatting ?? "–"}</b>
                </motion.li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </TvWereld>
  );
}

// ───────────────────────────── telefoon ─────────────────────────────

const TOETSEN = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "wis", "0", "ok"] as const;

export function PepernotenTel() {
  const { ik } = useSpel();
  const g = useGame<PepernotenView>();
  const stuur = useInvoer();
  const [invoer, setInvoer] = useState("");
  const [wijzig, setWijzig] = useState(false);
  const [verstuurd, setVerstuurd] = useState<number | null>(null);
  const mijn = g.myGuess ?? verstuurd;
  const timer = g.stage === "guess" ? <Ring deadline={g.deadline} totaal={PEPERNOTENREGEN.guessMs} maat="2.75rem" dikte={16} /> : null;

  if (g.stage === "countdown") {
    return (
      <TelWereld spel="pepernotenregen" className="midden">
        <div className="tel-stil">
          <p className="tel-groot">Tel mee!</p>
          <Groot321 deadline={g.deadline} />
          <p className="tel-zin">Het gaat zo pepernoten regenen.</p>
        </div>
      </TelWereld>
    );
  }
  if (g.stage === "rain") {
    return (
      <TelWereld spel="pepernotenregen">
        <Regen g={g} />
      </TelWereld>
    );
  }

  if (g.stage === "guess" && ik && g.players.includes(ik) && (mijn === null || wijzig)) {
    const druk = (t: (typeof TOETSEN)[number]) => {
      tril(8);
      if (t === "wis") setInvoer((s) => s.slice(0, -1));
      else if (t === "ok") {
        if (!invoer) return;
        const n = Number(invoer);
        setVerstuurd(n);
        setWijzig(false);
        tril([10, 30, 14]);
        stuur({ t: "guess", n });
      } else setInvoer((s) => (s.length >= 3 ? s : s === "0" ? t : s + t));
    };
    return (
      <TelWereld spel="pepernotenregen" timer={timer}>
        <div className="sp-inhoud schat">
          <p className="tel-label">Hoeveel pepernoten waren het?</p>
          <p className="schat-getal" data-leeg={!invoer || undefined}>
            {invoer || "0"}
          </p>
          <div className="toetsen">
            {TOETSEN.map((t) => (
              <button
                key={t}
                type="button"
                className={t === "ok" ? "toets ok druk" : t === "wis" ? "toets wis druk" : "toets druk"}
                disabled={t === "ok" && !invoer}
                aria-label={t === "wis" ? "Wis" : t === "ok" ? "Klaar" : t}
                onClick={() => druk(t)}
              >
                {t === "wis" ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z" />
                    <path d="M12.5 9.5l5 5M17.5 9.5l-5 5" />
                  </svg>
                ) : t === "ok" ? (
                  "Klaar"
                ) : (
                  t
                )}
              </button>
            ))}
          </div>
        </div>
      </TelWereld>
    );
  }

  if (g.stage === "guess") {
    return (
      <TelWereld spel="pepernotenregen" timer={timer} className="midden">
        <div className="tel-stil">
          <p className="tel-label">Jouw schatting</p>
          <p className="schat-getal">{mijn ?? "–"}</p>
          <p className="tel-zin">
            {g.hasGuessed.length} van {g.players.length} hebben geschat
          </p>
          {mijn !== null ? (
            <button
              type="button"
              className="knop-tweede druk"
              onClick={() => {
                setInvoer(String(mijn));
                setWijzig(true);
              }}
            >
              Wijzig
            </button>
          ) : null}
        </div>
      </TelWereld>
    );
  }

  // Onthulling
  const count = g.count ?? 0;
  const ikWin = !!ik && !!g.result?.winners.includes(ik);
  const eigen = ik ? g.guesses?.[ik] : undefined;
  return (
    <TelWereld spel="pepernotenregen" className="midden">
      <div className="tel-stil">
        <p className="tel-label">Het waren er</p>
        <p className="schat-getal">
          <NumberFlow value={count} />
        </p>
        {eigen !== undefined ? (
          <p className="tel-zin">
            Jij zei {eigen}
            {eigen === count ? ", precies goed!" : `, ${Math.abs(eigen - count)} ernaast`}
          </p>
        ) : (
          <p className="tel-zin">Jij schatte niets.</p>
        )}
        {ikWin ? <p className="uitkomst goed">Dichtstbij!</p> : null}
      </div>
    </TelWereld>
  );
}
