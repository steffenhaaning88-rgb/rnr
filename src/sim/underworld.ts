import monstersData from '../data/monsters.json';
import balance from '../data/balance.json';
import { RECIPES, TRAPS } from './items';
import { Rng } from './rng';

/**
 * Underverdenen: et grid af celler, monstre med en jobkø, sult, humør og løn,
 * værksteder (destillerkolber) og fælder. Ren logik – kender intet til Phaser.
 * Tikker én gang pr. spilminut.
 *
 * Celler:  B grundfjeld · # klippe · c krystalåre · . gulv · f svampegulv · H dungeon-hjerte
 *          L stige · ~ vandåre · k destillerkolbe
 */
export const UW_W = 48;
export const UW_H = 32;
/** Kortets størrelse før udvidelsen – bruges til at opgradere gamle gemte spil. */
const OLD_W = 36;
const OLD_H = 24;

/**
 * Ekstra celler: V hvælvingsmur (kan ikke graves) · Ø låst dør · X skattekiste · g sovende statue · j fangecelle
 */
export type Cell = 'B' | '#' | 'c' | '.' | 'f' | 'H' | 'L' | '~' | 'k' | 'V' | 'Ø' | 'X' | 'g' | 'j' | 'l' | 'o' | 'e' | 'D' | 'v' | 'P';

/**
 * Dybere etager: l lava · o jernmalm · e ædelstensgeode · D trappe ned · v sarkofag (vampyrens krypt) · P Ur-porten
 * På dybere etager er H en hjertesplint (spisested og lager) og L trappen op.
 */
export const DIGGABLE = new Set(['#', 'c', 'o', 'e']);
export const FLOOR_NAMES = ['Kælderen', 'Glødehulerne', 'Krystalgrotterne'];

export interface MonsterDef {
  id: string;
  name: string;
  minutesPerCell: number;
  jobs: Array<'harvest' | 'dig' | 'tend' | 'craft' | 'guard'>;
  diet: string;
  hungerPerHour: number;
  eatAt: number;
  wage: number;
  digMinutes?: number;
  harvestMinutes?: number;
  tendMinutes?: number;
  hp: number;
  damagePerMinute: number;
  fightsBelowMood?: number;
  weaponDamage?: number;
  thiefBonus?: number;
  guano?: number;
  spores?: { radius: number; sleepMinutes: number; cooldown: number };
  aura?: { growth: number; radius: number; mutation: number };
  prefers?: { humidity: [number, number] };
  attractedBy?: {
    fungusCells?: number; minHumidity?: number; dugCells?: number; stock?: Record<string, number>; depths?: number[];
    /** Højst så mange pr. etage. */
    max?: number;
    /** Svampefelter, der kræves for nr. 1, 2, 3 … (erstatter fungusCells). */
    fungusSteps?: number[];
  };
  /** Arbejder og kæmper kun om natten. */
  nocturnal?: boolean;
  names: string[];
}

export const MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  (monstersData as unknown as MonsterDef[]).map((m) => [m.id, m]),
);

export type TaskType = 'dig' | 'harvest' | 'tend' | 'eat' | 'wander' | 'craft' | 'fight' | 'bind';

export interface Task {
  type: TaskType;
  /** Cellen (eller helte-uid ved fight/bind), opgaven handler om. */
  target: number;
  /** 'go' = på vej · 'work' = arbejder · 'return' = bærer varer hjem til hjertet */
  stage: 'go' | 'work' | 'return';
  timeLeft: number;
}

export interface Monster {
  uid: number;
  kind: string;
  name: string;
  cell: number;
  from: number;
  /** Fremdrift 0–1 mod næste celle på stien – bruges til glidende tegning. */
  step: number;
  path: number[];
  task: Task | null;
  hunger: number;
  mood: number;
  striking: boolean;
  hp: number;
  /** Slået bevidstløs under et angreb – kommer sig ved daggry. */
  ko: boolean;
  sporeCooldown: number;
  /** Dagen, spilleren sidst roste monstret. */
  praisedDay?: number;
  /** Har et imp-våben (mere skade, graver hurtigere). */
  weapon?: boolean;
  /** Kom sig efter at være slået bevidstløs i nat. */
  recovered?: boolean;
}

export interface Bench {
  cell: number;
  recipe: string | null;
  /** Minutter tilbage af den igangværende portion (0 = ingen i gang). */
  progress: number;
  /** Er råvarerne til den igangværende portion allerede betalt? */
  paid: boolean;
}

export interface Trap {
  cell: number;
  type: 'spore' | 'vine' | 'honey' | 'pit';
}

export interface Prisoner {
  uid: number;
  name: string;
  kind: string;
  cell: number;
  sinceDay: number;
}

export interface Hero {
  uid: number;
  kind: string;
  name: string;
  cell: number;
  from: number;
  step: number;
  path: number[];
  hp: number;
  maxHp: number;
  asleep: number;
  rooted: number;
  /** Bundet af imps, mens han sov – sættes ud i skoven ved daggry. */
  bound: boolean;
  beaten: boolean;
  escaped: boolean;
  fleeing: boolean;
  loot: Record<string, number>;
  goldTaken: number;
  /** Minutter tilbage, hvor helten går langsomt (honninggulv). */
  slowed?: number;
  /** Gammel fjende, der er vendt tilbage (0 = ny). */
  level?: number;
}

export interface UnderworldState {
  cells: string;
  marks: number[];
  mushrooms: Record<number, number>;
  /** Svampe, der er muteret til søvnsvampe (sat når de modner nær en Myconid). */
  mutant: Record<number, boolean>;
  monsters: Monster[];
  benches: Bench[];
  traps: Trap[];
  heroes: Hero[];
  nextUid: number;
  /** Kælderen er i dvale til og med dagen før denne. */
  dormantUntil?: number;
  prisoners?: Prisoner[];
  vaultOpened?: boolean;
  /** Etage: 1 = kælderen, 2 = Glødehulerne, 3 = Krystalgrotterne. */
  depth?: number;
  /** Fik monstrene ikke løn ved sidste lønningsdag? */
  unpaid?: boolean;
}

