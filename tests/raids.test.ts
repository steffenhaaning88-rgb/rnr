import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { idx } from '../src/sim/underworld';

function withRaid(party: string[], seed = 1): Game {
  const g = new Game(newGame(seed));
  g.state.inventory.mushroom = 40;
  g.state.raid.pending = { day: 1, party, known: true };
  return g;
}

describe('angreb', () => {
  it('Astrid fortæller om et varslet angreb', () => {
    const g = new Game(newGame());
    g.state.raid.pending = { day: 2, party: ['thief'], known: false };
    g.advance(6 * 60); // kl. 12
    g.talk('astrid');
    const { line } = g.talk('astrid');
    expect(line).toMatch(/tyv/i);
    expect(g.state.raid.pending!.known).toBe(true);
  });

  it('helte kommer ned kl. 23 og angrebet afgøres senest ved daggry', () => {
    const g = withRaid(['warrior']);
    let report: string[] | null = null;
    g.events.on('raidReport', (r) => (report = r.lines));
    g.advance(17 * 60); // kl. 23
    expect(g.state.underworld.heroes).toHaveLength(1);
    g.advanceToNextMorning();
    expect(g.state.underworld.heroes).toHaveLength(0);
    expect(report).not.toBeNull();
    expect(g.state.raid.active).toBe(false);
  });

  it('en spore-mine lægger helten til at sove, og imps binder ham (Catch & Release)', () => {
    const g = withRaid(['warrior']);
    // Mine lige ved stigen, hvor helten træder ned.
    expect(g.placeTrap(idx(3, 3), 'spore')).toBeNull();
    expect(g.placeTrap(idx(4, 2), 'spore')).toBeNull();
    expect(g.state.inventory.mushroom).toBe(36);
    let report: string[] = [];
    g.events.on('raidReport', (r) => (report = r.lines));
    g.advance(17 * 60);
    g.advanceToNextMorning();
    expect(report.join(' ')).toContain('Catch & Release');
    expect(g.state.suspicion.history.some((h) => h.reason.includes('skoven'))).toBe(true);
  });

  it('en tyv uden modstand stjæler og slipper væk – det giver mistanke', () => {
    const g = withRaid(['thief']);
    g.state.inventory.elixir_2 = 3;
    // Imps er for sure til at kæmpe.
    for (const m of g.state.underworld.monsters) m.ko = true;
    g.advance(17 * 60);
    g.advanceToNextMorning();
    expect(g.state.inventory.elixir_2).toBeLessThan(3);
    expect(g.state.suspicion.history.some((h) => h.reason.includes('rødt hjerte'))).toBe(true);
  });

  it('planlægger angreb et par dage frem, når gården er rig', () => {
    const g = new Game(newGame(7));
    g.state.gold = 5000;
    for (let d = 0; d < 12 && !g.state.raid.pending; d++) g.advanceToNextMorning();
    expect(g.state.raid.pending).not.toBeNull();
    expect(g.state.raid.pending!.day).toBeGreaterThan(g.state.clock.day);
  });

  it('søvnen afbrydes, når der kommer et angreb samme nat', () => {
    const g = withRaid(['thief']);
    g.advance(13 * 60); // kl. 19
    expect(g.sleep()).toBeNull();
    expect(g.state.clock.minute).toBe(23 * 60);
    expect(g.state.raid.active).toBe(true);
  });

  it('et forældet angreb droppes', () => {
    const g = new Game(newGame());
    g.advance(18 * 60); // kl. 00 dag 1→ stadig dag 1 indtil 06
    g.state.raid.pending = { day: 1, party: ['thief'], known: true };
    g.advanceToNextMorning();
    g.advance(60);
    expect(g.state.raid.pending).toBeNull();
  });
});
