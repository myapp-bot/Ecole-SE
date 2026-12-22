import type { ParsedBibleBook, ParsedBibleData, ParsedBibleVerse } from './types';

export interface CanonicalBookInfo {
  bookNumber: number;
  shortName: string;
  longName: string;
  testament: 'OT' | 'NT';
  aliases: string[];
}

export const CANONICAL_BOOKS: CanonicalBookInfo[] = [
  { bookNumber: 10, shortName: 'GEN', longName: 'Genèse', testament: 'OT', aliases: ['genese', 'gen', 'gn', 'genesis', 'genesisy', '1moise'] },
  { bookNumber: 20, shortName: 'EXO', longName: 'Exode', testament: 'OT', aliases: ['exode', 'ex', 'exo', 'exodus', 'eksodosy', '2moise'] },
  { bookNumber: 30, shortName: 'LEV', longName: 'Lévitique', testament: 'OT', aliases: ['levitique', 'lev', 'lv', 'leviticus', 'levitikosy', '3moise'] },
  { bookNumber: 40, shortName: 'NOM', longName: 'Nombres', testament: 'OT', aliases: ['nombres', 'nom', 'nb', 'num', 'numbers', 'nomery', '4moise'] },
  { bookNumber: 50, shortName: 'DEU', longName: 'Deutéronome', testament: 'OT', aliases: ['deuteronome', 'deut', 'dt', 'deuteronomy', 'deoteronomia', '5moise'] },
  { bookNumber: 60, shortName: 'JOS', longName: 'Josué', testament: 'OT', aliases: ['josue', 'jos', 'josh', 'joshua', 'josoa'] },
  { bookNumber: 70, shortName: 'JUG', longName: 'Juges', testament: 'OT', aliases: ['juges', 'jug', 'jg', 'judg', 'judges', 'mpitsara'] },
  { bookNumber: 80, shortName: 'RUT', longName: 'Ruth', testament: 'OT', aliases: ['ruth', 'rt', 'rota'] },
  { bookNumber: 90, shortName: '1SA', longName: '1 Samuel', testament: 'OT', aliases: ['1samuel', '1sam', '1s', 'isamoela', '1samoela', 'isamuel', '1ersamuel', 'premierlivredesamuel', 'premierlivredesamoela', '1erlivredesamuel', 'samoelavoalohany'] },
  { bookNumber: 100, shortName: '2SA', longName: '2 Samuel', testament: 'OT', aliases: ['2samuel', '2sam', '2s', 'iisamoela', '2samoela', 'iisamuel', '2esamuel', '2emesamuel', 'deuxiemelivredesamuel', 'secondlivredesamuel', '2elivredesamuel', 'samoelafaharoa'] },
  { bookNumber: 110, shortName: '1RO', longName: '1 Rois', testament: 'OT', aliases: ['1rois', '1r', '1kgs', '1kings', 'impanjaka', '1mpanjaka', 'irois', '1errois', 'premierlivredesrois', '1erlivredesrois', 'mpanjakavoalohany'] },
  { bookNumber: 120, shortName: '2RO', longName: '2 Rois', testament: 'OT', aliases: ['2rois', '2r', '2kgs', '2kings', 'iimpanjaka', '2mpanjaka', 'iirois', '2erois', '2emerois', 'deuxiemelivredesrois', 'secondlivredesrois', '2elivredesrois', 'mpanjakafaharoa'] },
  { bookNumber: 130, shortName: '1CH', longName: '1 Chroniques', testament: 'OT', aliases: ['1chroniques', '1chr', '1ch', '1chronicles', 'itantara', '1tantara', 'ichroniques', '1erchroniques', 'premierlivredeschroniques', '1erlivredeschroniques', 'tantaravoalohany'] },
  { bookNumber: 140, shortName: '2CH', longName: '2 Chroniques', testament: 'OT', aliases: ['2chroniques', '2chr', '2ch', '2chronicles', 'iitantara', '2tantara', 'iichroniques', '2echroniques', '2emechroniques', 'deuxiemelivredeschroniques', 'secondlivredeschroniques', '2elivredeschroniques', 'tantarafaharoa'] },
  { bookNumber: 150, shortName: 'ESD', longName: 'Esdras', testament: 'OT', aliases: ['esdras', 'esd', 'ezr', 'ezra'] },
  { bookNumber: 160, shortName: 'NEH', longName: 'Néhémie', testament: 'OT', aliases: ['nehemie', 'neh', 'ne', 'nehemiah', 'nehemia'] },
  { bookNumber: 190, shortName: 'EST', longName: 'Esther', testament: 'OT', aliases: ['esther', 'est', 'esth', 'estera'] },
  { bookNumber: 220, shortName: 'JOB', longName: 'Job', testament: 'OT', aliases: ['job', 'jb', 'joba'] },
  { bookNumber: 230, shortName: 'PSA', longName: 'Psaumes', testament: 'OT', aliases: ['psaumes', 'psaume', 'ps', 'psa', 'psalms', 'psalm', 'salamo', 'sal', 'livredespsaumes'] },
  { bookNumber: 240, shortName: 'PRO', longName: 'Proverbes', testament: 'OT', aliases: ['proverbes', 'prov', 'pr', 'proverbs', 'ohabolana', 'ohab', 'livredesproverbes'] },
  { bookNumber: 250, shortName: 'ECC', longName: 'Ecclésiaste', testament: 'OT', aliases: ['ecclesiaste', 'eccl', 'ec', 'ecc', 'ecclesiastes', 'mpitoriteny', 'qohelet', 'qoheleth', 'lecclesiasteoulesparolesdusage', 'ecclesiasteoulesparolesdusage'] },
  { bookNumber: 260, shortName: 'CAN', longName: 'Cantique', testament: 'OT', aliases: ['cantiquedescantiques', 'cantique', 'cant', 'ct', 'song', 'songofsolomon', 'songofsongs', 'sos', 'tononkira', 'tononkiranisolomona'] },
  { bookNumber: 290, shortName: 'ESA', longName: 'Ésaïe', testament: 'OT', aliases: ['esaie', 'es', 'isa', 'isaiah', 'isaia', 'isaias'] },
  { bookNumber: 300, shortName: 'JER', longName: 'Jérémie', testament: 'OT', aliases: ['jeremie', 'jer', 'jr', 'jeremiah', 'jeremia'] },
  { bookNumber: 310, shortName: 'LAM', longName: 'Lamentations', testament: 'OT', aliases: ['lamentations', 'lamentationsdejeremie', 'lam', 'la', 'fitomaniana'] },
  { bookNumber: 330, shortName: 'EZE', longName: 'Ézéchiel', testament: 'OT', aliases: ['ezechiel', 'ez', 'ezek', 'ezekiel', 'ezekiela'] },
  { bookNumber: 340, shortName: 'DAN', longName: 'Daniel', testament: 'OT', aliases: ['daniel', 'dan', 'dn', 'daniela'] },
  { bookNumber: 350, shortName: 'OSE', longName: 'Osée', testament: 'OT', aliases: ['osee', 'os', 'hos', 'hosea', 'hosea'] },
  { bookNumber: 360, shortName: 'JOE', longName: 'Joël', testament: 'OT', aliases: ['joel', 'jl', 'joela'] },
  { bookNumber: 370, shortName: 'AMO', longName: 'Amos', testament: 'OT', aliases: ['amos', 'am', 'amosa'] },
  { bookNumber: 380, shortName: 'ABD', longName: 'Abdias', testament: 'OT', aliases: ['abdias', 'abd', 'ob', 'obad', 'obadiah', 'obadia'] },
  { bookNumber: 390, shortName: 'JON', longName: 'Jonas', testament: 'OT', aliases: ['jonas', 'jon', 'jonah', 'jona'] },
  { bookNumber: 400, shortName: 'MIC', longName: 'Michée', testament: 'OT', aliases: ['michee', 'mic', 'mi', 'micah', 'mika'] },
  { bookNumber: 410, shortName: 'NAH', longName: 'Nahum', testament: 'OT', aliases: ['nahum', 'nah', 'na', 'nahoma', 'nahoum'] },
  { bookNumber: 420, shortName: 'HAB', longName: 'Habacuc', testament: 'OT', aliases: ['habakuk', 'habacuc', 'hab', 'habakkuk', 'habakoka'] },
  { bookNumber: 430, shortName: 'SOP', longName: 'Sophonie', testament: 'OT', aliases: ['sophonie', 'soph', 'zeph', 'zephaniah', 'zefania'] },
  { bookNumber: 440, shortName: 'AGG', longName: 'Aggée', testament: 'OT', aliases: ['aggee', 'agg', 'hag', 'haggai', 'hagay'] },
  { bookNumber: 450, shortName: 'ZAC', longName: 'Zacharie', testament: 'OT', aliases: ['zacharie', 'zach', 'zec', 'zech', 'zechariah', 'zakaria'] },
  { bookNumber: 460, shortName: 'MAL', longName: 'Malachie', testament: 'OT', aliases: ['malachie', 'mal', 'malachi', 'malakia'] },
  { bookNumber: 470, shortName: 'MAT', longName: 'Matthieu', testament: 'NT', aliases: ['matthieu', 'matt', 'mt', 'mat', 'matthew', 'matio', 'evangileselonmatthieu', 'evangileselonsaintmatthieu', 'filazantsaraarakaanimatio'] },
  { bookNumber: 480, shortName: 'MRC', longName: 'Marc', testament: 'NT', aliases: ['marc', 'mc', 'mk', 'mark', 'marka', 'evangileselonmarc', 'evangileselonsaintmarc', 'filazantsaraarakaanimarka'] },
  { bookNumber: 490, shortName: 'LUC', longName: 'Luc', testament: 'NT', aliases: ['luc', 'lc', 'lk', 'luke', 'lioka', 'evangileselonluc', 'evangileselonsaintluc', 'filazantsaraarakaanilioka'] },
  { bookNumber: 500, shortName: 'JEA', longName: 'Jean', testament: 'NT', aliases: ['jean', 'jn', 'joh', 'john', 'jaona', 'evangileselonjean', 'evangileselonsaintjean', 'filazantsaraarakaanijaona'] },
  { bookNumber: 510, shortName: 'ACT', longName: 'Actes', testament: 'NT', aliases: ['actes', 'act', 'ac', 'acts', 'actesdesapotres', 'asan', 'asannyapostoly', 'asanyapostoly'] },
  { bookNumber: 520, shortName: 'ROM', longName: 'Romains', testament: 'NT', aliases: ['romains', 'rom', 'rm', 'ro', 'romans', 'romana', 'epitreauxromains', 'lettreauxromains'] },
  { bookNumber: 530, shortName: '1CO', longName: '1 Corinthiens', testament: 'NT', aliases: ['1corinthiens', '1cor', '1co', '1corinthians', 'ikorintiana', '1korintiana', 'icorinthiens', '1ercorinthiens', '1ereepitreauxcorinthiens', 'premiereepitreauxcorinthiens', 'premierelettreauxcorinthiens', 'epistolavoalohanikorintiana'] },
  { bookNumber: 540, shortName: '2CO', longName: '2 Corinthiens', testament: 'NT', aliases: ['2corinthiens', '2cor', '2co', '2corinthians', 'iikorintiana', '2korintiana', 'iicorinthiens', '2ecorinthiens', '2emeepitreauxcorinthiens', 'deuxiemeepitreauxcorinthiens', 'secondeepitreauxcorinthiens', 'deuxiemelettreauxcorinthiens', 'epistolafaharoanikorintiana'] },
  { bookNumber: 550, shortName: 'GAL', longName: 'Galates', testament: 'NT', aliases: ['galates', 'gal', 'ga', 'galatians', 'galatiana', 'epitreauxgalates', 'lettreauxgalates'] },
  { bookNumber: 560, shortName: 'EPH', longName: 'Éphésiens', testament: 'NT', aliases: ['ephesiens', 'eph', 'ep', 'ephesians', 'efesiana', 'epitreauxephesiens', 'lettreauxephesiens'] },
  { bookNumber: 570, shortName: 'PHI', longName: 'Philippiens', testament: 'NT', aliases: ['philippiens', 'phil', 'ph', 'php', 'philippians', 'filipiana', 'epitreauxphilippiens', 'lettreauxphilippiens'] },
  { bookNumber: 580, shortName: 'COL', longName: 'Colossiens', testament: 'NT', aliases: ['colossiens', 'col', 'colossians', 'kolosiana', 'epitreauxcolossiens', 'lettreauxcolossiens'] },
  { bookNumber: 590, shortName: '1TH', longName: '1 Thessaloniciens', testament: 'NT', aliases: ['1thessaloniciens', '1thess', '1th', '1thessalonians', 'itesaloniana', '1tesaloniana', 'ithessaloniciens', '1erthessaloniciens', 'premiereepitreauxthessaloniciens', 'premierelettreauxthessaloniciens', 'epistolavoalohanitesaloniana'] },
  { bookNumber: 600, shortName: '2TH', longName: '2 Thessaloniciens', testament: 'NT', aliases: ['2thessaloniciens', '2thess', '2th', '2thessalonians', 'iitesaloniana', '2tesaloniana', 'iithessaloniciens', '2ethessaloniciens', 'deuxiemeepitreauxthessaloniciens', 'secondeepitreauxthessaloniciens', 'deuxiemelettreauxthessaloniciens', 'epistolafaharoanitesaloniana'] },
  { bookNumber: 610, shortName: '1TI', longName: '1 Timothée', testament: 'NT', aliases: ['1timothee', '1tim', '1ti', '1timothy', 'itimoty', '1timoty', 'itimothee', '1ertimothee', 'premiereepitreathimothee', 'premiereepitreatimothee', 'premierelettreatimothee', 'epistolavoalohanitimoty'] },
  { bookNumber: 620, shortName: '2TI', longName: '2 Timothée', testament: 'NT', aliases: ['2timothee', '2tim', '2ti', '2timothy', 'iitimoty', '2timoty', 'iitimothee', '2etimothee', 'deuxiemeepitreatimothee', 'secondeepitreatimothee', 'deuxiemelettreatimothee', 'epistolafaharoanitimoty'] },
  { bookNumber: 630, shortName: 'TIT', longName: 'Tite', testament: 'NT', aliases: ['tite', 'tit', 'tt', 'titus', 'titosy', 'epitreatite', 'lettreatite'] },
  { bookNumber: 640, shortName: 'PHM', longName: 'Philémon', testament: 'NT', aliases: ['philemon', 'phm', 'phlm', 'filemona', 'epitreaphilemon', 'lettreaphilemon'] },
  { bookNumber: 650, shortName: 'HEB', longName: 'Hébreux', testament: 'NT', aliases: ['hebreux', 'heb', 'he', 'hebrews', 'hebreo', 'epitreauxhebreux', 'lettreauxhebreux'] },
  { bookNumber: 660, shortName: 'JAC', longName: 'Jacques', testament: 'NT', aliases: ['jacques', 'jac', 'ja', 'jas', 'james', 'jakoba', 'epitredebjacques', 'epitrejacques', 'epitredejacques', 'lettredejacques'] },
  { bookNumber: 670, shortName: '1PI', longName: '1 Pierre', testament: 'NT', aliases: ['1pierre', '1pi', '1p', '1pe', '1pet', '1peter', 'ipetera', '1petera', 'ipierre', '1erpierre', 'premiereepitredepierre', 'premierelettredepierre', 'epistolavoalohanipetera', 'epistolavoalohanipiera'] },
  { bookNumber: 680, shortName: '2PI', longName: '2 Pierre', testament: 'NT', aliases: ['2pierre', '2pi', '2p', '2pe', '2pet', '2peter', 'iipetera', '2petera', 'iipierre', '2epierre', 'deuxiemeepitredepierre', 'secondeepitredepierre', 'deuxiemelettredepierre', 'epistolafaharoanipetera', 'epistolafaharoanipiera'] },
  { bookNumber: 690, shortName: '1JN', longName: '1 Jean', testament: 'NT', aliases: ['1jean', '1jn', '1j', '1john', 'ijaona', '1jaona', 'ijean', '1erjean', 'premiereepitredebjean', 'premiereepitredebjea', 'premiereepitredejean', 'premierelettredejean', 'epistolavoalohanijaona'] },
  { bookNumber: 700, shortName: '2JN', longName: '2 Jean', testament: 'NT', aliases: ['2jean', '2jn', '2j', '2john', 'iijaona', '2jaona', 'iijean', '2ejean', 'deuxiemeepitredejean', 'secondeepitredejean', 'deuxiemelettredejean', 'epistolafaharoanijaona'] },
  { bookNumber: 710, shortName: '3JN', longName: '3 Jean', testament: 'NT', aliases: ['3jean', '3jn', '3j', '3john', 'iiijaona', '3jaona', 'iiijean', '3ejean', 'troisiemeepitredejean', 'troisiemelettredejean', 'epistolafahatelonijaona'] },
  { bookNumber: 720, shortName: 'JUD', longName: 'Jude', testament: 'NT', aliases: ['jude', 'jud', 'jd', 'joda', 'epitredejude', 'lettredejude'] },
  { bookNumber: 730, shortName: 'APO', longName: 'Apocalypse', testament: 'NT', aliases: ['apocalypse', 'apoc', 'ap', 'apo', 'rev', 'revelation', 'apokalypsy', 'apocalypsedejean', 'apocalypsedesaintjean', 'livredelapocalypse', 'apocalypseourevelationaccordeeajean', 'revelationaccordeeajean'] },
];

