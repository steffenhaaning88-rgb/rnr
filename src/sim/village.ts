import balance from '../data/balance.json';
import { ITEMS } from './items';
import type { Game } from './game';
import { NPCS } from './game';
import { clamp } from './suspicion';

/**
 * Landsbyen: venskab i niveauer, gaver med præferencer, belønninger (perks)
 * og de mange måder at få mistanken ned på igen.
 */

export type Reaction = 'loved' | 'liked' | 'neutral' | 'disliked';

export function friendship(g: Game, npcId: string): number {
  return g.state.npcs[npcId]?.friendship ?? 0;
}

/** Har spilleren nået et bestemt venskabsniveau (hjerter) med en NPC? */
export function perk(g: Game, npcId: string, level: number): boolean {
  return friendship(g, npcId) >= level;
}

export function addFriendship(g: Game, npcId: string, amount: number): void {
  const n = g.state.npcs[npcId];
  if (!n) return;
  const before = Math.floor(n.friendship);
  n.friendship = Math.max(0, Math.min(10, n.friendship + amount));
  const after = Math.floor(n.friendship);
  const perks = NPCS[npcId].perks ?? {};
  for (let lvl = before + 1; lvl <= after; lvl++) {
    if (perks[String(lvl)]) {
      g.events.emit('notice', {
        title: `Venskab med ${NPCS[npcId].name}: ${lvl} hjerter`,
        text: `Ny fordel: ${perks[String(lvl)]}.`,
      });
    }
  }
}

export function reaction(npcId: string, itemId: string): Reaction {
  const d = NPCS[npcId];
  if (d.loves?.includes(itemId)) return 'loved';
  if (d.likes?.includes(itemId)) return 'liked';
  if (d.dislikes?.includes(itemId)) return 'disliked';
  return 'neutral';
}

const REACTION_LINE: Record<Reaction, string[]> = {
  loved: ['Åh! Det er jo lige præcis det, jeg elsker!', 'Til mig? Det er det bedste, jeg har fået længe!'],
  liked: ['Tak, det var en sød tanke.', 'Hvor flinkt. Det kan jeg godt bruge.'],
  neutral: ['Øh … tak. Tror jeg.', 'Det var da … noget.'],
  disliked: ['Hvad skal jeg dog med DET?', 'Æv. Det kan jeg ikke fordrage.'],
};

/** Hvad har spilleren, som kan gives som gave? */
export function giftable(g: Game): string[] {
  return Object.keys(g.inv).filter((k) => (g.inv[k] ?? 0) > 0 && ITEMS[k] && k !== 'key' && k !== 'impweapon');
}

/** Giv en gave. Én gave om dagen pr. person. */
export function giveGift(g: Game, npcId: string, itemId: string): { ok: boolean; line: string } {
  const n = g.state.npcs[npcId];
  const day = g.state.clock.day;
  if (!n) return { ok: false, line: '' };
  if (n.lastGiftDay === day) return { ok: false, line: 'Du har allerede givet en gave i dag.' };
  if ((g.inv[itemId] ?? 0) < 1) return { ok: false, line: 'Den har du ikke.' };
  g.inv[itemId] -= 1;
  n.lastGiftDay = day;
  const r = reaction(npcId, itemId);
  const F = balance.friendship;
  addFriendship(g, npcId, F[r]);
  const festival = day % balance.festival.everyDays === 0;
  if (r === 'loved' || r === 'liked') {
    g.state.reputation = clamp(g.state.reputation + (r === 'loved' ? 2 : 1) + (festival && npcId === 'henrik' ? balance.festival.pumpkinBonus : 0));
  }
  // Byens autoriteter, der får en yndlingsgave, glemmer lidt af snakken.
  if (r === 'loved' && (npcId === 'henrik' || npcId === 'vagn')) {
    g.addSuspicion(F.lovedSuspicion, `${NPCS[npcId].name} fik en gave og taler pænt om dig`);
  }
  // At give Kaptajn Vagn beviser er en dårlig idé.
  if (npcId === 'vagn' && ['gear', 'elixir_1', 'elixir_2', 'elixir_3', 'sleepcap'].includes(itemId)) {
    g.addSuspicion(6, 'Du gav Kaptajn Vagn noget meget mistænkeligt');
  }
  const lines = REACTION_LINE[r];
  return { ok: true, line: `"${lines[day % lines.length]}"  (${ITEMS[itemId].name})` };
}

