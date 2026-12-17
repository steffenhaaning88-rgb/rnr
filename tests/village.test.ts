import { describe, expect, it } from 'vitest';
import { fish, season } from '../src/sim/farm';
import { Game, newGame } from '../src/sim/game';
import { idx } from '../src/sim/underworld';
import {
  bribeVagn, deliverOrder, donate, friendship, giveGift, goDormant, perk, plantEvidence, planCharity, reaction,
} from '../src/sim/village';

describe('venskab og gaver', () => {
  it('yndlingsgaver giver mere venskab end gaver de hader', () => {
    const g = new Game(newGame());
    g.state.inventory.pumpkin = 1;
    g.state.inventory.mushroom = 10;
    expect(reaction('henrik', 'pumpkin')).toBe('loved');
    expect(giveGift(g, 'henrik', 'pumpkin').ok).toBe(true);
    expect(friendship(g, 'henrik')).toBe(2);
    expect(giveGift(g, 'henrik', 'mushroom').ok).toBe(false); // kun én gave om dagen
    expect(giveGift(g, 'torben', 'mushroom').ok).toBe(true);
  });

  it('venskab låser fordele op: Henrik giver rabat på frø', () => {
    const g = new Game(newGame());
    expect(g.seedPrice('potato')).toBe(10);
    g.state.npcs.henrik.friendship = 3;
    expect(perk(g, 'henrik', 3)).toBe(true);
    expect(g.seedPrice('potato')).toBe(9);
  });

  it('Freja betaler mere, når I er venner', () => {
    const g = new Game(newGame());
    const base = g.price('elixir_2');
    g.state.npcs.freja.friendship = 6;
    expect(g.price('elixir_2')).toBe(Math.round(base * 1.2));
  });
});

describe('måder at sænke mistanken', () => {
  const suspicious = () => {
    const g = new Game(newGame());
    g.state.gold = 2000;
    g.addSuspicion(60, 'test');
    g.advance(4 * 60); // kl. 10
    return g;
  };

  it('donation', () => {
    const g = suspicious();
    const v = g.state.suspicion.value;
    expect(donate(g)).toBeNull();
    expect(g.state.suspicion.value).toBe(v - 8);
  });

  it('bestikkelse kræver 6 hjerter hos Vagn', () => {
    const g = suspicious();
    expect(bribeVagn(g)).not.toBeNull();
    g.state.npcs.vagn.friendship = 6;
    expect(bribeVagn(g)).toBeNull();
    expect(bribeVagn(g)).not.toBeNull(); // nedkøling
  });

  it('falske spor ved møllen kræver et heltevåben', () => {
    const g = suspicious();
    expect(plantEvidence(g)).not.toBeNull();
    g.state.inventory.gear = 1;
    const v = g.state.suspicion.value;
    expect(plantEvidence(g)).toBeNull();
    expect(g.state.suspicion.value).toBe(v - 15);
  });

  it('hemmelig velgørenhed udføres kl. 03', () => {
    const g = suspicious();
    g.state.suspicion.value = 20; // under 25: Vagn patruljerer ikke
    expect(planCharity(g)).toBeNull();
    const v = g.state.suspicion.value;
    g.advance(17 * 60); // til kl. 03
    expect(g.state.suspicion.value).toBeLessThan(v - 10);
  });

  it('dvale: monstrene graver ikke, og mistanken falder hurtigere', () => {
    const g = suspicious();
    expect(goDormant(g)).toBeNull();
    g.state.underworld.marks.push(idx(8, 4));
    const v = g.state.suspicion.value;
    g.advanceToNextMorning();
    expect(g.state.underworld.cells[idx(8, 4)]).toBe('#');
    expect(g.state.suspicion.value).toBeLessThan(v - 3);
  });
});

describe('gården', () => {
  it('årstiderne skifter hver 14. dag', () => {
    expect(season(1)).toBe(0);
    expect(season(15)).toBe(1);
    expect(season(43)).toBe(3);
    expect(season(57)).toBe(0);
  });

  it('hønsehus giver æg hver morgen', () => {
    const g = new Game(newGame());
    g.state.farm.coop = true;
    g.advanceToNextMorning();
    expect(g.state.inventory.egg).toBe(3);
  });

  it('vandingsanlæg vander alle marker', () => {
    const g = new Game(newGame());
    g.state.farm.sprinkler = true;
    g.plant(0, 'potato');
    g.advanceToNextMorning();
    expect(g.state.plots[0].watered).toBe(true);
  });

  it('fiskeri giver fisk og til sidst en gammel nøgle', () => {
    const g = new Game(newGame());
    g.advanceToNextMorning();
    g.advanceToNextMorning(); // dag 3
    let key = false;
    for (let i = 0; i < 12 && !key; i++) {
      const r = fish(g);
      if (typeof r !== 'string' && r.item === 'key') key = true;
      if (g.phase === 'night') g.advanceToNextMorning();
    }
    expect(key).toBe(true);
    expect(g.state.inventory.key).toBe(1);
  });

  it('bestillinger kan leveres for guld og venskab', () => {
    const g = new Game(newGame());
    for (let d = 0; d < 4; d++) g.advanceToNextMorning();
    const o = g.state.orders![0];
    expect(o).toBeDefined();
    g.state.inventory[o.item] = o.qty;
    const gold = g.state.gold;
    expect(deliverOrder(g, o.id)).toBeNull();
    expect(g.state.gold).toBe(gold + o.reward);
  });

  it('hjertet kan flyttes', () => {
    const g = new Game(newGame());
    g.state.gold = 500;
    expect(g.moveHeart(idx(3, 5))).toBeNull();
    expect(g.state.underworld.cells[idx(3, 5)]).toBe('H');
    expect(g.state.underworld.cells[idx(6, 3)]).toBe('.');
  });
});
