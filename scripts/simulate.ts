/**
 * Kører simulationen uden grafik: npm run sim -- [dage] [seed] [strategi]
 * Strategier: flittig (vander hver dag) | doven (vander hver anden dag)
 * Spilleren graver også en gang ud til et svampekammer ved vandåren og indretter det.
 * Bruges til at balancere tallene i src/data/*.json.
 */
import { Game, newGame } from '../src/sim/game';
import { cellAt, fungusStats, idx, MONSTERS, toggleFungus, toggleMark } from '../src/sim/underworld';

const days = Number(process.argv[2] ?? 30);
const seed = Number(process.argv[3] ?? 1);
const strategy = process.argv[4] ?? 'flittig';

const game = new Game(newGame(seed));
game.events.on('threshold', ({ threshold }) => console.log(`  ⚠ Mistanke passerede ${threshold}`));
game.events.on('log', ({ text }) => {
  if (!/^(Solgte|\+1 omdømme|Lønningsdag)/.test(text)) console.log(`  · ${text}`);
});
game.events.on('raidReport', ({ lines }) => console.log(`  ⚔ RAPPORT: ${lines.join(' ')}`));

// Gang fra startrummet ud mod vandåren ved (13,9) og et svampekammer på 3×3.
const uw = game.state.underworld;
const corridor = [[8, 4], [9, 4], [10, 4], [11, 4], [11, 5], [11, 6]];
const chamber: number[] = [];
for (let y = 7; y <= 9; y++) for (let x = 10; x <= 12; x++) chamber.push(idx(x, y));
for (const [x, y] of corridor) toggleMark(uw, idx(x, y));
for (const c of chamber) toggleMark(uw, c);

const t0 = performance.now();
for (let d = 0; d < days; d++) {
  const s = game.state;
  s.plots.forEach((_, i) => {
    if (game.isRipe(i)) game.harvest(i);
  });
  // Indret udgravede felter i kammeret som svampegulv.
  for (const c of chamber) if (cellAt(uw, c) === '.') toggleFungus(uw, c);

  if (d === 2) {
    game.buildBench(idx(4, 5));
    game.cycleRecipe(idx(4, 5)); // eliksir
  }
  game.advance(4 * 60); // torvet kl. 10
  game.sellAllTo('stall');
  game.talk('freja');
  game.sellAllTo('freja');
  game.advance(2 * 60); // kroen åbner kl. 11
  game.talk('astrid');
  if (s.raid.pending?.known) {
    for (const c of [idx(3, 3), idx(4, 2)]) game.placeTrap(c, 'spore');
  }
  s.plots.forEach((p, i) => {
    if (!p.cropId) game.plant(i, game.plantable()[0]);
    if (strategy === 'flittig' || s.clock.day % 2 === 0) game.water(i);
  });

  const before = s.suspicion.history.length;
  game.advanceToNextMorning();
  const why = s.suspicion.history
    .slice(before)
    .map((h) => `${h.amount > 0 ? '+' : ''}${h.amount} ${h.reason}`)
    .join('; ');
  const f = fungusStats(uw);
  const mons = uw.monsters
    .map((m) => `${m.name}(${MONSTERS[m.kind].name[0]}) sult ${m.hunger} humør ${m.mood}${m.striking ? ' STREJKE' : ''}`)
    .join(', ');
  console.log(
    `Dag ${String(s.clock.day - 1).padStart(2)}  guld ${String(s.gold).padStart(4)}  omd ${String(s.reputation).padStart(3)}  mist ${s.suspicion.value.toFixed(1).padStart(5)}  svampe ${String(s.inventory.mushroom).padStart(3)} søvn ${s.inventory.sleepcap ?? 0} kryst ${s.inventory.crystal ?? 0} elix ${(s.inventory.elixir_1 ?? 0) + (s.inventory.elixir_2 ?? 0) + (s.inventory.elixir_3 ?? 0)}  kammer ${f.cells} (fugt ${f.humidity.toFixed(2)})  gravemærker ${uw.marks.length}`,
  );
  console.log(`         ${mons}${why ? '\n         ← ' + why : ''}`);
}
console.log(`\n${days} dage simuleret på ${(performance.now() - t0).toFixed(0)} ms (strategi: ${strategy}, seed ${seed})`);
