import Phaser from 'phaser';
import { FarmDebugScene } from './scenes/FarmDebugScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  pixelArt: true, // skarpe 32×32-sprites, ingen udtværing
  backgroundColor: '#14110f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [FarmDebugScene],
});
