# Roots & Ruin (rnr)

Cozy farming × dungeon management × tower defense. Browserspil for voksne.
Phaser 4 + TypeScript + Vite, 32×32 pixelart, udgives på GitHub Pages.

## Kom i gang

```bash
npm install
npm run dev      # spillet i browseren
npm test         # tester sim-kernen
npm run sim      # 30 dage uden grafik: npm run sim -- <dage> <seed> <flittig|doven>
npm run build    # bygger til dist/
```

## Opbygning

- `src/sim/` – ren spillogik, ingen Phaser. Ur, faser, afgrøder, mistanke, gem/indlæs og underverdenen (`underworld.ts`: grid, fugt, jobkø, monstre).
- `src/data/` – al balancering i JSON (afgrøder, startværdier, mistanke-tal).
- `src/world/` – kortet over gården og torvet (ét tegn pr. felt).
- `src/scenes/` – Phaser-scener: Boot (indlæsning), Surface (overfladen), Underworld (kælderen) og UI (HUD, dialog, driver tiden).
- `tools/make_art.py` – genererer den midlertidige 32×32-pixelart i `public/assets/`.
- `scripts/simulate.ts` – headless simulation til balancering.
- `tests/` – Vitest-tests af sim-kernen.

## Styring

**Overalt:** WASD/piletaster: gå · E/mellemrum: handling · Tab: oversigt (lager, monstre, mistanke, mål) · P: pause · 1/2/3: tidshastighed · H: hjælp · N: lyd

Menuer vælges med piletaster + E, tal 1–9, mus eller touch. Esc lukker.

**På overfladen:** Q: skift frø (efter årstid). E ved en person åbner en menu: snak, gaver og personens særlige muligheder.
Salgsboden, rådhuset (jord, donation, hønsehus, bistade), opslagstavlen (bestillinger), dammen (fiskeri) og den gamle mølle (falske spor).

**I kælderen:** G: grav · K: svampekammer · B: destillerkolbe · J: fangecelle · T/V/U/F: spore-mine, slyngplante, honninggulv, faldlem ·
X: fjern · M: fugt. E ved hjertet: imps, dvale, hemmelig velgørenhed, flyt hjertet. E ved et monster: ros det.
Uden værktøj: klik et monster op og sæt det ned et andet sted.

## Opbygning

- `src/sim/` – ren spillogik, ingen Phaser. Ur, faser, afgrøder, mistanke, gem/indlæs og underverdenen (`underworld.ts`: grid, fugt, jobkø, monstre).
- `src/data/` – al balancering i JSON (afgrøder, startværdier, mistanke-tal).
- `src/world/` – kortet over gården og torvet (ét tegn pr. felt).
- `src/scenes/` – Phaser-scener: Boot (indlæsning), Surface (overfladen), Underworld (kælderen) og UI (HUD, dialog, driver tiden).
- `tools/make_art.py` – genererer den midlertidige 32×32-pixelart i `public/assets/`.
- `scripts/simulate.ts` – headless simulation til balancering.
- `tests/` – Vitest-tests af sim-kernen.

## Styring

**Overalt:** WASD/piletaster: gå · E/mellemrum: handling · Tab: oversigt (lager, monstre, mistanke, mål) · P: pause · 1/2/3: tidshastighed · F9: nyt spil

**På overfladen:** Q: skift frø (kartoffel/græskar) · F ved Henrik: giv et græskar · F ved Astrid: køb et falsk rygte · F ved Lille Ida: giv slik, så hun går hjem.
Pas på at gå ned i lemmen, mens Lille Ida (om dagen) eller Kaptajn Vagn (om natten, ved mistanke over 25) ser dig.
Salgsboden tager kartofler, græskar og svampe. Apotekeren Freja køber eliksirer og søvnsvampe, smeden Torben køber krystaller og heltevåben – bare tal med dem.

