import type { GameState } from './game';

/**
 * Mål, der guider spilleren gennem spillets lag – ét ad gangen, med en lille belønning.
 * Hvert mål tjekkes hver time i spiltid.
 */
export interface Goal {
  id: string;
  text: string;
  hint: string;
  reward: number;
  done: (s: GameState) => boolean;
}

const stat = (s: GameState, k: string) => s.stats[k] ?? 0;

export const GOALS: Goal[] = [
  {
    id: 'plant',
    text: 'Plant kartofler',
    hint: 'Gå hen til markerne og tryk E.',
    reward: 10,
    done: (s) => s.plots.some((p) => p.cropId),
  },
  {
    id: 'sell',
    text: 'Sælg en høst på torvet',
    hint: 'Vand hver dag. Når kartoflerne er modne, høst dem og brug salgsboden på torvet.',
    reward: 20,
    done: (s) => stat(s, 'earned') > 0,
  },
  {
    id: 'cellar',
    text: 'Gå ned i kælderen',
    hint: 'Lemmen ligger lige til højre for huset.',
    reward: 0,
    done: (s) => !!s.flags?.visitedUnderworld,
  },
  {
    id: 'dig',
    text: 'Grav en gang ud mod vandåren',
    hint: 'Tryk G i kælderen og klik på klippen. Imps graver – helst om natten.',
    reward: 15,
    done: (s) => (s.underworld.cells.match(/\./g)?.length ?? 0) >= 30,
  },
  {
    id: 'fungus',
    text: 'Indret et svampekammer på mindst 6 felter',
    hint: 'Tryk K og klik på gulvet tæt ved vand (M viser fugten).',
    reward: 20,
    done: (s) => (s.underworld.cells.match(/f/g)?.length ?? 0) >= 6,
  },
  {
    id: 'myconid',
    text: 'Lok en Myconid til',
    hint: 'Et fugtigt svampekammer tiltrækker en Myconid ved midnat.',
    reward: 25,
    done: (s) => s.underworld.monsters.some((m) => m.kind === 'myconid'),
  },
  {
    id: 'crystal',
    text: 'Grav en krystalåre ud',
    hint: 'De blå krystaller i klippen giver krystaller, når de graves ud.',
    reward: 15,
    done: (s) => stat(s, 'crystals') > 0,
  },
  {
    id: 'bench',
    text: 'Byg en destillerkolbe',
    hint: 'Tryk B i kælderen og klik på et tørt gulvfelt (40 guld).',
    reward: 15,
    done: (s) => s.underworld.benches.length > 0,
  },
  {
    id: 'elixir',
    text: 'Lav en Dybdesøvns-eliksir',
    hint: 'Kolben skal stå på eliksir. Den kræver 2 søvnsvampe (muterer nær Myconiden) og 1 krystal.',
    reward: 40,
    done: (s) => stat(s, 'elixirs') > 0,
  },
  {
    id: 'freja',
    text: 'Sælg en eliksir til Apotekeren Freja',
    hint: 'Freja står ved apoteket i det nordøstlige hjørne af torvet fra kl. 9 til 17.',
    reward: 30,
    done: (s) => stat(s, 'soldFreja') > 0,
  },
  {
    id: 'raid',
    text: 'Overlev et angreb',
    hint: 'Tal med Kroejer Astrid for at høre rygter. Læg spore-miner (T) ved stigen.',
    reward: 50,
    done: (s) => s.raid.history > 0,
  },
  {
    id: 'release',
    text: 'Fang en helt med Catch & Release',
    hint: 'Få en helt til at sove (spore-mine eller Myconid), så binder dine imps ham.',
    reward: 50,
    done: (s) => stat(s, 'released') > 0,
  },
  {
    id: 'land',
    text: 'Køb mere jord på rådhuset',
    hint: 'Rådhuset sælger jord i åbningstiden (kl. 9–16).',
    reward: 0,
    done: (s) => (s.landBought ?? 0) > 0,
  },
  {
    id: 'order',
    text: 'Lever en bestilling fra opslagstavlen',
    hint: 'Opslagstavlen står på torvet. Landsbyboerne betaler godt og bliver glade.',
    reward: 20,
    done: (s) => stat(s, 'orders') > 0,
  },
  {
    id: 'friend',
    text: 'Få 3 hjerter hos en af landsbyboerne',
    hint: 'Snak hver dag og giv gaver, de kan lide. 3 hjerter låser en fordel op.',
    reward: 30,
    done: (s) => Object.values(s.npcs).some((n) => n.friendship >= 3),
  },
  {
    id: 'farmbuild',
    text: 'Byg et hønsehus eller et bistade',
    hint: 'Det gør du på rådhuset.',
    reward: 25,
    done: (s) => s.farm?.coop || s.farm?.hive,
  },
  {
    id: 'key',
    text: 'Find den gamle nøgle',
    hint: 'Grandonkel tabte noget i dammen engang. Prøv at fiske (E ved vandet).',
    reward: 0,
    done: (s) => !!s.farm?.keyFound,
  },
  {
    id: 'vault',
    text: 'Åbn Slægtens Løndom',
    hint: 'Hvælvingen ligger dybt mod sydøst i kælderen. Grav derhen og brug nøglen på døren.',
    reward: 50,
    done: (s) => !!s.underworld.vaultOpened,
  },
  {
    id: 'heart2',
    text: 'Fodr hjertet til niveau 2',
    hint: 'Ved hjertet kan du fodre det med guld. Så vokser det, og trappen dybest mod syd åbner sig.',
    reward: 50,
    done: (s) => (s.heartLevel ?? 1) >= 2,
  },
  {
    id: 'vampire',
    text: 'Væk vampyren i Glødehulernes krypt',
    hint: 'Krypten ligger mod sydøst i Glødehulerne. Sarkofagen vil have blodroer (dyrk dem på marken).',
    reward: 80,
    done: (s) => [s.underworld, ...(s.floors ?? [])].some((f) => f.monsters.some((m) => m.kind === 'vampire')),
  },
  {
    id: 'heart3',
    text: 'Fodr hjertet til niveau 3 og find en ædelsten',
    hint: 'Krystalgrotterne under Glødehulerne er fulde af geoder. Grav dem ud.',
    reward: 120,
    done: (s) => (s.heartLevel ?? 1) >= 3 && stat(s, 'gems') >= 1,
  },
  {
    id: 'rich',
    text: 'Tjen 3.000 guld i alt',
    hint: 'Eliksirer i guld- og obsidiankvalitet er dyre. Glade imps og tør luft giver kvalitet.',
    reward: 100,
    done: (s) => stat(s, 'earned') >= 3000,
  },
  {
    id: 'ending',
    text: 'Træf dit endelige valg ved Ur-porten (år 3)',
    hint: 'Ur-porten står dybt i Krystalgrotterne (etage 3). Den vågner i år 3. Skyggernes vej: 8.000 guld og lav mistanke. Brobyggerens vej: omdømme 80, gode venner og Catch & Release. Eller det stille liv.',
    reward: 0,
    done: (s) => !!s.flags?.finished,
  },
];

/** Skyggernes Herre: rig og uopdaget. */
export function shadowLordReached(s: GameState): boolean {
  return stat(s, 'earned') >= 8000 && s.suspicion.value < 40;
}

/** Brobyggeren: elsket af byen, uden at nogen er kommet til skade. */
export function bridgeBuilderReached(s: GameState): boolean {
  const friends = Object.entries(s.npcs).every(([id, n]) => id === 'malthe' || n.friendship >= 8);
  return s.reputation >= 90 && friends && stat(s, 'released') >= 3 && stat(s, 'captured') === 0;
}

/** Det første mål, der ikke er klaret endnu. */
export function currentGoal(s: GameState): Goal | null {
  const done = new Set(s.goalsDone ?? []);
  return GOALS.find((g) => !done.has(g.id)) ?? null;
}
