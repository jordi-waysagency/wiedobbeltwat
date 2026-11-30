# Wie dobbelt wat? — bouwopdracht (v2, voor eigen gebruik op pakjesavond za 5 december)

**Naam (30 nov, definitief):** de app heet **Wie dobbelt wat?** (technische naam `wiedobbeltwat`: repo, Worker, pakket, domein wiedobbeltwat.nl). Ondertitel: "het dobbelspel voor pakjesavond". **"Pak 'm!"** is geen naam meer maar de kreet in het spel (groot in beeld als iemand steelt of een duel wint). Oude werknamen: Pakjeskoorts, Pak 'm!. De projectmap heet nog `pakjeskoorts`.

Het Sinterklaas-dobbelspel, maar dan als app. De tv is de hub, telefoons zijn de controllers.
De échte cadeaus liggen gewoon op tafel. **De kamer doet het werk, de app brengt de spanning**: de app is dobbelsteen, presentator, wekker en spelleider van de minigames, niet de boekhouder.
Achtergrond en motivatie: `CONCEPT.md`. Bij twijfel geldt deze CLAUDE.md.
**Let op:** `stijlvoorbeeld.html` is afgekeurd ("AI-meuk") en is géén referentie. De visuele stijl ligt open tot Jordi een echte referentie heeft gekozen (zie Design).

## Planning en prioriteit
Start ma 30 nov. Echte test wo 2 dec 's avonds. Za 5 dec na 12:00 geen deploys meer (code freeze).
- **Ma**: spelverloop server-side + bot-test. Kaal skelet live op Cloudflare (Worker + Durable Object + lege pagina): bewijst dat het gratis account werkt en levert het https-adres dat telefoons nodig hebben.
- **Di**: kern op tv en telefoon met **nette, eenvoudige schermen** (lobby, opstelling, beurt, dobbelsteen, actiekaarten, stapel, jokers en opdrachten, Pietenpauze, duel-flow, eindscherm, herstel na herladen). Het tv-beurtscherm gebruikt de stand van `design/tv-beurt/`.
- **Wo overdag**: de vier spellen + Pepernotenregen, dan geluid. **Wo avond**: test. Doel van de test: spelverloop en techniek, niet de look.
- **Do–vr: het showpakket**, vaste omvang: beeldmerk + korte opening, beurtscherm, duel-intro, één titelkaart per minispel dat meegaat, winnaarsscherm. Eerst twee stijlrichtingen van hetzelfde beurtmoment (andere wereld, licht en beeldmerk), Jordi kiest, dan uitbouwen. Daarnaast bugs van de test, en Hete Pakje alleen als er tijd over is.

Volgorde van belang (bij tijdnood valt het onderste af, niet het bovenste):
1. **Moet**: volledig spelverloop, lobby + QR, opstelling, dobbelsteen + 12 actiekaarten, stapelteller, Pietenpauze, Dubbel!, jokers en opdrachten, duels, wekker, eindscherm, spelleider-menu, herstel na herladen. Spellen: **Omschrijf het!**, **Tijdlijn**, **Wie van ons?**, **Pakjestoren**, **Pepernotenregen**.
2. **Zou mooi zijn**: presentator-stem en geluidseffecten, **Hete Pakje**.
3. **Kan later** (niet aan beginnen vóór zaterdag): Gedichtje!, Teken het!, Schimmelrace, Hitster-kaartjes met QR printen en scannen, schudden om te gooien, trillen.
Werkt een spel woensdag niet goed, dan gaat het uit de rotatie. Liever 4 spellen die echt staan dan 8 halve.

## Lat voor kwaliteit (gauntlet)
Een aparte reviewer met frisse context vergelijkt blind en mag afkeuren:
1. **Beeld en gevoel: Apple.** Een door Jordi gekozen, echt Apple-scherm (screenshot op dezelfde viewport), naast ons scherm gelegd met de labels weg. Volg `apple-design` en `emil-design-eng` voor beweging en aanraking.
2. **Flow: Jackbox.** Echte screenshots/video van een Jackbox-spel (tv + telefoon). Van tv aanzetten tot spelen binnen 60 seconden, zonder uitleg.
Afkeurcriteria: iets wat op een AI-template lijkt, een tik zonder directe feedback, tekst die je op 3 meter van de tv niet leest, een moment waarop spelers niet weten wat ze moeten doen, **een tik die de app vraagt terwijl de kamer het zelf kan regelen**.

