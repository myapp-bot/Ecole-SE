import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Compass,
  Feather,
  Flame,
  Headphones,
  Heart,
  MessageCircle,
  Mic,
  Newspaper,
  Repeat,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { loadArticles, type ChristianArticle } from '../lib/articles';
import { loadBibleStudies, type BibleStudyNotebook } from '../lib/bibleStudies';
import {
  loadGoalActionPlans,
  loadHabits,
  type GoalActionPlansMap,
  type HabitItem,
} from '../lib/goalExtras';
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
  icon:
    | 'goal'
    | 'gratitude'
    | 'dialogue'
    | 'prayer'
    | 'testimony'
    | 'book'
    | 'bible'
    | 'bibleStudy'
    | 'sermon'
    | 'sermonNote'
    | 'meditation'
    | 'affirmation'
    | 'habit'
    | 'article';
}

export function GlobalSearchModal({ open, onClose, onNavigate }: GlobalSearchModalProps) {
  const {
    goals,
    gratitude,
    dialogues,
    divineInstructions,
    prayers,
    testimonies,
    books,
    bibleNotes,
    sermons,
    sermonNotes,
    meditations,
    affirmations,
  } = useWorkspace();
  const { language } = useLanguage();
  const [query, setQuery] = useState('');
  const [studies, setStudies] = useState<BibleStudyNotebook[]>([]);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [articles, setArticles] = useState<ChristianArticle[]>([]);
  const [goalPlans, setGoalPlans] = useState<GoalActionPlansMap>({});

  useEffect(() => {
    if (open) {
      setStudies(loadBibleStudies());
      setHabits(loadHabits());
      setArticles(loadArticles());
      setGoalPlans(loadGoalActionPlans());
    }
  }, [open]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchHit[] = [];
    const mg = language === 'mg';

    for (const st of studies) {
      if (
        !q ||
        st.title.toLowerCase().includes(q) ||
        st.reference.toLowerCase().includes(q) ||
        st.theme.toLowerCase().includes(q) ||
        st.observation.toLowerCase().includes(q) ||
        st.interpretation.toLowerCase().includes(q) ||
        st.freeNotes.toLowerCase().includes(q)
      ) {
        out.push({
          id: `bs-${st.id}`,
          kind: mg ? 'Fandalinana Baiboly' : 'Étude biblique',
          title: st.title || st.reference || (mg ? 'Fandalinana' : 'Étude sans titre'),
          subtitle:
            [st.reference, st.theme].filter(Boolean).join(' · ') ||
            (st.updatedAt || st.createdAt || '').slice(0, 10),
          icon: 'bibleStudy',
          action: () => onNavigate('bibleStudies'),
        });
      }
    }
    for (const h of habits) {
      if (
        !q ||
        h.title.toLowerCase().includes(q) ||
        h.category.toLowerCase().includes(q) ||
        (h.notes || '').toLowerCase().includes(q) ||
        (h.unit || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `hab-${h.id}`,
          kind: mg ? 'Fahazarana' : 'Habitude',
          title: h.title,
          subtitle: [h.category, `${h.checkedDates.length}×`].filter(Boolean).join(' · '),
          icon: 'habit',
          action: () => onNavigate('habits'),
        });
      }
    }
    for (const art of articles) {
      if (
        !q ||
        art.title.toLowerCase().includes(q) ||
        (art.author || '').toLowerCase().includes(q) ||
        (art.platform || '').toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        (art.tags || '').toLowerCase().includes(q) ||
        (art.scriptureRef || '').toLowerCase().includes(q) ||
        art.content.toLowerCase().includes(q)
      ) {
        out.push({
          id: `art-${art.id}`,
          kind: mg ? 'Lahatsoratra kristiana' : 'Article chrétien',
          title: art.title,
          subtitle: [art.author, art.platform, art.category].filter(Boolean).join(' · '),
          icon: 'article',
          action: () => onNavigate('articles'),
        });
      }
    }
    for (const g of goals) {
      const plan = goalPlans[g.id];
      const planMatch =
        plan &&
        ((plan.why || '').toLowerCase().includes(q) ||
          (plan.how || '').toLowerCase().includes(q) ||
          (plan.obstacles || '').toLowerCase().includes(q) ||
          (plan.accountability || '').toLowerCase().includes(q) ||
          (plan.reward || '').toLowerCase().includes(q) ||
          (plan.tasks || []).some((tk) => tk.title.toLowerCase().includes(q)));
      if (
        !q ||
        g.title.toLowerCase().includes(q) ||
        (g.description || '').toLowerCase().includes(q) ||
        planMatch
      ) {
        out.push({
          id: `g-${g.id}`,
          kind: mg ? 'Tanjona' : 'Objectif',
          title: g.title,
          subtitle:
            g.description ||
            plan?.why ||
            `${g.currentValue}/${g.targetValue} ${g.unit || ''}`,
          icon: 'goal',
          action: () => onNavigate('goals'),
        });
      }
    }
    for (const gr of gratitude) {
      if (!q || gr.thanks.toLowerCase().includes(q) || (gr.blessings || '').toLowerCase().includes(q)) {
        out.push({
          id: `gr-${gr.id}`,
          kind: mg ? 'Fisaorana' : 'Gratitude',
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
          kind: mg ? 'Resaka roa tonta' : 'Dialogue à deux voies',
          title: d.title,
          subtitle: `${d.date}${d.scriptureRef ? ` · ${d.scriptureRef}` : ''}`,
          icon: 'dialogue',
          action: () => onNavigate('journals', 'dialogue'),
        });
      }
    }
    for (const di of divineInstructions) {
      if (
        !q ||
        di.title.toLowerCase().includes(q) ||
        di.instruction.toLowerCase().includes(q) ||
        (di.scriptureRef || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: `di-${di.id}`,
          kind: mg ? 'Toromarika azo' : 'Instruction divine',
          title: di.title,
          subtitle: `${di.date}${di.scriptureRef ? ` · ${di.scriptureRef}` : ''}`,
          icon: 'goal',
          action: () => onNavigate('journals', 'instructions'),
        });
      }
    }
    for (const p of prayers) {
      if (!q || p.title.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q)) {
        out.push({
          id: `p-${p.id}`,
          kind: mg ? 'Vavaka & Fanelanelanana' : 'Prières & Intercession',
          title: p.title,
          subtitle: p.category,
          icon: 'prayer',
          action: () => onNavigate('prayers'),
        });
      }
    }
    for (const t of testimonies) {
      if (!q || t.title.toLowerCase().includes(q) || t.content.toLowerCase().includes(q)) {
        out.push({
          id: `t-${t.id}`,
          kind: mg ? 'Fijoroana vavolombelona' : 'Témoignage',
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
          kind: mg ? 'Boky' : 'Livre EPUB',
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
          kind: mg ? 'Naoty Baiboly' : 'Note biblique',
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
          kind: mg ? 'Toriteny' : 'Prédication',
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
          kind: mg ? 'Naoty toriteny' : 'Note de sermon',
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
          kind: mg ? 'Fisaintsainana' : 'Méditation',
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
          kind: mg ? 'Fanambarana' : 'Déclaration',
          title: a.title,
          subtitle: `${a.category}${a.scriptureRef ? ` · ${a.scriptureRef}` : ''}`,
          icon: 'affirmation',
          action: () => onNavigate('affirmations'),
        });
      }
    }

    return out.slice(0, 28);
  }, [
    query,
    studies,
    habits,
    articles,
    goalPlans,
    goals,
    gratitude,
    dialogues,
    divineInstructions,
    prayers,
    testimonies,
    books,
    bibleNotes,
    sermons,
    sermonNotes,
    meditations,
    affirmations,
    onNavigate,
    language,
  ]);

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
      case 'bibleStudy':
        return <BookOpenCheck className={cls} />;
      case 'sermon':
        return <Mic className={cls} />;
      case 'sermonNote':
        return <Headphones className={cls} />;
      case 'meditation':
        return <Sparkles className={cls} />;
      case 'affirmation':
        return <Flame className={cls} />;
      case 'habit':
        return <Repeat className={cls} />;
      case 'article':
        return <Newspaper className={cls} />;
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
            placeholder={
              language === 'mg'
                ? 'Hitady ao amin’ny tanjona, fandalinana, vavaka ary boky…'
                : 'Rechercher dans vos études, objectifs, journaux, prières et livres…'
            }
            className="flex-1 bg-transparent text-sm text-[#1C1917] dark:text-[#F2EFEA] placeholder:text-[#8A847C] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'mg' ? 'Hanakatona' : 'Fermer la recherche'}
            className="p-1 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-[#ECE7DF] dark:divide-[#262B33]">
          {hits.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#57534E] dark:text-[#A6A29A]">
              {language === 'mg'
                ? `Tsy misy valiny ho an’ny « ${query} ».`
                : `Aucun résultat trouvé pour « ${query} ».`}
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
