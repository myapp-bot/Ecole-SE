import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Loader2, Plus, Send, Shield, Trash2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { fetchAi, formatClientAiError } from '../lib/api';
import { AVAILABLE_AI_MODELS, getSelectedAiModel, setSelectedAiModel } from '../lib/aiModel';
import { useBackOverlay } from '../lib/backNavigation';
import { AiContentActions } from '../components/AiContentActions';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import { MarkdownText } from '../components/MarkdownText';
import type { AiMessage, UserProfile } from '../lib/types';

const PRIVACY_OPTIONS: { key: keyof UserProfile; label: string }[] = [
  { key: 'aiAccessGoals', label: 'Objectifs' },
  { key: 'aiAccessGratitude', label: 'Gratitude' },
  { key: 'aiAccessDialogues', label: 'Dialogue' },
  { key: 'aiAccessDivineInstructions', label: 'Instructions divines' },
  { key: 'aiAccessPrayers', label: 'Prières' },
  { key: 'aiAccessTestimonies', label: 'Témoignages' },
  { key: 'aiAccessBooks', label: 'Livres EPUB' },
];

const QUICK_PROMPTS = [
  'Aide-moi à préparer une méditation biblique sur la paix intérieure.',
  'Propose-moi un plan de lecture biblique sur 7 jours autour de la sagesse.',
  'Aide-moi à structurer le plan d’un enseignement sur le fruit de l’Esprit.',
  'Comment approfondir une étude biblique personnelle sans survoler le texte ?',
];