const CANONICAL_BY_NUMBER = new Map<number, CanonicalBookInfo>(
  CANONICAL_BOOKS.map((b) => [b.bookNumber, b])
);

const BIBLE_DB_NAME = 'ecole_saint_esprit_bibles_v1';
const BIBLE_STORE_NAME = 'bibles';

export function normalizeBibleText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Strips verbose French / English / Malagasy prefixes and normalizes ordinals
 * so names like "Premier livre de Samuel", "Deuxième épître aux Corinthiens",
 * "III Jean", "Évangile selon saint Matthieu" match their exact canonical book.
 */
function canonicalizeBookLabel(raw: string): string {
  let s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Roman numerals at start
  s = s
    .replace(/^iii\s+/, '3 ')
    .replace(/^ii\s+/, '2 ')
    .replace(/^i\s+/, '1 ');

  // Verbose French / English / Malagasy ordinals + wrappers
  s = s
    .replace(/^(premier|premiere|1er|1ere|first|1st)\s+(livre|epitre|lettre|book|epistle)?\s*(de la|de l|des|du|de|aux|au|a|of|to)?\s*/, '1 ')
    .replace(/^(deuxieme|second|seconde|2e|2eme|second|2nd)\s+(livre|epitre|lettre|book|epistle)?\s*(de la|de l|des|du|de|aux|au|a|of|to)?\s*/, '2 ')
    .replace(/^(troisieme|3e|3eme|third|3rd)\s+(livre|epitre|lettre|book|epistle)?\s*(de la|de l|des|du|de|aux|au|a|of|to)?\s*/, '3 ')
    .replace(/^epistola\s+voalohan\s*i\s*/, '1 ')
    .replace(/^epistola\s+faharoan\s*i\s*/, '2 ')
    .replace(/^epistola\s+fahatelon\s*i\s*/, '3 ')
    .replace(/^evangile\s+selon\s+(saint\s+)?/, '')
    .replace(/^filazantsara\s+araka\s+an\s*i\s*/, '')
    .replace(/^(epitre|lettre)\s+(de\s+saint|des|du|de|aux|au|a)\s*/, '')
    .replace(/^livre\s+(de\s+la|de\s+l|des|du|de|d)\s*/, '')
    .replace(/^the\s+book\s+of\s+(the\s+)?/, '')
    .replace(/^gospel\s+(according\s+to|of)\s+/, '')
    .replace(/^saint\s+/, '')
    .replace(/\s+(de\s+saint\s+jean|de\s+jean|de\s+jeremie|des\s+apotres|de\s+salomon)$/, '');

  return normalizeBibleText(s);
}

