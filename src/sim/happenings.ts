import balance from '../data/balance.json';
import { season } from './farm';
import type { Game } from './game';
import { ITEMS } from './items';
import { clamp } from './suspicion';
import { MONSTERS, spawn } from './underworld';
import { addFriendship, friendship, perk } from './village';

/**
 * Hændelser: små overraskelser om morgenen, hvor spilleren vælger, hvad der skal ske.
 * Hver hændelse har en betingelse, en tekst og 2–4 valg. Valgene returnerer en tekst med udfaldet.
 */
export interface Choice {
  label: string;
  /** Kan ikke vælges (fx for lidt guld). */
  disabled?: boolean;
  run: () => string;
}

export interface Happening {
  id: string;
  title: string;
  weight: number;
  /** Højst én gang i hele spillet? */
  once?: boolean;
  when: (g: Game) => boolean;
  text: (g: Game) => string;
  choices: (g: Game) => Choice[];
}

const pay = (g: Game, gold: number) => g.state.gold >= gold;
const imps = (g: Game) => g.state.underworld.monsters.filter((m) => m.kind === 'imp');
const has = (g: Game, kind: string) => g.state.underworld.monsters.some((m) => m.kind === kind);

export const HAPPENINGS: Happening[] = [
  {
    id: 'merchant',
    title: 'En vandrende købmand',
    weight: 3,
    when: (g) => g.state.clock.day >= 4,
    text: () =>
      'En pukkelrygget købmand med en vogn fuld af kasser holder ind ved din låge. "Sjældne varer! Ingen spørgsmål!"',
    choices: (g) => [
      {
        label: 'Ældgammelt frø (220 guld)',
        disabled: !pay(g, 220),
        run: () => {
          g.state.gold -= 220;
          g.inv.moonseed = (g.inv.moonseed ?? 0) + 1;
          return 'Han rækker dig et frø, der lyser svagt. "Det gror året rundt. Fortæl ingen, hvor du fik det."';
        },
      },
      {
        label: 'Imp-våben (70 guld)',
        disabled: !pay(g, 70),
        run: () => {
          g.state.gold -= 70;
          g.inv.impweapon = (g.inv.impweapon ?? 0) + 1;
          return '"Til … øh … rotter," siger han og blinker.';
        },
      },
      {
        label: '3 krystaller (80 guld)',
        disabled: !pay(g, 80),
        run: () => {
          g.state.gold -= 80;
          g.inv.crystal = (g.inv.crystal ?? 0) + 3;
          return 'Tre klare krystaller, pakket ind i en gammel avis.';
        },
      },
      { label: 'Nej tak', run: () => 'Købmanden trækker på skuldrene og kører videre mod Solbakke.' },
    ],
  },
  {
    id: 'blight',
    title: 'Svampesyge!',
    weight: 2,
    when: (g) => Object.keys(g.state.underworld.mushrooms).length >= 6,
    text: () => 'En grå skimmel breder sig i svampekammeret. Myconiden ser bekymret ud – så vidt man kan se det på en svamp.',
    choices: (g) => [
      {
        label: 'Brug 2 krystaller som modgift',
        disabled: (g.inv.crystal ?? 0) < 2,
        run: () => {
          g.inv.crystal -= 2;
          return 'Krystalstøvet virker. Skimlen trækker sig tilbage, og svampene ånder lettet op.';
        },
      },
      {
        label: 'Lad den rase',
        run: () => {
          const uw = g.state.underworld;
          let lost = 0;
          for (const k of Object.keys(uw.mushrooms)) {
            if (g.rngChance(0.5)) {
              uw.mushrooms[Number(k)] = 0;
              delete uw.mutant[Number(k)];
              lost++;
            }
          }
          return `Skimlen tager ${lost} felter, før den brænder ud. De gror igen – langsomt.`;
        },
      },
    ],
  },
  {
    id: 'ida_lost',
    title: 'Lille Ida er faret vild',
    weight: 2,
    when: (g) => g.state.clock.day >= 6 && friendship(g, 'ida') >= 1,
    text: () =>
      'Midt om natten lyder en lille stemme fra kælderen: "Hallooo? Er der monstre her?" Lille Ida er kravlet ind gennem en udluftningsskakt.',
    choices: (g) => [
      {
        label: 'Før hende diskret ud igen',
        run: () => {
          addFriendship(g, 'ida', 1);
          g.addSuspicion(2, 'Lille Ida påstår, hun var i en "monsterhule"');
          return 'Du bærer hende ud med lukkede øjne og siger, det var en drøm. Hun tror kun halvt på dig.';
        },
      },
      {
        label: "Lad imps'ene skræmme hende hjem",
        run: () => {
          addFriendship(g, 'ida', -2);
          g.addSuspicion(8, 'Lille Ida løb skrigende hjem og fortalte om røde djævle');
          return 'Ida skriger og løber. Hele Solbakke hører om "de røde djævle i landmandens kælder".';
        },
      },
      {
        label: 'Vis hende monstrene (og bed hende tie)',
        run: () => {
          addFriendship(g, 'ida', 3);
          if (perk(g, 'ida', 6)) return 'Ida klapper i hænderne. "Jeg siger ingenting! Det er VORES hemmelighed!" Og det mener hun.';
          g.addSuspicion(5, 'Lille Ida kan ikke holde helt tæt om sine nye venner');
          return 'Ida er i den syvende himmel. Hun lover at tie … men hun er otte år.';
        },
      },
    ],
  },
  {
    id: 'hail',
    title: 'Haglvejr på vej',
    weight: 2,
    when: (g) => season(g.state.clock.day) !== 3 && g.state.plots.filter((p) => p.cropId).length >= 4,
    text: () => 'Himlen bliver grøngrå mod vest. Den gamle bonde på vejen siger: "Hagl. I nat. Store som duegæs."',
    choices: (g) => [
      {
        label: 'Dæk markerne til (25 guld)',
        disabled: !pay(g, 25),
        run: () => {
          g.state.gold -= 25;
          return 'Presenninger over det hele. Haglene trommer, men afgrøderne klarer sig.';
        },
      },
      {
        label: 'Håb på det bedste',
        run: () => {
          let lost = 0;
          for (const [i, p] of g.state.plots.entries()) {
            if (p.cropId && !g.inGreenhouse(i) && g.rngChance(0.35)) {
              Object.assign(p, { cropId: null, daysGrown: 0, watered: false, fertilized: false });
              lost++;
            }
          }
          return lost ? `Haglene smadrer ${lost} marker. Æv.` : 'Haglene drev forbi nord om byen. Held!';
        },
      },
    ],
  },
  {
    id: 'love',
    title: 'Kærlighed i kælderen',
    weight: 1,
    when: (g) => imps(g).length >= 2,
    text: (g) => {
      const [a, b] = imps(g);
      return `${a.name} og ${b.name} er blevet uadskillelige. De holder hale og har bygget en lille rede af svampe ved hjertet.`;
    },
    choices: (g) => [
      {
        label: 'Velsign dem',
        run: () => {
          for (const m of g.state.underworld.monsters) m.mood = Math.min(100, m.mood + 15);
          if (imps(g).length < balance.underworld.maxImps && g.rngChance(0.5)) {
            const baby = spawn(g.state.underworld, 'imp', g.rng);
            return `Hele kælderen fejrer det. Og et par uger efter kravler en lille ny imp ud af reden: ${baby.name}!`;
          }
          return 'Hele kælderen fejrer det med svampeøl. Humøret er i top.';
        },
      },
      {
        label: 'Ikke i arbejdstiden!',
        run: () => {
          for (const m of imps(g)) m.mood = Math.max(0, m.mood - 10);
          return 'De surmuler, men går tilbage til hakkerne.';
        },
      },
    ],
  },
  {
    id: 'bard',
    title: 'En bard på kroen',
    weight: 2,
    when: (g) => g.state.clock.day >= 5,
    text: () => 'En omrejsende bard har slået sig ned på Den Gyldne Gås. Han leder efter en god historie at synge om.',
    choices: (g) => [
      {
        label: 'Betal ham for en sang om din flotte gård (30 guld)',
        disabled: !pay(g, 30),
        run: () => {
          g.state.gold -= 30;
          g.state.reputation = clamp(g.state.reputation + 5);
          return '"Åh, landmand med de gyldne kartofler …" Hele kroen synger med. Omdømmet stiger.';
        },
      },
      {
        label: 'Ignorér ham',
        run: () => {
          if (g.state.suspicion.value > 35) {
            g.addSuspicion(5, 'Bardens nye vise handler om "lys under landmandens mark"');
            return 'Han finder selv en historie. Den handler om lys under din mark. Den er et hit.';
          }
          return 'Han synger om en ko i stedet. Ingen skade sket.';
        },
      },
    ],
  },
  {
    id: 'lost_hero',
    title: 'En eventyrer banker på',
    weight: 2,
    when: (g) => g.state.clock.day >= 5,
    text: () => 'En ung eventyrer med et alt for stort sværd banker på døren. "Undskyld, er det her vejen til Den Gyldne Gås?"',
    choices: (g) => [
      {
        label: 'Vis ham vejen til kroen',
        run: () => {
          g.state.reputation = clamp(g.state.reputation + 1);
          return 'Han takker høfligt og går. En flink landmand, vil han fortælle.';
        },
      },
      {
        label: 'Invitér ham ned i kælderen …',
        run: () => {
          g.inv.gear = (g.inv.gear ?? 0) + 1;
          g.state.gold += 40;
          g.addSuspicion(5, 'En ung eventyrer forsvandt på vej til kroen');
          g.state.stats.captured = (g.state.stats.captured ?? 0) + 1;
          g.state.raid.guild = (g.state.raid.guild ?? 0) + 1;
          return 'Han kom aldrig til kroen. Hans sværd og pung har fået et nyt hjem.';
        },
      },
      {
        label: 'Sælg ham et "skattekort" (20 guld)',
        run: () => {
          g.state.gold += 20;
          g.addSuspicion(1, 'En eventyrer leder efter en skat, en landmand solgte ham et kort til');
          return 'Han betaler glad og går mod møllen. Der er ingen skat. Der er en ged.';
        },
      },
    ],
  },
  {
    id: 'letter',
    title: 'Brev fra en fjern slægtning',
    weight: 2,
    once: true,
    when: (g) => g.state.clock.day >= 8,
    text: () =>
      '"Kære grandnevø. Din grandonkel skyldte mig penge. Jeg skylder ham noget andet. Vi kalder det lige." Vedlagt: 100 guld og en tegning af et hjerte.',
    choices: (g) => [
      {
        label: 'Tag imod pengene',
        run: () => {
          g.state.gold += 100;
          return 'Hvem var din grandonkel egentlig? Og hvorfor tegner alle i din familie hjerter?';
        },
      },
    ],
  },
  {
    id: 'wolves',
    title: 'Ulve ved byen',
    weight: 2,
    when: (g) => has(g, 'hellhound') || g.state.farm.coop,
    text: () => 'Ulve har taget tre høns fra Henriks gård i nat. Byen er urolig.',
    choices: (g) => {
      const out: Choice[] = [];
      if (has(g, 'hellhound'))
        out.push({
          label: 'Send helvedeshunden ud i nat',
          run: () => {
            if (g.rngChance(0.2)) {
              g.addSuspicion(6, 'Nogen så en hund med glødende øjne jage ulve');
              return 'Ulvene forsvinder – men en natlig vandrer så noget med glødende øjne.';
            }
            g.state.reputation = clamp(g.state.reputation + 4);
            return 'Næste morgen er ulvene væk. Ingen ved hvorfor. Henrik er lykkelig.';
          },
        });
      if (g.state.farm.coop && (g.inv.egg ?? 0) >= 6)
        out.push({
          label: 'Giv Henrik 6 æg som trøst',
          run: () => {
            g.inv.egg -= 6;
            addFriendship(g, 'henrik', 1);
            return 'Henrik er rørt. "De er en god nabo."';
          },
        });
      out.push({
        label: 'Det er ikke dit problem',
        run: () => {
          g.state.reputation = clamp(g.state.reputation - 2);
          return 'Ulvene tager to høns mere. Folk synes, du kunne have hjulpet.';
        },
      });
      return out;
    },
  },
  {
    id: 'audit',
    title: 'Skatterevision',
    weight: 2,
    when: (g) => g.state.gold > 700,
    text: (g) => `Rådhuset har hørt, at du har ${g.state.gold} guld. De vil have en "frivillig ekstraskat" på 10 %.`,
    choices: (g) => [
      {
        label: `Betal ${Math.round(g.state.gold * 0.1)} guld`,
        run: () => {
          g.state.gold -= Math.round(g.state.gold * 0.1);
          g.state.reputation = clamp(g.state.reputation + 2);
          return 'Henrik smiler bredt. "Det er borgere som Dem, der bygger byer."';
        },
      },
      {
        label: 'Gem guldet nede i kælderen',
        run: () => {
          if (g.rngChance(0.3)) {
            g.addSuspicion(8, 'Revisoren undrer sig over, hvor landmandens guld blev af');
            return 'Revisoren finder ingenting – og det er netop det, der er mistænkeligt.';
          }
          return 'Revisoren finder kun kartofler. Guldet ligger trygt ved hjertet.';
        },
      },
    ],
  },
  {
    id: 'heatwave',
    title: 'Hedebølge',
    weight: 2,
    when: (g) => season(g.state.clock.day) === 1 && g.state.plots.some((p) => p.cropId),
    text: () => 'Solen bager. Markerne tørster.',
    choices: (g) => [
      {
        label: 'Vand ekstra grundigt (2 timer)',
        run: () => {
          g.advance(120);
          return 'Du slæber spande hele formiddagen. Afgrøderne klarer sig.';
        },
      },
      {
        label: 'Lad være',
        run: () => {
          if (g.state.farm.sprinkler) return 'Vandingsanlægget klarer det. Godt købt.';
          for (const p of g.state.plots) if (p.cropId) p.daysGrown = Math.max(0, p.daysGrown - 1);
          return 'Afgrøderne visner lidt. De mister en dags vækst.';
        },
      },
    ],
  },
  {
    id: 'mushroom_fair',
    title: 'Svampemarked i nabobyen',
    weight: 1,
    when: (g) => (g.inv.mushroom ?? 0) >= 15,
    text: () => 'Der er svampemarked i Lundby. Ingen kender dig der.',
    choices: (g) => [
      {
        label: 'Send 10 svampe med en bud (ingen mistanke, 15 guld/stk)',
        run: () => {
          g.inv.mushroom -= 10;
          g.state.gold += 150;
          g.state.stats.earned += 150;
          return 'Buddet kommer hjem med 150 guld og en lugt af svampe.';
        },
      },
      { label: 'Ikke i dag', run: () => 'Svampene bliver hjemme.' },
    ],
  },
];

/** Ved daggry: måske sker der noget. Returnerer hændelsen, der skal vises. */
export function pickHappening(g: Game): Happening | null {
  const s = g.state;
  if (s.clock.day < 3 || !g.rngChance(0.45)) return null;
  const seen = s.happeningsSeen ?? {};
  const pool = HAPPENINGS.filter((h) => h.when(g) && !(h.once && seen[h.id]) && s.lastHappening !== h.id);
  if (!pool.length) return null;
  let r = g.rngNext() * pool.reduce((a, h) => a + h.weight, 0);
  for (const h of pool) {
    r -= h.weight;
    if (r <= 0) return h;
  }
  return pool[pool.length - 1];
}

export const HAPPENING_BY_ID = Object.fromEntries(HAPPENINGS.map((h) => [h.id, h]));

/** Bruges kun i tekster, så monstrenes navne kan slås op. */
export const monsterName = (kind: string) => MONSTERS[kind]?.name ?? kind;
export const itemName = (id: string) => ITEMS[id]?.name ?? id;
