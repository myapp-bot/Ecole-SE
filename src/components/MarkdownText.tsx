import { Fragment, type ReactNode } from 'react';

function renderInline(text: string, keyPrefix: string) {
  const parts: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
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
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
          {token.slice(2, -2)}
        </strong>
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
          className="px-1.5 py-0.5 text-[0.9em] rounded bg-[#F0ECE4] dark:bg-[#23272F] font-mono"
        >
          {token.slice(1, -1)}
        </code>
      );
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

export function MarkdownText({ text, className = '' }: { text: string; className?: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let keyCounter = 0;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyCounter++}`} className="space-y-1.5 pl-5 list-disc my-2">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item, `li-${keyCounter}-${i}`)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('### ')) {
      flushList();
      blocks.push(
        <h4
          key={`h4-${keyCounter++}`}
          className="font-serif text-lg font-semibold text-[#1C1917] dark:text-[#F2EFEA] mt-4 mb-1.5"
        >
          {renderInline(line.slice(4), `h4-${keyCounter}`)}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      flushList();
      blocks.push(
        <h3
          key={`h3-${keyCounter++}`}
          className="font-serif text-xl font-semibold text-[#1C1917] dark:text-[#F2EFEA] mt-4 mb-1.5"
        >
          {renderInline(line.slice(3), `h3-${keyCounter}`)}
        </h3>
      );
    } else if (line.startsWith('# ')) {
      flushList();
      blocks.push(
        <h3
          key={`h1-${keyCounter++}`}
          className="font-serif text-2xl font-semibold text-[#1C1917] dark:text-[#F2EFEA] mt-4 mb-2"
        >
          {renderInline(line.slice(2), `h1-${keyCounter}`)}
        </h3>
      );
    } else if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
    } else if (/^\d+\.\s+/.test(line)) {
      listItems.push(line.replace(/^\d+\.\s+/, ''));
    } else {
      flushList();
      blocks.push(
        <p key={`p-${keyCounter++}`} className="leading-relaxed my-2">
          {renderInline(line, `p-${keyCounter}`)}
        </p>
      );
    }
  }
  flushList();

  return (
    <div className={`text-sm text-[#3F3A35] dark:text-[#D5D0C7] ${className}`}>
      {blocks.map((b, i) => (
        <Fragment key={i}>{b}</Fragment>
      ))}
    </div>
  );
}