Meetbare normen naast de blinde vergelijking:
- Van tv aan tot eerste worp < 60 s (stopwatch bij de test).
- Elke tik geeft binnen 100 ms zichtbare respons (vóór het serverantwoord).
- Tekst op tv ≥ 40px bij 1920×1080; contrast minimaal AA (automatisch gecontroleerd).
- Een gewone beurt kost precies één tik (de dobbelsteen).

Rem: **maximaal 2 reviewrondes per scherm**. Wat daarna nog schuurt, gaat als open punt in VOORTGANG.md. Geen ultracode of grote multi-agent-runs; één builder en één critic is genoeg.

## Skills
- De Emil-skills staan al in `.claude/skills/` (en in `~/.claude/skills`). **Niet** als plugin installeren. **Laad ze daadwerkelijk** vóór je een scherm bouwt of beoordeelt: `apple-design` en `emil-design-eng` altijd; `animate`, `choreograph`, `gestures`, `mobile-native` waar het past; `pick-ui-library` bij twijfel over een bibliotheek.
- `gauntlet-loop`: voor de reviewronde, met de rem hierboven.
- `hallmark` **wordt volledig gebruikt** voor de visuele richting (met de gekozen Apple-referentie als eigen richting), inclusief `fonts.md` en `imagery.md`. Het resultaat wordt vastgelegd in `DESIGN.md`; die is daarna leidend.
  - Draai na elk scherm `node .claude/skills/hallmark/scripts/sloplint.mjs <output> --render` en fix elke FAIL.
  - Draai **niet** `install.mjs` of `install-hook.mjs` (die schrijven in `settings.json`).
- Elke visuele stap eindigt met een **aparte criticus met frisse context** die blind vergelijkt met de referentie, op ware grootte (1920×1080 / 390×844) en met de echte lettertypes geladen.

## Stack (keuzes uit pick-ui-library, niet afwijken)
- Vite + React + TypeScript, Tailwind v4, `motion` (springs, layout), Base UI (primitives/drawer), Sonner (meldingen), NumberFlow (stapel, pepernoten), zustand (client-state), clsx/cva.
- Realtime: Cloudflare Worker + Durable Object per kamer met **`partyserver`** (server) en **`partysocket`** (client, automatisch opnieuw verbinden). Server is de enige bron van waarheid en gooit de dobbelsteen en trekt de kaarten (eerlijk, `crypto.getRandomValues`).
- Durable Object **met SQLite-opslag** (`new_sqlite_classes` in de migratie): het gratis plan ondersteunt alleen die variant. Wekker, Pietenpauze-planning en speltimers draaien op DO-alarms, zodat ze hibernation overleven.
- Spellogica als pure functies (`state + actie → nieuwe state`) los van de DO, met injecteerbare random en klok. Zo draait de bot-test zonder netwerk.
- Dobbelsteen en ander 3D-beeld: **open** (echte 3D-rendering zoals three.js/react-three-fiber mag; keuze volgt uit de design-ronde). Beeldmateriaal: open (gelicenseerde assetsets of gegenereerde beelden mogen; licentie moet later verkopen toestaan).
- QR: kleine bibliotheek (`uqr` of `qrcode`). Lettertypes: volgen uit de design-ronde, zelf hosten.
- Deploy: Workers static assets op het nieuwe gratis Cloudflare-account, `not_found_handling: "single-page-application"`. Kies een korte workers.dev-subdomeinnaam.

## Hardware op de avond
- **Tv-hub = laptop met de tv-pagina in Chrome, gecast naar de tv via Chromecast** ("Tabblad casten"). HDMI-kabel klaarleggen als terugvaloptie.
- Casten geeft ± 0,5–2 s vertraging en comprimeert beeld. Daarom: niets in het spel mag afhangen van timing op de tv (alle reactiespellen draaien op de telefoons); animaties op de tv groot en rustig, geen fijne details of snelle flitsen; test de dobbelsteen en `backdrop-filter` via de cast.
- Geluid gaat mee via de cast. Tv-pagina vraagt één tik om geluid aan te zetten.
- Het scherm mag niet slapen: Screen Wake Lock op tv-pagina en telefoons (opnieuw aanvragen na terugkeer naar het tabblad), laptop aan de lader met slaapstand uit; het castende tabblad blijft op de voorgrond.
- Iedereen heeft een eigen telefoon. Telefoons zijn stil (behalve eigen tikgeluid indien gewenst).

