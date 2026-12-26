export interface NoteExportSection {
  heading?: string;
  content: string;
  isQuote?: boolean;
}

export interface ExportableNoteDocument {
  title: string;
  subtitle?: string;
  categoryLabel?: string;
  dateLabel?: string;
  metadata?: Array<{ label: string; value: string }>;
  sections: NoteExportSection[];
}

function stripMarkdownForCanvas(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\((bible:\/\/[^)]+|https?:\/\/[^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function buildPlainTextFromNoteDocument(doc: ExportableNoteDocument): string {
  const lines: string[] = [];
  if (doc.categoryLabel) lines.push(doc.categoryLabel.toUpperCase());
  lines.push(doc.title || 'Document');
  if (doc.subtitle) lines.push(doc.subtitle);
  if (doc.dateLabel) lines.push(doc.dateLabel);
  if (doc.metadata && doc.metadata.length > 0) {
    lines.push(doc.metadata.map((m) => `${m.label} : ${m.value}`).join(' · '));
  }
  lines.push('');
  for (const sec of doc.sections) {
    const cleanBody = stripMarkdownForCanvas(sec.content);
    if (!cleanBody) continue;
    if (sec.heading) lines.push(`— ${sec.heading} —`);
    lines.push(cleanBody);
    lines.push('');
  }
  return lines.join('\n').trim();
}

interface WrappedLine {
  text: string;
  font: string;
  color: string;
  lineHeight: number;
  indent?: number;
  isQuote?: boolean;
  isHeading?: boolean;
  extraSpaceBefore?: number;
}

function wrapParagraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.font = font;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) out.push(line);
      // Break extremely long words/URLs safely
      if (ctx.measureText(w).width > maxWidth) {
        let chunk = '';
        for (const ch of w) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            out.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        line = chunk;
      } else {
        line = w;
      }
    }
  }
  if (line) out.push(line);
  return out;
}