export interface UwContext {
  rng: Rng;
  isDay: () => boolean;
  hour: () => number;
  inv: () => Record<string, number>;
  gold: () => number;
  changeGold: (n: number) => void;
  log: (text: string) => void;
  suspicion: (amount: number, reason: string) => void;
  stat: (name: string, n?: number) => void;
  /** Er kælderen i dvale (ingen arbejde, kun spisning)? */
  dormant: () => boolean;
}

export const idx = (x: number, y: number) => y * UW_W + x;
export const xy = (i: number) => ({ x: i % UW_W, y: Math.floor(i / UW_W) });
export const dist = (a: number, b: number) => {
  const p = xy(a), q = xy(b);
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
};

const WALKABLE = new Set(['.', 'f', 'L', 'D']);

export function newUnderworld(rng: Rng): UnderworldState {
  const g: string[] = [];
  for (let y = 0; y < UW_H; y++)
    for (let x = 0; x < UW_W; x++) g.push(x === 0 || y === 0 || x === UW_W - 1 || y === UW_H - 1 ? 'B' : '#');
  const set = (x: number, y: number, c: Cell) => (g[idx(x, y)] = c);
  for (let y = 2; y <= 5; y++) for (let x = 2; x <= 7; x++) set(x, y, '.');
  set(3, 2, 'L');
  set(6, 3, 'H');
  // Vandårer giver fugt – her trives svampene.
  for (const [x, y] of [[13, 9], [14, 9], [14, 10], [15, 10], [15, 11], [24, 5], [25, 5], [25, 6], [9, 17], [10, 17], [10, 18], [28, 16], [29, 16]])
    set(x, y, '~');
  // Krystalårer – tørre steder, gode til destillation.
  for (const [x, y] of [[9, 2], [10, 2], [10, 3], [5, 9], [6, 9], [5, 10], [20, 3], [21, 3], [20, 13], [21, 13], [21, 14], [31, 10], [32, 10], [32, 11], [17, 20], [18, 20], [3, 15], [26, 20]])
    set(x, y, 'c');
  addDepths(set);
  const uw: UnderworldState = {
    cells: g.join(''), marks: [], mushrooms: {}, mutant: {}, monsters: [], benches: [], traps: [], heroes: [], nextUid: 1,
  };
  for (let i = 0; i < balance.underworld.startImps; i++) spawn(uw, 'imp', rng);
  return uw;
}

/** Det udvidede område: flere årer og Slægtens Løndom – en forseglet hvælving i det sydøstlige hjørne. */
function addDepths(set: (x: number, y: number, c: Cell) => void): void {
  for (const [x, y] of [[40, 6], [41, 6], [41, 7], [34, 26], [35, 26], [20, 27], [21, 27], [21, 28], [44, 14], [45, 14]])
    set(x, y, '~');
  for (const [x, y] of [[38, 3], [39, 3], [30, 18], [31, 18], [12, 26], [13, 26], [12, 27], [44, 10], [27, 29], [6, 28], [7, 28]])
    set(x, y, 'c');
  // Hvælvingen: mure, en låst dør mod vest, en skattekiste og en sovende statue.
  const [x0, y0, x1, y1] = [38, 21, 46, 30];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) set(x, y, x === x0 || x === x1 || y === y0 || y === y1 ? 'V' : '.');
  set(x0, 25, 'Ø');
  set(44, 23, 'X');
  set(43, 28, 'g');
  set(45, 22, 'c');
  set(39, 29, 'c');
  // Trappen ned til Glødehulerne – forseglet, indtil hjertet er stærkt nok. En lille niche omkring den.
  for (const [x, y] of [[23, 29], [24, 29], [25, 29], [23, 30], [25, 30]]) set(x, y, '.');
  set(24, 30, 'D');
}

/** En dybere etage. Samme størrelse som kælderen; trappen op står samme sted som stigen. */
export function newFloor(depth: number, rng: Rng): UnderworldState {
  const g: string[] = [];
  for (let y = 0; y < UW_H; y++)
    for (let x = 0; x < UW_W; x++) g.push(x === 0 || y === 0 || x === UW_W - 1 || y === UW_H - 1 ? 'B' : '#');
  const set = (x: number, y: number, c: Cell) => (g[idx(x, y)] = c);
  for (let y = 2; y <= 5; y++) for (let x = 2; x <= 7; x++) set(x, y, '.');
  set(3, 2, 'L');
  set(6, 3, 'H');
  const r = () => rng.next();
  const scatter = (c: Cell, n: number, x0 = 9, y0 = 2) => {
    for (let k = 0; k < n; k++) {
      const x = x0 + Math.floor(r() * (UW_W - x0 - 2)), y = y0 + Math.floor(r() * (UW_H - y0 - 2));
      if (g[idx(x, y)] === '#') set(x, y, c);
    }
  };
  if (depth === 2) {
    // Lavafloder, der slynger sig gennem klippen.
    for (const [sx, sy, len] of [[12, 7, 22], [30, 3, 16], [8, 20, 30], [38, 14, 12]]) {
      let x = sx, y = sy;
      for (let k = 0; k < len; k++) {
        set(x, y, 'l');
        if (r() < 0.6) x = Math.min(UW_W - 3, x + 1);
        else y = Math.max(2, Math.min(UW_H - 3, y + (r() < 0.5 ? -1 : 1)));
      }
    }
    scatter('o', 46);
    scatter('c', 14);
    // Krypten: et lille rum med en sarkofag.
    for (let y = 24; y <= 28; y++) for (let x = 38; x <= 44; x++) set(x, y, x === 38 || x === 44 || y === 24 || y === 28 ? 'V' : '.');
    set(41, 24, '#'); // indgangen skal graves fri
    set(41, 26, 'v');
    for (let y = 2; y <= 4; y++) for (let x = 43; x <= 45; x++) set(x, y, '.');
    set(44, 3, 'D');
  } else {
    // Oversvømmede grotter: masser af vand og geoder.
    for (let k = 0; k < 140; k++) {
      const x = 9 + Math.floor(r() * (UW_W - 11)), y = 2 + Math.floor(r() * (UW_H - 4));
      if (g[idx(x, y)] === '#') set(x, y, '~');
    }
    scatter('e', 26);
    scatter('c', 20);
    // Ur-porten dybest inde.
    for (let y = 26; y <= 29; y++) for (let x = 40; x <= 45; x++) set(x, y, x === 40 || x === 45 || y === 26 || y === 29 ? 'V' : '.');
    set(40, 27, '#');
    set(43, 28, 'P');
  }
  return {
    cells: g.join(''), marks: [], mushrooms: {}, mutant: {}, monsters: [], benches: [], traps: [], heroes: [],
    nextUid: depth * 1000, depth, prisoners: [],
  };
}

