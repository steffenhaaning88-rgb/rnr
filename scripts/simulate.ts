/**
 * Kører simulationen uden grafik: npm run sim -- [dage] [seed] [strategi]
 * Strategier: flittig (vander hver dag) | doven (vander hver anden dag)
 * Bruges til at balancere tallene i src/data/*.json.
 */
import { formatTime } from '../src/sim/clock';
import { Game, newGame } from '../src/sim/game';

const days = Number(process.argv[2] ?? 30);
const seed = Number(process.argv[3] ?? 1);
const strategy = process.argv[4] ?? 'flittig';

const game = new Game(newGame(seed));
game.events.on('threshold', ({ threshold }) => console.log(`  ⚠ Mistanke passerede ${threshold}`));

const t0 = performance.now();
for (let d = 0; d < days; d++) {
  const s = game.state;
  // Morgenrutine kl. 06:00: høst, sælg, plant, vand.
  s.plots.forEach((_, i) => {
    if (game.isRipe(i)) game.harvest(i);
  });
  game.advance(4 * 60); // gå på torvet kl. 10
  game.sell('potato');
  s.plots.forEach((p, i) => {
    if (!p.cropId) game.plant(i, 'potato');
    if (strategy === 'flittig' || s.clock.day % 2 === 0) game.water(i);
  });

  const before = s.suspicion.history.length;
  game.advanceToNextMorning();
  const dayChanges = s.suspicion.history.slice(before);
  const why = dayChanges.map((h) => `${h.amount > 0 ? '+' : ''}${h.amount} ${h.reason}`).join('; ');
  console.log(
    `${formatTime({ ...s.clock, day: s.clock.day - 1 })}  guld ${String(s.gold).padStart(4)}  omdømme ${String(s.reputation).padStart(3)}  mistanke ${s.suspicion.value.toFixed(1).padStart(5)}${why ? '  ← ' + why : ''}`,
  );
}
console.log(`\n${days} dage simuleret på ${(performance.now() - t0).toFixed(0)} ms (strategi: ${strategy}, seed ${seed})`);
