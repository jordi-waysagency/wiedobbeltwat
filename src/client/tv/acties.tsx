// De twaalf actiekaarten (ronde 1 en 2), de jokers en hun iconen. Korte titels, één regel uitleg (DESIGN.md).
import type { JokerType, RollInfo } from "../../game";

const PADEN = {
  links: <path d="M19 12H5M11 6l-6 6 6 6" />,
  rechts: <path d="M5 12h14M13 6l6 6-6 6" />,
  pak: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </>
  ),
  steel: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </>
  ),
  geef: <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />,
  open: (
    <>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
      <path d="M19 17v4M17 19h4" />
    </>
  ),
  omdraaien: (
    <>
      <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
      <path d="M3 21v-5h5" />
    </>
  ),
  duel: (
    <>
      <path d="M14.5 17.5 3 6V3h3l11.5 11.5" />
      <path d="m13 19 6-6M16 16l4 4M19 21l2-2" />
      <path d="M14.5 6.5 18 3h3v3l-3.5 3.5" />
      <path d="m5 14 4 4M7 17l-3 3M3 19l2 2" />
    </>
  ),
  ruil: (
    <>
      <path d="M16 3l4 4-4 4" />
      <path d="M20 7H4" />
      <path d="M8 21l-4-4 4-4" />
      <path d="M4 17h16" />
    </>
  ),
  allesLinks: <path d="M11 17l-5-5 5-5M18 17l-5-5 5-5" />,
  overslaan: <path d="M5 4l10 8-10 8V4ZM19 5v14" />,
  dobbel: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M8.5 8.5h.01M15.5 15.5h.01M15.5 8.5h.01M8.5 15.5h.01M12 12h.01" />
    </>
  ),
  schild: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />,
  doorschuiven: (
    <>
      <path d="M15 10l5 5-5 5" />
      <path d="M4 4v7a4 4 0 0 0 4 4h12" />
    </>
  ),
  nogeenkeer: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
  grijp: (
    <>
      <path d="M18 11V6a2 2 0 0 0-4 0v1M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.3L2.4 16a2 2 0 0 1 2.9-2.8L7 15" />
    </>
  ),
  wekker: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3M6.4 19.4 4 22M17.6 19.4 20 22" />
    </>
  ),
  geluid: (
    <>
      <path d="M11 5 6 9H2v6h4l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
    </>
  ),
  stil: (
    <>
      <path d="M11 5 6 9H2v6h4l5 4V5Z" />
      <path d="m22 9-6 6M16 9l6 6" />
    </>
  ),
  ster: <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z" />,
  vinkje: <path d="M20 6 9 17l-5-5" />,
  zandloper: (
    <>
      <path d="M5 22h14M5 2h14" />
      <path d="M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2" />
    </>
  ),
} as const;

export type IcoonNaam = keyof typeof PADEN;

export function Icoon({ naam, className }: { naam: IcoonNaam; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PADEN[naam]}
    </svg>
  );
}

export interface Actiekaart {
  icoon: IcoonNaam;
  titel: string;
  uitleg: string;
}

const RONDE1: Record<number, Actiekaart> = {
  1: { icoon: "pak", titel: "Pak er één", uitleg: "van de stapel" },
  2: { icoon: "links", titel: "Naar links", uitleg: "Iedereen geeft één pakje door" },
  3: { icoon: "steel", titel: "Steel er één", uitleg: "bij wie je maar wilt" },
  4: { icoon: "rechts", titel: "Naar rechts", uitleg: "Iedereen geeft één pakje door" },
  5: { icoon: "geef", titel: "Geef er één", uitleg: "aan wie de minste heeft" },
  6: { icoon: "open", titel: "Pak en open", uitleg: "en meteen uitpakken" },
};

const RONDE2: Record<number, Actiekaart> = {
  1: { icoon: "omdraaien", titel: "Andersom", uitleg: "De beurt draait om" },
  2: { icoon: "geef", titel: "Geef er één", uitleg: "aan wie je maar wilt" },
  3: { icoon: "steel", titel: "Steel er één", uitleg: "bij wie je maar wilt" },
  4: { icoon: "duel", titel: "Duel!", uitleg: "Kies een tegenstander" },
  5: { icoon: "ruil", titel: "Ruil er één", uitleg: "met wie je maar wilt" },
  6: { icoon: "allesLinks", titel: "Alles links", uitleg: "Iedereen geeft alles door" },
};

/** De kaart bij een worp. Gebruik lastRoll.round, niet state.round: de laatste worp van ronde 1 blijft staan. */
export function kaartVoor(roll: Pick<RollInfo, "round" | "value" | "effect">, overgeslagen?: string | null): Actiekaart {
  if (roll.round === 2 && roll.effect === "overslaan") {
    return { icoon: "overslaan", titel: "Overslaan", uitleg: overgeslagen ? `${overgeslagen} slaat een beurt over` : "De volgende slaat over" };
  }
  return (roll.round === 2 ? RONDE2 : RONDE1)[roll.value] ?? RONDE1[1];
}

/** Doorgeefacties: dan tonen pijlen op de spelersbalk de richting. */
export function doorgeefRichting(roll: Pick<RollInfo, "round" | "value"> | null): "links" | "rechts" | null {
  if (!roll) return null;
  if (roll.round === 1 && roll.value === 2) return "links";
  if (roll.round === 1 && roll.value === 4) return "rechts";
  if (roll.round === 2 && roll.value === 6) return "links";
  return null;
}

export const JOKERS: Record<JokerType, { naam: string; icoon: IcoonNaam }> = {
  schild: { naam: "Schild", icoon: "schild" },
  doorschuiven: { naam: "Doorschuiven", icoon: "doorschuiven" },
  nogeenkeer: { naam: "Nog een keer", icoon: "nogeenkeer" },
  grijp: { naam: "Grijp", icoon: "grijp" },
  stiekemeruil: { naam: "Stiekeme ruil", icoon: "ruil" },
  omdraaien: { naam: "Omdraaien", icoon: "omdraaien" },
  uitdaging: { naam: "Uitdaging", icoon: "duel" },
};
