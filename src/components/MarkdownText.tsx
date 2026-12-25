import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { BookOpen } from 'lucide-react';
import { getTypographyCss, useTypographyPrefs, type TypographyPrefs } from '../lib/formattingPrefs';
import { parseBibleReferenceString } from '../lib/bibleStudies';
import { dispatchOpenBibleRef } from '../lib/handoff';

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function parseBibleHref(url: string, label: string): {
  bookNumber?: number;
  chapter?: number;
  verse?: number;
  reference: string;
} | null {
  const trimmed = url.trim();
  if (!trimmed.startsWith('bible://')) return null;
  const rest = trimmed.slice('bible://'.length);
  const coord = rest.match(/^(\d+)\/(\d+)(?:\/(\d+))?$/);
  if (coord) {
    return {
      bookNumber: Number(coord[1]),
      chapter: Number(coord[2]),
      verse: coord[3] ? Number(coord[3]) : undefined,
      reference: label,
    };
  }
  const rawRef = rest.startsWith('ref/') ? decodeURIComponent(rest.slice(4)) : decodeURIComponent(rest);
  const parsed = parseBibleReferenceString(rawRef || label);
  if (parsed) {
    return {
      bookNumber: parsed.bookNumber,
      chapter: parsed.chapter,
      verse: parsed.verseStart,
      reference: rawRef || label,
    };
  }
  return { reference: rawRef || label };
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex =
    /(\*\*[^*]+\*\*|==[^=]+==|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  let idx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];

    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-[var(--app-ink)]"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('==') && token.endsWith('==')) {
      parts.push(
        <mark
          key={`${keyPrefix}-hl-${idx}`}
          className="rounded px-1 py-0.5 text-[var(--app-ink)]"
          style={{ backgroundColor: 'color-mix(in srgb, var(--app-gold) 28%, transparent)' }}
        >
          {token.slice(2, -2)}
        </mark>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded border border-[var(--app-border)] bg-[var(--app-surface-muted)] px-1.5 py-0.5 font-mono text-[0.88em] text-[var(--app-ink)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const bibleTarget = parseBibleHref(linkMatch[2], linkMatch[1]);
        if (bibleTarget) {
          parts.push(
            <button
              key={`${keyPrefix}-bref-${idx}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dispatchOpenBibleRef(bibleTarget);
              }}
              title={`Ouvrir ${bibleTarget.reference} dans la Bible`}
              className="mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-1.5 py-0.5 align-baseline font-sans text-[0.86em] font-semibold text-[var(--app-accent)] transition hover:border-[var(--app-accent)] hover:underline"
            >
              <BookOpen className="h-3 w-3 shrink-0" />
              <span>{linkMatch[1]}</span>
            </button>
          );
        } else if (isSafeHref(linkMatch[2])) {
          parts.push(
            <a
              key={`${keyPrefix}-a-${idx}`}
              href={linkMatch[2]}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--app-accent)] underline decoration-[var(--app-accent)]/40 underline-offset-2 hover:decoration-[var(--app-accent)]"
            >
              {linkMatch[1]}
            </a>
          );
        } else {
          parts.push(token);
        }
      } else {
        parts.push(token);
      }
    }

    lastIndex = match.index + token.length;
    idx += 1;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function splitTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return cleaned.split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

/**
 * Lightly splits dense inline numbered sections (e.g. "1. **Titre** — ... 2. **Titre** — ...")
 * into structured Markdown blocks so older saved infographics/mindmaps read clearly.
 */
function preprocessStructuredMarkdown(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  // Split inline " : 1. " or ". 2. " only when followed by a bold/uppercase heading pattern
  let out = normalized.replace(
    /(:\s*|\.\s+)(\d{1,2}\.\s+(?:\*\*[^*]{2,80}\*\*|[A-ZÉÈÊÀÂÎÏÔÙÛÇ][^\n.:]{2,60}\s+[—–-]))/g,
    (_, lead: string, heading: string) => {
      const prefix = lead.trim() === ':' ? ':\n\n' : '.\n\n';
      return `${prefix}### ${heading.trim()}`;
    }
  );
  // Also split leading numbered bold sections at start of a line when fused with body text
  out = out.replace(
    /^(\d{1,2}\.\s+\*\*[^*]{2,80}\*\*\s*(?:[—–:-]\s*)?)(?=\S)/gm,
    (_, lead: string) => `### ${lead.replace(/[—–:-]\s*$/, '').trim()}\n`
  );
  return out;
}

interface MarkdownTextProps {
  text: string;
  className?: string;
  prefsOverride?: Partial<TypographyPrefs>;
  ignoreGlobalPrefs?: boolean;
  compact?: boolean;
  autoStructure?: boolean;
}

export function MarkdownText({
  text,
  className = '',
  prefsOverride,
  ignoreGlobalPrefs = false,
  compact = false,
  autoStructure = false,
}: MarkdownTextProps) {
  const [globalPrefs] = useTypographyPrefs();
  const effectivePrefs: TypographyPrefs | null = ignoreGlobalPrefs
    ? null
    : { ...globalPrefs, ...(prefsOverride || {}) };

  const typoStyle: CSSProperties | undefined = effectivePrefs
    ? (() => {
        const css = getTypographyCss(effectivePrefs);
        return {
          fontFamily: css.fontFamily,
          fontSize: compact ? `${Math.max(12, effectivePrefs.fontSize - 1.5)}px` : css.fontSize,
          lineHeight: css.lineHeight,
          textAlign: css.textAlign,
        };
      })()
    : undefined;

  const sourceText = autoStructure ? preprocessStructuredMarkdown(text) : text;
  const lines = sourceText.split('\n');
  const blocks: ReactNode[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let listItems: { text: string; depth: number }[] = [];
  let quoteLines: string[] = [];
  let tableRows: string[] = [];
  let keyCounter = 0;

  const flushList = () => {
    if (listItems.length > 0 && listType) {
      const k = keyCounter++;
      if (listType === 'ol') {
        blocks.push(
          <ol key={`ol-${k}`} className="my-2.5 list-decimal space-y-1.5 pl-5 marker:text-[var(--app-gold)]">
            {listItems.map((item, i) => (
              <li
                key={i}
                className="pl-0.5"
                style={item.depth > 0 ? { marginLeft: `${Math.min(item.depth, 3) * 16}px` } : undefined}
              >
                {renderInline(item.text, `oli-${k}-${i}`)}
              </li>
            ))}
          </ol>
        );
      } else {
        blocks.push(
          <ul key={`ul-${k}`} className="my-2.5 list-disc space-y-1.5 pl-5 marker:text-[var(--app-gold)]">
            {listItems.map((item, i) => (
              <li
                key={i}
                className={item.depth > 0 ? 'list-[circle] pl-0.5 text-[0.95em]' : 'pl-0.5'}
                style={item.depth > 0 ? { marginLeft: `${Math.min(item.depth, 3) * 16}px` } : undefined}
              >
                {renderInline(item.text, `uli-${k}-${i}`)}
              </li>
            ))}
          </ul>
        );
      }
      listItems = [];
      listType = null;
    }
  };

  const flushQuote = () => {
    if (quoteLines.length > 0) {
      const k = keyCounter++;
      blocks.push(
        <blockquote
          key={`q-${k}`}
          className="my-3 border-l-2 border-[var(--app-gold)]/70 bg-[var(--app-surface-muted)]/60 py-2.5 pl-4 pr-3 font-serif text-[1.06em] italic text-[var(--app-ink)]"
        >
          {quoteLines.map((q, i) => (
            <p key={i} className={i > 0 ? 'mt-1.5' : ''}>
              {renderInline(q, `bq-${k}-${i}`)}
            </p>
          ))}
        </blockquote>
      );
      quoteLines = [];
    }
  };

  const flushTable = () => {
    if (tableRows.length === 0) return;
    const k = keyCounter++;
    const hasHeader = tableRows.length >= 2 && isTableSeparator(tableRows[1]);
    const headers = hasHeader ? splitTableRow(tableRows[0]) : null;
    const bodyRows = (hasHeader ? tableRows.slice(2) : tableRows)
      .filter((r) => !isTableSeparator(r))
      .map(splitTableRow);

    blocks.push(
      <div
        key={`tbl-${k}`}
        className="my-3 w-full overflow-x-auto rounded-lg border border-[var(--app-border)]"
      >
        <table className="w-full min-w-[260px] border-collapse text-left text-[0.9em]">
          {headers && (
            <thead className="bg-[var(--app-surface-muted)] text-[var(--app-ink)]">
              <tr>
                {headers.map((h, i) => (
                  <th
                    key={i}
                    className="border-b border-[var(--app-border)] px-3 py-2 font-semibold"
                  >
                    {renderInline(h, `th-${k}-${i}`)}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {bodyRows.map((row, ri) => (
              <tr
                key={ri}
                className="border-b border-[var(--app-border)] last:border-b-0"
              >
                {row.map((cell, ci) => (
                  <td key={ci} className="px-3 py-2 align-top">
                    {renderInline(cell, `td-${k}-${ri}-${ci}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableRows = [];
  };

  const flushAll = () => {
    flushList();
    flushQuote();
    flushTable();
  };

  for (const rawLine of lines) {
    const indentMatch = rawLine.match(/^(\s+)/);
    const indentDepth = indentMatch ? Math.floor(indentMatch[1].replace(/\t/g, '  ').length / 2) : 0;
    const line = rawLine.trim();
    if (!line) {
      flushAll();
      continue;
    }

    if (line.includes('|') && (line.startsWith('|') || /[^|]+\|[^|]+/.test(line))) {
      flushList();
      flushQuote();
      tableRows.push(line);
      continue;
    } else if (tableRows.length > 0) {
      flushTable();
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushAll();
      blocks.push(
        <hr
          key={`hr-${keyCounter++}`}
          className="my-4 border-0 border-t border-[var(--app-border)]"
        />
      );
    } else if (line.startsWith('#### ')) {
      flushAll();
      const k = keyCounter++;
      blocks.push(
        <h5
          key={`h5-${k}`}
          className="mt-3.5 mb-1 text-[0.95em] font-semibold uppercase tracking-[0.06em] text-[var(--app-gold)]"
        >
          {renderInline(line.slice(5), `h5-${k}`)}
        </h5>
      );
    } else if (line.startsWith('### ')) {
      flushAll();
      const k = keyCounter++;
      blocks.push(
        <h4
          key={`h4-${k}`}
          className="mt-4 mb-1.5 font-serif text-[1.18em] font-semibold leading-snug text-[var(--app-ink)]"
        >
          {renderInline(line.slice(4), `h4-${k}`)}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      flushAll();
      const k = keyCounter++;
      blocks.push(
        <h3
          key={`h3-${k}`}
          className="mt-5 mb-2 border-b border-[var(--app-border)]/70 pb-1 font-serif text-[1.32em] font-semibold leading-snug text-[var(--app-ink)]"
        >
          {renderInline(line.slice(3), `h3-${k}`)}
        </h3>
      );
    } else if (line.startsWith('# ')) {
      flushAll();
      const k = keyCounter++;
      blocks.push(
        <h2
          key={`h2-${k}`}
          className="mt-5 mb-2 font-serif text-[1.52em] font-semibold leading-tight text-[var(--app-ink)]"
        >
          {renderInline(line.slice(2), `h2-${k}`)}
        </h2>
      );
    } else if (line.startsWith('>')) {
      flushList();
      quoteLines.push(line.replace(/^>\s?/, ''));
    } else if (/^[-*•]\s+/.test(line)) {
      flushQuote();
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push({ text: line.replace(/^[-*•]\s+/, ''), depth: indentDepth });
    } else if (/^\d+\.\s+/.test(line)) {
      flushQuote();
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push({ text: line.replace(/^\d+\.\s+/, ''), depth: indentDepth });
    } else {
      flushAll();
      const k = keyCounter++;
      blocks.push(
        <p key={`p-${k}`} className="my-2 break-words">
          {renderInline(line, `p-${k}`)}
        </p>
      );
    }
  }
  flushAll();

  return (
    <div
      style={typoStyle}
      className={`min-w-0 break-words text-[var(--app-ink)]/90 ${className}`}
    >
      {blocks.map((b, i) => (
        <Fragment key={i}>{b}</Fragment>
      ))}
    </div>
  );
}