## Routes
- `/` → "Nieuw spel" (tv) of "Meedoen" (telefoon, 4-lettercode).
- `/tv/:code` → hub. Toont QR + code groot.
- `/:code` → telefoon.
- Codes: 4 letters zonder verwarrende tekens (geen O, I, L) en zonder bestaande scheldwoorden.

## Spelregels

### Opzet
Spelleider (eerste die aanschuift, overdraagbaar) stelt in op zijn telefoon: aantal pakjes (stepper), tijd ronde 2 (10/20/30 min), duels aan/uit, **opstelling** (aan tafel / voor de tv). 3–12 spelers, iedereen met eigen telefoon.

**Opstelling en volgorde**: de spelleider zet de spelers op volgorde (tikken in volgorde of slepen), met live voorbeeld op de tv, en tikt wie begint (de jongste).
- *Aan tafel*: de tv toont de spelers in een kring. **Links = met de klok mee = de beurtvolgorde.**
- *Voor de tv*: de tv toont een rij van links naar rechts zoals de spelers het scherm zien. Links doorgeven = naar je buurman aan de schermlinkerkant; wie helemaal links zit, geeft door aan wie helemaal rechts zit.
- Bij een doorgeef-actie tonen pijlen op de spelersbalk de richting. Wie naar wie, regelt de kamer zelf.

### Een beurt
1. Wie aan de beurt is, tikt de dobbelsteen op zijn telefoon (de enige tik).
2. De dobbelsteen rolt op de tv en landt op de worp van de server; de actiekaart met dat nummer komt binnen; de presentator leest hem voor.
3. De kamer voert de actie uit. **De app vraagt niets**: geen "aan wie?", geen bevestiging, geen tellingen per speler.
4. De volgende speler tikt zijn dobbelsteen; dat is het teken dat het verder gaat.

**Uitzonderingen waarbij de telefoon wél iets vraagt**: een duel (kies een tegenstander), een joker spelen, en de spellen zelf.

**De app houdt alleen de stapel bij**: in ronde 1 haalt elke worp van 1 of 6 er automatisch één af. Bij 0 begint de tussenstap. Spelleider kan +1/−1 bijstellen.

**Ronde 1 – verdelen** (tot de stapel leeg is):
1. Pak een pakje van de stapel, nog niet uitpakken.
2. Iedereen geeft één pakje door naar links.
3. Pak een pakje naar keuze weg bij iemand anders.
4. Iedereen geeft één pakje door naar rechts.
5. Geef een pakje aan wie de minste heeft.
6. Pak een pakje van de stapel en pak het meteen uit.

**Tussenstap**: iedereen pakt alles uit (tv: "Uitpakken!"). Verder als de spelleider tikt "verder".

**Ronde 2 – de wekker** (verborgen eindtijd: ingestelde tijd ± willekeurig tot 60 s; de eindtijd verlaat de server nooit):
1. De volgorde draait om.
2. Geef een pakje aan een ander.
3. Pak een pakje weg bij iemand anders.
4. **DUEL!** Kies een tegenstander op je telefoon. Spel. (Duels uit → origineel: volgende speler slaat over.)
5. Ruil een pakje met iemand naar keuze.
6. Iedereen geeft alles door naar links.

### Extra spelelementen
- **Pietenpauze**: op een willekeurig moment stopt het spel voor een groepsspel (20–40 s) met iedereen tegelijk. Ronde 1: gemiddeld elke 5–6 beurten; ronde 2: elke 3–4 beurten. Nooit twee keer achter elkaar.
- **Dubbel!**: gooi je hetzelfde getal als de speler vóór jou, dan trek je een joker (bovenop je actie).
- **Jokers (mag-kaarten)**: geheim, alleen zichtbaar op je eigen telefoon ("Alleen jij ziet dit"), maximaal 2 in je hand (bij een derde kies je welke je weggooit). Spelen kan op elk moment met één tik; de tv toont de joker groot met tromgeroffel ("Anna speelt… SCHILD!"). De kamer voert hem uit.
  - **Schild**: een actie tegen jou ketst af.
  - **Doorschuiven**: de actie die jou treft, gaat naar je linkerbuur.
  - **Nog een keer**: gooi meteen opnieuw (de app geeft je direct een extra beurt).
  - **Grijp**: pak nu een pakje van wie je wilt.
  - **Stiekeme ruil**: ruil nu een pakje met wie je wilt.
  - **Omdraaien**: de beurtvolgorde draait om (de app past de volgorde aan).
  - **Uitdaging**: daag iemand uit voor een duel, ook in ronde 1 (alleen als duels aan staan).
