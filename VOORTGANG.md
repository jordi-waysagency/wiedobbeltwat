# Voortgang Wie dobbelt wat?

Nieuwste bovenaan.

---

## 2026-11-30 (ma, laat) — Schermen, geluid en nieuwe naam live

### Wat er af is
- **Naam**: "Wie dobbelt wat?" (technisch `wiedobbeltwat`). "Pak 'm!" is de kreet in het spel. Repo: github.com/jordi-waysagency/wiedobbeltwat.
- **Live**: https://wiedobbeltwat.jordi-2ff.workers.dev, met alle tv-, telefoon- en spelschermen. Gecontroleerd: een tv en 3 telefoons in echte Chrome tegen de live server, van meedoen tot een Pietenpauze, zonder consolefouten.
- **Tv**: lobby met QR, opstelling (kring/rij), beurtscherm zoals in `design/tv-beurt`, momenten (joker, Dubbel!, wachten op), uitpakken, eindstand. **Telefoon**: meedoen met selfie, lobby/opzet, beurt, jokers, opdrachten, spelleider-menu. **Spellen**: Omschrijf het!, Tijdlijn, Wie van ons?, Pakjestoren, Pepernotenregen, plus duel-intro, keuze en beloning. Screenshots in `shots/`.
- **Geluid**: presentator Laura (Eleven v4, Nederlands) plus effecten, eenmalig gemaakt met `scripts/geluid.mjs`. De tv speelt ze af via `tv/GeluidRegie.tsx`. De mp3's staan niet in de repo (gratis account), maar gaan wel mee bij online zetten. Uitspraak gecontroleerd met spraakherkenning; probleemwoorden omgespeld ("En... pak hem dan!", "Du-el!"). **Laura is tijdelijk**: Jordi kiest later een echte Nederlandse stem (vraagt een betaald account) en draait dan `node scripts/geluid.mjs --opnieuw`.

### Wat nog niet werkt of niet getest is
- Niet getest op echte telefoons (iOS Safari, Android Chrome) en via Chromecast: dat gebeurt woensdagavond.
- Het domein wiedobbeltwat.nl is nog niet gekoppeld (wacht op registratie en Cloudflare). De oude Worker "pakjeskoorts" draait nog; die wordt alleen verwijderd als Jordi akkoord geeft.
- Pakjestoren-titel: de uitspraak is nog twijfelachtig. Het spelleider-menu is niet bereikbaar tijdens een spel. Het lettertype komt nog van Google Fonts.

---

## 2026-11-30 (ma, avond) — Live, gecontroleerd, besluiten verwerkt

### Wat er af is
- **Online**: https://pakjeskoorts.jordi-2ff.workers.dev (Cloudflare-account jordi@waysagency.nl). De smoke-test liep tegen de live server: meedoen, gooien, selfie-upload met weigering van een andere speler (401), een verkeerd type (415) en een te groot bestand (413), geen geheimen in de tv-state, de wachtvlag via een DO-alarm, foto verwijderen, opnieuw verbinden, een verkeerd token.
- **Build en alle tests zelf gedraaid** (niet alleen het verslag van de agent).
- **Besluiten van Jordi op de 7 open vragen**: zie CLAUDE.md → "Besluiten op open vragen". Twee zijn in de code aangepast:
  - Tijdlijn: winnen = startkaart + 4 (`target: 5`).
  - Opdrachten verlopen stil bij de derde eigen worp van de houder (`eigenWorpenOver`). Test: `test/besluiten.test.ts`.
- **Speelmateriaal** in `content/`: 200 woorden, 60 "Wie van ons"-vragen en 30 opdrachten. De 60 tijdlijngebeurtenissen met bron lopen nog (een agent verifieert elk jaartal). Nog niet gekoppeld aan `src/game/content/`.
- **Liquid Glass**: de engine van liquidglass.dev (MIT) staat in `src/vendor/liquidglass/` en wordt in het ontwerp gebruikt voor de spelersbalk en de plaat.
- **Ontwerp tv-beurtscherm**: `design/tv-beurt/` (snapshots v5 en v6). Wat Jordi goed- en afkeurde staat in `DESIGN.md`.

