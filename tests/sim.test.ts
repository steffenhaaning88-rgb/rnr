import { describe, expect, it } from 'vitest';
import { phaseAt } from '../src/sim/clock';
import { Game, GameState, NPCS, newGame } from '../src/sim/game';

describe('ur og faser', () => {
  it('har de rigtige faser', () => {
    expect(phaseAt(6 * 60)).toBe('day');
    expect(phaseAt(18 * 60)).toBe('dusk');
    expect(phaseAt(20 * 60)).toBe('night');
    expect(phaseAt(3 * 60)).toBe('night');
  });

  it('starter en ny dag kl. 06:00', () => {
    const g = new Game(newGame());
    g.advanceToNextMorning();
    expect(g.state.clock).toEqual({ day: 2, minute: 360 });
  });

  it('udsender fase-skift i rækkefølge', () => {
    const g = new Game(newGame());
    const phases: string[] = [];
    g.events.on('phase', (e) => phases.push(e.phase));
    g.advanceToNextMorning();
    expect(phases).toEqual(['dusk', 'night', 'day']);
  });
});

describe('afgrøder', () => {
  it('vokser kun når de er vandet, og kan høstes og sælges', () => {
    const g = new Game(newGame());
    expect(g.plant(0, 'potato')).toBeNull();
    for (let d = 0; d < 4; d++) {
      expect(g.isRipe(0)).toBe(false);
      g.water(0);
      g.advanceToNextMorning();
    }
    expect(g.isRipe(0)).toBe(true);
    expect(g.harvest(0)).toBeNull();
    const gold = g.state.gold;
    g.advance(60);
    expect(g.sell('potato')).toBeNull();
    expect(g.state.gold).toBeGreaterThan(gold);
  });

  it('kan ikke plante om natten', () => {
    const g = new Game(newGame());
    g.advance(15 * 60); // kl. 21
    expect(g.plant(0, 'potato')).not.toBeNull();
  });
});

describe('mistanke', () => {
  it('husker altid en årsag', () => {
    const g = new Game(newGame());
    g.addSuspicion(10, 'Test');
    expect(g.state.suspicion.history.at(-1)).toMatchObject({ amount: 10, reason: 'Test' });
  });

  it('udløser hver tærskel én gang på vej op', () => {
    const g = new Game(newGame());
    const crossed: number[] = [];
    g.events.on('threshold', (e) => crossed.push(e.threshold));
    g.addSuspicion(30, 'a');
    g.addSuspicion(1, 'b');
    g.addSuspicion(30, 'c');
    expect(crossed).toEqual([25, 50]);
  });

  it('holdes mellem 0 og 100', () => {
    const g = new Game(newGame());
    g.addSuspicion(500, 'a');
    expect(g.state.suspicion.value).toBe(100);
    const h = new Game(newGame());
    h.addSuspicion(-500, 'b');
    expect(h.state.suspicion.value).toBe(0);
  });
});

describe('gem og indlæs', () => {
  it('fortsætter præcis som det ikke-gemte spil', () => {
    const a = new Game(newGame(42));
    for (let i = 0; i < 5; i++) a.advanceToNextMorning();
    const b = Game.load(a.save());
    for (let i = 0; i < 20; i++) {
      a.advanceToNextMorning();
      b.advanceToNextMorning();
    }
    expect(b.state.suspicion.value).toBe(a.state.suspicion.value);
    expect(b.state.clock).toEqual(a.state.clock);
  });
});

describe('NPC og søvn', () => {
  it('giver omdømme én gang pr. dag for en snak', () => {
    const g = new Game(newGame());
    const rep = g.state.reputation;
    g.talk('henrik');
    g.talk('henrik');
    expect(g.state.reputation).toBe(rep + 0.5);
    g.advanceToNextMorning();
    g.talk('henrik');
    expect(g.state.reputation).toBe(rep + 1);
  });

  it('skifter tone, når mistanken stiger', () => {
    const g = new Game(newGame());
    g.talk('henrik');
    g.addSuspicion(60, 'test');
    expect(NPCS.henrik.lines.suspicious).toContain(g.talk('henrik').line);
  });

  it('kan kun sove om aftenen og natten', () => {
    const g = new Game(newGame());
    expect(g.sleep()).not.toBeNull();
    g.advance(13 * 60); // kl. 19
    expect(g.sleep()).toBeNull();
    expect(g.state.clock).toEqual({ day: 2, minute: 360 });
  });

  it('opgraderer et gammelt gemt spil med 6 marker og uden NPCer', () => {
    const old = newGame() as Partial<GameState> & GameState;
    old.plots = old.plots.slice(0, 6);
    delete (old as Partial<GameState>).npcs;
    const g = Game.load(JSON.stringify(old));
    expect(g.state.plots.length).toBe(36);
    expect(g.state.npcs.henrik.talks).toBe(0);
  });
});

describe('mistankens konsekvenser', () => {
  it('ved 50 varsles en inspektion, som finder beviser', () => {
    const g = new Game(newGame());
    const notices: string[] = [];
    g.events.on('notice', (n) => notices.push(n.title));
    g.addSuspicion(55, 'test');
    expect(g.state.inspection).toEqual({ day: 2 });
    g.state.inventory.gear = 2;
    g.advanceToNextMorning();
    g.advance(6 * 60); // kl. 12
    expect(g.state.inventory.gear).toBe(0);
    expect(notices).toContain('Kaptajn Vagns inspektion');
    expect(g.state.suspicion.value).toBeGreaterThan(55);
  });

  it('en ren inspektion sænker mistanken', () => {
    const g = new Game(newGame());
    g.addSuspicion(55, 'test');
    g.advanceToNextMorning();
    const before = g.state.suspicion.value;
    g.advance(6 * 60);
    expect(g.state.suspicion.value).toBeLessThan(before);
  });

  it('ved 100 er spillet tabt', () => {
    const g = new Game(newGame());
    let over = false;
    g.events.on('gameOver', () => (over = true));
    g.addSuspicion(120, 'test');
    expect(over).toBe(true);
    expect(g.state.gameOver).toBe(true);
  });

  it('frø bliver dyrere ved 25 i mistanke', () => {
    const g = new Game(newGame());
    expect(g.seedPrice('potato')).toBe(10);
    g.addSuspicion(30, 'test');
    expect(g.seedPrice('potato')).toBe(13);
  });
});

describe('Lille Ida og Kaptajn Vagn', () => {
  it('Vagn patruljerer kun om natten og kun ved mistanke over 25', () => {
    const g = new Game(newGame());
    g.advance(15 * 60); // kl. 21
    expect(g.isNpcOut('vagn')).toBe(false);
    g.addSuspicion(30, 'test');
    expect(g.isNpcOut('vagn')).toBe(true);
    g.advance(4 * 60); // kl. 01 – skemaet går hen over midnat
    expect(g.isNpcOut('vagn')).toBe(true);
    g.advance(2 * 60); // kl. 03
    expect(g.isNpcOut('vagn')).toBe(false);
  });

  it('slik sender Ida hjem for resten af dagen', () => {
    const g = new Game(newGame());
    g.advance(5 * 60); // kl. 11
    expect(g.isNpcOut('ida')).toBe(true);
    expect(g.giveCandy()).toBeNull();
    expect(g.isNpcOut('ida')).toBe(false);
    g.advanceToNextMorning();
    g.advance(5 * 60);
    expect(g.isNpcOut('ida')).toBe(true);
  });

  it('at blive set ved lemmen giver mistanke', () => {
    const g = new Game(newGame());
    g.witnessHatch(['vagn', 'ida']);
    expect(g.state.suspicion.value).toBe(9);
  });
});
