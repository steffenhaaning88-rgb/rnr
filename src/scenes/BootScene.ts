import Phaser from 'phaser';
import { loadOrNewGame, Session, TILE } from './shared';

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
    sheet('player');
    sheet('henrik');
    for (const k of ['astrid', 'freja', 'torben', 'warrior', 'thief']) sheet(k);
    sheet('uw_tiles');
    sheet('mushrooms');
    sheet('imp');
    sheet('myconid');
  }

  create(): void {
    // Gåanimationer: rækker = ned, op, venstre, højre; kolonner = stå, skridt A, skridt B.
    for (const who of ['player', 'henrik', 'astrid', 'freja', 'torben', 'warrior', 'thief']) {
      ['down', 'up', 'left', 'right'].forEach((dir, row) => {
        this.anims.create({
          key: `${who}-walk-${dir}`,
          frames: this.anims.generateFrameNumbers(who, { frames: [row * 3 + 1, row * 3, row * 3 + 2, row * 3] }),
          frameRate: 8,
          repeat: -1,
        });
      });
    }
    for (const who of ['imp', 'myconid']) {
      this.anims.create({
        key: `${who}-walk`,
        frames: this.anims.generateFrameNumbers(who, { frames: [1, 0, 2, 0] }),
        frameRate: who === 'imp' ? 10 : 5,
        repeat: -1,
      });
    }
    this.registry.set('session', new Session(loadOrNewGame()));
    this.scene.start('Surface');
    this.scene.launch('UI');
  }
}