### Wat nog niet werkt
- De tv- en telefoonschermen in de app zijn nog kale placeholders. Die komen als volgende stap: eenvoudig en net voor de test van woensdag, het showpakket op donderdag en vrijdag.
- Het definitieve speelmateriaal is nog niet in de spelmotor geladen.

---

## 2026-11-30 (ma) — Stap 1: spelverloop server-side + bot-test

### Wat er af is
- **Project-skelet**: Vite + React + TypeScript, Tailwind v4, Cloudflare Worker met één Durable Object per kamer (`partyserver` op de server, `partysocket` in de client), SQLite-backed DO (`new_sqlite_classes`), Workers static assets met `not_found_handling: "single-page-application"`, `wrangler.jsonc`. `.gitignore` dekt `node_modules`, `dist`, `.wrangler`, `.dev.vars`, `.env` en `design/referenties/`.
- **Routes**: `/` (Nieuw spel / Meedoen), `/tv/:code`, `/:code`. Dit zijn bewust **kale placeholders** die de ruwe state tonen, zodat je het verloop lokaal kunt proberen. De schermen volgen na de design-ronde.
- **API**:
  - `POST /api/rooms` deelt een vrije, schone code uit: 4 letters, geen O/I/L, met een blokkeerlijst.
  - WebSocket op `/parties/room/<CODE>`.
  - `PUT /foto/<CODE>/<spelerId>` (token in `Authorization: Bearer …`) en `GET /foto/<CODE>/<spelerId>?v=<versie>`.
- **Spellogica als pure functies** in `src/game/` (`reduce(state, actie, {now, rng}) → state`), met injecteerbare random (seedbaar; server: `crypto.getRandomValues`) en klok. Alle regels uit "Spelregels":
  - opzet en opstelling (aan tafel / voor de tv), volgorde en wie begint;
  - één tik per beurt, met stapelteller (worp 1/6 in ronde 1), tussenstap "Uitpakken!" en ronde 2;
  - de verborgen wekker, Pietenpauze, Dubbel!, alle 7 jokers (max 2 in de hand) en opdrachten;
  - duels (kies tegenstander; winnaar kiest pakje of joker) en pepernoten;
  - eindstand met Spellenkampioen.
- **Spelleider-menu**:
  - laatste worp ongedaan maken (snapshots);
  - stapel +1/−1 (nooit onder 0);
  - overslaan of gooien voor; na 20 s verschijnt de vlag `stalled`;
  - instellingen tijdens het spel: opstelling, volgorde, tijd ronde 2 (nieuwe verborgen eindtijd), duels aan/uit, spellen aan/uit;
  - spelers erbij, eruit of van plek;
  - spelleider overdragen, en automatisch overdragen als de spelleider 30 s offline is.
- **Spellen (server-kant: toestandsmachine, timers, score, gelijkspelregels)**: Omschrijf het! (D), Tijdlijn (D/G), Wie van ons? (D/G), Pakjestoren (D/G), Pepernotenregen (G). Ze komen uit een geschudde stapel: geen herhaling tot alle actieve spellen geweest zijn.
- **Projectie naar clients** (`projection.ts`) is een whitelist. De eindtijd van de wekker, tokens, snapshots, decks en andermans jokers en opdrachten verlaten de server nooit. Hetzelfde geldt voor nog niet onthulde spelgeheimen: woorden, stemmen, voorspellingen, schattingen en jaartallen van getrokken kranten.
- **Herstel na herladen**: de server geeft een speler-id en een geheim token, alleen aan de eigen verbinding en nooit in een broadcast. De client bewaart dat per kamercode in `localStorage`. `hello` met id en token zet je terug op dezelfde plek met dezelfde jokers; met een fout token komt `unknownPlayer` terug. Opgeslagen staat overleeft hibernation. Wekker, speltimers en wachttijden draaien op één DO-alarm.
- **Selfie als avatar** (wijziging van Jordi, verwerkt):
  - Er is geen emoji meer. Een speler heeft `photoVersion: number | null`, en `null` betekent monogram.
  - Upload alleen met het token van de speler zelf. Server-checks: `image/jpeg`, JPEG-kop `FF D8 FF`, maximaal 60 kB. De foto wordt opgeslagen in de DO-SQLite (tabel `photos`).
  - De foto zit nooit in de state of de projectie, alleen de versie.
  - De spelleider (of de speler zelf) kan een foto weghalen. Wie vertrekt, verliest zijn foto.
  - Een DO-alarm ruimt kamer en foto's op 24 uur na het einde (zie de keuzes).
  - Client-hulp in `src/client/selfie.ts`: vierkant uit het midden, 384×384, JPEG ≤ 40 kB.