// ---------- Måder at sænke mistanken ----------

export function donationCost(g: Game): number {
  const D = balance.donation;
  return Math.round(D.base + D.perSuspicion * g.state.suspicion.value);
}

/** Donér guld til byen. */
export function donate(g: Game): string | null {
  if (g.state.suspicion.value <= 0) return 'Byen mistænker dig ikke – spar pengene';
  const cost = donationCost(g);
  if (g.state.gold < cost) return `En donation koster ${cost} guld lige nu`;
  g.state.gold -= cost;
  g.addSuspicion(balance.donation.amount, 'En gavmild donation til byens nye skole');
  g.state.reputation = clamp(g.state.reputation + 2);
  return null;
}

function cooldownLeft(g: Game, key: string, days: number): number {
  const last = g.state.cooldowns?.[key];
  if (last === undefined) return 0;
  return Math.max(0, last + days - g.state.clock.day);
}

function setCooldown(g: Game, key: string): void {
  g.state.cooldowns = { ...(g.state.cooldowns ?? {}), [key]: g.state.clock.day };
}

/** Bestik Kaptajn Vagn (kræver 6 hjerter). */
export function bribeVagn(g: Game): string | null {
  const B = balance.bribe;
  if (!perk(g, 'vagn', 6)) return 'Kaptajn Vagn kender dig ikke godt nok til at tage imod penge';
  const left = cooldownLeft(g, 'bribe', B.cooldownDays);
  if (left) return `Vagn vil ikke se dig igen før om ${left} dage`;
  if (g.state.gold < B.cost) return `Det koster ${B.cost} guld`;
  g.state.gold -= B.cost;
  setCooldown(g, 'bribe');
  g.addSuspicion(B.suspicion, 'Kaptajn Vagn har "glemt" et par rapporter');
  return null;
}

/** Læg falske spor ved den gamle mølle (kræver et heltevåben). */
export function plantEvidence(g: Game): string | null {
  const M = balance.mill;
  const left = cooldownLeft(g, 'mill', M.cooldownDays);
  if (left) return `Det ser for mistænkeligt ud igen så hurtigt – vent ${left} dage`;
  if ((g.inv.gear ?? 0) < 1) return 'Du skal bruge et heltevåben som "bevis"';
  g.inv.gear -= 1;
  setCooldown(g, 'mill');
  g.addSuspicion(M.suspicion, 'Et blodigt sværd ved den gamle mølle – byen tror, det er røverne derude');
  return null;
}

export function charityCooldown(g: Game): number {
  return cooldownLeft(g, 'charity', balance.charity.cooldownDays);
}

/** Bed monstrene om hemmeligt at reparere byens bro i nat (udføres kl. 03). */
export function planCharity(g: Game): string | null {
  const left = charityCooldown(g);
  if (left) return `Monstrene er stadig ømme i armene – vent ${left} dage`;
  const imps = g.state.underworld.monsters.filter((m) => m.kind === 'imp' && !m.striking && !m.ko).length;
  if (imps < 2) return 'Der skal mindst 2 arbejdsvillige imps til';
  // Næste kl. 03. Dagtælleren skifter kl. 06, så mellem 03 og 06 er det først i morgen.
  const m = g.state.clock.minute;
  g.state.charityNight = m >= 3 * 60 && m < 6 * 60 ? g.state.clock.day + 1 : g.state.clock.day;
  setCooldown(g, 'charity');
  return null;
}

/** Kaldes hver time: er det tid til den hemmelige velgørenhed? */
export function runCharity(g: Game): void {
  const s = g.state;
  if (s.charityNight === undefined || s.charityNight === null || s.charityNight !== s.clock.day) return;
  if (Math.floor(s.clock.minute / 60) !== balance.charity.hour) return;
  s.charityNight = null;
  const C = balance.charity;
  const vagnWatching = g.isNpcOut('vagn') && !perk(g, 'vagn', 3);
  if (vagnWatching && g.rngChance(C.seenChance)) {
    g.addSuspicion(C.seenSuspicion, 'Kaptajn Vagn så små røde væsner reparere broen i nat');
    g.events.emit('notice', {
      title: 'Hemmelig velgørenhed',
      text: 'Broen blev repareret – men Kaptajn Vagn så noget småt og rødt pile væk i mørket. Han skriver det ned.',
    });
    return;
  }
  g.addSuspicion(C.suspicion, 'Nogen har repareret byens bro i nat – byen taler om "husnisser"');
  s.reputation = clamp(s.reputation + C.reputation);
  g.events.emit('notice', {
    title: 'Hemmelig velgørenhed',
    text: 'Om morgenen er byens gamle bro som ny. Ingen ved, hvem der gjorde det. Lille Ida siger "husnisser". Folk smiler.',
  });
}

