import Phaser from 'phaser';

export const TILE = 32;

/** Indlæser grafik og starter verdenen + UI-laget. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.image('tiles', 'assets/tiles.png');
    this.load.spritesheet('tilesheet', 'assets/tiles.png', { frameWidth: TILE, frameHeight: TILE });
    this.load.spritesheet('crops', 'assets/crops.png', { frameWidth: TILE, frameHeight: TILE });
    this.load.spritesheet('player', 'assets/player.png', { frameWidth: TILE, frameHeight: TILE });
    this.load.spritesheet('henrik', 'assets/henrik.png', { frameWidth: TILE, frameHeight: TILE });
  }

  create(): void {
    // Gåanimationer: rækker = ned, op, venstre, højre; kolonner = stå, skridt A, skridt B.
    for (const who of ['player', 'henrik']) {
      ['down', 'up', 'left', 'right'].forEach((dir, row) => {
        this.anims.create({
          key: `${who}-walk-${dir}`,
          frames: this.anims.generateFrameNumbers(who, { frames: [row * 3 + 1, row * 3, row * 3 + 2, row * 3] }),
          frameRate: 8,
          repeat: -1,
        });
      });
    }
    this.scene.start('Surface');
    this.scene.launch('UI');
  }
}
