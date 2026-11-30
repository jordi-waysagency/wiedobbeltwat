// Het toneel: diepe gradiënt met een warme bundel. Bij een nieuwe toon vloeit de kleur in ±320 ms over (design/tv-beurt).
import { useEffect, useRef, useState } from "react";

export function Toneel({ toon }: { toon: number }) {
  const [basis, setBasis] = useState(toon);
  const [nieuw, setNieuw] = useState<number | null>(null);
  const klok = useRef<number>(0);

  useEffect(() => {
    if (toon === basis && nieuw === null) return;
    setNieuw(toon);
    window.clearTimeout(klok.current);
    klok.current = window.setTimeout(() => {
      setBasis(toon);
      setNieuw(null);
    }, 360);
    return () => window.clearTimeout(klok.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toon]);

  return (
    <>
      <div className="toneel-veld" data-toon={basis} aria-hidden="true" />
      {nieuw !== null && <div key={nieuw} className="toneel-veld tv-overvloei" data-toon={nieuw} aria-hidden="true" />}
    </>
  );
}
