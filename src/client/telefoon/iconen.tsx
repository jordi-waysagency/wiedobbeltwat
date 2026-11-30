// Kleine lijniconen (24×24, 2px), in de stijl van SF Symbols. Altijd aria-hidden; de knop draagt het label.
const p = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const IcMeer = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><g {...p}><circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle cx="19" cy="12" r="1.4" fill="currentColor" /></g></svg>
);
export const IcPlus = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path {...p} d="M12 5v14M5 12h14" /></svg>
);
export const IcMin = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path {...p} d="M5 12h14" /></svg>
);
export const IcSlot = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><g {...p}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></g></svg>
);
export const IcCamera = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><g {...p} strokeWidth={1.6}><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.6" /></g></svg>
);
export const IcTerug = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path {...p} d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
);

/** Groot, zacht figuur achter op een jokerkaart (decoratief). */
export function JokerFiguur({ type }: { type: string }) {
  const d: Record<string, string> = {
    schild: "M12 3 4 6v6c0 4.4 3.4 8 8 9 4.6-1 8-4.6 8-9V6l-8-3Z",
    doorschuiven: "M4 12h14M13 6l6 6-6 6",
    nogeenkeer: "M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5",
    grijp: "M7 11V6a2 2 0 0 1 4 0v5M11 10V4a2 2 0 0 1 4 0v6M15 10V6a2 2 0 0 1 4 0v7a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-2.5-4a2 2 0 0 1 3.4-2L7 13",
    stiekemeruil: "M7 7h12l-3-3M17 17H5l3 3",
    omdraaien: "M4 9h13l-4-4M20 15H7l4 4",
    uitdaging: "M5 19 19 5M14 5h5v5M5 5l5 5M14 14l5 5M5 14v5h5",
  };
  return (
    <svg className="joker-figuur" viewBox="0 0 24 24" aria-hidden="true">
      <path {...p} strokeWidth={1.4} d={d[type] ?? d.schild} />
    </svg>
  );
}
