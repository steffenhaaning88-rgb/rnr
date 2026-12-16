import Phaser from 'phaser';
import { CROPS, Game } from '../sim/game';
import { cellAt, Interaction, MAP_H, MAP_W, PLOT_CELLS, plotIndexAt, SURFACE_MAP, LEGEND } from '../world/surfaceMap';
import { TILE } from './BootScene';
import { Dir, DIR_ROW, loadOrNewGame, saveGame, SPEEDS, UiState } from './shared';

const PLAYER_SPEED = 92; // px pr. sekund
const NPC_SPEED = 38;
const FEET = { w: 14, h: 8 }; // kollisionsboks ved fødderne

const HENRIK_DOOR = { tx: 30, ty: 5 };
const HENRIK_SPOTS = [
  { tx: 26, ty: 7 }, { tx: 33, ty: 7 }, { tx: 34, ty: 12 }, { tx: 26, ty: 13 }, { tx: 31, ty: 11 }, { tx: 30, ty: 6 },
];

const cx = (tx: number) => tx * TILE + TILE / 2;
const cy = (ty: number) => ty * TILE + TILE - 2;

/** Overfladen: gården og Solbakkes torv. Tegner simulationen og omsætter input til handlinger. */
export class SurfaceScene extends Phaser.Scene {
  sim!: Game;
  private player!: Phaser.GameObjects.Sprite;
  private facing: Dir = 'down';
  private henrik!: Phaser.GameObjects.Sprite;
  private henrikTarget: { x: number; y: number } | null = null;
  private henrikWait = 0;
  private henrikFacing: Dir = 'down';
  private plotBase: Phaser.GameObjects.Image[] = [];
  private plotCrop: Phaser.GameObjects.Image[] = [];
  private marker!: Phaser.GameObjects.Rectangle;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private carry = 0;
  /** Sat af tastetryk, så korte tryk mellem to frames ikke går tabt. */
  private wantInteract = false;
  ui: UiState = { game: null as unknown as Game, hint: '', paused: false, speed: 0 };
  /** Sat af UI-laget, mens en dialogboks er åben. */
  dialogOpen = false;

  constructor() {
    super('Surface');
  }

  create(): void {
    this.sim = loadOrNewGame();
    this.ui.game = this.sim;
    this.sim.events.on('newDay', () => saveGame(this.sim));

    // Kortet
    const data = SURFACE_MAP.map((row) => [...row].map((ch) => LEGEND[ch].tile));
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const tileset = map.addTilesetImage('tiles')!;
    map.createLayer(0, tileset, 0, 0)!.setDepth(-10);

    // Marker: jordtype + afgrøde lægges oven på kortet
    PLOT_CELLS.forEach(({ tx, ty }) => {
      this.plotBase.push(this.add.image(tx * TILE, ty * TILE, 'tilesheet', 3).setOrigin(0).setDepth(-5));
      this.plotCrop.push(this.add.image(tx * TILE, ty * TILE, 'crops', 0).setOrigin(0).setDepth(ty * TILE + TILE - 4));
    });

    this.marker = this.add.rectangle(0, 0, TILE, TILE).setOrigin(0).setStrokeStyle(2, 0xfff3c4, 0.9).setDepth(9000);

    this.player = this.add.sprite(cx(5), cy(6), 'player', 0).setOrigin(0.5, 1);
    this.henrik = this.add.sprite(cx(HENRIK_DOOR.tx), cy(HENRIK_DOOR.ty), 'henrik', 0).setOrigin(0.5, 1);

    const cam = this.cameras.main;
    cam.setZoom(2).setBounds(0, 0, MAP_W * TILE, MAP_H * TILE).startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,TAB');
    const ask = () => {
      if (!this.dialogOpen) this.wantInteract = true;
    };
    kb.on('keydown-E', ask);
    kb.on('keydown-SPACE', ask);
    kb.on('keydown-P', () => (this.ui.paused = !this.ui.paused));
    kb.on('keydown-ONE', () => (this.ui.speed = 0));
    kb.on('keydown-TWO', () => (this.ui.speed = 1));
    kb.on('keydown-THREE', () => (this.ui.speed = 2));
    kb.on('keydown-F9', () => {
      if (confirm('Starte et helt nyt spil? Det gemte spil slettes.')) {
        localStorage.clear();
        location.reload();
      }
    });
  }