export function getCanonicalBook(bookNumber: number): CanonicalBookInfo | undefined {
  return CANONICAL_BY_NUMBER.get(bookNumber);
}

function matchCanonicalBook(norm: string): CanonicalBookInfo | undefined {
  if (!norm) return undefined;
  const exact = CANONICAL_BOOKS.find(
    (b) =>
      normalizeBibleText(b.longName) === norm ||
      normalizeBibleText(b.shortName) === norm ||
      b.aliases.includes(norm)
  );
  if (exact) return exact;

  if (norm.length >= 3) {
    const prefix = CANONICAL_BOOKS.find(
      (b) =>
        normalizeBibleText(b.longName).startsWith(norm) ||
        b.aliases.some((a) => a.startsWith(norm))
    );
    if (prefix) return prefix;
  }
  return undefined;
}

export function resolveBookNumberByName(nameOrAbbrev: string, fallbackIndex?: number): number {
  const directNorm = normalizeBibleText(nameOrAbbrev);
  const direct = matchCanonicalBook(directNorm);
  if (direct) return direct.bookNumber;

  const cleanedNorm = canonicalizeBookLabel(nameOrAbbrev);
  const cleaned = matchCanonicalBook(cleanedNorm);
  if (cleaned) return cleaned.bookNumber;

  if (typeof fallbackIndex === 'number' && fallbackIndex >= 0 && fallbackIndex < CANONICAL_BOOKS.length) {
    return CANONICAL_BOOKS[fallbackIndex].bookNumber;
  }
  return 1000 + Math.max(0, fallbackIndex ?? 0) * 10;
}

