import { useEffect, useMemo, useState } from 'react';
import { ArrowDownAZ, ListOrdered, Settings2 } from 'lucide-react';
import type { ParsedBibleBook, ParsedBibleVerse } from '../lib/types';

interface MySwordNavModalProps {
  open: boolean;
  books: ParsedBibleBook[];
  verses: ParsedBibleVerse[];
  initialBookNumber: number;
  initialChapter: number;
  initialVerse: number;
  onSelect: (bookNumber: number, chapter: number, verse: number) => void;
  onOpenSettings?: () => void;
  onClose: () => void;
}

const QUICK_JUMPS: { label: string; bookNumber: number }[] = [
  { label: 'Gen', bookNumber: 10 },
  { label: '1Ro', bookNumber: 110 },
  { label: 'Psa', bookNumber: 230 },
  { label: 'Osé', bookNumber: 350 },
  { label: 'Mat', bookNumber: 470 },
  { label: 'Col', bookNumber: 580 },
  { label: 'Apo', bookNumber: 730 },
];

export function MySwordNavModal({
  open,
  books,
  verses,
  initialBookNumber,
  initialChapter,
  initialVerse,
  onSelect,
  onOpenSettings,
  onClose,
}: MySwordNavModalProps) {
  const [range, setRange] = useState<'all' | 'OT' | 'NT'>('all');
  const [sortAlpha, setSortAlpha] = useState(false);
  const [selectedBookNum, setSelectedBookNum] = useState(initialBookNumber);
  const [selectedChapter, setSelectedChapter] = useState(initialChapter);
  const [selectedVerse, setSelectedVerse] = useState(initialVerse || 1);

  useEffect(() => {
    if (!open) return;
    setSelectedBookNum(initialBookNumber);
    setSelectedChapter(initialChapter);
    setSelectedVerse(initialVerse || 1);
    setRange('all');
    window.setTimeout(() => {
      document.getElementById(`ms-book-${initialBookNumber}`)?.scrollIntoView({ block: 'center' });
      document.getElementById(`ms-ch-${initialChapter}`)?.scrollIntoView({ block: 'center' });
      document.getElementById(`ms-v-${initialVerse || 1}`)?.scrollIntoView({ block: 'center' });
    }, 60);
  }, [open, initialBookNumber, initialChapter, initialVerse]);

  const filteredBooks = useMemo(() => {
    const base =
      range === 'all' ? books : books.filter((b) => b.testament === range);
    if (sortAlpha) {
      return [...base].sort((a, b) => a.longName.localeCompare(b.longName, 'fr'));
    }
    return [...base].sort((a, b) => a.bookNumber - b.bookNumber);
  }, [books, range, sortAlpha]);

  const activeBook = useMemo(
    () => books.find((b) => b.bookNumber === selectedBookNum) || filteredBooks[0] || books[0],
    [books, filteredBooks, selectedBookNum]
  );

  const chapterList = useMemo(() => {
    const count = activeBook?.chapterCount || 1;
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [activeBook]);

  const verseList = useMemo(() => {
    if (!activeBook) return [1];
    const nums = verses
      .filter((v) => v.bookNumber === activeBook.bookNumber && v.chapter === selectedChapter)
      .map((v) => v.verse);
    if (nums.length === 0) return [1];
    return Array.from(new Set(nums)).sort((a, b) => a - b);
  }, [verses, activeBook, selectedChapter]);

  if (!open) return null;

  const handleQuickJump = (targetBookNum: number) => {
    const found = books.find((b) => b.bookNumber === targetBookNum);
    if (!found) return;
    setRange('all');
    setSelectedBookNum(found.bookNumber);
    setSelectedChapter(1);
    setSelectedVerse(1);
    window.setTimeout(() => {
      document.getElementById(`ms-book-${found.bookNumber}`)?.scrollIntoView({
        block: 'start',
        behavior: 'smooth',
      });
    }, 20);
  };

  const handleConfirm = () => {
    if (!activeBook) return;
    onSelect(activeBook.bookNumber, selectedChapter, selectedVerse);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#2C2C2C] text-[#F5F5F5]">
      {/* MySword-style top header */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 bg-[#4A616C] px-3 text-white shadow-sm">
        <span className="truncate text-[11px] font-semibold uppercase tracking-[0.06em]">
          Navigation Bible
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.04em] hover:bg-white/15 sm:text-[11px]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Préférences</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSortAlpha((s) => !s)}
            className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.04em] hover:bg-white/15 sm:text-[11px]"
            title="Basculer ordre canonique / alphabétique"
          >
            {sortAlpha ? (
              <ListOrdered className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownAZ className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {sortAlpha ? 'Canonique' : 'Ordre de livre'}
            </span>
          </button>
        </div>
      </header>

      {/* Column labels row */}
      <div className="grid shrink-0 grid-cols-[64px_minmax(0,1fr)_56px_54px] border-b border-white/15 bg-[#3A3A3A] text-center text-[11px] font-medium text-white/85 sm:grid-cols-[84px_minmax(0,1fr)_78px_74px]">
        <div className="truncate border-r border-white/10 px-1 py-1">Interv.</div>
        <div className="border-r border-white/10 px-2 py-1">Livre</div>
        <div className="border-r border-white/10 px-1 py-1">Chap.</div>
        <div className="px-1 py-1">Verset</div>
      </div>

      {/* 4-column picker body */}
      <div className="grid min-h-0 flex-1 grid-cols-[64px_minmax(0,1fr)_56px_54px] sm:grid-cols-[84px_minmax(0,1fr)_78px_74px]">
        {/* Col 1: Intervalle & Sauter */}
        <div className="flex flex-col overflow-y-auto border-r border-white/15 bg-[#2A2A2A]">
          {([
            ['all', 'Tout'],
            ['OT', 'AT'],
            ['NT', 'NT'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              className={`shrink-0 cursor-pointer border-b border-white/10 px-2 py-2 text-left text-[12px] font-medium transition ${
                range === id ? 'bg-[#EE6E3E] font-semibold text-white' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}

          <div className="border-b border-white/10 bg-[#252525] px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white/60">
            Sauter
          </div>
          {QUICK_JUMPS.map((j) => {
            const exists = books.some((b) => b.bookNumber === j.bookNumber);
            if (!exists) return null;
            return (
              <button
                key={j.label}
                type="button"
                onClick={() => handleQuickJump(j.bookNumber)}
                className="shrink-0 cursor-pointer border-b border-white/10 px-2 py-2 text-left text-[12px] text-white/85 hover:bg-white/10 hover:text-white"
              >
                {j.label}
              </button>
            );
          })}
        </div>

        {/* Col 2: Books */}
        <div className="overflow-y-auto border-r border-white/15 bg-[#2E2E2E]">
          {filteredBooks.map((bk) => {
            const active = activeBook?.bookNumber === bk.bookNumber;
            return (
              <button
                key={bk.bookNumber}
                id={`ms-book-${bk.bookNumber}`}
                type="button"
                onClick={() => {
                  setSelectedBookNum(bk.bookNumber);
                  setSelectedChapter(1);
                  setSelectedVerse(1);
                }}
                className={`block w-full cursor-pointer truncate border-b border-white/10 px-2.5 py-1.5 text-left text-[13px] leading-snug transition ${
                  active ? 'bg-[#EE6E3E] font-semibold text-white' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                {bk.longName}
              </button>
            );
          })}
        </div>

        {/* Col 3: Chapters */}
        <div className="overflow-y-auto border-r border-white/15 bg-[#2C2C2C]">
          {chapterList.map((ch) => {
            const active = selectedChapter === ch;
            return (
              <button
                key={ch}
                id={`ms-ch-${ch}`}
                type="button"
                onClick={() => {
                  setSelectedChapter(ch);
                  setSelectedVerse(1);
                }}
                className={`block w-full cursor-pointer border-b border-white/10 px-1 py-1.5 text-center text-[13px] leading-snug tabular-nums transition ${
                  active ? 'bg-[#EE6E3E] font-semibold text-white' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>

        {/* Col 4: Verses */}
        <div className="overflow-y-auto bg-[#292929]">
          {verseList.map((v) => {
            const active = selectedVerse === v;
            return (
              <button
                key={v}
                id={`ms-v-${v}`}
                type="button"
                onClick={() => setSelectedVerse(v)}
                className={`block w-full cursor-pointer border-b border-white/10 px-1 py-1.5 text-center text-[13px] leading-snug tabular-nums transition ${
                  active ? 'bg-[#EE6E3E] font-semibold text-white' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                {v}
              </button>
            );
          })}
        </div>
      </div>

      {/* MySword bottom confirm bar */}
      <footer className="grid shrink-0 grid-cols-2 border-t-2 border-[#7EA92B] bg-[#364D58] pb-[env(safe-area-inset-bottom)] text-white">
        <button
          type="button"
          onClick={handleConfirm}
          className="cursor-pointer border-r border-white/15 px-3 py-2.5 text-center text-xs font-bold uppercase tracking-[0.04em] hover:bg-white/10 sm:text-[13px]"
        >
          <div>SÉLECTIONNER</div>
          <div className="truncate text-[11px] font-semibold opacity-95">
            {activeBook?.longName.toUpperCase()} {selectedChapter}:{selectedVerse}
          </div>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer px-3 py-2.5 text-center text-xs font-bold uppercase tracking-[0.05em] hover:bg-white/10 sm:text-[13px]"
        >
          ANNULER
        </button>
      </footer>
    </div>
  );
}
