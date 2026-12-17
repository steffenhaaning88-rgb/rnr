import Phaser from 'phaser';
import { isMuted, setMusic, sfx, toggleMute } from '../audio';
import { formatTime, Phase } from '../sim/clock';
import { CROPS } from '../sim/items';
import { season, seasonName } from '../sim/farm';
import { currentGoal } from '../sim/goals';
import { partyDescription } from '../sim/raids';
import { MONSTERS } from '../sim/underworld';
import { getSession, MenuOption, Session, SPEEDS } from './shared';

const W = 960, H = 540;
const FONT = { fontFamily: 'monospace', fontSize: '16px', color: '#f3ead7' };
const PHASE_NAME: Record<Phase, string> = { day: 'Dag', dusk: 'Skumring', night: 'Nat' };
const TASK_NAME: Record<string, string> = {
  dig: 'graver', harvest: 'høster', tend: 'passer svampe', eat: 'spiser', wander: 'slentrer', craft: 'destillerer',
  fight: 'KÆMPER', bind: 'binder en helt',
};
const SHORT: Record<string, string> = {
  potato: 'Kartofler', pumpkin: 'Græskar', mushroom: 'Svampe', sleepcap: 'Søvnsvampe', crystal: 'Krystaller',
  compost: 'Kompost', elixir_1: 'Eliksir(S)', elixir_2: 'Eliksir(G)', elixir_3: 'Eliksir(O)', gear: 'Heltevåben',
};

/** Mørke ud fra klokken: 0 = fuldt dagslys. */
function darknessAt(minute: number): number {
  const h = minute / 60;
  if (h >= 6 && h < 17) return 0;
  if (h >= 17 && h < 18) return (h - 17) * 0.12;
  if (h >= 18 && h < 20) return 0.12 + ((h - 18) / 2) * 0.43;
  if (h >= 20 || h < 5) return 0.55;
  return 0.55 * (6 - h); // 05–06: daggry
}

/**
 * UI-laget ligger over verden og zoomes ikke.
 * Det driver også tiden, så uret går, uanset om man er på overfladen eller i underverdenen.
 */
export class UIScene extends Phaser.Scene {
  private session!: Session;
  private carry = 0;
  private hudBg!: Phaser.GameObjects.Rectangle;
  private goalBg!: Phaser.GameObjects.Rectangle;
  private goalText!: Phaser.GameObjects.Text;
  private raidWarn!: Phaser.GameObjects.Text;
  private dark!: Phaser.GameObjects.Rectangle;
  private hud!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Graphics;
  private suspLabel!: Phaser.GameObjects.Text;
  private reasons!: Phaser.GameObjects.Text;
  private reasonsBg!: Phaser.GameObjects.Rectangle;
  private hint!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;
  private monsterBg!: Phaser.GameObjects.Rectangle;
  private monsterList!: Phaser.GameObjects.Text;
  private dialog!: Phaser.GameObjects.Container;
  private dialogName!: Phaser.GameObjects.Text;
  private dialogText!: Phaser.GameObjects.Text;
  private dialogBox!: Phaser.GameObjects.Rectangle;
  private dialogMore!: Phaser.GameObjects.Text;
  private toastList: Phaser.GameObjects.Text[] = [];
  private lightPool: Phaser.GameObjects.Image[] = [];
  private helpBox!: Phaser.GameObjects.Container;
  private rain: Phaser.GameObjects.Rectangle[] = [];
  private touchButtons: Array<{ c: Phaser.GameObjects.Arc; t: Phaser.GameObjects.Text; onlyUnder: boolean }> = [];
  private closeDialog: () => void = () => {};
  private menuBox!: Phaser.GameObjects.Container;
  private menuItems: Phaser.GameObjects.Text[] = [];
  private menuOptions: MenuOption[] = [];
  private menuSel = 0;
  private dialogQueue: Array<[string, string]> = [];
  private gameOver!: Phaser.GameObjects.Container;

  constructor() {
    super('UI');
  }