export function AssistantView() {
  const {
    profile,
    updateProfileSettings,
    conversations,
    createConversation,
    removeConversation,
    loadMessages,
    addMessage,
    buildAuthorizedAiContext,
    showToast,
  } = useWorkspace();
  const { language } = useLanguage();

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState(getSelectedAiModel());
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const handleModelChange = (newModel: string) => {
    setSelectedModel(newModel);
    setSelectedAiModel(newModel);
    showToast(`Modèle IA sélectionné : ${AVAILABLE_AI_MODELS.find(m => m.id === newModel)?.name || newModel}`);
  };

  useBackOverlay('assistant-verse-picker', versePickerOpen, 80, () => setVersePickerOpen(false));

  useEffect(() => {
    if (!activeConvId && conversations.length > 0) {
      setActiveConvId(conversations[0].id);
    }
  }, [conversations, activeConvId]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    let active = true;
    setLoadingMsgs(true);
    loadMessages(activeConvId)
      .then((list) => {
        if (active) setMessages(list);
      })
      .finally(() => {
        if (active) setLoadingMsgs(false);
      });
    return () => {
      active = false;
    };
  }, [activeConvId, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleNewConversation = async () => {
    const conv = await createConversation('Nouvelle réflexion');
    setActiveConvId(conv.id);
    setMessages([]);
    setError(null);
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    setError(null);
    setSending(true);
    setInput('');

    try {
      let convId = activeConvId;
      if (!convId) {
        const title = trimmed.slice(0, 60);
        const created = await createConversation(title);
        convId = created.id;
        setActiveConvId(convId);
      }

      const { contextText, sharedSources } = buildAuthorizedAiContext();
      const userMsg = await addMessage(convId, 'user', trimmed, sharedSources);
      const historyPayload = [...messages, userMsg]
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content }));
      setMessages((prev) => [...prev, userMsg]);

      const res = await fetchAi('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload.slice(0, -1),
          contextText,
          sharedSources,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Erreur lors de la réponse de l'assistant.");
      }

      const assistantMsg = await addMessage(convId, 'assistant', json.reply, sharedSources);
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(formatClientAiError(err, language));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const enabledSourcesCount = PRIVACY_OPTIONS.filter((o) => Boolean(profile?.[o.key])).length;

  return (
    <div className="h-[calc(100vh-8.5rem)] min-h-[560px] flex flex-col lg:flex-row gap-5">
      {/* Left sidebar: conversation history */}
      <aside className="lg:w-64 bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl flex flex-col overflow-hidden shrink-0 max-h-48 lg:max-h-none">
        <div className="p-3 border-b border-[#E4DFD6] dark:border-[#2A2F38]">
          <button
            type="button"
            onClick={handleNewConversation}
            className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouvelle discussion</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] text-center p-4">
              Aucune discussion enregistrée.
            </p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs transition-colors ${
                  activeConvId === c.id
                    ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#7EA6D8]/15 dark:text-[#7EA6D8] font-medium'
                    : 'text-[#3F3A35] dark:text-[#D5D0C7] hover:bg-[#F5F2EC] dark:hover:bg-[#22262D]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className="flex-1 text-left truncate cursor-pointer"
                >
                  {c.title}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await removeConversation(c.id);
                    if (activeConvId === c.id) setActiveConvId(null);
                    showToast('Discussion supprimée.');
                  }}
                  aria-label="Supprimer la discussion"
                  className="opacity-0 group-hover:opacity-100 text-[#57534E] hover:text-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main chat pane */}
      <section className="flex-1 bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl flex flex-col min-h-0 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4DFD6] dark:border-[#2A2F38] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA] leading-none">
              Assistant d’étude spirituelle
            </h1>
            <p className="text-[11px] text-[#57534E] dark:text-[#A6A29A] mt-1">
              Outil d’aide à la réflexion et à l’étude — ne remplace ni la Bible ni le discernement personnel.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              aria-label="Sélectionner le modèle IA"
              title="Changer de modèle IA (en cas de quota atteint)"
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#14171C] text-[#1C1917] dark:text-[#F2EFEA] cursor-pointer"
            >
              {AVAILABLE_AI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowPrivacy((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] cursor-pointer whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 text-[#8B6D3B] dark:text-[#C4A56E]" />
              <span className="tabular-nums">
                Données ({enabledSourcesCount}/{PRIVACY_OPTIONS.length})
              </span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            {AVAILABLE_AI_MODELS.filter((m) => m.id !== selectedModel).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const alt =
                    AVAILABLE_AI_MODELS.find((m) => m.id !== selectedModel)?.id ||
                    'gemini-3.5-flash-lite';
                  handleModelChange(alt);
                  setError(null);
                  showToast('Modèle basculé. Réessayez votre message.');
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100 font-semibold cursor-pointer hover:underline"
              >
                Changer de modèle instantanément
              </button>
            )}
          </div>
        )}

        {/* Opt-in privacy toggles */}
        {showPrivacy && (
          <div className="px-5 py-3.5 bg-[#FBF9F5] dark:bg-[#14171C] border-b border-[#E4DFD6] dark:border-[#2A2F38]">
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mb-2.5">
              Cochez uniquement les éléments que l’assistant peut consulter pour personnaliser ses réponses :
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {PRIVACY_OPTIONS.map((opt) => (
                <label
                  key={opt.key}
                  className="inline-flex items-center gap-2 text-xs text-[#1C1917] dark:text-[#F2EFEA] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(profile?.[opt.key])}
                    onChange={(e) => {
                      updateProfileSettings({ [opt.key]: e.target.checked } as Partial<UserProfile>).catch(
                        () => showToast('Impossible de mettre à jour cette autorisation.')
                      );
                    }}
                    className="accent-[#1E3A5F] dark:accent-[#7EA6D8]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Message stream */}
        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5">
          {loadingMsgs ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#57534E]">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Chargement…
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-8 text-center space-y-6">
              <div>
                <h2 className="font-serif text-3xl text-[#1C1917] dark:text-[#F2EFEA] mb-2">
                  Sur quoi souhaitez-vous méditer ?
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
                  Étude biblique, préparation d’enseignement, plan de lecture, organisation de prières ou réflexion personnelle.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-left">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="p-3.5 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] text-xs text-[#3F3A35] dark:text-[#D5D0C7] leading-relaxed cursor-pointer transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] min-w-0 break-words rounded-xl px-4 py-3 ${
                    m.role === 'user'
                      ? 'bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-sm'
                      : 'bg-[#F5F2EC] dark:bg-[#21252C] border border-[#E4DFD6] dark:border-[#2A2F38]'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="leading-relaxed whitespace-pre-line break-words">{m.content}</p>
                  ) : (
                    <MarkdownText text={m.content} />
                  )}
                  {m.sharedSources && m.sharedSources.length > 0 && (
                    <p
                      className={`text-[10px] mt-2 ${
                        m.role === 'user'
                          ? 'text-white/75 dark:text-[#111316]/75'
                          : 'text-[#57534E] dark:text-[#A6A29A]'
                      }`}
                    >
                      Contexte partagé : {m.sharedSources.join(', ')}
                    </p>
                  )}
                  {m.role === 'assistant' && m.content.trim() && (
                    <div className="mt-2.5">
                      <AiContentActions
                        compact
                        title={
                          conversations.find((c) => c.id === activeConvId)?.title ||
                          'Réponse Assistant IA'
                        }
                        sourceLabel="Assistant IA"
                        content={m.content}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="px-4 py-3 rounded-xl bg-[#F5F2EC] dark:bg-[#21252C] text-xs text-[#57534E] dark:text-[#A6A29A] inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Réflexion en cours…</span>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-[#B91C1C] dark:text-[#F87171] text-center">{error}</p>
          )}
          <div ref={endRef} />
        </div>

        {/* Input bar */}
        <form
          onSubmit={handleSubmit}
          className="p-3 border-t border-[#E4DFD6] dark:border-[#2A2F38] flex items-center gap-2 sm:p-3.5 sm:gap-3"
        >
          <button
            type="button"
            onClick={() => setVersePickerOpen(true)}
            title="Insérer un verset biblique"
            aria-label="Insérer un verset biblique"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] bg-[#FBF9F5] dark:bg-[#111316] text-[#57534E] dark:text-[#A6A29A] hover:text-[var(--app-accent)] cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={4000}
            placeholder="Posez une question d’étude, demandez un plan de lecture…"
            className="min-w-0 flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Envoyer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] disabled:opacity-45 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>
      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => setVersePickerOpen(false)}
        title="Insérer un verset dans la conversation"
        onSelect={(h) =>
          setInput((prev) => {
            const snippet = h.insertMode === 'ref_only' || !h.text.trim()
              ? h.reference
              : `« ${h.text} » (${h.reference})`;
            return prev ? `${prev} ${snippet}` : `Explique-moi et aide-moi à méditer : ${snippet}`;
          })
        }
      />
    </div>
  );
}
