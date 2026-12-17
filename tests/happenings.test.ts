import { describe, expect, it } from 'vitest';
import { Game, newGame } from "../src/sim/game";
import { HAPPENINGS } from '../src/sim/happenings';
import { maybeScheduleRaid, newRaidState, partyDescription } from '../src/sim/raids';
import { Rng } from '../src/sim/rng';

describe('hændelser', () => {
  it('der sker noget af og til, og valg kan afgøres', () => {
    const g = new Game(newGame(7));
    let seen = 0;
    g.events.on('happening', () => seen++);
    for (let d = 0; d < 30; d++) {
      g.advanceToNextMorning();
      if (g.state.happening) expect(typeof g.resolveHappening(0)).toBe('string');
    }
    expect(seen).toBeGreaterThan(5);
  });
  it('alle hændelser kan køres uden fejl', () => {
    for (const h of HAPPENINGS) {
      const g = new Game(newGame(3));
      g.state.clock.day = 20;
      g.state.gold = 1000;
      h.text(g);
      for (let i = 0; i < h.choices(g).length; i++) {
        const g2 = new Game(newGame(3));
        g2.state.clock.day = 20;
        g2.state.gold = 1000;
        g2.state.happening = { id: h.id };
        g2.resolveHappening(i);
      }
    }
  });
  it('inkvisitoren kommer i år 2', () => {
    const g = new Game(newGame(1));
    while (g.state.clock.day < 58) g.advanceToNextMorning();
    expect(g.year()).toBe(2);
    expect(g.state.inquisitor?.present || g.state.inquisitor?.visits).toBeTruthy();
  });
});

describe('navngivne helte', () => {
  it('en gammel fjende vender tilbage med titel', () => {
    const r = newRaidState();
    r.nemeses = [{ name: 'Brage', kind: 'warrior', level: 2 }];
    const rng = new Rng(5);
    let named = false;
    for (let i = 0; i < 40 && !named; i++) {
      r.pending = null;
      r.nextEarliest = 0;
      maybeScheduleRaid(r, 30, 5000, 50, rng);
      if ((r.pending as { named?: unknown[] } | null)?.named?.length) named = true;
    }
    expect(named).toBe(true);
    expect(partyDescription(r.pending!.party, (r.pending as any).named)).toContain('Brage den Arrede');
  });
});
