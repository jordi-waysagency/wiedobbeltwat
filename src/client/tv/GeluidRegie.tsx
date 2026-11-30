// Geluidsregie van de tv: luistert naar de spelstand en speelt de presentator (Laura) en de effecten af.
// Alles komt uit /geluid (vooraf gemaakt met scripts/geluid.mjs); tijdens het spelen wordt niets opgevraagd.
// Twee kanalen: stem (één tegelijk, in een rij, zodat zinnen elkaar niet overlappen) en effecten (mogen samen).
// Speelt alleen als het geluid aan staat (één tik op de tv, zie geluid.ts). Na herladen wordt niets nagespeeld.
import { useEffect, useRef } from "react";
import type { FeedEvent, PublicState } from "../../game";
import { useGeluid } from "./geluid";
import type { Worp } from "./useWorp";

type Bestand = { soort: "stem" | "effect"; src: string };
let bestanden: Record<string, Bestand> | null = null;
const cache = new Map<string, HTMLAudioElement>();
let rij: string[] = [];
let bezig = false;

async function laad() {
  if (bestanden) return;
  try {
    const m = await (await fetch("/geluid/manifest.json")).json();
    bestanden = m.bestanden as Record<string, Bestand>;
    for (const [naam, b] of Object.entries(bestanden)) {
      const a = new Audio(b.src);
      a.preload = "auto";
      if (naam === "fx_tikken") a.loop = true;
      cache.set(naam, a);
    }
  } catch {
    bestanden = {}; // geen geluid beschikbaar: het spel werkt gewoon stil
  }
}

function effect(naam: string, volume = 0.8) {
  const a = cache.get(naam);
  if (!a) return;
  const kopie = a.loop ? a : (a.cloneNode(true) as HTMLAudioElement);
  kopie.volume = volume;
  kopie.currentTime = 0;
  kopie.play().catch(() => {});
}

function zeg(naam: string) {
  if (!cache.has(naam)) return;
  rij.push(naam);
  if (!bezig) volgende();
}

function volgende() {
  const naam = rij.shift();
  if (!naam) { bezig = false; return; }
  bezig = true;
  const a = cache.get(naam)!;
  a.currentTime = 0;
  a.volume = 1;
  const klaar = () => { a.onended = null; window.setTimeout(volgende, 120); };
  a.onended = klaar;
  a.play().catch(klaar);
}

function stilRij() { rij = []; }

export function GeluidRegie({ state, worp }: { state: PublicState; worp: Worp }) {
  const aan = useGeluid((g) => g.audioEnabled);
  const gezien = useRef<number>(state.seq);
  const vorigeFase = useRef(state.phase);
  const vorigeActiviteit = useRef<string | null>(null);
  const roltVorig = useRef(worp.rolt);

  useEffect(() => { if (aan) laad(); }, [aan]);

  // Welkom zodra het geluid aangaat in de lobby.
  useEffect(() => { if (aan && state.phase === "lobby") laad().then(() => zeg("welkom")); }, [aan]); // eslint-disable-line react-hooks/exhaustive-deps

  // De worp: steen op tafel bij het rollen, de actie zodra hij ligt.
  useEffect(() => {
    if (!aan) { roltVorig.current = worp.rolt; return; }
    if (worp.rolt && !roltVorig.current) effect("fx_dobbel");
    if (!worp.rolt && roltVorig.current && worp.getoond) {
      const r = worp.getoond;
      zeg(`r${r.round}_${r.value}`);
    }
    roltVorig.current = worp.rolt;
  }, [aan, worp.rolt, worp.getoond]);

  // Fases en activiteiten.
  useEffect(() => {
    const fase = state.phase;
    const a = state.activity;
    const sleutel = a ? `${a.kind}:${a.stage}:${a.gameId ?? ""}` : null;
    if (aan) {
      if (vorigeFase.current === "lobby" && fase === "turn") zeg("start");
      if (fase === "end" && vorigeFase.current !== "end") { stilRij(); effect("fx_fanfare"); zeg("einde"); zeg("delen"); }
      if (a && sleutel !== vorigeActiviteit.current) {
        const vorige = vorigeActiviteit.current ?? "";
        if (a.kind === "pause" && !vorige.startsWith("pause")) { effect("fx_swoosh"); zeg("pietenpauze"); }
        if (a.kind === "duel" && a.stage === "intro" && !vorige.startsWith("duel:intro")) { effect("fx_trommel"); zeg("duel_intro"); }
        if (a.stage === "play" && a.gameId && !vorige.endsWith(`:play:${a.gameId}`)) zeg(`spel_${a.gameId}`);
      }
    }
    vorigeFase.current = fase;
    vorigeActiviteit.current = sleutel;
  }, [aan, state.phase, state.activity]);

  // Ronde 2: de wekker tikt zacht zolang de ronde loopt.
  useEffect(() => {
    const tikken = cache.get("fx_tikken");
    if (!tikken) return;
    if (aan && state.round === 2 && state.phase === "turn" && !state.activity && !state.alarmRung) {
      tikken.volume = 0.18;
      tikken.play().catch(() => {});
    } else tikken.pause();
  }, [aan, state.round, state.phase, state.activity, state.alarmRung]);

  // Gebeurtenissen uit de feed.
  useEffect(() => {
    const nieuw = state.feed.filter((e) => e.seq > gezien.current);
    gezien.current = Math.max(gezien.current, state.seq);
    if (!aan || nieuw.length === 0) return;
    for (const e of nieuw as FeedEvent[]) {
      switch (e.kind) {
        case "dubbel": zeg("dubbel"); break;
        case "joker": effect("fx_trommel", 0.6); zeg("joker"); break;
        case "duelBeloning": if (e.choice === "pakje") { effect("fx_confetti", 0.6); zeg("pak_m"); } else zeg("joker"); break;
        case "uitpakken": zeg("uitpakken"); break;
        case "ronde2": zeg("ronde2"); break;
        case "wekker": stilRij(); effect("fx_wekker"); zeg("wekker"); break;
        case "spelerErbij": effect("fx_plop", 0.6); break;
        case "opdrachtGedaan": effect("fx_ding", 0.7); break;
      }
    }
  }, [aan, state.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
