import { MONSTERS } from '../sim/underworld';
import { contribute, PROJECTS } from '../sim/town';
import balance from '../data/balance.json';
import { sfx } from '../audio';
import { buyFarmThing, FarmThing, farmThingCost, sprinklerCost } from '../sim/farm';
import { ITEMS, NPCS } from '../sim/game';
import { Buyer } from '../sim/items';
import {
  bribeVagn, charityCooldown, deliverOrder, donate, donationCost, giftable, giveGift, goDormant, heartsText, isDormant,
  perk, plantEvidence, planCharity,
} from '../sim/village';
import { MenuOption, Session } from './shared';

/**
 * Menuer til samtaler, handel og byens tjenester. Samlet her, så scenerne kun skal sige "åbn menuen".
 */

const ok = (s: Session, err: string | null, success?: () => void) => {
  if (err) {
    s.toast(err, true);
    sfx('fail');
  } else {
    sfx('coin');
    success?.();
  }
};

/** Sælg varer til en køber: vælg vare, derefter mængde. */
export function sellMenu(s: Session, buyer: Buyer, title: string): void {
  const g = s.sim;
  const goods = Object.values(ITEMS).filter((i) => i.buyer === buyer && (g.inv[i.id] ?? 0) > 0);
  if (!goods.length) {
    s.toast('Du har intet, de vil købe');
    return;
  }
  s.menu(
    title,
    goods.map((i) => ({
      label: `${i.name} ×${g.inv[i.id]}  (${g.price(i.id)} guld/stk${i.suspicion ? ', mistænkelig' : ''})`,
      run: () => quantityMenu(s, buyer, title, i.id),
    })),
    g.phase !== 'day' ? 'Der er lukket nu – kom igen i dagtimerne.' : 'Hvad vil du sælge?',
  );
}

function quantityMenu(s: Session, buyer: Buyer, title: string, id: string): void {
  const g = s.sim;
  const have = g.inv[id] ?? 0;
  const keep = ITEMS[id].keep ?? 0;
  const options: MenuOption[] = [
    { label: `Sælg alle ${have} (${have * g.price(id)} guld)`, run: () => ok(s, g.sellN(id, have), () => sellMenu(s, buyer, title)) },
  ];
  if (keep && have > keep)
    options.push({ label: `Sælg ${have - keep}, behold ${keep}`, run: () => ok(s, g.sellN(id, have - keep), () => sellMenu(s, buyer, title)) });
  if (have > 2) options.push({ label: `Sælg halvdelen (${Math.floor(have / 2)})`, run: () => ok(s, g.sellN(id, Math.floor(have / 2)), () => sellMenu(s, buyer, title)) });
  if (have > 1) options.push({ label: 'Sælg 1', run: () => ok(s, g.sellN(id, 1), () => sellMenu(s, buyer, title)) });
  options.push({ label: 'Tilbage', run: () => sellMenu(s, buyer, title) });
  s.menu(`${title}: ${ITEMS[id].name}`, options);
}

function giftMenu(s: Session, npcId: string): void {
  const g = s.sim;
  const items = giftable(g);
  if (!items.length) {
    s.toast('Du har intet at give');
    return;
  }
  const d = NPCS[npcId];
  s.menu(
    `Gave til ${d.name}`,
    items.map((id) => ({
      label: `${ITEMS[id].name} (${g.inv[id]})`,
      run: () => {
        const r = giveGift(g, npcId, id);
        if (!r.ok) s.toast(r.line, true);
        else s.dialog(d.name, r.line);
      },
    })),
    'Alle har deres egen smag. Find ud af, hvad de elsker – og hvad de hader.',
  );
}

