import Phaser from 'phaser';
import { TILE } from './shared';

export { TILE };

/** Indlæser grafik, opretter den fælles session og starter verdenen + UI-laget. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const sheet = (key: string, file = key) =>
      this.load.spritesheet(key, `assets/${file}.png`, { frameWidth: TILE, frameHeight: TILE });
    this.load.image('tiles', 'assets/tiles.png');
    sheet('tilesheet', 'tiles');
    sheet('crops');
    sheet('ground');
    this.load.spritesheet('props', 'assets/props.png', { frameWidth: TILE, frameHeight: 56 });
    sheet('player');
    sheet('henrik');
    for (const k of ['astrid', 'freja', 'torben', 'warrior', 'thief', 'paladin', 'vagn', 'ida', 'malthe']) sheet(k);
    sheet('uw_tiles');
    this.load.spritesheet('uw_blocks', 'assets/uw_blocks.png', { frameWidth: TILE, frameHeight: 44 });
    this.load.image('uw_heart', 'assets/uw_heart.png');
    this.load.image('uw_bench', 'assets/uw_bench.png');
    for (const k of ['door', 'chest', 'statue', 'cage', 'coffin', 'gate']) this.load.image(`uw_${k}`, `assets/uw_${k}.png`);
    for (const k of ['gargoyle', 'hellhound', 'imp_armed', 'vampire', 'salamander']) sheet(k);
    sheet('mushrooms');
    sheet('imp');
    sheet('myconid');
    sheet('golem');
  }

  create(): void {
    // Gåanimationer: rækker = ned, op, venstre, højre; kolonner = stå, skridt A, skridt B.
    for (const who of ['player', 'henrik', 'astrid', 'freja', 'torben', 'warrior', 'thief', 'paladin', 'vagn', 'ida', 'malthe']) {
      ['down', 'up', 'left', 'right'].forEach((dir, row) => {
        this.anims.create({
          key: `${who}-walk-${dir}`,
          frames: this.anims.generateFrameNumbers(who, { frames: [row * 3 + 1, row * 3, row * 3 + 2, row * 3] }),
          frameRate: 8,
          repeat: -1,
        });
      });
    }
    for (const who of ['imp', 'myconid', 'golem', 'gargoyle', 'hellhound', 'imp_armed', 'vampire', 'salamander']) {
      this.anims.create({
        key: `${who}-walk`,
        frames: this.anims.generateFrameNumbers(who, { frames: [1, 0, 2, 0] }),
        frameRate: who.startsWith('imp') || who === 'hellhound' || who === 'salamander' ? 10 : who === 'golem' ? 4 : 6,
        repeat: -1,
      });
    }
    // Blødt lys-gradient til lygter og vinduer om natten.
    const c = this.textures.createCanvas('glow', 128, 128)!;
    const ctx = c.getContext();
    const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
    c.refresh();
    this.scene.start('Title');
  }
}
