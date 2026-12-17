import type { Game } from './game';
import { clamp } from './suspicion';
import { addFriendship, friendship } from './village';

/**
 * Byen udvikler sig: fælles byggeprojekter, som spilleren (og byen) betaler til,
 * og personlige historier, der låses op, når man bliver gode venner med folk.
 */
export interface ProjectDef {
  id: string;
  name: string;
  cost: number;
  /** Hvad byen selv lægger i kassen hver dag. */
  townPerDay: number;
  effect: string;
  done: string;
}

export const PROJECTS: ProjectDef[] = [
  {
    id: 'bridge',
    name: 'Den nye stenbro',
    cost: 500,
    townPerDay: 8,
    effect: 'Markedsdag hver lørdag: boden og Freja betaler 25 % mere.',
    done: 'Stenbroen over åen står færdig! Folk fra Lundby kommer nu over hver lørdag – det er markedsdag.',
  },
  {
    id: 'school',
    name: 'Solbakke Skole',
    cost: 700,
    townPerDay: 10,
    effect: 'Omdømmet stiger lidt hver dag. Lille Ida går i skole på hverdage (færre nysgerrige øjne).',
    done: 'Skoleklokken ringer for første gang. Lille Ida vinker stolt med sin nye tavle.',
  },
  {
    id: 'inn',
    name: 'Værelser på kroen',
    cost: 600,
    townPerDay: 6,
    effect: 'Du får 15 guld om dagen som medejer – men flere eventyrere overnatter i byen.',
    done: 'Den Gyldne Gås har fået seks nye værelser. Astrid hænger en lille messingplade op med dit navn.',
  },
];

export const PROJECT_BY_ID = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));

export interface TownState {
  /** Indbetalt til hvert projekt. */
  funds: Record<string, number>;
  built: string[];
}

export const freshTown = (): TownState => ({ funds: {}, built: [] });

export const hasProject = (g: Game, id: string) => (g.state.town?.built ?? []).includes(id);

/** Betal til et projekt. Hver 100 guld giver omdømme og lidt goodwill. */
export function contribute(g: Game, id: string, amount: number): string | null {
  const s = g.state;
  s.town ??= freshTown();
  const p = PROJECT_BY_ID[id];
  if (!p || s.town.built.includes(id)) return 'Det projekt er færdigt';
  const left = p.cost - (s.town.funds[id] ?? 0);
  const pay = Math.min(amount, left);
  if (s.gold < pay) return `Du har ikke ${pay} guld`;
  s.gold -= pay;
  s.town.funds[id] = (s.town.funds[id] ?? 0) + pay;
  s.reputation = clamp(s.reputation + pay / 50);
  g.addSuspicion(-pay / 100, 'Folk taler om din gavmildhed over for byen');
  if (s.town.funds[id] >= p.cost) finish(g, id);
  return null;
}

function finish(g: Game, id: string): void {
  const s = g.state;
  s.town!.built.push(id);
  const p = PROJECT_BY_ID[id];
  addFriendship(g, 'henrik', 1);
  g.events.emit('notice', { title: `${p.name} er færdig`, text: `${p.done}\n\n(${p.effect})` });
}

/** Ved daggry: byen sparer selv lidt op, og de færdige projekter virker. */
export function townMorning(g: Game): void {
  const s = g.state;
  s.town ??= freshTown();
  // Byen lægger selv lidt i kassen til projekter, som spilleren har startet.
  for (const p of PROJECTS) {
    const f = s.town.funds[p.id];
    if (!f || s.town.built.includes(p.id)) continue;
    s.town.funds[p.id] = f + p.townPerDay;
    if (s.town.funds[p.id] >= p.cost) finish(g, p.id);
  }
  if (hasProject(g, 'school')) s.reputation = clamp(s.reputation + 0.5);
  if (hasProject(g, 'inn')) {
    s.gold += 15;
    s.stats.earned += 15;
  }
}

/** Lørdag er markedsdag, når broen er bygget. */
export function isMarketDay(g: Game): boolean {
  return hasProject(g, 'bridge') && g.state.clock.day % 7 === 6;
}

// ---------- personlige historier ----------

interface Story {
  title: string;
  text: string;
  reward?: (g: Game) => string;
}