/** Fylder felter ud, som ældre gemte spil mangler, og udvider gamle kort til den nye størrelse. */
export function migrateUnderworld(uw: UnderworldState): void {
  if (uw.cells.length === OLD_W * OLD_H) expandMap(uw);
  if ((uw.depth ?? 1) === 1 && !uw.cells.includes('D')) {
    const i = idx(24, 30);
    if (uw.cells[i] === '#') {
      setCell(uw, i, 'D');
      for (const [x, y] of [[23, 29], [24, 29], [25, 29], [23, 30], [25, 30]]) if (uw.cells[idx(x, y)] === '#') setCell(uw, idx(x, y), '.');
    }
  }
  uw.mutant ??= {};
  uw.benches ??= [];
  uw.traps ??= [];
  uw.heroes ??= [];
  uw.prisoners ??= [];
  for (const m of uw.monsters) {
    m.hp ??= MONSTERS[m.kind].hp;
    m.ko ??= false;
    m.sporeCooldown ??= 0;
  }
}

/** Gammelt 36×24-kort → nyt 48×32-kort. Alle indeks regnes om. */
function expandMap(uw: UnderworldState): void {
  const g: string[] = [];
  for (let y = 0; y < UW_H; y++)
    for (let x = 0; x < UW_W; x++) g.push(x === 0 || y === 0 || x === UW_W - 1 || y === UW_H - 1 ? 'B' : '#');
  const set = (x: number, y: number, c: Cell) => (g[y * UW_W + x] = c);
  addDepths(set);
  const map = (i: number) => (i < 0 ? i : Math.floor(i / OLD_W) * UW_W + (i % OLD_W));
  for (let i = 0; i < uw.cells.length; i++) {
    const x = i % OLD_W, y = Math.floor(i / OLD_W);
    let c = uw.cells[i];
    // Den gamle yderkant af grundfjeld bliver til almindelig klippe.
    if (c === 'B' && (x === OLD_W - 1 || y === OLD_H - 1) && x > 0 && y > 0) c = '#';
    g[map(i)] = c;
  }
  uw.cells = g.join('');
  uw.marks = uw.marks.map(map);
  uw.mushrooms = Object.fromEntries(Object.entries(uw.mushrooms).map(([k, v]) => [map(Number(k)), v]));
  uw.mutant = Object.fromEntries(Object.entries(uw.mutant ?? {}).map(([k, v]) => [map(Number(k)), v]));
  for (const b of uw.benches ?? []) b.cell = map(b.cell);
  for (const t of uw.traps ?? []) t.cell = map(t.cell);
  for (const m of uw.monsters) {
    m.cell = map(m.cell);
    m.from = map(m.from);
    m.path = m.path.map(map);
    m.task = null;
  }
  uw.heroes = [];
}

export const cellAt = (uw: UnderworldState, i: number) => uw.cells[i] as Cell;
export const isWalkable = (uw: UnderworldState, i: number) => WALKABLE.has(uw.cells[i]);

export function setCell(uw: UnderworldState, i: number, c: Cell): void {
  uw.cells = uw.cells.slice(0, i) + c + uw.cells.slice(i + 1);
}

export function neighbors(i: number): number[] {
  const { x, y } = xy(i);
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < UW_W - 1) out.push(i + 1);
  if (y > 0) out.push(i - UW_W);
  if (y < UW_H - 1) out.push(i + UW_W);
  return out;
}

export function heartCell(uw: UnderworldState): number {
  return uw.cells.indexOf('H');
}

export function ladderCell(uw: UnderworldState): number {
  return uw.cells.indexOf('L');
}

// ---------- varme (Glødehulerne) ----------

const heatCache = new Map<string, Float32Array>();

/** Varme 0–1: 1 ved lava, falder til 0 fire felter væk. */
export function heat(uw: UnderworldState): Float32Array {
  const lava: number[] = [];
  for (let i = 0; i < uw.cells.length; i++) if (uw.cells[i] === 'l') lava.push(i);
  const key = lava.join(',');
  const hit = heatCache.get(key);
  if (hit) return hit;
  const values = new Float32Array(uw.cells.length);
  for (let i = 0; i < values.length; i++) {
    let best = 99;
    for (const w of lava) best = Math.min(best, dist(i, w));
    values[i] = lava.length ? Math.max(0, 1 - best / 4) : 0;
  }
  if (heatCache.size > 6) heatCache.clear();
  heatCache.set(key, values);
  return values;
}

// ---------- fugt (mikroklima) ----------

let humidityCache: { key: string; values: Float32Array } | null = null;

/** Fugt 0–1: 1 ved en vandåre, falder lineært til 0 seks felter væk. */
export function humidity(uw: UnderworldState): Float32Array {
  const water: number[] = [];
  for (let i = 0; i < uw.cells.length; i++) if (uw.cells[i] === '~') water.push(i);
  const key = water.join(',');
  if (humidityCache?.key === key) return humidityCache.values;
  const values = new Float32Array(uw.cells.length);
  for (let i = 0; i < values.length; i++) {
    let best = 99;
    for (const w of water) best = Math.min(best, dist(i, w));
    values[i] = Math.max(0, 1 - best / 6);
  }
  humidityCache = { key, values };
  return values;
}

// ---------- spillerens ordrer ----------

export function toggleMark(uw: UnderworldState, i: number): boolean {
  const c = cellAt(uw, i);
  if (!DIGGABLE.has(c)) return false;
  const at = uw.marks.indexOf(i);
  if (at >= 0) uw.marks.splice(at, 1);
  else uw.marks.push(i);
  return true;
}

