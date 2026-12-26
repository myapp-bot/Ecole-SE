import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ExternalLink,
  Maximize2,
  Newspaper,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import type { ExportableNoteDocument } from '../lib/noteExport';
import {
  ARTICLE_SOURCE_LABELS,
  ARTICLE_STATUS_LABELS,
  DEFAULT_ARTICLE_CATEGORIES,
  isSafeArticleUrl,
  loadArticles,
  saveArticles,
  type ArticleReadStatus,
  type ArticleSourceType,
  type ChristianArticle,
} from '../lib/articles';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import { CategorySelect } from '../components/CategorySelect';
import { MarkdownText } from '../components/MarkdownText';
import { useBackOverlay } from '../lib/backNavigation';
import { formatFrenchDate, todayIso } from '../lib/constants';
import { useSectionCategories } from '../lib/customCategories';
import { EXTRAS_UPDATED_EVENT } from '../lib/extrasEvents';
import { dispatchOpenBibleRef, formatVerseInsertSnippet } from '../lib/handoff';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';

export function ArticlesView() {
  const { showToast } = useWorkspace();
  const { t } = useLanguage();
  const {
    categories,
    customCategories,
    hiddenDefaults,
    labelOverrides,
    getCategoryLabel,
    addCategory,
    renameCategory,
    removeCategory,
    restoreDefaults,
  } = useSectionCategories('articles', DEFAULT_ARTICLE_CATEGORIES);

  const [articles, setArticles] = useState<ChristianArticle[]>(() => loadArticles());

  useEffect(() => {
    const sync = () => setArticles(loadArticles());
    window.addEventListener(EXTRAS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(EXTRAS_UPDATED_EVENT, sync);
  }, []);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'fav' | ArticleReadStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | ArticleSourceType>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ChristianArticle | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const [viewing, setViewing] = useState<ChristianArticle | null>(null);
  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState<ArticleSourceType>('social');
  const [platform, setPlatform] = useState('Facebook');
  const [author, setAuthor] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState(DEFAULT_ARTICLE_CATEGORIES[0]);
  const [tags, setTags] = useState('');
  const [scriptureRef, setScriptureRef] = useState('');
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<ArticleReadStatus>('to_read');
  const [date, setDate] = useState(todayIso());
  const [formError, setFormError] = useState<string | null>(null);

  useBackOverlay('articles-form', showForm, 55, () => setShowForm(false));
  useBackOverlay('articles-view', viewing !== null, 58, () => setViewing(null));
  useBackOverlay('articles-verse-picker', versePickerOpen, 65, () => setVersePickerOpen(false));

  const persist = (next: ChristianArticle[]) => {
    setArticles(next);
    saveArticles(next);
  };

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setSourceType('social');
    setPlatform('Facebook');
    setAuthor('');
    setUrl('');
    setCategory(categories[0] || DEFAULT_ARTICLE_CATEGORIES[0]);
    setTags('');
    setScriptureRef('');
    setContent('');
    setStatus('to_read');
    setDate(todayIso());
    setPreviewMode(false);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (a: ChristianArticle) => {
    setEditing(a);
    setTitle(a.title);
    setSourceType(a.sourceType);
    setPlatform(a.platform || '');
    setAuthor(a.author || '');
    setUrl(a.url || '');
    setCategory(a.category);
    setTags(a.tags || '');
    setScriptureRef(a.scriptureRef || '');
    setContent(a.content);
    setStatus(a.status);
    setDate(a.date);
    setPreviewMode(false);
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Saisissez un titre pour cet article ou publication.');
      return;
    }
    const cleanUrl = url.trim();
    if (cleanUrl && !isSafeArticleUrl(cleanUrl)) {
      setFormError('Le lien doit commencer par https:// ou http://.');
      return;
    }
    const now = new Date().toISOString();
    if (editing) {
      const updated = articles.map((item) =>
        item.id === editing.id
          ? {
              ...item,
              title: title.trim(),
              sourceType,
              platform: platform.trim() || undefined,
              author: author.trim() || undefined,
              url: cleanUrl || undefined,
              category,
              tags: tags.trim() || undefined,
              scriptureRef: scriptureRef.trim() || undefined,
              content: content.trim(),
              status,
              date,
              updatedAt: now,
            }
          : item
      );
      persist(updated);
      showToast('Article mis à jour.');
    } else {
      const item: ChristianArticle = {
        id: `art_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        sourceType,
        platform: platform.trim() || undefined,
        author: author.trim() || undefined,
        url: cleanUrl || undefined,
        category,
        tags: tags.trim() || undefined,
        scriptureRef: scriptureRef.trim() || undefined,
        content: content.trim(),
        status,
        favorite: false,
        date,
        createdAt: now,
        updatedAt: now,
      };
      persist([item, ...articles]);
      showToast('Article enregistré dans vos ressources.');
    }
    setShowForm(false);
  };

  const handleToggleFavorite = (id: string) => {
    persist(articles.map((a) => (a.id === id ? { ...a, favorite: !a.favorite } : a)));
  };

  const handleToggleRead = (a: ChristianArticle) => {
    const next: ArticleReadStatus = a.status === 'read' ? 'to_read' : 'read';
    persist(articles.map((item) => (item.id === a.id ? { ...item, status: next } : item)));
    showToast(next === 'read' ? 'Marqué comme lu.' : 'Remis dans « À lire ».');
  };

  const handleDelete = (id: string) => {
    persist(articles.filter((a) => a.id !== id));
    if (viewing?.id === id) setViewing(null);
    showToast('Article supprimé.');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (statusFilter === 'fav' && !a.favorite) return false;
      if (statusFilter !== 'all' && statusFilter !== 'fav' && a.status !== statusFilter) {
        return false;
      }
      if (sourceFilter !== 'all' && a.sourceType !== sourceFilter) return false;
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (!q) return true;
      return [a.title, a.author || '', a.platform || '', a.tags || '', a.content, a.scriptureRef || '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [articles, search, statusFilter, sourceFilter, categoryFilter]);

  const toReadCount = articles.filter((a) => a.status === 'to_read').length;
  const readCount = articles.filter((a) => a.status === 'read').length;

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-[0.14em] uppercase text-[var(--app-gold)]">
            {t.articles.eyebrow}
          </p>
          <h1 className="mt-1 font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
            {t.articles.title}
          </h1>
          <p className="mt-1 text-sm tabular-nums text-[var(--app-ink-muted)]">
            {t.articles.subtitle} · {toReadCount} / {readCount}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="app-accent-btn inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          {t.articles.newArticle}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.articles.searchPlaceholder}
            className="min-h-[40px] w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] pr-3 pl-9 text-sm text-[var(--app-ink)]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'fav' | ArticleReadStatus)}
          className="min-h-[40px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
        >
          <option value="all">Tous les statuts</option>
          <option value="to_read">À lire</option>
          <option value="read">Lus</option>
          <option value="fav">Favoris</option>
          <option value="archived">Archivés</option>
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | ArticleSourceType)}
          className="min-h-[40px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
        >
          <option value="all">Toutes sources</option>
          {(Object.keys(ARTICLE_SOURCE_LABELS) as ArticleSourceType[]).map((k) => (
            <option key={k} value={k}>
              {ARTICLE_SOURCE_LABELS[k]}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[40px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
        >
          <option value="all">Toutes catégories</option>
          {categories.map((k) => (
            <option key={k} value={k}>
              {getCategoryLabel(k)}
            </option>
          ))}
        </select>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="app-surface space-y-4 rounded-2xl p-5 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[var(--app-ink)]">
              {editing ? 'Modifier l’article' : 'Enregistrer un article ou post'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Fermer"
              className="cursor-pointer p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Titre de l’article ou publication *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={180}
                placeholder="Ex. Marcher par la foi quand on ne voit pas encore…"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Origine
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as ArticleSourceType)}
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm text-[var(--app-ink)]"
              >
                {(Object.keys(ARTICLE_SOURCE_LABELS) as ArticleSourceType[]).map((k) => (
                  <option key={k} value={k}>
                    {ARTICLE_SOURCE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Réseau / Site (ex. Facebook, YouTube, Blog…)
              </label>
              <input
                type="text"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                maxLength={60}
                placeholder="Facebook, Instagram, TopChrétien…"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Auteur / Page
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                maxLength={100}
                placeholder="Nom de l’auteur ou du ministère"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Lien web (facultatif)
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://…"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Catégorie
              </label>
              <CategorySelect
                value={category}
                onChange={setCategory}
                categories={categories}
                customCategories={customCategories}
                onAddCategory={addCategory}
                onRenameCategory={renameCategory}
                onRemoveCustomCategory={removeCategory}
                onRestoreDefaults={restoreDefaults}
                hasHiddenDefaults={hiddenDefaults.length > 0}
                labelOverrides={labelOverrides}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Statut
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ArticleReadStatus)}
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm text-[var(--app-ink)]"
                >
                  {(Object.keys(ARTICLE_STATUS_LABELS) as ArticleReadStatus[]).map((k) => (
                    <option key={k} value={k}>
                      {ARTICLE_STATUS_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2.5 text-sm text-[var(--app-ink)]"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--app-ink-muted)]">
                  Référence biblique liée
                </label>
                <button
                  type="button"
                  onClick={() => setVersePickerOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--app-accent)] hover:underline"
                >
                  <BookOpen className="h-3 w-3" />
                  Verset
                </button>
              </div>
              <input
                type="text"
                value={scriptureRef}
                onChange={(e) => setScriptureRef(e.target.value)}
                placeholder="Ex. Hébreux 11:1"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Mots-clés (séparés par virgules)
              </label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="foi, persévérance, paix…"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--app-ink-muted)]">
                  Contenu, citation ou notes personnelles
                </label>
                <button
                  type="button"
                  onClick={() => setPreviewMode((v) => !v)}
                  className="cursor-pointer text-xs font-medium text-[var(--app-accent)] hover:underline"
                >
                  {previewMode ? 'Éditer' : 'Aperçu'}
                </button>
              </div>
              {previewMode ? (
                <div className="min-h-[120px] rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                  <MarkdownText text={content || '*Aucun texte saisi.*'} />
                </div>
              ) : (
                <textarea
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Collez ici l’extrait ou l’article repéré sur les réseaux sociaux, avec vos réflexions…"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-[var(--app-ink)]"
                />
              )}
            </div>
          </div>

          {formError && <p className="text-xs text-rose-600">{formError}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="cursor-pointer rounded-lg border border-[var(--app-border)] px-4 py-2 text-xs font-medium text-[var(--app-ink-muted)]"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="app-accent-btn cursor-pointer rounded-lg px-5 py-2 text-xs font-semibold"
            >
              {editing ? 'Mettre à jour' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {/* Articles List */}
      {filtered.length === 0 ? (
        <div className="app-surface rounded-2xl p-10 text-center">
          <Newspaper className="mx-auto mb-3 h-10 w-10 text-[var(--app-gold)] opacity-80" />
          <h3 className="font-serif text-2xl text-[var(--app-ink)]">
            Votre bibliothèque d’articles chrétiens
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--app-ink-muted)]">
            Gardez une trace organisée des posts édifiants vus sur Facebook, YouTube, Instagram, WhatsApp ou des blogs chrétiens.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="app-accent-btn mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            Ajouter mon premier article
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((a) => {
            const safeUrl = isSafeArticleUrl(a.url);
            return (
              <article
                key={a.id}
                className="app-surface flex min-w-0 flex-col justify-between gap-3 rounded-2xl p-5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[var(--app-gold)]">
                        {getCategoryLabel(a.category)} · {ARTICLE_SOURCE_LABELS[a.sourceType]}
                        {a.platform ? ` (${a.platform})` : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => setViewing(a)}
                        className="mt-0.5 cursor-pointer text-left font-serif text-xl font-medium leading-snug text-[var(--app-ink)] hover:text-[var(--app-accent)]"
                      >
                        {a.title}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(a.id)}
                      aria-label="Favori"
                      className={`shrink-0 cursor-pointer p-1 ${
                        a.favorite ? 'text-[var(--app-gold)]' : 'text-[var(--app-ink-muted)] opacity-55 hover:opacity-100'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${a.favorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--app-ink-muted)]">
                    <span>{formatFrenchDate(a.date)}</span>
                    {a.author && <span>· {a.author}</span>}
                    {a.scriptureRef && (
                      <button
                        type="button"
                        onClick={() => dispatchOpenBibleRef({ reference: a.scriptureRef! })}
                        className="cursor-pointer font-semibold text-[var(--app-accent)] hover:underline"
                      >
                        · {a.scriptureRef}
                      </button>
                    )}
                  </p>

                  {a.content && (
                    <div className="line-clamp-4 text-xs text-[var(--app-ink)]/85">
                      <MarkdownText text={a.content} compact />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border)] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleRead(a)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        a.status === 'read'
                          ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                      }`}
                    >
                      {a.status === 'read' ? <Check className="h-3 w-3" /> : <Bookmark className="h-3 w-3" />}
                      {ARTICLE_STATUS_LABELS[a.status]}
                    </button>
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ouvrir le lien
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setPrintDoc({
                          title: a.title,
                          subtitle: [a.author, a.platform || ARTICLE_SOURCE_LABELS[a.sourceType]].filter(Boolean).join(' · '),
                          categoryLabel: 'Article chrétien',
                          dateLabel: formatFrenchDate(a.date),
                          metadata: [
                            ...(a.scriptureRef ? [{ label: 'Référence', value: a.scriptureRef }] : []),
                            ...(a.tags ? [{ label: 'Mots-clés', value: a.tags }] : []),
                          ],
                          sections: [
                            ...(a.content ? [{ heading: 'Contenu / Notes', content: a.content }] : []),
                            ...(a.url ? [{ heading: 'Source', content: a.url }] : []),
                          ],
                        })
                      }
                      aria-label="Plein écran / PDF / Image"
                      title="Plein écran / PDF / Image"
                      className="cursor-pointer p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-accent)]"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      aria-label="Modifier"
                      className="cursor-pointer p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(a.id)}
                      aria-label="Supprimer"
                      className="cursor-pointer p-1.5 text-[var(--app-ink-muted)] hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Reading Modal */}
      {viewing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewing(null)}
        >
          <div
            className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border)] px-5 py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--app-gold)]">
                  {getCategoryLabel(viewing.category)} · {ARTICLE_SOURCE_LABELS[viewing.sourceType]}
                  {viewing.platform ? ` (${viewing.platform})` : ''}
                </p>
                <h2 className="mt-0.5 font-serif text-2xl font-medium leading-snug">
                  {viewing.title}
                </h2>
                <p className="mt-1 text-xs text-[var(--app-ink-muted)]">
                  {formatFrenchDate(viewing.date)}
                  {viewing.author ? ` · ${viewing.author}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setPrintDoc({
                      title: viewing.title,
                      subtitle: [viewing.author, viewing.platform || ARTICLE_SOURCE_LABELS[viewing.sourceType]].filter(Boolean).join(' · '),
                      categoryLabel: 'Article chrétien',
                      dateLabel: formatFrenchDate(viewing.date),
                      metadata: [
                        ...(viewing.scriptureRef ? [{ label: 'Référence', value: viewing.scriptureRef }] : []),
                        ...(viewing.tags ? [{ label: 'Mots-clés', value: viewing.tags }] : []),
                      ],
                      sections: [
                        ...(viewing.content ? [{ heading: 'Contenu / Notes', content: viewing.content }] : []),
                        ...(viewing.url ? [{ heading: 'Source', content: viewing.url }] : []),
                      ],
                    })
                  }
                  aria-label="Plein écran / PDF / Image"
                  title="Plein écran / PDF / Image"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-accent)]"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewing(null)}
                  aria-label="Fermer"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {viewing.scriptureRef && (
                <button
                  type="button"
                  onClick={() => {
                    const ref = viewing.scriptureRef!;
                    setViewing(null);
                    dispatchOpenBibleRef({ reference: ref });
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent)]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Ouvrir {viewing.scriptureRef} dans la Bible
                </button>
              )}
              <MarkdownText text={viewing.content || '*Aucun contenu enregistré.*'} />
              {viewing.tags && (
                <p className="text-xs text-[var(--app-ink-muted)]">
                  Mots-clés : {viewing.tags}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface-muted)] px-5 py-3">
              {isSafeArticleUrl(viewing.url) ? (
                <a
                  href={isSafeArticleUrl(viewing.url)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-accent)] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Voir la publication originale
                </a>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  const target = viewing;
                  setViewing(null);
                  openEdit(target);
                }}
                className="app-accent-btn cursor-pointer rounded-lg px-4 py-1.5 text-xs font-semibold"
              >
                Modifier
              </button>
            </div>
          </div>
        </div>
      )}

      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => setVersePickerOpen(false)}
        title="Insérer un verset dans l’article"
        onSelect={(h) => {
          const snippet = formatVerseInsertSnippet(h);
          setScriptureRef(h.reference);
          setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
        }}
      />

      <NoteFullscreenPrintModal
        open={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        doc={printDoc}
      />
    </div>
  );
}