- **Opdrachten (moet-kaarten)**: wie laatste wordt in een groepsspel, krijgt een geheime opdracht op zijn telefoon (bijv. "Doe binnen 2 beurten je beste Sint-imitatie", "Verzin een rijmpje over je rechterbuur", "Geef iemand een oprecht compliment"). Uitvoeren → de tafel klapt → de speler tikt "gedaan" → hij mag een pakje van de stapel (ronde 1) of van iemand naar keuze (ronde 2). Minimaal 30 opdrachten, lief en zonder iemand voor gek te zetten.

### Winnen en belonen
- **Duel gewonnen**: winnaar kiest op zijn telefoon: "pak een pakje van de verliezer" of "trek een joker".
- **Groepsspel gewonnen**: een joker. De laatste krijgt een opdracht.
- **Pepernoten**: elke gewonnen game levert pepernoten op (duel 3, groepsspel 2). Alleen voor de eer.
- **Einde**: wekker gaat → het lopende spel wordt afgemaakt → eindscherm: "Tel je pakjes!" (de kamer telt hardop) + de **Spellenkampioen** (meeste pepernoten) met fanfare + de ongeschreven regel: wie veel heeft, deelt een beetje.

### Besluiten op open vragen (Jordi, 30 nov)
1. Ronde 2 begint in de huidige volgorde; alleen worp 1 draait de volgorde om.
2. Een Pietenpauze start op de tik van wie aan de beurt is; diens worp volgt daarna vanzelf (blijft één tik).
3. De tv toont per speler alleen het **aantal** jokers (stipjes bij het icoon), nooit welke.
4. Tijdlijn: de startkaart telt niet mee; winnen = 4 extra goed geplaatste kaarten.
5. Spelleider 30 s offline → het spelleiderschap gaat naar iemand die online is.
6. Opdrachten verlopen stil bij de derde eigen worp van de houder na het krijgen; geen melding, geen straf.
7. Schild en Doorschuiven werken automatisch alleen tegen een duel; bij gewone acties toont de tv ze en regelt de kamer het.

### Spelleider-menu (altijd bereikbaar op de telefoon van de spelleider)
- **Laatste worp ongedaan maken** (server bewaart snapshots).
- **Stapel corrigeren** +1/−1 (nooit onder 0).
- **Beurt overslaan** / **gooien voor X**. Reageert de speler aan de beurt 20 s niet, dan verschijnt die keuze vanzelf.
- **Instellingen** op elk moment: opstelling, volgorde (iemand wisselt van plek, komt erbij of gaat weg), tijd ronde 2 (nieuwe verborgen eindtijd), duels aan/uit, spellen aan/uit.
- **Spelleider overdragen**.

## Spellen
**Merkengrens (hard):** geen naam, logo, kaartontwerp, kleurstelling, decor of andere herkenbare look van Hitster, 30 Seconds, hun tv-programma's of andere bestaande spellen. Wel mag de energie van het genre (muziekquiz-studio, tijdlijn met jaartegels, tikkende zandloper) in een eigen vorm. Zie `DESIGN.md`.
Alle spellen zijn eigen ontwerpen (geen namen, kaarten of vormgeving van bestaande merken), duren 30–60 s en laten de reactie op de telefoon gebeuren, niet op de tv (castvertraging). Spellen komen uit een geschudde stapel: geen herhaling tot alle actieve spellen geweest zijn. D = duel, G = groepsspel (Pietenpauze).

