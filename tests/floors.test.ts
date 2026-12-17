import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { heat, newFloor, toggleMark, toggleFungus, idx } from '../src/sim/underworld';
import { Rng } from '../src/sim/rng';

describe('dybere etager', () => {
  it('trappen er forseglet, indtil hjertet vokser', () => {
    const g = new Game(newGame(2));
    expect(g.state.underworld.cells.includes('D')).toBe(true);
    expect(g.descend()).toMatch(/Seglet/);
    g.state.gold = 5000;
    expect(g.upgradeHeart()).toBeNull();
    expect(g.descend()).toBeNull();
    expect(g.floor).toBe(1);
    expect(g.uw.depth).toBe(2);
    expect(g.uw.cells.includes('l')).toBe(true);
    expect(g.descend()).toMatch(/Seglet/);
    g.upgradeHeart();
    expect(g.descend()).toBeNull();
    expect(g.uw.depth).toBe(3);
    expect(g.upgradeHeart()).toMatch(/ikke vokse/);
  });

  it('imps kan kaldes ned, graver malm og høster glødepeber', () => {
    const g = new Game(newGame(4));
    g.state.gold = 5000;
    g.upgradeHeart();
    g.descend();
    const f = g.uw;
    const imp = g.state.underworld.monsters[0];
    expect(g.summon(imp.uid)).toBeNull();
    expect(f.monsters.length).toBe(1);
    expect(g.state.underworld.monsters.some((m) => m.name === imp.name)).toBe(false);
    // Malm lige ved startrummet
    f.cells = f.cells.slice(0, idx(8, 3)) + 'o' + f.cells.slice(idx(8, 3) + 1);
    expect(toggleMark(f, idx(8, 3))).toBe(true);
    g.inv.mushroom = 50;
    g.advance(600);
    expect(g.inv.iron ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('varme findes kun nær lava', () => {
    const f = newFloor(2, new Rng(3));
    const h = heat(f);
    const lava = f.cells.indexOf('l');
    expect(h[lava]).toBe(1);
    expect(h[idx(3, 3)]).toBe(0);
    expect(toggleFungus(f, idx(4, 4))).toBe(true);
  });

  it('vampyren vågner af blodroer og sover om dagen', () => {
    const g = new Game(newGame(5));
    g.state.gold = 5000;
    g.upgradeHeart();
    g.descend();
    const cell = g.uw.cells.indexOf('v');
    expect(g.awakenVampire(cell)).toMatch(/BLOD/);
    g.inv.beet = 3;
    expect(g.awakenVampire(cell)).toBeNull();
    expect(g.uw.monsters.some((m) => m.kind === 'vampire')).toBe(true);
    expect(g.awakenVampire(cell)).toMatch(/allerede/);
  });

  it('gemt spil med etager kan indlæses', () => {
    const g = new Game(newGame(6));
    g.state.gold = 5000;
    g.upgradeHeart();
    g.descend();
    const g2 = Game.load(g.save());
    expect(g2.state.floors?.length).toBe(1);
    expect(g2.floor).toBe(0);
  });
});
