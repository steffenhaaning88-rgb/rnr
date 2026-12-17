import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { idx, UW_H, UW_W } from '../src/sim/underworld';

describe('den udvidede kælder', () => {
  it('kortet er 48×32 og har en forseglet hvælving', () => {
    const uw = newGame().underworld;
    expect(uw.cells.length).toBe(UW_W * UW_H);
    expect(uw.cells[idx(38, 25)]).toBe('Ø');
    expect(uw.cells).toContain('X');
  });

  it('gamle 36×24-kort opgraderes og beholder udgravninger', () => {
    const g = new Game(newGame());
    // Lav et "gammelt" kort ved at skære det nye ned.
    const old: string[] = [];
    for (let y = 0; y < 24; y++) for (let x = 0; x < 36; x++) old.push(x === 0 || y === 0 || x === 35 || y === 23 ? 'B' : g.state.underworld.cells[idx(x, y)]);
    old[10 * 36 + 10] = '.';
    const state = JSON.parse(g.save());
    state.underworld.cells = old.join('');
    for (const m of state.underworld.monsters) {
      const x = m.cell % 48, y = Math.floor(m.cell / 48);
      m.cell = m.from = y * 36 + x;
      m.path = [];
    }
    const loaded = Game.load(JSON.stringify(state));
    const uw = loaded.state.underworld;
    expect(uw.cells.length).toBe(48 * 32);
    expect(uw.cells[idx(10, 10)]).toBe('.');
    expect(uw.cells[idx(6, 3)]).toBe('H');
    expect(uw.cells[idx(35, 10)]).not.toBe('B'); // den gamle yderkant er nu klippe
  });

  it('nøglen åbner hvælvingen og vækker gargoylen', () => {
    const g = new Game(newGame());
    expect(g.openVault(idx(38, 25))).not.toBeNull();
    g.state.inventory.key = 1;
    expect(g.openVault(idx(38, 25))).toBeNull();
    expect(g.state.underworld.monsters.some((m) => m.kind === 'gargoyle')).toBe(true);
    g.openChest(idx(44, 23));
    expect(g.state.inventory.moonseed).toBe(3);
  });

  it('månerødder kan sås om vinteren med ældgamle frø', () => {
    const g = new Game(newGame());
    g.state.clock.day = 45;
    g.state.inventory.moonseed = 1;
    expect(g.plant(0, 'potato')).not.toBeNull();
    expect(g.plant(0, 'moonroot')).toBeNull();
  });

  it('imps tager imp-våben på', () => {
    const g = new Game(newGame());
    g.state.inventory.impweapon = 1;
    g.advance(60);
    expect(g.state.underworld.monsters.filter((m) => m.weapon)).toHaveLength(1);
  });

  it('overmandede helte havner i fangecellen og kan løslades mod løsepenge', () => {
    const g = new Game(newGame());
    g.state.gold = 500;
    expect(g.buildJail(idx(2, 5))).toBeNull();
    g.state.inventory.mushroom = 40;
    g.state.raid.pending = { day: 1, party: ['thief'], known: true };
    g.advance(17 * 60);
    for (const h of g.state.underworld.heroes) h.hp = 0;
    g.advance(5);
    expect(g.state.underworld.prisoners).toHaveLength(1);
    g.advanceToNextMorning();
    g.advance(4 * 60);
    const gold = g.state.gold;
    expect(g.ransom(idx(2, 5))).toBeNull();
    expect(g.state.gold).toBeGreaterThan(gold + 100);
    expect(g.state.underworld.prisoners).toHaveLength(0);
  });

  it('honninggulv og faldlem virker på helte', () => {
    const g = new Game(newGame());
    g.state.inventory.honey = 1;
    g.state.gold = 200;
    expect(g.placeTrap(idx(4, 2), 'honey')).toBeNull();
    expect(g.placeTrap(idx(3, 3), 'pit')).toBeNull();
    expect(g.state.inventory.honey).toBe(0);
  });
});