- **Inhoud**: datastructuren en loader met validatie (`src/game/content/`), met kleine **PLACEHOLDER-sets met TODO**: 10 woorden, 5 vragen, 5 opdrachten en 5 gebeurtenissen. De gebeurtenissen zijn **bewust nep** ("TODO voorbeeldkop A") met dummy-jaartallen. Er zijn geen historische jaartallen verzonnen.

### Testresultaten
- `npm run build` (typecheck van app, worker en tests + vite build): groen. `wrangler deploy --dry-run` bundelt zonder login: 103 KiB.
- `npm test`: **15 bestanden, 85 tests, allemaal groen** (ongeveer 75 s; de fuzz draait parallel).
  - **Heel spel met 6 bots** (vaste seed, versnelde klok; ronde 2 van 20 min draait in seconden):
    - alle 12 acties en Pietenpauzes (28×);
    - Dubbel!, uitpakken, en de worp die automatisch volgt na een pauze;
    - alle 7 jokers, inclusief Schild en Doorschuiven tegen een duel;
    - opdrachten gekregen en gedaan in ronde 1 (stapel) en ronde 2 (kies);
    - alle 4 duelspellen en alle 4 groepsspellen, beide duelbeloningen, en een Omschrijf-gelijkspel dat via Pakjestoren werd beslist;
    - de wekker tijdens een spel: het spel wordt afgemaakt, dan volgt het einde.
    - Dekking wordt met tellers gecontroleerd. De bots sturen op dekking (bijvoorbeeld de wekker pas laten gaan als er een spel loopt), zodat het niet van een gelukkige seed afhangt.
  - **Spellen met 3 en 12 spelers**: lopen foutloos tot het einde.
  - **500 willekeurige spellen** (`test/fuzz/`, 10 × 50): willekeurig 3–12 spelers, instellingen en bot-gedrag, plus spelleider-chaos (ongedaan, stapel, overslaan, gooien voor, spelers erbij/eraf/van plek, instellingen, spelleider overdragen, telefoon weg/terug). Na **elke** stap gecontroleerd:
    - de stapel is ≥ 0 en daalt alleen door worp 1/6 in ronde 1, een opdracht of een correctie;
    - niemand heeft meer dan 2 jokers;
    - na elke tick ligt de volgende deadline in de toekomst (geen alarm-hot-loop);
    - elk spel eindigt.
  - **Lek-controle (differentieel)**: verander alleen een geheim (eindtijd, token, andermans kaarten, woorden, stemmen, schattingen, jaartallen) en controleer dat wat tv en spelers zien byte-voor-byte gelijk blijft. Dat gebeurt binnen de fuzz op steekproefstappen en in gerichte tests.
  - **Gerichte tests** voor elke regel (`test/engine.test.ts`), elk spel (`test/minigames.test.ts`) en de foto's (`test/photos.test.ts`): upload door een andere speler wordt geweigerd; te groot of het verkeerde type wordt geweigerd; de projectie bevat geen fotodata; verwijderen werkt; opruimen wordt getest via `runRetention`, dezelfde functie die het DO-alarm aanroept: 1 ms vóór de deadline blijft de foto staan, op de deadline is alles weg. Verder: het alarm staat na het einde precies op einde + 24 uur.
