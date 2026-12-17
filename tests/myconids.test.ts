import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { idx, toggleFungus } from '../src/sim/underworld';

function fungus(g: Game, n: number) {
  const uw = g.state.underworld;
  let made = 0;
  for (let y = 2; y <= 5 && made < n; y++)
    for (let x = 2; x <= 7 && made < n; x++) if (uw.cells[idx(x, y)] === 'f') made++;
    else if (toggleFungus(uw, idx(x, y))) made++;
  // Mere gulv, hvis startrummet ikke rækker
  for (let y = 6; y <= 12 && made < n; y++)
    for (let x = 2; x <= 12 && made < n; x++) {
      const i = idx(x, y);
      if (uw.cells[i] === '#') uw.cells = uw.cells.slice(0, i) + '.' + uw.cells.slice(i + 1);
      if (uw.cells[i] === 'f') made++;
      else if (toggleFungus(uw, i)) made++;
    }
}

describe('flere svampevenner', () => {
  it('sporeknoppen kræver et større kammer for hver ny', () => {
    const g = new Game(newGame(1));
    g.state.gold = 2000;
    g.inv.mushroom = 50;
    expect(g.sporeBudStatus().ok).toBe(false);
    fungus(g, 6);
    expect(g.buySporeBud()).toBeNull();
    expect(g.sporeBudStatus().text).toMatch(/14/);
    fungus(g, 14);
    expect(g.buySporeBud()).toBeNull();
    fungus(g, 24);
    expect(g.buySporeBud()).toBeNull();
    expect(g.sporeBudStatus().text).toMatch(/plads/);
    expect(g.state.underworld.monsters.filter((m) => m.kind === 'myconid').length).toBe(3);
  });
});
