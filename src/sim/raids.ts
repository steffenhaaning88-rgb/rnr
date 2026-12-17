import heroesData from '../data/heroes.json';
import balance from '../data/balance.json';
import { ITEMS, TRAPS } from './items';
import { Rng } from './rng';
import {
  activeHeroes, bfs, dist, freeJail, Hero, stepCost, HERO_ARMOR, HERO_SLEEP, heartCell, ladderCell, pathTo, removeTrap, standNextTo, trapAt,
  UnderworldState, UwContext,
} from './underworld';

/**
 * Angreb: helte, der kommer ned gennem lemmen om natten.
 * Angreb varsles altid i forvejen – via rygter på kroen (designbeslutning fra whiteboardet).
 */
export interface HeroDef {
  id: string;
  name: string;
  hp: number;
  damagePerMinute: number;
  minutesPerCell: number;
  armor: number;
  disarmChance: number;
  goal: 'plunder' | 'steal';
  fleeBelow: number;
  /** Hvor længe søvn virker (1 = fuldt, 0.4 = paladinens hellige modstand). */
  sleepFactor: number;
  names: string[];
}

export const HEROES: Record<string, HeroDef> = Object.fromEntries((heroesData as unknown as HeroDef[]).map((h) => [h.id, h]));
for (const h of Object.values(HEROES)) {
  HERO_ARMOR[h.id] = h.armor;
  HERO_SLEEP[h.id] = h.sleepFactor;
}

export interface RaidState {
  /** Næste planlagte angreb: natten mellem `day` og `day + 1`, kl. 23. */
  pending: { day: number; party: string[]; known: boolean; named?: Array<{ slot: number; name: string; level: number }> } | null;
  active: boolean;
  /** Seneste rapport, vises for spilleren om morgenen. */
  report: string[] | null;
  history: number;
  /** Tidligste dag, et nyt angreb kan planlægges. */
  nextEarliest?: number;
  /** Helte, der slap væk – de kommer igen, stærkere. */
  nemeses?: Array<{ name: string; kind: string; level: number }>;
  /** Heltelaugets styrke: vokser, når helte forsvinder eller slipper væk med historier. */
  guild?: number;
  /** År 3: der er altid en paladin med. */
  alwaysPaladin?: boolean;
  /** Korstogets udfald: blev inkvisitoren stoppet? */
  finale?: 'won' | 'lost' | null;
}

export const NEMESIS_TITLE = ['', 'den Hævngerrige', 'den Arrede', 'den Ustoppelige'];

export function heroTitle(name: string, level: number): string {
  return level > 0 ? `${name} ${NEMESIS_TITLE[Math.min(3, level)]}` : name;
}

export function newRaidState(): RaidState {
  return { pending: null, active: false, report: null, history: 0 };
}

const R = balance.raids;

/** Kaldes ved daggry: skal der planlægges et nyt angreb? Rigdom tiltrækker eventyrere. */
export function maybeScheduleRaid(raid: RaidState, day: number, wealth: number, suspicion: number, rng: Rng, smaller = false): void {
  if (raid.pending || raid.active || day < R.firstDay || day < (raid.nextEarliest ?? 0)) return;
  const guild = raid.guild ?? 0;
  const chance = Math.min(R.maxChance + 0.15, R.baseChance + wealth / R.wealthDivisor + suspicion / 400 + guild * 0.02);
  if (!rng.chance(chance)) return;
  // År 2 og 3: større grupper.
  const yearBonus = day > 112 ? 2 : day > 56 ? 1 : 0;
  const size = Math.min(5, Math.max(1, (day < 8 ? 1 : day < 16 ? 2 : 3) + yearBonus + Math.min(2, Math.floor(guild / 5)) - (smaller ? 1 : 0)));
  const party: string[] = [];
  for (let i = 0; i < size; i++) party.push(rng.chance(0.5) ? 'warrior' : 'thief');
  // Ved høj mistanke sender byen en paladin med.
  if (suspicion >= 75 || raid.alwaysPaladin) party.push('paladin');
  raid.pending = { day: day + R.daysAhead, party, known: false };
  // En gammel fjende vender tilbage?
  const nem = raid.nemeses ?? [];
  if (nem.length && rng.chance(0.45)) {
    const n = nem[Math.floor(rng.next() * nem.length)];
    party[0] = n.kind;
    raid.pending.named = [{ slot: 0, name: n.name, level: n.level }];
  }
}

