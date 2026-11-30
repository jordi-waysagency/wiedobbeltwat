# Design: Wie dobbelt wat?

Werkdocument voor de visuele richting. Dit is nog geen vergrendeld systeem: de wereld (beeldmerk, podium, motief) ligt open. Wat Jordi al heeft goed- of afgekeurd staat hieronder en geldt voor elke volgende versie. Snapshots van eerdere versies staan in `design/tv-beurt-v*`.

## Lat
- Niveau: een grafisch pakket dat een Nederlandse omroep (Talpa/SBS6) zou kunnen uitzenden, met de afwerking van Apple (Liquid Glass, CarPlay, het macOS-Dock).
- Energie van een muziekquiz-studio (neon, verzadigde kleurtegels, lichtbundels), maar **nooit** de look, naam, kaarten, logo of het decor van Hitster, 30 Seconds of een bestaand tv-programma.

## Gekozen richting (30 nov)
- **Richting A "Zes ogen"** (`design/richting-a/`): de zes ogen van een dobbelsteen zijn gekleurde lampjes en vormen samen het vraagteken van het beeldmerk. Nachtblauwe studio, ledwand van stippen, zwarte gelakte steen met oplichtende ogen. Letters: Archivo (extra breed, alleen beeldmerk) en Figtree (OFL). Jordi: "het leukste", maar beweging, belichting en schaduwen klopten nog niet. Richting B ("De uitslag") is afgevallen.
- **Maten: Apple-verhoudingen, geen posterformaat** ("waarom is alles zo enorm groot en lomp?"). Tv (1920×1080) volgens tvOS: lopende tekst ±29–32 px, kopjes 38–48 px, hooguit één regel per scherm rond 76 px; alleen het getal waar het om draait (worp, stapel) mag groot. Telefoon volgens iOS: grote titel 34 px, tekst 17 px, knop 50 px hoog. De startpagina is een laptoppagina en krijgt gewone schermmaten. Dit vervangt de eerdere regel "tekst ≥ 56 px".

## Ja (goedgekeurd)
- Diepe gradiënten met een warme lichtbundel achter de dobbelsteen.
- Liquid Glass voor de informatielaag (plaat, meter, spelersbalk, naamlabel).
- Kleur van het toneel per actie, die overvloeit op het moment dat de steen landt (± 0,3 s).
- Echte 3D-dobbelsteen (three.js).
- Het worpgetal in een wit vierkantje, als een mini-dobbelsteen.
- Een dunne lijn boven "… is hierna" voor de hiërarchie.
- Selfies als avatar, rond, met een grijs monogram (zoals Contacten) als terugval.
- Korte teksten ("Naar rechts", "Pak er één") en vaste maten: niets verspringt bij een nieuwe worp.
- Icoon van de actie klein rechtsboven in de plaat, op één lijn met "… gooide".
- Stapel als ronde meter zoals in CarPlay, alleen het getal.
- Spelers onderin het midden in een Liquid Glass-balk zoals de iOS 26-dockbalk: afgeronde rechthoek, iriserende warme rand (roze, goud, wit; geen cyaan), lichtvlek linksboven, echte breking aan de rand (Chromium).
- Spelericonen als app-iconen: afgerond vierkant (superellips waar het kan), 72 px, selfie of grijs monogram; binnenrand 24 px, tussenruimte 16 px; balkhoek = icoonhoek + binnenrand.
- Wie aan de beurt is: stip onder het icoon + glazen naamlabel erboven. Geen ring, niet vergroten.

## Nee (afgekeurd)
- Een vlak kleurveld zonder glas (Sing-letterlijk): "de Apple-look is weg".
- Een icoontegel midden in een kaart, kaart-met-tegel-titel-lijn-voettekst als geheel.
- Gekleurde vierkantjes met een letter als spelers ("cheap").
- Dock-vergroting met opgetilde buren.
- Een ring rond het actieve icoon (volgt de icoonvorm niet).
- Ronde monogrammen in een pilvormige balk.
- Te grote iconen met te weinig ruimte tot de balkrand.
- Superellips-hoeken (`corner-shape`) op glas: breekt de vervaging in Chrome.
- Bordspel-karton/knipwerk-stijl en de eerste "Apple"-poging (`stijlvoorbeeld.html`).
- "Ronde 1" + "23 op de stapel" als tekst: te druk.

## Nog open
- De wereld: beeldmerk "Wie dobbelt wat?", podium/decor, terugkerend motief, overgangen.
- Het showpakket: opening, titelkaart per minispel, duel-intro, winnaarsscherm.
- Eigen wereld per minispel (tijdlijn, omschrijven, …) binnen één show.
- Kwaliteit van de worp (natuurkunde, materiaal, bewegingsonscherpte).