/** Strips inline Strong's tags like `[{H776}]` or `[{G1}]` for plain reading/search. */
export function stripStrongTags(raw: string): string {
  return String(raw || '')
    .replace(/\[\{\s*[HG]\d+\s*\}\]/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

export interface StrongTextToken {
  type: 'text' | 'strong';
  value: string;
}

/** Splits a verse string containing `[{H776}]` / `[{G1}]` into renderable text + tappable Strong tokens. */
export function splitTextWithStrongs(raw: string): StrongTextToken[] {
  const tokens: StrongTextToken[] = [];
  const regex = /\[\{\s*([HG]\d+)\s*\}\]/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(raw);
  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: raw.slice(lastIndex, match.index) });
    }
    tokens.push({ type: 'strong', value: match[1].toUpperCase() });
    lastIndex = regex.lastIndex;
    match = regex.exec(raw);
  }
  if (lastIndex < raw.length) {
    tokens.push({ type: 'text', value: raw.slice(lastIndex) });
  }
  return tokens;
}

export function hasStrongTags(raw?: string): boolean {
  return Boolean(raw && /\[\{\s*[HG]\d+\s*\}\]/i.test(raw));
}

function finalizeBibleData(
  meta: { name: string; description: string; language: string; format: string },
  rawBooks: Map<number, { shortName: string; longName: string }>,
  rawVerses: ParsedBibleVerse[]
): ParsedBibleData {
  const chapterSets = new Map<number, Set<number>>();
  // Deduplicate strictly by bookNumber:chapter:verse so verses never double inside a single version
  const seenKeys = new Map<string, ParsedBibleVerse>();

  for (const v of rawVerses) {
    if (!v.text) continue;
    const key = `${v.bookNumber}:${v.chapter}:${v.verse}`;
    if (!seenKeys.has(key)) {
      seenKeys.set(key, v);
      let set = chapterSets.get(v.bookNumber);
      if (!set) {
        set = new Set<number>();
        chapterSets.set(v.bookNumber, set);
      }
      set.add(v.chapter);
    }
  }

  const verses = Array.from(seenKeys.values()).sort(
    (a, b) => a.bookNumber - b.bookNumber || a.chapter - b.chapter || a.verse - b.verse
  );

  const books: ParsedBibleBook[] = Array.from(chapterSets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([bookNumber, chSet]) => {
      const canonical = CANONICAL_BY_NUMBER.get(bookNumber);
      const provided = rawBooks.get(bookNumber);
      return {
        bookNumber,
        shortName: canonical?.shortName || provided?.shortName || `L${bookNumber}`,
        longName: canonical?.longName || provided?.longName || `Livre ${bookNumber}`,
        testament: canonical?.testament || (bookNumber >= 470 ? 'NT' : 'OT'),
        chapterCount: Math.max(...Array.from(chSet), 1),
      };
    });

  if (verses.length === 0) {
    throw new Error('Aucun verset valide trouvé dans ce fichier JSON.');
  }

  return {
    name: meta.name.trim().slice(0, 120) || 'Bible importée',
    description: meta.description.trim().slice(0, 400),
    language: meta.language.trim().slice(0, 32) || 'fr',
    format: meta.format,
    books,
    verses,
  };
}

