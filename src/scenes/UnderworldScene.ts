import Phaser from 'phaser';
import {
  cellAt, Cell, fungusStats, humidity, idx, isWalkable, toggleFungus, toggleMark, UW_H, UW_W, xy,
} from '../sim/underworld';
import { Dir, facingCell, getSession, MoveKeys, movePlayer, Session, standingCell, TILE } from './shared';

const PLAYER_SPEED = 92;
const LADDER = { tx: 3, ty: 2 };

// uw_tiles.txt: 0 rock, 1 floor, 2 fungus, 3 heart, 4 ladder, 5 water, 6 bedrock, 7 mark
const FRAME: Record<Cell, number> = { '#': 0, '.': 1, f: 2, H: 3, L: 4, '~': 5, B: 6 };
const CELL_NAME: Record<Cell, string> = {
  '#': 'Klippe', '.': 'Gulv', f: 'Svampegulv', H: 'Dungeon-hjertet', L: 'Stigen', '~': 'Vandåre', B: 'Grundfjeld',
};

type Tool = 'none' | 'dig' | 'fungus';
const TOOL_NAME: Record<Tool, string> = { none: 'Intet', dig: 'Grav', fungus: 'Svampekammer' };

const cx = (tx: number) => tx * TILE + TILE / 2;
const cy = (ty: number) => ty * TILE + TILE - 2;

/** Underverdenen bag lemmen: grav, indret rum og se monstrene arbejde. */
export class UnderworldScene extends Phaser.Scene {
  private session!: Session;
  private tiles: Phaser.GameObjects.Image[] = [];
  private marks: Phaser.GameObjects.Image[] = [];
  private shrooms: Phaser.GameObjects.Image[] = [];
  private lastCells = '';
  private player!: Phaser.GameObjects.Sprite;
  private facing: Dir = 'down';
  private keys!: MoveKeys;
  private monsters = new Map<number, { sprite: Phaser.GameObjects.Sprite; icon: Phaser.GameObjects.Text }>();
  private tool: Tool = 'none';
  private hover!: Phaser.GameObjects.Rectangle;
  private humidityLayer!: Phaser.GameObjects.Graphics;
  private showHumidity = false;
  private wantInteract = false;
  /** Under et træk med musen: skal felterne tilføjes eller fjernes? */
  private paintAdd: boolean | null = null;

  constructor() {
    super('Underworld');
  }

  private get uw() {
    return this.session.sim.state.underworld;
  }

