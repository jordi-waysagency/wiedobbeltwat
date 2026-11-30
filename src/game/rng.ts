// Injecteerbare random. Server: crypto.getRandomValues (eerlijk). Tests: vaste seed.

export interface Rng {
  /** Geeft een getal in [0, 1). */
  next(): number;
}

/** sfc32: snel, goed genoeg voor spelletjes, volledig reproduceerbaar met een seed. */
export function seededRng(seed: number): Rng {
  let a = 0x9e3779b9 ^ seed;
  let b = 0x243f6a88 ^ (seed * 31);
  let c = 0xb7e15162 ^ (seed * 17);
  let d = 0x12345678 ^ seed;
  const next = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 15; i++) next();
  return { next };
}

/** Echte random voor de server (Workers en Node hebben allebei globalThis.crypto). */
export function cryptoRng(): Rng {
  const buf = new Uint32Array(1);
  return {
    next() {
      (globalThis as unknown as { crypto: { getRandomValues(a: Uint32Array): Uint32Array } }).crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    },
  };
}

/** Geheel getal in [min, max] (beide inclusief). */
export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng.next() * (max - min + 1));
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error("pick uit lege lijst");
  return items[Math.floor(rng.next() * items.length)];
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Willekeurige string uit een alfabet (voor tokens en id's). */
export function randomString(rng: Rng, length: number, alphabet = "abcdefghijkmnpqrstuvwxyz23456789"): string {
  let s = "";
  for (let i = 0; i < length; i++) s += alphabet[Math.floor(rng.next() * alphabet.length)];
  return s;
}
