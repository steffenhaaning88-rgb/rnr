import Phaser from 'phaser';
import { CROPS, Game } from '../sim/game';
import { cellAt, Interaction, LEGEND, MAP_H, MAP_W, PLOT_CELLS, plotIndexAt, SURFACE_MAP } from '../world/surfaceMap';
import { Dir, DIR_ROW, facingCell, getSession, MoveKeys, movePlayer, Session, TILE } from './shared';

const PLAYER_SPEED = 92; // px pr. sekund
const NPC_SPEED = 38;
const MUSHROOM_RESERVE = 5; // svampe der gemmes til monstrene ved salg

const HENRIK_DOOR = { tx: 30, ty: 5 };
const HENRIK_SPOTS = [
  { tx: 26, ty: 7 }, { tx: 33, ty: 7 }, { tx: 34, ty: 12 }, { tx: 26, ty: 13 }, { tx: 31, ty: 11 }, { tx: 30, ty: 6 },
];
const HATCH = { tx: 10, ty: 4 };

const cx = (tx: number) => tx * TILE + TILE / 2;
const cy = (ty: number) => ty * TILE + TILE - 2;

type Target = { kind: Interaction | 'npc'; cell: { tx: number; ty: number } | null; hint: string };

/** Overfladen: gården og Solbakkes torv. Tegner simulationen og omsætter input til handlinger. */
export class SurfaceScene extends Phaser.Scene {
  private session!: Session;
  private player!: Phaser.GameObjects.Sprite;
  private facing: Dir = 'down';
  private henrik!: Phaser.GameObjects.Sprite;
  private henrikTarget: { x: number; y: number } | null = null;
  private henrikWait = 0;
  private henrikFacing: Dir = 'down';
  private plotBase: Phaser.GameObjects.Image[] = [];
  private plotCrop: Phaser.GameObjects.Image[] = [];
  private marker!: Phaser.GameObjects.Rectangle;
  private keys!: MoveKeys;
  /** Sat af tastetryk, så korte tryk mellem to frames ikke går tabt. */
  private wantInteract = false;
  private wantSellMushrooms = false;

  constructor() {
    super('Surface');
  }

  private get sim(): Game {
    return this.session.sim;
  }

