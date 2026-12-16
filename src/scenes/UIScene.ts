import Phaser from 'phaser';
import { formatTime, Phase } from '../sim/clock';
import type { SurfaceScene } from './SurfaceScene';
import { SPEEDS } from './shared';

const W = 960, H = 540;
const FONT = { fontFamily: 'monospace', fontSize: '16px', color: '#f3ead7' };
const PHASE_NAME: Record<Phase, string> = { day: 'Dag', dusk: 'Skumring', night: 'Nat' };

/** Mørke ud fra klokken: 0 = fuldt dagslys. */
function darknessAt(minute: number): number {
  const h = minute / 60;
  if (h >= 6 && h < 17) return 0;
  if (h >= 17 && h < 18) return (h - 17) * 0.12;
  if (h >= 18 && h < 20) return 0.12 + ((h - 18) / 2) * 0.43;
  if (h >= 20 || h < 5) return 0.55;
  return 0.55 * (6 - h); // 05–06: daggry
}

/** UI-laget ligger over verden og zoomes ikke. */
export class UIScene extends Phaser.Scene {
  private surface!: SurfaceScene;
  private bound = false;
  private dark!: Phaser.GameObjects.Rectangle;
  private hud!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Graphics;
  private suspLabel!: Phaser.GameObjects.Text;
  private reasons!: Phaser.GameObjects.Text;
  private reasonsBg!: Phaser.GameObjects.Rectangle;
  private hint!: Phaser.GameObjects.Text;
  private dialog!: Phaser.GameObjects.Container;
  private dialogName!: Phaser.GameObjects.Text;
  private dialogText!: Phaser.GameObjects.Text;
  private toastList: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('UI');
  }

  create(): void {
    this.surface = this.scene.get('Surface') as SurfaceScene;

    this.dark = this.add.rectangle(0, 0, W, H, 0x10142e, 0).setOrigin(0);

    this.add.rectangle(12, 12, 330, 58, 0x000000, 0.45).setOrigin(0);
    this.hud = this.add.text(24, 20, '', FONT);

    this.add.rectangle(W - 352, 12, 340, 58, 0x000000, 0.45).setOrigin(0);
    this.suspLabel = this.add.text(W - 340, 18, '', { ...FONT, fontSize: '14px' });
    this.bar = this.add.graphics();

    this.reasonsBg = this.add.rectangle(W - 352, 76, 340, 150, 0x000000, 0.6).setOrigin(0).setVisible(false);
    this.reasons = this.add
      .text(W - 340, 84, '', { ...FONT, fontSize: '13px', wordWrap: { width: 316 } })
      .setVisible(false);

    this.hint = this.add
      .text(W / 2, H - 70, '', { ...FONT, backgroundColor: '#000000aa', padding: { x: 10, y: 5 } })
      .setOrigin(0.5);
    this.add
      .text(W / 2, H - 16, 'Piletaster/WASD: gå   E/mellemrum: handling   Tab: mistanke   P: pause   1/2/3: tid   F9: nyt spil', {
        ...FONT,
        fontSize: '12px',
        color: '#cdbfa3',
      })
      .setOrigin(0.5);

    // Dialogboks
    const box = this.add.rectangle(0, 0, 760, 130, 0x1d1612, 0.94).setOrigin(0).setStrokeStyle(3, 0xc9a87a);
    this.dialogName = this.add.text(20, 12, '', { ...FONT, fontSize: '17px', color: '#e8c66a' });
    this.dialogText = this.add.text(20, 40, '', { ...FONT, wordWrap: { width: 720 }, lineSpacing: 4 });
    const more = this.add.text(740, 108, 'E ▸', { ...FONT, fontSize: '13px', color: '#cdbfa3' }).setOrigin(1, 0.5);
    this.dialog = this.add.container(100, H - 190, [box, this.dialogName, this.dialogText, more]).setVisible(false);

    const kb = this.input.keyboard!;
    kb.on('keydown-TAB', () => {
      const v = !this.reasons.visible;
      this.reasons.setVisible(v);
      this.reasonsBg.setVisible(v);
    });
    const close = () => {
      if (!this.dialog.visible) return;
      this.dialog.setVisible(false);
      // Vent et frame, så samme tastetryk ikke starter en ny handling.
      this.time.delayedCall(50, () => (this.surface.dialogOpen = false));
    };
    kb.on('keydown-E', close);
    kb.on('keydown-SPACE', close);
    kb.on('keydown-ESC', close);
  }

  private bind(): void {
    const s = this.surface;
    s.events.on('toast', (t: string) => this.toast(t, false));
    s.events.on('dialog', ({ name, line }: { name: string; line: string }) => {
      this.dialogName.setText(name);
      this.dialogText.setText(line);
      this.dialog.setVisible(true);
      s.dialogOpen = true;
    });
    const ev = s.sim.events;
    ev.on('suspicion', ({ amount, reason }) => {
      if (amount >= 1) this.toast(`+${amount.toFixed(1)} mistanke: ${reason}`, true);
    });
    ev.on('threshold', ({ threshold }) => this.toast(`⚠ Mistanken har passeret ${threshold}!`, true));
    ev.on('log', ({ text }) => this.toast(text, false));
    ev.on('newDay', ({ day }) => this.toast(`Dag ${day} begynder · spillet er gemt`, false));
    this.bound = true;
  }

  private toast(text: string, bad: boolean): void {
    // Højst 4 beskeder ad gangen; den ældste forsvinder først.
    if (this.toastList.length >= 4) this.toastList.shift()?.destroy();
    const t = this.add
      .text(W / 2, 0, text, {
        ...FONT,
        fontSize: '15px',
        color: bad ? '#ffb199' : '#f3ead7',
        backgroundColor: '#000000bb',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5);
    this.toastList.push(t);
    this.layoutToasts();
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 2200,
      duration: 800,
      onComplete: () => {
        this.toastList = this.toastList.filter((x) => x !== t);
        t.destroy();
        this.layoutToasts();
      },
    });
  }

  private layoutToasts(): void {
    this.toastList.forEach((t, i) => t.setY(100 + i * 32));
  }

  update(): void {
    if (!this.surface?.sim) return;
    if (!this.bound) this.bind();
    const ui = this.surface.ui;
    const g = ui.game;
    const s = g.state;

    this.dark.setFillStyle(0x10142e, darknessAt(s.clock.minute));

    const inv = s.inventory.potato ?? 0;
    this.hud.setText(
      `${formatTime(s.clock)} · ${PHASE_NAME[g.phase]}${ui.paused ? ' (PAUSE)' : SPEEDS[ui.speed] > 10 ? ` ×${SPEEDS[ui.speed] / 10}` : ''}\n` +
        `Guld ${s.gold}  Omdømme ${s.reputation}  Kartofler ${inv}`,
    );

    const v = s.suspicion.value;
    this.suspLabel.setText(`Mistanke ${v.toFixed(0)}/100   (Tab: hvorfor?)`);
    const x = W - 340, y = 44, w = 316, h = 14;
    this.bar.clear();
    this.bar.fillStyle(0x000000, 0.6).fillRect(x, y, w, h);
    this.bar.fillStyle(v >= 50 ? 0xc0392b : v >= 25 ? 0xd98a2b : 0x8fae4a, 1).fillRect(x, y, (w * v) / 100, h);
    this.bar.lineStyle(2, 0xf3ead7, 0.6);
    for (const t of [25, 50, 75]) this.bar.lineBetween(x + (w * t) / 100, y - 2, x + (w * t) / 100, y + h + 2);

    if (this.reasons.visible) {
      const last = s.suspicion.history.slice(-7).reverse();
      this.reasons.setText(
        last.length
          ? last.map((c) => `Dag ${c.day}: ${c.amount > 0 ? '+' : ''}${c.amount}  ${c.reason}`).join('\n')
          : 'Ingen mistanke endnu. Bliv ved med det.',
      );
    }

    this.hint.setText(ui.hint).setVisible(!!ui.hint);
  }
}
