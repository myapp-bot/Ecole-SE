import { useEffect, useRef, useState } from 'react';
import { Bell, Download, LogOut, Moon, Sun } from 'lucide-react';
import { exportAllAsJson, exportAllAsMarkdown } from '../lib/exportData';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ReaderFont, ReaderTheme, UserProfile } from '../lib/types';

export function SettingsView() {
  const {
    profile,
    user,
    theme,
    toggleTheme,
    updateProfileSettings,
    signOut,
    goals,
    gratitude,
    dialogues,
    prayers,
    testimonies,
    books,
    bibles,
    bibleNotes,
    sermons,
    sermonNotes,
    meditations,
    showToast,
  } = useWorkspace();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [fontSizeDraft, setFontSizeDraft] = useState<number>(profile?.readerFontSize || 18);
  const fontSizeTimerRef = useRef<number | null>(null);
  const [notifStatus, setNotifStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    if (profile?.displayName) setDisplayName(profile.displayName);
  }, [profile?.displayName]);

  useEffect(() => {
    if (typeof profile?.readerFontSize === 'number') setFontSizeDraft(profile.readerFontSize);
  }, [profile?.readerFontSize]);

  useEffect(() => {
    return () => {
      if (fontSizeTimerRef.current) window.clearTimeout(fontSizeTimerRef.current);
    };
  }, []);

  const safeUpdateProfile = async (patch: Partial<UserProfile>, successMsg?: string) => {
    try {
      await updateProfileSettings(patch);
      if (successMsg) showToast(successMsg);
    } catch {
      showToast('Impossible d’enregistrer ce réglage pour le moment.');
    }
  };

  const handleSaveName = async () => {
    if (!displayName.trim()) return;
    await safeUpdateProfile({ displayName: displayName.trim() }, 'Nom mis à jour.');
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Notifications non prises en charge sur ce navigateur.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
    if (perm === 'granted') {
      new Notification('École du Saint-Esprit', {
        body: 'Les rappels quotidiens sont prêts.',
      });
    }
  };

  const exportPayload = {
    displayName: profile?.displayName || user?.displayName || 'utilisateur',
    goals,
    gratitude,
    dialogues,
    prayers,
    testimonies,
    books,
    bibles,
    bibleNotes,
    sermons,
    sermonNotes,
    meditations,
  };

  return (
    <div className="max-w-3xl space-y-6 pb-10">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#1C1917] dark:text-[#F2EFEA]">
          Préférences & confidentialité
        </h1>
        <p className="text-sm text-[#57534E] dark:text-[#A6A29A] mt-1">
          Personnalisez votre rythme spirituel, vos lectures, vos rappels et le partage de vos données.
        </p>
      </div>

      {/* Account & Display Name */}
      <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">Profil</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={120}
            className="flex-1 px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
          />
          <button
            type="button"
            onClick={handleSaveName}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] cursor-pointer whitespace-nowrap"
          >
            Enregistrer
          </button>
        </div>
        <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
          Compte connecté : {user?.email}
        </p>
      </section>

      {/* Appearance & Reading Preferences */}
      <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
          Apparence & lecture
        </h2>
        <div className="flex items-center justify-between gap-4 py-2 border-b border-[#ECE7DF] dark:border-[#262B33]">
          <div>
            <p className="text-sm font-medium">Thème de l’interface</p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
              Mode actuel : {theme === 'dark' ? 'Sombre' : 'Clair'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === 'dark' ? 'Passer en clair' : 'Passer en sombre'}</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 pt-1">
          <div>
            <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
              Papier du lecteur EPUB
            </label>
            <select
              value={profile?.readerTheme || 'alabaster'}
              onChange={(e) =>
                safeUpdateProfile({ readerTheme: e.target.value as ReaderTheme })
              }
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
            >
              <option value="alabaster">Albâtre</option>
              <option value="sepia">Sépia</option>
              <option value="night">Nuit</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
              Police de lecture
            </label>
            <select
              value={profile?.readerFont || 'lora'}
              onChange={(e) => safeUpdateProfile({ readerFont: e.target.value as ReaderFont })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
            >
              <option value="lora">Lora</option>
              <option value="cormorant">Cormorant Garamond</option>
              <option value="manrope">Manrope</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
              Taille ({fontSizeDraft}px)
            </label>
            <input
              type="range"
              min={14}
              max={26}
              value={fontSizeDraft}
              onChange={(e) => {
                const next = Number(e.target.value);
                setFontSizeDraft(next);
                if (fontSizeTimerRef.current) window.clearTimeout(fontSizeTimerRef.current);
                fontSizeTimerRef.current = window.setTimeout(() => {
                  safeUpdateProfile({ readerFontSize: next });
                }, 400);
              }}
              className="w-full accent-[#1E3A5F] dark:accent-[#7EA6D8] mt-2"
            />
          </div>
        </div>
      </section>

      {/* Reminders */}
      <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
            Rappels quotidiens
          </h2>
          {notifStatus !== 'unsupported' && notifStatus !== 'granted' && (
            <button
              type="button"
              onClick={handleRequestNotifications}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Autoriser les notifications</span>
            </button>
          )}
        </div>

        <div className="space-y-3">
          {([
            ['reminderPrayerEnabled', 'reminderPrayerTime', 'Temps de prière'],
            ['reminderReadingEnabled', 'reminderReadingTime', 'Lecture biblique & étude'],
            ['reminderGratitudeEnabled', 'reminderGratitudeTime', 'Journal de gratitude'],
          ] as [keyof UserProfile, keyof UserProfile, string][]).map(([toggleKey, timeKey, label]) => (
            <div
              key={toggleKey}
              className="flex items-center justify-between gap-4 py-2 border-b last:border-b-0 border-[#ECE7DF] dark:border-[#262B33]"
            >
              <label className="inline-flex items-center gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(profile?.[toggleKey])}
                  onChange={(e) =>
                    safeUpdateProfile({ [toggleKey]: e.target.checked } as Partial<UserProfile>)
                  }
                  className="accent-[#1E3A5F] dark:accent-[#7EA6D8]"
                />
                <span>{label}</span>
              </label>
              <input
                type="time"
                value={(profile?.[timeKey] as string) || '08:00'}
                onChange={(e) =>
                  safeUpdateProfile({ [timeKey]: e.target.value } as Partial<UserProfile>)
                }
                className="px-2.5 py-1.5 text-xs rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] tabular-nums"
              />
            </div>
          ))}
        </div>
        <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
          Les rappels s’affichent sur votre tableau de bord et via notifications locales lorsque l’application est ouverte.
        </p>
      </section>

      {/* AI Privacy Controls */}
      <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
          Confidentialité & accès de l’IA
        </h2>
        <p className="text-xs text-[#57534E] dark:text-[#A6A29A] leading-relaxed">
          Par défaut, vos journaux sont strictement exclus de l’assistant IA. Activez uniquement
          les sources que vous acceptez de partager lors de vos échanges.
        </p>
        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          {([
            ['aiAccessGoals', 'Objectifs spirituels'],
            ['aiAccessGratitude', 'Journal de gratitude'],
            ['aiAccessDialogues', 'Dialogue à deux voies'],
            ['aiAccessPrayers', 'Journal de prière'],
            ['aiAccessTestimonies', 'Journal de témoignages'],
            ['aiAccessBooks', 'Métadonnées de la bibliothèque'],
          ] as [keyof UserProfile, string][]).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-3 p-3 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] text-sm cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean(profile?.[key])}
                onChange={(e) =>
                  safeUpdateProfile({ [key]: e.target.checked } as Partial<UserProfile>)
                }
                className="accent-[#1E3A5F] dark:accent-[#7EA6D8]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Mobile App & PWA Install */}
      <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
          Application mobile & hors ligne
        </h2>
        <PWAInstallButton variant="card" />
      </section>

      {/* Data Export & Sign Out */}
      <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
          Mes données & session
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              exportAllAsJson(exportPayload);
              showToast('Archive JSON téléchargée.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter en JSON</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportAllAsMarkdown(exportPayload);
              showToast('Archive Markdown téléchargée.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter en Markdown</span>
          </button>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#FECACA] dark:border-[#5C2626] text-[#B91C1C] dark:text-[#F87171] cursor-pointer ml-auto"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Se déconnecter</span>
          </button>
        </div>
      </section>
    </div>
  );
}