/** Gør et gulvfelt til svampegulv (eller tilbage). */
export function toggleFungus(uw: UnderworldState, i: number): boolean {
  const c = cellAt(uw, i);
  if (c === '.' && !trapAt(uw, i)) {
    setCell(uw, i, 'f');
    uw.mushrooms[i] = 0;
    return true;
  }
  if (c === 'f') {
    setCell(uw, i, '.');
    delete uw.mushrooms[i];
    delete uw.mutant[i];
    return true;
  }
  return false;
}

export function trapAt(uw: UnderworldState, i: number): Trap | undefined {
  return uw.traps.find((t) => t.cell === i);
}

export function benchAt(uw: UnderworldState, i: number): Bench | undefined {
  return uw.benches.find((b) => b.cell === i);
}

/** Byg en destillerkolbe på et gulvfelt. Returnerer en fejltekst eller null. */
/** Byg en fangecelle på et gulvfelt. */
export function buildJail(uw: UnderworldState, i: number, gold: number): string | null {
  if (cellAt(uw, i) !== '.') return 'Fangecellen skal stå på almindeligt gulv';
  if (trapAt(uw, i)) return 'Der står en fælde';
  if (uw.monsters.some((m) => m.cell === i) || uw.heroes.some((h) => h.cell === i)) return 'Der står nogen i vejen';
  if (gold < balance.underworld.jailCost) return `En fangecelle koster ${balance.underworld.jailCost} guld`;
  setCell(uw, i, 'j');
  return null;
}

export function freeJail(uw: UnderworldState): number | null {
  for (let i = 0; i < uw.cells.length; i++) {
    if (uw.cells[i] === 'j' && !(uw.prisoners ?? []).some((p) => p.cell === i)) return i;
  }
  return null;
}

export function buildBench(uw: UnderworldState, i: number, gold: number): string | null {
  if (cellAt(uw, i) !== '.') return 'Kolben skal stå på almindeligt gulv';
  if (trapAt(uw, i)) return 'Der står en fælde';
  if (uw.monsters.some((m) => m.cell === i) || uw.heroes.some((h) => h.cell === i)) return 'Der står nogen i vejen';
  if (gold < balance.underworld.benchCost) return `En destillerkolbe koster ${balance.underworld.benchCost} guld`;
  setCell(uw, i, 'k');
  uw.benches.push({ cell: i, recipe: null, progress: 0, paid: false });
  return null;
}

export function removeBench(uw: UnderworldState, i: number): boolean {
  if (cellAt(uw, i) === 'j' && !(uw.prisoners ?? []).some((p) => p.cell === i)) {
    setCell(uw, i, '.');
    return true;
  }
  if (cellAt(uw, i) !== 'k') return false;
  setCell(uw, i, '.');
  uw.benches = uw.benches.filter((b) => b.cell !== i);
  return true;
}

/** Læg en fælde. Betaling håndteres af kalderen. */
export function placeTrap(uw: UnderworldState, i: number, type: Trap['type']): string | null {
  if (type === 'pit' && cellAt(uw, i) === 'f') return 'En faldlem kan ikke graves i svampegulv';
  const c = cellAt(uw, i);
  if (c !== '.' && c !== 'f') return 'Fælder skal ligge på gulvet';
  if (trapAt(uw, i)) return 'Der ligger allerede en fælde';
  uw.traps.push({ cell: i, type });
  return null;
}

export function removeTrap(uw: UnderworldState, i: number): Trap | null {
  const t = trapAt(uw, i);
  if (!t) return null;
  uw.traps = uw.traps.filter((x) => x !== t);
  return t;
}

export function fungusStats(uw: UnderworldState): { cells: number; humidity: number } {
  const h = humidity(uw);
  let n = 0, sum = 0;
  for (let i = 0; i < uw.cells.length; i++)
    if (uw.cells[i] === 'f') {
      n++;
      sum += h[i];
    }
  return { cells: n, humidity: n ? sum / n : 0 };
}

// ---------- monstre ----------

export function spawn(uw: UnderworldState, kind: string, rng: Rng): Monster {
  const def = MONSTERS[kind];
  const used = new Set(uw.monsters.map((m) => m.name));
  const name = def.names.find((n) => !used.has(n)) ?? `${def.name} ${uw.nextUid}`;
  const start = neighbors(heartCell(uw)).find((n) => isWalkable(uw, n)) ?? heartCell(uw);
  const m: Monster = {
    uid: uw.nextUid++, kind, name, cell: start, from: start, step: 1, path: [], task: null,
    hunger: Math.floor(rng.next() * 20), mood: 80, striking: false, hp: def.hp, ko: false, sporeCooldown: 0,
  };
  uw.monsters.push(m);
  return m;
}

export function workFactor(m: Monster): number {
  return 0.4 + (0.6 * m.mood) / 100;
}

/** Naboer man kan gå til: lige ud, og skråt hvis begge hjørner er fri (ingen skæring af hjørner). */
export function walkNeighbors(uw: UnderworldState, i: number): number[] {
  const out = neighbors(i).filter((n) => isWalkable(uw, n));
  const { x, y } = xy(i);
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= UW_W || ny >= UW_H) continue;
    if (isWalkable(uw, idx(nx, ny)) && isWalkable(uw, idx(nx, y)) && isWalkable(uw, idx(x, ny))) out.push(idx(nx, ny));
  }
  return out;
}

/** Skridt-længde: et skråt skridt tager √2 så lang tid. */
export const stepCost = (a: number, b: number) => (dist(a, b) === 2 ? Math.SQRT2 : 1);

