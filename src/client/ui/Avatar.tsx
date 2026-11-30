// Speler-avatar: de selfie (rond-vierkant, zoals een app-icoon) of een monogram in een vrolijke tint.
// De tint volgt de plek van de speler in de volgorde (1–6, daarna weer van voren). Zie DESIGN.md.
import type { PublicPlayer } from "../../game";

export function fotoUrl(code: string, p: Pick<PublicPlayer, "id" | "photoVersion">) {
  return p.photoVersion == null ? null : `/foto/${code}/${p.id}?v=${p.photoVersion}`;
}

export function initialen(naam: string) {
  const delen = naam.trim().split(/\s+/).filter(Boolean);
  if (delen.length === 0) return "?";
  return (delen.length === 1 ? delen[0].slice(0, 1) : delen[0][0] + delen[delen.length - 1][0]).toUpperCase();
}

export interface AvatarProps {
  code: string;
  speler: Pick<PublicPlayer, "id" | "name" | "photoVersion">;
  /** Plek in de volgorde (0-gebaseerd): bepaalt de tint van het monogram. */
  plek: number;
  /** Maat in px of een CSS-lengte. */
  maat?: number | string;
  className?: string;
}

export function Avatar({ code, speler, plek, maat = 72, className }: AvatarProps) {
  const tint = (plek % 6) + 1;
  const m = typeof maat === "number" ? `${maat}px` : maat;
  const url = fotoUrl(code, speler);
  return (
    <span
      className={["avatar", className].filter(Boolean).join(" ")}
      style={{
        width: m, height: m, ["--avatar-maat" as string]: m,
        ["--mono-a" as string]: `var(--tint-${tint}-a)`,
        ["--mono-b" as string]: `var(--tint-${tint}-b)`,
        ["--mono-ink" as string]: `var(--tint-${tint}-ink)`,
      }}
      aria-hidden="true"
    >
      {url ? <img src={url} alt="" draggable={false} /> : initialen(speler.name)}
    </span>
  );
}
