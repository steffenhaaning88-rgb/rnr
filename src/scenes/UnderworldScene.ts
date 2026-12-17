import Phaser from 'phaser';
import balance from '../data/balance.json';
import { sfx } from '../audio';
import { heartMenu, jailMenu } from './menus';
import { RECIPES, TRAPS } from '../sim/items';
import {
  benchAt, cellAt, Cell, diagnose, DIGGABLE, fungusStats, heartCell, Hero, humidity, idx, isWalkable, Monster, MONSTERS, toggleFungus,
  toggleMark, trapAt, UW_H, UW_W, xy,
} from '../sim/underworld';
import { Dir, facingCell, getSession, MoveKeys, movePlayer, Session, standingCell, TILE } from './shared';

const PLAYER_SPEED = 92;
const LADDER = { tx: 3, ty: 2 };

// uw_tiles.txt: 0 rock, 1 floor, 2 fungus, 3 heart, 4 ladder, 5 water, 6 bedrock, 7 mark, 8 crystal, 9 bench,
// 10 trap_spore, 11 trap_vine
// Den flade bund under hver celle. Klipper, hjertet og kolber tegnes ovenpå som høje sprites (2,5D).
const FRAME: Record<Cell, number> = {
  '#': 1, '.': 1, f: 2, H: 1, L: 4, '~': 1, B: 1, c: 1, k: 1, V: 1, 'Ø': 1, X: 1, g: 1, j: 1, l: 16, o: 1, e: 1, D: 17, v: 1, P: 1,
};
/** Klippetyper med højde: rækken i uw_blocks.png. */
const BLOCK_ROW: Partial<Record<Cell, number>> = { '#': 0, c: 1, B: 2, '~': 3, V: 4, o: 5, e: 6 };
/** Høje genstande, der står på en celle. */
const OBJECT_TEX: Partial<Record<Cell, string>> = { 'Ø': 'uw_door', X: 'uw_chest', g: 'uw_statue', j: 'uw_cage', v: 'uw_coffin', P: 'uw_gate' };
const LIFT = 12; // så mange pixels hæver klippernes top sig over gulvet
const SOLID = new Set(['#', 'c', 'B', '~', 'V', 'Ø', 'o', 'e']);
const isSolid = (c: string | undefined) => c === undefined || SOLID.has(c);
const CELL_NAME: Record<Cell, string> = {
  '#': 'Klippe', '.': 'Gulv', f: 'Svampegulv', H: 'Dungeon-hjertet', L: 'Stigen', '~': 'Vandåre', B: 'Grundfjeld',
  c: 'Krystalåre', k: 'Destillerkolbe', V: 'Hvælvingsmur', 'Ø': 'Låst dør', X: 'Skattekiste', g: 'Sovende statue', j: 'Fangecelle',
  l: 'Lava', o: 'Jernmalm', e: 'Ædelstensgeode', D: 'Trappe ned', v: 'Sarkofag', P: 'Ur-porten',
};
/** Klippens farve på hver etage. */
const FLOOR_TINT = [0xffffff, 0xffb8a0, 0xa8d0ff];
const FLOOR_LABEL = ['kælderen', 'Glødehulerne', 'Krystalgrotterne'];

type Tool = 'none' | 'dig' | 'fungus' | 'bench' | 'spore' | 'vine' | 'honey' | 'pit' | 'jail' | 'remove' | 'heart';
const TOOL_NAME: Record<Tool, string> = {
  none: 'Intet', dig: 'Grav', fungus: 'Svampekammer', bench: `Destillerkolbe (${balance.underworld.benchCost} guld)`,
  spore: 'Spore-mine (2 svampe)', vine: 'Slyngplante (15 guld)', honey: 'Honninggulv (1 honning)', pit: 'Faldlem (40 guld)',
  jail: `Fangecelle (${balance.underworld.jailCost} guld)`, remove: 'Fjern kolbe/fælde/celle (halv pris retur)',
  heart: 'Flyt hjertet: klik på et gulvfelt',
};
const TASK_ICON: Record<string, string> = { fight: '⚔', bind: '~', craft: '⚗' };

const cx = (tx: number) => tx * TILE + TILE / 2;
const cy = (ty: number) => ty * TILE + TILE - 2;

interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  bar: Phaser.GameObjects.Graphics;
}

type Near = {
  kind: 'ladder' | 'heart' | 'bench' | 'monster' | 'door' | 'chest' | 'jail' | 'statue' | 'stairs' | 'coffin' | 'gate' | null;
  cell: number;
  uid?: number;
};

/** Underverdenen bag lemmen: grav, indret rum, byg, læg fælder og se monstrene arbejde og kæmpe. */
export class UnderworldScene extends Phaser.Scene {
  private session!: Session;
  private tiles: Phaser.GameObjects.Image[] = [];
  private marks: Phaser.GameObjects.Image[] = [];
  private shrooms: Phaser.GameObjects.Image[] = [];
  private trapImgs: Phaser.GameObjects.Image[] = [];
  private blocks: Phaser.GameObjects.Image[] = [];
  private heartSprite!: Phaser.GameObjects.Image;
  private benchSprites = new Map<number, Phaser.GameObjects.Image>();
  private objects = new Map<number, Phaser.GameObjects.Image>();
  private prisonerSprites = new Map<number, Phaser.GameObjects.Sprite>();
  private shadows: Phaser.GameObjects.Image[] = [];
  private benchLabels = new Map<number, Phaser.GameObjects.Text>();
  private lastCells = '';
  private player!: Phaser.GameObjects.Sprite;
  private facing: Dir = 'down';
  private keys!: MoveKeys;
  private monsters = new Map<number, Actor>();
  private heroes = new Map<number, Actor>();
  private tool: Tool = 'none';
  private hover!: Phaser.GameObjects.Rectangle;
  private humidityLayer!: Phaser.GameObjects.Graphics;
  private heartGlow!: Phaser.GameObjects.Arc;
  private showHumidity = false;
  private wantInteract = false;
  private paintAdd: boolean | null = null;
  /** Monstret, den onde hånd holder (uid), eller null. */
  private held: number | null = null;

