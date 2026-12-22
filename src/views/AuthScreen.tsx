import { useState } from 'react';
import { BookOpen, Feather, Lock, Moon, Sun } from 'lucide-react';
import { ASSETS } from '../lib/constants';
import { useWorkspace } from '../context/WorkspaceContext';

export function AuthScreen() {
  const { signIn, theme, toggleTheme } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('La fenêtre de connexion a été fermée avant la fin.');
      } else {
        setError('Connexion impossible pour le moment. Veuillez réessayer.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-canvas min-h-screen grid lg:grid-cols-2 items-stretch">
      {/* Left column: serene editorial welcome */}
      <div className="flex flex-col justify-between px-6 py-8 sm:px-14 lg:px-20 lg:py-12">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/icon.svg"
              alt="Logo École du Saint-Esprit"
              className="h-9 w-9 shrink-0 rounded-xl shadow-sm"
            />
            <span className="truncate font-serif text-xl font-semibold tracking-tight text-[var(--app-ink)]">
              École du Saint-Esprit
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            className="p-2 rounded-lg border border-[var(--app-border)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="max-w-lg py-12">
          <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#57534E] dark:text-[#A6A29A] mb-5">
            Sanctuaire personnel d’étude et de prière
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.08] font-medium text-[#1C1917] dark:text-[#F2EFEA] mb-6">
            Un espace calme pour grandir chaque jour dans la foi.
          </h1>
          <p className="text-base text-[#57534E] dark:text-[#A6A29A] leading-relaxed mb-10">
            Rassemblez vos objectifs spirituels, vos journaux de gratitude et de prière,
            votre dialogue à deux voies, vos témoignages et vos livres EPUB — accompagnés
            d’un assistant d’étude respectueux de votre confidentialité.
          </p>

          <button
            type="button"
            onClick={handleSignIn}
            disabled={busy}
            className="inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-sm font-medium hover:opacity-92 transition-opacity disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{busy ? 'Connexion en cours…' : 'Continuer avec Google'}</span>
          </button>

          {error && (
            <p className="mt-4 text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
              {error}
            </p>
          )}

          <div className="mt-12 pt-8 border-t border-[#E4DFD6] dark:border-[#2A2F38] grid sm:grid-cols-3 gap-6 text-sm">
            <div>
              <Feather className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-2" />
              <p className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Journaux reliés</p>
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1 leading-relaxed">
                Gratitude, dialogue à deux voies, prières et témoignages.
              </p>
            </div>
            <div>
              <BookOpen className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-2" />
              <p className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Lecteur EPUB</p>
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1 leading-relaxed">
                Import local hors ligne, annotations et analyse IA structurée.
              </p>
            </div>
            <div>
              <Lock className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-2" />
              <p className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">Confidentialité</p>
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1 leading-relaxed">
                Données privées par compte et partage IA sous votre contrôle.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
          L’assistant IA accompagne l’étude et l’organisation personnelle, sans jamais prétendre parler au nom de Dieu.
        </p>
      </div>

      {/* Right column: architectural sunlight photograph */}
      <div className="relative hidden lg:block min-h-[600px] bg-[#24272B] overflow-hidden">
        <img
          src={ASSETS.authWindow}
          alt="Lumière matinale traversant une fenêtre voûtée en pierre"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 text-white">
          <p className="font-serif italic text-3xl leading-snug max-w-md mb-3">
            « Faire silence pour écouter, lire pour comprendre, écrire pour se souvenir. »
          </p>
          <p className="text-xs tracking-[0.14em] uppercase text-white/75">
            École du Saint-Esprit
          </p>
        </div>
      </div>
    </div>
  );
}