/** Gå i dvale: kælderen holder fri i et par dage, og mistanken falder hurtigere. */
export function goDormant(g: Game): string | null {
  const uw = g.state.underworld;
  if (uw.dormantUntil && uw.dormantUntil > g.state.clock.day) return 'Kælderen er allerede i dvale';
  uw.dormantUntil = g.state.clock.day + balance.dormant.days;
  return null;
}

export function isDormant(g: Game): boolean {
  const u = g.state.underworld.dormantUntil;
  return !!u && u > g.state.clock.day;
}

// ---------- Opslagstavlen: bestillinger fra landsbyboerne ----------

export interface Order {
  id: number;
  npc: string;
  item: string;
  qty: number;
  reward: number;
  dueDay: number;
}

const ORDER_GOODS = ['potato', 'clover', 'pumpkin', 'pepper', 'beet', 'egg', 'honey', 'fish_small', 'fish_big'];

/** Ved daggry: nye bestillinger og udløb af gamle. */
export function updateOrders(g: Game, inSeason: (item: string) => boolean): void {
  const s = g.state;
  s.orders ??= [];
  const day = s.clock.day;
  for (const o of s.orders.filter((x) => x.dueDay < day)) {
    addFriendship(g, o.npc, -0.5);
    g.events.emit('log', { text: `${NPCS[o.npc].name} er skuffet – bestillingen på ${ITEMS[o.item].name.toLowerCase()} nåede ikke frem` });
  }
  s.orders = s.orders.filter((x) => x.dueDay >= day);
  if (s.orders.length >= 3 || day % 2 !== 0) return;
  const npcs = Object.keys(NPCS);
  const npc = npcs[Math.floor(g.rngNext() * npcs.length)];
  const wanted = [...(NPCS[npc].loves ?? []), ...(NPCS[npc].likes ?? [])].filter(
    (i) => ORDER_GOODS.includes(i) && inSeason(i),
  );
  const pool = wanted.length ? wanted : ['potato'];
  const item = pool[Math.floor(g.rngNext() * pool.length)];
  const qty = 2 + Math.floor(g.rngNext() * (item === 'pumpkin' || item === 'fish_big' ? 2 : 5));
  const reward = Math.round(qty * ITEMS[item].price * 1.6 + 20);
  s.nextOrderId = (s.nextOrderId ?? 0) + 1;
  s.orders.push({ id: s.nextOrderId, npc, item, qty, reward, dueDay: day + 4 });
  g.events.emit('log', { text: `Ny bestilling på opslagstavlen fra ${NPCS[npc].name}` });
}

export function deliverOrder(g: Game, id: number): string | null {
  const s = g.state;
  const o = s.orders?.find((x) => x.id === id);
  if (!o) return 'Bestillingen findes ikke længere';
  if ((g.inv[o.item] ?? 0) < o.qty) return `Du mangler ${o.qty - (g.inv[o.item] ?? 0)} ${ITEMS[o.item].name.toLowerCase()}`;
  g.inv[o.item] -= o.qty;
  g.state.gold += o.reward;
  g.state.stats.earned += o.reward;
  g.state.stats.orders = (g.state.stats.orders ?? 0) + 1;
  addFriendship(g, o.npc, 1);
  s.reputation = clamp(s.reputation + 2);
  s.orders = (s.orders ?? []).filter((x) => x.id !== id);
  g.events.emit('log', { text: `Bestilling leveret til ${NPCS[o.npc].name}: +${o.reward} guld` });
  return null;
}

export function heartsText(g: Game, npcId: string): string {
  const f = friendship(g, npcId);
  const full = Math.floor(f);
  const perks = NPCS[npcId].perks ?? {};
  const next = Object.keys(perks).map(Number).sort((a, b) => a - b).find((l) => l > full);
  return `${'♥'.repeat(full)}${'♡'.repeat(10 - full)}  ${f.toFixed(1)}/10` + (next ? `\nVed ${next} hjerter: ${perks[String(next)]}` : '');
}