  create(): void {
    this.session = getSession(this);
    this.session.location = 'underworld';

    for (let i = 0; i < UW_W * UW_H; i++) {
      const { x, y } = xy(i);
      this.tiles.push(this.add.image(x * TILE, y * TILE, 'uw_tiles', 0).setOrigin(0).setDepth(-10));
      this.shrooms.push(this.add.image(x * TILE, y * TILE, 'mushrooms', 0).setOrigin(0).setDepth(y * TILE + 20).setVisible(false));
      this.marks.push(this.add.image(x * TILE, y * TILE, 'uw_tiles', 7).setOrigin(0).setDepth(8000).setVisible(false));
    }
    this.humidityLayer = this.add.graphics().setDepth(8500).setVisible(false);
    this.hover = this.add.rectangle(0, 0, TILE, TILE).setOrigin(0).setStrokeStyle(2, 0xfff3c4, 0.9).setDepth(9000);

    this.player = this.add.sprite(cx(LADDER.tx), cy(LADDER.ty + 1), 'player', 0).setOrigin(0.5, 1);

    const cam = this.cameras.main;
    cam.setZoom(2).setBounds(0, 0, UW_W * TILE, UW_H * TILE).startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true).setBackgroundColor('#0d0b0a');
    cam.fadeIn(300);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as MoveKeys;
    const ask = () => {
      if (!this.session.dialogOpen) this.wantInteract = true;
    };
    kb.on('keydown-E', ask);
    kb.on('keydown-SPACE', ask);
    kb.on('keydown-G', () => this.setTool(this.tool === 'dig' ? 'none' : 'dig'));
    kb.on('keydown-K', () => this.setTool(this.tool === 'fungus' ? 'none' : 'fungus'));
    kb.on('keydown-ESC', () => this.setTool('none'));
    kb.on('keydown-M', () => {
      this.showHumidity = !this.showHumidity;
      this.humidityLayer.setVisible(this.showHumidity);
    });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.paint(p, true));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.isDown) this.paint(p, false);
    });
    this.input.on('pointerup', () => (this.paintAdd = null));

    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.session.location = 'underworld';
      this.player.setPosition(cx(LADDER.tx), cy(LADDER.ty + 1));
      this.facing = 'down';
      this.wantInteract = false;
      this.cameras.main.fadeIn(300);
    });
    this.events.on(Phaser.Scenes.Events.SLEEP, () => this.setTool('none'));

    if (!this.session.sim.state.flags?.visitedUnderworld) {
      this.session.sim.state.flags = { ...(this.session.sim.state.flags ?? {}), visitedUnderworld: true };
      this.session.dialog(
        'Kælderen under gården',
        'Fugtig luft, et pulserende rødt hjerte og to imps, der kigger forventningsfuldt op på dig.\n' +
          "G + klik: markér klippe, som imps'ene graver ud.  K + klik: gør gulv til svampekammer (helst nær vand – se fugten med M).\nGravning om dagen kan mærkes oppe i landsbyen. Gør det hellere om natten.",
      );
    }
  }

  private setTool(t: Tool): void {
    this.tool = t;
    this.paintAdd = null;
  }

  private pointerCell(p: Phaser.Input.Pointer): number | null {
    const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    const x = Math.floor(w.x / TILE), y = Math.floor(w.y / TILE);
    if (x < 0 || y < 0 || x >= UW_W || y >= UW_H) return null;
    return idx(x, y);
  }

  private paint(p: Phaser.Input.Pointer, first: boolean): void {
    if (this.tool === 'none' || this.session.dialogOpen) return;
    const i = this.pointerCell(p);
    if (i === null) return;
    const uw = this.uw;
    if (this.tool === 'dig') {
      if (cellAt(uw, i) !== '#') return;
      const marked = uw.marks.includes(i);
      if (first) this.paintAdd = !marked;
      if (this.paintAdd !== marked) toggleMark(uw, i);
    } else {
      const c = cellAt(uw, i);
      if (c !== '.' && c !== 'f') return;
      const isF = c === 'f';
      if (first) this.paintAdd = !isF;
      if (this.paintAdd !== isF) toggleFungus(uw, i);
    }
  }

  update(_t: number, dtMs: number): void {
    const s = this.session;
    const dt = dtMs / 1000;
    s.help = `WASD: gå   E: stigen   G: grav   K: svampekammer   M: fugt   Esc: intet værktøj   ·   Værktøj: ${TOOL_NAME[this.tool]}`;

    if (!s.paused && !s.dialogOpen) {
      this.facing = movePlayer(this.player, this.keys, dt, PLAYER_SPEED, this.facing, (tx, ty) => {
        if (tx < 0 || ty < 0 || tx >= UW_W || ty >= UW_H) return true;
        return !isWalkable(this.uw, idx(tx, ty));
      });
    } else this.player.anims.stop();
    this.player.setDepth(this.player.y);

    // Stigen: står man på den eller vender mod den?
    const here = standingCell(this.player), ahead = facingCell(this.player, this.facing);
    const onLadder = [here, ahead].some((c) => c.tx === LADDER.tx && c.ty === LADDER.ty);

    this.drawCells();
    this.drawMonsters(dt);
    this.updateHover(onLadder);

    if (this.wantInteract && onLadder && !s.dialogOpen) {
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.sleep();
        this.scene.wake('Surface');
      });
    }
    this.wantInteract = false;
  }

  private updateHover(onLadder: boolean): void {
    const s = this.session;
    const p = this.input.activePointer;
    const i = this.tool !== 'none' ? this.pointerCell(p) : null;
    if (i === null) {
      this.hover.setVisible(false);
      const f = fungusStats(this.uw);
      s.hint = onLadder
        ? 'E: Gå op ad stigen'
        : f.cells
          ? `Svampekammer: ${f.cells} felter · gennemsnitlig fugt ${(f.humidity * 100).toFixed(0)} %`
          : '';
      return;
    }
    const { x, y } = xy(i);
    this.hover.setVisible(true).setPosition(x * TILE, y * TILE);
    const c = cellAt(this.uw, i);
    const h = Math.round(humidity(this.uw)[i] * 100);
    let action = '';
    if (this.tool === 'dig' && c === '#') action = this.uw.marks.includes(i) ? ' · klik: fjern mærke' : ' · klik: markér til udgravning';
    if (this.tool === 'fungus' && c === '.') action = ' · klik: gør til svampegulv';
    if (this.tool === 'fungus' && c === 'f') action = ' · klik: gør til almindeligt gulv';
    s.hint = `${CELL_NAME[c]} · fugt ${h} %${action}`;
  }

  private drawCells(): void {
    const uw = this.uw;
    if (uw.cells !== this.lastCells) {
      for (let i = 0; i < uw.cells.length; i++) {
        if (uw.cells[i] !== this.lastCells[i]) this.tiles[i].setFrame(FRAME[uw.cells[i] as Cell]);
      }
      this.lastCells = uw.cells;
      this.drawHumidity();
    }
    const marked = new Set(uw.marks);
    for (let i = 0; i < uw.cells.length; i++) {
      this.marks[i].setVisible(marked.has(i));
      const g = uw.mushrooms[i];
      if (g === undefined) this.shrooms[i].setVisible(false);
      else this.shrooms[i].setVisible(true).setFrame(g >= 1 ? 3 : g >= 0.6 ? 2 : g >= 0.25 ? 1 : 0);
    }
  }

  private drawHumidity(): void {
    const h = humidity(this.uw);
    const gfx = this.humidityLayer.clear();
    for (let i = 0; i < h.length; i++) {
      if (h[i] <= 0) continue;
      const { x, y } = xy(i);
      gfx.fillStyle(0x3fa0ff, h[i] * 0.45).fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }

  private drawMonsters(dt: number): void {
    const seen = new Set<number>();
    for (const m of this.uw.monsters) {
      seen.add(m.uid);
      let entry = this.monsters.get(m.uid);
      const a = xy(m.cell);
      if (!entry) {
        const sprite = this.add.sprite(cx(a.x), cy(a.y), m.kind, 0).setOrigin(0.5, 1);
        const icon = this.add
          .text(0, 0, '', { fontFamily: 'monospace', fontSize: '10px', color: '#ffe08a', stroke: '#000', strokeThickness: 3 })
          .setOrigin(0.5, 1)
          .setDepth(9100);
        entry = { sprite, icon };
        this.monsters.set(m.uid, entry);
      }
      // Mål-position: mellem nuværende celle og næste på stien.
      let tx = cx(a.x), ty = cy(a.y);
      if (m.path.length && m.step < 1) {
        const b = xy(m.path[0]);
        tx += (cx(b.x) - tx) * m.step;
        ty += (cy(b.y) - ty) * m.step;
      }
      const sp = entry.sprite;
      const dx = tx - sp.x;
      const k = Math.min(1, dt * 12); // blød efterfølgelse, så minut-tik ikke ser hakkede ud
      sp.x += dx * k;
      sp.y += (ty - sp.y) * k;
      if (Math.abs(dx) > 0.5) sp.setFlipX(dx > 0);
      const moving = Math.hypot(tx - sp.x, ty - sp.y) > 1 || m.path.length > 0;
      if (moving && !this.session.paused) sp.anims.play(`${m.kind}-walk`, true);
      else {
        sp.anims.stop();
        sp.setFrame(0);
      }
      sp.setDepth(sp.y);
      const icon = m.striking ? 'STREJKE' : m.hunger >= 90 ? 'SULT!' : '';
      entry.icon.setText(icon).setPosition(sp.x, sp.y - 30);
    }
    for (const [uid, e] of this.monsters) {
      if (!seen.has(uid)) {
        e.sprite.destroy();
        e.icon.destroy();
        this.monsters.delete(uid);
      }
    }
  }
}