  create(): void {
    this.session = getSession(this);
    const s = this.session;

    this.dark = this.add.rectangle(0, 0, W, H, 0x10142e, 0).setOrigin(0);
    for (let i = 0; i < 120; i++) {
      this.lightPool.push(this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
    }

    this.hudBg = this.add.rectangle(12, 12, 400, 58, 0x000000, 0.45).setOrigin(0);
    this.hud = this.add.text(24, 20, '', { ...FONT, wordWrap: { width: 380 } });
    this.raidWarn = this.add
      .text(12, 80, '', { ...FONT, fontSize: '13px', color: '#ffd0c0', backgroundColor: '#5a1414dd', padding: { x: 10, y: 4 } })
      .setOrigin(0, 0);

    this.add.rectangle(W - 352, 12, 340, 58, 0x000000, 0.45).setOrigin(0);
    this.suspLabel = this.add.text(W - 340, 18, '', { ...FONT, fontSize: '14px' });
    this.bar = this.add.graphics();

    this.goalBg = this.add.rectangle(W - 352, 76, 340, 40, 0x1d2a14, 0.75).setOrigin(0);
    this.goalText = this.add.text(W - 342, 82, '', { ...FONT, fontSize: '12px', color: '#d8f0b0', wordWrap: { width: 320 }, lineSpacing: 2 });
    this.reasonsBg = this.add.rectangle(W - 352, 76, 340, 150, 0x000000, 0.6).setOrigin(0).setVisible(false);
    this.reasons = this.add.text(W - 340, 84, '', { ...FONT, fontSize: '13px', wordWrap: { width: 316 } }).setVisible(false);

    this.monsterBg = this.add.rectangle(12, 100, 360, 40, 0x000000, 0.45).setOrigin(0).setVisible(false);
    this.monsterList = this.add.text(22, 108, '', { ...FONT, fontSize: '12px', lineSpacing: 2 }).setVisible(false);

    this.hint = this.add
      .text(W / 2, H - 70, '', { ...FONT, backgroundColor: '#000000aa', padding: { x: 10, y: 5 } })
      .setOrigin(0.5);
    this.help = this.add.text(W / 2, H - 16, '', { ...FONT, fontSize: '12px', color: '#cdbfa3' }).setOrigin(0.5);

    const box = this.add.rectangle(0, 0, 760, 130, 0x1d1612, 0.94).setOrigin(0).setStrokeStyle(3, 0xc9a87a);
    this.dialogBox = box;
    this.dialogName = this.add.text(20, 12, '', { ...FONT, fontSize: '17px', color: '#e8c66a' });
    this.dialogText = this.add.text(20, 40, '', { ...FONT, wordWrap: { width: 720 }, lineSpacing: 4 });
    this.dialogMore = this.add.text(740, 108, 'E ▸', { ...FONT, fontSize: '13px', color: '#cdbfa3' }).setOrigin(1, 0.5);
    this.dialog = this.add.container(100, H - 190, [box, this.dialogName, this.dialogText, this.dialogMore]).setVisible(false);

    const kb = this.input.keyboard!;
    kb.on('keydown-TAB', () => {
      const v = !this.reasons.visible;
      this.reasons.setVisible(v);
      this.reasonsBg.setVisible(v);
    });
    kb.on('keydown-P', () => (s.paused = !s.paused));
    kb.on('keydown-ONE', () => !this.menuBox.visible && (s.speed = 0));
    kb.on('keydown-TWO', () => !this.menuBox.visible && (s.speed = 1));
    kb.on('keydown-THREE', () => !this.menuBox.visible && (s.speed = 2));
    kb.on('keydown-H', () => this.helpBox.setVisible(!this.helpBox.visible));
    kb.on('keydown-N', () => this.toast(toggleMute() ? 'Lyd slået fra' : 'Lyd slået til', false));
    kb.on('keydown-ENTER', () => {
      if (this.gameOver.visible) {
        localStorage.removeItem('rnr-save-v1');
        location.reload();
      }
    });
    this.setupMenu();
    const close = () => {
      if (this.menuBox.visible) return;
      if (!this.dialog.visible) return;
      this.dialog.setVisible(false);
      const next = this.dialogQueue.shift();
      if (next) {
        this.time.delayedCall(80, () => s.dialog(next[0], next[1]));
        return;
      }
      // Vent et øjeblik, så samme tastetryk ikke starter en ny handling.
      this.time.delayedCall(50, () => (s.dialogOpen = false));
    };
    this.closeDialog = close;
    kb.on('keydown-E', close);
    kb.on('keydown-SPACE', close);
    kb.on('keydown-ESC', close);

    s.events.on('toast', (t: string, bad: boolean) => this.toast(t, bad));
    s.events.on('dialog', (name: string, line: string) => {
      if (this.dialog.visible) {
        this.dialogQueue.push([name, line]);
        return;
      }
      sfx('talk');
      this.dialogName.setText(name);
      this.dialogText.setText(line);
      // Boksen vokser med teksten og står altid over hjælpelinjen.
      const h = Math.max(130, this.dialogText.height + 80);
      this.dialogBox.setSize(760, h);
      this.dialogMore.setY(h - 22);
      this.dialog.setY(H - 60 - h);
      this.dialog.setVisible(true);
    });
    const ev = s.sim.events;
    ev.on('suspicion', ({ amount, reason }) => {
      if (amount >= 0.5) this.toast(`+${amount.toFixed(1)} mistanke: ${reason}`, true);
    });
    ev.on('threshold', ({ threshold }) => this.toast(`⚠ Mistanken har passeret ${threshold}!`, true));
    ev.on('log', ({ text }) => this.toast(text, false));
    ev.on('newDay', ({ day }) => this.toast(`Dag ${day} begynder · spillet er gemt`, false));
    ev.on('raidReport', ({ lines }) => s.dialog('Rapport fra kælderen', lines.join('\n')));
    ev.on('notice', ({ title, text }) => s.dialog(title, text));
    ev.on('gameOver', () => this.showGameOver());
    ev.on('log', ({ text }) => {
      if (/^(Solgte|Lønningsdag)/.test(text)) sfx('coin');
      else if (text.includes('Eventyrere er kommet')) sfx('alarm');
      else if (/spore/i.test(text)) sfx('spore');
      else if (text.includes('bevidstløs')) sfx('thump');
    });
    ev.on('threshold', () => sfx('fail'));
    ev.on('goal', ({ text, reward }) => {
      sfx('coin');
      this.toast(`✔ Mål klaret: ${text}${reward ? ` (+${reward} guld)` : ''}`, false);
    });

    this.setupTouch();

    // Regn
    for (let i = 0; i < 90; i++) {
      this.rain.push(
        this.add
          .rectangle(Math.random() * W, Math.random() * H, 1.5, 9, 0xaac8ff, 0.5)
          .setAngle(12)
          .setVisible(false)
          .setDepth(-1),
      );
    }

    // Hjælp (H)
    const hb = this.add.rectangle(0, 0, 760, 450, 0x1d1612, 0.96).setOrigin(0).setStrokeStyle(3, 0xc9a87a);
    const ht = this.add.text(
      24,
      18,
      [
        'HJÆLP  (H lukker)',
        '',
        'OVERALT   WASD/pile: gå · E/mellemrum: handling · Tab: hvorfor mistanke?',
        '          P: pause · 1/2/3: tidshastighed · N: lyd til/fra',
        '',
        'GÅRDEN    E på marker: plant → vand → (gød) → høst · Q: skift frø (efter årstid)',
        '          Rådhuset: jord, donation, hønsehus, bistade · Opslagstavlen: bestillinger',
        '          Dammen: fisk · Den gamle mølle: falske spor · Torben: våben og vanding',
        '          E ved en person: snak, gaver (de har hver deres smag), særlige muligheder',
        '          Pas på: Lille Ida (dag) og Kaptajn Vagn (nat, ved mistanke 25+) ser dig ved lemmen',
        '',
        'KÆLDEREN  G: grav · K: svampekammer · B: destillerkolbe · J: fangecelle · M: fugt',
        '          Fælder: T spore-mine · V slyngplante · U honninggulv · F faldlem · X: fjern',
        '          E ved hjertet: imps, dvale, velgørenhed, flyt hjertet',
        '          E ved et monster: ros det (bedre humør = hurtigere arbejde, bedre eliksirer)',
        '          Uden værktøj: klik et monster op og klik det ned et andet sted (den onde hånd)',
        '',
        'MISTANKE  25: dyrere frø · 50: inspektion · 75: paladiner · 100: tabt',
        '          Grav om natten. Sælg eksotiske varer med måde. Snak med folk.',
      ].join('\n'),
      { ...FONT, fontSize: '14px', lineSpacing: 5 },
    );
    this.helpBox = this.add.container(120, 50, [hb, ht]).setVisible(false).setDepth(9000);

    // Spil slut-skærm
    const veil = this.add.rectangle(0, 0, W, H, 0x1a0606, 0.88).setOrigin(0);
    const t1 = this.add.text(W / 2, 110, 'Fakler og høtyve', { ...FONT, fontSize: '44px', color: '#ff9a7a' }).setOrigin(0.5);
    const t2 = this.add
      .text(W / 2, 165, '', { ...FONT, fontSize: '16px', align: 'center', wordWrap: { width: 700 }, lineSpacing: 6 })
      .setOrigin(0.5, 0);
    const t3 = this.add.text(W / 2, 430, 'Tryk Enter for at starte forfra', { ...FONT, fontSize: '16px', color: '#e8c66a' }).setOrigin(0.5);
    this.gameOver = this.add.container(0, 0, [veil, t1, t2, t3]).setVisible(false).setDepth(10000);
    this.gameOver.setData('text', t2);
    if (s.sim.state.gameOver) this.showGameOver();

    if (this.registry.get('freshGame') && !s.sim.state.flags?.intro) {
      s.sim.state.flags = { ...(s.sim.state.flags ?? {}), intro: true };
      s.dialog(
        'Et brev fra notaren',
        'Kære arving. Deres afdøde grandonkel har efterladt Dem en gård ved Solbakke. Den er lidt forfalden. ' +
          'Der er også en kælder. Vi anbefaler, at De ikke går derned. God fornøjelse.',
      );
      s.dialog(
        'Sådan spiller du',
        'Om dagen: dyrk kartofler (E på markerne), sælg i boden på torvet og snak med folk – det holder mistanken nede.\n' +
          'Lemmen ved huset fører ned i kælderen. Hvad du gør dernede, er din sag. Bare ingen opdager det.\n' +
          'Når mistanken (øverst til højre) når 100, kommer landsbyen med fakler og høtyve.',
      );
    }
  }

  /** Valgmenu: piletaster/W/S + E eller tal 1–9, mus og touch. Esc lukker. */
  private setupMenu(): void {
    const s = this.session;
    const bg = this.add.rectangle(0, 0, 680, 100, 0x1d1612, 0.96).setOrigin(0).setStrokeStyle(3, 0xc9a87a);
    const title = this.add.text(20, 14, '', { ...FONT, fontSize: '17px', color: '#e8c66a' });
    const body = this.add.text(20, 42, '', { ...FONT, fontSize: '14px', wordWrap: { width: 640 }, color: '#cdbfa3' });
    this.menuBox = this.add.container(140, 60, [bg, title, body]).setVisible(false).setDepth(9500);
    const render = () => {
      this.menuItems.forEach((t, i) => {
        const o = this.menuOptions[i];
        if (!o) return;
        t.setColor(o.disabled ? '#6f665a' : i === this.menuSel ? '#e8c66a' : '#f3ead7');
        t.setText(`${i === this.menuSel ? '▸' : ' '} ${i + 1}. ${o.label}`);
      });
    };
    const close = () => {
      this.menuBox.setVisible(false);
      this.time.delayedCall(60, () => {
        if (!this.menuBox.visible && !this.dialog.visible) s.dialogOpen = false;
      });
    };
    const choose = (i: number) => {
      const o = this.menuOptions[i];
      if (!o || o.disabled) {
        sfx('fail');
        return;
      }
      sfx('click');
      close();
      // Kør efter lukning, så handlingen kan åbne en ny menu eller dialog.
      this.time.delayedCall(70, () => o.run?.());
    };
    s.events.on('menu', (t: string, text: string, options: MenuOption[]) => {
      this.menuItems.forEach((x) => x.destroy());
      this.menuOptions = options;
      this.menuSel = Math.max(0, options.findIndex((o) => !o.disabled));
      title.setText(t);
      body.setText(text);
      let y = 42 + (text ? body.height + 10 : 0);
      this.menuItems = options.map((o, i) => {
        const item = this.add
          .text(24, y + i * 26, '', { ...FONT, fontSize: '15px', wordWrap: { width: 640 } })
          .setInteractive({ useHandCursor: true });
        item.on('pointerover', () => {
          this.menuSel = i;
          render();
        });
        item.on('pointerdown', () => choose(i));
        return item;
      });
      this.menuBox.add(this.menuItems);
      y += options.length * 26 + 30;
      bg.setSize(680, y);
      const esc = this.add.text(660, y - 22, 'Esc: luk', { ...FONT, fontSize: '11px', color: '#8a7f6a' }).setOrigin(1, 0);
      this.menuItems.push(esc);
      this.menuBox.add(esc);
      this.menuBox.setY(Math.max(40, (H - y) / 2 - 30));
      render();
      this.menuBox.setVisible(true);
      sfx('talk');
    });
    const kb = this.input.keyboard!;
    const move = (d: number) => {
      if (!this.menuBox.visible || !this.menuOptions.length) return;
      for (let k = 0; k < this.menuOptions.length; k++) {
        this.menuSel = (this.menuSel + d + this.menuOptions.length) % this.menuOptions.length;
        if (!this.menuOptions[this.menuSel].disabled) break;
      }
      render();
    };
    kb.on('keydown-UP', () => move(-1));
    kb.on('keydown-W', () => move(-1));
    kb.on('keydown-DOWN', () => move(1));
    kb.on('keydown-S', () => move(1));
    const pick = () => this.menuBox.visible && choose(this.menuSel);
    kb.on('keydown-E', pick);
    kb.on('keydown-SPACE', pick);
    kb.on('keydown-ENTER', pick);
    kb.on('keydown-ESC', () => this.menuBox.visible && close());
    kb.on('keydown', (ev: KeyboardEvent) => {
      if (!this.menuBox.visible) return;
      const n = Number(ev.key);
      if (n >= 1 && n <= 9) choose(n - 1);
    });
  }

  /** Touch-styring: joystick til venstre, knapper til højre. Vises kun på touchskærme (eller med ?touch). */
  private setupTouch(): void {
    const s = this.session;
    const touch =
      this.sys.game.device.input.touch && window.matchMedia?.('(pointer: coarse)').matches ||
      new URLSearchParams(location.search).has('touch');
    if (!touch) return;
    this.input.addPointer(2);
    const jx = 110, jy = H - 120, jr = 64;
    const base = this.add.circle(jx, jy, jr, 0x000000, 0.35).setStrokeStyle(3, 0xf3ead7, 0.4).setDepth(8000);
    const knob = this.add.circle(jx, jy, 26, 0xf3ead7, 0.45).setDepth(8001);
    void base;
    let stickId: number | null = null;
    s.touchZones.push({ x: jx, y: jy, r: jr + 30 });

    const button = (x: number, y: number, r: number, label: string, key: string, onlyUnder = false) => {
      const c = this.add.circle(x, y, r, 0x1d1612, 0.7).setStrokeStyle(3, 0xc9a87a, 0.8).setDepth(8000).setInteractive();
      const t = this.add.text(x, y, label, { ...FONT, fontSize: '15px', align: 'center' }).setOrigin(0.5).setDepth(8001);
      c.on('pointerdown', () => {
        c.setFillStyle(0xc9a87a, 0.7);
        if (this.menuBox.visible) {
          if (key === 'E') this.input.keyboard!.emit('keydown-E');
        } else if (this.dialog.visible) this.closeDialog();
        else s.events.emit('vkey', key);
      });
      c.on('pointerup', () => c.setFillStyle(0x1d1612, 0.7));
      c.on('pointerout', () => c.setFillStyle(0x1d1612, 0.7));
      s.touchZones.push({ x, y, r });
      this.touchButtons.push({ c, t, onlyUnder });
    };
    button(W - 80, H - 130, 42, 'E', 'E');
    button(W - 170, H - 82, 30, 'F', 'F');
    button(W - 170, H - 170, 30, 'Q\nfrø', 'Q');
    button(W - 80, H - 230, 34, 'Værk-\ntøj', 'TOOL', true);
    button(W - 170, H - 250, 28, 'Fugt', 'M', true);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (Math.hypot(p.x - jx, p.y - jy) < jr + 30 && stickId === null) stickId = p.id;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id !== stickId) return;
      const dx = p.x - jx, dy = p.y - jy;
      const len = Math.min(jr, Math.hypot(dx, dy));
      const a = Math.atan2(dy, dx);
      knob.setPosition(jx + Math.cos(a) * len, jy + Math.sin(a) * len);
      s.touchDir = { x: (Math.cos(a) * len) / jr, y: (Math.sin(a) * len) / jr };
    });
    const release = (p: Phaser.Input.Pointer) => {
      if (p.id !== stickId) return;
      stickId = null;
      knob.setPosition(jx, jy);
      s.touchDir = { x: 0, y: 0 };
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    // Tryk på dialogboksen lukker den.
    this.dialog.setSize(760, 130).setInteractive(new Phaser.Geom.Rectangle(0, 0, 760, 200), Phaser.Geom.Rectangle.Contains);
    this.dialog.on('pointerdown', () => this.closeDialog());
  }

  private showGameOver(): void {
    const st = this.session.sim.state;
    (this.gameOver.getData('text') as Phaser.GameObjects.Text).setText(
      `Dag ${st.clock.day}. Mistanken nåede 100.\n\nLandsbyen Solbakke stod en morgen samlet ved din låge – med fakler, høtyve og ` +
        `Kaptajn Vagn forrest. Lemmen blev fundet. Hjertet blev fundet. Imps'ene flygtede ud i skoven.\n\n` +
        `Du tjente ${st.stats.earned} guld, før det hele brændte.`,
    );
    this.gameOver.setVisible(true);
    this.session.paused = true;
  }

  private toast(text: string, bad: boolean): void {
    // Samme besked igen? Tæl op i stedet for at stable dem.
    const same = this.toastList.find((t) => t.getData('base') === text);
    if (same) {
      const n = (same.getData('count') as number) + 1;
      same.setData('count', n).setText(`${text}  ×${n}`).setAlpha(1);
      this.tweens.killTweensOf(same);
      this.fadeToast(same);
      return;
    }
    // Højst 4 beskeder ad gangen; den ældste forsvinder først.
    if (this.toastList.length >= 4) {
      const old = this.toastList.shift()!;
      this.tweens.killTweensOf(old);
      old.destroy();
    }
    const t = this.add
      .text(W / 2, 0, text, {
        ...FONT,
        fontSize: '15px',
        color: bad ? '#ffb199' : '#f3ead7',
        backgroundColor: '#000000bb',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5);
    t.setData('base', text).setData('count', 1);
    this.toastList.push(t);
    this.layoutToasts();
    this.fadeToast(t);
  }

  private fadeToast(t: Phaser.GameObjects.Text): void {
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 2600,
      duration: 800,
      onComplete: () => {
        this.toastList = this.toastList.filter((x) => x !== t);
        t.destroy();
        this.layoutToasts();
      },
    });
  }

  private layoutToasts(): void {
    this.toastList.forEach((t, i) => t.setY(150 + i * 32));
  }

  update(_t: number, dtMs: number): void {
    const s = this.session;
    const g = s.sim;
    if (!s.paused && !s.dialogOpen) {
      this.carry += (dtMs / 1000) * SPEEDS[s.speed];
      const whole = Math.floor(this.carry);
      if (whole > 0) {
        this.carry -= whole;
        g.advance(whole);
      }
    }
    const st = g.state;
    const under = s.location === 'underworld';
    setMusic(st.gameOver ? 'off' : st.raid.active ? 'raid' : under ? 'cellar' : g.phase === 'day' ? 'day' : 'night');

    const raining = !under && st.weather === 'rain';
    this.dark.setFillStyle(under ? 0x05040a : 0x10142e, under ? 0.62 : Math.min(0.6, darknessAt(st.clock.minute) + (raining ? 0.12 : 0)));
    const snow = season(st.clock.day) === 3;
    for (const r of this.rain) {
      r.setVisible(raining);
      if (!raining) continue;
      if (snow) {
        r.setSize(3, 3).setFillStyle(0xffffff, 0.8).setAngle(0);
        r.y += (dtMs / 1000) * 60;
        r.x += Math.sin((r.y + r.width * 50) / 30) * 0.6;
      } else {
        r.setSize(1.5, 9).setFillStyle(0xaac8ff, 0.5).setAngle(12);
        r.y += (dtMs / 1000) * 520;
        r.x -= (dtMs / 1000) * 110;
      }
      if (r.y > H) {
        r.y = -10;
        r.x = Math.random() * (W + 100);
      }
    }
    this.lightPool.forEach((img, i) => {
      const l = s.lights[i];
      if (!l) {
        img.setVisible(false);
        return;
      }
      img.setVisible(true).setPosition(l.x, l.y).setDisplaySize(l.r * 2, l.r * 2).setTint(l.color).setAlpha(l.a);
    });

    const speed = (s.paused ? ' (PAUSE)' : SPEEDS[s.speed] > 10 ? ` ×${SPEEDS[s.speed] / 10}` : '') + (isMuted() ? ' [lyd fra]' : '');
    const goods = Object.entries(st.inventory)
      .filter(([k, n]) => n > 0 && SHORT[k])
      .map(([k, n]) => `${SHORT[k]} ${n}`)
      .join('  ');
    this.hud.setText(
      `${formatTime(st.clock)} · ${seasonName(st.clock.day)} · ${PHASE_NAME[g.phase]}${st.weather === 'rain' ? (season(st.clock.day) === 3 ? ' · Sne' : ' · Regn') : ''}${under ? ' · Kælderen' : ''}${speed}\n` +
        `Guld ${st.gold} (skat om ${7 - (st.clock.day % 7)} d: ${g.taxDue()})  Omdømme ${Math.floor(st.reputation)}\nFrø: ${CROPS[st.seed_choice].name}  ${goods}`,
    );
    this.hudBg.setSize(400, this.hud.height + 16);

    const pend = st.raid.pending;
    if (st.raid.active) this.raidWarn.setText('⚔ ANGREB! Eventyrere i kælderen').setVisible(true);
    else if (pend?.known) {
      const when = pend.day === st.clock.day ? 'I NAT kl. 23' : pend.day === st.clock.day + 1 ? 'i morgen nat kl. 23' : `nat til dag ${pend.day + 1}`;
      this.raidWarn.setText(`⚔ Rygte: ${partyDescription(pend.party)} kommer ${when}`).setVisible(true);
    } else this.raidWarn.setVisible(false);
    this.raidWarn.setY(this.hudBg.y + this.hudBg.height + 6);
    const belowHud = this.raidWarn.visible ? this.raidWarn.y + this.raidWarn.height + 6 : this.hudBg.y + this.hudBg.height + 6;

    const v = st.suspicion.value;
    this.suspLabel.setText(`Mistanke ${v.toFixed(0)}/100   (Tab: hvorfor?)`);
    const x = W - 340, y = 44, w = 316, h = 14;
    this.bar.clear();
    this.bar.fillStyle(0x000000, 0.6).fillRect(x, y, w, h);
    this.bar.fillStyle(v >= 50 ? 0xc0392b : v >= 25 ? 0xd98a2b : 0x8fae4a, 1).fillRect(x, y, (w * v) / 100, h);
    this.bar.lineStyle(2, 0xf3ead7, 0.6);
    for (const t of [25, 50, 75]) this.bar.lineBetween(x + (w * t) / 100, y - 2, x + (w * t) / 100, y + h + 2);

    if (this.reasons.visible) {
      const last = st.suspicion.history.slice(-7).reverse();
      this.reasons.setText(
        last.length
          ? last.map((c) => `Dag ${c.day}: ${c.amount > 0 ? '+' : ''}${c.amount}  ${c.reason}`).join('\n')
          : 'Ingen mistanke endnu. Bliv ved med det.',
      );
    }

    // Monsterlisten vises i kælderen.
    this.monsterBg.setVisible(under);
    this.monsterList.setVisible(under);
    if (under) {
      const lines = st.underworld.monsters.map((m) => {
        const what = m.striking
          ? 'STREJKER'
          : m.task?.stage === 'return'
            ? 'bærer svamp hjem'
            : m.task
              ? TASK_NAME[m.task.type]
              : 'venter';
        const hungry = m.hunger >= 90 ? ' (SULTER)' : m.hunger >= 60 ? ' (sulten)' : '';
        const ko = m.ko ? 'BEVIDSTLØS' : what;
        return `${m.name} (${MONSTERS[m.kind].name}) · ${ko} · sult ${m.hunger}${hungry} · humør ${m.mood}`;
      });
      this.monsterList.setText(lines.join('\n'));
      this.monsterBg.setPosition(12, belowHud).setSize(460, this.monsterList.height + 16);
      this.monsterList.setPosition(22, this.monsterBg.y + 8);
    }

    const goal = currentGoal(st);
    const showGoal = !!goal && !this.reasons.visible;
    this.goalBg.setVisible(showGoal);
    this.goalText.setVisible(showGoal);
    if (goal) {
      this.goalText.setText(`Mål: ${goal.text}\n${goal.hint}`);
      this.goalBg.setSize(340, this.goalText.height + 12);
    }

    for (const b of this.touchButtons) {
      const show = !b.onlyUnder || under;
      b.c.setVisible(show);
      b.t.setVisible(show);
    }

    this.hint.setText(s.hint).setVisible(!!s.hint);
    this.help.setText(s.help);
  }
}
