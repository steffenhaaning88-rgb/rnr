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

- `src/sim/` – ren spillogik, ingen Phaser. Ur, faser, afgrøder, mistanke, gem/indlæs.
- `src/data/` – al balancering i JSON (afgrøder, startværdier, mistanke-tal).
- `src/world/` – kortet over gården og torvet (ét tegn pr. felt).
- `src/scenes/` – Phaser-scener: Boot (indlæsning), Surface (verden) og UI (HUD, dialog).
- `tools/make_art.py` – genererer den midlertidige 32×32-pixelart i `public/assets/`.
- `scripts/simulate.ts` – headless simulation til balancering.
- `tests/` – Vitest-tests af sim-kernen.

## Styring

Piletaster/WASD: gå · E/mellemrum: handling · Tab: hvorfor mistanke? · P: pause · 1/2/3: tidshastighed · F9: nyt spil

## Status

- **Trin 1 ✔** Sim-kerne: ur, faser, kartofler, mistanke med årsager, omdømme, gem/indlæs.
- **Trin 2 ✔** Overfladen: 32×32-pixelart, gården med 12 marker, sti til torvet, salgsbod,
  Borgmester Henrik med dagsskema og dialog, der skifter tone med mistanken, seng, nat-mørke.

Næste: trin 3 – underverdenen bag lemmen: grav i grid'et, ét rum, Imp og Myconid med jobkø.
