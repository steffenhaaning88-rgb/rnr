import cropsData from '../data/crops.json';
import itemsData from '../data/items.json';
import recipesData from '../data/recipes.json';
import trapsData from '../data/traps.json';

export type Buyer = 'stall' | 'freja' | 'torben';

export interface ItemDef {
  id: string;
  name: string;
  price: number;
  buyer: Buyer | null;
  reputation: number;
  suspicion: number;
  /** Antal der altid gemmes ved salg (fx til monstrene eller produktionen). */
  keep?: number;
}

export interface CropDef {
  id: string;
  name: string;
  daysToGrow: number;
  seedPrice: number;
  /** Årstider, hvor den kan sås og gro: 0 forår, 1 sommer, 2 efterår, 3 vinter. */
  seasons: number[];
  /** Særlige frø, der ikke kan købes (fx månerod fra Slægtens Løndom). */
  special?: boolean;
}

export interface RecipeDef {
  id: string;
  name: string;
  inputs: Record<string, number>;
  minutes: number;
  output: string;
  count: number;
  quality: boolean;
}

export interface TrapDef {
  id: 'spore' | 'vine' | 'honey' | 'pit';
  name: string;
  cost: Record<string, number>;
  sleepMinutes?: number;
  radius?: number;
  rootMinutes?: number;
  damagePerMinute?: number;
  slowMinutes?: number;
  stuckMinutes?: number;
  damage?: number;
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x])) as Record<string, T>;

export const ITEMS = byId(itemsData as unknown as ItemDef[]);
export const CROPS = byId(cropsData as unknown as CropDef[]);
export const RECIPES = byId(recipesData as unknown as RecipeDef[]);
export const TRAPS = byId(trapsData as unknown as TrapDef[]);
export const RECIPE_ORDER = (recipesData as unknown as RecipeDef[]).map((r) => r.id);

export const QUALITY_NAME = ['', 'sølv', 'guld', 'obsidian'];
