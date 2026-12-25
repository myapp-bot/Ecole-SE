import { useState, type ReactNode } from 'react';
import {
  BookOpenCheck,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Feather,
  Flame,
  Headphones,
  Mic,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { dispatchContentHandoff, type HandoffTarget } from '../lib/handoff';

export interface AiContentActionsProps {
  /** Title / reference shown when inserted into another section */
  title: string;
  /** Formatted text/Markdown content to copy or transfer */
  content: string;
  /** Optional source label (e.g. "Analyse IA · Livre", "Étude biblique IA") */
  sourceLabel?: string;
  /** Destinations to omit (e.g. current view) */
  excludeTargets?: HandoffTarget[];
  /** Compact spacing for tighter panels */
  compact?: boolean;
  /** Optional extra action buttons rendered inline before/beside destinations */
  extraActions?: ReactNode;
  /** Optional custom target override (e.g. when inside an overlay that needs to close first) */
  onBeforeSend?: (target: HandoffTarget) => void;
}

const TARGET_ITEMS: Array<{
  id: HandoffTarget;
  labelFr: string;
  labelMg: string;
  icon: typeof Mic;
}> = [
  {
    id: 'bibleStudies',
    labelFr: 'Études bibliques',
    labelMg: 'Fandalinana Baiboly',
    icon: BookOpenCheck,
  },
  {
    id: 'preaching',
    labelFr: 'Prédication',
    labelMg: 'Toriteny',
    icon: Mic,
  },
  {
    id: 'sermonNotes',
    labelFr: 'Notes de sermon',
    labelMg: 'Naoty toriteny',
    icon: Headphones,
  },
  {
    id: 'meditation',
    labelFr: 'Méditation',
    labelMg: 'Fisaintsainana',
    icon: Sparkles,
  },
  {
    id: 'dialogue',
    labelFr: 'Dialogue à deux voies',
    labelMg: 'Resaka roa tonta',
    icon: Feather,
  },
  {
    id: 'instructions',
    labelFr: 'Instructions divines',
    labelMg: 'Toromarika azo',
    icon: Compass,
  },
  {
    id: 'affirmations',
    labelFr: 'Déclarations',
    labelMg: 'Fanambarana',
    icon: Flame,
  },
];

export function AiContentActions({
  title,
  content,
  sourceLabel,
  excludeTargets = [],
  compact = false,
  extraActions,
  onBeforeSend,
}: AiContentActionsProps) {
  const { language } = useLanguage();
  const { showToast } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);

  const cleanContent = content.trim();
  if (!cleanContent) return null;

  const targets = TARGET_ITEMS.filter((item) => !excludeTargets.includes(item.id));

  const handleCopy = async () => {
    const fullText = title.trim() ? `${title.trim()}\n\n${cleanContent}` : cleanContent;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      showToast(
        language === 'mg'
          ? 'Voadika ato anaty fitadidiana.'
          : 'Analyse copiée dans le presse-papiers.'
      );
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(
        language === 'mg'
          ? 'Tsy afaka nadika ho azy.'
          : 'Impossible de copier automatiquement.'
      );
    }
  };

  const handleSend = (target: HandoffTarget, label: string) => {
    onBeforeSend?.(target);
    dispatchContentHandoff(target, {
      reference: title.trim() || (language === 'mg' ? 'Fanadihadiana IA' : 'Analyse IA'),
      text: cleanContent,
      versionName: sourceLabel || (language === 'mg' ? 'Mpanampy IA' : 'Analyse IA'),
    });
    setSendOpen(false);
    showToast(
      language === 'mg' ? `Nalefa any amin’ny ${label}.` : `Envoyé vers ${label}.`
    );
  };

  return (
    <div className="space-y-2 border-t border-[var(--app-border)] pt-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 font-medium text-[var(--app-ink)] transition hover:border-[var(--app-accent)] ${
            compact ? 'min-h-[30px] text-[11px]' : 'min-h-[34px] text-xs'
          }`}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-[var(--app-accent)]" />
          )}
          <span>
            {copied
              ? language === 'mg'
                ? 'Voadika'
                : 'Copié'
              : language === 'mg'
                ? 'Adika'
                : 'Copier'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSendOpen((v) => !v)}
          aria-expanded={sendOpen}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 font-semibold transition ${
            sendOpen
              ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
              : 'border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] text-[var(--app-accent)] hover:opacity-90'
          } ${compact ? 'min-h-[30px] text-[11px]' : 'min-h-[34px] text-xs'}`}
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>{language === 'mg' ? 'Alefa / Ampidirina' : 'Insérer / Envoyer vers'}</span>
          <ChevronDown
            className={`h-3 w-3 transition-transform ${sendOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {extraActions}
      </div>

      {sendOpen && (
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]/85 p-2">
          {targets.map(({ id, labelFr, labelMg, icon: Icon }) => {
            const label = language === 'mg' ? labelMg : labelFr;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSend(id, label)}
                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-[11px] font-medium text-[var(--app-ink)] transition hover:border-[var(--app-accent)] hover:text-[var(--app-accent)]"
              >
                <Icon className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