export function partyDescription(party: string[], named: Array<{ slot: number; name: string; level: number }> = []): string {
  const count: Record<string, number> = {};
  party.forEach((p, i) => {
    if (!named.some((n) => n.slot === i)) count[p] = (count[p] ?? 0) + 1;
  });
  const names = named.map((n) => `${heroTitle(n.name, n.level)} (${HEROES[party[n.slot]].name.toLowerCase()})`);
  const words = Object.entries(count).map(([k, n]) => {
    const name = HEROES[k].name.toLowerCase();
    const plural: Record<string, string> = { thief: 'tyve', warrior: 'krigere', paladin: 'paladiner' };
    return n === 1 ? `en ${name}` : `${n} ${plural[k]}`;
  });
  return [...names, ...words].join(' og ');
}

export function startRaid(raid: RaidState, uw: UnderworldState, rng: Rng, ctx: UwContext): void {
  if (!raid.pending) return;
  const ladder = ladderCell(uw);
  const used = new Set<string>();
  raid.pending.party.forEach((kind, slot) => {
    const def = HEROES[kind];
    const named = raid.pending!.named?.find((n) => n.slot === slot);
    const name = named?.name ?? def.names.filter((n) => !used.has(n))[Math.floor(rng.next() * def.names.length)] ?? def.names[0];
    used.add(name);
    const level = named?.level ?? 0;
    const hp = Math.round(def.hp * (1 + 0.35 * level));
    uw.heroes.push({
      uid: uw.nextUid++, kind, name, cell: ladder, from: ladder, step: 1, path: [], hp, maxHp: hp,
      asleep: 0, rooted: 0, bound: false, beaten: false, escaped: false, fleeing: false, loot: {}, goldTaken: 0, level,
    });
  });
  raid.pending = null;
  raid.active = true;
  ctx.log(`⚔ Eventyrere er kommet ned gennem lemmen!`);
}

function lootValue(id: string): number {
  return ITEMS[id]?.price ?? 0;
}