- **Rooktest tegen de echte Worker + DO** (lokale workerd via `npm run dev`, `node scripts/smoke.mjs <poort>`):
  - kamer maken, tv plus 3 telefoons, spelleider = eerste;
  - foto: andere speler 401, png 415, goed 200; ophalen 200 als `image/jpeg` met een immutable cache;
  - starten, gooien, herladen met token naar dezelfde plek; een fout token geeft `unknownPlayer`;
  - **DO-alarm echt afgegaan**: na 21 s niet gooien zet de server `stalled` (setAlarm → onAlarm → tick → broadcast);
  - de spelleider haalt een foto weg → `GET` geeft 404 (echte SQLite);
  - een verwijderde speler krijgt `unknownPlayer` en gaat terug naar "meedoen".

### Wat nog niet werkt of nog niet gedaan is
- **Alle schermen** (tv en telefoon) zijn nog kale placeholders. Ook QR, geluid, Wake Lock en het monogram/foto-voorbeeld moeten nog gebouwd worden.
- **Volledige inhoud**: 200 woorden, 60 geverifieerde gebeurtenissen met bron, 60 vragen en ≥ 30 opdrachten (aparte taak).
- **Hete Pakje**: niet gebouwd (was "alleen als alles groen is"; bewust niet aan begonnen).
- De DO zelf heeft geen geautomatiseerde test, alleen de handmatige rooktest hierboven. Alle logica die erin zit (reduce, projectie, upload-regels, opruimen) is wel puur getest.
- In de lokale dev-server geeft een foto > 60 kB een 500 in plaats van 413. De Worker antwoordt wel 413 (gezien in de trace); de vite-dev-proxy struikelt over het vroege antwoord. Dit hoort in productie niet te gebeuren; daar is het nog niet getest.
- Een upload zonder `Content-Length` wordt eerst helemaal ingelezen en daarna pas op 60 kB gecontroleerd. Voor een familiespel is dat acceptabel; Cloudflare begrenst de body zelf ook.
- Nog niet geïnstalleerd (pas nodig bij de schermen): `motion`, Base UI, Sonner, NumberFlow, `cva`, de QR-bibliotheek.

### Afwijkingen van CLAUDE.md (en waarom)
- **Niet zelf gecommit of gepusht en niet gedeployed.** CLAUDE.md vraagt een publieke repo en een kaal skelet live op maandag. Mijn opdracht verbood git, deployen, `wrangler login` en accounts aanmaken. De repo is inmiddels door de coördinator aangemaakt, en die commit en pusht na controle. `content/` in de projectroot (de definitieve lijsten van andere agents) heb ik niet aangeraakt. Alles staat klaar: `npm run deploy` (vraagt om een Cloudflare-login) en `npm run deploy:dry` (werkt zonder).
- De oude v1-tekst (`CLAUDE.oud.md` en de v1-CLAUDE.md in de map erboven) is **niet** gevolgd: geen tellingen per speler, geen "Snelste vinger". Leidend is `pakjeskoorts/CLAUDE.md` (v2).
- TypeScript 7 (nieuwste) wordt gebruikt; geen problemen gezien.

