import Phaser from 'phaser';
import balance from '../data/balance.json';
import { sfx } from '../audio';
import { CROPS, Game, ITEMS, NPCS } from '../sim/game';
import {
  BUILDING_CHARS, buildingBaseRow, cellAt, groundTile, Interaction, LEGEND, MAP_H, MAP_W, PLOT_CELLS, plotIndexAt, propFrame,
  SURFACE_MAP,
} from '../world/surfaceMap';
import { Dir, DIR_OFFSET, DIR_ROW, facingCell, getSession, MoveKeys, movePlayer, Session, TILE } from './shared';

const PLAYER_SPEED = 92; // px pr. sekund
const NPC_SPEED = 38;

const HATCH = { tx: 10, ty: 4 };

/** Hvor NPC'erne opholder sig. Henrik vandrer rundt på torvet; de andre står ved deres forretning. */
const NPC_PLACES: Record<string, { home: { tx: number; ty: number }; spots?: Array<{ tx: number; ty: number }>; face: Dir }> = {
  henrik: {
    home: { tx: 30, ty: 5 },
    spots: [{ tx: 26, ty: 7 }, { tx: 33, ty: 7 }, { tx: 34, ty: 12 }, { tx: 26, ty: 13 }, { tx: 31, ty: 11 }, { tx: 30, ty: 6 }],
    face: 'down',
  },
  astrid: { home: { tx: 18, ty: 5 }, face: 'down' },
  freja: { home: { tx: 37, ty: 5 }, face: 'down' },
  torben: { home: { tx: 21, ty: 17 }, face: 'down' },
  ida: {
    home: { tx: 17, ty: 10 },
    spots: [{ tx: 7, ty: 8 }, { tx: 14, ty: 9 }, { tx: 12, ty: 5 }, { tx: 16, ty: 12 }, { tx: 8, ty: 13 }, { tx: 3, ty: 11 }],
    face: 'down',
  },
  vagn: {
    home: { tx: 23, ty: 11 },
    spots: [{ tx: 6, ty: 11 }, { tx: 15, ty: 11 }, { tx: 11, ty: 5 }, { tx: 6, ty: 6 }, { tx: 20, ty: 12 }],
    face: 'left',
  },
};

const cx = (tx: number) => tx * TILE + TILE / 2;
const cy = (ty: number) => ty * TILE + TILE - 2;

interface NpcActor {
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  target: { x: number; y: number } | null;
  wait: number;
  facing: Dir;
}

type Target = { kind: Interaction | 'npc'; npc?: NpcActor; cell: { tx: number; ty: number } | null; hint: string };

/** Overfladen: gården og Solbakkes torv. Tegner simulationen og omsætter input til handlinger. */
export class SurfaceScene extends Phaser.Scene {
  private session!: Session;
  private player!: Phaser.GameObjects.Sprite;
  private facing: Dir = 'down';
  private npcs: NpcActor[] = [];
  private plotBase: Phaser.GameObjects.Image[] = [];
  private plotCrop: Phaser.GameObjects.Image[] = [];
  private plotFert: Phaser.GameObjects.Rectangle[] = [];
  private plotStake: Phaser.GameObjects.Image[] = [];
  private marker!: Phaser.GameObjects.Rectangle;
  private keys!: MoveKeys;
  private windows: Phaser.GameObjects.Rectangle[] = [];
  private lamps: Array<{ x: number; y: number }> = [];
  private buildings: Array<{ parts: Phaser.GameObjects.Image[]; x0: number; x1: number; y0: number; base: number }> = [];
  private trees: Array<{ img: Phaser.GameObjects.Image; tx: number; ty: number }> = [];
  /** Sat af tastetryk, så korte tryk mellem to frames ikke går tabt. */
  private want: 'E' | 'F' | null = null;

  constructor() {
    super('Surface');
  }

  private get sim(): Game {
    return this.session.sim;
  }