function heroAct(uw: UnderworldState, h: Hero, ctx: UwContext): void {
  const def = HEROES[h.kind];
  if (h.beaten || h.escaped || h.bound) return;
  if (h.hp <= 0) {
    h.beaten = true;
    h.path = [];
    ctx.log(`${h.name} (${def.name}) er slået bevidstløs`);
    return;
  }
  if (h.asleep > 0) {
    h.asleep--;
    if (h.asleep === 0) ctx.log(`${h.name} vågner med et snøft`);
    return;
  }
  if (h.rooted > 0) {
    h.rooted--;
    h.hp -= TRAPS.vine.damagePerMinute ?? 0;
  }

  // Angrib et monster ved siden af (kun bevidste monstre).
  const foe = uw.monsters.find((m) => !m.ko && dist(m.cell, h.cell) <= 1);
  if (foe) {
    foe.hp -= def.damagePerMinute * (1 + 0.25 * (h.level ?? 0));
    if (h.kind === 'thief' && !h.fleeing && h.hp < h.maxHp * 0.8) h.fleeing = true;
    return;
  }
  if (h.rooted > 0) return;

  if (!h.fleeing && h.hp < h.maxHp * def.fleeBelow) {
    h.fleeing = true;
    h.path = [];
    ctx.log(`${h.name} flygter!`);
  }

  // Bevægelse
  if (h.path.length) {
    if ((h.slowed ?? 0) > 0) h.slowed! -= 1;
    h.step += ((h.slowed ?? 0) > 0 ? 0.33 : 1) / (def.minutesPerCell * stepCost(h.cell, h.path[0]));
    if (h.step < 1) return;
    const next = h.path.shift()!;
    if (uw.monsters.some((m) => !m.ko && m.cell === next)) {
      h.path = [];
      h.step = 1;
      return;
    }
    h.from = h.cell;
    h.cell = next;
    h.step = 0;
    stepOnTrap(uw, h, ctx);
    if (h.fleeing && h.cell === ladderCell(uw)) {
      h.escaped = true;
      ctx.log(`${h.name} slap væk op gennem lemmen`);
    }
    return;
  }
  h.step = 1;

  const prev = bfs(uw, h.cell);
  if (h.fleeing) {
    h.path = pathTo(prev, ladderCell(uw));
    if (h.cell === ladderCell(uw)) h.escaped = true;
    return;
  }
  const heart = heartCell(uw);
  if (dist(h.cell, heart) <= 1) {
    // Ved hjertet: tyven stjæler, krigeren plyndrer guld.
    const inv = ctx.inv();
    if (def.goal === 'steal') {
      const goods = Object.keys(inv).filter((k) => (inv[k] ?? 0) > 0 && lootValue(k) > 0).sort((a, b) => lootValue(b) - lootValue(a));
      let taken = 0;
      for (const k of goods) {
        while (inv[k] > 0 && taken < 4) {
          inv[k]--;
          h.loot[k] = (h.loot[k] ?? 0) + 1;
          taken++;
        }
      }
      ctx.log(taken ? `${h.name} har stjålet ${taken} varer fra lageret!` : `${h.name} fandt intet at stjæle`);
    } else {
      const g = Math.min(100, Math.floor(ctx.gold() * 0.25));
      ctx.changeGold(-g);
      h.goldTaken += g;
      ctx.log(g ? `${h.name} plyndrer ${g} guld fra hjertets skattekiste!` : `${h.name} hugger forgæves efter hjertet`);
    }
    h.fleeing = true;
    return;
  }
  const stand = standNextTo(prev, heart);
  if (stand !== null) h.path = pathTo(prev, stand);
  else {
    // Ingen vej: gå mod nærmeste monster, ellers gå hjem.
    h.fleeing = true;
  }
}

function stepOnTrap(uw: UnderworldState, h: Hero, ctx: UwContext): void {
  const t = trapAt(uw, h.cell);
  if (!t) return;
  const def = HEROES[h.kind];
  if (def.disarmChance > 0 && ctx.rng.chance(def.disarmChance)) {
    removeTrap(uw, h.cell);
    ctx.log(`${h.name} opdagede og afmonterede en ${TRAPS[t.type].name.toLowerCase()}`);
    return;
  }
  removeTrap(uw, h.cell);
  if (t.type === 'honey') {
    h.slowed = TRAPS.honey.slowMinutes ?? 120;
    ctx.log(`${h.name} sidder fast i honning til anklerne`);
    return;
  }
  if (t.type === 'pit') {
    h.rooted = TRAPS.pit.stuckMinutes ?? 180;
    h.hp -= TRAPS.pit.damage ?? 15;
    h.path = [];
    ctx.log(`${h.name} falder ned i en faldlem!`);
    return;
  }
  if (t.type === 'spore') {
    const victims = activeHeroes(uw).filter((o) => dist(o.cell, h.cell) <= (TRAPS.spore.radius ?? 0));
    for (const v of victims) {
      v.asleep = Math.round((TRAPS.spore.sleepMinutes ?? 240) * HEROES[v.kind].sleepFactor);
      v.path = [];
    }
    ctx.log(`Spore-minen eksploderer i en sky af søvn – ${victims.map((v) => v.name).join(' og ')} falder om`);
  } else {
    h.rooted = TRAPS.vine.rootMinutes ?? 90;
    h.path = [];
    ctx.log(`Slyngplanten griber ${h.name}`);
  }
}

