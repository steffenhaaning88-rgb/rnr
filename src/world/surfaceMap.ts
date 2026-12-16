/**
 * Kortet over gården og Solbakkes torv, ét tegn pr. 32×32-felt.
 * Kan senere erstattes af et kort fra LDtk eller Tiled.
 */
export const SURFACE_MAP = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'T......................................T',
  'T..RRRRRR......gggggg......rrrrrrrpppppT',
  'T..RRRRRR....T.gggggg...T..rrrrrrrpppppT',
  'T..WWDWWW.H....WWqWGW......WWWdWWWWwqWWT',
  'T....=...........=......CCCCCCCCCCCCC..T',
  'T....=..------...=......CCCCCCCCCCCCC..T',
  'T....=...PPPP....=....,.CCCCCCCCCCCCC..T',
  'T....=...PPPP....=......CCCCCCCCCCCCC..T',
  'T.T..=...PPPP.,..=......CCCCSSCCCCCCC..T',
  'T....=...........=,.....CCCCCCCCCCCCC..T',
  'T....===================CCCCCCCCCCCCC..T',
  'T....===================CCCCCCCCCOCCC..T',
  'T.T.....................CCCCCCCCCCCCC..T',
  'T........T,.......sssxs.CCCCCCCCCCCCC..T',
  'T..~~~~~......T...sssss.CCCCCCCCCCCCC..T',
  'T..~~~~~..........WWqWW................T',
  'T..~~~~~....,.........n................T',
  'T..~~~~~........T...........,.....,..T.T',
  'T....................,...T.....T.......T',
  'T..........T........,..................T',
  'T......,...........................T...T',
  'T......................................T',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
];

export type Interaction = 'plot' | 'sleep' | 'hatch' | 'stall' | 'townhall' | 'well' | 'closed' | null;

interface Legend {
  /** Indeks i public/assets/tiles.png (se tiles.txt). */
  tile: number;
  blocked: boolean;
  interact: Interaction;
}

// tiles.txt: 0 grass, 1 flowers, 2 path, 3 soil, 4 tilled, 5 wet, 6 water, 7 tree, 8 roof,
// 9 roof_town, 10 wall, 11 door, 12 cobble, 13 stall, 14 hatch, 15 fence, 16 well, 17 roof_kro,
// 18 roof_apotek, 19 roof_smedje, 20 anvil, 21 sign_goose, 22 window_potions
export const LEGEND: Record<string, Legend> = {
  '.': { tile: 0, blocked: false, interact: null },
  ',': { tile: 1, blocked: false, interact: null },
  '=': { tile: 2, blocked: false, interact: null },
  P: { tile: 3, blocked: false, interact: 'plot' },
  '~': { tile: 6, blocked: true, interact: null },
  T: { tile: 7, blocked: true, interact: null },
  R: { tile: 8, blocked: true, interact: null },
  r: { tile: 9, blocked: true, interact: null },
  W: { tile: 10, blocked: true, interact: null },
  D: { tile: 11, blocked: true, interact: 'sleep' },
  d: { tile: 11, blocked: true, interact: 'townhall' },
  C: { tile: 12, blocked: false, interact: null },
  S: { tile: 13, blocked: true, interact: 'stall' },
  H: { tile: 14, blocked: false, interact: 'hatch' },
  '-': { tile: 15, blocked: true, interact: null },
  O: { tile: 16, blocked: true, interact: 'well' },
  g: { tile: 17, blocked: true, interact: null },
  p: { tile: 18, blocked: true, interact: null },
  s: { tile: 19, blocked: true, interact: null },
  n: { tile: 20, blocked: true, interact: null },
  G: { tile: 21, blocked: true, interact: null },
  w: { tile: 22, blocked: true, interact: null },
  q: { tile: 11, blocked: true, interact: 'closed' },
  x: { tile: 23, blocked: true, interact: null },
};

export const MAP_W = SURFACE_MAP[0].length;
export const MAP_H = SURFACE_MAP.length;

export function cellAt(tx: number, ty: number): Legend {
  const ch = SURFACE_MAP[ty]?.[tx];
  return ch === undefined ? { tile: 7, blocked: true, interact: null } : LEGEND[ch];
}

/** Markernes feltpositioner i læserækkefølge – indeks svarer til state.plots. */
export const PLOT_CELLS: Array<{ tx: number; ty: number }> = SURFACE_MAP.flatMap((row, ty) =>
  [...row].flatMap((ch, tx) => (ch === 'P' ? [{ tx, ty }] : [])),
);

export function plotIndexAt(tx: number, ty: number): number {
  return PLOT_CELLS.findIndex((c) => c.tx === tx && c.ty === ty);
}
