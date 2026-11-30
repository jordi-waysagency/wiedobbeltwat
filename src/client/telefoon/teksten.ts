// Korte teksten voor de telefoon. Ronde 1 komt uit design/tv-beurt/dobbelsteen.js; ronde 2 volgt CLAUDE.md.
// (Hoort eigenlijk in een gedeeld bestand naast de tv; zie het verslag.)
import type { JokerType, PublicState } from "../../game";

export const ACTIES: Record<1 | 2, Record<number, { titel: string; uitleg: string }>> = {
  1: {
    1: { titel: "Pak er één", uitleg: "van de stapel, nog niet uitpakken" },
    2: { titel: "Naar links", uitleg: "Iedereen geeft één pakje door" },
    3: { titel: "Steel er één", uitleg: "bij wie je maar wilt" },
    4: { titel: "Naar rechts", uitleg: "Iedereen geeft één pakje door" },
    5: { titel: "Geef er één", uitleg: "aan wie de minste heeft" },
    6: { titel: "Pak en open", uitleg: "van de stapel, meteen uitpakken" },
  },
  2: {
    1: { titel: "Omdraaien", uitleg: "De volgorde draait om" },
    2: { titel: "Geef er één", uitleg: "aan wie je maar wilt" },
    3: { titel: "Steel er één", uitleg: "bij wie je maar wilt" },
    4: { titel: "Duel!", uitleg: "Kies een tegenstander" },
    5: { titel: "Ruilen", uitleg: "Ruil een pakje met iemand" },
    6: { titel: "Alles naar links", uitleg: "Iedereen geeft alles door" },
  },
};

export const JOKERS: Record<JokerType, { naam: string; uitleg: string; kleur: string }> = {
  schild: { naam: "Schild", uitleg: "Een duel tegen jou ketst af.", kleur: "var(--tel-joker-schild)" },
  doorschuiven: { naam: "Doorschuiven", uitleg: "Een duel tegen jou gaat naar je linkerbuur.", kleur: "var(--tel-joker-door)" },
  nogeenkeer: { naam: "Nog een keer", uitleg: "Je gooit meteen nog een keer.", kleur: "var(--tel-joker-nog)" },
  grijp: { naam: "Grijp", uitleg: "Pak een pakje van wie je wilt.", kleur: "var(--tel-joker-grijp)" },
  stiekemeruil: { naam: "Stiekeme ruil", uitleg: "Ruil een pakje met wie je wilt.", kleur: "var(--tel-joker-ruil)" },
  omdraaien: { naam: "Omdraaien", uitleg: "De beurtvolgorde draait om.", kleur: "var(--tel-joker-om)" },
  uitdaging: { naam: "Uitdaging", uitleg: "Daag iemand uit voor een duel.", kleur: "var(--tel-joker-duel)" },
};

export function naamVan(state: PublicState, id: string | null | undefined): string {
  if (!id) return "Iemand";
  return state.players.find((p) => p.id === id)?.name ?? "Iemand";
}

/** Eén korte zin over wat er net gebeurde, voor telefoons die niet aan de beurt zijn. */
export function laatsteGebeurtenis(state: PublicState): string | null {
  for (let i = state.feed.length - 1; i >= 0; i--) {
    const e = state.feed[i];
    switch (e.kind) {
      case "roll":
        return null; // de worp zelf toont de dobbelsteen + actiekaart
      case "joker":
        return `${naamVan(state, e.playerId)} speelde ${JOKERS[e.joker].naam}!`;
      case "duelBeloning":
        return e.choice === "pakje"
          ? `${naamVan(state, e.winnerId)} pakt een pakje van ${naamVan(state, e.loserId)}`
          : `${naamVan(state, e.winnerId)} trekt een joker`;
      case "duelAfgebroken":
        return e.reason === "schild" ? "Het duel ketste af op een schild" : "Het duel gaat niet door";
      case "groepUitslag":
        return e.winners.length ? `${e.winners.map((w) => naamVan(state, w)).join(" en ")} won de Pietenpauze` : null;
      case "opdrachtGedaan":
        return e.reward === "stapel"
          ? `${naamVan(state, e.playerId)} deed de opdracht en pakt er één van de stapel`
          : `${naamVan(state, e.playerId)} deed de opdracht en pakt er één bij iemand`;
      case "overslaan":
        return `${naamVan(state, e.playerId)} slaat over`;
      case "ongedaan":
        return "De laatste worp is teruggedraaid";
      case "ronde2":
        return "Ronde 2: de wekker loopt";
      case "stapel":
        return null;
      default:
        continue;
    }
  }
  return null;
}