export function tickRaid(raid: RaidState, uw: UnderworldState, ctx: UwContext, day: number, minuteOfDay: number): void {
  // Et forældet angreb (natten er passeret uden at det startede) droppes.
  if (raid.pending && raid.pending.day < day) raid.pending = null;
  if (raid.pending && raid.pending.day === day && minuteOfDay === R.startHour * 60) startRaid(raid, uw, ctx.rng, ctx);
  if (!raid.active) return;
  for (const h of uw.heroes) heroAct(uw, h, ctx);
  // Slut, når ingen helte er aktive (alle bevidstløse, bundne, sovende til daggry eller væk) – afgøres ved daggry.
  if (minuteOfDay === 6 * 60 || activeHeroes(uw).every((h) => h.bound || h.beaten)) resolveRaid(raid, uw, ctx, day);
}

/** Afslut angrebet: hvad sker der med hver helt? */
export function resolveRaid(raid: RaidState, uw: UnderworldState, ctx: UwContext, day = 0): void {
  const S = R.suspicion;
  const lines: string[] = [];
  const inv = ctx.inv();
  raid.nemeses ??= [];
  for (const h of uw.heroes) {
    const def = HEROES[h.kind];
    const lvl = h.level ?? 0;
    const who = `${heroTitle(h.name, lvl)} (${def.name.toLowerCase()})`;
    const known = raid.nemeses.find((n) => n.name === h.name);
    if (h.kind === 'malthe') raid.finale = h.escaped ? 'lost' : 'won';
    if (h.escaped && h.kind !== 'malthe') {
      // Han kommer igen – stærkere og med en historie at fortælle i heltelauget.
      if (known) known.level = Math.min(3, known.level + 1);
      else raid.nemeses.push({ name: h.name, kind: h.kind, level: 1 });
      raid.guild = (raid.guild ?? 0) + 0.5;
      lines.push(`${h.name} svor at komme igen.`);
    } else {
      raid.nemeses = raid.nemeses.filter((n) => n.name !== h.name);
      if (h.beaten) raid.guild = (raid.guild ?? 0) + 1;
    }
    if (h.escaped) {
      const stolen = Object.values(h.loot).reduce((a, b) => a + b, 0);
      ctx.suspicion(S.escaped + (stolen ? S.thiefExtra : 0), `${h.name} fortæller på kroen om et rødt hjerte under din gård`);
      const took = [stolen ? `${stolen} varer` : '', h.goldTaken ? `${h.goldTaken} guld` : ''].filter(Boolean).join(' og ');
      lines.push(`${who} slap væk${took ? ` med ${took}` : ''}.`);
    } else if (h.beaten) {
      inv.gear = (inv.gear ?? 0) + 1;
      for (const [k, n] of Object.entries(h.loot)) inv[k] = (inv[k] ?? 0) + n;
      ctx.changeGold(h.goldTaken);
      const jail = freeJail(uw);
      if (jail !== null) {
        (uw.prisoners ??= []).push({ uid: h.uid, name: h.name, kind: h.kind, cell: jail, sinceDay: day });
        lines.push(`${who} blev overmandet og sidder nu i fangecellen. Hans våben ligger på dit lager.`);
      } else {
        ctx.suspicion(S.captured, `${h.name} er forsvundet sporløst`);
        ctx.stat('captured');
        lines.push(`${who} blev overmandet. Hans våben ligger nu på dit lager – smeden Torben spørger ikke.`);
      }
    } else {
      // Sovende eller bundet: Catch & Release – han vågner i skoven og tror, han er faret vild.
      for (const [k, n] of Object.entries(h.loot)) inv[k] = (inv[k] ?? 0) + n;
      ctx.changeGold(h.goldTaken);
      ctx.suspicion(S.released, `En forvirret ${def.name.toLowerCase()} vågnede i skoven`);
      ctx.stat('released');
      lines.push(`${who} blev båret ud i skoven, mens han sov. Han tror, han for vild. (Catch & Release)`);
    }
  }
  uw.heroes = [];
  for (const m of uw.monsters) if (m.task?.type === 'fight' || m.task?.type === 'bind') m.task = null;
  raid.active = false;
  raid.history += 1;
  raid.nextEarliest = day + R.cooldownDays;
  raid.report = lines;
}
