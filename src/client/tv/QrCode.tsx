// QR-code als SVG (uqr). Donkere modules op een wit kaartje, met stille zone: scant ook via een gecaste tv.
import { useMemo } from "react";
import { encode } from "uqr";

export function QrCode({ tekst, className }: { tekst: string; className?: string }) {
  const { pad, maat } = useMemo(() => {
    const qr = encode(tekst, { ecc: "M", border: 0 });
    let d = "";
    qr.data.forEach((rij, y) => rij.forEach((aan, x) => { if (aan) d += `M${x} ${y}h1v1h-1z`; }));
    return { pad: d, maat: qr.size };
  }, [tekst]);
  return (
    <svg className={className} viewBox={`-2 -2 ${maat + 4} ${maat + 4}`} shapeRendering="crispEdges" role="img" aria-label={`QR-code naar ${tekst}`}>
      <rect x={-2} y={-2} width={maat + 4} height={maat + 4} fill="#fff" />
      <path d={pad} fill="#1a0b0a" />
    </svg>
  );
}