/** Snak, gave og personens særlige muligheder. */
export function npcMenu(s: Session, npcId: string): void {
  const g = s.sim;
  const d = NPCS[npcId];
  const S = balance.social;
  const options: MenuOption[] = [
    {
      label: 'Snak',
      run: () => {
        const { name, line } = g.talk(npcId);
        s.dialog(name, line);
      },
    },
    { label: 'Giv en gave', run: () => giftMenu(s, npcId) },
  ];
  if (npcId === 'freja') options.push({ label: 'Sælg varer', run: () => sellMenu(s, 'freja', 'Apoteket') });
  if (npcId === 'torben') {
    options.push({ label: 'Sælg varer', run: () => sellMenu(s, 'torben', 'Smedjen') });
    const wc = perk(g, 'torben', 6) ? 60 : balance.farm.impWeaponCost;
    options.push({
      label: `Køb et imp-våben (${wc} guld)`,
      run: () =>
        ok(s, g.state.gold < wc ? `Det koster ${wc} guld` : null, () => {
          g.state.gold -= wc;
          g.inv.impweapon = (g.inv.impweapon ?? 0) + 1;
          s.toast('Et lille, skarpt spyd. Det næste imp uden våben tager det på sig.');
        }),
    });
    if (!g.state.farm.sprinkler)
      options.push({
        label: `Byg et vandingsanlæg (${sprinklerCost(g)} guld)`,
        run: () => ok(s, buyFarmThing(g, 'sprinkler'), () => s.dialog(d.name, 'Rør, ventiler og en pumpe ved dammen. Nu vander markerne sig selv hver morgen.')),
      });
  }
  if (npcId === 'astrid')
    options.push({
      label: `Køb et falsk rygte (${g.rumorCost()} guld, mistanke ${S.rumorSuspicion})`,
      run: () => ok(s, g.buyRumor(), () => s.dialog(d.name, 'Grævlinger. Store, larmende grævlinger. Det er dét, folk hører om natten.')),
    });
  if (npcId === 'ida')
    options.push({
      label: `Giv hende slik, så hun løber hjem (${S.candyCost} guld)`,
      run: () => ok(s, g.giveCandy(), () => s.dialog(d.name, 'SLIK! Tak! Jeg løber hjem og spiser det hele, før mor ser det!')),
    });
  if (npcId === 'vagn' && perk(g, 'vagn', 6))
    options.push({
      label: `Stik ham en konvolut (${balance.bribe.cost} guld, mistanke ${balance.bribe.suspicion})`,
      run: () => ok(s, bribeVagn(g), () => s.dialog(d.name, '"Hvilken konvolut? Jeg ser ingen konvolut." Han putter den i lommen.')),
    });
  if (npcId === 'henrik')
    options.push({
      label: 'Spørg hvordan byen har det',
      run: () => {
        const v = g.state.suspicion.value;
        const mood =
          v < 15 ? 'Alle er glade. Kartoflerne er gode, og nætterne er stille.' :
          v < 35 ? 'Folk snakker lidt. Om lyde. Om lys. Sikkert ingenting.' :
          v < 60 ? 'Der er uro. Kaptajn Vagn har fået flere folk. Måske skulle De gøre noget godt for byen?' :
          'Ærligt talt? Folk taler om fakler. Og høtyve. Gør noget – donér, hjælp til, vær synlig.';
        s.dialog(d.name, `${mood}\n\n(Gode måder at få snakken ned: donation på rådhuset, gaver, falske rygter hos Astrid, ` +
          'hemmelig velgørenhed og dvale i kælderen, falske spor ved den gamle mølle.)');
      },
    });
  s.menu(d.name, options, heartsText(g, npcId));
}

/** Rådhuset: jord, donationer og byggeri på gården. */
export function townhallMenu(s: Session): void {
  const g = s.sim;
  const L = balance.land;
  const h = g.state.clock.minute / 60;
  const open = h >= L.openFrom && h < L.openTo;
  const price = g.landPrice();
  const options: MenuOption[] = [
    {
      label: price ? `Køb 4 marker mere (${price} guld)` : 'Der er ikke mere jord til salg',
      disabled: !open || !price,
      run: () => ok(s, g.buyLand()),
    },
    {
      label: `Donér til byens skole (${donationCost(g)} guld, mistanke ${balance.donation.amount})`,
      disabled: !open,
      run: () => ok(s, donate(g), () => s.dialog('Rådhuset', '"Hvor gavmildt! Det skal stå i avisen." Folk taler pænt om dig.')),
    },
    { label: 'Byggeri på gården (hønsehus, bistade, drivhus …)', disabled: !open, run: () => farmBuildMenu(s) },
    { label: 'Byens byggeprojekter', disabled: !open, run: () => projectsMenu(s) },
  ];
  s.menu('Rådhuset', options, open ? `Skat på næste skattedag: ${g.taxDue()} guld.` : `Rådhuset har åbent kl. ${L.openFrom}–${L.openTo}.`);
}

const FARM_THINGS: Array<{ id: FarmThing; name: string; what: string }> = [
  { id: 'coop', name: 'Hønsehus', what: `${balance.farm.hens} æg om dagen` },
  { id: 'hive', name: 'Bistade', what: 'honning, hvis der gror kløver' },
  { id: 'greenhouse', name: 'Drivhus', what: 'de 4 første marker gror hele året og tåler hagl' },
  { id: 'barn', name: 'Lade', what: '2 kompost hver morgen af afgrøderester' },
  { id: 'hiddenHatch', name: 'Skjult kælderindgang', what: 'ingen kan se dig gå ned i kælderen' },
];

