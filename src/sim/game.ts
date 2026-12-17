import npcData from '../data/npcs.json';
import balance from '../data/balance.json';
import { ClockState, MINUTES_PER_DAY, Phase, phaseAt } from './clock';
import { Emitter } from './events';
import { Buyer, CROPS, ITEMS, RECIPE_ORDER, TRAPS } from './items';
import { maybeScheduleRaid, newRaidState, partyDescription, RaidState, tickRaid } from './raids';
import { farmMorning, freshFarm, FarmState, inSeason, season } from './farm';
import { bridgeBuilderReached, currentGoal, GOALS, shadowLordReached } from './goals';
import { HAPPENING_BY_ID, pickHappening } from './happenings';
import { hasProject, isMarketDay, nextStory, townMorning, TownState } from './town';
import { Rng } from './rng';
import { changeSuspicion, clamp, SuspicionState } from './suspicion';
import { addFriendship, isDormant, Order, perk, runCharity, updateOrders } from './village';
import {
  benchAt, bfs, buildBench, buildJail, heartCell, Prisoner, isWalkable, ladderCell, migrateUnderworld, neighbors, setCell, newUnderworld, placeTrap, removeBench, removeTrap, spawn, tickUnderworld,
  UnderworldState, UwContext, newFloor, FLOOR_NAMES, UW_W, MONSTERS, fungusNeeded, fungusStats,
} from './underworld';

export { CROPS, ITEMS };

export interface NpcDef {
  id: string;
  name: string;
  reputationPerDailyTalk: number;
  schedule: { from: number; to: number };
  /** Kun ude, når mistanken er mindst så høj (fx Kaptajn Vagns natpatrulje). */
  minSuspicion?: number;
  service: 'rumors' | 'freja' | 'torben' | null;
  lines: { first: string[]; calm: string[]; wary: string[]; suspicious: string[]; rumor?: string[]; nothing?: string[] };
  loves?: string[];
  likes?: string[];
  dislikes?: string[];
  /** Fordele ved et antal hjerter, fx { "3": "Frø 10 % billigere" }. */
  perks?: Record<string, string>;
}

export const NPCS: Record<string, NpcDef> = Object.fromEntries((npcData as unknown as NpcDef[]).map((n) => [n.id, n]));

export interface NpcState {
  friendship: number;
  lastTalkDay: number;
  talks: number;
  lastGiftDay?: number;
}

export interface Plot {
  cropId: string | null;
  daysGrown: number;
  watered: boolean;
  fertilized?: boolean;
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
  npcs: Record<string, NpcState>;
  underworld: UnderworldState;
  raid: RaidState;
  /** Hvilket frø spilleren planter med (skiftes med Q). */
  seed_choice: string;
  farm: FarmState;
  /** Hvornår en handling sidst blev brugt (dag), fx bestikkelse og falske spor. */
  cooldowns?: Record<string, number>;
  orders?: Order[];
  nextOrderId?: number;
  /** Natten (dag), hvor monstrene laver hemmelig velgørenhed kl. 03. */
  charityNight?: number | null;
  /** Hvilken generation af slægten, der driver gården (1 = den første). */
  generation?: number;
  /** Statistik ved årets start – til årsopgørelsen. */
  yearStart?: Record<string, number>;
  /** Byens fælles byggeprojekter. */
  town?: TownState;
  /** Dybere etager (indeks 0 = etage 2). */
  floors?: UnderworldState[];
  /** Hjertets niveau: 1–3. Højere niveau = flere imps og adgang til dybere etager. */
  heartLevel?: number;
  /** Dagens hændelse, der venter på spillerens valg. */
  happening?: { id: string } | null;
  happeningsSeen?: Record<string, number>;
  lastHappening?: string;
  /** Inkvisitoren (år 2 og 3). */
  inquisitor?: { present: boolean; calmDays: number; visits: number };
  /** Dagens vejr. Regn vander markerne. */
  weather?: 'sun' | 'rain';
  /** Varslet inspektion fra Kaptajn Vagn (dag, kl. 12). */
  inspection?: { day: number } | null;
  gameOver?: boolean;
  /** Engangs-hændelser, fx om spilleren har set kælderen. */
  flags?: Record<string, boolean>;
  stats: Record<string, number>;
  goalsDone?: string[];
  /** Antal jordkøb på rådhuset. */
  landBought?: number;
}

export type GameEvents = {
  hour: ClockState;
  phase: { phase: Phase; clock: ClockState };
  newDay: { day: number };
  suspicion: { amount: number; reason: string; value: number };
  threshold: { threshold: number };
  log: { text: string };
  raidReport: { lines: string[] };
  notice: { title: string; text: string };
  happening: { id: string; title: string; text: string; choices: Array<{ label: string; disabled: boolean }> };
  goal: { text: string; reward: number };
  gameOver: { day: number };
  yearEnd: { year: number };
  finale: { title: string; text: string };
};

const freshPlot = (): Plot => ({ cropId: null, daysGrown: 0, watered: false });

export function newGame(seed = 1): GameState {
  const state: GameState = {
    version: 1,
    seed,
    clock: { day: 1, minute: 6 * 60 },
    gold: balance.startGold,
    reputation: balance.startReputation,
    suspicion: { value: 0, tier: 0, history: [] },
    plots: Array.from({ length: balance.plotCount }, freshPlot),
    inventory: { mushroom: balance.underworld.startMushrooms },
    npcs: freshNpcs(),
    underworld: newUnderworld(new Rng(seed + 1)),
    raid: newRaidState(),
    seed_choice: 'potato',
    stats: { earned: 0 },
    farm: freshFarm(),
    goalsDone: [],
    landBought: 0,
  };
  return state;
}

function freshNpcs(): Record<string, NpcState> {
  return Object.fromEntries(Object.keys(NPCS).map((id) => [id, { friendship: 0, lastTalkDay: 0, talks: 0 }]));
}

/** Opgraderer ældre gemte spil, så nye felter kommer med. */
export function migrate(state: GameState): GameState {
  const fresh = newGame(state.seed);
  state.npcs = { ...fresh.npcs, ...(state.npcs ?? {}) };
  if (!state.underworld) {
    state.underworld = fresh.underworld;
    state.inventory.mushroom = (state.inventory.mushroom ?? 0) + (fresh.inventory.mushroom ?? 0);
  }
  migrateUnderworld(state.underworld);
  for (const f of state.floors ?? []) migrateUnderworld(f);
  state.raid ??= newRaidState();
  state.seed_choice ??= 'potato';
  state.stats ??= fresh.stats;
  state.goalsDone ??= [];
  state.farm ??= freshFarm();
  state.landBought ??= 0;
  while (state.plots.length < fresh.plots.length) state.plots.push(freshPlot());
  return state;
}

/**
 * Simulationen. Kender intet til Phaser – den kan køres i en test, et script eller spillet.
 */
export class Game {
  readonly events = new Emitter<GameEvents>();
  readonly rng: Rng;
  private uwCtx: UwContext;

  constructor(public state: GameState = newGame()) {
    this.rng = new Rng(state.seed);
    this.uwCtx = {
      rng: this.rng,
      isDay: () => this.phase === 'day',
      hour: () => Math.floor(this.state.clock.minute / 60),
      inv: () => this.state.inventory,
      gold: () => this.state.gold,
      changeGold: (n) => (this.state.gold = Math.max(0, this.state.gold + n)),
      log: (text) => this.events.emit('log', { text }),
      suspicion: (amount, reason) => this.addSuspicion(amount, reason),
      stat: (name, n = 1) => (this.state.stats[name] = (this.state.stats[name] ?? 0) + n),
      dormant: () => isDormant(this),
    };
  }