1. **Omschrijf het!** (D): de dueller draait op zijn telefoon een kaart om met 5 woorden, omschrijft ze in 30 s, de tafel raadt hardop, hij tikt af wat geraden is (op eerlijkheid). Dan de tegenstander met 5 andere woorden. Meeste goed wint; gelijk → Pakjestoren beslist. Tv: grote zandloper en 5 vakjes die oplichten per goed woord, nooit de woorden zelf. Woordenlijst: 200 Sinterklaas-, Nederlandse en huiskamerwoorden, makkelijk/medium.
2. **Tijdlijn** (D, G): iedereen begint met 1 open kaart met jaartal in zijn tijdlijn. Je trekt aan de hendel van de **krantenpers** (omlaag vegen op je telefoon); op de tv rolt een krant met een kop uit de pers. Je schuift hem op je telefoon op de juiste plek in je tijdlijn. Goed = de kaart blijft liggen. Eerst 4 kaarten, of na 60 s de meeste, wint; gelijk → wie het snelst plaatste. 60 Nederlandse popcultuur-/nieuwsgebeurtenissen, verspreid over de decennia; elk jaartal verifiëren met een bron vóór opname en de bron in het databestand zetten.
3. **Wie van ons?** (D, G): de tv stelt een vraag over de tafel ("Wie van ons eet stiekem de meeste pepernoten?"); iedereen stemt geheim op zijn telefoon. Duel: de duellers voorspellen wie de meeste stemmen krijgt; goed voorspeld wint (beiden goed of fout → volgende vraag). Groep: wie de winnaar voorspelde, deelt de winst; de laatste wordt willekeurig uit de fout-voorspellers gekozen. 60 vragen, lief en plagerig, nooit kwetsend.
4. **Pakjestoren** (D, G): boven je toren schuift een pakje heen en weer; tik om het te laten vallen; wat uitsteekt valt eraf. Hoogste toren na 30 s wint. Tv: alle torens naast elkaar (gespiegeld van de telefoons, vertraging maakt niet uit).
5. **Pepernotenregen** (G, snel): 3 s lang regent het pepernoten op de tv én op elke telefoon (zelfde aantal, door de server bepaald). Iedereen schat het aantal; dichtstbij wint, verst weg krijgt de opdracht.
6. **Hete Pakje** (D, G; alleen als er tijd is): er tikt een pakje op je telefoon; tik eerst 3 oplichtende pepernoten aan, dan mag je het met een veeg naar een ander gooien. Het tikken versnelt; wie het vasthoudt bij POEF, verliest. De server bepaalt het POEF-moment.

## Schermen
TV: lobby (QR, spelers springen erin), opzet, opstelling, beurt (dobbelsteen, actiekaart, spelersbalk, stapel), joker-onthulling, Pietenpauze-intro, duel-intro, elk spel, uitpak-moment, ronde 2 (beurt, spanningsgeluid van de wekker), eindscherm.
Telefoon: meedoen (naam + selfie, zie hieronder), wachten, **jouw beurt: tik de dobbelsteen**, jokers (Wallet-achtige kaarten), opdracht, tegenstander kiezen, controller per spel, beloning kiezen, spelleider-menu.
Niet-actieve telefoons tonen altijd wat er gebeurt en wie aan de beurt is, nooit een leeg scherm.

### Selfie als avatar
- Bij meedoen vraagt de telefoon om één selfie: `<input type="file" accept="image/*" capture="user">` (opent de voorcamera op iOS en Android, zonder losse cameratoestemming of eigen camera-UI). Overslaan mag altijd; dan krijgt de speler een monogram (rond, grijs verloop, witte initialen, zoals Apple Contacten).
- De telefoon snijdt zelf een vierkant uit het midden, verkleint naar 384×384 en maakt er een JPEG van (kwaliteit 0,8, doel ≤ 40 kB). Eerst een voorbeeld met "Gebruik" en "Opnieuw". Later wijzigen kan via het menu op de telefoon.
- De server bewaart de foto alleen in de Durable Object van de kamer (SQLite) en serveert hem via `/foto/:code/:spelerId` met een versie in de URL. De foto zit nooit in de state-berichten, want die blijven klein.
- Privacy: foto's worden verwijderd 24 uur na het einde van het spel (DO-alarm), nooit gelogd, nooit gecommit. De spelleider kan een foto van iemand weghalen (dan wordt het weer een monogram).
- Overal waar een speler verschijnt (tv-balk, telefoons, eindscherm) staat de foto, rond, met het monogram als terugval.

## Design
**Visuele stijl: OPEN.** Het doel is "alsof Apple het heeft gemaakt", maar dat is een categorie, geen lat. Werkwijze:
1. Gekozen referentie (30 nov): **Apple Music Sing op Apple TV, tvOS 26**, officiële afbeelding: https://www.apple.com/newsroom/videos/2025/autoplay/06/apple-tv-brings-a-beautiful-redesign-and-enhanced-home-entertainment-experience/apple-wwdc25-tvos-26-apple-music-sing-with-iphone-250609/posters/Apple-WWDC25-tvOS-26-Apple-Music-Sing-with-iPhone-250609.jpg.large_2x.jpg — plus Apple's Liquid Glass-regels (HIG, WWDC25). Werk in uitvoering: `design/tv-beurt/`. Referentiebeelden van Apple nooit in de publieke repo zetten.
2. `hallmark` bepaalt met die referentie de richting, letters en beeldmateriaal, en legt dat vast in `DESIGN.md`.
3. Eerst één scherm (de tv-beurt met dobbelsteen), op ware grootte, `sloplint --render` schoon, en een blinde criticus die het naast de referentie legt.
4. Pas als dat scherm wint, volgen de andere schermen.
`stijlvoorbeeld.html` is afgekeurd en mag niet als basis dienen.

