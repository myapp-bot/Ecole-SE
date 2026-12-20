import type { ParsedBibleBook, ParsedBibleData, ParsedBibleVerse } from './types';

export interface CanonicalBookInfo {
  bookNumber: number;
  shortName: string;
  longName: string;
  testament: 'OT' | 'NT';
  aliases: string[];
}

export const CANONICAL_BOOKS: CanonicalBookInfo[] = [
  { bookNumber: 10, shortName: 'Gen', longName: 'Genèse', testament: 'OT', aliases: ['genese', 'gen', 'gn', 'genesis', 'genesisy'] },
  { bookNumber: 20, shortName: 'Ex', longName: 'Exode', testament: 'OT', aliases: ['exode', 'ex', 'exo', 'exodus', 'eksodosy'] },
  { bookNumber: 30, shortName: 'Lév', longName: 'Lévitique', testament: 'OT', aliases: ['levitique', 'lev', 'lv', 'leviticus', 'levitikosy'] },
  { bookNumber: 40, shortName: 'Nom', longName: 'Nombres', testament: 'OT', aliases: ['nombres', 'nom', 'nb', 'num', 'numbers', 'nomery'] },
  { bookNumber: 50, shortName: 'Deut', longName: 'Deutéronome', testament: 'OT', aliases: ['deuteronome', 'deut', 'dt', 'deuteronomy', 'deoteronomia'] },
  { bookNumber: 60, shortName: 'Jos', longName: 'Josué', testament: 'OT', aliases: ['josue', 'jos', 'josh', 'joshua', 'josoa'] },
  { bookNumber: 70, shortName: 'Jug', longName: 'Juges', testament: 'OT', aliases: ['juges', 'jug', 'jg', 'judg', 'judges', 'mpitsara'] },
  { bookNumber: 80, shortName: 'Ruth', longName: 'Ruth', testament: 'OT', aliases: ['ruth', 'rt', 'rota'] },
  { bookNumber: 90, shortName: '1 Sam', longName: '1 Samuel', testament: 'OT', aliases: ['1samuel', '1sam', '1s', 'isamoela', '1samoela'] },
  { bookNumber: 100, shortName: '2 Sam', longName: '2 Samuel', testament: 'OT', aliases: ['2samuel', '2sam', '2s', 'iisamoela', '2samoela'] },
  { bookNumber: 110, shortName: '1 Rois', longName: '1 Rois', testament: 'OT', aliases: ['1rois', '1r', '1kgs', '1kings', 'impanjaka', '1mpanjaka'] },
  { bookNumber: 120, shortName: '2 Rois', longName: '2 Rois', testament: 'OT', aliases: ['2rois', '2r', '2kgs', '2kings', 'iimpanjaka', '2mpanjaka'] },
  { bookNumber: 130, shortName: '1 Chr', longName: '1 Chroniques', testament: 'OT', aliases: ['1chroniques', '1chr', '1ch', '1chronicles', 'itantara', '1tantara'] },
  { bookNumber: 140, shortName: '2 Chr', longName: '2 Chroniques', testament: 'OT', aliases: ['2chroniques', '2chr', '2ch', '2chronicles', 'iitantara', '2tantara'] },
  { bookNumber: 150, shortName: 'Esd', longName: 'Esdras', testament: 'OT', aliases: ['esdras', 'esd', 'ezr', 'ezra'] },
  { bookNumber: 160, shortName: 'Néh', longName: 'Néhémie', testament: 'OT', aliases: ['nehemie', 'neh', 'ne', 'nehemiah', 'nehemia'] },
  { bookNumber: 190, shortName: 'Esth', longName: 'Esther', testament: 'OT', aliases: ['esther', 'est', 'esth', 'estera'] },
  { bookNumber: 220, shortName: 'Job', longName: 'Job', testament: 'OT', aliases: ['job', 'jb', 'joba'] },
  { bookNumber: 230, shortName: 'Ps', longName: 'Psaumes', testament: 'OT', aliases: ['psaumes', 'psaume', 'ps', 'psa', 'psalms', 'psalm', 'salamo', 'sal'] },
  { bookNumber: 240, shortName: 'Prov', longName: 'Proverbes', testament: 'OT', aliases: ['proverbes', 'prov', 'pr', 'proverbs', 'ohabolana', 'ohab'] },
  { bookNumber: 250, shortName: 'Eccl', longName: 'Ecclésiaste', testament: 'OT', aliases: ['ecclesiaste', 'eccl', 'ec', 'ecc', 'ecclesiastes', 'mpitoriteny'] },
  { bookNumber: 260, shortName: 'Cant', longName: 'Cantique des Cantiques', testament: 'OT', aliases: ['cantiquedescantiques', 'cantique', 'cant', 'ct', 'song', 'sos', 'tononkira'] },
  { bookNumber: 290, shortName: 'És', longName: 'Ésaïe', testament: 'OT', aliases: ['esaie', 'es', 'isa', 'isaiah', 'isaia'] },
  { bookNumber: 300, shortName: 'Jér', longName: 'Jérémie', testament: 'OT', aliases: ['jeremie', 'jer', 'jr', 'jeremiah', 'jeremia'] },
  { bookNumber: 310, shortName: 'Lam', longName: 'Lamentations', testament: 'OT', aliases: ['lamentations', 'lam', 'la', 'fitomaniana'] },
  { bookNumber: 330, shortName: 'Éz', longName: 'Ézéchiel', testament: 'OT', aliases: ['ezechiel', 'ez', 'ezek', 'ezekiel', 'ezekiela'] },
  { bookNumber: 340, shortName: 'Dan', longName: 'Daniel', testament: 'OT', aliases: ['daniel', 'dan', 'dn', 'daniela'] },
  { bookNumber: 350, shortName: 'Os', longName: 'Osée', testament: 'OT', aliases: ['osee', 'os', 'hos', 'hosea', 'hosea'] },
  { bookNumber: 360, shortName: 'Joël', longName: 'Joël', testament: 'OT', aliases: ['joel', 'jl', 'joela'] },
  { bookNumber: 370, shortName: 'Am', longName: 'Amos', testament: 'OT', aliases: ['amos', 'am', 'amosa'] },
  { bookNumber: 380, shortName: 'Abd', longName: 'Abdias', testament: 'OT', aliases: ['abdias', 'abd', 'ob', 'obad', 'obadiah', 'obadia'] },
  { bookNumber: 390, shortName: 'Jon', longName: 'Jonas', testament: 'OT', aliases: ['jonas', 'jon', 'jonah', 'jona'] },
  { bookNumber: 400, shortName: 'Mic', longName: 'Michée', testament: 'OT', aliases: ['michee', 'mic', 'mi', 'micah', 'mika'] },
  { bookNumber: 410, shortName: 'Nah', longName: 'Nahum', testament: 'OT', aliases: ['nahum', 'nah', 'na', 'nahoma'] },
  { bookNumber: 420, shortName: 'Hab', longName: 'Habakuk', testament: 'OT', aliases: ['habakuk', 'hab', 'habakkuk', 'habakoka'] },
  { bookNumber: 430, shortName: 'Soph', longName: 'Sophonie', testament: 'OT', aliases: ['sophonie', 'soph', 'zeph', 'zephaniah', 'zefania'] },
  { bookNumber: 440, shortName: 'Agg', longName: 'Aggée', testament: 'OT', aliases: ['aggee', 'agg', 'hag', 'haggai', 'hagay'] },
  { bookNumber: 450, shortName: 'Zach', longName: 'Zacharie', testament: 'OT', aliases: ['zacharie', 'zach', 'zec', 'zech', 'zechariah', 'zakaria'] },
  { bookNumber: 460, shortName: 'Mal', longName: 'Malachie', testament: 'OT', aliases: ['malachie', 'mal', 'malachi', 'malakia'] },
  { bookNumber: 470, shortName: 'Mt', longName: 'Matthieu', testament: 'NT', aliases: ['matthieu', 'matt', 'mt', 'mat', 'matthew', 'matio'] },
  { bookNumber: 480, shortName: 'Mc', longName: 'Marc', testament: 'NT', aliases: ['marc', 'mc', 'mk', 'mark', 'marka'] },
  { bookNumber: 490, shortName: 'Lc', longName: 'Luc', testament: 'NT', aliases: ['luc', 'lc', 'lk', 'luke', 'lioka'] },
  { bookNumber: 500, shortName: 'Jn', longName: 'Jean', testament: 'NT', aliases: ['jean', 'jn', 'joh', 'john', 'jaona', 'j'] },
  { bookNumber: 510, shortName: 'Act', longName: 'Actes', testament: 'NT', aliases: ['actes', 'act', 'ac', 'acts', 'asan', 'asannyapostoly'] },
  { bookNumber: 520, shortName: 'Rom', longName: 'Romains', testament: 'NT', aliases: ['romains', 'rom', 'rm', 'ro', 'romans', 'romana'] },
  { bookNumber: 530, shortName: '1 Cor', longName: '1 Corinthiens', testament: 'NT', aliases: ['1corinthiens', '1cor', '1co', '1corinthians', 'ikorintiana', '1korintiana'] },
  { bookNumber: 540, shortName: '2 Cor', longName: '2 Corinthiens', testament: 'NT', aliases: ['2corinthiens', '2cor', '2co', '2corinthians', 'iikorintiana', '2korintiana'] },
  { bookNumber: 550, shortName: 'Gal', longName: 'Galates', testament: 'NT', aliases: ['galates', 'gal', 'ga', 'galatians', 'galatiana'] },
  { bookNumber: 560, shortName: 'Éph', longName: 'Éphésiens', testament: 'NT', aliases: ['ephesiens', 'eph', 'ep', 'ephesians', 'efesiana'] },
  { bookNumber: 570, shortName: 'Phil', longName: 'Philippiens', testament: 'NT', aliases: ['philippiens', 'phil', 'ph', 'php', 'philippians', 'filipiana'] },
  { bookNumber: 580, shortName: 'Col', longName: 'Colossiens', testament: 'NT', aliases: ['colossiens', 'col', 'colossians', 'kolosiana'] },
  { bookNumber: 590, shortName: '1 Th', longName: '1 Thessaloniciens', testament: 'NT', aliases: ['1thessaloniciens', '1thess', '1th', '1thessalonians', 'itesaloniana', '1tesaloniana'] },
  { bookNumber: 600, shortName: '2 Th', longName: '2 Thessaloniciens', testament: 'NT', aliases: ['2thessaloniciens', '2thess', '2th', '2thessalonians', 'iitesaloniana', '2tesaloniana'] },
  { bookNumber: 610, shortName: '1 Tim', longName: '1 Timothée', testament: 'NT', aliases: ['1timothee', '1tim', '1ti', '1timothy', 'itimoty', '1timoty'] },
  { bookNumber: 620, shortName: '2 Tim', longName: '2 Timothée', testament: 'NT', aliases: ['2timothee', '2tim', '2ti', '2timothy', 'iitimoty', '2timoty'] },
  { bookNumber: 630, shortName: 'Tite', longName: 'Tite', testament: 'NT', aliases: ['tite', 'tit', 'tt', 'titus', 'titosy'] },
  { bookNumber: 640, shortName: 'Phm', longName: 'Philémon', testament: 'NT', aliases: ['philemon', 'phm', 'phlm', 'filemona'] },
  { bookNumber: 650, shortName: 'Héb', longName: 'Hébreux', testament: 'NT', aliases: ['hebreux', 'heb', 'he', 'hebrews', 'hebreo'] },
  { bookNumber: 660, shortName: 'Jac', longName: 'Jacques', testament: 'NT', aliases: ['jacques', 'jac', 'ja', 'jas', 'james', 'jakoba'] },
  { bookNumber: 670, shortName: '1 Pi', longName: '1 Pierre', testament: 'NT', aliases: ['1pierre', '1pi', '1p', '1pe', '1pet', '1peter', 'ipetera', '1petera'] },
  { bookNumber: 680, shortName: '2 Pi', longName: '2 Pierre', testament: 'NT', aliases: ['2pierre', '2pi', '2p', '2pe', '2pet', '2peter', 'iipetera', '2petera'] },
  { bookNumber: 690, shortName: '1 Jn', longName: '1 Jean', testament: 'NT', aliases: ['1jean', '1jn', '1j', '1john', 'ijaona', '1jaona'] },
  { bookNumber: 700, shortName: '2 Jn', longName: '2 Jean', testament: 'NT', aliases: ['2jean', '2jn', '2j', '2john', 'iijaona', '2jaona'] },
  { bookNumber: 710, shortName: '3 Jn', longName: '3 Jean', testament: 'NT', aliases: ['3jean', '3jn', '3j', '3john', 'iiijaona', '3jaona'] },
  { bookNumber: 720, shortName: 'Jude', longName: 'Jude', testament: 'NT', aliases: ['jude', 'jud', 'jd', 'joda'] },
  { bookNumber: 730, shortName: 'Apoc', longName: 'Apocalypse', testament: 'NT', aliases: ['apocalypse', 'apoc', 'ap', 'rev', 'revelation', 'apokalypsy'] },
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

export function getCanonicalBook(bookNumber: number): CanonicalBookInfo | undefined {
  return CANONICAL_BY_NUMBER.get(bookNumber);
}

export function resolveBookNumberByName(nameOrAbbrev: string, fallbackIndex?: number): number {
  const norm = normalizeBibleText(nameOrAbbrev);
  if (norm) {
    const exact = CANONICAL_BOOKS.find(
      (b) =>
        normalizeBibleText(b.longName) === norm ||
        normalizeBibleText(b.shortName) === norm ||
        b.aliases.includes(norm)
    );
    if (exact) return exact.bookNumber;

    const prefix = CANONICAL_BOOKS.find(
      (b) =>
        normalizeBibleText(b.longName).startsWith(norm) ||
        b.aliases.some((a) => a.startsWith(norm) && norm.length >= 2)
    );
    if (prefix) return prefix.bookNumber;
  }

  if (typeof fallbackIndex === 'number' && fallbackIndex >= 0 && fallbackIndex < CANONICAL_BOOKS.length) {
    return CANONICAL_BOOKS[fallbackIndex].bookNumber;
  }
  return 1000 + (fallbackIndex ?? 0) * 10;
}

export function cleanVerseText(raw: string): { text: string; heading?: string } {
  let heading: string | undefined;
  let working = String(raw || '');

  // Extract MyBible section headings <n>[...]</n> or <n>...</n>
  working = working.replace(/<n>([\s\S]*?)<\/n>/gi, (_, inner: string) => {
    const cleanedHeading = inner.replace(/<[^>]+>/g, '').replace(/^\s*\[|\]\s*$/g, '').trim();
    if (cleanedHeading) {
      heading = heading ? `${heading} · ${cleanedHeading}` : cleanedHeading;
    }
    return ' ';
  });

  // Remove Strong's tags and footnotes content completely
  working = working.replace(/<S>[\s\S]*?<\/S>/gi, '');
  working = working.replace(/<f>[\s\S]*?<\/f>/gi, '');
  working = working.replace(/<m>[\s\S]*?<\/m>/gi, '');

  // Remove remaining markup tags
  working = working.replace(/<pb\s*\/?>/gi, ' ');
  working = working.replace(/<br\s*\/?>/gi, ' ');
  working = working.replace(/<[^>]+>/g, '');

  // Decode basic HTML entities
  working = working
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  const text = working.replace(/\s+/g, ' ').trim();
  return heading ? { text, heading } : { text };
}

function finalizeBibleData(
  meta: { name: string; description: string; language: string; format: string },
  rawBooks: Map<number, { shortName: string; longName: string }>,
  rawVerses: ParsedBibleVerse[]
): ParsedBibleData {
  const chapterSets = new Map<number, Set<number>>();
  const verses: ParsedBibleVerse[] = [];

  for (const v of rawVerses) {
    if (!v.text) continue;
    verses.push(v);
    let set = chapterSets.get(v.bookNumber);
    if (!set) {
      set = new Set<number>();
      chapterSets.set(v.bookNumber, set);
    }
    set.add(v.chapter);
  }

  verses.sort(
    (a, b) => a.bookNumber - b.bookNumber || a.chapter - b.chapter || a.verse - b.verse
  );

  const books: ParsedBibleBook[] = Array.from(chapterSets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([bookNumber, chSet]) => {
      const canonical = CANONICAL_BY_NUMBER.get(bookNumber);
      const provided = rawBooks.get(bookNumber);
      return {
        bookNumber,
        shortName: provided?.shortName || canonical?.shortName || `L${bookNumber}`,
        longName: provided?.longName || canonical?.longName || `Livre ${bookNumber}`,
        testament: canonical?.testament || (bookNumber >= 470 ? 'NT' : 'OT'),
        chapterCount: Math.max(...Array.from(chSet), 1),
      };
    });

  if (verses.length === 0) {
    throw new Error('Aucun verset biblique valide trouvé dans ce fichier JSON.');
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

function getRowObjects(table: {
  columns?: Array<string | { name?: string }>;
  rows?: unknown[][];
}): Record<string, unknown>[] {
  const cols = Array.isArray(table.columns) ? table.columns : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const colNames = cols.map((col) =>
    typeof col === 'string'
      ? col
      : col && typeof col === 'object' && typeof col.name === 'string'
        ? col.name
        : ''
  );
  return rows.map((row) => {
    const obj: Record<string, unknown> = {};
    colNames.forEach((colName, i) => {
      if (colName) obj[colName] = row[i];
    });
    return obj;
  });
}

export function parseBibleJsonObject(raw: unknown, fallbackName = 'Bible importée'): ParsedBibleData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Format JSON non reconnu : un objet ou tableau JSON est attendu.');
  }

  // Format 1: SQLiteStudio / MyBible JSON export ({ type: 'database', name, objects: [...] })
  if (
    !Array.isArray(raw) &&
    'objects' in raw &&
    Array.isArray((raw as { objects: unknown }).objects)
  ) {
    const db = raw as {
      name?: string;
      objects: Array<{
        type?: string;
        name?: string;
        columns?: Array<string | { name?: string }>;
        rows?: unknown[][];
      }>;
    };
    const booksTable = db.objects.find((o) => o.type === 'table' && o.name === 'books');
    const infoTable = db.objects.find((o) => o.type === 'table' && o.name === 'info');
    const versesTable = db.objects.find((o) => o.type === 'table' && o.name === 'verses');

    if (versesTable && Array.isArray(versesTable.rows)) {
      const infoMap = new Map<string, string>();
      if (infoTable) {
        for (const row of getRowObjects(infoTable)) {
          const k = String(row.name ?? '').toLowerCase();
          const v = String(row.value ?? '');
          if (k) infoMap.set(k, v);
        }
      }

      const rawBooks = new Map<number, { shortName: string; longName: string }>();
      if (booksTable) {
        for (const row of getRowObjects(booksTable)) {
          const num = Number(row.book_number);
          if (!Number.isFinite(num)) continue;
          rawBooks.set(num, {
            shortName: String(row.short_name ?? ''),
            longName: String(row.long_name ?? ''),
          });
        }
      }

      const rawVerses: ParsedBibleVerse[] = [];
      for (const row of getRowObjects(versesTable)) {
        const bookNumber = Number(row.book_number);
        const chapter = Number(row.chapter);
        const verse = Number(row.verse);
        if (!Number.isFinite(bookNumber) || !Number.isFinite(chapter) || !Number.isFinite(verse)) continue;
        const cleaned = cleanVerseText(String(row.text ?? ''));
        if (!cleaned.text) continue;
        rawVerses.push({
          bookNumber,
          chapter,
          verse,
          text: cleaned.text,
          ...(cleaned.heading ? { heading: cleaned.heading } : {}),
        });
      }

      return finalizeBibleData(
        {
          name: String(db.name || fallbackName),
          description: infoMap.get('description') || '',
          language: infoMap.get('language') || 'fr',
          format: 'MyBible / SQLiteStudio JSON',
        },
        rawBooks,
        rawVerses
      );
    }
  }

  // Format 2: Structured { name?, books: [{ name, abbrev?, book_number?, chapters: [...] }] }
  if (
    !Array.isArray(raw) &&
    'books' in raw &&
    Array.isArray((raw as { books: unknown }).books)
  ) {
    const doc = raw as {
      name?: string;
      description?: string;
      language?: string;
      books: Array<Record<string, unknown>>;
    };
    const rawBooks = new Map<number, { shortName: string; longName: string }>();
    const rawVerses: ParsedBibleVerse[] = [];

    doc.books.forEach((b, bIdx) => {
      const name = String(b.long_name || b.name || b.book || '');
      const abbrev = String(b.short_name || b.abbrev || name.slice(0, 4));
      const num = Number.isFinite(Number(b.book_number))
        ? Number(b.book_number)
        : resolveBookNumberByName(name || abbrev, bIdx);

      rawBooks.set(num, { shortName: abbrev, longName: name });
      const chapters = b.chapters;
      if (!Array.isArray(chapters)) return;

      chapters.forEach((ch, cIdx) => {
        if (Array.isArray(ch)) {
          ch.forEach((vText, vIdx) => {
            const cleaned = cleanVerseText(String(vText ?? ''));
            if (cleaned.text) {
              rawVerses.push({
                bookNumber: num,
                chapter: cIdx + 1,
                verse: vIdx + 1,
                text: cleaned.text,
                ...(cleaned.heading ? { heading: cleaned.heading } : {}),
              });
            }
          });
        } else if (ch && typeof ch === 'object') {
          const chObj = ch as { chapter?: number | string; verses?: unknown[] };
          const chNum = Number(chObj.chapter ?? cIdx + 1);
          if (!Array.isArray(chObj.verses)) return;
          chObj.verses.forEach((v, vIdx) => {
            if (typeof v === 'string') {
              const cleaned = cleanVerseText(v);
              if (cleaned.text) {
                rawVerses.push({
                  bookNumber: num,
                  chapter: chNum,
                  verse: vIdx + 1,
                  text: cleaned.text,
                  ...(cleaned.heading ? { heading: cleaned.heading } : {}),
                });
              }
            } else if (v && typeof v === 'object') {
              const vObj = v as { verse?: number | string; text?: string };
              const vNum = Number(vObj.verse ?? vIdx + 1);
              const cleaned = cleanVerseText(String(vObj.text ?? ''));
              if (cleaned.text) {
                rawVerses.push({
                  bookNumber: num,
                  chapter: chNum,
                  verse: vNum,
                  text: cleaned.text,
                  ...(cleaned.heading ? { heading: cleaned.heading } : {}),
                });
              }
            }
          });
        }
      });
    });

    return finalizeBibleData(
      {
        name: doc.name || fallbackName,
        description: doc.description || '',
        language: doc.language || 'fr',
        format: 'Livres / Chapitres JSON',
      },
      rawBooks,
      rawVerses
    );
  }

  // Format 3: Array of books with chapters: [[string]] (Thiago Bodruk style)
  if (
    Array.isArray(raw) &&
    raw.length > 0 &&
    typeof raw[0] === 'object' &&
    raw[0] !== null &&
    'chapters' in raw[0]
  ) {
    return parseBibleJsonObject(
      { name: fallbackName, books: raw },
      fallbackName
    );
  }

  // Format 4: Flat array of verses [{ book_number?/book/book_name, chapter, verse, text }]
  if (
    Array.isArray(raw) &&
    raw.length > 0 &&
    typeof raw[0] === 'object' &&
    raw[0] !== null &&
    'chapter' in raw[0] &&
    'verse' in raw[0] &&
    'text' in raw[0]
  ) {
    const rawBooks = new Map<number, { shortName: string; longName: string }>();
    const rawVerses: ParsedBibleVerse[] = [];

    for (const item of raw as Array<Record<string, unknown>>) {
      const bookName = String(item.book_name || item.book || item.name || '');
      const num = Number.isFinite(Number(item.book_number))
        ? Number(item.book_number)
        : resolveBookNumberByName(bookName);
      if (!rawBooks.has(num) && bookName) {
        rawBooks.set(num, { shortName: bookName.slice(0, 5), longName: bookName });
      }
      const chapter = Number(item.chapter);
      const verse = Number(item.verse);
      if (!Number.isFinite(chapter) || !Number.isFinite(verse)) continue;
      const cleaned = cleanVerseText(String(item.text ?? ''));
      if (cleaned.text) {
        rawVerses.push({
          bookNumber: num,
          chapter,
          verse,
          text: cleaned.text,
          ...(cleaned.heading ? { heading: cleaned.heading } : {}),
        });
      }
    }

    return finalizeBibleData(
      {
        name: fallbackName,
        description: '',
        language: 'fr',
        format: 'Tableau de versets JSON',
      },
      rawBooks,
      rawVerses
    );
  }

  // Format 5: Nested object map { "Genèse": { "1": { "1": "..." } } }
  if (!Array.isArray(raw)) {
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > 0 && typeof entries[0][1] === 'object' && entries[0][1] !== null) {
      const rawBooks = new Map<number, { shortName: string; longName: string }>();
      const rawVerses: ParsedBibleVerse[] = [];
      entries.forEach(([bookName, chaptersObj], bIdx) => {
        if (!chaptersObj || typeof chaptersObj !== 'object' || Array.isArray(chaptersObj)) return;
        const num = resolveBookNumberByName(bookName, bIdx);
        rawBooks.set(num, { shortName: bookName.slice(0, 5), longName: bookName });
        for (const [chKey, versesObj] of Object.entries(chaptersObj as Record<string, unknown>)) {
          const chNum = Number(chKey);
          if (!Number.isFinite(chNum) || !versesObj || typeof versesObj !== 'object') continue;
          for (const [vKey, vVal] of Object.entries(versesObj as Record<string, unknown>)) {
            const vNum = Number(vKey);
            if (!Number.isFinite(vNum) || typeof vVal !== 'string') continue;
            const cleaned = cleanVerseText(vVal);
            if (cleaned.text) {
              rawVerses.push({
                bookNumber: num,
                chapter: chNum,
                verse: vNum,
                text: cleaned.text,
                ...(cleaned.heading ? { heading: cleaned.heading } : {}),
              });
            }
          }
        }
      });

      if (rawVerses.length > 0) {
        return finalizeBibleData(
          {
            name: fallbackName,
            description: '',
            language: 'fr',
            format: 'Dictionnaire imbriqué JSON',
          },
          rawBooks,
          rawVerses
        );
      }
    }
  }

  throw new Error(
    'Format JSON de Bible non reconnu. Consultez le guide des formats compatibles (MyBible/SQLiteStudio, Livres/Chapitres, Tableau de versets ou Dictionnaire imbriqué).'
  );
}

