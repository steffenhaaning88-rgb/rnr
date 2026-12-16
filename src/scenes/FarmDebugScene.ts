import Phaser from 'phaser';
import { formatTime, Phase } from '../sim/clock';
import { CROPS, Game, newGame } from '../sim/game';

const SAVE_KEY = 'rnr-save-v1';
const TILE = 32; // 32×32 pixelart
const SCALE = 3;
/** Spilminutter pr. rigtigt sekund ved de tre hastigheder (tast 1/2/3). */
const SPEEDS = [10, 40, 200];

const PHASE_BG: Record<Phase, number> = { day: 0x5d8a3a, dusk: 0x8a5a3a, night: 0x1d1a2e };
const PHASE_NAME: Record<Phase, string> = { day: 'Dag · overfladen', dusk: 'Skumring', night: 'Nat · underverdenen' };

/**
 * Trin 1: en midlertidig debug-skærm oven på sim-kernen.
 * Al logik ligger i src/sim – scenen tegner kun og sender klik videre.
 * Firkanterne bliver udskiftet med 32×32 pixelart i trin 2.
 */
export class FarmDebugScene extends Phaser.Scene {
  private game_!: Game;
  private speed = 0;
  private paused = false;
  private carry = 0;

  private hud!: Phaser.GameObjects.Text;
  private reasons!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Graphics;
  private plotGfx: Phaser.GameObjects.Rectangle[] = [];
  private plotLabels: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('FarmDebug');
  }

  create(): void {
    this.game_ = this.loadOrNew();
    this.bindSim();

    const textStyle = { fontFamily: 'monospace', fontSize: '18px', color: '#f3ead7' };
    this.hud = this.add.text(24, 20, '', textStyle);
    this.bar = this.add.graphics();
    this.reasons = this.add.text(560, 120, '', { ...textStyle, fontSize: '14px', wordWrap: { width: 380 } });
    this.add
      .text(24, 500, 'Klik mark: plant → vand → høst   S: sælg   Mellemrum: pause   1/2/3: fart   N: næste morgen   R: nyt spil', {
        ...textStyle,
        fontSize: '13px',
        color: '#cdbfa3',
      });

    const size = TILE * SCALE;
    this.game_.state.plots.forEach((_, i) => {
      const x = 60 + (i % 3) * (size + 16) + size / 2;
      const y = 200 + Math.floor(i / 3) * (size + 16) + size / 2;
      const r = this.add.rectangle(x, y, size, size, 0x6b4a2b).setStrokeStyle(3, 0x2b1d10).setInteractive();
      r.on('pointerdown', () => this.clickPlot(i));
      this.plotGfx.push(r);
      this.plotLabels.push(this.add.text(x, y, '', { ...textStyle, fontSize: '13px', align: 'center' }).setOrigin(0.5));
    });

    const kb = this.input.keyboard!;
    kb.on('keydown-SPACE', () => (this.paused = !this.paused));
    kb.on('keydown-ONE', () => (this.speed = 0));
    kb.on('keydown-TWO', () => (this.speed = 1));
    kb.on('keydown-THREE', () => (this.speed = 2));
    kb.on('keydown-N', () => this.game_.advanceToNextMorning());
    kb.on('keydown-S', () => this.act(this.game_.sell('potato')));
    kb.on('keydown-R', () => {
      localStorage.removeItem(SAVE_KEY);
      this.game_ = new Game(newGame(Date.now() % 100000));
      this.bindSim();
    });

    this.redraw();
  }

  update(_t: number, dtMs: number): void {
    if (!this.paused) {
      this.carry += (dtMs / 1000) * SPEEDS[this.speed];
      const whole = Math.floor(this.carry);
      if (whole > 0) {
        this.carry -= whole;
        this.game_.advance(whole);
      }
    }
    this.redraw();
  }

  private loadOrNew(): Game {
    try {
      const json = localStorage.getItem(SAVE_KEY);
      if (json) return Game.load(json);
    } catch (e) {
      console.warn('Kunne ikke indlæse gemt spil', e);
    }
    return new Game(newGame(Date.now() % 100000));
  }

  private bindSim(): void {
    const ev = this.game_.events;
    ev.on('newDay', () => {
      try {
        localStorage.setItem(SAVE_KEY, this.game_.save());
      } catch {
        /* gem er en bekvemmelighed – ignorer fejl */
      }
    });
    ev.on('suspicion', ({ amount, reason }) => {
      if (amount >= 1) this.toast(`${amount > 0 ? '+' : ''}${amount.toFixed(1)} mistanke: ${reason}`, amount > 0);
    });
    ev.on('threshold', ({ threshold }) => this.toast(`⚠ Mistanken har passeret ${threshold}!`, true));
    ev.on('log', ({ text }) => this.toast(text, false));
  }

  private clickPlot(i: number): void {
    const g = this.game_;
    const p = g.state.plots[i];
    if (!p.cropId) this.act(g.plant(i, 'potato'));
    else if (g.isRipe(i)) this.act(g.harvest(i));
    else this.act(g.water(i));
  }

  private act(error: string | null): void {
    if (error) this.toast(error, false);
  }

  private toastCount = 0;

  private toast(text: string, bad: boolean): void {
    // Stabl beskeder, så de ikke ligger oven i hinanden.
    const slot = this.toastCount++ % 4;
    this.time.delayedCall(2600, () => this.toastCount--);
    const t = this.add
      .text(480, 470 - slot * 30, text, {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: bad ? '#ffb199' : '#f3ead7',
        backgroundColor: '#000000aa',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: t, y: t.y - 50, alpha: 0, duration: 2600, onComplete: () => t.destroy() });
  }

  private redraw(): void {
    const g = this.game_;
    const s = g.state;
    this.cameras.main.setBackgroundColor(PHASE_BG[g.phase]);

    const inv = s.inventory.potato ?? 0;
    this.hud.setText(
      `${formatTime(s.clock)}  ·  ${PHASE_NAME[g.phase]}${this.paused ? '  (PAUSE)' : `  ×${SPEEDS[this.speed]}`}\n` +
        `Guld ${s.gold}   Omdømme ${s.reputation}   Kartofler på lager ${inv}`,
    );

    // Mistanke-bjælke med tærskler
    const x = 560, y = 80, w = 360, h = 16;
    this.bar.clear();
    this.bar.fillStyle(0x000000, 0.5).fillRect(x, y, w, h);
    this.bar.fillStyle(0xc0392b, 1).fillRect(x, y, (w * s.suspicion.value) / 100, h);
    this.bar.lineStyle(2, 0xf3ead7, 0.6);
    for (const t of [25, 50, 75]) this.bar.lineBetween(x + (w * t) / 100, y - 3, x + (w * t) / 100, y + h + 3);
    const last = s.suspicion.history.slice(-6).reverse();
    this.reasons.setText(
      `Mistanke ${s.suspicion.value.toFixed(1)} / 100 – hvorfor:\n` +
        (last.length
          ? last.map((c) => `Dag ${c.day}: ${c.amount > 0 ? '+' : ''}${c.amount}  ${c.reason}`).join('\n')
          : '(intet endnu)'),
    );

    s.plots.forEach((p, i) => {
      const ripe = g.isRipe(i);
      this.plotGfx[i].setFillStyle(!p.cropId ? 0x6b4a2b : ripe ? 0xd9b23a : p.watered ? 0x3f5f2a : 0x7d6a3a);
      this.plotLabels[i].setText(
        !p.cropId ? 'tom' : ripe ? 'HØST' : `${CROPS[p.cropId].name}\n${p.daysGrown}/${CROPS[p.cropId].daysToGrow}\n${p.watered ? 'vandet' : 'tør'}`,
      );
    });
  }
}