  create(): void {
    this.session = getSession(this);

    const data = SURFACE_MAP.map((row) => [...row].map((ch) => LEGEND[ch].tile));
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    map.createLayer(0, map.addTilesetImage('tiles')!, 0, 0)!.setDepth(-10);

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
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as MoveKeys;
    kb.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,TAB');
    const ask = () => {
      if (!this.session.dialogOpen) this.wantInteract = true;
    };
    kb.on('keydown-E', ask);
    kb.on('keydown-SPACE', ask);
    kb.on('keydown-F', () => (this.wantSellMushrooms = true));

    // Når vi kommer op ad stigen, står vi ved lemmen.
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.session.location = 'surface';
      this.player.setPosition(cx(HATCH.tx), cy(HATCH.ty + 1));
      this.facing = 'down';
      this.wantInteract = false;
      this.cameras.main.fadeIn(300);
    });
    this.session.location = 'surface';
  }

  update(_t: number, dtMs: number): void {
    const dt = dtMs / 1000;
    const s = this.session;
    s.help = 'Piletaster/WASD: gå   E/mellemrum: handling   Tab: mistanke   P: pause   1/2/3: tid   F9: nyt spil';
    if (!s.paused && !s.dialogOpen) {
      this.facing = movePlayer(
        this.player, this.keys, dt, PLAYER_SPEED, this.facing,
        (tx, ty) => cellAt(tx, ty).blocked,
        (x, y) => this.henrik.visible && Math.abs(x - this.henrik.x) < 14 && Math.abs(y - this.henrik.y) < 8,
      );
      this.updateHenrik(dt);
    } else {
      this.player.anims.stop();
      this.henrik.anims.stop();
    }

    const target = this.target();
    s.hint = s.dialogOpen ? '' : target.hint;
    if (target.cell && target.hint) this.marker.setVisible(true).setPosition(target.cell.tx * TILE, target.cell.ty * TILE);
    else this.marker.setVisible(false);

    if (this.wantInteract && !s.dialogOpen) this.interact(target);
    if (this.wantSellMushrooms && !s.dialogOpen && target.kind === 'stall') {
      const err = this.sim.sell('mushroom', MUSHROOM_RESERVE);
      if (err) s.toast(err);
    }
    this.wantInteract = false;
    this.wantSellMushrooms = false;

    this.drawPlots();
    this.player.setDepth(this.player.y);
    this.henrik.setDepth(this.henrik.y);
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
    if (out && !h.visible) h.setVisible(true).setPosition(cx(HENRIK_DOOR.tx), cy(HENRIK_DOOR.ty));
    if (!out) this.henrikTarget = { x: cx(HENRIK_DOOR.tx), y: cy(HENRIK_DOOR.ty) }; // gå hjem

    if (!this.henrikTarget) {
      this.henrikWait -= dt;
      h.anims.stop();
      h.setFrame(DIR_ROW[this.henrikFacing] * 3);
      if (this.henrikWait <= 0) {
        const spot = Phaser.Utils.Array.GetRandom(HENRIK_SPOTS);
        this.henrikTarget = { x: cx(spot.tx), y: cy(spot.ty) };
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
    const blocked = cellAt(Math.floor(nx / TILE), Math.floor((ny - 4) / TILE)).blocked;
    if (nearPlayer || (blocked && out)) {
      this.henrikTarget = null;
      this.henrikWait = 1;
      return;
    }
    h.setPosition(nx, ny);
    this.henrikFacing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    h.anims.play(`henrik-walk-${this.henrikFacing}`, true);
  }

  // ---------- interaktion ----------

  private target(): Target {
    const p = this.player;
    const cell = facingCell(p, this.facing);
    const [ox, oy] = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.facing];
    const fx = p.x + ox * 20, fy = p.y - 4 + oy * 20;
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
        const m = Math.max(0, (g.state.inventory.mushroom ?? 0) - MUSHROOM_RESERVE);
        const parts = [n ? `E: Sælg ${n} kartofler` : 'Ingen kartofler'];
        if (m) parts.push(`F: Sælg ${m} svampe (${MUSHROOM_RESERVE} gemmes til monstrene)`);
        return parts.join('   ');
      }
      case 'sleep':
        return 'E: Gå i seng';
      case 'hatch':
        return 'E: Gå ned i kælderen';
      case 'townhall':
        return 'E: Rådhuset';
      case 'well':
        return 'E: Kig i brønden';
      default:
        return '';
    }
  }

  private interact(t: Target): void {
    const g = this.sim;
    const s = this.session;
    switch (t.kind) {
      case 'npc': {
        const dx = this.player.x - this.henrik.x, dy = this.player.y - this.henrik.y;
        this.henrikFacing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        this.henrik.setFrame(DIR_ROW[this.henrikFacing] * 3);
        this.henrikTarget = null;
        this.henrikWait = 3;
        const { name, line } = g.talk('henrik');
        s.dialog(name, line);
        return;
      }
      case 'plot': {
        const i = plotIndexAt(t.cell!.tx, t.cell!.ty);
        const p = g.state.plots[i];
        const err = !p.cropId ? g.plant(i, 'potato') : g.isRipe(i) ? g.harvest(i) : g.water(i);
        if (err) s.toast(err);
        return;
      }
      case 'stall': {
        const err = g.sell('potato');
        if (err) s.toast(err);
        return;
      }
      case 'sleep': {
        const err = g.sleep();
        if (err) s.toast(err);
        else this.cameras.main.flash(600, 0, 0, 0);
        return;
      }
      case 'hatch':
        this.cameras.main.fadeOut(250, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          this.scene.sleep();
          if (this.scene.isSleeping('Underworld')) this.scene.wake('Underworld');
          else this.scene.run('Underworld');
        });
        return;
      case 'townhall':
        s.toast('Rådhuset er lukket. Skatten må vente.');
        return;
      case 'well':
        s.toast('Du kigger ned i brønden. Brønden kigger tilbage.');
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