function buildVersionMeta(versionCode: string, containsStrongs: boolean): {
  name: string;
  description: string;
  language: string;
  format: string;
} {
  const clean = versionCode.trim();
  const upper = clean.toUpperCase();
  const isMg = upper === 'MG' || upper.includes('MALAG') || upper.includes('BAIBOLY');
  const isFr = upper === 'FR' || upper.includes('FRANC') || upper.includes('LSG') || upper.includes('BDS') || upper.includes('SEMEUR');
  const isKjv = upper === 'KJV' || upper.includes('KING JAMES');

  const name = isMg
    ? 'Baiboly Malagasy (MG)'
    : isFr
      ? 'Bible Française (FR)'
      : isKjv
        ? containsStrongs
          ? 'KJV Strong’s'
          : 'King James (KJV)'
        : clean || 'Bible importée';

  const description = containsStrongs
    ? 'Version avec numéros Strong’s intégrés'
    : isMg
      ? 'Bible Malagasy (MG)'
      : isFr
        ? 'Bible en français (FR)'
        : isKjv
          ? 'King James Version'
          : 'Version biblique JSON';

  const language = isMg ? 'mg' : isKjv ? 'en' : 'fr';
  const format = containsStrongs ? 'Bible JSON + Strong’s' : 'Bible JSON (référence/texte)';
  return { name, description, language, format };
}

