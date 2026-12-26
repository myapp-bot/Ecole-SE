import { useMemo, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { NoteFullscreenPrintModal } from '../../components/NoteFullscreenPrintModal';
import { computeGratitudeStreak, formatFrenchDate, todayIso } from '../../lib/constants';
import type { ExportableNoteDocument } from '../../lib/noteExport';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { GratitudeEntry } from '../../lib/types';

export function GratitudeTab() {
  const { gratitude, saveGratitude, removeGratitude, showToast } = useWorkspace();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<GratitudeEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);

  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const [date, setDate] = useState(todayIso());
  const [thanks, setThanks] = useState('');
  const [blessings, setBlessings] = useState('');
  const [positiveEvents, setPositiveEvents] = useState('');
  const [answeredPrayers, setAnsweredPrayers] = useState('');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [personalNote, setPersonalNote] = useState('');

  const datesSet = useMemo(() => new Set(gratitude.map((g) => g.date)), [gratitude]);
  const streak = useMemo(() => computeGratitudeStreak(gratitude.map((g) => g.date)), [gratitude]);

  const monthKey = `${calMonth.getFullYear()}-${String(calMonth.getMonth() + 1).padStart(2, '0')}`;
  const thisMonthCount = useMemo(
    () => gratitude.filter((g) => g.date.startsWith(monthKey)).length,
    [gratitude, monthKey]
  );

  const openNew = (prefillDate?: string) => {
    setEditing(null);
    setDate(prefillDate || todayIso());
    setThanks('');
    setBlessings('');
    setPositiveEvents('');
    setAnsweredPrayers('');
    setLessonsLearned('');
    setPersonalNote('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (entry: GratitudeEntry) => {
    setEditing(entry);
    setDate(entry.date);
    setThanks(entry.thanks);
    setBlessings(entry.blessings || '');
    setPositiveEvents(entry.positiveEvents || '');
    setAnsweredPrayers(entry.answeredPrayers || '');
    setLessonsLearned(entry.lessonsLearned || '');
    setPersonalNote(entry.personalNote || '');
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!thanks.trim()) {
      setFormError('Veuillez noter au moins un sujet de reconnaissance.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveGratitude(
        {
          date,
          thanks: thanks.trim(),
          blessings: blessings.trim(),
          positiveEvents: positiveEvents.trim(),
          answeredPrayers: answeredPrayers.trim(),
          lessonsLearned: lessonsLearned.trim(),
          personalNote: personalNote.trim(),
        },
        editing?.id
      );
      setShowForm(false);
      showToast(editing ? 'Note de gratitude mise à jour.' : 'Gratitude enregistrée.');
    } catch {
      setFormError('Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  // Calendar grid (Monday-first French week)
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [calMonth]);

  const filtered = gratitude.filter((entry) => {
    if (selectedDay && entry.date !== selectedDay) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [
      entry.thanks,
      entry.blessings,
      entry.positiveEvents,
      entry.answeredPrayers,
      entry.lessonsLearned,
      entry.personalNote,
    ]
      .filter(Boolean)
      .some((v) => v!.toLowerCase().includes(q));
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-6 text-sm">
          <div>
            <span className="text-[#57534E] dark:text-[#A6A29A] text-xs block">Série actuelle</span>
            <span className="font-serif text-2xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
              {streak} j
            </span>
          </div>
          <div>
            <span className="text-[#57534E] dark:text-[#A6A29A] text-xs block">Ce mois-ci</span>
            <span className="font-serif text-2xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
              {thisMonthCount}
            </span>
          </div>
          <div>
            <span className="text-[#57534E] dark:text-[#A6A29A] text-xs block">Total</span>
            <span className="font-serif text-2xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
              {gratitude.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openNew(selectedDay || undefined)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Écrire une gratitude</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {editing ? 'Modifier la note de gratitude' : 'Gratitude du jour'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Fermer"
              className="p-1.5 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
              Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
              Sujets de reconnaissance envers Dieu *
            </label>
            <textarea
              rows={3}
              value={thanks}
              onChange={(e) => setThanks(e.target.value)}
              maxLength={2000}
              placeholder="Pour quoi mon cœur est-il reconnaissant aujourd’hui ?"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Bénédictions reçues
              </label>
              <textarea
                rows={2}
                value={blessings}
                onChange={(e) => setBlessings(e.target.value)}
                maxLength={2000}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Événements positifs
              </label>
              <textarea
                rows={2}
                value={positiveEvents}
                onChange={(e) => setPositiveEvents(e.target.value)}
                maxLength={2000}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Prières exaucées
              </label>
              <textarea
                rows={2}
                value={answeredPrayers}
                onChange={(e) => setAnsweredPrayers(e.target.value)}
                maxLength={2000}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Leçons apprises
              </label>
              <textarea
                rows={2}
                value={lessonsLearned}
                onChange={(e) => setLessonsLearned(e.target.value)}
                maxLength={2000}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
              Note personnelle
            </label>
            <textarea
              rows={2}
              value={personalNote}
              onChange={(e) => setPersonalNote(e.target.value)}
              maxLength={2000}
              className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
            />
          </div>

          {formError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{formError}</p>}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        {/* Calendar sidebar */}
        <aside className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-serif text-lg capitalize text-[#1C1917] dark:text-[#F2EFEA]">
              {calMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Mois précédent"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                className="p-1 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Mois suivant"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                className="p-1 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-[#57534E] dark:text-[#A6A29A] mb-2">
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((iso, i) => {
              if (!iso) return <div key={i} className="h-8" />;
              const dayNum = Number(iso.split('-')[2]);
              const hasEntry = datesSet.has(iso);
              const isSelected = selectedDay === iso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDay(isSelected ? null : iso)}
                  className={`h-8 rounded-md text-xs tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316]'
                      : hasEntry
                        ? 'bg-[#8B6D3B]/18 text-[#1C1917] dark:bg-[#C4A56E]/25 dark:text-[#F2EFEA] font-medium'
                        : 'text-[#57534E] dark:text-[#A6A29A] hover:bg-[#F5F2EC] dark:hover:bg-[#22262D]'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {selectedDay && (
            <button
              type="button"
              onClick={() => setSelectedDay(null)}
              className="mt-4 w-full py-1.5 text-xs text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer"
            >
              Afficher toutes les dates
            </button>
          )}
        </aside>

        {/* Entries list */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#57534E] dark:text-[#A6A29A] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher dans vos notes de gratitude…"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-10 text-center">
              <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
                {selectedDay
                  ? `Aucune note enregistrée le ${formatFrenchDate(selectedDay)}.`
                  : 'Aucune note de gratitude pour le moment.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((entry) => (
                <article
                  key={entry.id}
                  className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-xs font-medium text-[#8B6D3B] dark:text-[#C4A56E] capitalize">
                      {formatFrenchDate(entry.date)}
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            title: `Gratitude · ${formatFrenchDate(entry.date)}`,
                            subtitle: 'Journal de gratitude',
                            categoryLabel: 'Gratitude',
                            dateLabel: formatFrenchDate(entry.date),
                            sections: [
                              { heading: 'Reconnaissances', content: entry.thanks },
                              ...(entry.blessings
                                ? [{ heading: 'Bénédictions', content: entry.blessings }]
                                : []),
                              ...(entry.positiveEvents
                                ? [{ heading: 'Événements positifs', content: entry.positiveEvents }]
                                : []),
                              ...(entry.answeredPrayers
                                ? [{ heading: 'Prières exaucées', content: entry.answeredPrayers }]
                                : []),
                            ],
                          })
                        }
                        aria-label="Plein écran / PDF / Image"
                        title="Plein écran / PDF / Image"
                        className="p-1.5 text-[#57534E] hover:text-[var(--app-accent)] dark:text-[#A6A29A] cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(entry)}
                        aria-label="Modifier"
                        className="p-1.5 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeGratitude(entry.id);
                          showToast('Note supprimée.');
                        }}
                        aria-label="Supprimer"
                        className="p-1.5 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-[#1C1917] dark:text-[#F2EFEA] leading-relaxed whitespace-pre-line">
                    {entry.thanks}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[#EFEBE3] dark:border-[#252A32] text-xs text-[#57534E] dark:text-[#A6A29A]">
                    {entry.blessings && (
                      <div>
                        <span className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Bénédictions : </span>
                        {entry.blessings}
                      </div>
                    )}
                    {entry.positiveEvents && (
                      <div>
                        <span className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Événements positifs : </span>
                        {entry.positiveEvents}
                      </div>
                    )}
                    {entry.answeredPrayers && (
                      <div>
                        <span className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Prières exaucées : </span>
                        {entry.answeredPrayers}
                      </div>
                    )}
                    {entry.lessonsLearned && (
                      <div>
                        <span className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Leçons apprises : </span>
                        {entry.lessonsLearned}
                      </div>
                    )}
                    {entry.personalNote && (
                      <div className="sm:col-span-2">
                        <span className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Note : </span>
                        {entry.personalNote}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
      <NoteFullscreenPrintModal
        open={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        doc={printDoc}
      />
    </div>
  );
}
