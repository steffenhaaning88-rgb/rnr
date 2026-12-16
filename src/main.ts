import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { SurfaceScene } from './scenes/SurfaceScene';
import { UIScene } from './scenes/UIScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  pixelArt: true, // skarpe 32×32-sprites, ingen udtværing
  backgroundColor: '#14110f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, SurfaceScene, UIScene],
});

// Til fejlfinding i browserens konsol: rnrGame.scene.getScene('Surface').sim.state
(window as unknown as { rnrGame: Phaser.Game }).rnrGame = game;