/**
 * Parses the verse-entry Bible JSON format and AUTOMATICALLY splits multi-version files
 * (for example, a file containing both `"version": "MG"` and `"version": "FR"` objects)
 * into separate, canonically ordered, deduplicated `ParsedBibleData` objects.
 */
export function parseBibleJsonVersions(raw: unknown, fallbackName = 'Bible importée'): ParsedBibleData[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && 'reference' in raw && 'text' in raw
      ? [raw]
      : null;

  if (!list || list.length === 0) {
    throw new Error(
      'Format JSON non reconnu. Utilisez le format { "version": "MG"|"FR"|"KJV", "reference": "Genèse 1:2", "text": "..." }.'
    );
  }

  interface VersionBucket {
    versionLabel: string;
    rawBooks: Map<number, { shortName: string; longName: string }>;
    rawVerses: ParsedBibleVerse[];
    containsStrongs: boolean;
  }

  const buckets = new Map<string, VersionBucket>();
  const unknownBookNumbers = new Map<string, number>();
  let nextUnknownNumber = 1000;

  const getOrAssignBookNumber = (bookLabel: string): number => {
    const resolved = resolveBookNumberByName(bookLabel, -1);
    if (resolved < 1000) return resolved;
    const key = normalizeBibleText(bookLabel) || bookLabel.trim().toLowerCase();
    const existing = unknownBookNumbers.get(key);
    if (existing !== undefined) return existing;
    const assigned = nextUnknownNumber;
    nextUnknownNumber += 10;
    unknownBookNumbers.set(key, assigned);
    return assigned;
  };

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const refStr = String(obj.reference ?? '').trim();
    const rawText = String(obj.text ?? '').trim();
    if (!refStr || !rawText) continue;

    // Parse "Genèse 1:2", "Premier livre de Samuel 3:10", "1 Corinthiens 13:4", etc.
    const match = refStr.match(/^(.+?)\s+(\d+):(\d+)$/);
    if (!match) continue;

    const [, rawBookLabel, chStr, vStr] = match;
    const bookLabel = rawBookLabel.trim();
    const chapter = Number(chStr);
    const verse = Number(vStr);
    if (!Number.isFinite(chapter) || !Number.isFinite(verse) || chapter < 1 || verse < 1) continue;

    const rawVersion = typeof obj.version === 'string' && obj.version.trim()
      ? obj.version.trim()
      : fallbackName;
    const bucketKey = rawVersion.toUpperCase();

    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        versionLabel: rawVersion,
        rawBooks: new Map(),
        rawVerses: [],
        containsStrongs: false,
      };
      buckets.set(bucketKey, bucket);
    }

    const bookNumber = getOrAssignBookNumber(bookLabel);
    if (!bucket.rawBooks.has(bookNumber)) {
      const canon = CANONICAL_BY_NUMBER.get(bookNumber);
      bucket.rawBooks.set(bookNumber, {
        shortName: canon?.shortName || bookLabel.slice(0, 3).toUpperCase(),
        longName: canon?.longName || bookLabel,
      });
    }

    const strongFound = hasStrongTags(rawText);
    if (strongFound) bucket.containsStrongs = true;
    const cleanText = strongFound ? stripStrongTags(rawText) : rawText;

    bucket.rawVerses.push({
      bookNumber,
      chapter,
      verse,
      text: cleanText,
      ...(strongFound ? { rawText } : {}),
    });
  }

  if (buckets.size === 0) {
    throw new Error('Aucun verset valide trouvé dans ce fichier JSON.');
  }

  // Order MG before FR when both exist, otherwise preserve insertion order
  const ordered = Array.from(buckets.entries()).sort(([a], [b]) => {
    const rank = (k: string) => (k === 'MG' ? 0 : k === 'FR' ? 1 : k === 'KJV' ? 2 : 3);
    return rank(a) - rank(b);
  });

  return ordered.map(([, bucket]) =>
    finalizeBibleData(
      buildVersionMeta(bucket.versionLabel, bucket.containsStrongs),
      bucket.rawBooks,
      bucket.rawVerses
    )
  );
}