  create(): void {
    this.session = getSession(this);

    // Jorden er et fladt lag. Bygninger, træer og rekvisitter står ovenpå som sprites med højde,
    // sorteret efter deres "fødder", så man kan gå bag tage og trækroner (2,5D).
    const data = SURFACE_MAP.map((row) => [...row].map((ch) => groundTile(ch)));
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    map.createLayer(0, map.addTilesetImage('tiles')!, 0, 0)!.setDepth(-10);
    this.decorateGround();
    this.buildWorldObjects();

    // Vinduer, der lyser om aftenen.
    SURFACE_MAP.forEach((row, ty) =>
      [...row].forEach((ch, tx) => {
        if (ch === 'l') this.lamps.push({ x: tx * TILE + 16, y: ty * TILE - 16 });
        if (ch === 'W') {
          const depth = (buildingBaseRow(tx, ty) + 1) * TILE + 0.2;
          this.windows.push(
            this.add.rectangle(tx * TILE + 12, ty * TILE + 10, 8, 8, 0xffd27a, 0).setOrigin(0).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD),
          );
        }
      }),
    );

    PLOT_CELLS.forEach(({ tx, ty }) => {
      this.plotBase.push(this.add.image(tx * TILE, ty * TILE, 'tilesheet', 3).setOrigin(0).setDepth(-5));
      this.plotStake.push(this.add.image(tx * TILE, ty * TILE, 'tilesheet', 24).setOrigin(0).setDepth(-4).setVisible(false));
      this.plotFert.push(this.add.rectangle(tx * TILE + 2, ty * TILE + 2, 6, 6, 0x9b6ad6).setOrigin(0).setDepth(-4).setVisible(false));
      this.plotCrop.push(this.add.image(tx * TILE, ty * TILE, 'crops', 0).setOrigin(0).setDepth(ty * TILE + TILE - 4));
    });

    this.marker = this.add.rectangle(0, 0, TILE, TILE).setOrigin(0).setStrokeStyle(2, 0xfff3c4, 0.9).setDepth(9000);
    this.player = this.add.sprite(cx(5), cy(6), 'player', 0).setOrigin(0.5, 1);

    for (const [id, place] of Object.entries(NPC_PLACES)) {
      const sprite = this.add.sprite(cx(place.home.tx), cy(place.home.ty), id, DIR_ROW[place.face] * 3).setOrigin(0.5, 1);
      this.npcs.push({ id, sprite, target: null, wait: 0, facing: place.face });
    }

    const cam = this.cameras.main;
    cam.setZoom(2).setBounds(0, 0, MAP_W * TILE, MAP_H * TILE).startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as MoveKeys;
    kb.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,TAB');
    const ask = (k: 'E' | 'F') => () => {
      if (!this.session.dialogOpen && this.scene.isActive()) this.want = k;
    };
    kb.on('keydown-E', ask('E'));
    kb.on('keydown-SPACE', ask('E'));
    kb.on('keydown-F', ask('F'));
    this.session.events.on('vkey', (k: string) => {
      if (!this.scene.isActive() || this.session.dialogOpen) return;
      if (k === 'E' || k === 'F') this.want = k;
      if (k === 'Q') kb.emit('keydown-Q');
    });
    kb.on('keydown-Q', () => {
      if (!this.scene.isActive()) return;
      const id = this.sim.cycleSeed();
      this.session.toast(`Frø: ${CROPS[id].name} (${this.sim.seedPrice(id)} guld, ${CROPS[id].daysToGrow} dage)`);
    });

