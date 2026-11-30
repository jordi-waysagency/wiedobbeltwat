// Kamercodes: 4 letters, zonder verwarrende tekens (geen O, I, L) en zonder (bekende) scheldwoorden.
import type { Rng } from "./rng";

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ"; // geen I, L, O
export const CODE_LENGTH = 4;

// Substrings die we nooit willen zien (NL + EN). Woorden met I/L/O kunnen al niet voorkomen.
const BLOCKED = ["KUT", "KAK", "FUCK", "CUNT", "HOER", "NEUK", "SEX", "ANUS", "TYF", "ASS", "FAG", "KKK", "NSB", "SS", "PSV", "DUMB", "NERD", "PEST", "ZAK", "SNEU", "TERT", "CUM", "WTF", "GVD"];

export function isCleanCode(code: string): boolean {
  if (code.length !== CODE_LENGTH) return false;
  if (![...code].every((c) => CODE_ALPHABET.includes(c))) return false;
  return !BLOCKED.some((b) => code.includes(b));
}

export function generateCode(rng: Rng): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let c = "";
    for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[Math.floor(rng.next() * CODE_ALPHABET.length)];
    if (isCleanCode(c)) return c;
  }
  throw new Error("Geen schone code gevonden");
}

/** Normaliseert invoer van de telefoon ("abcd " → "ABCD"); null als het geen geldige code kan zijn. */
export function normalizeCode(input: string): string | null {
  const c = input.trim().toUpperCase();
  return c.length === CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch)) ? c : null;
}
