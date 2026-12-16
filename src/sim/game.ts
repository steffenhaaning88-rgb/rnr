import cropsData from '../data/crops.json';
import balance from '../data/balance.json';
import { ClockState, MINUTES_PER_DAY, Phase, phaseAt } from './clock';
import { Emitter } from './events';
import { Rng } from './rng';
import { changeSuspicion, clamp, SuspicionState } from './suspicion';

export interface CropDef {
  id: string;
  name: string;
  daysToGrow: number;
  seedPrice: number;
  sellPrice: number;
  reputationOnSale: number;
}

export const CROPS: Record<string, CropDef> = Object.fromEntries(
  (cropsData as CropDef[]).map((c) => [c.id, c]),
);

export interface Plot {
  cropId: string | null;
  daysGrown: number;
  watered: boolean;
}

/** Al spiltilstand. Ren data, så den kan gemmes som JSON. */
export interface GameState {
  version: 1;
  seed: number;
  clock: ClockState;
  gold: number;
  reputation: number;
  suspicion: SuspicionState;
  plots: Plot[];
  inventory: Record<string, number>;
}

export type GameEvents = {
  hour: ClockState;
  phase: { phase: Phase; clock: ClockState };
  newDay: { day: number };
  suspicion: { amount: number; reason: string; value: number };
  threshold: { threshold: number };
  log: { text: string };
};

export function newGame(seed = 1): GameState {
  return {
    version: 1,
    seed,
    clock: { day: 1, minute: 6 * 60 },
    gold: balance.startGold,
    reputation: balance.startReputation,
    suspicion: { value: 0, tier: 0, history: [] },
    plots: Array.from({ length: balance.plotCount }, () => ({ cropId: null, daysGrown: 0, watered: false })),
    inventory: {},
  };
}

/**
 * Simulationen. Kender intet til Phaser – den kan køres i en test, et script eller spillet.
 */
export class Game {
  readonly events = new Emitter<GameEvents>();
  private rng: Rng;

  constructor(public state: GameState = newGame()) {
    this.rng = new Rng(state.seed);
  }

  get phase(): Phase {
    return phaseAt(this.state.clock.minute);
  }

  /** Spol tiden frem minut for minut og udløs events ved hver hel time og fase-skift. */
  advance(minutes: number): void {
    for (let i = 0; i < minutes; i++) {
      const c = this.state.clock;
      const prevPhase = phaseAt(c.minute);
      c.minute = (c.minute + 1) % MINUTES_PER_DAY;
      if (c.minute % 60 === 0) {
        this.onHour();
        this.events.emit('hour', { ...c });
      }
      const phase = phaseAt(c.minute);
      if (phase !== prevPhase) this.events.emit('phase', { phase, clock: { ...c } });
    }
  }

  /** Spring frem til næste morgen kl. 06:00 (praktisk i test og debug). */
  advanceToNextMorning(): void {
    const c = this.state.clock;
    const target = 6 * 60;
    const minutes = (target - c.minute + MINUTES_PER_DAY) % MINUTES_PER_DAY || MINUTES_PER_DAY;
    this.advance(minutes);
  }

  private onHour(): void {
    const c = this.state.clock;
    const hour = c.minute / 60;
    if (hour === 6) this.dawn();
    // Midt på natten: aktivitet i underverdenen kan give røg fra udluftningsskakten.
    // Midlertidig kilde, indtil underverdenen er bygget (trin 3).
    if (hour === 2 && this.rng.chance(balance.suspicion.nightSmokeChance)) {
      this.addSuspicion(balance.suspicion.nightSmokeAmount, 'Røg set fra en udluftningsskakt i nat');
    }
  }

  private dawn(): void {
    const s = this.state;
    s.clock.day += 1;

    // Afgrøder vokser kun, hvis de blev vandet i går.
    let neglected = 0;
    for (const p of s.plots) {
      if (!p.cropId) continue;
      if (p.watered) p.daysGrown += 1;
      else neglected += 1;
      p.watered = false;
    }
    if (neglected > 0) {
      this.addSuspicion(
        neglected * balance.suspicion.unwateredPlotAmount,
        `${neglected} uvandede marker – hvad laver landmanden egentlig?`,
      );
    }

    // Mistanke falder lidt hver dag, mere jo bedre omdømme.
    const decay = balance.suspicion.dailyDecayBase + s.reputation * balance.suspicion.dailyDecayPerReputation;
    this.addSuspicion(-decay, 'Hverdagen går sin gang (omdømme dæmper snak)');

    this.events.emit('newDay', { day: s.clock.day });
  }

  addSuspicion(amount: number, reason: string): void {
    const s = this.state;
    const crossed = changeSuspicion(s.suspicion, s.clock.day, amount, reason, balance.suspicion.thresholds);
    this.events.emit('suspicion', { amount, reason, value: s.suspicion.value });
    if (crossed !== null) this.events.emit('threshold', { threshold: crossed });
  }

  // ---- Spillerhandlinger. Returnerer en fejltekst eller null ved succes. ----

  plant(plotIndex: number, cropId: string): string | null {
    const p = this.state.plots[plotIndex];
    const crop = CROPS[cropId];
    if (!p || !crop) return 'Ukendt mark eller afgrøde';
    if (this.phase !== 'day') return 'Man planter ikke i mørke – det ser mistænkeligt ud';
    if (p.cropId) return 'Marken er allerede tilsået';
    if (this.state.gold < crop.seedPrice) return 'Ikke råd til frø';
    this.state.gold -= crop.seedPrice;
    Object.assign(p, { cropId, daysGrown: 0, watered: false });
    return null;
  }

  water(plotIndex: number): string | null {
    const p = this.state.plots[plotIndex];
    if (!p?.cropId) return 'Intet at vande';
    if (p.watered) return 'Allerede vandet i dag';
    p.watered = true;
    return null;
  }

  isRipe(plotIndex: number): boolean {
    const p = this.state.plots[plotIndex];
    return !!p?.cropId && p.daysGrown >= CROPS[p.cropId].daysToGrow;
  }

  harvest(plotIndex: number): string | null {
    const p = this.state.plots[plotIndex];
    if (!p?.cropId || !this.isRipe(plotIndex)) return 'Ikke moden endnu';
    this.state.inventory[p.cropId] = (this.state.inventory[p.cropId] ?? 0) + 1;
    Object.assign(p, { cropId: null, daysGrown: 0, watered: false });
    return null;
  }

  /** Sælg alt af en afgrøde på torvet. Ærligt landbrug giver omdømme. */
  sell(cropId: string): string | null {
    const n = this.state.inventory[cropId] ?? 0;
    if (n === 0) return 'Intet at sælge';
    if (this.phase !== 'day') return 'Torvet er lukket';
    const crop = CROPS[cropId];
    this.state.inventory[cropId] = 0;
    this.state.gold += n * crop.sellPrice;
    this.state.reputation = clamp(this.state.reputation + n * crop.reputationOnSale);
    this.events.emit('log', { text: `Solgte ${n} × ${crop.name} for ${n * crop.sellPrice} guld` });
    return null;
  }

  // ---- Gem / indlæs ----

  save(): string {
    // Gem RNG-tilstanden med, så et indlæst spil fortsætter præcis som før.
    return JSON.stringify({ ...this.state, seed: this.rng.state });
  }

  static load(json: string): Game {
    const state = JSON.parse(json) as GameState;
    if (state.version !== 1) throw new Error(`Ukendt gemt version: ${state.version}`);
    return new Game(state);
  }
}