/** Bredde-først-søgning fra en celle over gulv (8 retninger). Returnerer forrige-celle-kort (-2 = ikke nået). */
export function bfs(uw: UnderworldState, start: number): Int32Array {
  const prev = new Int32Array(uw.cells.length).fill(-2);
  prev[start] = -1;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    // Lige skridt først, så stierne foretrækker pæne linjer.
    for (const n of walkNeighbors(uw, c)) {
      if (prev[n] !== -2) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  return prev;
}

export function pathTo(prev: Int32Array, goal: number): number[] {
  if (prev[goal] === -2) return [];
  const out: number[] = [];
  for (let c = goal; prev[c] !== -1; c = prev[c]) out.unshift(c);
  return out;
}

/** Nærmeste nåbare gulvcelle ved siden af målet. */
export function standNextTo(prev: Int32Array, target: number): number | null {
  let best: number | null = null, bestLen = Infinity;
  for (const n of neighbors(target)) {
    if (prev[n] === -2) continue;
    const len = pathTo(prev, n).length;
    if (len < bestLen) {
      bestLen = len;
      best = n;
    }
  }
  return best;
}

function claimed(uw: UnderworldState, type: TaskType, target: number): boolean {
  return uw.monsters.some((m) => m.task?.type === type && m.task.target === target);
}

function hasInputs(inv: Record<string, number>, inputs: Record<string, number>): boolean {
  return Object.entries(inputs).every(([k, n]) => (inv[k] ?? 0) >= n);
}

export const activeHeroes = (uw: UnderworldState) => uw.heroes.filter((h) => !h.beaten && !h.escaped);

function chooseTask(uw: UnderworldState, m: Monster, ctx: UwContext): void {
  const def = MONSTERS[m.kind];
  const prev = bfs(uw, m.cell);
  const inv = ctx.inv();
  const go = (type: TaskType, target: number, stand: number, time: number) => {
    m.task = { type, target, stage: 'go', timeLeft: time };
    m.path = pathTo(prev, stand);
  };

  // Forsvar går forud for alt andet, hvis humøret er til det.
  const heroes = activeHeroes(uw);
  if (heroes.length && def.damagePerMinute > 0 && m.mood >= (def.fightsBelowMood ?? 0) && !m.striking) {
    let best: Hero | null = null, bestLen = Infinity;
    for (const h of heroes) {
      if (h.bound) continue;
      const stand = standNextTo(prev, h.cell);
      if (stand === null && dist(m.cell, h.cell) > 1) continue;
      // Helvedeshunde går efter tyvene først.
      const len = dist(m.cell, h.cell) / (def.thiefBonus && h.kind === 'thief' ? 3 : 1);
      if (len < bestLen && len <= 10) [best, bestLen] = [h, len];
    }
    if (best) {
      // Sovende helte bindes (ikke-dødeligt), vågne angribes.
      const type: TaskType = best.asleep > 0 ? 'bind' : 'fight';
      const stand = dist(m.cell, best.cell) <= 1 ? m.cell : standNextTo(prev, best.cell)!;
      return go(type, best.uid, stand, type === 'bind' ? 20 : 9999);
    }
  }

  if (m.hunger >= def.eatAt && (inv[def.diet] ?? 0) > 0) {
    const stand = standNextTo(prev, heartCell(uw));
    if (stand !== null) return go('eat', heartCell(uw), stand, 10);
  }
  if (m.striking || ctx.dormant() || (def.nocturnal && ctx.isDay())) {
    // I dvale eller strejke: slentr lidt rundt ved hjertet.
    if (ctx.rng.chance(0.3)) {
      const near: number[] = [];
      for (let i = 0; i < uw.cells.length; i++) if (prev[i] !== -2 && dist(i, m.cell) <= 3) near.push(i);
      if (near.length) go('wander', -1, near[Math.floor(ctx.rng.next() * near.length)], 60);
    }
    return;
  }

  for (const job of def.jobs) {
    if (job === 'harvest') {
      let best = -1, bestLen = Infinity;
      for (const key of Object.keys(uw.mushrooms)) {
        const i = Number(key);
        if (uw.mushrooms[i] < 1 || claimed(uw, 'harvest', i) || prev[i] === -2) continue;
        const len = pathTo(prev, i).length;
        if (len < bestLen) [best, bestLen] = [i, len];
      }
      if (best >= 0) return go('harvest', best, best, def.harvestMinutes ?? 10);
    }
    if (job === 'craft') {
      for (const b of uw.benches) {
        if (!b.recipe || claimed(uw, 'craft', b.cell)) continue;
        const r = RECIPES[b.recipe];
        if (!b.paid && !hasInputs(inv, r.inputs)) continue;
        const stand = standNextTo(prev, b.cell);
        if (stand === null) continue;
        return go('craft', b.cell, stand, 0);
      }
    }
    if (job === 'dig') {
      let best = -1, stand = -1, bestLen = Infinity;
      for (const t of uw.marks) {
        if (claimed(uw, 'dig', t)) continue;
        const s = standNextTo(prev, t);
        if (s === null) continue;
        const len = pathTo(prev, s).length;
        if (len < bestLen) [best, stand, bestLen] = [t, s, len];
      }
      if (best >= 0) return go('dig', best, stand, ((def.digMinutes ?? 60) * (cellAt(uw, best) === '#' ? 1 : 1.5)) / (m.weapon ? 1.4 : 1));
    }
    if (job === 'guard') {
      // Vagter holder sig tæt ved hjertet.
      const heart = heartCell(uw);
      const near: number[] = [];
      for (let i = 0; i < uw.cells.length; i++) if (prev[i] !== -2 && dist(i, heart) <= 3) near.push(i);
      if (near.length) return go('wander', -1, near[Math.floor(ctx.rng.next() * near.length)], 30 + ctx.rng.next() * 60);
    }
    if (job === 'tend') {
      // Flere svampevenner spreder sig: hver passer helst felter, som ingen anden af slagsen står ved.
      const others = uw.monsters.filter((o) => o !== m && o.kind === m.kind && !o.ko).map((o) => o.task?.target ?? o.cell);
      const all = Object.keys(uw.mushrooms).map(Number).filter((i) => prev[i] !== -2 && !claimed(uw, 'tend', i));
      const free = all.filter((i) => others.every((o) => o < 0 || dist(o, i) > 4));
      const options = free.length ? free : all;
      if (options.length) {
        const t = options[Math.floor(ctx.rng.next() * options.length)];
        return go('tend', t, t, def.tendMinutes ?? 120);
      }
    }
  }
  // Intet at lave: slentre lidt rundt.
  const near: number[] = [];
  for (let i = 0; i < uw.cells.length; i++) if (prev[i] !== -2 && dist(i, m.cell) <= 4) near.push(i);
  if (near.length) go('wander', -1, near[Math.floor(ctx.rng.next() * near.length)], 20 + ctx.rng.next() * 40);
}

function taskStillValid(uw: UnderworldState, m: Monster): boolean {
  const t = m.task!;
  if (t.type === 'dig') return DIGGABLE.has(cellAt(uw, t.target)) && uw.marks.includes(t.target);
  if (t.type === 'harvest' && t.stage !== 'return') return (uw.mushrooms[t.target] ?? 0) >= 1;
  if (t.type === 'tend') return cellAt(uw, t.target) === 'f';
  if (t.type === 'craft') return !!benchAt(uw, t.target)?.recipe;
  if (t.type === 'fight' || t.type === 'bind') {
    const h = uw.heroes.find((x) => x.uid === t.target);
    if (!h || h.beaten || h.escaped || h.bound) return false;
    if (t.type === 'fight' && h.asleep > 0) return false;
    if (t.type === 'bind' && h.asleep <= 0) return false;
    // Helten har flyttet sig: find ham igen.
    if (m.path.length === 0 && dist(m.cell, h.cell) > 1) return false;
    return true;
  }
  return true;
}

function finishTask(uw: UnderworldState, m: Monster, ctx: UwContext): void {
  const t = m.task!;
  const inv = ctx.inv();
  switch (t.type) {
    case 'dig': {
      const was = cellAt(uw, t.target);
      setCell(uw, t.target, '.');
      uw.marks = uw.marks.filter((i) => i !== t.target);
      if (was === 'c') {
        inv.crystal = (inv.crystal ?? 0) + 2;
        ctx.stat('crystals', 2);
        ctx.log(`${m.name} fandt 2 krystaller`);
      }
      if (was === 'o') {
        inv.iron = (inv.iron ?? 0) + 2;
        ctx.log(`${m.name} brød 2 jernmalm`);
      }
      if (was === 'e') {
        inv.gem = (inv.gem ?? 0) + 1;
        ctx.stat('gems', 1);
        ctx.log(`${m.name} fandt en ædelsten!`);
      }
      // Rystelserne mærkes kun fra kælderen – de dybe etager er for langt nede.
      if (ctx.isDay() && (uw.depth ?? 1) === 1) ctx.suspicion(balance.suspicion.digByDayAmount, 'Rystelser fra jorden ved højlys dag');
      break;
    }
    case 'harvest': {
      const item = uw.mutant[t.target] ? 'sleepcap' : (uw.depth ?? 1) === 2 && heat(uw)[t.target] > 0.3 ? 'emberpepper' : 'mushroom';
      uw.mushrooms[t.target] = 0;
      delete uw.mutant[t.target];
      const prev = bfs(uw, m.cell);
      const stand = standNextTo(prev, heartCell(uw));
      if (stand !== null) {
        m.task = { ...t, stage: 'return', timeLeft: 0, target: item === 'sleepcap' ? -2 : item === 'emberpepper' ? -3 : -1 };
        m.path = pathTo(prev, stand);
        return;
      }
      inv[item] = (inv[item] ?? 0) + 1;
      break;
    }
    case 'eat': {
      const diet = MONSTERS[m.kind].diet;
      if ((inv[diet] ?? 0) > 0) {
        inv[diet] -= 1;
        m.hunger = Math.max(0, m.hunger - 60);
      }
      break;
    }
    case 'bind': {
      const h = uw.heroes.find((x) => x.uid === t.target);
      if (h && h.asleep > 0) {
        h.bound = true;
        h.path = [];
        ctx.log(`${m.name} har bundet ${h.name}, mens han sov`);
      }
      break;
    }
  }
  m.task = null;
}

/** Arbejde ved destillerkolben: betal råvarer, arbejd, lever produktet. */
function workBench(uw: UnderworldState, m: Monster, ctx: UwContext): void {
  const b = benchAt(uw, m.task!.target);
  if (!b?.recipe) {
    m.task = null;
    return;
  }
  const r = RECIPES[b.recipe];
  const inv = ctx.inv();
  if (!b.paid) {
    if (!hasInputs(inv, r.inputs)) {
      m.task = null;
      return;
    }
    for (const [k, n] of Object.entries(r.inputs)) inv[k] -= n;
    b.paid = true;
    b.progress = r.minutes;
  }
  b.progress -= workFactor(m);
  if (b.progress > 0) return;

  let out = r.output;
  if (r.quality) {
    // Kvalitet: glade arbejdere og tør luft giver de fineste eliksirer.
    const score = (m.mood / 100) * 0.7 + (1 - humidity(uw)[b.cell]) * 0.3;
    const q = score >= 0.85 ? 3 : score >= 0.6 ? 2 : 1;
    out = `${r.output}_${q}`;
  }
  inv[out] = (inv[out] ?? 0) + r.count;
  if (r.quality) ctx.stat('elixirs', r.count);
  b.paid = false;
  b.progress = 0;
  m.task = null;
  ctx.log(`${m.name} har lavet ${r.count > 1 ? r.count + ' × ' : ''}${r.name}${r.quality ? ` (${['', 'sølv', 'guld', 'obsidian'][Number(out.slice(-1))]})` : ''}`);
}

function fightHero(uw: UnderworldState, m: Monster): void {
  const h = uw.heroes.find((x) => x.uid === m.task!.target);
  if (!h) {
    m.task = null;
    return;
  }
  if (dist(m.cell, h.cell) > 1) {
    m.task = null;
    return;
  }
  const def = MONSTERS[m.kind];
  const armor = HERO_ARMOR[h.kind] ?? 0;
  const weapon = m.weapon ? (def.weaponDamage ?? 1) : 1;
  const bonus = def.thiefBonus && h.kind === 'thief' ? def.thiefBonus : 1;
  h.hp -= def.damagePerMinute * weapon * bonus * (1 - armor) * workFactor(m);
}

/** Udfyldes af raids.ts, så underverdenen kan kende heltenes rustning uden en cirkulær import. */
export const HERO_ARMOR: Record<string, number> = {};
export const HERO_SLEEP: Record<string, number> = {};

function tickMonster(uw: UnderworldState, m: Monster, ctx: UwContext, minuteOfHour: number): void {
  if (m.ko) return;
  const def = MONSTERS[m.kind];

  // Myconid-sporer: lægger nærliggende vågne helte til at sove.
  if (def.spores) {
    if (m.sporeCooldown > 0) m.sporeCooldown--;
    else {
      const targets = activeHeroes(uw).filter((h) => h.asleep <= 0 && !h.bound && dist(h.cell, m.cell) <= def.spores!.radius);
      if (targets.length) {
        for (const h of targets) {
          h.asleep = Math.round(def.spores.sleepMinutes * (HERO_SLEEP[h.kind] ?? 1));
          h.path = [];
        }
        m.sporeCooldown = def.spores.cooldown;
        ctx.log(`${m.name} pustede søvnsporer på ${targets.map((h) => h.name).join(' og ')}`);
      }
    }
  }

  if (m.path.length) {
    m.step += 1 / (def.minutesPerCell * stepCost(m.cell, m.path[0]));
    if (m.step >= 1) {
      const next = m.path.shift()!;
      if (!isWalkable(uw, next)) {
        m.path = [];
        m.task = null;
        return;
      }
      m.from = m.cell;
      m.cell = next;
      m.step = 0;
    }
    return;
  }
  m.step = 1;

  if (!m.task) {
    const urgent = activeHeroes(uw).length > 0;
    if (urgent || (minuteOfHour + m.uid * 7) % 5 === 0) chooseTask(uw, m, ctx);
    return;
  }
  if (!taskStillValid(uw, m)) {
    m.task = null;
    return;
  }
  if (m.task.stage === 'return') {
    const item = m.task.target === -2 ? 'sleepcap' : m.task.target === -3 ? 'emberpepper' : 'mushroom';
    const inv = ctx.inv();
    inv[item] = (inv[item] ?? 0) + 1;
    m.task = null;
    return;
  }
  m.task.stage = 'work';
  if (m.task.type === 'craft') return workBench(uw, m, ctx);
  if (m.task.type === 'fight') return fightHero(uw, m);
  m.task.timeLeft -= m.task.type === 'wander' || m.task.type === 'eat' ? 1 : workFactor(m);
  if (m.task.timeLeft <= 0) finishTask(uw, m, ctx);
}

function hourly(uw: UnderworldState, ctx: UwContext): void {
  const h = humidity(uw);
  const hour = ctx.hour();
  for (const m of uw.monsters) {
    const def = MONSTERS[m.kind];
    m.hunger = Math.min(100, m.hunger + def.hungerPerHour);
    if (m.hunger >= 90) m.mood -= balance.underworld.moodLossWhenStarving;
    else if (m.hunger < def.eatAt) m.mood += 1;
    // Lava i nærheden: alle andre end salamandre har det for varmt.
    if ((uw.depth ?? 1) === 2 && m.kind !== 'salamander' && heat(uw)[m.cell] > 0.6) m.mood -= 1;
    const pref = def.prefers?.humidity;
    if (pref && (h[m.cell] < pref[0] || h[m.cell] > pref[1])) m.mood -= 1;
    m.mood = Math.max(0, Math.min(100, m.mood));
    const strike = m.mood < balance.underworld.strikeBelowMood;
    if (strike && !m.striking) ctx.log(`${m.name} (${def.name}) strejker! Sult og elendighed.`);
    if (!strike && m.striking) ctx.log(`${m.name} er tilbage på arbejde.`);
    m.striking = strike;
  }

  // Lønningsdag ved skumring (kl. 18).
  if (hour === 18 && uw.monsters.length) {
    const total = uw.monsters.reduce((s, m) => s + MONSTERS[m.kind].wage, 0);
    if (ctx.gold() >= total) {
      ctx.changeGold(-total);
      for (const m of uw.monsters) m.mood = Math.min(100, m.mood + 2);
      ctx.log(`Lønningsdag: ${total} guld til monstrene`);
      uw.unpaid = false;
    } else {
      for (const m of uw.monsters) m.mood = Math.max(0, m.mood - balance.underworld.unpaidMoodLoss);
      ctx.log(`Ingen løn i dag (${total} guld mangler) – monstrene surmuler`);
      uw.unpaid = true;
    }
  }

  // Imps tager imp-våben på, når der ligger nogen på lageret.
  const inv = ctx.inv();
  for (const m of uw.monsters) {
    if ((inv.impweapon ?? 0) <= 0) break;
    if (m.kind === 'imp' && !m.weapon) {
      m.weapon = true;
      inv.impweapon -= 1;
      ctx.log(`${m.name} har fået et imp-våben og ser meget farlig ud`);
    }
  }

  // Daggry: de bevidstløse kommer sig, og gargoylen leverer guano.
  if (hour === 6) {
    for (const m of uw.monsters) {
      const g = MONSTERS[m.kind].guano;
      if (g && !m.striking) inv.compost = (inv.compost ?? 0) + g;
    }
    for (const m of uw.monsters) {
      m.recovered = false;
      if (m.ko) {
        m.recovered = true;
        m.ko = false;
        m.hp = MONSTERS[m.kind].hp;
        m.mood = Math.max(0, m.mood - balance.underworld.koMoodLoss);
      } else m.hp = Math.min(MONSTERS[m.kind].hp, m.hp + 10);
    }
  }

  // Ved midnat: tiltrækkes nye monstre af de rette rum?
  if (hour === 0) {
    for (const def of Object.values(MONSTERS)) {
      const a = def.attractedBy;
      if (!a) continue;
      const count = uw.monsters.filter((m) => m.kind === def.id).length;
      if (count >= (a.max ?? 1)) continue;
      if (!(a.depths ?? [1]).includes(uw.depth ?? 1)) continue;
      const why = attracted(uw, a, ctx.inv(), count);
      if (why) {
        const m = spawn(uw, def.id, ctx.rng);
        ctx.log(`${m.name} (${def.name}) er kravlet op gennem hjertets portal, lokket af ${why}.`);
      }
    }
  }
}

/** Hvor mange svampefelter kræves, før monster nr. count+1 af denne slags kommer? */
export function fungusNeeded(a: NonNullable<MonsterDef['attractedBy']>, count: number): number {
  return a.fungusSteps?.[count] ?? (a.fungusCells ?? 0) * (count + 1);
}

/** Opfylder kælderen et monsters krav? Returnerer en beskrivelse af lokkemaden, ellers null. */
function attracted(uw: UnderworldState, a: NonNullable<MonsterDef['attractedBy']>, inv: Record<string, number>, count = 0): string | null {
  if (a.fungusCells !== undefined) {
    const f = fungusStats(uw);
    if (f.cells < fungusNeeded(a, count) || f.humidity < (a.minHumidity ?? 0)) return null;
    return 'det fugtige svampekammer';
  }
  if (a.dugCells !== undefined) {
    const dug = uw.cells.split('').filter((c) => c === '.' || c === 'f' || c === 'k').length;
    if (dug < a.dugCells) return null;
    for (const [k, n] of Object.entries(a.stock ?? {})) if ((inv[k] ?? 0) < n) return null;
    return 'de dybe gange og duften af krystaller';
  }
  return null;
}

function growMushrooms(uw: UnderworldState, rng: Rng): void {
  // I Glødehulerne gror glødepeber af varmen i stedet for fugten.
  const h = (uw.depth ?? 1) === 2 ? heat(uw) : humidity(uw);
  const base = 1 / (balance.underworld.mushroomBaseDays * 24 * 60);
  const auras = uw.monsters
    .filter((m) => MONSTERS[m.kind].aura && !m.striking && !m.ko)
    .map((m) => ({ ...xy(m.cell), ...MONSTERS[m.kind].aura! }));
  for (const key of Object.keys(uw.mushrooms)) {
    const i = Number(key);
    if (uw.mushrooms[i] >= 1) continue;
    const p = xy(i);
    const aura = auras.find((a) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) <= a.radius);
    const g = uw.mushrooms[i] + base * (0.25 + h[i]) * (aura ? 1 + aura.growth : 1);
    if (g >= 1) {
      uw.mushrooms[i] = 1;
      if (aura && rng.chance(aura.mutation)) uw.mutant[i] = true;
    } else uw.mushrooms[i] = g;
  }
}

