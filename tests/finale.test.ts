import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';

describe('år og finale', () => {
  it('årsopgørelse ved årsskiftet', () => {
    const g = new Game(newGame(1));
    const titles: string[] = [];
    g.events.on('notice', ({ title }) => titles.push(title));
    while (g.state.clock.day < 58) g.advanceToNextMorning();
    expect(titles).toContain('År 1 er gået');
  });

  it('porten sover før år 3 og det stille liv kan altid vælges', () => {
    const g = new Game(newGame(1));
    expect(g.gateStatus()).toBe('sealed');
    g.state.clock.day = 120;
    expect(g.gateStatus()).toBe('open');
    expect(g.chooseFinale('shadow')).toMatch(/Endnu ikke/);
    let fin = '';
    g.events.on('finale', ({ title }) => (fin = title));
    expect(g.chooseFinale('quiet')).toBeNull();
    expect(fin).toMatch(/stille/);
    expect(g.gateStatus()).toBe('done');
  });

  it('korstoget: inkvisitoren kommer, og udfaldet afgør slutningen', () => {
    const g = new Game(newGame(3));
    g.state.clock.day = 120;
    g.state.clock.minute = 10 * 60;
    g.state.stats.earned = 9000;
    g.state.suspicion.value = 10;
    expect(g.chooseFinale('shadow')).toBeNull();
    expect(g.state.raid.pending?.party[0]).toBe('malthe');
    expect(g.gateStatus()).toBe('pending');
    let fin = '';
    g.events.on('finale', ({ title }) => (fin = title));
    // Lad natten gå. Uden forsvar slipper Malthe sandsynligvis væk – så prøver man igen om en uge.
    g.advance(22 * 60);
    expect(['done', 'cooldown']).toContain(g.gateStatus());
    if (g.gateStatus() === 'done') expect(fin).toMatch(/Skyggernes/);
  });

  it('næste generation arver lidt guld', () => {
    const g = new Game(newGame(1));
    g.state.gold = 3000;
    g.state.flags = { ending_bridge: true };
    const next = g.nextGeneration();
    expect(next.generation).toBe(2);
    expect(next.gold).toBeGreaterThan(newGame(1).gold);
    expect(next.flags?.ancestor_bridge).toBe(true);
    const g2 = new Game(next);
    expect(g2.state.clock.day).toBe(1);
  });
});