  rngChance(p: number): boolean {
    return this.rng.chance(p);
  }

  rngNext(): number {
    return this.rng.next();
  }

  get phase(): Phase {
    return phaseAt(this.state.clock.minute);
  }

  get inv(): Record<string, number> {
    return this.state.inventory;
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
      tickUnderworld(this.state.underworld, this.uwCtx, c.minute);
      for (const f of this.state.floors ?? []) tickUnderworld(f, this.uwCtx, c.minute);
      const wasActive = this.state.raid.active;
      tickRaid(this.state.raid, this.state.underworld, this.uwCtx, this.raidDay(), c.minute);
      if (wasActive && !this.state.raid.active && this.state.raid.report) {
        this.events.emit('raidReport', { lines: this.state.raid.report });
        this.checkFinale();
      }
      const phase = phaseAt(c.minute);
      if (phase !== prevPhase) this.events.emit('phase', { phase, clock: { ...c } });
      if (c.minute % 10 === 0) this.checkGoals();
    }
  }

  /** Er det aktuelle mål klaret? Så giv belønningen og gå videre til det næste. */
  checkGoals(): void {
    const s = this.state;
    if (!s.flags?.ending) {
      const ending = shadowLordReached(s) ? 'shadow' : bridgeBuilderReached(s) ? 'bridge' : null;
      if (ending && !s.flags?.[ending]) {
        s.flags = { ...(s.flags ?? {}), [ending]: true };
        this.events.emit('notice', ENDINGS[ending]);
      }
    }
    for (let guard = 0; guard < GOALS.length; guard++) {
      const g = currentGoal(s);
      if (!g || !g.done(s)) return;
      s.goalsDone = [...(s.goalsDone ?? []), g.id];
      s.gold += g.reward;
      this.events.emit('goal', { text: g.text, reward: g.reward });
    }
  }

  isPlotLocked(i: number): boolean {
    const L = balance.land;
    return i >= L.startPlots + (this.state.landBought ?? 0) * L.plotsPerPurchase;
  }

  landPrice(): number | null {
    return balance.land.prices[this.state.landBought ?? 0] ?? null;
  }

  /** Køb mere jord på rådhuset. */
  buyLand(): string | null {
    const L = balance.land;
    const h = this.state.clock.minute / 60;
    if (h < L.openFrom || h >= L.openTo) return `Rådhuset har åbent kl. ${L.openFrom}–${L.openTo}`;
    const price = this.landPrice();
    if (price === null) return 'Der er ikke mere jord til salg';
    if (this.state.gold < price) return `Jorden koster ${price} guld`;
    this.state.gold -= price;
    this.state.landBought = (this.state.landBought ?? 0) + 1;
    this.events.emit('log', { text: `Du har købt ${L.plotsPerPurchase} marker mere for ${price} guld` });
    this.checkGoals();
    return null;
  }

  /** Angrebsnatten tilhører den dag, der begyndte kl. 06 (kl. 23 dag 5 = "dag 5"). */
  private raidDay(): number {
    return this.state.clock.day;
  }

  /** Spring frem til næste morgen kl. 06:00 (praktisk i test og debug). */
  advanceToNextMorning(): void {
    const c = this.state.clock;
    const target = 6 * 60;
    const minutes = (target - c.minute + MINUTES_PER_DAY) % MINUTES_PER_DAY || MINUTES_PER_DAY;
    this.advance(minutes);
  }

  private onHour(): void {
    const hour = this.state.clock.minute / 60;
    if (hour === 6) this.dawn();
    runCharity(this);
    this.inquisitorHearing();
    const insp = this.state.inspection;
    if (insp && insp.day === this.state.clock.day && hour === balance.inspection.hour) this.runInspection();
  }

  private dawn(): void {
    const s = this.state;
    s.clock.day += 1;

    let neglected = 0;
    for (const p of s.plots) {
      if (!p.cropId) continue;
      if (p.watered) p.daysGrown += 1 + (p.fertilized ? balance.farming.fertilizedExtraGrowth : 0);
      else neglected += 1;
      p.watered = false;
    }
    if (neglected > 0) {
      this.addSuspicion(
        neglected * balance.suspicion.unwateredPlotAmount,
        `${neglected} uvandede marker – hvad laver landmanden egentlig?`,
      );
    }

    const decay =
      balance.suspicion.dailyDecayBase +
      s.reputation * balance.suspicion.dailyDecayPerReputation +
      (perk(this, 'henrik', 10) ? 1 : 0) +
      (isDormant(this) ? balance.dormant.extraDecay : 0);
    const inqFactor = s.inquisitor?.present ? 0.5 : 1;
    this.addSuspicion(-decay * inqFactor, isDormant(this) ? 'Stille nætter – kælderen er i dvale' : 'Hverdagen går sin gang (omdømme dæmper snak)');

    if (s.clock.day % balance.tax.everyDays === 0) this.collectTax();
    farmMorning(this);
    for (const p of s.underworld.prisoners ?? []) {
      this.addSuspicion(balance.jail.dailySuspicion, `${p.name}s familie leder stadig efter ham`);
    }
    updateOrders(this, (item) => !CROPS[item] || inSeason(item, s.clock.day));
    townMorning(this);
    // Heltelauget glemmer langsomt.
    if (s.raid.guild) s.raid.guild = Math.max(0, s.raid.guild - 0.1);
    if (isMarketDay(this)) this.events.emit('log', { text: 'Markedsdag! Folk fra Lundby betaler 25 % mere i dag.' });
    this.yearMorning();
    // En hændelse, der ikke blev besvaret i går, afgøres med det sidste (forsigtige) valg.
    if (s.happening) this.resolveHappening(-1);
    const h = pickHappening(this);
    if (h) {
      s.happening = { id: h.id };
      s.lastHappening = h.id;
      this.events.emit('happening', {
        id: h.id,
        title: h.title,
        text: h.text(this),
        choices: h.choices(this).map((c) => ({ label: c.label, disabled: !!c.disabled })),
      });
    }
    if (s.clock.day % balance.festival.everyDays === 0) {
      this.events.emit('notice', {
        title: 'Høstfest i Solbakke!',
        text:
          'I dag er der høstfest på torvet. Giv Borgmester Henrik et græskar (F) for ekstra omdømme – ' +
          'byen elsker en landmand, der bidrager. Alle er glade, og ingen tænker på lyde om natten.',
      });
      this.addSuspicion(balance.festival.suspicion, 'Høstfest – byen har andet at tænke på');
    }
    const hadRaid = !!s.raid.pending;
    maybeScheduleRaid(s.raid, s.clock.day, this.wealth() * (hasProject(this, 'inn') ? 1.3 : 1), s.suspicion.value, this.rng, perk(this, 'astrid', 10));
    if (!hadRaid && s.raid.pending && perk(this, 'astrid', 3)) {
      s.raid.pending.known = true;
      this.events.emit('log', { text: `Kroejer Astrid sender bud: eventyrere er på vej (${partyDescription(s.raid.pending.party, s.raid.pending.named)})` });
    }
    this.events.emit('newDay', { day: s.clock.day });
  }

  /** Hvad skatten bliver på næste skattedag. */
  taxDue(): number {
    const T = balance.tax;
    const plots = balance.land.startPlots + (this.state.landBought ?? 0) * balance.land.plotsPerPurchase;
    const tax = T.base + plots * T.perPlot + Math.max(0, this.state.gold - T.freeGold) * T.rate;
    return Math.round(tax * (perk(this, 'henrik', 6) ? 0.75 : 1));
  }

  /** Skattedag: rådhuset tager sin del. Kan man ikke betale, bliver byen mistænksom. */
  private collectTax(): void {
    const due = this.taxDue();
    const s = this.state;
    if (s.gold >= due) {
      s.gold -= due;
      this.events.emit('log', { text: `Skattedag: ${due} guld til rådhuset` });
    } else {
      const paid = s.gold;
      s.gold = 0;
      this.addSuspicion(balance.tax.lateSuspicion, 'Landmanden kunne ikke betale sin skat – hvad bruger han pengene til?');
      this.events.emit('log', { text: `Skattedag: kun ${paid} af ${due} guld betalt` });
    }
  }

  /** Vælg i dagens hændelse. index -1 = det sidste valg. Returnerer udfaldets tekst. */
  resolveHappening(index: number): string {
    const s = this.state;
    if (!s.happening) return '';
    const h = HAPPENING_BY_ID[s.happening.id];
    s.happening = null;
    if (!h) return '';
    const choices = h.choices(this);
    const c = index < 0 ? choices[choices.length - 1] : choices[index];
    if (!c || c.disabled) return 'Det kunne du ikke.';
    s.happeningsSeen = { ...(s.happeningsSeen ?? {}), [h.id]: (s.happeningsSeen?.[h.id] ?? 0) + 1 };
    return c.run();
  }

  /** Hvilket år er vi i? (56 dage pr. år) */
  year(): number {
    return Math.floor((this.state.clock.day - 1) / (balance.seasons.daysPerSeason * 4)) + 1;
  }

  /** Årets gang: inkvisitoren kommer i år 2, går hvis byen falder til ro, og vender tilbage i år 3. */
  private yearMorning(): void {
    const s = this.state;
    const day = s.clock.day;
    const yearLen = balance.seasons.daysPerSeason * 4;
    const y = this.year();
    s.inquisitor ??= { present: false, calmDays: 0, visits: 0 };
    const inq = s.inquisitor;
    if ((day - 1) % yearLen === 0 && day > 1) {
      this.events.emit('yearEnd', { year: y - 1 });
      this.yearSummary(y - 1);
      if (y === 2 || y === 3) {
        inq.present = true;
        inq.calmDays = 0;
        inq.visits += 1;
        if (y === 3) s.raid.alwaysPaladin = true;
        this.events.emit('notice', {
          title: y === 2 ? 'En fremmed i Solbakke' : 'Inkvisitoren vender tilbage',
          text:
            y === 2
              ? 'En mand i grå kutte står på torvet. "Broder Malthe, inkvisitor. Jeg er her for at finde det onde, der lurer under jeres marker." Han kigger længe mod din gård.\n\n(Så længe han er her, falder mistanken langsommere, og hver uge holder han forhør. Holder du mistanken under 15 i en hel uge, rejser han.)'
              : 'Broder Malthe er tilbage – og denne gang har han paladiner med. "Jeg glemmer aldrig en lugt af svovl."\n\n(Alle angreb har nu en paladin med.)',
        });
      }
    }
    if (!inq.present) return;
    inq.calmDays = s.suspicion.value < 15 ? inq.calmDays + 1 : 0;
    if (inq.calmDays >= 7 && y === 2) {
      inq.present = false;
      this.events.emit('notice', {
        title: 'Inkvisitoren rejser',
        text: '"Måske tog jeg fejl," mumler Broder Malthe og rider ud af byen. Men han kigger sig tilbage over skulderen.',
      });
    }
  }

  private yearSummary(year: number): void {
    const s = this.state;
    const a = s.yearStart ?? {};
    const d = (k: string) => (s.stats[k] ?? 0) - (a[k] ?? 0);
    const next = [
      '',
      'År 2 bliver hårdere: heltelauget er blevet opmærksomt på Solbakke, grupperne bliver større – og der går rygter om en inkvisitor.',
      'År 3 er det sidste kapitel. Ur-porten dybt i Krystalgrotterne vågner. Her skal du træffe dit endelige valg.',
      'Historien er fortalt – men gården lever videre.',
    ][Math.min(3, year)];
    this.events.emit('notice', {
      title: `År ${year} er gået`,
      text:
        `Tjent: ${Math.round(d('earned'))} guld · eventyrere overmandet: ${d('captured')} · sluppet fri: ${d('released')} · ` +
        `monstre: ${this.allMonsters().length} · hjertets niveau: ${this.heartLevel()} · omdømme: ${Math.round(s.reputation)}.\n\n${next}`,
    });
    s.yearStart = { ...s.stats };
  }

  // ---- Finalen: Ur-porten ----

  /** Kan Ur-porten bruges? (år 3, og ikke allerede afgjort eller i gang) */
  gateStatus(): 'sealed' | 'open' | 'pending' | 'cooldown' | 'done' {
    const s = this.state;
    if (s.flags?.finished) return 'done';
    if (s.flags?.finalePending) return 'pending';
    if (this.year() < 3) return 'sealed';
    if ((s.stats.finaleRetry ?? 0) > s.clock.day) return 'cooldown';
    return 'open';
  }

  finaleRequirements(): Record<FinalePath, { ok: boolean; why: string }> {
    const s = this.state;
    const friends = ['henrik', 'astrid', 'freja', 'torben', 'ida', 'vagn'].filter((id) => (s.npcs[id]?.friendship ?? 0) >= 7).length;
    return {
      shadow: { ok: (s.stats.earned ?? 0) >= 8000 && s.suspicion.value < 50, why: '8.000 guld tjent i alt, mistanke under 50' },
      bridge: { ok: s.reputation >= 80 && friends >= 4 && (s.stats.released ?? 0) >= 3, why: 'omdømme 80, 4 venner (7♥), 3 × Catch & Release' },
      quiet: { ok: true, why: '' },
    };
  }

  /** Vælg slutningen ved Ur-porten. Skygge- og brobygger-vejen kalder korstoget frem. */
  chooseFinale(path: FinalePath): string | null {
    const s = this.state;
    if (this.gateStatus() !== 'open') return 'Porten er ikke klar';
    const req = this.finaleRequirements()[path];
    if (!req.ok) return `Endnu ikke: ${req.why}`;
    s.flags = { ...(s.flags ?? {}), [`path_${path}`]: true };
    if (path === 'quiet') {
      this.finishGame('quiet');
      return null;
    }
    if (s.raid.active) return 'Ikke midt i et angreb!';
    s.flags.finalePending = true;
    const tonight = s.clock.minute < 23 * 60 && s.clock.minute >= 6 * 60;
    s.raid.pending = {
      day: tonight ? s.clock.day : s.clock.day + 1,
      party: ['malthe', 'paladin', 'paladin', 'warrior'],
      known: true,
      named: [{ slot: 0, name: 'Broder Malthe', level: 0 }],
    };
    s.raid.finale = null;
    this.events.emit('notice', {
      title: 'Porten brøler',
      text:
        'Ur-porten flammer op i violet lys, og hele Solbakke ryster. Oppe på torvet råber Broder Malthe: "Nu! Nu har jeg beviset!"\n\n' +
        `${tonight ? 'I nat' : 'I morgen nat'} kommer korstoget: inkvisitoren selv, to paladiner og en kriger. Stop Broder Malthe, før han når hjertet – så er din vej sikret.`,
    });
    return null;
  }

  /** Efter korstoget: vundet eller tabt? */
  private checkFinale(): void {
    const s = this.state;
    if (!s.flags?.finalePending || !s.raid.finale) return;
    const won = s.raid.finale === 'won';
    s.raid.finale = null;
    s.flags = { ...s.flags, finalePending: false };
    const path: FinalePath = s.flags.path_shadow ? 'shadow' : 'bridge';
    if (won) {
      this.finishGame(path);
      return;
    }
    s.flags = { ...s.flags, path_shadow: false, path_bridge: false };
    s.stats.finaleRetry = s.clock.day + 7;
    this.addSuspicion(25, 'Broder Malthe slap væk og råber om djævle på torvet');
    this.events.emit('notice', {
      title: 'Korstoget mislykkedes – for jer begge',
      text: 'Broder Malthe slap væk i mørket. Porten lukker sig igen med et suk. Om en uge kan du prøve igen – hvis byen ikke kommer først.',
    });
  }

  private finishGame(path: FinalePath): void {
    const s = this.state;
    s.flags = { ...(s.flags ?? {}), finished: true, [`ending_${path}`]: true, ending: true };
    s.stats.endings = (s.stats.endings ?? 0) + 1;
    this.events.emit('finale', FINALES[path]);
  }

  inheritance(): number {
    return Math.max(100, Math.min(1000, Math.round(this.state.gold * 0.2)));
  }

  /** Næste generation: en ny gård med en lille arv fra den gamle. */
  nextGeneration(): GameState {
    const s = this.state;
    const fresh = newGame(Math.floor(this.rngNext() * 100000));
    const inheritance = this.inheritance();
    fresh.gold += inheritance;
    fresh.generation = (s.generation ?? 1) + 1;
    fresh.inventory.moonseed = (fresh.inventory.moonseed ?? 0) + 1;
    fresh.reputation = clamp(fresh.reputation + 10);
    const lastPath = (['shadow', 'bridge', 'quiet'] as FinalePath[]).find((p) => s.flags?.[`ending_${p}`]) ?? 'quiet';
    fresh.flags = { ...(fresh.flags ?? {}), [`ancestor_${lastPath}`]: true, intro: true };
    fresh.stats.inheritance = inheritance;
    return fresh;
  }

  /** Inkvisitorens ugentlige forhør (onsdag kl. 14). */
  private inquisitorHearing(): void {
    const s = this.state;
    if (!s.inquisitor?.present) return;
    if (s.clock.day % 7 !== 3 || s.clock.minute !== 14 * 60) return;
    const evidence = balance.inspection.evidence.filter((k) => (this.inv[k] ?? 0) > 0);
    if (s.suspicion.value >= 30 || evidence.length) {
      for (const k of evidence) this.inv[k] = 0;
      this.addSuspicion(s.flags?.vagnSworn ? 2 : 6, s.flags?.vagnSworn ? 'Forhøret – men Kaptajn Vagn står inde for dig' : 'Broder Malthes forhør: "De sveder, landmand."');
      this.events.emit('notice', {
        title: 'Forhør',
        text: `Broder Malthe stiller spørgsmål i en hel time.${evidence.length ? ' Han finder ' + evidence.map((k) => ITEMS[k].name.toLowerCase()).join(' og ') + ' og tager det med.' : ''} "Vi ses igen."`,
      });
    } else {
      this.addSuspicion(-3, 'Broder Malthes forhør fandt intet');
      this.events.emit('notice', { title: 'Forhør', text: '"Kartofler. Kun kartofler." Broder Malthe ser næsten skuffet ud.' });
    }
  }

  /** Hvor fristende er gården for eventyrere? Guld + varernes værdi. */
  wealth(): number {
    let w = this.state.gold;
    for (const [k, n] of Object.entries(this.state.inventory)) w += (ITEMS[k]?.price ?? 0) * n;
    return w;
  }

  addSuspicion(amount: number, reason: string): void {
    const s = this.state;
    if (s.gameOver) return;
    const crossed = changeSuspicion(s.suspicion, s.clock.day, amount, reason, balance.suspicion.thresholds);
    this.events.emit('suspicion', { amount, reason, value: s.suspicion.value });
    if (crossed === null) return;
    this.events.emit('threshold', { threshold: crossed });
    if (crossed === 50 && !s.inspection) {
      s.inspection = { day: s.clock.day + 1 };
      this.events.emit('notice', {
        title: 'Brev fra rådhuset',
        text:
          'Kære landmand. Af hensyn til byens tryghed aflægger Kaptajn Vagn Dem et venligt besøg i morgen kl. 12. ' +
          'Det er naturligvis bare en formalitet.\n– Borgmester Henrik\n\n(Sørg for, at der ikke ligger eliksirer eller heltevåben på lageret, når han kommer.)',
      });
    }
    if (crossed === 75) {
      this.events.emit('notice', {
        title: 'Uro i Solbakke',
        text: 'Elite-helte er slået lejr uden for byen. Næste gang eventyrere kommer, har de en paladin med – og paladiner sover ikke ret længe.',
      });
    }
    if (crossed === 100) {
      s.gameOver = true;
      this.events.emit('gameOver', { day: s.clock.day });
    }
  }

  /** Kaptajn Vagn kigger efter beviser. */
  private runInspection(): void {
    const s = this.state;
    const I = balance.inspection;
    s.inspection = null;
    const found = perk(this, 'vagn', 10) ? [] : I.evidence.filter((k) => (this.inv[k] ?? 0) > 0);
    if (found.length) {
      const n = found.reduce((a, k) => a + this.inv[k], 0);
      for (const k of found) this.inv[k] = 0;
      this.addSuspicion(I.foundSuspicion, `Kaptajn Vagn fandt ${n} mistænkelige ting på gården og tog dem med`);
      this.events.emit('notice', {
        title: 'Kaptajn Vagns inspektion',
        text: `"Hvad er DET her?" Kaptajn Vagn holder ${found.map((k) => ITEMS[k].name.toLowerCase()).join(' og ')} op mod lyset og tager det hele med. "Jeg holder øje med Dem."`,
      });
    } else {
      this.addSuspicion(I.cleanSuspicion, 'Kaptajn Vagns inspektion fandt intet');
      s.reputation = clamp(s.reputation + I.cleanReputation);
      this.events.emit('notice', {
        title: 'Kaptajn Vagns inspektion',
        text: '"Kartofler, kartofler og … flere kartofler." Kaptajn Vagn ser næsten skuffet ud. "Alt i orden. Undskyld ulejligheden."',
      });
    }
  }

  /** Frøpris – stiger, når byen er mistænksom. */
  seedPrice(cropId: string): number {
    let price = CROPS[cropId].seedPrice;
    if (this.state.suspicion.value >= 25) price *= balance.suspicion.seedPriceFactorAt25;
    if (perk(this, 'henrik', 3)) price *= 0.9;
    return Math.ceil(price);
  }

  // ---- Landbrug ----

  cycleSeed(): string {
    const ids = this.plantable();
    if (!ids.length) return this.state.seed_choice;
    this.state.seed_choice = ids[(ids.indexOf(this.state.seed_choice) + 1) % ids.length];
    return this.state.seed_choice;
  }

  /** De fire første marker står i drivhuset, hvis det er bygget. */
  inGreenhouse(plotIndex: number): boolean {
    return !!this.state.farm.greenhouse && plotIndex < 4;
  }

  /** Frø, der kan sås lige nu (årstid – alle i drivhuset – og særlige frø kun hvis man har dem). */
  plantable(): string[] {
    const day = this.state.clock.day;
    return Object.values(CROPS)
      .filter((c) => (inSeason(c.id, day) || this.state.farm.greenhouse) && (!c.special || (this.inv.moonseed ?? 0) > 0))
      .map((c) => c.id);
  }

  plant(plotIndex: number, cropId = this.state.seed_choice): string | null {
    const p = this.state.plots[plotIndex];
    const crop = CROPS[cropId];
    if (!p || !crop) return 'Ukendt mark eller afgrøde';
    if (this.isPlotLocked(plotIndex)) return 'Den jord er ikke din endnu – køb den på rådhuset';
    if (!inSeason(cropId, this.state.clock.day) && !this.inGreenhouse(plotIndex)) return `${crop.name} kan ikke sås om ${['foråret', 'sommeren', 'efteråret', 'vinteren'][season(this.state.clock.day)]}`;
    if (crop.special) {
      if ((this.inv.moonseed ?? 0) < 1) return 'Du har ingen ældgamle frø';
      if (this.phase !== 'day') return 'Man planter ikke i mørke – det ser mistænkeligt ud';
      if (p.cropId) return 'Marken er allerede tilsået';
      this.inv.moonseed -= 1;
      Object.assign(p, freshPlot(), { cropId });
      return null;
    }
    if (this.phase !== 'day') return 'Man planter ikke i mørke – det ser mistænkeligt ud';
    if (p.cropId) return 'Marken er allerede tilsået';
    const price = this.seedPrice(cropId);
    if (this.state.gold < price) return 'Ikke råd til frø';
    this.state.gold -= price;
    Object.assign(p, freshPlot(), { cropId });
    return null;
  }

  water(plotIndex: number): string | null {
    const p = this.state.plots[plotIndex];
    if (!p?.cropId) return 'Intet at vande';
    if (p.watered) return 'Allerede vandet i dag';
    p.watered = true;
    return null;
  }

  /** Gød en mark med svampekompost fra kælderen: vokser en dag ekstra pr. vanding. */
  fertilize(plotIndex: number): string | null {
    const p = this.state.plots[plotIndex];
    if (!p?.cropId) return 'Plant noget først';
    if (p.fertilized) return 'Allerede gødet';
    if ((this.inv.compost ?? 0) < 1) return 'Ingen svampekompost – lav den ved en destillerkolbe';
    this.inv.compost -= 1;
    p.fertilized = true;
    return null;
  }

  isRipe(plotIndex: number): boolean {
    const p = this.state.plots[plotIndex];
    return !!p?.cropId && p.daysGrown >= CROPS[p.cropId].daysToGrow;
  }

  harvest(plotIndex: number): string | null {
    const p = this.state.plots[plotIndex];
    if (!p?.cropId || !this.isRipe(plotIndex)) return 'Ikke moden endnu';
    this.inv[p.cropId] = (this.inv[p.cropId] ?? 0) + 1;
    Object.assign(p, freshPlot());
    return null;
  }

  // ---- Handel ----

  /** Sælg en vare (behold evt. `keep` stk.). Ærligt landbrug giver omdømme; eksotiske varer giver mistanke. */
  sell(itemId: string, keep = ITEMS[itemId]?.keep ?? 0): string | null {
    return this.sellN(itemId, Math.max(0, (this.inv[itemId] ?? 0) - keep));
  }

  /** Pris pr. stk. – venskab med køberen kan give mere. */
  price(itemId: string): number {
    const item = ITEMS[itemId];
    let f = 1;
    if (item.buyer === 'freja') f += perk(this, 'freja', 6) ? 0.2 : perk(this, 'freja', 3) ? 0.1 : 0;
    if (item.buyer === 'torben' && perk(this, 'torben', 3)) f += 0.15;
    if ((item.buyer === 'stall' || item.buyer === 'freja') && isMarketDay(this)) f += 0.25;
    return Math.round(item.price * f);
  }

  /** Sælg præcis n stk. af en vare. */
  sellN(itemId: string, n: number): string | null {
    const item = ITEMS[itemId];
    if (!item) return 'Ukendt vare';
    n = Math.min(n, this.inv[itemId] ?? 0);
    if (n <= 0) return 'Intet at sælge';
    if (this.phase !== 'day') return 'Der er lukket';
    this.inv[itemId] -= n;
    const earned = n * this.price(itemId);
    this.state.gold += earned;
    this.state.stats.earned += earned;
    if (item.buyer === 'freja') this.state.stats.soldFreja = (this.state.stats.soldFreja ?? 0) + n;
    this.state.reputation = clamp(this.state.reputation + n * item.reputation);
    this.events.emit('log', { text: `Solgte ${n} × ${item.name} for ${earned} guld` });
    if (item.suspicion > 0) {
      const factor = item.buyer === 'freja' && perk(this, 'freja', 10) ? 0.5 : 1;
      this.addSuspicion(n * item.suspicion * factor, `Solgte ${n} ${item.name.toLowerCase()} – hvor kommer de fra?`);
    }
    return null;
  }

  /** Hvad vil en køber tage imod lige nu? */
  sellable(buyer: Buyer): Array<{ id: string; n: number; total: number }> {
    return Object.values(ITEMS)
      .filter((i) => i.buyer === buyer)
      .map((i) => {
        const n = Math.max(0, (this.inv[i.id] ?? 0) - (i.keep ?? 0));
        return { id: i.id, n, total: n * this.price(i.id) };
      })
      .filter((x) => x.n > 0);
  }

  sellAllTo(buyer: Buyer): number {
    let total = 0;
    for (const x of this.sellable(buyer)) {
      if (this.sell(x.id) === null) total += x.total;
    }
    return total;
  }

  // ---- NPC'er ----

  isNpcOut(npcId: string): boolean {
    const n = NPCS[npcId];
    if (!n) return false;
    if (n.minSuspicion !== undefined && this.state.suspicion.value < n.minSuspicion) return false;
    if (npcId === 'ida' && this.state.flags?.[`idaAway${this.state.clock.day}`]) return false;
    if (npcId === 'malthe' && !this.state.inquisitor?.present) return false;
    // Skolen: Ida er i skole på hverdage kl. 9–14.
    if (npcId === 'ida' && hasProject(this, 'school') && this.state.clock.day % 7 < 5 && this.state.clock.minute < 14 * 60) return false;
    const h = this.state.clock.minute / 60;
    const { from, to } = n.schedule;
    return from < to ? h >= from && h < to : h >= from || h < to; // skema hen over midnat
  }

  /** Giv Lille Ida slik – så løber hun hjem for i dag. */
  giveCandy(): string | null {
    const c = balance.social.candyCost;
    if (this.state.gold < c) return `Slik koster ${c} guld`;
    this.state.gold -= c;
    this.state.flags = { ...(this.state.flags ?? {}), [`idaAway${this.state.clock.day}`]: true };
    return null;
  }

  /** Spilleren gik ned gennem lemmen – så nogen det? */
  witnessHatch(seenBy: string[]): void {
    const S = balance.social;
    if (this.state.farm.hiddenHatch) return;
    if (seenBy.includes('malthe')) this.addSuspicion(8, 'Broder Malthe så dig gå ned i en skjult lem');
    if (seenBy.includes('vagn') && !perk(this, 'vagn', 10)) this.addSuspicion(S.seenByVagn, 'Kaptajn Vagn så dig forsvinde ned i en lem');
    if (seenBy.includes('ida') && !perk(this, 'ida', 3)) this.addSuspicion(S.seenByIda, 'Lille Ida fortæller alle om lemmen ved dit hus');
  }

  /** Tal med en NPC. Første samtale hver dag giver omdømme. Handlende NPC'er køber dine varer. */
  talk(npcId: string): { name: string; line: string } {
    const def = NPCS[npcId];
    const s = this.state;
    const npc = (s.npcs[npcId] ??= { friendship: 0, lastTalkDay: 0, talks: 0 });
    const pick = (pool: string[]) => pool[npc.talks % pool.length];
    let line: string;
    if (npc.talks === 0) line = pick(def.lines.first);
    else if (def.service === 'rumors' && s.raid.pending && s.raid.pending.day - s.clock.day <= 1) {
      // Rygtet kommer dagen før eller samme dag.
      const p = s.raid.pending;
      const when = p.day === s.clock.day ? 'i nat' : 'i morgen nat';
      line = pick(def.lines.rumor!).replace('{party}', capitalize(partyDescription(p.party, p.named))).replace('{when}', when);
      p.known = true;
    } else if (s.suspicion.value >= 50) line = pick(def.lines.suspicious);
    else if (s.suspicion.value >= 25) line = pick(def.lines.wary);
    else line = pick(def.lines.calm);

    npc.talks += 1;
    if (npc.lastTalkDay !== s.clock.day) {
      npc.lastTalkDay = s.clock.day;
      addFriendship(this, npcId, balance.friendship.talk);
      s.reputation = clamp(s.reputation + def.reputationPerDailyTalk);
      this.events.emit('log', { text: `En hyggelig snak med ${def.name} (+omdømme)` });
    }
    const story = nextStory(this, npcId);
    if (story) this.events.emit('notice', story);
    return { name: def.name, line };
  }

  rumorCost(): number {
    return perk(this, 'astrid', 6) ? Math.round(balance.social.rumorCost / 2) : balance.social.rumorCost;
  }

  /** Betal Astrid for at sprede et falsk rygte. */
  buyRumor(): string | null {
    const S = balance.social;
    if (this.state.suspicion.value <= 0) return 'Ingen snak at kvæle';
    const cost = this.rumorCost();
    if (this.state.gold < cost) return `Det koster ${cost} guld`;
    this.state.gold -= cost;
    this.addSuspicion(S.rumorSuspicion, 'Astrid fortæller alle, at lyden om natten er grævlinger');
    return null;
  }

  /** Den etage, spilleren står på (0 = kælderen). Gemmes ikke – man starter altid ved stigen. */
  floor = 0;

  get uw(): UnderworldState {
    return this.floor === 0 ? this.state.underworld : this.state.floors![this.floor - 1];
  }

  allFloors(): UnderworldState[] {
    return [this.state.underworld, ...(this.state.floors ?? [])];
  }

  allMonsters() {
    return this.allFloors().flatMap((f) => f.monsters);
  }

  heartLevel(): number {
    return this.state.heartLevel ?? 1;
  }

  maxImps(): number {
    return balance.heart.levels[this.heartLevel() - 1].maxImps;
  }

  upgradeCost(): number | null {
    const next = balance.heart.levels[this.heartLevel()];
    return next ? next.cost : null;
  }

  /** Fodr hjertet med guld, så det vokser: flere imps og en ny etage. */
  upgradeHeart(): string | null {
    const cost = this.upgradeCost();
    if (cost === null) return 'Hjertet kan ikke vokse mere';
    if (this.state.gold < cost) return `Det koster ${cost} guld at fodre hjertet`;
    this.state.gold -= cost;
    this.state.heartLevel = this.heartLevel() + 1;
    const lvl = this.state.heartLevel;
    this.events.emit('notice', {
      title: `Hjertet vokser (niveau ${lvl})`,
      text:
        lvl === 2
          ? 'Hjertet sluger guldet og banker så hårdt, at jorden ryster. Langt nede i den sydlige gang knager det: seglet på den gamle trappe er brudt. Glødehulerne venter.\n\n(Plads til flere imps. Trappen nederst i kælderen kan nu bruges.)'
          : 'Hjertet gløder hvidglødende. Dybt i Glødehulerne smelter et ældgammelt segl: vejen til Krystalgrotterne er åben.\n\n(Plads til endnu flere imps. Trappen i Glødehulernes nordøstlige hjørne kan bruges.)',
    });
    this.state.stats.heartLevel = lvl;
    return null;
  }

  /** Gå ned ad en trappe. Den nye etage skabes første gang, man går ned. */
  descend(): string | null {
    const depth = this.floor + 2;
    if (depth > 3) return 'Der er ikke længere ned';
    if (this.heartLevel() < depth) return 'Seglet på trappen holder. Hjertet er ikke stærkt nok endnu (opgradér det ved hjertet).';
    this.state.floors ??= [];
    if (!this.state.floors[depth - 2]) {
      this.state.floors[depth - 2] = newFloor(depth, this.rng);
      this.events.emit('notice', {
        title: FLOOR_NAMES[depth - 1],
        text:
          depth === 2
            ? 'Hedebølgen slår dig i ansigtet. Lava bobler i revnerne, og klippen er fuld af rustrød jernmalm. Ved trappen pulserer en hjertesplint – her kan monstrene spise.\n\nSvampekamre nær lavaen gror glødepeber i stedet for svampe. Et sted mod sydøst skulle der ligge en gammel krypt …'
            : 'Vand drypper fra loftet. Overalt glimter ædelstensgeoder i klippen, og fugten får svampene til at gro som aldrig før. Dybest inde, bag tykke mure, står noget meget gammelt og venter.',
      });
    }
    this.floor = depth - 1;
    return null;
  }

  ascend(): void {
    if (this.floor > 0) this.floor -= 1;
  }

  /** Flyt et monster fra en anden etage hen til spilleren (hjertet eller hjertesplinten). */
  summon(uid: number): string | null {
    const here = this.uw;
    const from = this.allFloors().find((f) => f !== here && f.monsters.some((m) => m.uid === uid));
    if (!from) return null;
    if (this.state.raid.active) return 'Ikke midt i et angreb!';
    const m = from.monsters.find((x) => x.uid === uid)!;
    from.monsters = from.monsters.filter((x) => x !== m);
    const stand = neighbors(heartCell(here)).find((n) => isWalkable(here, n)) ?? ladderCell(here) + UW_W;
    Object.assign(m, { uid: here.nextUid++, cell: stand, from: stand, path: [], task: null, step: 1 });
    here.monsters.push(m);
    this.events.emit('log', { text: `${m.name} tramper ${from.depth && from.depth > (here.depth ?? 1) ? 'op' : 'ned'} ad trappen.` });
    return null;
  }

  /** Sporeknop: dyrk en ny Myconid frem ved hjertet, når svampekammeret er stort nok. */
  sporeBudStatus(): { ok: boolean; text: string } {
    const uw = this.uw;
    const a = MONSTERS.myconid.attractedBy!;
    const count = uw.monsters.filter((m) => m.kind === 'myconid').length;
    if (!(a.depths ?? [1]).includes(uw.depth ?? 1)) return { ok: false, text: 'Her er for varmt til svampevenner' };
    if (count >= (a.max ?? 1)) return { ok: false, text: `Der er ${count} svampevenner på etagen – flere er der ikke plads til` };
    const need = fungusNeeded(a, count);
    const have = fungusStats(uw).cells;
    if (have < need) return { ok: false, text: `Sporeknop: kræver ${need} svampefelter på etagen (har ${have})` };
    return { ok: true, text: `Plant en sporeknop: ny svampeven (${balance.underworld.sporeBudCost} guld + 5 svampe)` };
  }

  buySporeBud(): string | null {
    const st = this.sporeBudStatus();
    if (!st.ok) return st.text;
    const cost = balance.underworld.sporeBudCost;
    if (this.state.gold < cost) return `Det koster ${cost} guld`;
    if ((this.inv.mushroom ?? 0) < 5) return 'Sporeknoppen skal bruge 5 svampe at gro i';
    this.state.gold -= cost;
    this.inv.mushroom -= 5;
    const m = spawn(this.uw, 'myconid', this.rng);
    this.events.emit('log', { text: `Sporeknoppen ved hjertet springer ud: ${m.name} (Myconid) vralter ud i verden` });
    return null;
  }

  /** Væk vampyren i krypten med tre blodroer. */
  awakenVampire(cell: number): string | null {
    const uw = this.uw;
    if (uw.cells[cell] !== 'v') return null;
    if (this.allMonsters().some((m) => m.kind === 'vampire')) return 'Sarkofagen er tom. Greven er allerede vågen.';
    if ((this.inv.beet ?? 0) < 3) return 'Låget er ridset med ét ord: BLOD. Måske tre blodroer kunne gøre det?';
    this.inv.beet -= 3;
    const m = spawn(uw, 'vampire', this.rng);
    const stand = neighbors(cell).find((n) => isWalkable(uw, n));
    if (stand !== undefined) Object.assign(m, { cell: stand, from: stand });
    this.events.emit('notice', {
      title: 'Vampyren vågner',
      text: `Låget glider til side. ${m.name} sætter sig op, drikker de tre blodroer i én slurk og smiler. "Endelig noget at bide i. Jeg vogter Deres hjerte – om natten. Om dagen sover jeg."\n\n(Vampyren kæmper hårdt, men kun om natten. Han spiser blodroer. Kald ham op til kælderen ved hjertet, så han kan møde eventyrerne.)`,
    });
    return null;
  }

  impCost(): number {
    const imps = this.allMonsters().filter((m) => m.kind === 'imp').length;
    return balance.underworld.impBaseCost + Math.max(0, imps - balance.underworld.startImps) * balance.underworld.impCostStep;
  }

  /** Lok en ny imp op gennem hjertet med en bunke guld. */
  recruitImp(): string | null {
    const uw = this.uw;
    const imps = this.allMonsters().filter((m) => m.kind === 'imp').length;
    if (imps >= this.maxImps()) return this.upgradeCost() !== null ? 'Hjertet kan ikke huse flere imps – fodr det med guld, så det vokser' : 'Hjertet kan ikke huse flere imps';
    const cost = this.impCost();
    if (this.state.gold < cost) return `En ny imp koster ${cost} guld`;
    this.state.gold -= cost;
    const m = spawn(uw, 'imp', this.rng);
    this.events.emit('log', { text: `${m.name} kravler grinende op af hjertet. Velkommen!` });
    return null;
  }

  sleep(): string | null {
    const h = this.state.clock.minute / 60;
    if (h >= 6 && h < 18) return 'Det er for tidligt at gå i seng – folk ville undre sig';
    if (this.state.raid.active) return 'Du kan ikke sove med eventyrere i kælderen!';
    // Sov til morgen – men vågn, hvis et angreb begynder (kl. 23).
    const pending = this.state.raid.pending;
    const c = this.state.clock;
    if (pending && pending.day === c.day && c.minute < 23 * 60 && c.minute >= 18 * 60) {
      this.advance(23 * 60 - c.minute);
      return null;
    }
    this.advanceToNextMorning();
    return null;
  }

  // ---- Kælderen: byggeri og fælder ----

  buildBench(cell: number): string | null {
    const err = buildBench(this.uw, cell, this.state.gold);
    if (!err) this.state.gold -= balance.underworld.benchCost;
    return err;
  }

  removeBench(cell: number): boolean {
    const ok = removeBench(this.uw, cell);
    if (ok) this.state.gold += Math.floor(balance.underworld.benchCost / 2);
    return ok;
  }

  /** Skift opskrift på en kolbe: Eliksir → Kompost → Slukket. */
  cycleRecipe(cell: number): string | null {
    const b = benchAt(this.uw, cell);
    if (!b) return null;
    if (b.paid) return 'Kolben er midt i en portion – vent til den er færdig';
    const order: Array<string | null> = [...RECIPE_ORDER, null];
    b.recipe = order[(order.indexOf(b.recipe) + 1) % order.length];
    return null;
  }

  placeTrap(cell: number, type: 'spore' | 'vine' | 'honey' | 'pit'): string | null {
    const cost = TRAPS[type].cost;
    for (const [k, n] of Object.entries(cost)) {
      const have = k === 'gold' ? this.state.gold : (this.inv[k] ?? 0);
      if (have < n) return `${TRAPS[type].name} kræver ${n} ${k === 'gold' ? 'guld' : ITEMS[k].name.toLowerCase()}`;
    }
    const err = placeTrap(this.uw, cell, type);
    if (err) return err;
    for (const [k, n] of Object.entries(cost)) {
      if (k === 'gold') this.state.gold -= n;
      else this.inv[k] -= n;
    }
    return null;
  }

  /** Fjern en fælde og få halvdelen af prisen tilbage. */
  removeTrap(cell: number): boolean {
    const t = removeTrap(this.uw, cell);
    if (!t) return false;
    for (const [k, n] of Object.entries(TRAPS[t.type].cost)) {
      const back = Math.floor(n / 2);
      if (k === 'gold') this.state.gold += back;
      else this.inv[k] = (this.inv[k] ?? 0) + back;
    }
    return true;
  }

  /** Byg en fangecelle i kælderen. */
  buildJail(cell: number): string | null {
    if (this.floor > 0) return 'Fangeceller hører hjemme i kælderen, hvor heltene kommer';
    const err = buildJail(this.uw, cell, this.state.gold);
    if (!err) this.state.gold -= balance.underworld.jailCost;
    return err;
  }

  prisonerAt(cell: number): Prisoner | undefined {
    return (this.uw.prisoners ?? []).find((p) => p.cell === cell);
  }

  /** Løsepenge: fangen sendes hjem, familien betaler – men byen hører om det. */
  ransom(cell: number): string | null {
    const p = this.prisonerAt(cell);
    if (!p) return 'Cellen er tom';
    const J = balance.jail;
    if (this.phase === 'night') return 'Løsepenge forhandles ikke om natten';
    const amount = Math.round(J.ransomMin + this.rng.next() * (J.ransomMax - J.ransomMin));
    this.state.gold += amount;
    this.state.stats.earned += amount;
    this.uw.prisoners = (this.uw.prisoners ?? []).filter((x) => x !== p);
    this.addSuspicion(J.ransomSuspicion, `${p.name}s familie betalte løsepenge – og nu taler hele egnen om det`);
    this.events.emit('log', { text: `Løsepenge for ${p.name}: ${amount} guld` });
    return null;
  }

  /** Sæt fangen ud i skoven med bind for øjnene. */
  releasePrisoner(cell: number): string | null {
    const p = this.prisonerAt(cell);
    if (!p) return 'Cellen er tom';
    this.uw.prisoners = (this.uw.prisoners ?? []).filter((x) => x !== p);
    this.addSuspicion(balance.jail.releaseSuspicion, `En forvirret ${p.kind === 'thief' ? 'tyv' : 'eventyrer'} blev fundet i skoven`);
    this.state.stats.released = (this.state.stats.released ?? 0) + 1;
    return null;
  }

  /** Lås hvælvingen op med den gamle nøgle. Statuen indenfor vågner. */
  openVault(cell: number): string | null {
    const uw = this.uw;
    if (uw.cells[cell] !== 'Ø') return null;
    if ((this.inv.key ?? 0) < 1) return 'Døren er låst. Nøglehullet er formet som et hjerte. Måske ligger nøglen et sted på gården?';
    setCell(uw, cell, '.');
    uw.vaultOpened = true;
    const statue = uw.cells.indexOf('g');
    if (statue >= 0) {
      setCell(uw, statue, '.');
      const m = spawn(uw, 'gargoyle', this.rng);
      m.cell = statue;
      m.from = statue;
    }
    this.events.emit('notice', {
      title: 'Slægtens Løndom',
      text:
        'Nøglen drejer med et suk. Bag døren ligger din slægts gamle hvælving – og en stenstatue, der langsomt ' +
        'åbner øjnene. "Endelig," knurrer gargoylen. "Jeg har ventet i hundrede år. Hvem skal jeg æde?"',
    });
    return null;
  }

  openChest(cell: number): string | null {
    const uw = this.uw;
    if (uw.cells[cell] !== 'X') return null;
    setCell(uw, cell, '.');
    this.inv.moonseed = (this.inv.moonseed ?? 0) + 3;
    this.inv.crystal = (this.inv.crystal ?? 0) + 6;
    this.state.gold += 150;
    this.events.emit('notice', {
      title: 'Grandonkels skattekiste',
      text: '150 gamle guldmønter, 6 krystaller og en lille pose med 3 ældgamle frø, der lyser svagt. Månerødder – de gror i alle årstider.',
    });
    return null;
  }

  /** Flyt dungeon-hjertet til et andet gulvfelt (længere inde = længere vej for heltene). */
  moveHeart(cell: number): string | null {
    if (this.floor > 0) return 'Hjertesplinten sidder fast i klippen';
    const uw = this.uw;
    const cost = balance.underworld.moveHeartCost;
    if (uw.cells[cell] !== '.') return 'Hjertet skal stå på almindeligt gulv';
    if (uw.monsters.some((m) => m.cell === cell) || uw.heroes.some((h) => h.cell === cell)) return 'Der står nogen i vejen';
    if (this.state.raid.active) return 'Ikke midt i et angreb!';
    if (this.state.gold < cost) return `Det koster ${cost} guld at flytte hjertet`;
    const old = heartCell(uw);
    // Hjertet skal kunne nås fra stigen, ellers kan monstrene ikke spise.
    const prev = bfs(uw, ladderCell(uw));
    if (!neighbors(cell).some((n) => prev[n] !== -2)) return 'Hjertet skal kunne nås fra stigen';
    this.state.gold -= cost;
    setCell(uw, old, '.');
    setCell(uw, cell, 'H');
    for (const m of uw.monsters) {
      m.task = null;
      m.path = [];
    }
    this.events.emit('log', { text: 'Hjertet er flyttet. Det banker lidt hurtigere end før.' });
    return null;
  }

  /** "Den onde hånd": løft et monster og sæt det ned et andet sted. */
  dropMonster(uid: number, cell: number): string | null {
    const uw = this.uw;
    const m = uw.monsters.find((x) => x.uid === uid);
    if (!m) return null;
    if (!isWalkable(uw, cell)) return 'Monstre kan kun sættes på gulvet';
    m.cell = cell;
    m.from = cell;
    m.path = [];
    m.task = null;
    m.step = 1;
    return null;
  }

  /** Klø og ros et monster: bedre humør (én gang om dagen pr. monster). */
  praise(uid: number): string | null {
    const m = this.uw.monsters.find((x) => x.uid === uid);
    if (!m) return null;
    if (m.ko) return `${m.name} er bevidstløs`;
    if (m.praisedDay === this.state.clock.day) return `${m.name} har fået ros i dag – mere bliver mistænkeligt`;
    m.praisedDay = this.state.clock.day;
    m.mood = Math.min(100, m.mood + 12);
    const how: Record<string, string> = {
      imp: `Du klør ${m.name} bag hornene. Den spinder som en ond kat.`,
      myconid: `Du klapper ${m.name} på hatten. En lille sky af glade sporer.`,
      golem: `Du banker anerkendende på ${m.name}. Det rumler tilfreds.`,
    };
    this.events.emit('log', { text: how[m.kind] ?? `Du roser ${m.name}` });
    return null;
  }

  // ---- Gem / indlæs ----

  save(): string {
    return JSON.stringify({ ...this.state, seed: this.rng.state });
  }

  static load(json: string): Game {
    const state = JSON.parse(json) as GameState;
    if (state.version !== 1) throw new Error(`Ukendt gemt version: ${state.version}`);
    return new Game(migrate(state));
  }
}