  update(_t: number, dtMs: number): void {
    const dt = dtMs / 1000;
    if (!this.ui.paused && !this.dialogOpen) {
      this.carry += dt * SPEEDS[this.ui.speed];
      const whole = Math.floor(this.carry);
      if (whole > 0) {
        this.carry -= whole;
        this.sim.advance(whole);
      }
      this.movePlayer(dt);
      this.updateHenrik(dt);
    } else {
      this.player.anims.stop();
      this.henrik.anims.stop();
    }

    const target = this.target();
    this.ui.hint = this.dialogOpen ? '' : target.hint;
    if (target.cell && target.hint) {
      this.marker.setVisible(true).setPosition(target.cell.tx * TILE, target.cell.ty * TILE);
    } else this.marker.setVisible(false);

    if (this.wantInteract && !this.dialogOpen) this.interact(target);
    this.wantInteract = false;

    this.drawPlots();
    this.player.setDepth(this.player.y);
    this.henrik.setDepth(this.henrik.y);
  }

  // ---------- bevægelse ----------

  private blockedAt(x: number, y: number): boolean {
    const x0 = x - FEET.w / 2, x1 = x + FEET.w / 2 - 1, y0 = y - FEET.h, y1 = y - 1;
    for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      if (cellAt(Math.floor(px / TILE), Math.floor(py / TILE)).blocked) return true;
    }
    return false;
  }

  private movePlayer(dt: number): void {
    const k = this.keys;
    let vx = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
    let vy = (k.DOWN.isDown || k.S.isDown ? 1 : 0) - (k.UP.isDown || k.W.isDown ? 1 : 0);
    if (vx === 0 && vy === 0) {
      this.player.anims.stop();
      this.player.setFrame(DIR_ROW[this.facing] * 3);
      return;
    }
    if (vx !== 0 && vy !== 0) {
      vx *= Math.SQRT1_2;
      vy *= Math.SQRT1_2;
    }
    this.facing = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up';
    const p = this.player;
    const nx = p.x + vx * PLAYER_SPEED * dt;
    if (!this.blockedAt(nx, p.y) && !this.hitsHenrik(nx, p.y)) p.x = nx;
    const ny = p.y + vy * PLAYER_SPEED * dt;
    if (!this.blockedAt(p.x, ny) && !this.hitsHenrik(p.x, ny)) p.y = ny;
    p.anims.play(`player-walk-${this.facing}`, true);
  }

  private hitsHenrik(x: number, y: number): boolean {
    return this.henrik.visible && Math.abs(x - this.henrik.x) < 14 && Math.abs(y - this.henrik.y) < 8;
  }

  // ---------- Borgmester Henrik ----------

  private updateHenrik(dt: number): void {
    const h = this.henrik;
    const out = this.sim.isNpcOut('henrik');
    const atDoor = Math.hypot(h.x - cx(HENRIK_DOOR.tx), h.y - cy(HENRIK_DOOR.ty)) < 4;

    if (!out && atDoor) {
      h.setVisible(false);
      this.henrikTarget = null;
      return;
    }
    if (out && !h.visible) {
      h.setVisible(true).setPosition(cx(HENRIK_DOOR.tx), cy(HENRIK_DOOR.ty));
    }
    if (!out) this.henrikTarget = { x: cx(HENRIK_DOOR.tx), y: cy(HENRIK_DOOR.ty) }; // gå hjem

    if (!this.henrikTarget) {
      this.henrikWait -= dt;
      h.anims.stop();
      h.setFrame(DIR_ROW[this.henrikFacing] * 3);
      if (this.henrikWait <= 0) {
        const s = Phaser.Utils.Array.GetRandom(HENRIK_SPOTS);
        this.henrikTarget = { x: cx(s.tx), y: cy(s.ty) };
      }
      return;
    }
    const dx = this.henrikTarget.x - h.x, dy = this.henrikTarget.y - h.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) {
      this.henrikTarget = null;
      this.henrikWait = 2 + Math.random() * 4;
      return;
    }
    const step = Math.min(dist, NPC_SPEED * dt);
    const nx = h.x + (dx / dist) * step, ny = h.y + (dy / dist) * step;
    const nearPlayer = Math.abs(nx - this.player.x) < 14 && Math.abs(ny - this.player.y) < 8;
    if (nearPlayer || (this.blockedAt(nx, ny) && out)) {
      // Spærret: vent lidt og vælg et nyt mål.
      this.henrikTarget = null;
      this.henrikWait = 1;
      return;
    }
    h.setPosition(nx, ny);
    this.henrikFacing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    h.anims.play(`henrik-walk-${this.henrikFacing}`, true);
  }

  // ---------- interaktion ----------

  private target(): { kind: Interaction | 'npc'; cell: { tx: number; ty: number } | null; hint: string } {
    const p = this.player;
    const off = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.facing];
    // Feltet foran spillerens fødder.
    const cell = { tx: Math.floor(p.x / TILE) + off[0], ty: Math.floor((p.y - FEET.h / 2) / TILE) + off[1] };
    const fx = p.x + off[0] * 20, fy = p.y - 4 + off[1] * 20;
    if (this.henrik.visible && Math.hypot(fx - this.henrik.x, fy - (this.henrik.y - 4)) < 22) {
      return { kind: 'npc', cell: null, hint: 'E: Tal med Borgmester Henrik' };
    }
    const kind = cellAt(cell.tx, cell.ty).interact;
    return { kind, cell, hint: this.hintFor(kind, cell) };
  }

  private hintFor(kind: Interaction, cell: { tx: number; ty: number }): string {
    const g = this.sim;
    switch (kind) {
      case 'plot': {
        const i = plotIndexAt(cell.tx, cell.ty);
        const p = g.state.plots[i];
        if (!p.cropId) return `E: Plant kartoffel (${CROPS.potato.seedPrice} guld)`;
        if (g.isRipe(i)) return 'E: Høst';
        if (!p.watered) return 'E: Vand marken';
        return `${CROPS[p.cropId].name} · vokser (${p.daysGrown}/${CROPS[p.cropId].daysToGrow})`;
      }
      case 'stall': {
        const n = g.state.inventory.potato ?? 0;
        return n ? `E: Sælg ${n} kartofler (${n * CROPS.potato.sellPrice} guld)` : 'Din salgsbod (intet at sælge)';
      }
      case 'sleep':
        return 'E: Gå i seng';
      case 'hatch':
        return 'E: Undersøg lemmen';
      case 'townhall':
        return 'E: Rådhuset';
      case 'well':
        return 'E: Kig i brønden';
      default:
        return '';
    }
  }

  private interact(t: ReturnType<SurfaceScene['target']>): void {
    const g = this.sim;
    const say = (text: string) => this.events.emit('toast', text);
    switch (t.kind) {
      case 'npc': {
        // Henrik vender sig mod spilleren
        const dx = this.player.x - this.henrik.x, dy = this.player.y - this.henrik.y;
        this.henrikFacing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        this.henrik.setFrame(DIR_ROW[this.henrikFacing] * 3);
        this.henrikTarget = null;
        this.henrikWait = 3;
        const { name, line } = g.talk('henrik');
        this.events.emit('dialog', { name, line });
        return;
      }
      case 'plot': {
        const i = plotIndexAt(t.cell!.tx, t.cell!.ty);
        const p = g.state.plots[i];
        const err = !p.cropId ? g.plant(i, 'potato') : g.isRipe(i) ? g.harvest(i) : g.water(i);
        if (err) say(err);
        return;
      }
      case 'stall': {
        const err = g.sell('potato');
        if (err) say(err);
        return;
      }
      case 'sleep': {
        const err = g.sleep();
        if (err) say(err);
        else this.cameras.main.flash(600, 0, 0, 0);
        return;
      }
      case 'hatch':
        this.events.emit('dialog', {
          name: 'Lemmen',
          line: 'En tung lem med jernbeslag. Nedefra lugter der af fugtig jord, svampe og hemmeligheder.\n(Underverdenen bygges i trin 3.)',
        });
        return;
      case 'townhall':
        say('Rådhuset er lukket. Skatten må vente.');
        return;
      case 'well':
        say('Du kigger ned i brønden. Brønden kigger tilbage.');
        return;
    }
  }

  // ---------- tegning ----------

  private drawPlots(): void {
    const g = this.sim;
    g.state.plots.forEach((p, i) => {
      if (!this.plotBase[i]) return;
      this.plotBase[i].setFrame(!p.cropId ? 3 : p.watered ? 5 : 4);
      if (!p.cropId) {
        this.plotCrop[i].setVisible(false);
        return;
      }
      const def = CROPS[p.cropId];
      const stage = g.isRipe(i) ? 4 : Math.min(3, Math.floor((p.daysGrown / def.daysToGrow) * 4));
      this.plotCrop[i].setVisible(true).setFrame(stage);
    });
  }
}
