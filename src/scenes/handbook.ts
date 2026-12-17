import balance from '../data/balance.json';
import { MONSTERS } from '../sim/underworld';
import type { Session } from './shared';

/**
 * Håndbogen (H): korte forklaringer på spillets mekanikker.
 */
const U = balance.underworld;

const DIET: Record<string, string> = {
  mushroom: 'svampe', crystal: 'krystaller', egg: 'æg', beet: 'blodroer', emberpepper: 'glødepeber',
};

function monsterPage(): string {
  return [
    `Humør (0–100) styrer alt. Under ${U.strikeBelowMood} strejker monstret: det arbejder og kæmper ikke.`,
    '',
    'Humøret falder, når monstret:',
    `• sulter (sult 90+): −${U.moodLossWhenStarving} i timen`,
    `• ikke får løn kl. 18: −${U.unpaidMoodLoss}`,
    `• bliver slået bevidstløs: −${U.koMoodLoss}`,
    '• står et sted, det ikke kan lide (Myconider vil have fugt, ingen andre end salamandre tåler lava)',
    '',
    'Humøret stiger, når monstret er mæt (+1 i timen), får løn (+2) og får ros (+12, én gang om dagen).',
    '',
    'Tip: tryk E ved et monster og vælg "Hvordan har du det?" for at se, hvad der er galt.',
  ].join('\n');
}

function dietPage(): string {
  const rows = Object.values(MONSTERS).map(
    (m) => `${m.name}: spiser ${DIET[m.diet] ?? m.diet}, løn ${m.wage} guld${m.nocturnal ? ', kun aktiv om natten' : ''}`,
  );
  return ['Mad hentes ved hjertet (eller hjertesplinten) – der skal være en vej dertil og varer på lageret.', 'Lønnen betales hver dag kl. 18.', '', ...rows].join('\n');
}

const PAGES: Array<{ title: string; text: () => string }> = [
  { title: 'Monstre: humør og strejke', text: monsterPage },
  { title: 'Monstre: mad og løn', text: dietPage },
  {
    title: 'Mistanke',
    text: () =>
      [
        'Mistanken (0–100) er byens fornemmelse af, at noget er galt. Ved 100 kommer landsbyen med fakler.',
        '',
        'Ved 25: dyrere frø · 50: inspektion · 75: paladiner i angrebene.',
        '',
        'Den stiger af: gravning om dagen, at blive set ved lemmen, salg af eksotiske varer, helte der slipper væk, fanger i cellerne.',
        'Den falder af sig selv hver nat – og af: snak med folk, donationer, byggeprojekter, dvale, velgørenhed, Astrids rygter, falske spor ved møllen, gode venner.',
        '',
        'Tab viser de seneste årsager.',
      ].join('\n'),
  },
  {
    title: 'Svampe, fugt og eliksirer',
    text: () =>
      [
        'Svampe gror på svampegulv (K). Jo mere fugt, jo hurtigere – byg nær vandårer (M viser fugten).',
        'En Myconid får svampene omkring sig til at gro hurtigere og mutere til søvnsvampe. Op til 3 pr. etage (6, 14 og 24 svampefelter).',
        '',
        'Destillerkolber (B) laver eliksirer af søvnsvampe og krystaller. Tørre steder og glade imps giver bedre kvalitet (sølv, guld, obsidian).',
        'I Glødehulerne gror glødepeber i stedet for svampe, når kammeret ligger tæt ved lava.',
      ].join('\n'),
  },
  {
    title: 'Helte og angreb',
    text: () =>
      [
        'Eventyrere kommer kl. 23, lokket af din rigdom og byens snak. Astrid kan advare dig dagen før.',
        '',
        'Overmandede helte giver udstyr – og havner i fangecellen, hvis der er en ledig.',
        'Sovende helte (søvnsporer, eliksirer) bindes og sættes ud i skoven: Catch & Release, ingen ekstra mistanke.',
        'Helte, der slipper væk, giver mistanke og kommer igen – stærkere og med en titel.',
        '',
        'Fælder: spore-mine, slyngplante, honninggulv (langsom) og faldlem.',
      ].join('\n'),
  },
  {
    title: 'Hjertet og etagerne',
    text: () =>
      [
        'Ved hjertet: lok imps op, fodr hjertet med guld (niveau 2 og 3), gå i dvale, velgørenhed, flyt hjertet.',
        'Hjerteniveau 2 åbner trappen til Glødehulerne, niveau 3 til Krystalgrotterne.',
        'Hver etage har en hjertesplint, hvor monstrene spiser. Monstre kan kaldes mellem etagerne ved hjertet/splinten.',
      ].join('\n'),
  },
  {
    title: 'Gården og byen',
    text: () =>
      [
        'Rådhuset (kl. 9–16): køb jord, byg hønsehus, bistade, drivhus, lade og skjult kælderindgang, og støt byens projekter.',
        'Årstider: 14 dage hver. Afgrøder, der ikke tåler den nye årstid, visner – undtagen i drivhuset.',
        'Venskab: snak hver dag og giv gaver. Ved 3, 6 og 9 hjerter fortæller folk deres historie.',
        'Ét år er 56 dage. I år 3 vågner Ur-porten i Krystalgrotterne.',
      ].join('\n'),
  },
];

export function handbookMenu(s: Session, showKeys: () => void): void {
  s.menu(
    'Håndbog',
    [{ label: 'Taster og styring', run: showKeys }, ...PAGES.map((p) => ({ label: p.title, run: () => s.dialog(p.title, p.text()) }))],
    'Hvad vil du vide mere om?',
  );
}
