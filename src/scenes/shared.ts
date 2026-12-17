import Phaser from 'phaser';
import { Game, newGame } from '../sim/game';

export const SAVE_KEY = 'rnr-save-v1';
export const TILE = 32;

/** Spilminutter pr. rigtigt sekund ved tasterne 1/2/3. */
export const SPEEDS = [10, 40, 200];

export type Location = 'surface' | 'underworld';

export interface MenuOption {
  label: string;
  /** Grå og kan ikke vælges (vis evt. hvorfor i label). */
  disabled?: boolean;
  run?: () => void;
}

/**
 * Det, alle scener deler: simulationen, tidens tilstand og en fælles beskedkanal
 * til UI-laget (toast og dialog). Ligger i Phasers registry under 'session'.
 */
export class Session {
  readonly events = new Phaser.Events.EventEmitter();
  paused = false;
  speed = 0;
  hint = '';
  /** Linje med værktøjer/hjælp nederst, sat af den aktive scene. */
  help = '';
  dialogOpen = false;
  location: Location = 'surface';
  /** Retning fra den virtuelle joystick på touchskærme (-1..1). */
  touchDir = { x: 0, y: 0 };
  /** Skærmområder med touch-knapper – verdens-scenerne ignorerer tryk her. */
  touchZones: Array<{ x: number; y: number; r: number }> = [];
  /** Lyskilder i skærmkoordinater, som UI-laget tegner oven på mørket. */
  lights: Array<{ x: number; y: number; r: number; color: number; a: number }> = [];

  constructor(public sim: Game) {
    sim.events.on('newDay', () => saveGame(sim));
    sim.events.on('gameOver', () => saveGame(sim));
  }

  /** Rammer et tryk en touch-knap? (skærmkoordinater) */
  onTouchUi(x: number, y: number): boolean {
    return this.touchZones.some((z) => Math.hypot(x - z.x, y - z.y) < z.r);
  }

  toast(text: string, bad = false): void {
    this.events.emit('toast', text, bad);
  }

  /** Vis en menu med valg. Vælges et punkt, lukkes menuen, og punktets handling køres. */
  menu(title: string, options: MenuOption[], text = ''): void {
    this.dialogOpen = true;
    this.events.emit('menu', title, text, options);
  }

  dialog(name: string, line: string): void {
    this.dialogOpen = true;
    this.events.emit('dialog', name, line);
  }
}

export function getSession(scene: Phaser.Scene): Session {
  return scene.registry.get('session') as Session;
}

export function loadOrNewGame(): Game {
  try {
    const json = localStorage.getItem(SAVE_KEY);
    if (json) return Game.load(json);
  } catch (e) {
    console.warn('Kunne ikke indlæse gemt spil', e);
  }
  return new Game(newGame(Date.now() % 100000));
}

export function saveGame(game: Game): void {
  try {
    localStorage.setItem(SAVE_KEY, game.save());
  } catch {
    /* gem er en bekvemmelighed – ignorer fejl */
  }
}

export type Dir = 'down' | 'up' | 'left' | 'right';
export const DIR_ROW: Record<Dir, number> = { down: 0, up: 1, left: 2, right: 3 };
export const DIR_OFFSET: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

export type MoveKeys = Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT', Phaser.Input.Keyboard.Key>;

export const FEET = { w: 14, h: 8 };

/**
 * Flytter spilleren med piletaster/WASD og kollision mod blokerede felter.
 * Returnerer den nye retning (eller den gamle, hvis spilleren står stille).
 */
export function movePlayer(
  sprite: Phaser.GameObjects.Sprite,
  keys: MoveKeys,
  dt: number,
  speed: number,
  facing: Dir,
  blocked: (tx: number, ty: number) => boolean,
  extraBlock: (x: number, y: number) => boolean = () => false,
  touch: { x: number; y: number } = { x: 0, y: 0 },
): Dir {
  let vx = (keys.RIGHT.isDown || keys.D.isDown ? 1 : 0) - (keys.LEFT.isDown || keys.A.isDown ? 1 : 0);
  let vy = (keys.DOWN.isDown || keys.S.isDown ? 1 : 0) - (keys.UP.isDown || keys.W.isDown ? 1 : 0);
  if (vx === 0 && vy === 0 && Math.hypot(touch.x, touch.y) > 0.25) {
    vx = touch.x;
    vy = touch.y;
    const len = Math.hypot(vx, vy);
    if (len > 1) {
      vx /= len;
      vy /= len;
    }
  }
  if (vx === 0 && vy === 0) {
    sprite.anims.stop();
    sprite.setFrame(DIR_ROW[facing] * 3);
    return facing;
  }
  if (Math.abs(vx) === 1 && Math.abs(vy) === 1) {
    vx *= Math.SQRT1_2;
    vy *= Math.SQRT1_2;
  }
  const dir: Dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up';
  const hits = (x: number, y: number) => {
    const x0 = x - FEET.w / 2, x1 = x + FEET.w / 2 - 1, y0 = y - FEET.h, y1 = y - 1;
    for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]])
      if (blocked(Math.floor(px / TILE), Math.floor(py / TILE))) return true;
    return extraBlock(x, y);
  };
  const nx = sprite.x + vx * speed * dt;
  if (!hits(nx, sprite.y)) sprite.x = nx;
  const ny = sprite.y + vy * speed * dt;
  if (!hits(sprite.x, ny)) sprite.y = ny;
  sprite.anims.play(`player-walk-${dir}`, true);
  return dir;
}

/** Feltet foran spillerens fødder. */
export function facingCell(sprite: Phaser.GameObjects.Sprite, facing: Dir): { tx: number; ty: number } {
  const [ox, oy] = DIR_OFFSET[facing];
  return { tx: Math.floor(sprite.x / TILE) + ox, ty: Math.floor((sprite.y - FEET.h / 2) / TILE) + oy };
}

export function standingCell(sprite: Phaser.GameObjects.Sprite): { tx: number; ty: number } {
  return { tx: Math.floor(sprite.x / TILE), ty: Math.floor((sprite.y - FEET.h / 2) / TILE) };
}
