import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { getTypographyCss, useTypographyPrefs, type TypographyPrefs } from '../lib/formattingPrefs';

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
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
      if (linkMatch && isSafeHref(linkMatch[2])) {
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

interface MarkdownTextProps {
  text: string;
  className?: string;
  prefsOverride?: Partial<TypographyPrefs>;
  ignoreGlobalPrefs?: boolean;
  compact?: boolean;
}

export function MarkdownText({
  text,
  className = '',
  prefsOverride,
  ignoreGlobalPrefs = false,
  compact = false,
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

  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let listItems: string[] = [];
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
              <li key={i} className="pl-0.5">
                {renderInline(item, `oli-${k}-${i}`)}
              </li>
            ))}
          </ol>
        );
      } else {
        blocks.push(
          <ul key={`ul-${k}`} className="my-2.5 list-disc space-y-1.5 pl-5 marker:text-[var(--app-gold)]">
            {listItems.map((item, i) => (
              <li key={i} className="pl-0.5">
                {renderInline(item, `uli-${k}-${i}`)}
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
      listItems.push(line.replace(/^[-*•]\s+/, ''));
    } else if (/^\d+\.\s+/.test(line)) {
      flushQuote();
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(line.replace(/^\d+\.\s+/, ''));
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
