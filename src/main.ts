import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { SurfaceScene } from './scenes/SurfaceScene';
import { UIScene } from './scenes/UIScene';
import { UnderworldScene } from './scenes/UnderworldScene';
import { TitleScene } from './scenes/TitleScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  pixelArt: true, // skarpe 32×32-sprites, ingen udtværing
  backgroundColor: '#14110f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, SurfaceScene, UnderworldScene, UIScene],
});

// Til fejlfinding i browserens konsol: rnrGame.scene.getScene('Surface').sim.state
(window as unknown as { rnrGame: Phaser.Game }).rnrGame = game;