  constructor() {
    super('Underworld');
  }

  private get uw() {
    return this.session.sim.uw;
  }

  /** Skift etage: ryd alle sprites, der hører til den gamle etage, og tegn den nye. */
  private switchFloor(change: () => string | null | void): void {
    const err = change();
    if (err) {
      this.session.dialog('Trappen', err);
      return;
    }
    sfx('door');
    for (const [uid, a] of this.monsters) this.destroyActor(this.monsters, uid, a);
    for (const [uid, a] of this.heroes) this.destroyActor(this.heroes, uid, a);
    for (const m of [this.benchSprites, this.objects, this.prisonerSprites, this.benchLabels]) {
      for (const o of m.values()) o.destroy();
      m.clear();
    }
    this.lastCells = '';
    this.setTool('none');
    const tint = FLOOR_TINT[this.session.sim.floor] ?? 0xffffff;
    for (const b of this.blocks) b.setTint(tint);
    const shard = this.session.sim.floor > 0;
    this.heartSprite.setScale(shard ? 0.7 : 1).setTint(shard ? 0xffb0d0 : 0xffffff);
    this.placeHeart();
    // Kom ud ved trappen, man kom fra.
    const sim = this.session.sim;
    const target = this.cameFromBelow ? this.uw.cells.indexOf('D') : this.uw.cells.indexOf('L');
    const p = xy(target);
    const spot = [[0, 1], [-1, 0], [1, 0], [0, -1]].find(([dx, dy]) => isWalkable(this.uw, idx(p.x + dx, p.y + dy))) ?? [0, 1];
    this.player.setPosition(cx(p.x + spot[0]), cy(p.y + spot[1]));
    this.cameras.main.fadeIn(300);
    this.session.toast(sim.floor === 0 ? 'Kælderen' : `${['', 'Glødehulerne', 'Krystalgrotterne'][sim.floor]} (etage ${sim.floor + 1})`);
  }

  private cameFromBelow = false;
  /** Hvor spilleren stod, da R sendte ham op til gården. */
  private returnSpot: { floor: number; x: number; y: number } | null = null;

