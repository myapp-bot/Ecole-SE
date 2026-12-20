import { useMemo, useState } from 'react';
import { BookMarked, BookOpen, Compass, Feather, Flame, Headphones, Heart, MessageCircle, Mic, Search, Sparkles, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppSection, JournalTab } from '../lib/types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (section: AppSection, journalTab?: JournalTab, bookId?: string) => void;
}

interface SearchHit {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  action: () => void;
  icon: 'goal' | 'gratitude' | 'dialogue' | 'prayer' | 'testimony' | 'book' | 'bible' | 'sermon' | 'sermonNote' | 'meditation' | 'affirmation';
}

export function GlobalSearchModal({ open, onClose, onNavigate }: GlobalSearchModalProps) {
  const { goals, gratitude, dialogues, prayers, testimonies, books, bibleNotes, sermons, sermonNotes, meditations, affirmations } = useWorkspace();
  const [query, setQuery] = useState('');

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchHit[] = [];

    for (const g of goals) {
      if (!q || g.title.toLowerCase().includes(q) || (g.description || '').toLowerCase().includes(q)) {
        out.push({
          id: `g-${g.id}`,
          kind: 'Objectif',
          title: g.title,
          subtitle: g.description || `${g.currentValue}/${g.targetValue} ${g.unit || ''}`,
          icon: 'goal',
          action: () => onNavigate('goals'),
        });
      }
    }
    for (const gr of gratitude) {
      if (!q || gr.thanks.toLowerCase().includes(q) || (gr.blessings || '').toLowerCase().includes(q)) {
        out.push({
          id: `gr-${gr.id}`,
          kind: 'Gratitude',
          title: gr.thanks.slice(0, 72),
          subtitle: gr.date,
          icon: 'gratitude',
          action: () => onNavigate('journals', 'gratitude'),
        });
      }
    }
    for (const d of dialogues) {
      if (
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.prayerPart.toLowerCase().includes(q) ||
        (d.scriptureRef || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `d-${d.id}`,
          kind: 'Dialogue à deux voies',
          title: d.title,
          subtitle: `${d.date}${d.scriptureRef ? ` · ${d.scriptureRef}` : ''}`,
          icon: 'dialogue',
          action: () => onNavigate('journals', 'dialogue'),
        });
      }
    }
    for (const p of prayers) {
      if (!q || p.title.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q)) {
        out.push({
          id: `p-${p.id}`,
          kind: 'Prière',
          title: p.title,
          subtitle: p.category,
          icon: 'prayer',
          action: () => onNavigate('journals', 'prayers'),
        });
      }
    }
    for (const t of testimonies) {
      if (!q || t.title.toLowerCase().includes(q) || t.content.toLowerCase().includes(q)) {
        out.push({
          id: `t-${t.id}`,
          kind: 'Témoignage',
          title: t.title,
          subtitle: `${t.category} · ${t.date}`,
          icon: 'testimony',
          action: () => onNavigate('journals', 'testimonies'),
        });
      }
    }
    for (const b of books) {
      if (!q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)) {
        out.push({
          id: `b-${b.id}`,
          kind: 'Livre EPUB',
          title: b.title,
          subtitle: b.author,
          icon: 'book',
          action: () => onNavigate('library', undefined, b.id),
        });
      }
    }
    for (const bn of bibleNotes) {
      if (
        !q ||
        bn.refLabel.toLowerCase().includes(q) ||
        (bn.note || '').toLowerCase().includes(q) ||
        bn.textSnapshot.toLowerCase().includes(q)
      ) {
        out.push({
          id: `bn-${bn.id}`,
          kind: 'Note biblique',
          title: bn.refLabel,
          subtitle: bn.note || bn.textSnapshot.slice(0, 80),
          icon: 'bible',
          action: () => onNavigate('bible'),
        });
      }
    }
    for (const s of sermons) {
      if (
        !q ||
        s.title.toLowerCase().includes(q) ||
        (s.scriptureRef || '').toLowerCase().includes(q) ||
        (s.centralIdea || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `s-${s.id}`,
          kind: 'Prédication',
          title: s.title,
          subtitle: s.scriptureRef || `${s.targetMinutes} min`,
          icon: 'sermon',
          action: () => onNavigate('preaching'),
        });
      }
    }
    for (const sn of sermonNotes) {
      if (
        !q ||
        sn.title.toLowerCase().includes(q) ||
        (sn.speaker || '').toLowerCase().includes(q) ||
        (sn.tags || '').toLowerCase().includes(q) ||
        (sn.notes || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `sn-${sn.id}`,
          kind: 'Note de sermon',
          title: sn.title,
          subtitle: [sn.speaker, sn.category].filter(Boolean).join(' · '),
          icon: 'sermonNote',
          action: () => onNavigate('sermonNotes'),
        });
      }
    }
    for (const m of meditations) {
      if (
        !q ||
        m.title.toLowerCase().includes(q) ||
        (m.scriptureRef || '').toLowerCase().includes(q) ||
        (m.intention || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `m-${m.id}`,
          kind: 'Méditation',
          title: m.title,
          subtitle: m.scriptureRef || `${m.durationMin} min`,
          icon: 'meditation',
          action: () => onNavigate('meditation'),
        });
      }
    }

    for (const a of affirmations) {
      if (
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.statement.toLowerCase().includes(q) ||
        (a.visualization || '').toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.scriptureRef || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `aff-${a.id}`,
          kind: 'Déclaration',
          title: a.title,
          subtitle: `${a.category}${a.scriptureRef ? ` · ${a.scriptureRef}` : ''}`,
          icon: 'affirmation',
          action: () => onNavigate('affirmations'),
        });
      }
    }

    return out.slice(0, 24);
  }, [query, goals, gratitude, dialogues, prayers, testimonies, books, bibleNotes, sermons, sermonNotes, meditations, affirmations, onNavigate]);

  if (!open) return null;

  const renderIcon = (icon: SearchHit['icon']) => {
    const cls = 'w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] shrink-0';
    switch (icon) {
      case 'goal':
        return <Compass className={cls} />;
      case 'gratitude':
        return <Heart className={cls} />;
      case 'dialogue':
        return <Feather className={cls} />;
      case 'prayer':
        return <MessageCircle className={cls} />;
      case 'testimony':
        return <Sparkles className={cls} />;
      case 'book':
        return <BookOpen className={cls} />;
      case 'bible':
        return <BookMarked className={cls} />;
      case 'sermon':
        return <Mic className={cls} />;
      case 'sermonNote':
        return <Headphones className={cls} />;
      case 'meditation':
        return <Sparkles className={cls} />;
      case 'affirmation':
        return <Flame className={cls} />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E4DFD6] dark:border-[#2A2F38]">
          <Search className="w-4 h-4 text-[#57534E] dark:text-[#A6A29A]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher dans vos objectifs, journaux, prières et livres…"
            className="flex-1 bg-transparent text-sm text-[#1C1917] dark:text-[#F2EFEA] placeholder:text-[#8A847C] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la recherche"
            className="p-1 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-[#ECE7DF] dark:divide-[#262B33]">
          {hits.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#57534E] dark:text-[#A6A29A]">
              Aucun résultat trouvé pour « {query} ».
            </p>
          ) : (
            hits.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  h.action();
                  onClose();
                }}
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#F5F2EC] dark:hover:bg-[#21252C] transition-colors cursor-pointer"
              >
                {renderIcon(h.icon)}
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[#1C1917] dark:text-[#F2EFEA] truncate">{h.title}</p>
                  <p className="text-xs text-[#57534E] dark:text-[#A6A29A] truncate">
                    {h.kind} · {h.subtitle}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