const ENDINGS = {
  shadow: {
    title: 'Slutning: Skyggernes Herre',
    text:
      'Solbakke ved det ikke, men byen er din. Apoteket lever af dine eliksirer, smeden af dine "fund", og kroen af de ' +
      'eventyrere, der aldrig rigtig finder din gård. Borgmester Henrik takker dig for dine flotte græskar.\n\n' +
      'Men historien er ikke slut: dybt i Krystalgrotterne venter Ur-porten. I år 3 skal du træffe dit endelige valg.',
  },
  bridge: {
    title: 'Slutning: Brobyggeren',
    text:
      'En morgen står hele Solbakke ved lemmen – ikke med fakler, men med kurve. Imps hjælper ved høstfesten, Myconiden ' +
      'giver sporer til Frejas søvnløse kunder, og Lille Ida har endelig fundet sin monsterhule. Overfladen og dybet er venner.\n\n' +
      'Men historien er ikke slut: dybt i Krystalgrotterne venter Ur-porten. I år 3 skal du træffe dit endelige valg.',
  },
};

export type FinalePath = 'shadow' | 'bridge' | 'quiet';

const FINALES: Record<FinalePath, { title: string; text: string }> = {
  shadow: {
    title: 'Slutning: Skyggernes Herre',
    text:
      'Broder Malthe ligger bundet ved dit hjerte, og Ur-porten åbner sig for dig alene. Gennem den strømmer en kraft, der er ældre end Solbakke.\n\n' +
      'Om dagen er du stadig den flinke landmand med de store græskar. Om natten hersker du over tre etager af monstre, og hver eneste helt i landet ' +
      'har lært at undgå vejen forbi din gård. Inkvisitoren? Han tørrer nu glas på Den Gyldne Gås og husker ingenting.\n\n' +
      'Byen er din. Ingen ved det. Præcis som det skal være.',
  },
  bridge: {
    title: 'Slutning: Brobyggeren',
    text:
      'Da korstoget er stoppet, sætter du dig ved siden af den bundne inkvisitor og forklarer alt. Om svampene, om imps, der elsker at grave, ' +
      'og om hjertet, der bare vil have nogen at passe på.\n\n' +
      'Næste morgen åbner du lemmen for hele Solbakke. Henrik holder tale, Ida klipper snoren, og Broder Malthe – efter lang tøven – ' +
      'smager sin første glødepeber. Ur-porten forsegles med en blomsterkrans.\n\nOverfladen og dybet er venner. Det har aldrig set sådan ud før.',
  },
  quiet: {
    title: 'Slutning: Det stille liv',
    text:
      'Du lægger hånden på Ur-porten og beder den tage det hele tilbage. Én efter én vinker dine monstre farvel og går gennem det violette lys. ' +
      'Snørkel vender sig om i døren og rækker tunge.\n\n' +
      'Hjertet bliver til en almindelig sten. Kælderen bliver til en kælder. Du dyrker kartofler, går på markedsdag og bliver gammel i Solbakke.\n\n' +
      'Nogle nætter synes du stadig, du kan høre gravning langt under jorden.',
  },
};

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
