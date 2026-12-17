import { describe, expect, it } from 'vitest';
import { Game, newGame } from '../src/sim/game';
import { contribute, hasProject, isMarketDay, nextStory } from '../src/sim/town';
import { buyFarmThing } from '../src/sim/farm';

describe('byen udvikler sig', () => {
  it('projekter bygges af spillerens bidrag og byens opsparing', () => {
    const g = new Game(newGame(1));
    g.state.gold = 1000;
    expect(contribute(g, 'bridge', 100)).toBeNull();
    expect(hasProject(g, 'bridge')).toBe(false);
    for (let d = 0; d < 60 && !hasProject(g, 'bridge'); d++) g.advanceToNextMorning();
    expect(hasProject(g, 'bridge')).toBe(true);
    while (g.state.clock.day % 7 !== 6) g.advanceToNextMorning();
    expect(isMarketDay(g)).toBe(true);
    expect(g.price('potato')).toBeGreaterThan(22);
  });

  it('drivhuset lader de første marker gro om vinteren', () => {
    const g = new Game(newGame(1));
    g.state.gold = 2000;
    g.state.clock.day = 43; // vinter
    expect(g.plant(0, 'potato')).toMatch(/kan ikke sås/);
    expect(buyFarmThing(g, 'greenhouse')).toBeNull();
    expect(g.plant(0, 'potato')).toBeNull();
    expect(g.plant(5, 'potato')).toMatch(/kan ikke sås/);
  });

  it('skjult kælderindgang: ingen vidner', () => {
    const g = new Game(newGame(1));
    g.state.farm.hiddenHatch = true;
    const before = g.state.suspicion.value;
    g.witnessHatch(['vagn', 'ida', 'malthe']);
    expect(g.state.suspicion.value).toBe(before);
  });

  it('personlige historier ved 3, 6 og 9 hjerter', () => {
    const g = new Game(newGame(1));
    expect(nextStory(g, 'torben')).toBeNull();
    g.state.npcs.torben.friendship = 9;
    expect(nextStory(g, 'torben')?.title).toBe('Torbens hammer');
    expect(nextStory(g, 'torben')?.title).toBe('En usædvanlig bestilling');
    const last = nextStory(g, 'torben');
    expect(last?.text).toMatch(/imp-våben/);
    expect(g.inv.impweapon).toBe(2);
    expect(nextStory(g, 'torben')).toBeNull();
  });
});