### Keuzes bij onduidelijke regels (eenvoudigste lezing die "een gewone beurt = één tik" heel houdt)
1. **Pietenpauze start op de tik van wie aan de beurt is.** De telefoon kan "Pietenpauze!" tonen (`pauseDue` in de state). Na het groepsspel gooit de app **automatisch** voor die speler; diens tik was dus zijn beurt, en er is geen extra tik. Frequentie: na een pauze trekt de server het aantal worpen tot de volgende, in ronde 1 4–7 (gemiddeld 5,5) en in ronde 2 3–4 (gemiddeld 3,5). Er zitten dus altijd minstens 3 worpen tussen, en nooit twee pauzes achter elkaar.
2. **Dubbel!**: dezelfde waarde als de vorige worp, wie die ook gooide. Dat geldt ook voor worpen van de app (na een pauze, of "gooien voor"), over pauzes heen en over de rondegrens heen.
3. **Linkerbuur volgt de opstelling, niet de beurtrichting.** Aan tafel is links de volgende in de volgorde. Voor de tv is links de vorige in de rij, en wie helemaal links zit geeft door aan wie helemaal rechts zit. Omdraaien verandert de linkerbuur dus niet.
4. **Ronde 2 begint niet omgedraaid.** De beurt gaat door met de speler na de laatste worp van ronde 1. Alleen actie 1 ("De volgorde draait om") en de joker Omdraaien draaien de richting om. Zie de open vraag.
5. **De stapel bereikt 0 → meteen "Uitpakken!".** De laatste worp blijft in de state staan, zodat de tv die actiekaart nog kan tonen. De spelleider tikt "verder" voor ronde 2. Correctie +1 tijdens het uitpakken zet je terug in ronde 1.
6. **Jokers die de app zelf uitvoert**:
   - **Nog een keer**: zet een extra beurt in de wachtrij; jij bent direct (weer) aan de beurt.
   - **Omdraaien**: draait de richting om; daarna is de buur van de laatste gewone werper aan de beurt.
   - **Uitdaging**: start een duel. Kan alleen als er geen spel loopt, duels aan staan en de wekker nog niet ging. Met een doelwit begint het duel meteen; zonder doelwit volgt eerst "kies tegenstander".
   - **Schild** en **Doorschuiven**: tegen een **duel** werken ze automatisch, tijdens de duel-intro van 6 s; dat is ook het moment waarop de tv de uitdaging toont. Schild = het duel ketst af. Doorschuiven = het duel gaat naar je linkerbuur, en slaat de uitdager over.
   - Tegen gewone acties (iets afpakken, ruilen) tonen ze alleen de onthulling op de tv. De kamer voert ze uit, net als **Grijp** en **Stiekeme ruil**.
7. **Hand vol (2)**: een nieuwe joker wordt een "aanbieding". De speler kiest welke weg moet (de nieuwe of een oude), dus de hand blijft altijd ≤ 2. Hooguit 2 aanbiedingen staan open; de oudste vervalt. Speel je intussen een joker, dan schuift de aanbieding vanzelf je hand in.
8. **Jokerkans**: alle soorten zijn even waarschijnlijk. Uitdaging is in ronde 2 twee keer zo waarschijnlijk, en komt nooit als duels uit staan.
9. **Duel-tijdslimieten** (zodat een weggevallen telefoon niets laat hangen):
   - geen tegenstander gekozen in 20 s → het lot kiest;
   - geen beloning gekozen in 15 s → het wordt het pakje;
   - tegenstander verdwijnt tijdens het spel → walkover: 3 pepernoten plus automatisch een joker.
10. **Duels uit, of geen duelspel aan**: worp 4 in ronde 2 → de volgende speler slaat over (zoals het origineel).
11. **De wekker gaat** → het lopende spel wordt helemaal afgemaakt: duel inclusief kiezen, beloning en een eventuele Pakjestoren-tiebreak; een Pietenpauze inclusief uitslag. Daarna volgt het eindscherm. Er starten geen nieuwe pauzes of duels meer. Gaat hij tijdens een beurt, dan meteen het eindscherm.
12. **Tijd van ronde 2 wijzigen tijdens ronde 2**: nieuwe eindtijd = start van ronde 2 + nieuwe tijd ± 60 s, maar nooit eerder dan 30–90 s vanaf nu.
13. **Ongedaan maken** zet de spelstand terug naar vlak vóór de laatste worp: stapel, beurt, richting, jokers, opdrachten, pepernoten, Pietenpauze-teller. Wat blijft staan:
    - namen, foto's en aanwezigheid;
    - instellingen, volgorde en spelleider;
    - spelers die erbij kwamen.
    - In ronde 2 blijft de wekker staan; die kun je niet terugdraaien.
    - Er worden maximaal 12 snapshots bewaard.
