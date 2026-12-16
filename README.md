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

Overalt: Piletaster/WASD: gå · E/mellemrum: handling · Tab: hvorfor mistanke? · P: pause · 1/2/3: tidshastighed · F9: nyt spil

Ved salgsboden: E sælger kartofler, F sælger svampe (5 gemmes altid til monstrene).

I kælderen: G + klik/træk: markér klippe til udgravning · K + klik/træk: svampegulv · M: vis fugt · Esc: intet værktøj · E ved stigen: op

## Status

- **Trin 1 ✔** Sim-kerne: ur, faser, kartofler, mistanke med årsager, omdømme, gem/indlæs.
- **Trin 2 ✔** Overfladen: 32×32-pixelart, gården med 12 marker, sti til torvet, salgsbod,
  Borgmester Henrik med dagsskema og dialog, der skifter tone med mistanken, seng, nat-mørke.

- **Trin 3 ✔** Underverdenen bag lemmen: markér klippe, imps graver (om dagen giver det mistanke),
  svampekammer der vokser bedst ved vandårer, Imp og Myconid med jobkø, sult, humør og strejke.
  Myconid flytter selv ind, når kammeret er stort og fugtigt nok. Svampe kan sælges, men giver mistanke.

Næste: trin 4 – produktionskæde: svampe → Dybdesøvns-eliksir.
