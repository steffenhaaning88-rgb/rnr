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
  'T....=...........=...oo.CCCNCCCCCCCCC..T',
  'T.h..=..------...=......ClCCCCCCCCClC..T',
  'T.h..=.h.PPPP....=....,.CCCCCCCCCCCCC..T',
  'T....=...PPPP..K.=......CCCCCCCCCCCCC..T',
  'T.T..=...PPPP.,..=.b....CCCCSSCCCCCCC..T',
  'T....=...........=,.....CCCCCCCCCCCCC..T',
  'T....===================CCCCCCCCCCCCC..T',
  'T....===================CCCCCCCCCOCCC..T',
  'T.T......YYYY..U........CCCCCCCCCCCCC..T',
  'T.....b..YYYY.....sssxs.ClCCCCCCCCClC..T',
  'T..~~~~~......T...sssss.CCCCCCCCCCCCC..T',
  'T..~~~~~.YYYY.....WWqWW................T',
  'T..~~~~~.YYYYb........n.............z..T',
  'T..~~~~~........T...........,.....,..T.T',
  'T........YYYY........,...T.....T.b.....T',
  'T...z....YYYY.......,..b......M........T',
  'T......,..........z........z.......T...T',
  'T......................................T',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
];

export type Interaction =
  | 'plot' | 'sleep' | 'hatch' | 'stall' | 'townhall' | 'well' | 'closed' | 'board' | 'mill' | 'coop' | 'hive' | 'fish' | null;

interface Legend {
  /** Indeks i public/assets/tiles.png (se tiles.txt). */
  tile: number;
  blocked: boolean;
  interact: Interaction;
}

// tiles.txt: 0 grass, 1 flowers, 2 path, 3 soil, 4 tilled, 5 wet, 6 water, 7 tree, 8 roof,
// 9 roof_town, 10 wall, 11 door, 12 cobble, 13 stall, 14 hatch, 15 fence, 16 well, 17 roof_kro,
// 18 roof_apotek, 19 roof_smedje, 20 anvil, 21 sign_goose, 22 window_potions, 23 chimney, 24 stake,
// 25 lamp, 26 bush, 27 barrel, 28 hay, 29 rock
export const LEGEND: Record<string, Legend> = {
  '.': { tile: 0, blocked: false, interact: null },
  ',': { tile: 1, blocked: false, interact: null },
  '=': { tile: 2, blocked: false, interact: null },
  P: { tile: 3, blocked: false, interact: 'plot' },
  Y: { tile: 0, blocked: false, interact: 'plot' }, // jord, der kan købes på rådhuset
  '~': { tile: 6, blocked: true, interact: 'fish' },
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
  l: { tile: 25, blocked: true, interact: null }, // gadelygte
  b: { tile: 26, blocked: true, interact: null },
  o: { tile: 27, blocked: true, interact: null },
  h: { tile: 28, blocked: true, interact: null },
  z: { tile: 29, blocked: true, interact: null },
  N: { tile: 12, blocked: true, interact: 'board' }, // opslagstavle
  M: { tile: 0, blocked: true, interact: 'mill' }, // den gamle mølle
  K: { tile: 0, blocked: true, interact: 'coop' }, // hønsehus (kan bygges)
  U: { tile: 0, blocked: true, interact: 'hive' }, // bistade (kan bygges)
};

export const MAP_W = SURFACE_MAP[0].length;
export const MAP_H = SURFACE_MAP.length;

export function cellAt(tx: number, ty: number): Legend {
  const ch = SURFACE_MAP[ty]?.[tx];
  if (ch === undefined) return { tile: 7, blocked: true, interact: null };
  if (OVERHANG.has(`${tx},${ty}`)) return { ...LEGEND[ch], blocked: false };
  return LEGEND[ch];
}

/** Markernes feltpositioner i læserækkefølge – indeks svarer til state.plots. */
export const PLOT_CELLS: Array<{ tx: number; ty: number }> = SURFACE_MAP.flatMap((row, ty) =>
  [...row].flatMap((ch, tx) => (ch === 'P' || ch === 'Y' ? [{ tx, ty }] : [])),
);

export function plotIndexAt(tx: number, ty: number): number {
  return PLOT_CELLS.findIndex((c) => c.tx === tx && c.ty === ty);
}

// ---------- 2,5D: bygninger og rekvisitter som sprites med højde ----------

/** Tegn, der hører til en bygning (tag, mur, døre, skilte). */
export const BUILDING_CHARS = new Set(['R', 'r', 'g', 'p', 's', 'x', 'W', 'D', 'd', 'q', 'G', 'w']);
const ROOF_CHARS = new Set(['R', 'r', 'g', 'p', 's', 'x']);

/** Rekvisitter, der tegnes som høje sprites (ramme i props.png). Træer veksler mellem løvtræ og gran. */
export function propFrame(ch: string, tx: number, ty: number): number | null {
  switch (ch) {
    case 'T':
      return (tx * 7 + ty * 13) % 5 === 0 ? 1 : 0;
    case 'l':
      return 2;
    case 'O':
      return 3;
    case 'S':
      return 4;
    case 'b':
      return 5;
    case 'o':
      return 6;
    case 'h':
      return 7;
    case 'z':
      return 8;
    case 'n':
      return 9;
    case 'N':
      return 11;
    case 'M':
      return 12;
    case 'K':
      return 13;
    case 'U':
      return 14;
    case '-':
      return 10;
    default:
      return null;
  }
}

/** Jorden under en bygning eller rekvisit. */
export function groundTile(ch: string): number {
  if (ch === 'l' || ch === 'S' || ch === 'O' || ch === 'N') return 12; // brosten
  if (ch === 'n') return 2; // sti
  if (BUILDING_CHARS.has(ch) || propFrame(ch, 0, 0) !== null) return 0; // græs
  return LEGEND[ch].tile;
}

/** Bygningens nederste række (dens "fødder") – bruges til dybdesortering. */
export function buildingBaseRow(tx: number, ty: number): number {
  let y = ty;
  while (y + 1 < MAP_H && BUILDING_CHARS.has(SURFACE_MAP[y + 1][tx])) y++;
  return y;
}

/** Tagets øverste række er et udhæng: man kan gå bag det (og blive skjult af taget). */
export const OVERHANG = new Set<string>();
SURFACE_MAP.forEach((row, ty) =>
  [...row].forEach((ch, tx) => {
    const above = SURFACE_MAP[ty - 1]?.[tx];
    const below = SURFACE_MAP[ty + 1]?.[tx];
    if (ROOF_CHARS.has(ch) && !BUILDING_CHARS.has(above ?? 'T') && ROOF_CHARS.has(below ?? '.')) OVERHANG.add(`${tx},${ty}`);
  }),
);