export function tickUnderworld(uw: UnderworldState, ctx: UwContext, minuteOfDay: number): void {
  if (minuteOfDay % 60 === 0) hourly(uw, ctx);
  growMushrooms(uw, ctx.rng);
  for (const m of uw.monsters) {
    if (m.hp <= 0 && !m.ko) {
      m.ko = true;
      m.task = null;
      m.path = [];
      ctx.log(`${m.name} er slået bevidstløs!`);
    }
    tickMonster(uw, m, ctx, minuteOfDay % 60);
  }
}

export { TRAPS };

const DIET_NAME: Record<string, string> = {
  mushroom: 'svampe', crystal: 'krystaller', egg: 'æg', beet: 'blodroer', emberpepper: 'glødepeber',
};

/**
 * "Hvordan har du det?" – en forklaring på monstrets tilstand og hvad spilleren kan gøre ved det.
 * Returnerer et kort resumé og en liste af årsager med gode råd.
 */
export function diagnose(uw: UnderworldState, m: Monster, inv: Record<string, number>, isDay: boolean): { summary: string; lines: string[] } {
  const def = MONSTERS[m.kind];
  const B = balance.underworld;
  const lines: string[] = [];
  const food = DIET_NAME[def.diet] ?? def.diet;
  const stock = inv[def.diet] ?? 0;

  if (m.ko) lines.push(`• Bevidstløs efter en kamp. Vågner ved daggry (kl. 06), men mister ${B.koMoodLoss} humør.`);
  if (m.recovered) lines.push(`• Blev slået bevidstløs i nat og er stadig mørbanket (−${B.koMoodLoss} humør). Flere vagter eller fælder skåner monstrene.`);
  if (m.hunger >= 90) {
    lines.push(
      stock > 0
        ? `• Sulter (${Math.round(m.hunger)}). Der er ${food} på lageret, men kan den nå hjertet? Grav en gang dertil.`
        : `• Sulter (${Math.round(m.hunger)}) og mister ${B.moodLossWhenStarving} humør i timen. Den spiser ${food} – og lageret er tomt!`,
    );
  } else if (m.hunger >= def.eatAt && stock === 0) {
    lines.push(`• Er sulten og vil have ${food}, men der er ingen på lageret.`);
  }
  if (uw.unpaid) lines.push(`• Fik ingen løn ved sidste lønningsdag (kl. 18): −${B.unpaidMoodLoss} humør. Sørg for guld nok til lønnen (${def.wage} guld til denne).`);
  const pref = def.prefers?.humidity;
  if (pref) {
    const h = humidity(uw)[m.cell];
    if (h < pref[0]) lines.push(`• For tørt her (fugt ${Math.round(h * 100)} %). Den vil gerne være mindst ${Math.round(pref[0] * 100)} % – byg svampekammeret nær en vandåre (M viser fugten).`);
  }
  if ((uw.depth ?? 1) === 2 && m.kind !== 'salamander' && heat(uw)[m.cell] > 0.6) lines.push('• Det er alt for varmt så tæt på lavaen. Hold den lidt væk fra lavaen.');
  if (def.nocturnal && isDay) lines.push('• Sover om dagen – det er helt normalt for en vampyr.');
  const prev = bfs(uw, m.cell);
  if (standNextTo(prev, heartCell(uw)) === null && !m.ko) lines.push('• Kan ikke nå hjertet (eller hjertesplinten) og kan derfor ikke spise. Grav en vej!');
  if (!m.task && !m.striking && !m.ko && def.jobs.includes('dig') && uw.marks.length === 0) lines.push('• Har intet at lave: markér klipper med G, så den kan grave.');

  let summary: string;
  if (m.ko) summary = `${m.name} er bevidstløs.`;
  else if (m.striking)
    summary = `${m.name} STREJKER, fordi humøret er nede på ${Math.round(m.mood)} (under ${B.strikeBelowMood}). Den går i gang igen, når humøret er over ${B.strikeBelowMood}.`;
  else if (m.mood < 40) summary = `${m.name} er sur (humør ${Math.round(m.mood)}). Under ${B.strikeBelowMood} går den i strejke.`;
  else summary = `${m.name} har det fint (humør ${Math.round(m.mood)}, sult ${Math.round(m.hunger)}).`;

  if ((m.striking || m.mood < 40) && !m.ko) {
    lines.push('• Humøret stiger igen 1 point i timen, når den er mæt, og 2 på lønningsdagen. Ros den (én gang om dagen) for +12.');
  }
  if (!lines.length) lines.push('• Ingen problemer. Mæt, betalt og glad.');
  return { summary, lines };
}
