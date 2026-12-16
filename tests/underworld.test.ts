import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { cellAt, fungusStats, humidity, idx, toggleFungus, toggleMark } from '../src/sim/underworld';

const night = (g: Game) => g.advance(14 * 60); // fra 06 til 20

describe('underverdenen', () => {
  it('starter med et rum, et hjerte, en stige og to imps', () => {
    const uw = newGame().underworld;
    expect(uw.cells).toContain('H');
    expect(uw.cells).toContain('L');
    expect(uw.monsters.filter((m) => m.kind === 'imp')).toHaveLength(2);
  });

  it('imps graver markerede felter ud', () => {
    const g = new Game(newGame());
    const uw = g.state.underworld;
    toggleMark(uw, idx(8, 4));
    toggleMark(uw, idx(9, 4));
    night(g);
    g.advance(4 * 60);
    expect(cellAt(uw, idx(8, 4))).toBe('.');
    expect(cellAt(uw, idx(9, 4))).toBe('.');
    expect(uw.marks).toHaveLength(0);
  });

  it('gravning om dagen giver mistanke, om natten ikke', () => {
    const day = new Game(newGame());
    toggleMark(day.state.underworld, idx(8, 4));
    day.advance(3 * 60);
    expect(day.state.suspicion.history.some((h) => h.reason.includes('Rystelser'))).toBe(true);

    const n = new Game(newGame());
    night(n);
    toggleMark(n.state.underworld, idx(8, 4));
    n.advance(3 * 60);
    expect(n.state.suspicion.history.some((h) => h.reason.includes('Rystelser'))).toBe(false);
  });

  it('kan ikke markere andet end klippe', () => {
    const uw = newGame().underworld;
    expect(toggleMark(uw, idx(4, 4))).toBe(false); // gulv
    expect(toggleMark(uw, idx(0, 0))).toBe(false); // grundfjeld
  });

  it('fugten er høj ved vandåren og lav langt væk', () => {
    const h = humidity(newGame().underworld);
    expect(h[idx(13, 8)]).toBeGreaterThan(0.8);
    expect(h[idx(2, 21)]).toBeLessThan(0.2);
  });

  it('svampekammer giver svampe, og en Myconid flytter ind', () => {
    const g = new Game(newGame(3));
    const uw = g.state.underworld;
    const chamber: number[] = [];
    for (let x = 8; x <= 12; x++) toggleMark(uw, idx(x, 4));
    for (let y = 5; y <= 9; y++) toggleMark(uw, idx(12, y));
    for (let y = 7; y <= 9; y++) for (let x = 10; x <= 11; x++) {
      toggleMark(uw, idx(x, y));
      chamber.push(idx(x, y));
    }
    for (let d = 0; d < 6; d++) {
      for (const c of [...chamber, idx(12, 7), idx(12, 8), idx(12, 9)]) if (cellAt(uw, c) === '.') toggleFungus(uw, c);
      g.advanceToNextMorning();
    }
    expect(fungusStats(uw).cells).toBeGreaterThanOrEqual(6);
    expect(uw.monsters.some((m) => m.kind === 'myconid')).toBe(true);
    expect(g.state.inventory.mushroom).toBeGreaterThan(0);
  });

  it('sultne monstre uden mad går i strejke', () => {
    const g = new Game(newGame());
    g.state.inventory.mushroom = 0;
    for (let d = 0; d < 4; d++) g.advanceToNextMorning();
    expect(g.state.underworld.monsters.every((m) => m.striking)).toBe(true);
  });

  it('salg af svampe giver mistanke', () => {
    const g = new Game(newGame());
    g.advance(60);
    g.sell('mushroom');
    expect(g.state.suspicion.value).toBeGreaterThan(0);
  });
});
