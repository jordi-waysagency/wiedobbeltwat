// Maakt het geluidspakket van "Wie dobbelt wat?" met ElevenLabs: presentatorzinnen (stem Laura, model Eleven v4,
// Nederlands) en geluidseffecten. Eenmalig; tijdens het spelen wordt niets bij ElevenLabs opgevraagd.
//
//   node scripts/geluid.mjs            maakt alleen wat nog ontbreekt
//   node scripts/geluid.mjs --opnieuw  maakt alles opnieuw (bijv. met een betaald account voor commercieel gebruik)
//
// De sleutel komt uit .dev.vars (ELEVENLABS_API_KEY) en wordt nergens getoond of opgeslagen.
// Uitvoer: public/geluid/*.mp3 + public/geluid/manifest.json. Die map staat op de uitsluitlijst (gratis account:
// niet-commercieel, met naamsvermelding "Stem en geluid: ElevenLabs" op het eindscherm).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const STEM = { naam: "Laura", id: "FGY2WhTYpPnrIDTdsKH5" };
const MODEL = "eleven_v4";
const MAP = "public/geluid";
const opnieuw = process.argv.includes("--opnieuw");

/** Presentatorzinnen. Nooit namen: die staan groot op de tv. */
export const ZINNEN = {
  welkom: "Welkom bij Wie dobbelt wat!",
  start: "Iedereen klaar? Daar gaan we!",
  // ronde 1 (worp 1–6)
  r1_1: "Pak er één van de stapel!",
  r1_2: "Iedereen, naar links!",
  r1_3: "Steel er eentje! Bij wie je maar wilt!",
  r1_4: "Iedereen... naar rechts!",
  r1_5: "Geef er één aan wie de minste heeft!",
  r1_6: "Pak er één, en maak hem meteen open!",
  // ronde 2 (worp 1–6)
  r2_1: "De volgorde draait om!",
  r2_2: "Geef een pakje aan een ander!",
  r2_3: "Pak er één weg, bij iemand anders!",
  r2_4: "Du-el!", // zo gespeld, anders zegt de stem het Engelse "dual"
  r2_5: "Ruilen maar!",
  r2_6: "Iedereen... alles naar links!",
  // momenten
  dubbel: "Dubbel! Dat is een joker!",
  joker: "Joker!",
  pietenpauze: "Pietenpauze! Pak je telefoon!",
  duel_intro: "Het is tijd voor een duel!",
  pak_m: "En... pak hem dan!", // "Pak 'm!" klinkt bij deze stem als het Engelse "pack 'em"
  uitpakken: "Uitpakken maar!",
  ronde2: "Ronde twee! De wekker loopt... maar niemand weet hoe lang!",
  wekker: "Tijd! De wekker gaat!",
  einde: "Tel je pakjes! Wie heeft er het meest?",
  kampioen: "En de spellenkampioen is...",
  delen: "En onthoud: wie veel heeft, deelt een beetje!",
  winnaar: "Winnaar!",
  gelijk: "Gelijkspel!",
  aftellen: "Drie... twee... één!",
  tijd_op: "De tijd is op!",
  goed: "Goed zo!",
  helaas: "Helaas!",
  // titels van de spellen
  spel_omschrijf: "Omschrijf het!",
  spel_tijdlijn: "Tijdlijn!",
  spel_wievanons: "Wie van ons?",
  spel_pakjestoren: "Pakjestoren!",
  spel_pepernotenregen: "Pepernotenregen!",
};

/** Geluidseffecten (beschrijving voor de generator, lengte in seconden). */
export const EFFECTEN = {
  fx_dobbel: ["A single plastic dice thrown on a wooden table: it tumbles and bounces twice, then settles. Close, dry, no music.", 1.6],
  fx_fanfare: ["Short cheerful brass fanfare for a family game show winner, bright and warm, ends cleanly.", 3],
  fx_wekker: ["Old mechanical twin-bell alarm clock ringing loudly, then stopping.", 3],
  fx_tikken: ["Steady ticking of a mechanical kitchen timer, quiet and even, seamless loop.", 4],
  fx_trommel: ["Snare drum roll building up, ending in a single cymbal crash. Game show reveal.", 3],
  fx_plop: ["Soft round pop, like a small bubble or a cork, clean UI sound.", 0.5],
  fx_swoosh: ["Quick soft whoosh for a screen transition.", 0.8],
  fx_buzzer: ["Friendly game show wrong-answer buzzer, short, not harsh.", 1],
  fx_ding: ["Bright chime for a correct answer, single ding with a short sparkle.", 1],
  fx_confetti: ["Party popper burst with confetti falling and a small happy cheer from a family.", 2.5],
  fx_lade: ["Wooden drawer or paper printing press lever pulled down with a mechanical clunk.", 1],
};

const sleutel = (() => {
  const raw = readFileSync(".dev.vars", "utf8");
  const m = raw.match(/^\s*ELEVENLABS_API_KEY\s*=\s*"?([^"\r\n]+?)"?\s*$/m);
  if (!m) throw new Error("ELEVENLABS_API_KEY ontbreekt in .dev.vars");
  return m[1].trim();
})();

async function post(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "xi-api-key": sleutel, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return Buffer.from(await r.arrayBuffer());
}

mkdirSync(MAP, { recursive: true });
const manifest = { stem: STEM.naam, model: MODEL, credits: "Stem en geluid: ElevenLabs", bestanden: {} };
let gemaakt = 0, overgeslagen = 0;

for (const [naam, tekst] of Object.entries(ZINNEN)) {
  const bestand = `${MAP}/${naam}.mp3`;
  manifest.bestanden[naam] = { soort: "stem", tekst, src: `/geluid/${naam}.mp3` };
  if (existsSync(bestand) && !opnieuw) { overgeslagen++; continue; }
  const mp3 = await post(`https://api.elevenlabs.io/v1/text-to-speech/${STEM.id}?output_format=mp3_44100_128`, { text: tekst, model_id: MODEL, language_code: "nl" });
  writeFileSync(bestand, mp3);
  gemaakt++;
  console.log("stem", naam);
}
for (const [naam, [beschrijving, seconden]] of Object.entries(EFFECTEN)) {
  const bestand = `${MAP}/${naam}.mp3`;
  manifest.bestanden[naam] = { soort: "effect", tekst: beschrijving, src: `/geluid/${naam}.mp3` };
  if (existsSync(bestand) && !opnieuw) { overgeslagen++; continue; }
  const mp3 = await post("https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128", { text: beschrijving, duration_seconds: seconden, prompt_influence: 0.5, ...(naam === "fx_tikken" ? { loop: true } : {}) });
  writeFileSync(bestand, mp3);
  gemaakt++;
  console.log("effect", naam);
}
writeFileSync(`${MAP}/manifest.json`, JSON.stringify(manifest, null, 2));

const s = await (await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": sleutel } })).json();
console.log(`klaar: ${gemaakt} gemaakt, ${overgeslagen} overgeslagen. Tegoed gebruikt: ${s.character_count} van ${s.character_limit}.`);