  /**
   * R: hurtig transport. Står man ved stigen i kælderen og har en gemt plads, går man tilbage dertil.
   * Ellers går man direkte op til gården – fra hvor som helst, også fra de dybe etager.
   */
  private quickTravel(): void {
    const g = this.session.sim;
    const cam = this.cameras.main;
    const here = standingCell(this.player);
    const nearLadder = g.floor === 0 && Math.abs(here.tx - LADDER.tx) + Math.abs(here.ty - LADDER.ty) <= 3;
    if (nearLadder && this.returnSpot) {
      const spot = this.returnSpot;
      this.returnSpot = null;
      sfx('door');
      cam.fadeOut(200, 0, 0, 0);
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        if (spot.floor !== g.floor) {
          this.cameFromBelow = false;
          this.switchFloor(() => {
            g.floor = spot.floor;
          });
        } else cam.fadeIn(250);
        this.player.setPosition(spot.x, spot.y);
      });
      return;
    }
    if (g.state.raid.active) {
      this.session.toast('Ikke nu – der er eventyrere i kælderen!');
      return;
    }
    this.returnSpot = { floor: g.floor, x: this.player.x, y: this.player.y };
    sfx('door');
    cam.fadeOut(250, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (g.floor !== 0) {
        this.cameFromBelow = true;
        this.switchFloor(() => {
          g.floor = 0;
        });
      }
      this.scene.sleep();
      this.scene.wake('Surface');
    });
  }

  create(): void {
    this.session = getSession(this);
    this.session.location = 'underworld';

    for (let i = 0; i < UW_W * UW_H; i++) {
      const { x, y } = xy(i);
      this.tiles.push(this.add.image(x * TILE, y * TILE, 'uw_tiles', 0).setOrigin(0).setDepth(-10));
      this.blocks.push(this.add.image(x * TILE, y * TILE + TILE, 'uw_blocks', 0).setOrigin(0, 1).setDepth(y * TILE + TILE).setVisible(false));
      this.shadows.push(this.add.image(x * TILE, y * TILE, 'uw_tiles', 13).setOrigin(0).setDepth(-9.4).setVisible(false));
      this.trapImgs.push(this.add.image(x * TILE, y * TILE, 'uw_tiles', 10).setOrigin(0).setDepth(-8).setVisible(false));
      this.shrooms.push(this.add.image(x * TILE, y * TILE, 'mushrooms', 0).setOrigin(0).setDepth(y * TILE + 20).setVisible(false));
      this.marks.push(this.add.image(x * TILE, y * TILE - LIFT, 'uw_tiles', 7).setOrigin(0).setDepth(y * TILE + TILE + 0.5).setVisible(false));
    }
    this.heartSprite = this.add.image(0, 0, 'uw_heart').setOrigin(0.5, 1);
    this.heartGlow = this.add.circle(0, 0, 26, 0xff3355, 0.14).setDepth(-9).setBlendMode(Phaser.BlendModes.ADD);
    this.placeHeart();
    this.tweens.add({ targets: this.heartGlow, scale: 1.25, alpha: 0.08, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.humidityLayer = this.add.graphics().setDepth(8500).setVisible(false);
    this.hover = this.add.rectangle(0, 0, TILE, TILE).setOrigin(0).setStrokeStyle(2, 0xfff3c4, 0.9).setDepth(9000);

    this.player = this.add.sprite(cx(LADDER.tx), cy(LADDER.ty + 1), 'player', 0).setOrigin(0.5, 1);

    const cam = this.cameras.main;
    cam.setZoom(2).setBounds(0, 0, UW_W * TILE, UW_H * TILE).startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true).setBackgroundColor('#0d0b0a');
    cam.fadeIn(300);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as MoveKeys;
    const on = (key: string, fn: () => void) => kb.on(`keydown-${key}`, () => this.scene.isActive() && fn());
    on('E', () => !this.session.dialogOpen && (this.wantInteract = true));
    on('SPACE', () => !this.session.dialogOpen && (this.wantInteract = true));
    const toggle = (t: Tool) => () => this.setTool(this.tool === t ? 'none' : t);
    on('G', toggle('dig'));
    on('K', toggle('fungus'));
    on('B', toggle('bench'));
    on('T', toggle('spore'));
    on('V', toggle('vine'));
    on('U', toggle('honey'));
    on('F', toggle('pit'));
    on('J', toggle('jail'));
    on('X', toggle('remove'));
    on('ESC', () => this.setTool('none'));
    on('R', () => !this.session.dialogOpen && this.quickTravel());
    on('M', () => {
      this.showHumidity = !this.showHumidity;
      this.humidityLayer.setVisible(this.showHumidity);
    });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.session.onTouchUi(p.x, p.y)) this.paint(p, true);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.isDown && !this.session.onTouchUi(p.x, p.y)) this.paint(p, false);
    });
    const TOOLS: Tool[] = ['none', 'dig', 'fungus', 'bench', 'spore', 'vine', 'honey', 'pit', 'jail', 'remove'];
    this.session.events.on('vkey', (k: string) => {
      if (!this.scene.isActive() || this.session.dialogOpen) return;
      if (k === 'E') this.wantInteract = true;
      if (k === 'TOOL') {
        this.setTool(TOOLS[(TOOLS.indexOf(this.tool) + 1) % TOOLS.length]);
        this.session.toast(`Værktøj: ${this.tool === 'none' ? 'Den onde hånd' : TOOL_NAME[this.tool]}`);
      }
      if (k === 'M') kb.emit('keydown-M');
      if (k === 'R') this.quickTravel();
    });
    this.input.on('pointerup', () => (this.paintAdd = null));

    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.session.location = 'underworld';
      this.player.setPosition(cx(LADDER.tx), cy(LADDER.ty + 1));
      this.facing = 'down';
      this.wantInteract = false;
      this.cameras.main.fadeIn(300);
      if (this.returnSpot) this.session.toast(`R: tilbage til hvor du var (${FLOOR_LABEL[this.returnSpot.floor]})`);
    });
    this.events.on(Phaser.Scenes.Events.SLEEP, () => this.setTool('none'));

    const st = this.session.sim.state;
    if (!st.flags?.visitedUnderworld) {
      st.flags = { ...(st.flags ?? {}), visitedUnderworld: true };
      this.session.dialog(
        'Kælderen under gården',
        'Fugtig luft, et pulserende rødt hjerte og to imps, der kigger forventningsfuldt op på dig.\n' +
          "G + klik: markér klippe, som imps'ene graver ud (blå krystalårer giver krystaller).\n" +
          'K + klik: svampekammer – helst nær vand (M viser fugten). B: destillerkolbe, T/V: fælder.\n' +
          'Gravning om dagen kan mærkes oppe i landsbyen. Gør det hellere om natten.',
      );
    }
  }

  private placeHeart(): void {
    const heart = xy(heartCell(this.uw));
    this.heartSprite.setPosition(cx(heart.x), heart.y * TILE + TILE).setDepth(heart.y * TILE + TILE - 1);
    this.heartGlow.setPosition(cx(heart.x), heart.y * TILE + 4);
  }

  private setTool(t: Tool): void {
    this.tool = t;
    this.held = null;
    this.paintAdd = null;
  }

  private pointerCell(p: Phaser.Input.Pointer): number | null {
    const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    const x = Math.floor(w.x / TILE);
    // Klippernes top er hævet: ligger musen over toppen af en klippe længere nede, er det den, man peger på.
    const lifted = Math.floor((w.y + LIFT) / TILE);
    let y = Math.floor(w.y / TILE);
    if (lifted < UW_H && x >= 0 && x < UW_W && isSolid(this.uw.cells[idx(x, lifted)])) y = lifted;
    if (x < 0 || y < 0 || x >= UW_W || y >= UW_H) return null;
    return idx(x, y);
  }

  /** Den onde hånd: uden værktøj kan man klikke et monster op og klikke det ned et andet sted. */
  private hand(p: Phaser.Input.Pointer): void {
    const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    if (this.held === null) {
      for (const [uid, a] of this.monsters) {
        if (Math.abs(a.sprite.x - w.x) < 14 && w.y < a.sprite.y + 2 && w.y > a.sprite.y - 30) {
          const m = this.uw.monsters.find((x) => x.uid === uid);
          if (!m || m.ko) return;
          this.held = uid;
          sfx('click');
          this.session.toast(`Du løfter ${m.name}. Klik på gulvet for at sætte den ned.`);
          return;
        }
      }
      return;
    }
    const i = this.pointerCell(p);
    if (i === null) return;
    const err = this.session.sim.dropMonster(this.held, i);
    if (err) {
      this.session.toast(err);
      sfx('fail');
      return;
    }
    const a = this.monsters.get(this.held);
    const { x, y } = xy(i);
    if (a) a.sprite.setPosition(cx(x), cy(y) - 30);
    sfx('thump');
    this.held = null;
  }

  private paint(p: Phaser.Input.Pointer, first: boolean): void {
    if (this.session.dialogOpen || !this.scene.isActive()) return;
    if (this.tool === 'none') {
      if (first) this.hand(p);
      return;
    }
    const i = this.pointerCell(p);
    if (i === null) return;
    const uw = this.uw;
    const g = this.session.sim;
    const c = cellAt(uw, i);
    switch (this.tool) {
      case 'dig': {
        if (!DIGGABLE.has(c)) return;
        const marked = uw.marks.includes(i);
        if (first) this.paintAdd = !marked;
        if (this.paintAdd !== marked) toggleMark(uw, i);
        return;
      }
      case 'fungus': {
        if (c !== '.' && c !== 'f') return;
        const isF = c === 'f';
        if (first) this.paintAdd = !isF;
        if (this.paintAdd !== isF) toggleFungus(uw, i);
        return;
      }
      case 'bench':
        if (!first) return;
        if (c === 'k') {
          const err = g.cycleRecipe(i);
          if (err) this.session.toast(err);
        } else {
          const err = g.buildBench(i);
          if (err) this.session.toast(err);
          else g.cycleRecipe(i);
        }
        return;
      case 'jail':
        if (!first) return;
        {
          const err = g.buildJail(i);
          if (err) this.session.toast(err);
        }
        return;
      case 'spore':
      case 'vine':
      case 'honey':
      case 'pit': {
        if (!first || trapAt(uw, i)) return;
        const err = g.placeTrap(i, this.tool);
        if (err) this.session.toast(err);
        return;
      }
      case 'heart': {
        if (!first) return;
        const err = g.moveHeart(i);
        if (err) this.session.toast(err, true);
        else {
          sfx('thump');
          this.setTool('none');
          this.placeHeart();
        }
        return;
      }
      case 'remove':
        if (!first) return;
        if (!g.removeTrap(i) && !g.removeBench(i)) this.session.toast('Intet at fjerne her');
        return;
    }
  }

  update(_t: number, dtMs: number): void {
    const s = this.session;
    const dt = dtMs / 1000;
    s.help = `Værktøj: ${this.tool === 'none' ? 'den onde hånd' : TOOL_NAME[this.tool]}   ·   ${this.returnSpot && this.session.sim.floor === 0 && Math.abs(standingCell(this.player).tx - LADDER.tx) + Math.abs(standingCell(this.player).ty - LADDER.ty) <= 3 ? 'R: tilbage til hvor du var' : 'R: op til gården'} · H: håndbog`;

    if (!s.paused && !s.dialogOpen) {
      this.facing = movePlayer(
        this.player, this.keys, dt, PLAYER_SPEED, this.facing,
        (tx, ty) => tx < 0 || ty < 0 || tx >= UW_W || ty >= UW_H || !isWalkable(this.uw, idx(tx, ty)),
        undefined,
        s.touchDir,
      );
    } else this.player.anims.stop();
    this.player.setDepth(this.player.y);

    this.drawCells();
    this.drawActors(dt);
    const cam = this.cameras.main;
    const toScreen = (x: number, y: number) => ({ x: (x - cam.worldView.x) * cam.zoom, y: (y - cam.worldView.y) * cam.zoom });
    // Kælderen er mørk: lys fra spillerens lanterne, hjertet, kolberne, krystaller og søvnsvampe.
    s.lights = [{ ...toScreen(this.player.x, this.player.y - 14), r: 190, color: 0xffd9a0, a: 0.42 }];
    const heartP = xy(heartCell(this.uw));
    s.lights.push({ ...toScreen(cx(heartP.x), heartP.y * TILE + 4), r: 170 + Math.sin(this.time.now / 300) * 12, color: 0xff3355, a: 0.5 });
    for (const b of this.uw.benches) {
      const p = xy(b.cell);
      s.lights.push({ ...toScreen(cx(p.x) + 6, p.y * TILE + 16), r: b.paid ? 110 : 60, color: 0xff9a3c, a: b.paid ? 0.55 : 0.25 });
    }
    const v = cam.worldView;
    const x0 = Math.max(0, Math.floor(v.x / TILE) - 1), x1 = Math.min(UW_W - 1, Math.ceil((v.x + v.width) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(v.y / TILE) - 1), y1 = Math.min(UW_H - 1, Math.ceil((v.y + v.height) / TILE) + 1);
    for (let y = y0; y <= y1 && s.lights.length < 110; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = idx(x, y);
        const c = this.uw.cells[i];
        if (c === 'c') s.lights.push({ ...toScreen(cx(x), y * TILE + 4), r: 56, color: 0x6fd6e0, a: 0.3 });
        else if (c === 'l') {
          if ((x + y) % 2 === 0) s.lights.push({ ...toScreen(cx(x), y * TILE + 16), r: 90 + Math.sin(this.time.now / 400 + x) * 8, color: 0xff6a1a, a: 0.45 });
        } else if (c === 'e') s.lights.push({ ...toScreen(cx(x), y * TILE + 4), r: 50, color: 0xe06ad0, a: 0.3 });
        else if (c === 'P') s.lights.push({ ...toScreen(cx(x), y * TILE - 6), r: 150, color: 0x9a5aff, a: 0.5 });
        else if (this.uw.mutant[i] && (this.uw.mushrooms[i] ?? 0) >= 1) s.lights.push({ ...toScreen(cx(x), y * TILE + 18), r: 44, color: 0x5a8aff, a: 0.35 });
        else if ((this.uw.mushrooms[i] ?? 0) >= 1) s.lights.push({ ...toScreen(cx(x), y * TILE + 18), r: 34, color: 0xb07aff, a: 0.2 });
      }
    }
    for (const h of this.uw.heroes) {
      // Eventyrerne har fakler med.
      if (h.escaped || h.beaten) continue;
      const a = this.heroes.get(h.uid);
      if (a) s.lights.push({ ...toScreen(a.sprite.x, a.sprite.y - 20), r: 120 + Math.random() * 8, color: 0xffa040, a: 0.45 });
    }

    const near = this.nearThing();
    this.updateHover(near);

    if (this.wantInteract && !s.dialogOpen) this.interact(near);
    this.wantInteract = false;
  }

  /** Hvad står spilleren ved: stigen, hjertet eller en kolbe? */
  private nearThing(): Near {
    const here = standingCell(this.player), ahead = facingCell(this.player, this.facing);
    // Et monster lige foran?
    const ahx = cx(ahead.tx), ahy = cy(ahead.ty);
    for (const [uid, a] of this.monsters) {
      if (Math.hypot(a.sprite.x - ahx, a.sprite.y - ahy) < 20) return { kind: 'monster', cell: -1, uid };
    }
    for (const c of [ahead, here]) {
      if (c.tx < 0 || c.ty < 0 || c.tx >= UW_W || c.ty >= UW_H) continue;
      const i = idx(c.tx, c.ty);
      const cell = cellAt(this.uw, i);
      if (cell === 'L') return { kind: 'ladder', cell: i };
      if (cell === 'H') return { kind: 'heart', cell: i };
      if (cell === 'k') return { kind: 'bench', cell: i };
      if (cell === 'Ø') return { kind: 'door', cell: i };
      if (cell === 'X') return { kind: 'chest', cell: i };
      if (cell === 'j') return { kind: 'jail', cell: i };
      if (cell === 'g') return { kind: 'statue', cell: i };
      if (cell === 'D') return { kind: 'stairs', cell: i };
      if (cell === 'v') return { kind: 'coffin', cell: i };
      if (cell === 'P') return { kind: 'gate', cell: i };
    }
    return { kind: null, cell: -1 };
  }

  private interact(near: Near): void {
    const g = this.session.sim;
    if (near.kind === 'ladder' && g.floor > 0) {
      this.cameras.main.fadeOut(200, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.cameFromBelow = true;
        this.switchFloor(() => g.ascend());
      });
    } else if (near.kind === 'stairs') {
      if (g.heartLevel() < g.floor + 2) {
        this.session.dialog('Den forseglede trappe', `Et rødt segl spærrer trappen. Det pulserer i takt med hjertet.\n\nHjertet skal op på niveau ${g.floor + 2} (fodr det med guld ved hjertet).`);
        return;
      }
      this.cameras.main.fadeOut(200, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.cameFromBelow = false;
        this.switchFloor(() => g.descend());
      });
    } else if (near.kind === 'coffin') {
      const err = g.awakenVampire(near.cell);
      if (err) this.session.dialog('Sarkofagen', err);
      else sfx('thump');
    } else if (near.kind === 'gate') {
      this.session.events.emit('gate');
    } else if (near.kind === 'ladder') {
      sfx('door');
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.sleep();
        this.scene.wake('Surface');
      });
    } else if (near.kind === 'heart') {
      heartMenu(this.session, () => {
        this.setTool('heart');
        this.session.toast('Klik på det gulvfelt, hvor hjertet skal stå');
      });
    } else if (near.kind === 'bench') {
      const err = g.cycleRecipe(near.cell);
      if (err) this.session.toast(err);
    } else if (near.kind === 'door') {
      const err = g.openVault(near.cell);
      if (err) this.session.dialog('Den låste dør', err);
      else sfx('door');
    } else if (near.kind === 'chest') {
      g.openChest(near.cell);
      sfx('coin');
    } else if (near.kind === 'statue') {
      this.session.toast('En stenstatue med vinger. Den virker … søvnig. Hvælvingens dør er låst.');
    } else if (near.kind === 'jail') {
      jailMenu(this.session, near.cell);
    } else if (near.kind === 'monster' && near.uid !== undefined) {
      const m = this.uw.monsters.find((x) => x.uid === near.uid);
      if (!m) return;
      const uid = near.uid;
      const praise = () => {
        const err = g.praise(uid);
        if (err) this.session.toast(err);
        else {
          sfx('talk');
          const a = this.monsters.get(uid);
          if (a) this.hearts(a.sprite.x, a.sprite.y - 30);
        }
      };
      const ask = () => {
        const d = diagnose(this.uw, m, g.inv, g.phase === 'day');
        this.session.dialog(`${m.name} (${MONSTERS[m.kind].name})`, `${d.summary}\n\n${d.lines.join('\n')}`);
      };
      this.session.menu(
        `${m.name} (${MONSTERS[m.kind].name})`,
        [
          { label: 'Hvordan har du det?', run: ask },
          { label: m.praisedDay === g.state.clock.day ? 'Ros (har fået ros i dag)' : 'Ros (+12 humør)', disabled: m.praisedDay === g.state.clock.day || m.ko, run: praise },
        ],
        `Humør ${Math.round(m.mood)} · sult ${Math.round(m.hunger)}${m.striking ? ' · STREJKER' : ''}${m.ko ? ' · bevidstløs' : ''}`,
      );
    }
  }

  private updateHover(near: Near): void {
    const s = this.session;
    const i = this.tool !== 'none' ? this.pointerCell(this.input.activePointer) : null;
    if (i === null) {
      this.hover.setVisible(false);
      if (near.kind === 'ladder') s.hint = s.sim.floor > 0 ? 'E: Gå op ad trappen' : 'E: Gå op ad stigen';
      else if (near.kind === 'stairs') s.hint = s.sim.heartLevel() >= s.sim.floor + 2 ? 'E: Gå ned ad trappen' : 'En forseglet trappe';
      else if (near.kind === 'coffin') s.hint = 'E: En sarkofag med et ridset låg';
      else if (near.kind === 'gate') s.hint = 'E: Ur-porten';
      else if (near.kind === 'heart') s.hint = s.sim.floor > 0 ? 'E: Hjertesplinten (imps, kald monstre hertil)' : 'E: Dungeon-hjertet (imps, vækst, dvale, velgørenhed, flyt)';
      else if (near.kind === 'bench') s.hint = `E: Skift opskrift (nu: ${this.recipeName(near.cell)})`;
      else if (near.kind === 'door') s.hint = (s.sim.inv.key ?? 0) > 0 ? 'E: Lås døren op med den gamle nøgle' : 'En låst dør med et hjerteformet nøglehul';
      else if (near.kind === 'chest') s.hint = 'E: Åbn skattekisten';
      else if (near.kind === 'statue') s.hint = 'En sovende stenstatue';
      else if (near.kind === 'jail') {
        const p = s.sim.prisonerAt(near.cell);
        s.hint = p ? `E: Fangen ${p.name} (løsepenge eller løsladelse)` : 'En tom fangecelle';
      }
      else if (near.kind === 'monster') {
        const m = this.uw.monsters.find((x) => x.uid === near.uid);
        if (m) s.hint = `E: ${m.name} (${MONSTERS[m.kind].name}) · humør ${Math.round(m.mood)}${m.striking ? ' · STREJKER' : ''}`;
      }
      else {
        const f = fungusStats(this.uw);
        s.hint = f.cells ? `Svampekammer: ${f.cells} felter · gennemsnitlig fugt ${(f.humidity * 100).toFixed(0)} %` : '';
      }
      return;
    }
    const { x, y } = xy(i);
    const c = cellAt(this.uw, i);
    this.hover.setVisible(true).setPosition(x * TILE, y * TILE - (isSolid(c) ? LIFT : 0));
    const h = Math.round(humidity(this.uw)[i] * 100);
    let action = '';
    const trap = trapAt(this.uw, i);
    if (this.tool === 'dig' && DIGGABLE.has(c)) action = this.uw.marks.includes(i) ? ' · klik: fjern mærke' : ' · klik: markér til udgravning';
    if (this.tool === 'fungus' && c === '.') action = ' · klik: gør til svampegulv';
    if (this.tool === 'fungus' && c === 'f') action = ' · klik: gør til almindeligt gulv';
    if (this.tool === 'bench' && c === '.') action = h >= 40 ? ' · klik: byg kolbe (fugtigt – dårligere kvalitet)' : ' · klik: byg kolbe (tørt – god kvalitet)';
    if (this.tool === 'bench' && c === 'k') action = ` · klik: skift opskrift (${this.recipeName(i)})`;
    if ((this.tool === 'spore' || this.tool === 'vine') && (c === '.' || c === 'f') && !trap) action = ` · klik: læg ${TRAPS[this.tool].name.toLowerCase()}`;
    if (this.tool === 'remove' && (trap || c === 'k')) action = ' · klik: fjern';
    const what = trap ? `${TRAPS[trap.type].name} på ${CELL_NAME[c].toLowerCase()}` : CELL_NAME[c];
    s.hint = `${what} · fugt ${h} %${action}`;
  }

  private recipeName(cell: number): string {
    const b = benchAt(this.uw, cell);
    return b?.recipe ? RECIPES[b.recipe].name : 'slukket';
  }

  private drawCells(): void {
    const uw = this.uw;
    if (uw.cells !== this.lastCells) {
      let dug = false;
      for (let i = 0; i < uw.cells.length; i++) {
        if (uw.cells[i] !== this.lastCells[i]) {
          this.tiles[i].setFrame(FRAME[uw.cells[i] as Cell]);
          if (this.lastCells && uw.cells[i] === '.' && DIGGABLE.has(this.lastCells[i])) {
            dug = true;
            this.dust(i);
          }
        }
      }
      if (dug && this.scene.isActive()) sfx('dig');
      this.lastCells = uw.cells;
      this.drawHumidity();
      // Klipper som blokke med højde (2,5D). Kanterne følger, hvilke naboer der er åbne.
      for (let i = 0; i < uw.cells.length; i++) {
        const c = uw.cells[i] as Cell;
        const { x, y } = xy(i);
        const n = y > 0 ? uw.cells[i - UW_W] : undefined;
        const sth = y < UW_H - 1 ? uw.cells[i + UW_W] : undefined;
        const e = x < UW_W - 1 ? uw.cells[i + 1] : undefined;
        const w = x > 0 ? uw.cells[i - 1] : undefined;
        const row = BLOCK_ROW[c];
        if (row !== undefined) {
          const mask = (isSolid(n) ? 0 : 1) | (isSolid(e) ? 0 : 2) | (isSolid(sth) ? 0 : 4) | (isSolid(w) ? 0 : 8);
          this.blocks[i].setVisible(true).setFrame(row * 16 + mask);
        } else this.blocks[i].setVisible(false);
        this.shadows[i].setVisible(!isSolid(c) && isSolid(n));
        const tex = OBJECT_TEX[c];
        const obj = this.objects.get(i);
        if (tex && (!obj || obj.texture.key !== tex)) {
          obj?.destroy();
          this.objects.set(i, this.add.image(cx(x), y * TILE + TILE, tex).setOrigin(0.5, 1).setDepth(y * TILE + TILE));
        } else if (!tex && obj) {
          obj.destroy();
          this.objects.delete(i);
        }
      }
    }
    const marked = new Set(uw.marks);
    const traps = new Map(uw.traps.map((t) => [t.cell, t.type]));
    for (let i = 0; i < uw.cells.length; i++) {
      this.marks[i].setVisible(marked.has(i));
      const t = traps.get(i);
      if (t) this.trapImgs[i].setVisible(true).setFrame({ spore: 10, vine: 11, honey: 14, pit: 15 }[t]);
      else this.trapImgs[i].setVisible(false);
      const g = uw.mushrooms[i];
      if (g === undefined) this.shrooms[i].setVisible(false);
      else this.shrooms[i].setVisible(true).setFrame(g >= 1 ? (uw.mutant[i] ? 4 : 3) : g >= 0.6 ? 2 : g >= 0.25 ? 1 : 0);
    }
    // Fanger i cellerne
    const held = new Set<number>();
    for (const p of uw.prisoners ?? []) {
      held.add(p.cell);
      if (!this.prisonerSprites.has(p.cell)) {
        const q = xy(p.cell);
        this.prisonerSprites.set(p.cell, this.add.sprite(cx(q.x), cy(q.y), p.kind, 0).setOrigin(0.5, 1).setDepth(q.y * TILE + TILE - 0.5));
      }
    }
    for (const [cell, sp] of this.prisonerSprites) {
      if (!held.has(cell)) {
        sp.destroy();
        this.prisonerSprites.delete(cell);
      }
    }

    // Kolberne som høje sprites, og små skilte over dem
    const seen = new Set<number>();
    for (const b of uw.benches) {
      seen.add(b.cell);
      if (!this.benchSprites.has(b.cell)) {
        const p = xy(b.cell);
        this.benchSprites.set(b.cell, this.add.image(cx(p.x), p.y * TILE + TILE, 'uw_bench').setOrigin(0.5, 1).setDepth(p.y * TILE + TILE - 1));
      }
      let label = this.benchLabels.get(b.cell);
      if (!label) {
        const p = xy(b.cell);
        label = this.add
          .text(cx(p.x), p.y * TILE - 14, '', { fontFamily: 'monospace', fontSize: '8px', color: '#e8e0ff', stroke: '#000', strokeThickness: 2, resolution: 2 })
          .setOrigin(0.5, 1)
          .setDepth(9050);
        this.benchLabels.set(b.cell, label);
      }
      const r = b.recipe ? RECIPES[b.recipe] : null;
      const pct = r && b.paid ? ` ${Math.round((1 - b.progress / r.minutes) * 100)}%` : '';
      label.setText(r ? `${r.name.split('-')[0]}${pct}` : 'slukket');
    }
    for (const [cell, label] of this.benchLabels) {
      if (!seen.has(cell)) {
        label.destroy();
        this.benchLabels.delete(cell);
        this.benchSprites.get(cell)?.destroy();
        this.benchSprites.delete(cell);
      }
    }
  }

  /** Små hjerter, når et monster får ros. */
  private hearts(x: number, y: number): void {
    for (let k = 0; k < 4; k++) {
      const t = this.add
        .text(x + Phaser.Math.Between(-8, 8), y, '♥', { fontFamily: 'monospace', fontSize: '10px', color: '#ff7a9a', resolution: 2 })
        .setOrigin(0.5)
        .setDepth(9200);
      this.tweens.add({ targets: t, y: y - 20, alpha: 0, delay: k * 120, duration: 900, onComplete: () => t.destroy() });
    }
  }

  /** Lille støvsky, når en klippe er gravet ud. */
  private dust(i: number): void {
    const { x, y } = xy(i);
    for (let k = 0; k < 8; k++) {
      const p = this.add
        .rectangle(cx(x) + Phaser.Math.Between(-10, 10), y * TILE + Phaser.Math.Between(4, 26), 3, 3, 0x8a7a68)
        .setDepth(9000);
      this.tweens.add({
        targets: p,
        y: p.y - Phaser.Math.Between(6, 18),
        x: p.x + Phaser.Math.Between(-8, 8),
        alpha: 0,
        duration: Phaser.Math.Between(400, 800),
        onComplete: () => p.destroy(),
      });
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

  private makeActor(key: string, x: number, y: number): Actor {
    const sprite = this.add.sprite(x, y, key, 0).setOrigin(0.5, 1);
    const label = this.add
      .text(0, 0, '', { fontFamily: 'monospace', fontSize: '9px', color: '#ffe08a', stroke: '#000', strokeThickness: 3, resolution: 2 })
      .setOrigin(0.5, 1)
      .setDepth(9100);
    const bar = this.add.graphics().setDepth(9090);
    return { sprite, label, bar };
  }

  /** Glidende position mellem cellen og næste trin på stien. */
  private targetPos(cell: number, path: number[], step: number): { x: number; y: number } {
    const a = xy(cell);
    let x = cx(a.x), y = cy(a.y);
    if (path.length && step < 1) {
      const b = xy(path[0]);
      x += (cx(b.x) - x) * step;
      y += (cy(b.y) - y) * step;
    }
    return { x, y };
  }

  private follow(a: Actor, tx: number, ty: number, dt: number): boolean {
    const sp = a.sprite;
    const k = Math.min(1, dt * 12);
    sp.x += (tx - sp.x) * k;
    sp.y += (ty - sp.y) * k;
    sp.setDepth(sp.y);
    return Math.hypot(tx - sp.x, ty - sp.y) > 1;
  }

  private drawBar(a: Actor, frac: number, color: number): void {
    const b = a.bar.clear();
    if (frac >= 1) return;
    const x = a.sprite.x - 10, y = a.sprite.y - 33;
    b.fillStyle(0x000000, 0.7).fillRect(x, y, 20, 3);
    b.fillStyle(color, 1).fillRect(x, y, 20 * Math.max(0, frac), 3);
  }

  private drawActors(dt: number): void {
    const raid = this.uw.heroes.length > 0;
    const seenM = new Set<number>();
    for (const m of this.uw.monsters) {
      seenM.add(m.uid);
      let a = this.monsters.get(m.uid);
      const pos = this.targetPos(m.cell, m.path, m.step);
      const tex = m.kind === 'imp' && m.weapon ? 'imp_armed' : m.kind;
      if (a && a.sprite.texture.key !== tex) {
        this.destroyActor(this.monsters, m.uid, a);
        a = undefined;
      }
      if (!a) {
        a = this.makeActor(tex, pos.x, pos.y);
        this.monsters.set(m.uid, a);
      }
      this.drawMonster(m, a, pos, dt, raid);
    }
    for (const [uid, a] of this.monsters) if (!seenM.has(uid)) this.destroyActor(this.monsters, uid, a);

    const seenH = new Set<number>();
    for (const h of this.uw.heroes) {
      seenH.add(h.uid);
      let a = this.heroes.get(h.uid);
      const pos = this.targetPos(h.cell, h.path, h.step);
      if (!a) {
        a = this.makeActor(h.kind, pos.x, pos.y);
        this.heroes.set(h.uid, a);
        this.cameras.main.shake(200, 0.004);
      }
      this.drawHero(h, a, pos, dt);
    }
    for (const [uid, a] of this.heroes) if (!seenH.has(uid)) this.destroyActor(this.heroes, uid, a);
  }

  private drawMonster(m: Monster, a: Actor, pos: { x: number; y: number }, dt: number, raid: boolean): void {
    const sp = a.sprite;
    if (this.held === m.uid) {
      const w = this.input.activePointer.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      sp.setPosition(w.x, w.y + 10).setDepth(9500).setAngle(Math.sin(this.time.now / 120) * 10);
      a.label.setText('').setPosition(sp.x, sp.y - 34);
      a.bar.clear();
      return;
    }
    const dx = pos.x - sp.x;
    const moving = this.follow(a, pos.x, pos.y, dt) || m.path.length > 0;
    if (Math.abs(dx) > 0.5) sp.setFlipX(dx > 0);
    if (m.ko) {
      sp.anims.stop();
      sp.setFrame(0).setAngle(90).setAlpha(0.7);
    } else {
      sp.setAngle(0).setAlpha(1);
      if (moving && !this.session.paused) sp.anims.play(`${sp.texture.key}-walk`, true);
      else {
        sp.anims.stop();
        sp.setFrame(0);
      }
    }
    const label = m.ko
      ? 'KO'
      : m.striking
        ? 'STREJKE'
        : m.hunger >= 90
          ? 'SULT!'
          : m.task && TASK_ICON[m.task.type] && m.task.stage === 'work'
            ? TASK_ICON[m.task.type]
            : '';
    a.label.setText(label).setPosition(sp.x, sp.y - 34);
    this.drawBar(a, raid ? m.hp / MONSTERS[m.kind].hp : 1, 0x8fd14f);
    // Myconider drysser sporer.
    if (m.kind === 'myconid' && !m.ko && Math.random() < dt * 2.5) {
      const p = this.add
        .circle(sp.x + Phaser.Math.Between(-12, 12), sp.y - Phaser.Math.Between(16, 28), 1.5, 0xd9f2a6, 0.9)
        .setDepth(9000)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: p, y: p.y - 14, x: p.x + Phaser.Math.Between(-6, 6), alpha: 0, duration: 1400, onComplete: () => p.destroy() });
    }
  }

  private drawHero(h: Hero, a: Actor, pos: { x: number; y: number }, dt: number): void {
    const sp = a.sprite;
    const dx = pos.x - sp.x, dy = pos.y - sp.y;
    const moving = this.follow(a, pos.x, pos.y, dt) || h.path.length > 0;
    const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    const down = h.beaten || h.asleep > 0 || h.bound;
    if (down) {
      sp.anims.stop();
      sp.setFrame(0).setAngle(h.beaten ? 90 : -90).setAlpha(h.beaten ? 0.6 : 0.9);
    } else {
      sp.setAngle(0).setAlpha(h.escaped ? 0 : 1);
      if (moving && !this.session.paused) sp.anims.play(`${h.kind}-walk-${dir}`, true);
      else {
        sp.anims.stop();
        sp.setFrame(0);
      }
    }
    const label = h.escaped
      ? ''
      : h.bound
        ? 'BUNDET'
        : h.beaten
          ? 'KO'
          : h.asleep > 0
            ? 'Zzz'
            : h.rooted > 0
              ? 'FANGET'
              : h.fleeing
                ? 'FLYGTER'
                : h.name.split(' ')[0];
    a.label.setText(label).setColor(h.asleep > 0 || h.bound ? '#a6d8ff' : '#ff9a8a').setPosition(sp.x, sp.y - 34);
    this.drawBar(a, h.escaped || h.beaten ? 1 : h.hp / h.maxHp, 0xe05050);
  }

  private destroyActor(map: Map<number, Actor>, uid: number, a: Actor): void {
    a.sprite.destroy();
    a.label.destroy();
    a.bar.destroy();
    map.delete(uid);
  }
}
