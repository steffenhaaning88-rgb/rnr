import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { benchAt, cellAt, idx, toggleMark } from '../src/sim/underworld';

describe('produktion', () => {
  it('krystalårer giver krystaller, når de graves ud', () => {
    const g = new Game(newGame());
    g.advance(14 * 60); // nat
    const uw = g.state.underworld;
    toggleMark(uw, idx(8, 2)); // klippe ved siden af rummet
    toggleMark(uw, idx(9, 2)); // krystal
    g.advance(6 * 60);
    expect(cellAt(uw, idx(9, 2))).toBe('.');
    expect(g.state.inventory.crystal).toBe(2);
  });

  it('en destillerkolbe koster guld og kan skifte opskrift', () => {
    const g = new Game(newGame());
    const cell = idx(4, 5);
    expect(g.buildBench(cell)).toBeNull();
    expect(g.state.gold).toBe(20);
    expect(cellAt(g.state.underworld, cell)).toBe('k');
    g.cycleRecipe(cell);
    expect(benchAt(g.state.underworld, cell)!.recipe).toBe('elixir');
    g.cycleRecipe(cell);
    expect(benchAt(g.state.underworld, cell)!.recipe).toBe('compost');
    g.cycleRecipe(cell);
    expect(benchAt(g.state.underworld, cell)!.recipe).toBe('impweapon');
    g.cycleRecipe(cell);
    expect(benchAt(g.state.underworld, cell)!.recipe).toBe('forge');
    g.cycleRecipe(cell);
    expect(benchAt(g.state.underworld, cell)!.recipe).toBe('firebrew');
    g.cycleRecipe(cell);
    expect(benchAt(g.state.underworld, cell)!.recipe).toBeNull();
  });

  it('imps laver eliksir af søvnsvampe og krystal', () => {
    const g = new Game(newGame());
    g.state.gold = 100;
    const cell = idx(4, 5);
    g.buildBench(cell);
    g.cycleRecipe(cell); // eliksir
    g.state.inventory.sleepcap = 2;
    g.state.inventory.crystal = 1;
    g.state.inventory.mushroom = 50; // så ingen sulter
    g.advance(12 * 60);
    const elixirs = (g.state.inventory.elixir_1 ?? 0) + (g.state.inventory.elixir_2 ?? 0) + (g.state.inventory.elixir_3 ?? 0);
    expect(elixirs).toBe(1);
    expect(g.state.inventory.sleepcap).toBe(0);
  });

  it('kompost gøder marker, så de vokser hurtigere', () => {
    const g = new Game(newGame());
    g.state.inventory.compost = 1;
    g.plant(0, 'potato');
    expect(g.fertilize(0)).toBeNull();
    g.water(0);
    g.advanceToNextMorning();
    expect(g.state.plots[0].daysGrown).toBe(2);
  });

  it('Freja køber eliksirer', () => {
    const g = new Game(newGame());
    g.advance(4 * 60); // kl. 10
    g.state.inventory.elixir_2 = 2;
    const gold = g.state.gold;
    g.sellAllTo('freja');
    expect(g.state.gold).toBe(gold + 440);
  });

  it('frø følger årstiden', () => {
    const g = new Game(newGame());
    expect(g.plantable()).toEqual(['potato', 'clover']);
    expect(g.cycleSeed()).toBe('clover');
    expect(g.plant(0)).toBeNull();
    expect(g.state.plots[0].cropId).toBe('clover');
    expect(g.plant(1, 'pumpkin')).not.toBeNull(); // græskar sås først om sommeren
  });

  it('monstre får løn ved skumring, og uden guld surmuler de', () => {
    const g = new Game(newGame());
    g.state.gold = 100;
    g.advance(12 * 60); // kl. 18
    expect(g.state.gold).toBe(92); // 2 imps à 4
    const rich = g.state.underworld.monsters.map((m) => m.mood);
    const poor = new Game(newGame());
    poor.state.gold = 0;
    poor.advance(12 * 60);
    poor.state.underworld.monsters.forEach((m, i) => expect(m.mood).toBeLessThan(rich[i]));
  });
});

describe('mål og jord', () => {
  it('første mål klares ved at plante og giver belønning', () => {
    const g = new Game(newGame());
    const goals: string[] = [];
    g.events.on('goal', (e) => goals.push(e.text));
    g.plant(0, 'potato');
    g.advance(10);
    expect(goals).toContain('Plant kartofler');
    expect(g.state.goalsDone).toContain('plant');
  });

  it('jord kan købes på rådhuset og låser 4 marker op', () => {
    const g = new Game(newGame());
    expect(g.isPlotLocked(12)).toBe(true);
    expect(g.plant(12, 'potato')).not.toBeNull();
    g.state.gold = 500;
    expect(g.buyLand()).not.toBeNull(); // rådhuset åbner kl. 9
    g.advance(4 * 60);
    expect(g.buyLand()).toBeNull();
    expect(g.isPlotLocked(12)).toBe(false);
    expect(g.isPlotLocked(16)).toBe(true);
    expect(g.state.gold).toBe(350);
  });
});

describe('dybde', () => {
  it('en Golem kommer, når kælderen er stor og der er krystaller', () => {
    const g = new Game(newGame());
    const uw = g.state.underworld;
    // Grav et stort område ud direkte.
    let cells = uw.cells.split('');
    for (let y = 6; y <= 12; y++) for (let x = 2; x <= 12; x++) if (cells[idx(x, y)] === '#') cells[idx(x, y)] = '.';
    uw.cells = cells.join('');
    g.state.inventory.crystal = 5;
    g.advance(18 * 60); // til midnat
    expect(uw.monsters.some((m) => m.kind === 'golem')).toBe(true);
  });

  it('ros giver humør én gang om dagen', () => {
    const g = new Game(newGame());
    const m = g.state.underworld.monsters[0];
    m.mood = 50;
    expect(g.praise(m.uid)).toBeNull();
    expect(m.mood).toBe(62);
    expect(g.praise(m.uid)).not.toBeNull();
  });

  it('Skyggernes Herre udløses ved stor rigdom og lav mistanke', () => {
    const g = new Game(newGame());
    let title = '';
    g.events.on('notice', (n) => (title = n.title));
    g.state.stats.earned = 9000;
    g.advance(10);
    expect(title).toContain('Skyggernes Herre');
  });
});

describe('skat', () => {
  it('rådhuset opkræver skat hver 7. dag', () => {
    const g = new Game(newGame());
    g.state.gold = 1000;
    const due = g.taxDue();
    expect(due).toBe(Math.round(10 + 12 * 2 + 800 * 0.15));
    for (let d = 0; d < 6; d++) g.advanceToNextMorning(); // dag 7
    expect(g.state.gold).toBeLessThan(1000 - due + 1);
  });
});