Vast staat al:
- **Beweging** (volgens `apple-design`/`emil-design-eng`): directe reactie op indrukken, veren voor alles wat je aanraakt, nooit vanaf `scale(0)`, nooit `transition: all`. `prefers-reduced-motion` → korte overvloeiers.
- Op tv minimaal 40px voor alles wat gelezen moet worden.
- Figuren: Sint, mijter, staf, schoen, stoomboot, schimmel, pakjes en pepernoten. Pieten tonen we niet. Elke actiekaart, joker en elk spel krijgt een eigen beeld.
- **Gooien**: tikken werkt altijd. Schudden is "kan later" (DeviceMotion; op iOS pas na toestemming via een tik en alleen via https).
- **Trillen**: Android via `navigator.vibrate`. iPhone heeft geen Vibration API; de switch-checkbox-truc (iOS 18+) mag als extraatje, nooit als enige feedback. Beeld en geluid dragen de feedback altijd.
- **Geluid en stem**: presentator en effecten (dobbelsteen, fanfare, wekker, tromgeroffel, plop, POEF) via ElevenLabs, vooraf gegenereerd als mp3 met een lokaal script (sleutel uit `.dev.vars`). **Gesproken zinnen bevatten geen namen**; de naam staat groot op de tv. Gratis plan = alleen niet-commercieel, met naamsvermelding ("Stem en geluid: ElevenLabs" op het eindscherm). Bij verkopen later: audio opnieuw genereren met een betaald plan.
- Focus zichtbaar, contrast AA.

## Werkwijze
1. Eerst het spelverloop server-side + een bot-test:
   - een heel spel met 6 bots: alle 12 acties, Pietenpauzes, Dubbel!, alle jokers en opdrachten, alle spellen als duel én groepsspel, wekker tijdens een spel; plus spellen met 3 en 12 spelers;
   - een vaste random-seed en een versnelbare klok, zodat ronde 2 van 20 min in seconden draait;
   - 500 willekeurige spellen met deze invarianten: stapel nooit onder 0 en daalt alleen door worp 1/6 in ronde 1, opdrachten of correctie; nooit meer dan 2 jokers in een hand; de eindtijd lekt nooit naar een client; het spel eindigt altijd;
   - ongedaan maken, overslaan, gooien voor, en midden in het spel een speler toevoegen, verwijderen en van plek laten wisselen.
2. Kaal skelet deployen (zie Planning), daarna tv en telefoon. Na elk scherm: screenshot op 1920×1080 en 390×844, gauntlet-review (max 2 rondes), verbeteren.
3. Echte test op 2 december 's avonds met minimaal 4 telefoons, via de Chromecast op de echte tv, één keer aan tafel en één keer voor de tv. Bugs dezelfde avond fixen.

## Klaar als
- Een heel spel van 6 spelers loopt foutloos in de bot-test én op echte telefoons (iOS Safari + Android Chrome).
- Een gewone beurt kost één tik; nergens vraagt de app iets wat de kamer zelf regelt.
- Herladen of telefoon op slot → terug in het spel op dezelfde plek, met dezelfde jokers. Ook de tv-pagina.
- Een telefoon die wegvalt laat het spel niet hangen.
- Nieuwe spelers snappen het zonder uitleg (getest bij 1 persoon die het spel niet kent).

## Verslaglegging (verplicht, zodat de projectleider in claude.ai meekijkt)
- Werk in een **publieke** GitHub-repo `wiedobbeltwat` (voorheen `pakjeskoorts`, `pak-m`). Commit na elke afgeronde stap en push direct.
- Geheimen (ElevenLabs-sleutel, Cloudflare-tokens) staan alleen in `.dev.vars` / omgevingsvariabelen en zitten in `.gitignore` vóór de eerste commit. Controleer `git status` vóór elke push. Nooit in de repo of in een commitbericht.
- Houd `VOORTGANG.md` bij: per stap de datum, wat er af is, wat er nog niet werkt, welke keuzes je maakte en waarom, en open vragen voor Jordi. Nieuwste bovenaan.
- Zet na elke gauntlet-ronde de screenshots (tv 1920×1080, telefoon 390×844) in `shots/` met een korte uitleg in VOORTGANG.md.
- Wijk je af van deze opdracht, schrijf dan in VOORTGANG.md wat en waarom.
