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
- `src/scenes/` – Phaser-scener, der kun tegner simulationen og sender klik videre.
- `scripts/simulate.ts` – headless simulation til balancering.
- `tests/` – Vitest-tests af sim-kernen.

## Status: trin 1 (sim-kerne) ✔

Ur med dag/skumring/nat, én afgrøde (kartoffel), mistanke med årsager og tærskler,
omdømme der dæmper mistanke, gem/indlæs i localStorage, debug-skærm.

Næste: trin 2 – overfladen med 32×32-grafik, en spiller der går rundt, og torvet med én NPC.