14. **Opdracht gedaan**: in ronde 1 haalt de app één pakje van de stapel (alleen als die > 0 is). In ronde 2 (of tijdens het uitpakken) toont de tv "pak een pakje van iemand naar keuze". Opdrachten verlopen niet.
15. **Spelers**: minimaal 3 om te starten, maximaal 12. Wie later binnenkomt, komt achteraan in de volgorde; de spelleider kan verschuiven. Zakt het aantal midden in het spel onder 2, dan eindigt het spel.
16. **Spelregels per spel**:
    - **Omschrijf het!**: 10 s om de kaart om te draaien, daarna gaat hij vanzelf. Je kunt afgetikte woorden weer aanzetten (vergissing). Bij gelijkspel beslist Pakjestoren, ook als Pakjestoren uit de rotatie staat.
    - **Tijdlijn**: 4 kaarten *inclusief* de startkaart wint. Duel 60 s, groep 40 s (Pietenpauze 20–40 s). De kop van de getrokken krant is openbaar (die rolt op de tv uit de pers), het jaartal niet. Gelijk → wie zijn laatste goede kaart het eerst plaatste, daarna het lot.
    - **Wie van ons?**: stemmen op jezelf mag. Stemmen blijven anoniem: alleen de telling wordt getoond. Bij een duel: beiden goed of beiden fout → volgende vraag, en na 3 vragen beslist het lot. Niet voorspellen telt als fout.
    - **Pakjestoren**: de telefoon stuurt de x-positie op het moment van tikken en de server rekent uit wat eraf valt. Er is anti-spam van 200 ms en een "bijna perfect"-marge van 1,5. Gelijk → breedste bovenste pakje, daarna wie die hoogte het eerst haalde, daarna het lot.
    - **Pepernotenregen**: 12–45 pepernoten. Gelijk dichtstbij → samen winnen. Niet invullen = verst weg. Het aantal is tijdens de regen af te leiden uit de druppels; dat is onvermijdelijk, want de telefoons moeten ze tekenen. Vóór de regen is het geheim.
17. **Openbaar op tv**: het **aantal** jokers en opdrachten per speler (niet welke). Zie de open vraag.
18. **Spelleider automatisch overdragen** na 30 s offline, naar de eerste die online is.
19. **Foto's**:
    - De versie is een tijdstempel, zodat er na opnieuw uploaden nooit een oude foto uit de cache komt.
    - De foto wordt ook verwijderd bij een verlaten kamer: 24 uur na de laatste menselijke actie. Kloktikken tellen niet. Zo blijven foto's nergens langer liggen dan nodig.
    - Een code wordt pas opnieuw uitgedeeld als het spel klaar is of de kamer ouder is dan 12 uur. Oude foto's worden dan eerst gewist.

### Open vragen voor Jordi
1. **Ronde 2 en de volgorde**: moet ronde 2 meteen in de omgekeerde richting beginnen, of is alleen actie 1 ("De volgorde draait om") bedoeld? Nu: alleen actie 1.
2. **Pietenpauze op de tik**: oké dat de tik van de volgende speler de pauze start en zijn worp daarna automatisch volgt? Alternatief: de pauze start vanzelf een paar seconden na een worp.
3. **Aantal jokers en opdrachten zichtbaar op de tv** (spanning), of helemaal geheim?
4. **Tijdlijn**: telt de startkaart mee voor "4 kaarten"? Nu wel, dus 3 goede plaatsingen nodig.
5. **Spelleider na 30 s offline overdragen**: is 30 s goed? Een telefoon op slot verbreekt vaak de verbinding.
6. Moeten opdrachten als "binnen 2 beurten" verlopen, of mag "gedaan" altijd? Nu: altijd.
7. **Schild en Doorschuiven** werken alleen automatisch tegen een duel; bij andere acties is het een onthulling en regelt de kamer het. Akkoord?
