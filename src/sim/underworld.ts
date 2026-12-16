import monstersData from '../data/monsters.json';
import balance from '../data/balance.json';
import { Rng } from './rng';

/**
 * Underverdenen: et grid af celler, monstre med en jobkø, sult og humør.
 * Ren logik – kender intet til Phaser. Tikker én gang pr. spilminut.
 *
 * Celler:  B grundfjeld · # klippe · . gulv · f svampegulv · H dungeon-hjerte · L stige · ~ vandåre
 */
export const UW_W = 36;
export const UW_H = 24;

export type Cell = 'B' | '#' | '.' | 'f' | 'H' | 'L' | '~';

export interface MonsterDef {
  id: string;
  name: string;
  minutesPerCell: number;
  jobs: Array<'harvest' | 'dig' | 'tend'>;
  diet: string;
  hungerPerHour: number;
  eatAt: number;
  digMinutes?: number;
  harvestMinutes?: number;
  tendMinutes?: number;
  aura?: { growth: number; radius: number };
  prefers?: { humidity: [number, number] };
  attractedBy?: { fungusCells: number; minHumidity: number };
  names: string[];
}

export const MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  (monstersData as MonsterDef[]).map((m) => [m.id, m]),
);

export type TaskType = 'dig' | 'harvest' | 'tend' | 'eat' | 'wander';

export interface Task {
  type: TaskType;
  /** Cellen, opgaven handler om (klippen der graves, svampen der høstes …). */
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
  /** Forrige celle og fremdrift 0–1 mod den nuværende – bruges kun til glidende tegning. */
  from: number;
  step: number;
  path: number[];
  task: Task | null;
  hunger: number;
  mood: number;
  striking: boolean;
}

export interface UnderworldState {
  cells: string; // UW_W * UW_H tegn
  marks: number[]; // celler markeret til udgravning
  mushrooms: Record<number, number>; // svampegulv → vækst 0..1 (1 = moden)
  monsters: Monster[];
  nextUid: number;
}

export interface UwContext {
  rng: Rng;
  isDay: () => boolean;
  hour: () => number;
  stock: () => number;
  changeStock: (n: number) => void;
  log: (text: string) => void;
  suspicion: (amount: number, reason: string) => void;
}

export const idx = (x: number, y: number) => y * UW_W + x;
export const xy = (i: number) => ({ x: i % UW_W, y: Math.floor(i / UW_W) });

const WALKABLE = new Set(['.', 'f', 'L']);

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
  const uw: UnderworldState = { cells: g.join(''), marks: [], mushrooms: {}, monsters: [], nextUid: 1 };
  for (let i = 0; i < balance.underworld.startImps; i++) spawn(uw, 'imp', rng);
  return uw;
}

export const cellAt = (uw: UnderworldState, i: number) => uw.cells[i] as Cell;
export const isWalkable = (uw: UnderworldState, i: number) => WALKABLE.has(uw.cells[i]);

function setCell(uw: UnderworldState, i: number, c: Cell): void {
  uw.cells = uw.cells.slice(0, i) + c + uw.cells.slice(i + 1);
}

function neighbors(i: number): number[] {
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
    const { x, y } = xy(i);
    let best = 99;
    for (const w of water) {
      const p = xy(w);
      best = Math.min(best, Math.abs(p.x - x) + Math.abs(p.y - y));
    }
    values[i] = Math.max(0, 1 - best / 6);
  }
  humidityCache = { key, values };
  return values;
}

// ---------- spillerens ordrer ----------

export function toggleMark(uw: UnderworldState, i: number): boolean {
  if (cellAt(uw, i) !== '#') return false;
  const at = uw.marks.indexOf(i);
  if (at >= 0) uw.marks.splice(at, 1);
  else uw.marks.push(i);
  return true;
}

/** Gør et gulvfelt til svampegulv (eller tilbage). */
export function toggleFungus(uw: UnderworldState, i: number): boolean {
  const c = cellAt(uw, i);
  if (c === '.') {
    setCell(uw, i, 'f');
    uw.mushrooms[i] = 0;
    return true;
  }
  if (c === 'f') {
    setCell(uw, i, '.');
    delete uw.mushrooms[i];
    return true;
  }
  return false;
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
    hunger: Math.floor(rng.next() * 20), mood: 80, striking: false,
  };
  uw.monsters.push(m);
  return m;
}

