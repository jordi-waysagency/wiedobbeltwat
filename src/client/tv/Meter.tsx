// Linksboven: de stapel als ronde meter (zoals een CarPlay-klok, alleen ring + getal).
// In ronde 2 wordt dezelfde plek een stille wekker: een wijzer die tikt, nooit de tijd.
import NumberFlow from "@number-flow/react";
import { useGlas } from "../ui/useGlas";

export function Meter({ ronde, stapel, totaal }: { ronde: 1 | 2; stapel: number; totaal: number }) {
  const glas = useGlas<HTMLDivElement>({ refraction: 18, bezel: 0.4, curvature: 3, chroma: 0.1, specular: 0.5 });
  const deel = totaal > 0 ? Math.max(0, Math.min(1, stapel / totaal)) : 0;
  return (
    <div ref={glas} className="tv-meter" role="img" aria-label={ronde === 1 ? `${stapel} pakjes op de stapel` : "De wekker loopt"}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="spoor" cx="50" cy="50" r="44" fill="none" strokeWidth="7" />
        {ronde === 1 && (
          <circle className="boog" cx="50" cy="50" r="44" fill="none" strokeWidth="7" strokeLinecap="round" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - deel * 100} />
        )}
      </svg>
      {ronde === 1 ? (
        <b aria-hidden="true">
          <NumberFlow value={stapel} />
        </b>
      ) : (
        <svg className="tv-wekker" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="13" r="8" />
          <path d="M5 3 2 6M22 6l-3-3M6.4 19.4 4 22M17.6 19.4 20 22" />
          <path className="wijzer" d="M12 13V8.5" />
          <circle cx="12" cy="13" r="0.6" fill="currentColor" />
        </svg>
      )}
    </div>
  );
}
