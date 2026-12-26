import type { AppSection, JournalTab, SermonTransferPayload, VerseHandoff } from './types';

export type HandoffTarget =
  | 'bibleStudies'
  | 'preaching'
  | 'sermonNotes'
  | 'meditation'
  | 'dialogue'
  | 'instructions'
  | 'affirmations';

export interface HandoffEventDetail {
  target: HandoffTarget;
  payload: VerseHandoff;
}

export interface BibleReturnTarget {
  section: AppSection;
  journalTab?: JournalTab;
  label: string;
}

export interface OpenBibleRefDetail {
  bookNumber?: number;
  chapter?: number;
  verse?: number;
  reference: string;
}

const HANDOFF_EVENT = 'ese:content-handoff';
const SERMON_TRANSFER_EVENT = 'ese:sermon-transfer';
const OPEN_BIBLE_REF_EVENT = 'ese:open-bible-ref';

export function dispatchContentHandoff(target: HandoffTarget, payload: VerseHandoff): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<HandoffEventDetail>(HANDOFF_EVENT, {
      detail: { target, payload },
    })
  );
}

export function subscribeContentHandoff(
  handler: (detail: HandoffEventDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (e: Event) => {
    const custom = e as CustomEvent<HandoffEventDetail>;
    if (custom.detail?.target && custom.detail?.payload) {
      handler(custom.detail);
    }
  };
  window.addEventListener(HANDOFF_EVENT, listener);
  return () => window.removeEventListener(HANDOFF_EVENT, listener);
}

export function dispatchSermonTransfer(payload: SermonTransferPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<SermonTransferPayload>(SERMON_TRANSFER_EVENT, { detail: payload })
  );
}

export function subscribeSermonTransfer(
  handler: (payload: SermonTransferPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (e: Event) => {
    const custom = e as CustomEvent<SermonTransferPayload>;
    if (custom.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(SERMON_TRANSFER_EVENT, listener);
  return () => window.removeEventListener(SERMON_TRANSFER_EVENT, listener);
}

export function dispatchOpenBibleRef(detail: OpenBibleRefDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<OpenBibleRefDetail>(OPEN_BIBLE_REF_EVENT, { detail })
  );
}

export function subscribeOpenBibleRef(
  handler: (detail: OpenBibleRefDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (e: Event) => {
    const custom = e as CustomEvent<OpenBibleRefDetail>;
    if (custom.detail?.reference || custom.detail?.bookNumber) {
      handler(custom.detail);
    }
  };
  window.addEventListener(OPEN_BIBLE_REF_EVENT, listener);
  return () => window.removeEventListener(OPEN_BIBLE_REF_EVENT, listener);
}

export function formatClickableBibleRef(
  reference: string,
  bookNumber?: number,
  chapter?: number,
  verseStart?: number,
  versionName?: string
): string {
  const cleanRef = reference.trim();
  if (!cleanRef) return '';
  const cleanVer = (versionName || '').trim();
  const displayRef =
    cleanVer && !cleanRef.toLowerCase().includes(cleanVer.toLowerCase())
      ? `${cleanRef} (${cleanVer})`
      : cleanRef;
  if (bookNumber && chapter) {
    return `[${displayRef}](bible://${bookNumber}/${chapter}/${verseStart || 1})`;
  }
  return `[${displayRef}](bible://ref/${encodeURIComponent(cleanRef)})`;
}

export function formatVerseInsertSnippet(handoff: VerseHandoff): string {
  const link = formatClickableBibleRef(
    handoff.reference,
    handoff.bookNumber,
    handoff.chapter,
    handoff.verseStart,
    handoff.versionName
  );
  if (handoff.insertMode === 'ref_only' || !handoff.text.trim()) {
    return link;
  }
  return `« ${handoff.text.trim()} » — ${link}`;
}