export function workFactor(m: Monster): number {
  return 0.4 + (0.6 * m.mood) / 100;
}

/** Bredde-først-søgning fra en celle over gulv. Returnerer forrige-celle-kort. */
function bfs(uw: UnderworldState, start: number): Int32Array {
  const prev = new Int32Array(uw.cells.length).fill(-2);
  prev[start] = -1;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    for (const n of neighbors(c)) {
      if (prev[n] !== -2 || !isWalkable(uw, n)) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  return prev;
}

function pathTo(prev: Int32Array, goal: number): number[] {
  const out: number[] = [];
  for (let c = goal; prev[c] !== -1; c = prev[c]) {
    if (prev[c] === -2) return [];
    out.unshift(c);
  }
  return out;
}

/** Nærmeste nåbare gulvcelle ved siden af målet (til at grave eller spise ved hjertet). */
function standNextTo(uw: UnderworldState, prev: Int32Array, target: number): number | null {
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

function chooseTask(uw: UnderworldState, m: Monster, ctx: UwContext): void {
  const def = MONSTERS[m.kind];
  const prev = bfs(uw, m.cell);
  const go = (type: TaskType, target: number, stand: number, time: number) => {
    m.task = { type, target, stage: 'go', timeLeft: time };
    m.path = pathTo(prev, stand);
  };

  if (m.hunger >= def.eatAt && ctx.stock() > 0) {
    const stand = standNextTo(uw, prev, heartCell(uw));
    if (stand !== null) return go('eat', heartCell(uw), stand, 10);
  }
  if (m.striking) return;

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
    if (job === 'dig') {
      let best = -1, stand = -1, bestLen = Infinity;
      for (const t of uw.marks) {
        if (claimed(uw, 'dig', t)) continue;
        const s = standNextTo(uw, prev, t);
        if (s === null) continue;
        const len = pathTo(prev, s).length;
        if (len < bestLen) [best, stand, bestLen] = [t, s, len];
      }
      if (best >= 0) return go('dig', best, stand, def.digMinutes ?? 60);
    }
    if (job === 'tend') {
      const options = Object.keys(uw.mushrooms).map(Number).filter((i) => prev[i] !== -2 && !claimed(uw, 'tend', i));
      if (options.length) {
        const t = options[Math.floor(ctx.rng.next() * options.length)];
        return go('tend', t, t, def.tendMinutes ?? 120);
      }
    }
  }
  // Intet at lave: slentre lidt rundt.
  const near: number[] = [];
  for (let i = 0; i < uw.cells.length; i++) if (prev[i] >= -1 && pathTo(prev, i).length <= 4) near.push(i);
  if (near.length) go('wander', -1, near[Math.floor(ctx.rng.next() * near.length)], 20 + ctx.rng.next() * 40);
}

function taskStillValid(uw: UnderworldState, t: Task): boolean {
  if (t.type === 'dig') return cellAt(uw, t.target) === '#' && uw.marks.includes(t.target);
  if (t.type === 'harvest' && t.stage !== 'return') return (uw.mushrooms[t.target] ?? 0) >= 1;
  if (t.type === 'tend') return cellAt(uw, t.target) === 'f';
  return true;
}

function finishTask(uw: UnderworldState, m: Monster, ctx: UwContext): void {
  const t = m.task!;
  const def = MONSTERS[m.kind];
  switch (t.type) {
    case 'dig':
      setCell(uw, t.target, '.');
      uw.marks = uw.marks.filter((i) => i !== t.target);
      if (ctx.isDay()) ctx.suspicion(balance.suspicion.digByDayAmount, 'Rystelser fra jorden ved højlys dag');
      break;
    case 'harvest': {
      uw.mushrooms[t.target] = 0;
      // Bær svampen hjem til hjertet.
      const stand = standNextTo(uw, bfs(uw, m.cell), heartCell(uw));
      if (stand !== null) {
        m.task = { ...t, stage: 'return', timeLeft: 0 };
        m.path = pathTo(bfs(uw, m.cell), stand);
        return;
      }
      ctx.changeStock(1);
      break;
    }
    case 'eat':
      if (ctx.stock() > 0) {
        ctx.changeStock(-1);
        m.hunger = Math.max(0, m.hunger - 60);
      }
      break;
  }
  void def;
  m.task = null;
}

function tickMonster(uw: UnderworldState, m: Monster, ctx: UwContext, minuteOfHour: number): void {
  const def = MONSTERS[m.kind];

  // Bevægelse
  if (m.path.length) {
    m.step += 1 / def.minutesPerCell;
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
    // Vælg ikke nyt job hvert minut – det er dyrt og ser nervøst ud.
    if ((minuteOfHour + m.uid * 7) % 5 === 0) chooseTask(uw, m, ctx);
    return;
  }
  if (!taskStillValid(uw, m.task)) {
    m.task = null;
    return;
  }
  if (m.task.stage === 'return') {
    ctx.changeStock(1);
    m.task = null;
    return;
  }
  m.task.stage = 'work';
  m.task.timeLeft -= m.task.type === 'wander' || m.task.type === 'eat' ? 1 : workFactor(m);
  if (m.task.timeLeft <= 0) finishTask(uw, m, ctx);
}

function hourly(uw: UnderworldState, ctx: UwContext): void {
  const h = humidity(uw);
  for (const m of uw.monsters) {
    const def = MONSTERS[m.kind];
    m.hunger = Math.min(100, m.hunger + def.hungerPerHour);
    if (m.hunger >= 90) m.mood -= balance.underworld.moodLossWhenStarving;
    else if (m.hunger < def.eatAt) m.mood += 1;
    const pref = def.prefers?.humidity;
    if (pref && (h[m.cell] < pref[0] || h[m.cell] > pref[1])) m.mood -= 1;
    m.mood = Math.max(0, Math.min(100, m.mood));
    const strike = m.mood < balance.underworld.strikeBelowMood;
    if (strike && !m.striking) ctx.log(`${m.name} (${def.name}) strejker! Sult og elendighed.`);
    if (!strike && m.striking) ctx.log(`${m.name} er tilbage på arbejde.`);
    m.striking = strike;
  }

  // Ved midnat: tiltrækkes nye monstre af de rette rum?
  if (ctx.hour() === 0) {
    for (const def of Object.values(MONSTERS)) {
      const a = def.attractedBy;
      if (!a || uw.monsters.some((m) => m.kind === def.id)) continue;
      const f = fungusStats(uw);
      if (f.cells >= a.fungusCells && f.humidity >= a.minHumidity) {
        const m = spawn(uw, def.id, ctx.rng);
        ctx.log(`${m.name} (${def.name}) er kravlet op gennem hjertets portal, lokket af det fugtige svampekammer.`);
      }
    }
  }
}

function growMushrooms(uw: UnderworldState): void {
  const h = humidity(uw);
  const base = 1 / (balance.underworld.mushroomBaseDays * 24 * 60);
  const auras = uw.monsters
    .filter((m) => MONSTERS[m.kind].aura && !m.striking)
    .map((m) => ({ ...xy(m.cell), ...MONSTERS[m.kind].aura! }));
  for (const key of Object.keys(uw.mushrooms)) {
    const i = Number(key);
    if (uw.mushrooms[i] >= 1) continue;
    const p = xy(i);
    const boost = auras.some((a) => Math.abs(a.x - p.x) + Math.abs(a.y - p.y) <= a.radius) ? 1 + auras[0].growth : 1;
    uw.mushrooms[i] = Math.min(1, uw.mushrooms[i] + base * (0.25 + h[i]) * boost);
  }
}

export function tickUnderworld(uw: UnderworldState, ctx: UwContext, minuteOfDay: number): void {
  if (minuteOfDay % 60 === 0) hourly(uw, ctx);
  growMushrooms(uw);
  for (const m of uw.monsters) tickMonster(uw, m, ctx, minuteOfDay % 60);
}
