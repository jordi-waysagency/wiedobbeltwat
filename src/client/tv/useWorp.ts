// Houdt bij welke worp de tv laat zien. De tekst en kleur wisselen pas als de steen landt (onGeland),
// met een terugvaltimer, zodat de plaat nooit blijft hangen. Een worp die terugloopt (ongedaan maken) rolt niet.
import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicState, RollInfo } from "../../game";

/** Steen (1150 ms) plus leestijd voordat een uitpakmoment of duel de beurt overneemt. */
export const LEESTIJD_MS = 4300;
const TERUGVAL_MS = 1600;

export interface Worp {
  /** De worp waarvan de tekst nu op de plaat staat. */
  getoond: RollInfo | null;
  /** Gaat naar Dobbelsteen3D als rolId: verandert alleen bij een nieuwe worp. */
  rolSleutel: number | null;
  /** De steen rolt nog: tekst, kleur en stapel wachten. */
  rolt: boolean;
  /** Tot dit moment blijft het beurtscherm staan, ook als de fase al verder is (uitpakken, duel). */
  vastTot: number;
  /** Wie er (volgens het scherm) aan de beurt is: bevroren zolang de steen rolt. */
  up: string | null;
  geland: () => void;
}

export function useWorp(state: PublicState | null): Worp {
  const laatste = state?.lastRoll ?? null;
  const [getoond, setGetoond] = useState<RollInfo | null>(laatste);
  const [rolSleutel, setRolSleutel] = useState<number | null>(laatste?.seq ?? null);
  const [rolt, setRolt] = useState(false);
  const [vastTot, setVastTot] = useState(0);
  const hoogste = useRef<number>(laatste?.seq ?? -1);
  const laatsteRef = useRef(laatste);
  laatsteRef.current = laatste;
  const terugval = useRef(0);

  const geland = useCallback(() => {
    window.clearTimeout(terugval.current);
    setGetoond(laatsteRef.current);
    setRolt(false);
  }, []);

  const gestart = useRef(state !== null);
  useEffect(() => {
    if (!state) return;
    if (!gestart.current) {
      // Eerste stand na (her)laden: niets naspelen, gewoon laten liggen.
      gestart.current = true;
      hoogste.current = laatste?.seq ?? -1;
      setGetoond(laatste);
      setRolSleutel(laatste?.seq ?? null);
      return;
    }
    if (!laatste) {
      setGetoond(null);
      setRolt(false);
      return;
    }
    if (laatste.seq > hoogste.current) {
      hoogste.current = laatste.seq;
      setRolSleutel(laatste.seq);
      setRolt(true);
      setVastTot(Date.now() + LEESTIJD_MS);
      window.clearTimeout(terugval.current);
      terugval.current = window.setTimeout(geland, TERUGVAL_MS);
    } else {
      // Terug in de tijd (ongedaan) of dezelfde worp: meteen goed zetten, niet rollen.
      setGetoond(laatste);
      setRolt(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laatste?.seq, laatste?.value, state === null]);

  useEffect(() => () => window.clearTimeout(terugval.current), []);

  // Dezelfde render als de nieuwe stand: de worp telt al als "rollend", zodat het scherm niet eerst
  // even naar uitpakken of het duel springt voordat het effect hierboven heeft gedraaid.
  const nogNietVerwerkt = gestart.current && laatste !== null && laatste.seq > hoogste.current;
  // Wie er aan de beurt is, wisselt pas als de steen ligt (de server is al door naar de volgende).
  const upRef = useRef<string | null>(state?.up ?? null);
  const roltNu = nogNietVerwerkt || rolt;
  if (!roltNu) upRef.current = state?.up ?? null;
  const up = upRef.current;
  if (nogNietVerwerkt) {
    return { getoond, rolSleutel: laatste.seq, rolt: true, vastTot: Date.now() + LEESTIJD_MS, up, geland };
  }
  return { getoond, rolSleutel, rolt, vastTot, up, geland };
}