/** Backwards-compatible single-version parser returning the first detected version. */
export function parseBibleJsonObject(raw: unknown, fallbackName = 'Bible importée'): ParsedBibleData {
  return parseBibleJsonVersions(raw, fallbackName)[0];
}

export async function parseBibleJsonFileVersions(file: File): Promise<ParsedBibleData[]> {
  const text = await file.text();
  const parsed = JSON.parse(text) as unknown;
  const fallbackName =
    file.name.replace(/\.json$/i, '').replace(/[_-]+/g, ' ').trim() || 'Bible importée';
  return parseBibleJsonVersions(parsed, fallbackName);
}

export const BUNDLED_BIBLE_URLS = {
  mgFr: '/assets/aistudio/bible_mg_fr_cd40287b.json',
  kjvStrongs: '/assets/aistudio/bible_kjv_strongs_8230287a.json',
} as const;

export async function parseBibleJsonFile(file: File): Promise<ParsedBibleData> {
  const versions = await parseBibleJsonFileVersions(file);
  return versions[0];
}

export async function fetchBundledBibleVersions(
  url: string,
  fallbackName = 'Bible intégrée'
): Promise<ParsedBibleData[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Impossible de charger le fichier intégré (HTTP ${res.status}).`);
  }
  const parsed = (await res.json()) as unknown;
  return parseBibleJsonVersions(parsed, fallbackName);
}

// --- IndexedDB Persistence ---
function openBibleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BIBLE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BIBLE_STORE_NAME)) {
        db.createObjectStore(BIBLE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBibleData(bibleId: string, data: ParsedBibleData): Promise<void> {
  const db = await openBibleDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BIBLE_STORE_NAME, 'readwrite');
    tx.objectStore(BIBLE_STORE_NAME).put(data, bibleId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadBibleData(bibleId: string): Promise<ParsedBibleData | null> {
  const db = await openBibleDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BIBLE_STORE_NAME, 'readonly');
    const req = tx.objectStore(BIBLE_STORE_NAME).get(bibleId);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as ParsedBibleData) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function deleteBibleData(bibleId: string): Promise<void> {
  const db = await openBibleDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BIBLE_STORE_NAME, 'readwrite');
    tx.objectStore(BIBLE_STORE_NAME).delete(bibleId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// --- Reference parsing & search ---
export interface ParsedReference {
  bookNumber: number;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
}

export function parseBibleReference(
  input: string,
  books: ParsedBibleBook[]
): ParsedReference | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^([1-3]?\s*[A-Za-zÀ-ÿ\s]+?)\s+(\d+)(?:[:.,\s]+(\d+)(?:\s*[-–]\s*(\d+))?)?$/);
  if (!match) return null;

  const [, rawBook, chStr, vStartStr, vEndStr] = match;
  const norm = normalizeBibleText(rawBook);
  const chapter = Number(chStr);
  if (!Number.isFinite(chapter) || chapter < 1) return null;

  let foundBook = books.find(
    (b) => normalizeBibleText(b.longName) === norm || normalizeBibleText(b.shortName) === norm
  );
  if (!foundBook) {
    const canonNum = resolveBookNumberByName(rawBook, -1);
    if (canonNum < 1000) {
      foundBook = books.find((b) => b.bookNumber === canonNum);
    }
  }
  if (!foundBook) {
    foundBook = books.find(
      (b) =>
        normalizeBibleText(b.longName).startsWith(norm) ||
        normalizeBibleText(b.shortName).startsWith(norm)
    );
  }
  if (!foundBook) return null;

  const verseStart = vStartStr ? Number(vStartStr) : undefined;
  const verseEnd = vEndStr ? Number(vEndStr) : verseStart;

  return {
    bookNumber: foundBook.bookNumber,
    chapter: Math.min(chapter, foundBook.chapterCount),
    verseStart: verseStart && Number.isFinite(verseStart) ? verseStart : undefined,
    verseEnd: verseEnd && Number.isFinite(verseEnd) ? verseEnd : undefined,
  };
}

export function formatVerseRangeRef(
  bookName: string,
  chapter: number,
  verseStart: number,
  verseEnd: number
): string {
  const s = Math.min(verseStart, verseEnd);
  const e = Math.max(verseStart, verseEnd);
  return s === e ? `${bookName} ${chapter}:${s}` : `${bookName} ${chapter}:${s}-${e}`;
}

export type BibleSearchMode = 'contains' | 'exact_phrase' | 'whole_word' | 'all_words' | 'any_word';

export interface BibleSearchOptions {
  mode?: BibleSearchMode;
  caseSensitive?: boolean;
  accentSensitive?: boolean;
  exclude?: string;
}

export interface BibleSearchHit {
  bookNumber: number;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
  matchTerms?: string[];
}

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function testWholeWord(haystack: string, word: string): boolean {
  if (!word) return false;
  const re = new RegExp(`(^|[^\\p{L}\\p{N}_])${escapeRegExp(word)}(?=$|[^\\p{L}\\p{N}_])`, 'u');
  return re.test(haystack);
}

export function extractBibleSearchTerms(query: string, mode: BibleSearchMode = 'contains'): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  if (mode === 'exact_phrase' || mode === 'contains' || mode === 'whole_word') {
    return [trimmed];
  }
  return Array.from(
    new Set(
      trimmed
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 2)
    )
  );
}

export function searchInBible(
  bible: ParsedBibleData,
  query: string,
  scope:
    | 'all'
    | 'OT'
    | 'NT'
    | 'pentateuch'
    | 'poetry'
    | 'prophets'
    | 'gospels'
    | 'epistles'
    | number = 'all',
  maxResults = 120,
  options?: BibleSearchOptions
): BibleSearchHit[] {
  const trimmed = query.trim();
  const isStrongQuery = /^[HG]\d+$/i.test(trimmed);
  const mode: BibleSearchMode = options?.mode || 'contains';
  const caseSensitive = Boolean(options?.caseSensitive);
  const accentSensitive = Boolean(options?.accentSensitive);

  const normalize = (s: string) => {
    let out = accentSensitive ? s : stripAccents(s);
    if (!caseSensitive) out = out.toLowerCase();
    return out;
  };

  const normQuery = normalize(trimmed);
  if (normQuery.length < 2) return [];

  const words = trimmed
    .split(/\s+/)
    .map((w) => normalize(w.trim()))
    .filter((w) => w.length >= 2);
  const rawMatchTerms = extractBibleSearchTerms(trimmed, mode);

  const excludeRaw = (options?.exclude || '').trim();
  const excludeTerms = excludeRaw
    ? excludeRaw
        .split(/[,\s]+/)
        .map((w) => normalize(w.trim()))
        .filter((w) => w.length >= 2)
    : [];

  const inScope = (book: ParsedBibleBook): boolean => {
    if (scope === 'all') return true;
    if (scope === 'OT') return book.testament === 'OT';
    if (scope === 'NT') return book.testament === 'NT';
    if (scope === 'pentateuch') return book.bookNumber >= 10 && book.bookNumber <= 50;
    if (scope === 'poetry') return book.bookNumber >= 220 && book.bookNumber <= 260;
    if (scope === 'prophets') return book.bookNumber >= 290 && book.bookNumber <= 460;
    if (scope === 'gospels') return book.bookNumber >= 470 && book.bookNumber <= 500;
    if (scope === 'epistles') return book.bookNumber >= 520 && book.bookNumber <= 720;
    return book.bookNumber === scope;
  };

  const bookMap = new Map<number, ParsedBibleBook>(bible.books.map((b) => [b.bookNumber, b]));
  const hits: BibleSearchHit[] = [];

  for (const v of bible.verses) {
    const book = bookMap.get(v.bookNumber);
    if (!book || !inScope(book)) continue;

    let matched = false;
    if (isStrongQuery && v.rawText) {
      matched = v.rawText.toUpperCase().includes(`{${trimmed.toUpperCase()}}`);
    } else {
      const hay = normalize(v.text);
      if (excludeTerms.length > 0 && excludeTerms.some((ex) => hay.includes(ex))) {
        continue;
      }
      if (mode === 'whole_word') {
        matched = testWholeWord(hay, normQuery);
      } else if (mode === 'all_words') {
        matched = words.length > 0 && words.every((w) => hay.includes(w));
      } else if (mode === 'any_word') {
        matched = words.length > 0 && words.some((w) => hay.includes(w));
      } else {
        matched = hay.includes(normQuery);
      }
    }

    if (matched) {
      hits.push({
        bookNumber: v.bookNumber,
        bookName: book.longName,
        chapter: v.chapter,
        verse: v.verse,
        text: v.text,
        matchTerms: isStrongQuery ? [] : rawMatchTerms,
      });
      if (hits.length >= maxResults) break;
    }
  }
  return hits;
}
