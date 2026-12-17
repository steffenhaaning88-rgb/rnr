import balance from '../data/balance.json';
import { CROPS, ITEMS } from './items';
import type { Game } from './game';
import { perk } from './village';

/**
 * Gården: årstider, vejr, høns, bier, vandingsanlæg og fiskeri.
 */
const SEASON_DAYS = balance.seasons.daysPerSeason;

export function season(day: number): number {
  return Math.floor(((day - 1) % (SEASON_DAYS * 4)) / SEASON_DAYS);
}

export function seasonName(day: number): string {
  return balance.seasons.names[season(day)];
}

export function inSeason(cropId: string, day: number): boolean {
  return (CROPS[cropId]?.seasons ?? [0, 1, 2, 3]).includes(season(day));
}

/** Når afgrøden at blive moden, før årstiden skifter til en, den ikke tåler? (uden gødning, vandet hver dag) */
export function ripensInTime(cropId: string, day: number): boolean {
  const c = CROPS[cropId];
  for (let d = day; d <= day + c.daysToGrow; d++) if (!inSeason(cropId, d)) return false;
  return true;
}

export interface FarmState {
  coop: boolean;
  hive: boolean;
  sprinkler: boolean;
  fishCaught: number;
  keyFound: boolean;
  /** Drivhus: de første 4 marker gror i alle årstider og tåler hagl. */
  greenhouse?: boolean;
  /** Lade: kompost af afgrøderester hver morgen. */
  barn?: boolean;
  /** Skjult kælderindgang: ingen kan se dig gå ned. */
  hiddenHatch?: boolean;
}

export const freshFarm = (): FarmState => ({ coop: false, hive: false, sprinkler: false, fishCaught: 0, keyFound: false });

/** Morgenens gøremål på gården (kaldes fra daggry, efter at afgrøderne er vokset). */
export function farmMorning(g: Game): void {
  const s = g.state;
  const f = s.farm;
  const day = s.clock.day;

  // Ny årstid: afgrøder, der ikke tåler den, visner.
  if (day > 1 && (day - 1) % SEASON_DAYS === 0) {
    let withered = 0;
    for (const [i, p] of s.plots.entries()) {
      if (p.cropId && !inSeason(p.cropId, day) && !g.inGreenhouse(i)) {
        Object.assign(p, { cropId: null, daysGrown: 0, watered: false, fertilized: false });
        withered++;
      }
    }
    g.events.emit('notice', {
      title: `${seasonName(day)} er kommet`,
      text:
        (withered ? `${withered} afgrøder tålte ikke den nye årstid og visnede. ` : '') +
        `Frø, der kan sås nu: ${Object.values(CROPS)
          .filter((c) => !c.special && inSeason(c.id, day))
          .map((c) => c.name.toLowerCase())
          .join(', ')}.` +
        (season(day) === 3 ? '\n\nVinteren er hård på marken – men nede i kælderen er der altid lunt.' : ''),
    });
  }

  // Regn (sandsynligheden afhænger af årstiden).
  s.weather = g.rngChance(balance.seasons.rainChance[season(day)]) ? 'rain' : 'sun';
  const autoWater = s.weather === 'rain' || f.sprinkler;
  if (autoWater) for (const p of s.plots) if (p.cropId) p.watered = true;
  if (s.weather === 'rain') g.events.emit('log', { text: 'Det regner i dag – markerne vander sig selv' });

  if (f.barn) g.inv.compost = (g.inv.compost ?? 0) + 2;
  if (f.coop) {
    const eggs = balance.farm.hens;
    g.inv.egg = (g.inv.egg ?? 0) + eggs;
  }
  if (f.hive) {
    const clover = s.plots.filter((p) => p.cropId === 'clover').length;
    const honey = Math.min(3, Math.ceil(clover / 2));
    if (honey) g.inv.honey = (g.inv.honey ?? 0) + honey;
  }
  // Lille Ida (6 hjerter) har fundet noget til dig.
  if (perk(g, 'ida', 6) && g.rngChance(0.5)) {
    const found = g.rngChance(0.5) ? 'crystal' : 'clover';
    g.inv[found] = (g.inv[found] ?? 0) + 1;
    g.events.emit('log', { text: `Lille Ida har lagt en ${ITEMS[found].name.toLowerCase().replace(/er$/, '')} på dit dørtrin` });
  }
}

export function sprinklerCost(g: Game): number {
  return perk(g, 'torben', 10) ? Math.round(balance.farm.sprinklerCost / 2) : balance.farm.sprinklerCost;
}

export type FarmThing = 'coop' | 'hive' | 'sprinkler' | 'greenhouse' | 'barn' | 'hiddenHatch';

export function farmThingCost(g: Game, what: FarmThing): number {
  const F = balance.farm;
  return { coop: F.coopCost, hive: F.hiveCost, sprinkler: sprinklerCost(g), greenhouse: F.greenhouseCost, barn: F.barnCost, hiddenHatch: F.hiddenHatchCost }[what];
}

export function buyFarmThing(g: Game, what: FarmThing): string | null {
  const f = g.state.farm;
  if (f[what]) return 'Det har du allerede';
  const cost = farmThingCost(g, what);
  if (g.state.gold < cost) return `Det koster ${cost} guld`;
  g.state.gold -= cost;
  f[what] = true;
  const name = {
    coop: 'Hønsehuset', hive: 'Bistadet', sprinkler: 'Vandingsanlægget', greenhouse: 'Drivhuset', barn: 'Laden', hiddenHatch: 'Den skjulte kælderindgang',
  }[what];
  g.events.emit('log', { text: `${name} er bygget (${cost} guld)` });
  return null;
}

/** Fisk i dammen en time. Måske bider der noget – måske noget helt andet. */
export function fish(g: Game): { item: string | null; text: string } | string {
  const s = g.state;
  if (g.phase === 'night') return 'Det er for mørkt til at fiske';
  g.advance(balance.fishing.minutes);
  const f = s.farm;
  f.fishCaught += 1;
  if (!f.keyFound && s.clock.day >= 3 && (f.fishCaught >= balance.fishing.keyAfter || g.rngChance(0.06))) {
    f.keyFound = true;
    g.inv.key = 1;
    return {
      item: 'key',
      text: 'Krogen sidder fast i noget tungt … Op kommer en rusten, ældgammel nøgle med et rødt hjerte indgraveret. Din grandonkels?',
    };
  }
  const r = g.rngNext();
  const item = r < 0.5 ? 'fish_small' : r < 0.8 ? 'fish_big' : null;
  if (!item) return { item: null, text: 'Ingen bid. Kun en gammel støvle.' };
  g.inv[item] = (g.inv[item] ?? 0) + 1;
  return { item, text: `Du fangede ${item === 'fish_big' ? 'en flot gedde' : 'en skalle'}!` };
}