    // Når vi kommer op ad stigen, står vi ved lemmen.
    this.events.on(Phaser.Scenes.Events.WAKE, () => {
      this.session.location = 'surface';
      this.player.setPosition(cx(HATCH.tx), cy(HATCH.ty + 1));
      this.facing = 'down';
      this.want = null;
      this.cameras.main.fadeIn(300);
    });
    this.session.location = 'surface';
  }

  /** Variation i græsset og bløde græskanter langs stier, brosten og dammen. */
  private decorateGround(): void {
    const isGrass = (tx: number, ty: number) => {
      const ch = SURFACE_MAP[ty]?.[tx];
      if (ch === undefined) return false;
      const g = groundTile(ch);
      return (g === 0 || g === 1) && ch !== 'P' && ch !== 'Y';
    };
    SURFACE_MAP.forEach((row, ty) =>
      [...row].forEach((ch, tx) => {
        const g = groundTile(ch);
        const hash = (tx * 73856093) ^ (ty * 19349663);
        if (isGrass(tx, ty) && g === 0 && (hash & 3) !== 0) {
          this.add.image(tx * TILE, ty * TILE, 'ground', hash & 3).setOrigin(0).setDepth(-9.9);
        }
        const edged = g === 2 || g === 12 || ch === '~';
        if (!edged) return;
        const frame = ch === '~' ? 5 : 4;
        const sides: Array<[number, number, number]> = [[0, -1, 0], [1, 0, 90], [0, 1, 180], [-1, 0, 270]];
        for (const [dx, dy, angle] of sides) {
          if (!isGrass(tx + dx, ty + dy)) continue;
          this.add
            .image(tx * TILE + TILE / 2, ty * TILE + TILE / 2, 'ground', frame)
            .setAngle(angle)
            .setDepth(-9.8);
        }
      }),
    );
  }

  /** Bygninger (grupperet, så de kan blive gennemsigtige, når man står bag dem) og høje rekvisitter. */
  private buildWorldObjects(): void {
    const seen = new Set<string>();
    SURFACE_MAP.forEach((row, ty) =>
      [...row].forEach((ch, tx) => {
        const frame = propFrame(ch, tx, ty);
        if (frame !== null) {
          const img = this.add.image(tx * TILE + TILE / 2, ty * TILE + TILE, 'props', frame).setOrigin(0.5, 1).setDepth(ty * TILE + TILE - 2);
          if (ch === 'T') {
            img.setTint(Phaser.Display.Color.GetColor(230 + ((tx * 31 + ty * 17) % 25), 255, 230 + ((tx * 13) % 25)));
            this.trees.push({ img, tx, ty });
          }
          return;
        }
        if (!BUILDING_CHARS.has(ch) || seen.has(`${tx},${ty}`)) return;
        // Flood fill: én bygning = sammenhængende bygningsfelter.
        const parts: Phaser.GameObjects.Image[] = [];
        const roofs: Phaser.GameObjects.Image[] = [];
        const stack = [[tx, ty]];
        let x0 = tx, x1 = tx, y0 = ty, base = ty;
        while (stack.length) {
          const [x, y] = stack.pop()!;
          const key = `${x},${y}`;
          if (seen.has(key) || !BUILDING_CHARS.has(SURFACE_MAP[y]?.[x] ?? '.')) continue;
          seen.add(key);
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          base = Math.max(base, y);
          const ch = SURFACE_MAP[y][x];
          const img = this.add.image(x * TILE, y * TILE, 'tilesheet', LEGEND[ch].tile).setOrigin(0);
          parts.push(img);
          if ('RrgpsxG'.includes(ch) && ch !== 'G') roofs.push(img);
          stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
        for (const p of parts) p.setDepth((base + 1) * TILE);
        // Skygge på jorden til højre for og under bygningen.
        this.add
          .rectangle(x1 * TILE + TILE, y0 * TILE + 10, 8, (base - y0 + 1) * TILE - 6, 0x000000, 0.18)
          .setOrigin(0)
          .setDepth(-6);
        this.add.rectangle(x0 * TILE + 6, (base + 1) * TILE, (x1 - x0 + 1) * TILE, 5, 0x000000, 0.16).setOrigin(0).setDepth(-6);
        this.buildings.push({ parts: roofs, x0, x1, y0, base });
      }),
    );
  }

  /** Gør tag og trækroner gennemsigtige, når spilleren står bag dem. */
  private updateOcclusion(): void {
    const p = this.player;
    for (const b of this.buildings) {
      const behind = p.x > b.x0 * TILE - 8 && p.x < (b.x1 + 1) * TILE + 8 && p.y < (b.base + 1) * TILE && p.y > b.y0 * TILE - 4;
      const a = behind ? 0.45 : 1;
      if (b.parts.length && b.parts[0].alpha !== a) for (const part of b.parts) part.setAlpha(a);
    }
    for (const t of this.trees) {
      const bx = t.tx * TILE, by = t.ty * TILE + TILE;
      const behind = p.x > bx - 6 && p.x < bx + TILE + 6 && p.y < by - 2 && p.y > by - 56;
      t.img.setAlpha(behind ? 0.55 : 1);
    }
  }

  update(_t: number, dtMs: number): void {
    const dt = dtMs / 1000;
    const s = this.session;
    s.help = 'WASD: gå   E: handling   F: gave/særlig handling   Q: skift frø   Tab: mistanke   P: pause   1/2/3: tid   H: hjælp';
    if (!s.paused && !s.dialogOpen) {
      this.facing = movePlayer(
        this.player, this.keys, dt, PLAYER_SPEED, this.facing,
        (tx, ty) => cellAt(tx, ty).blocked,
        (x, y) => this.npcs.some((n) => n.sprite.visible && Math.abs(x - n.sprite.x) < 14 && Math.abs(y - n.sprite.y) < 8),
        s.touchDir,
      );
      for (const n of this.npcs) this.updateNpc(n, dt);
    } else {
      this.player.anims.stop();
      for (const n of this.npcs) n.sprite.anims.stop();
    }

    const target = this.target();
    s.hint = s.dialogOpen ? '' : target.hint;
    if (target.cell && target.hint) this.marker.setVisible(true).setPosition(target.cell.tx * TILE, target.cell.ty * TILE);
    else this.marker.setVisible(false);

    if (this.want && !s.dialogOpen) this.interact(target, this.want);
    this.want = null;

    this.drawPlots();
    this.updateOcclusion();
    const h = this.sim.state.clock.minute / 60;
    const lit = h >= 18 || h < 6 ? 0.85 : h >= 17 ? (h - 17) * 0.85 : 0;
    for (const w of this.windows) w.setFillStyle(0xffd27a, lit);
    // Lys oven på mørket: lygter, oplyste vinduer og en lanterne om spilleren.
    const cam = this.cameras.main;
    const toScreen = (x: number, y: number) => ({ x: (x - cam.worldView.x) * cam.zoom, y: (y - cam.worldView.y) * cam.zoom });
    s.lights = [];
    if (lit > 0) {
      for (const l of this.lamps) s.lights.push({ ...toScreen(l.x, l.y), r: 150, color: 0xffc070, a: lit * 0.55 });
      for (const w of this.windows) s.lights.push({ ...toScreen(w.x + 4, w.y + 4), r: 50, color: 0xffb050, a: lit * 0.35 });
      s.lights.push({ ...toScreen(this.player.x, this.player.y - 14), r: 120, color: 0xffe0a0, a: lit * 0.3 });
    }
    this.player.setDepth(this.player.y);
    for (const n of this.npcs) n.sprite.setDepth(n.sprite.y);
  }

  // ---------- NPC'er ----------

  private updateNpc(n: NpcActor, dt: number): void {
    const place = NPC_PLACES[n.id];
    const sp = n.sprite;
    const out = this.sim.isNpcOut(n.id);
    const home = { x: cx(place.home.tx), y: cy(place.home.ty) };
    const atHome = Math.hypot(sp.x - home.x, sp.y - home.y) < 4;

    if (!place.spots) {
      // Står ved sin forretning i åbningstiden.
      if (out !== sp.visible) {
        sp.setVisible(out).setPosition(home.x, home.y);
        n.facing = place.face;
      }
      sp.setFrame(DIR_ROW[n.facing] * 3);
      return;
    }

    if (!out && atHome) {
      sp.setVisible(false);
      n.target = null;
      return;
    }
    if (out && !sp.visible) sp.setVisible(true).setPosition(home.x, home.y);
    if (!out) n.target = home;

    if (!n.target) {
      n.wait -= dt;
      sp.anims.stop();
      sp.setFrame(DIR_ROW[n.facing] * 3);
      if (n.wait <= 0) {
        const spot = Phaser.Utils.Array.GetRandom(place.spots);
        n.target = { x: cx(spot.tx), y: cy(spot.ty) };
      }
      return;
    }
    const dx = n.target.x - sp.x, dy = n.target.y - sp.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      n.target = null;
      n.wait = 2 + Math.random() * 4;
      return;
    }
    const step = Math.min(d, NPC_SPEED * dt);
    const nx = sp.x + (dx / d) * step, ny = sp.y + (dy / d) * step;
    const nearPlayer = Math.abs(nx - this.player.x) < 14 && Math.abs(ny - this.player.y) < 8;
    const blocked = cellAt(Math.floor(nx / TILE), Math.floor((ny - 4) / TILE)).blocked;
    if (nearPlayer || (blocked && out)) {
      n.target = null;
      n.wait = 1;
      return;
    }
    sp.setPosition(nx, ny);
    n.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    sp.anims.play(`${n.id}-walk-${n.facing}`, true);
  }

  // ---------- interaktion ----------

  private target(): Target {
    const p = this.player;
    const cell = facingCell(p, this.facing);
    const [ox, oy] = DIR_OFFSET[this.facing];
    const fx = p.x + ox * 20, fy = p.y - 4 + oy * 20;
    const npc = this.npcs.find((n) => n.sprite.visible && Math.hypot(fx - n.sprite.x, fy - (n.sprite.y - 4)) < 22);
    if (npc) return { kind: 'npc', npc, cell: null, hint: this.npcHint(npc.id) };
    const kind = cellAt(cell.tx, cell.ty).interact;
    return { kind, cell, hint: this.hintFor(kind, cell) };
  }

  private npcHint(id: string): string {
    const name = NPCS[id].name;
    const S = balance.social;
    if (id === 'henrik') {
      const n = this.sim.inv[S.giftItem] ?? 0;
      return `E: Tal med ${name}${n ? `   F: Giv et græskar (mistanke ${S.giftSuspicion})` : ''}`;
    }
    if (id === 'astrid') return `E: Tal med ${name}   F: Betal for et falsk rygte (${S.rumorCost} guld, mistanke ${S.rumorSuspicion})`;
    if (id === 'ida') return `E: Tal med ${name}   F: Giv hende slik, så hun løber hjem (${S.candyCost} guld)`;
    if (id === 'vagn') return `E: Tal med ${name}`;
    const buyer = NPCS[id].service as 'freja' | 'torben';
    const goods = this.sim.sellable(buyer);
    const total = goods.reduce((a, g) => a + g.total, 0);
    return `E: Tal med ${name}${goods.length ? ` og sælg varer (${total} guld)` : ''}`;
  }

  private hintFor(kind: Interaction, cell: { tx: number; ty: number }): string {
    const g = this.sim;
    switch (kind) {
      case 'plot': {
        const i = plotIndexAt(cell.tx, cell.ty);
        const p = g.state.plots[i];
        if (g.isPlotLocked(i)) {
          const price = g.landPrice();
          return price ? `Jord til salg – køb den på rådhuset (${price} guld)` : '';
        }
        if (!p.cropId) {
          const c = CROPS[g.state.seed_choice];
          return `E: Plant ${c.name.toLowerCase()} (${g.seedPrice(c.id)} guld)   Q: skift frø`;
        }
        if (g.isRipe(i)) return 'E: Høst';
        if (!p.watered) return 'E: Vand marken';
        if (!p.fertilized && (g.inv.compost ?? 0) > 0) return 'E: Gød med svampekompost';
        return `${CROPS[p.cropId].name} · vokser (${p.daysGrown}/${CROPS[p.cropId].daysToGrow})${p.fertilized ? ' · gødet' : ''}`;
      }
      case 'stall': {
        const goods = g.sellable('stall');
        if (!goods.length) return 'Din salgsbod (intet at sælge)';
        const total = goods.reduce((a, x) => a + x.total, 0);
        return `E: Sælg ${goods.map((x) => `${x.n} ${ITEMS[x.id].name.toLowerCase()}`).join(', ')} (${total} guld)`;
      }
      case 'sleep':
        return 'E: Gå i seng';
      case 'hatch': {
        const R = balance.social.witnessTiles * TILE;
        const watcher = this.npcs.find(
          (n) => (n.id === 'vagn' || n.id === 'ida') && n.sprite.visible && Math.hypot(n.sprite.x - this.player.x, n.sprite.y - this.player.y) < R,
        );
        return watcher ? `E: Gå ned i kælderen – PAS PÅ, ${NPCS[watcher.id].name} kigger!` : 'E: Gå ned i kælderen';
      }
      case 'townhall': {
        const price = g.landPrice();
        return price ? `E: Køb 4 marker mere på rådhuset (${price} guld)` : 'Rådhuset';
      }
      case 'well':
        return 'E: Kig i brønden';
      default:
        return '';
    }
  }

  private interact(t: Target, key: 'E' | 'F'): void {
    const g = this.sim;
    const s = this.session;
    if (t.kind === 'npc' && t.npc) {
      const n = t.npc;
      const dx = this.player.x - n.sprite.x, dy = this.player.y - n.sprite.y;
      n.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      n.sprite.anims.stop();
      n.sprite.setFrame(DIR_ROW[n.facing] * 3);
      n.target = null;
      n.wait = 3;
      if (key === 'F') {
        if (n.id === 'ida') {
          const err = g.giveCandy();
          if (err) s.toast(err);
          else {
            sfx('coin');
            s.dialog(NPCS.ida.name, 'SLIK! Tak! Jeg løber hjem og spiser det hele, før mor ser det. Monstrene må vente til i morgen!');
          }
          return;
        }
        const err = n.id === 'henrik' ? g.giveGift('henrik') : n.id === 'astrid' ? g.buyRumor() : null;
        if (err) s.toast(err);
        else if (n.id === 'henrik') s.dialog(NPCS.henrik.name, 'Et græskar! Til mig? Sikke en dejlig, almindelig, ærlig landmand De er. Jeg vil sige det til alle.');
        else if (n.id === 'astrid') s.dialog(NPCS.astrid.name, 'Grævlinger. Store, larmende grævlinger. Det er dét, folk hører om natten. Det skal jeg nok få dem til at tro.');
        return;
      }
      const { name, line } = g.talk(n.id);
      s.dialog(name, line);
      return;
    }
    if (key === 'F') return;
    switch (t.kind) {
      case 'plot': {
        const i = plotIndexAt(t.cell!.tx, t.cell!.ty);
        const p = g.state.plots[i];
        if (g.isPlotLocked(i)) return;
        let err: string | null;
        let ok: Parameters<typeof sfx>[0] = 'click';
        if (!p.cropId) [err, ok] = [g.plant(i), 'plant'];
        else if (g.isRipe(i)) [err, ok] = [g.harvest(i), 'plant'];
        else if (!p.watered) err = g.water(i);
        else if (!p.fertilized && (g.inv.compost ?? 0) > 0) err = g.fertilize(i);
        else err = 'Marken er vandet – den vokser i nat';
        if (err) {
          s.toast(err);
          sfx('fail');
        } else sfx(ok);
        return;
      }
      case 'stall': {
        if (!g.sellable('stall').length) s.toast('Intet at sælge');
        else if (g.phase !== 'day') s.toast('Torvet er lukket');
        else g.sellAllTo('stall');
        return;
      }
      case 'sleep': {
        const err = g.sleep();
        if (err) s.toast(err);
        else {
          sfx('sleep');
          this.cameras.main.flash(600, 0, 0, 0);
        }
        return;
      }
      case 'hatch': {
        sfx('door');
        const R = balance.social.witnessTiles * TILE;
        const seen = this.npcs
          .filter((n) => (n.id === 'vagn' || n.id === 'ida') && n.sprite.visible)
          .filter((n) => Math.hypot(n.sprite.x - this.player.x, n.sprite.y - this.player.y) < R)
          .map((n) => n.id);
        g.witnessHatch(seen);
        this.cameras.main.fadeOut(250, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          this.scene.sleep();
          if (this.scene.isSleeping('Underworld')) this.scene.wake('Underworld');
          else this.scene.run('Underworld');
        });
        return;
      }
      case 'townhall': {
        const err = g.landPrice() === null ? 'Rådhuset har ikke mere jord at sælge' : g.buyLand();
        if (err) {
          s.toast(err);
          sfx('fail');
        } else sfx('coin');
        return;
      }
      case 'well':
        s.toast('Du kigger ned i brønden. Brønden kigger tilbage.');
        return;
      case 'closed':
        s.toast('Døren er lukket. Kom i åbningstiden.');
        return;
    }
  }

  // ---------- tegning ----------

  private drawPlots(): void {
    const g = this.sim;
    g.state.plots.forEach((p, i) => {
      if (!this.plotBase[i]) return;
      const locked = g.isPlotLocked(i);
      this.plotBase[i].setVisible(!locked).setFrame(!p.cropId ? 3 : p.watered ? 5 : 4);
      this.plotStake[i].setVisible(locked);
      this.plotFert[i].setVisible(!!p.fertilized);
      if (!p.cropId) {
        this.plotCrop[i].setVisible(false);
        return;
      }
      const def = CROPS[p.cropId];
      const stage = g.isRipe(i) ? 4 : Math.min(3, Math.floor((p.daysGrown / def.daysToGrow) * 4));
      this.plotCrop[i].setVisible(true).setFrame(stage + (p.cropId === 'pumpkin' ? 5 : 0));
    });
  }
}