function farmBuildMenu(s: Session): void {
  const g = s.sim;
  s.menu(
    'Byggeri på gården',
    FARM_THINGS.map((t) => ({
      label: g.state.farm[t.id] ? `${t.name}: bygget ✔` : `${t.name} (${farmThingCost(g, t.id)} guld) – ${t.what}`,
      disabled: !!g.state.farm[t.id],
      run: () => ok(s, buyFarmThing(g, t.id)),
    })),
    'Tømrer Jens tager imod bestillinger.',
  );
}

function projectsMenu(s: Session): void {
  const g = s.sim;
  const built = g.state.town?.built ?? [];
  s.menu(
    'Byens byggeprojekter',
    PROJECTS.map((p) => {
      const have = g.state.town?.funds[p.id] ?? 0;
      if (built.includes(p.id)) return { label: `${p.name}: færdig ✔`, disabled: true };
      const pay = Math.min(100, p.cost - have);
      return {
        label: `${p.name} – ${Math.floor(have)}/${p.cost} · giv ${pay} guld`,
        run: () => ok(s, contribute(g, p.id, pay), () => s.toast(`Tak for bidraget til ${p.name.toLowerCase()}!`)),
      };
    }),
    PROJECTS.map((p) => `${p.name}: ${p.effect}`).join('\n') + '\n\nNår du har givet det første bidrag, sparer byen selv lidt op hver dag.',
  );
}

/** Opslagstavlen: bestillinger fra landsbyboerne. */
export function boardMenu(s: Session): void {
  const g = s.sim;
  const orders = g.state.orders ?? [];
  if (!orders.length) {
    s.dialog('Opslagstavlen', 'Ingen bestillinger lige nu. Kig forbi igen om et par dage.');
    return;
  }
  s.menu(
    'Opslagstavlen',
    orders.map((o) => {
      const have = g.inv[o.item] ?? 0;
      return {
        label: `${NPCS[o.npc].name}: ${o.qty} ${ITEMS[o.item].name.toLowerCase()} – ${o.reward} guld (har ${have}, senest dag ${o.dueDay})`,
        disabled: have < o.qty,
        run: () => ok(s, deliverOrder(g, o.id)),
      };
    }),
    'Lever en bestilling for guld, venskab og omdømme.',
  );
}

export function millMenu(s: Session): void {
  const g = s.sim;
  s.menu(
    'Den gamle mølle',
    [
      {
        label: `Læg falske spor: et heltevåben i ruinen (mistanke ${balance.mill.suspicion})`,
        disabled: (g.inv.gear ?? 0) < 1,
        run: () => ok(s, plantEvidence(g), () => s.dialog('Den gamle mølle', 'Du lægger sværdet i et hjørne og strør lidt "blod" (roesaft) omkring. Røvere, helt sikkert.')),
      },
    ],
    'En forfalden mølle, hvor ingen kommer. Perfekt til at lede byens mistanke et andet sted hen.' +
      ((g.inv.gear ?? 0) < 1 ? '\n(Du skal have et heltevåben.)' : ''),
  );
}

/** Hjertet i kælderen: imps, dvale, velgørenhed og flytning. */
export function heartMenu(s: Session, startMove: () => void): void {
  const g = s.sim;
  const imps = g.allMonsters().filter((m) => m.kind === 'imp').length;
  const up = g.upgradeCost();
  const options: MenuOption[] = [
    { label: `Lok en ny imp op (${g.impCost()} guld · ${imps}/${g.maxImps()})`, run: () => ok(s, g.recruitImp()) },
    {
      label: up === null ? 'Hjertet er fuldt udvokset' : `Fodr hjertet: niveau ${g.heartLevel() + 1} (${up} guld)`,
      disabled: up === null,
      run: () => ok(s, g.upgradeHeart()),
    },
  ];
  const bud = g.sporeBudStatus();
  options.push({ label: bud.text, disabled: !bud.ok, run: () => ok(s, g.buySporeBud()) });
  if (g.allFloors().length > 1) options.push({ label: 'Kald et monster hertil fra en anden etage', run: () => summonMenu(s) });
  if (g.floor > 0) {
    s.menu('Hjertesplinten', options, 'En splint af hjertet, der banker svagt. Her spiser monstrene på denne etage.');
    return;
  }
  options.push(
    {
      label: isDormant(g)
        ? `Kælderen er i dvale til dag ${g.state.underworld.dormantUntil}`
        : `Gå i dvale i ${balance.dormant.days} dage (intet arbejde, mistanken falder hurtigere)`,
      disabled: isDormant(g),
      run: () => ok(s, goDormant(g), () => s.dialog('Dvale', "Imps'ene ruller sig sammen ved hjertet. Ingen gravning, ingen røg. Byen falder til ro.")),
    },
    {
      label: charityCooldown(g)
        ? `Hemmelig velgørenhed (om ${charityCooldown(g)} dage)`
        : `Hemmelig velgørenhed i nat: reparér byens bro (mistanke ${balance.charity.suspicion})`,
      disabled: charityCooldown(g) > 0 || g.state.charityNight !== null && g.state.charityNight !== undefined,
      run: () => ok(s, planCharity(g), () => s.toast('I nat kl. 03 lister imps\'ene ud og reparerer broen')),
    },
    { label: `Flyt hjertet (${balance.underworld.moveHeartCost} guld)`, run: startMove },
  );
  s.menu(`Dungeon-hjertet (niveau ${g.heartLevel()})`, options, 'Hjertet banker roligt. Hvad skal der ske?');
}