export const STORIES: Record<string, Record<number, Story>> = {
  henrik: {
    3: {
      title: 'Henriks hemmelighed',
      text: '"Ved De hvad, jeg drømte om som dreng? At blive sømand. I stedet arvede jeg et rådhus og et overskæg." Han ser trist ud et øjeblik. "Men byen har brug for mig. Tror jeg."',
    },
    6: {
      title: 'Den gamle sag',
      text: '"Deres grandonkel … han hjalp byen engang, da kornet slog fejl. Ingen vidste hvordan. Pludselig stod der sække med svampe på torvet." Henrik blinker. "Jeg spurgte aldrig."',
      reward: (g) => {
        g.addSuspicion(-5, 'Henrik taler godt om din familie');
        return 'Mistanken falder.';
      },
    },
    9: {
      title: 'Borgmesterens tillid',
      text: '"Hvis nogen nogensinde stiller spørgsmål om Deres gård, så har jeg personligt inspiceret den. Grundigt. Det er min officielle holdning." Han rækker dig en nøgle til rådhusets arkiv.',
      reward: (g) => {
        g.state.reputation = clamp(g.state.reputation + 5);
        return 'Omdømmet stiger.';
      },
    },
  },
  astrid: {
    3: {
      title: 'Astrids regnskab',
      text: '"Kroen går dårligt om vinteren. Ingen rejsende." Hun tørrer det samme glas for tiende gang. "Men De kommer jo forbi. Det tæller."',
    },
    6: {
      title: 'Bag disken',
      text: '"Jeg var eventyrer engang, ved De nok. Indtil jeg mødte en drage, der var flinkere end min gruppe." Hun griner. "Jeg holder øje med dem, der kommer til byen. For Deres skyld."',
    },
    9: {
      title: 'Kroens kælder',
      text: '"Min kro har også en kælder. Med en tunnel. Den går … et sted hen." Hun skubber en støvet flaske over disken. "Gammelt ildbryg. Til Deres venner dernede."',
      reward: (g) => {
        g.inv.firebrew = (g.inv.firebrew ?? 0) + 1;
        return 'Du får en flaske ildbryg.';
      },
    },
  },
  freja: {
    3: {
      title: 'Frejas urter',
      text: '"De fleste folk kommer kun for at købe noget mod vorter." Hun sukker. "Ingen vil høre om, hvad en søvnsvamp kan gøre for en, der har mareridt."',
    },
    6: {
      title: 'Heksens datter',
      text: '"Min mor blev jaget ud af byen for at være heks. Hun var bare klog." Freja ser dig lige i øjnene. "Jeg ved godt, hvad De dyrker. Og jeg siger ingenting."',
      reward: (g) => {
        g.addSuspicion(-4, 'Freja forsikrer folk om, at dine svampe er "medicinske"');
        return 'Mistanken falder.';
      },
    },
    9: {
      title: 'Opskriften',
      text: '"Her. Min mors gamle opskrift." Et gulnet stykke papir med en tegning af en glødende peber. "Den virker kun med noget, der er vokset tæt på … meget varme."',
      reward: (g) => {
        g.inv.emberpepper = (g.inv.emberpepper ?? 0) + 3;
        return 'Du får 3 glødepeber.';
      },
    },
  },
  torben: {
    3: {
      title: 'Torbens hammer',
      text: '"Denne hammer var min fars. Og hans fars." Han svinger den lidt. "Den har aldrig smedet et sværd til en helt. Kun plove. Det er jeg stolt af."',
    },
    6: {
      title: 'En usædvanlig bestilling',
      text: '"Nogen bestilte tolv bittesmå spyd hos mig sidste år. Betalte i krystaller." Han kniber øjnene sammen. "Det var vel ikke Dem? … Nej. Glem det."',
    },
    9: {
      title: 'Mesterstykket',
      text: '"Til Dem. Gratis." Et lille, perfekt afbalanceret våben – præcis i en imps størrelse. "Jeg spørger ikke. De betaler altid til tiden."',
      reward: (g) => {
        g.inv.impweapon = (g.inv.impweapon ?? 0) + 2;
        return 'Du får 2 imp-våben.';
      },
    },
  },
  ida: {
    3: {
      title: 'Idas skattekort',
      text: 'Ida viser dig et kort, hun har tegnet over Solbakke. Din gård har et stort rødt hjerte tegnet midt på. "Det er der, hvor det banker om natten," hvisker hun.',
    },
    6: {
      title: 'Hemmeligheden',
      text: '"Jeg har en hemmelighed," siger Ida alvorligt. "Jeg er ikke bange for mørket mere. For jeg ved, at der bor nogen dernede, som passer på os."',
    },
    9: {
      title: 'Den lille vagt',
      text: 'Ida har lavet et skilt med blyant: "INGEN ADGANG – FARLIGE KARTOFLER". Det hænger nu på din kælderlem. Ingen voksne tør gå tæt på.',
      reward: (g) => {
        g.addSuspicion(-6, 'Idas skilt skræmmer de nysgerrige væk');
        return 'Mistanken falder.';
      },
    },
  },
  vagn: {
    3: {
      title: 'Vagns natterunde',
      text: '"Ved De, hvorfor jeg går vagt om natten?" Vagn ser op mod stjernerne. "Fordi jeg ikke kan sove. Ikke siden krigen." Han klapper dig på skulderen. "God nat, landmand."',
    },
    6: {
      title: 'Kaptajnens tvivl',
      text: '"Der er lys under Deres mark nogle nætter." En lang pause. "Det har jeg skrevet i min rapport som sumpgas. Sumpgas er meget almindeligt her på egnen."',
      reward: (g) => {
        g.addSuspicion(-4, 'Kaptajn Vagns rapport: "sumpgas"');
        return 'Mistanken falder.';
      },
    },
    9: {
      title: 'Ed og ære',
      text: '"Hvis inkvisitoren nogensinde kommer, så står jeg ved Deres side." Vagn rækker dig hånden. "Solbakke passer på sine egne."',
      reward: (g) => {
        g.state.flags = { ...(g.state.flags ?? {}), vagnSworn: true };
        return 'Vagn vil hjælpe dig mod inkvisitoren.';
      },
    },
  },
};

/** Er der en ny historie klar hos denne person? Viser den og giver evt. en belønning. */
export function nextStory(g: Game, npcId: string): { title: string; text: string } | null {
  const stories = STORIES[npcId];
  if (!stories) return null;
  const f = friendship(g, npcId);
  for (const lvl of [3, 6, 9]) {
    const key = `story_${npcId}_${lvl}`;
    if (f >= lvl && !g.state.flags?.[key]) {
      g.state.flags = { ...(g.state.flags ?? {}), [key]: true };
      const st = stories[lvl];
      const extra = st.reward ? `\n\n(${st.reward(g)})` : '';
      g.state.stats.stories = (g.state.stats.stories ?? 0) + 1;
      return { title: st.title, text: st.text + extra };
    }
  }
  return null;
}