export async function renderNoteDocumentToPng(doc: ExportableNoteDocument): Promise<void> {
  const width = 1080;
  const padX = 76;
  const maxTextWidth = width - padX * 2;
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas non supporté.');

  const lines: WrappedLine[] = [];

  if (doc.categoryLabel) {
    lines.push({
      text: doc.categoryLabel.toUpperCase(),
      font: '700 18px system-ui, -apple-system, sans-serif',
      color: '#9A6B2F',
      lineHeight: 28,
    });
  }

  for (const tLine of wrapParagraph(
    mctx,
    doc.title || 'Sans titre',
    maxTextWidth,
    '700 40px Georgia, "Times New Roman", serif'
  )) {
    lines.push({
      text: tLine,
      font: '700 40px Georgia, "Times New Roman", serif',
      color: '#1C1917',
      lineHeight: 50,
    });
  }

  if (doc.subtitle) {
    for (const sLine of wrapParagraph(
      mctx,
      doc.subtitle,
      maxTextWidth,
      'italic 22px Georgia, "Times New Roman", serif'
    )) {
      lines.push({
        text: sLine,
        font: 'italic 22px Georgia, "Times New Roman", serif',
        color: '#57534E',
        lineHeight: 32,
        extraSpaceBefore: 6,
      });
    }
  }

  const metaParts: string[] = [];
  if (doc.dateLabel) metaParts.push(doc.dateLabel);
  for (const m of doc.metadata || []) {
    if (m.value.trim()) metaParts.push(`${m.label} : ${m.value.trim()}`);
  }
  if (metaParts.length > 0) {
    for (const mLine of wrapParagraph(
      mctx,
      metaParts.join('   ·   '),
      maxTextWidth,
      '500 18px system-ui, -apple-system, sans-serif'
    )) {
      lines.push({
        text: mLine,
        font: '500 18px system-ui, -apple-system, sans-serif',
        color: '#57534E',
        lineHeight: 28,
        extraSpaceBefore: 8,
      });
    }
  }

  lines.push({
    text: '___DIVIDER___',
    font: '400 12px system-ui',
    color: '#D6D0C4',
    lineHeight: 24,
    extraSpaceBefore: 14,
  });

  for (const sec of doc.sections) {
    const clean = stripMarkdownForCanvas(sec.content);
    if (!clean) continue;

    if (sec.heading) {
      lines.push({
        text: sec.heading.toUpperCase(),
        font: '700 17px system-ui, -apple-system, sans-serif',
        color: '#9A4D0D',
        lineHeight: 28,
        isHeading: true,
        extraSpaceBefore: 18,
      });
    }

    const rawParas = clean.split('\n');
    for (const rawP of rawParas) {
      const trimmed = rawP.trim();
      if (!trimmed) {
        lines.push({ text: '', font: '400 22px system-ui', color: '#1C1917', lineHeight: 16 });
        continue;
      }

      const isH = trimmed.startsWith('## ') || trimmed.startsWith('### ') || trimmed.startsWith('# ');
      const cleanedPara = trimmed.replace(/^#{1,4}\s+/, '');
      const font = isH
        ? '700 25px Georgia, "Times New Roman", serif'
        : sec.isQuote || trimmed.startsWith('>')
          ? 'italic 22px Georgia, "Times New Roman", serif'
          : '400 22px Georgia, "Times New Roman", serif';
      const color = isH ? '#1C1917' : sec.isQuote || trimmed.startsWith('>') ? '#3F3A34' : '#292524';
      const quoteMode = Boolean(sec.isQuote || trimmed.startsWith('>'));
      const textBody = trimmed.startsWith('>') ? cleanedPara.replace(/^>\s?/, '') : cleanedPara;
      const indent = quoteMode ? 24 : 0;

      for (const wl of wrapParagraph(mctx, textBody, maxTextWidth - indent, font)) {
        lines.push({
          text: wl,
          font,
          color,
          lineHeight: isH ? 36 : 33,
          indent,
          isQuote: quoteMode,
          extraSpaceBefore: isH ? 10 : 0,
        });
      }
    }
  }

  let totalHeight = 96;
  for (const ln of lines) {
    totalHeight += (ln.extraSpaceBefore || 0) + ln.lineHeight;
  }
  totalHeight += 96;

  const maxCanvasHeight = 14000;
  const finalHeight = Math.min(maxCanvasHeight, Math.max(540, totalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = finalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non supporté.');

  // Crisp editorial paper background
  ctx.fillStyle = '#FCF9F2';
  ctx.fillRect(0, 0, width, finalHeight);
  ctx.strokeStyle = '#E4DFD6';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, finalHeight - 48);

  // Subtle top accent bar
  ctx.fillStyle = '#9A6B2F';
  ctx.fillRect(padX, 56, 72, 4);

  let y = 94;
  ctx.textBaseline = 'top';
  for (const ln of lines) {
    if (y > finalHeight - 74) break;
    y += ln.extraSpaceBefore || 0;
    if (ln.text === '___DIVIDER___') {
      ctx.strokeStyle = '#DED7C8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, y + 8);
      ctx.lineTo(width - padX, y + 8);
      ctx.stroke();
      y += ln.lineHeight;
      continue;
    }
    if (ln.isQuote && ln.text) {
      ctx.fillStyle = '#C49A6C';
      ctx.fillRect(padX, y + 2, 4, ln.lineHeight - 6);
    }
    if (ln.text) {
      ctx.font = ln.font;
      ctx.fillStyle = ln.color;
      ctx.fillText(ln.text, padX + (ln.indent || 0), y);
    }
    y += ln.lineHeight;
  }

  // Editorial footer
  ctx.font = '500 15px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#8C8479';
  ctx.fillText('École du Saint-Esprit', padX, finalHeight - 54);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Génération PNG impossible.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slug = (doc.title || 'note').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase().slice(0, 60);
  a.download = `${slug || 'note'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