export async function parseBibleJsonFile(file: File): Promise<ParsedBibleData> {
  const text = await file.text();
  const parsed = JSON.parse(text) as unknown;
  const fallbackName = file.name.replace(/\.json$/i, '').replace(/[_-]+/g, ' ').trim() || 'Bible importée';
  return parseBibleJsonObject(parsed, fallbackName);
}

export async function parseBibleJsonFromUrl(url: string, fallbackName: string): Promise<ParsedBibleData> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Impossible de charger le fichier Bible (${res.status}).`);
  }
  const parsed = (await res.json()) as unknown;
  return parseBibleJsonObject(parsed, fallbackName);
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

  // Matches: "1 Cor 13:4-7", "Jean 3.16", "Ps 23", "Genèse 1:1"
  const match = trimmed.match(/^([1-3]?\s*[A-Za-zÀ-ÿ]+)\s+(\d+)(?:[:.,\s]+(\d+)(?:\s*[-–]\s*(\d+))?)?$/);
  if (!match) return null;

  const [, rawBook, chStr, vStartStr, vEndStr] = match;
  const norm = normalizeBibleText(rawBook);
  const chapter = Number(chStr);
  if (!Number.isFinite(chapter) || chapter < 1) return null;

  // Match against the active Bible's book names first, then canonical aliases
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

export interface BibleSearchHit {
  bookNumber: number;
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
}

export function searchInBible(
  bible: ParsedBibleData,
  query: string,
  scope: 'all' | 'OT' | 'NT' | number = 'all',
  maxResults = 80
): BibleSearchHit[] {
  const normQuery = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (normQuery.length < 2) return [];

  const bookMap = new Map<number, ParsedBibleBook>(bible.books.map((b) => [b.bookNumber, b]));
  const hits: BibleSearchHit[] = [];

  for (const v of bible.verses) {
    const book = bookMap.get(v.bookNumber);
    if (!book) continue;
    if (scope === 'OT' && book.testament !== 'OT') continue;
    if (scope === 'NT' && book.testament !== 'NT') continue;
    if (typeof scope === 'number' && v.bookNumber !== scope) continue;

    const hay = v.text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (hay.includes(normQuery)) {
      hits.push({
        bookNumber: v.bookNumber,
        bookName: book.longName,
        chapter: v.chapter,
        verse: v.verse,
        text: v.text,
      });
      if (hits.length >= maxResults) break;
    }
  }
  return hits;
}
