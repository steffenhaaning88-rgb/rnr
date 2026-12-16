import Phaser from 'phaser';
import { sfx } from '../audio';
import { Game, newGame } from '../sim/game';
import { SAVE_KEY, Session, TILE } from './shared';

const W = 960, H = 540;
const FONT = { fontFamily: 'monospace', color: '#f3ead7' };

/** Titelskærm: fortsæt det gemte spil eller start forfra. */
export class TitleScene extends Phaser.Scene {
  private options: Array<{ label: string; run: () => void }> = [];
  private selected = 0;
  private texts: Phaser.GameObjects.Text[] = [];
  private confirmNew = false;

  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#0d0b0a');
    // Et lille udsnit af verden: gården ovenpå, kælderen nedenunder.
    const grass = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0];
    for (let x = 0; x < 15; x++) {
      this.add.image(x * TILE * 2, 300, 'tilesheet', grass[x]).setOrigin(0).setScale(2);
      this.add.image(x * TILE * 2, 364, 'uw_tiles', 0).setOrigin(0).setScale(2);
      this.add.image(x * TILE * 2, 364, 'uw_tiles', 12).setOrigin(0).setScale(2);
      this.add.image(x * TILE * 2, 428, 'uw_tiles', x === 7 ? 3 : x % 4 === 1 ? 2 : 1).setOrigin(0).setScale(2);
      this.add.image(x * TILE * 2, 492, 'uw_tiles', x % 5 === 2 ? 8 : 0).setOrigin(0).setScale(2);
    }
    this.add.image(200, 300, 'tilesheet', 7).setOrigin(0).setScale(2);
    this.add.image(680, 300, 'tilesheet', 7).setOrigin(0).setScale(2);
    this.add.image(470, 330, 'crops', 4).setOrigin(0).setScale(2);
    this.add.image(330, 364, 'player', 0).setOrigin(0).setScale(2);
    this.add.image(560, 428, 'imp', 0).setOrigin(0).setScale(2);
    this.add.image(380, 428, 'myconid', 0).setOrigin(0).setScale(2);
    this.add.image(260, 428, 'mushrooms', 3).setOrigin(0).setScale(2);
    const glow = this.add.circle(480, 460, 40, 0xff3355, 0.2).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, scale: 1.3, alpha: 0.08, duration: 900, yoyo: true, repeat: -1 });

    this.add.text(W / 2, 70, 'Roots & Ruin', { ...FONT, fontSize: '56px', color: '#e8c66a', stroke: '#3a2615', strokeThickness: 8 }).setOrigin(0.5);
    this.add
      .text(W / 2, 128, 'Landmand om dagen. Herre over kælderen om natten.', { ...FONT, fontSize: '16px', color: '#cdbfa3' })
      .setOrigin(0.5);

    let save: Game | null = null;
    try {
      const json = localStorage.getItem(SAVE_KEY);
      if (json) save = Game.load(json);
    } catch {
      save = null;
    }
    if (save && !save.state.gameOver) {
      const s = save;
      this.options.push({ label: `Fortsæt  (dag ${s.state.clock.day}, ${s.state.gold} guld)`, run: () => this.start(s, false) });
    }
    this.options.push({
      label: 'Nyt spil',
      run: () => {
        if (save && !save.state.gameOver && !this.confirmNew) {
          this.confirmNew = true;
          this.texts[this.options.length - 1].setText('Nyt spil – sikker? Det gemte spil slettes (Enter)');
          return;
        }
        localStorage.removeItem(SAVE_KEY);
        this.start(new Game(newGame(Date.now() % 100000)), true);
      },
    });

    this.options.forEach((o, i) => {
      const t = this.add
        .text(W / 2, 185 + i * 40, o.label, { ...FONT, fontSize: '20px', backgroundColor: '#00000088', padding: { x: 14, y: 6 } })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => this.select(i));
      t.on('pointerdown', () => {
        this.select(i);
        o.run();
      });
      this.texts.push(t);
    });
    this.select(0);

    this.add
      .text(W / 2, H - 14, '↑/↓ og Enter · N slår lyden fra/til i spillet', { ...FONT, fontSize: '12px', color: '#8a7f6a' })
      .setOrigin(0.5, 1);

    const kb = this.input.keyboard!;
    kb.on('keydown-UP', () => this.select((this.selected + this.options.length - 1) % this.options.length));
    kb.on('keydown-DOWN', () => this.select((this.selected + 1) % this.options.length));
    kb.on('keydown-W', () => this.select((this.selected + this.options.length - 1) % this.options.length));
    kb.on('keydown-S', () => this.select((this.selected + 1) % this.options.length));
    const go = () => this.options[this.selected].run();
    kb.on('keydown-ENTER', go);
    kb.on('keydown-E', go);
    kb.on('keydown-SPACE', go);
  }

  private select(i: number): void {
    if (i !== this.selected) sfx('click');
    this.selected = i;
    this.texts.forEach((t, k) => t.setColor(k === i ? '#e8c66a' : '#f3ead7').setScale(k === i ? 1.05 : 1));
  }

  private start(game: Game, fresh: boolean): void {
    sfx('door');
    this.registry.set('session', new Session(game));
    this.registry.set('freshGame', fresh);
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Surface');
      this.scene.launch('UI');
    });
  }
}