**I kælderen:** G: grav · K: svampekammer · B: destillerkolbe (klik igen for at skifte opskrift) · T: spore-mine · V: slyngplante · X: fjern · M: vis fugt.
E ved hjertet: lok en ny imp op · E ved en kolbe: skift opskrift · E ved et monster: ros det · E ved stigen: op.

H viser en hjælpeskærm med alle taster. N slår lyden fra/til.

## Opbygning

- `src/sim/` – ren spillogik, ingen Phaser:
  - `game.ts` – spiltilstand, landbrug, handel, NPC'er, gem/indlæs
  - `underworld.ts` – grid, fugt, jobkø, monstre (sult, humør, løn, kamp), destillerkolber, fælder
  - `raids.ts` – varslede angreb, helte-AI, Catch & Release
  - `items.ts`, `clock.ts`, `suspicion.ts`, `rng.ts`, `events.ts`
- `src/data/` – al balancering i JSON (afgrøder, varer, opskrifter, monstre, helte, fælder, NPC'er, tal).
- `src/world/` – kortet over gården og Solbakke (ét tegn pr. felt).
- `src/scenes/` – Phaser-scener: Boot, Surface, Underworld og UI (HUD, dialog, driver tiden).
- `tools/make_art.py` – genererer den midlertidige 32×32-pixelart i `public/assets/`.
- `scripts/simulate.ts` – headless simulation til balancering.

## Status

- **Trin 1 ✔** Sim-kerne: ur, faser, mistanke med årsager, omdømme, gem/indlæs.
- **Trin 2 ✔** Overfladen: gården, torvet, Borgmester Henrik, dag/nat.
- **Trin 3 ✔** Underverdenen: udgravning, svampekammer, fugt, Imp og Myconid med jobkø, sult og humør.
- **Trin 4 ✔** Produktion: krystalårer, søvnsvampe (muterer nær Myconid), destillerkolber med opskrifter
  (Dybdesøvns-eliksir i sølv/guld/obsidian, svampekompost), kompost gøder markerne, græskar, løn til monstrene,
  rekruttering af imps, Apotekeren Freja og Smeden Torben.
- **Trin 5 ✔** Angreb: Kroejer Astrid fortæller rygter, helte (kriger og tyv) kommer kl. 23, spore-miner og
  slyngplanter, monstre kæmper og binder sovende helte, Catch & Release ved daggry, morgenrapport.
- **Polering ✔** Titelskærm og intro, mål-system (14 mål med belønninger), to slutninger (Skyggernes Herre og
  Brobyggeren), mistankens konsekvenser (dyrere frø, Kaptajn Vagns inspektion, paladiner, spil slut),
  jordkøb på rådhuset, Golem (graver hurtigt, spiser krystaller), ros til monstre, lyd (Web Audio),
  lys om natten, vægge med dybde, partikler, rekvisitter og hjælpeskærm.
- **Ekstra ✔** Lille Ida og Kaptajn Vagn holder øje med lemmen. Den onde hånd: uden værktøj kan du løfte et monster
  og sætte det ned et andet sted i kælderen.
- **Natten til 17/12 ✔** 2,5D-grafik: klipper i kælderen er blokke med højde og kanter, bygninger, træer, lygter og
  rekvisitter er høje sprites med dybdesortering, så man kan gå bag tage og trækroner (de bliver gennemsigtige).
  Mørk kælder med lys fra lanterne, hjerte, kolber, krystaller og heltenes fakler. Græsvariation og bløde kanter,
  konturer om figurerne. Monstre og helte går også skråt. Touch-styring (joystick og knapper) på telefon/tablet –
  kan testes på computeren med `?touch` i adressen. Økonomi: ugentlig skat, lavere priser og højere løn.
  Vejr (regn vander markerne) og høstfest hver 14. dag.
- **17/12: Mere dybde ✔**
  - *Landsbyen:* venskab i hjerter (0–10) med fordele ved 3, 6 og 10 for hver person, gaver med personlig smag,
    opslagstavle med bestillinger, Henrik fortæller, hvordan byen har det.
  - *Mistanken ned:* donation, dvale, hemmelig velgørenhed (monstrene reparerer broen om natten), falske spor ved
    den gamle mølle, bestikkelse af Kaptajn Vagn (6 hjerter), yndlingsgaver til Henrik og Vagn.
  - *Gården:* årstider (forår, sommer, efterår, vinter med sne), kløver, ild-peber, blodroer og månerødder,
    36 marker, vandingsanlæg, hønsehus, bistade, fiskeri – og en gammel nøgle i dammen.
  - *Salg:* menu med vare og mængde – sælg alle, halvdelen, én eller behold en reserve.
  - *Kælderen:* 48×32 felter, Slægtens Løndom (forseglet hvælving med skattekiste og en gargoyle), helvedeshund
    (spiser æg, jager tyve), imp-våben (fra Torben eller kolben), fangecelle med løsepenge, honninggulv og faldlem,
    flyt hjertet.
  - *Musik:* genereret dag-, nat-, kælder- og angrebsmusik.

- **18/12: Et længere spil (3 år) ✔**
  - *Hændelser:* næsten hver morgen sker der noget med et valg – vandrende købmand, svampesyge, Lille Ida faret
    vild i kælderen, haglvejr, forelskede imps, en bard, en fortabt eventyrer, ulve, skatterevision, hedebølge m.m.
  - *Navngivne helte:* helte, der slipper væk, vender tilbage med titler ("den Hævngerrige", "den Arrede") og
    bliver stærkere. Heltelauget vokser, når helte forsvinder, og grupperne bliver større i år 2 og 3.
  - *Inkvisitoren:* Broder Malthe kommer i år 2, holder forhør hver onsdag og ser dig, hvis du går ned i lemmen.
    Holder du mistanken under 15 i en uge, rejser han – men han vender tilbage i år 3 med paladiner.
  - *Dybere etager:* fodr hjertet med guld (niveau 2 og 3) – flere imps og adgang til Glødehulerne (lava, jernmalm,
    glødepeber, salamander, vampyrens krypt) og Krystalgrotterne (ædelstensgeoder, fugt, Ur-porten). Monstre kan
    kaldes mellem etagerne ved hjertet og hjertesplinterne. Nye opskrifter: smedje (imp-våben af jern) og ildbryg.
  - *Byen udvikler sig:* byggeprojekter på rådhuset (stenbro med markedsdag om lørdagen, skole, værelser på kroen),
    drivhus, lade og skjult kælderindgang på gården, og personlige historier ved 3, 6 og 9 hjerter for hver person.
  - *År og finale:* årsopgørelse ved hvert årsskifte (56 dage). I år 3 vågner Ur-porten: vælg Skyggernes Herre,
    Brobyggeren eller Det stille liv. De to første kalder korstoget frem – stop Broder Malthe for at vinde.
    Bagefter kan du spille videre eller starte **næste generation** med en arv fra den gamle gård.
- **Flere svampevenner ✔** – op til 3 Myconider pr. etage (kælderen og Krystalgrotterne). Nr. 1, 2 og 3 kræver
  6, 14 og 24 svampefelter. De kommer selv ved midnat, eller du kan plante en sporeknop ved hjertet
  (150 guld + 5 svampe). Deres virkning lægger sig ikke oven i hinanden, så de spreder sig ud og passer hver sit kammer.
- **Hjælp i spillet ✔** – E ved et monster: "Hvordan har du det?" forklarer, hvorfor det strejker, sulter eller
  er sur (tomt lager, manglende løn, for tørt/varmt, kan ikke nå hjertet …) og hvad du kan gøre. H åbner en
  håndbog om monstre, mistanke, svampe og eliksirer, helte, hjertet og etagerne, gården og byen.
- **Hurtig transport ✔** – R i kælderen (eller "Op"-knappen på touch) går direkte op til gården fra hvor som helst,
  også fra de dybe etager. Når du kommer ned igen, bringer R ved stigen dig tilbage til det sted, du var.