const FLOOR_SHORT = ['kælderen', 'Glødehulerne', 'Krystalgrotterne'];

function summonMenu(s: Session): void {
  const g = s.sim;
  const here = g.uw;
  const options: MenuOption[] = [];
  g.allFloors().forEach((f, i) => {
    if (f === here) return;
    for (const m of f.monsters)
      options.push({
        label: `${m.name} (${MONSTERS[m.kind].name}) – ${FLOOR_SHORT[i]}`,
        disabled: m.ko,
        run: () => ok(s, g.summon(m.uid)),
      });
  });
  if (!options.length) {
    s.toast('Der er ingen monstre på de andre etager');
    return;
  }
  s.menu('Kald et monster', options.slice(0, 9), 'Hvem skal komme herhen?');
}

/** Ur-porten: spillets endelige valg. */
export function gateMenu(s: Session): void {
  const g = s.sim;
  const st = g.gateStatus();
  if (st === 'sealed') {
    s.dialog('Ur-porten', 'En port af sort sten, ældre end alt andet hernede. I midten et hjerteformet segl, og over det tre streger: III.\n\nDen sover endnu. (Den vågner i år 3.)');
    return;
  }
  if (st === 'pending') {
    s.dialog('Ur-porten', 'Porten brummer utålmodigt. Korstoget er på vej – stop Broder Malthe!');
    return;
  }
  if (st === 'cooldown') {
    s.dialog('Ur-porten', `Porten er lukket efter det mislykkede korstog. Prøv igen dag ${g.state.stats.finaleRetry}.`);
    return;
  }
  if (st === 'done') {
    s.dialog('Ur-porten', 'Porten er stille. Din historie er fortalt.');
    return;
  }
  const req = g.finaleRequirements();
  s.menu(
    'Ur-porten',
    [
      {
        label: req.shadow.ok ? 'Åbn porten og tag magten (Skyggernes Herre)' : `Skyggernes Herre: ${req.shadow.why}`,
        disabled: !req.shadow.ok,
        run: () => ok(s, g.chooseFinale('shadow')),
      },
      {
        label: req.bridge.ok ? 'Forsegl porten og vis byen sandheden (Brobyggeren)' : `Brobyggeren: ${req.bridge.why}`,
        disabled: !req.bridge.ok,
        run: () => ok(s, g.chooseFinale('bridge')),
      },
      { label: 'Send monstrene hjem og lev stille (Det stille liv)', run: () => ok(s, g.chooseFinale('quiet')) },
      { label: 'Ikke endnu' },
    ],
    'Porten er vågen. Violet lys pulserer i takt med dit hjerte – og med det røde hjerte i kælderen. Det er tid til at vælge.',
  );
}

/** Fangecellen: løsepenge eller løsladelse. */
export function jailMenu(s: Session, cell: number): void {
  const g = s.sim;
  const p = g.prisonerAt(cell);
  if (!p) {
    s.toast('Cellen er tom. Overmandede helte havner her i stedet for at "forsvinde".');
    return;
  }
  const J = balance.jail;
  s.menu(
    `Fangen ${p.name}`,
    [
      {
        label: `Kræv løsepenge (${J.ransomMin}–${J.ransomMax} guld, mistanke +${J.ransomSuspicion})`,
        run: () => ok(s, g.ransom(cell)),
      },
      {
        label: `Sæt ham ud i skoven med bind for øjnene (mistanke +${J.releaseSuspicion})`,
        run: () => ok(s, g.releasePrisoner(cell), () => s.toast(`${p.name} vågner i skoven og tror, det hele var en drøm`)),
      },
      { label: 'Lad ham sidde lidt endnu (mistanke +1 hver dag)' },
    ],
    `Fanget dag ${p.sinceDay}. "Lad mig gå! Min familie er rig!" – siger de alle sammen.`,
  );
}
