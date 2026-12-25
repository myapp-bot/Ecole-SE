import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlignJustify,
  AlignLeft,
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  ExternalLink,
  FileUp,
  Globe,
  HardDrive,
  HelpCircle,
  ImagePlus,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { APP_THEMES, ASSETS, formatBytes, formatFrenchDate, SYNC_MODE_LABELS } from '../lib/constants';
import {
  compressImageFile,
  dashboardHeroImageKey,
  deleteVisualImage,
  loadVisualImage,
  saveVisualImage,
} from '../lib/visualMedia';
import {
  checkCloudflareEndpoints,
  DEFAULT_CF_CLOUD_URL,
  DEFAULT_CF_LICENSE_URL,
  DEFAULT_CF_PRODUCT_ID,
  downloadCloudflareR2File,
  fetchCloudflareR2Files,
  isLicenseCurrentlyValidOffline,
  MAX_R2_FILE_BYTES,
  sanitizeR2FileId,
  uploadCloudflareR2File,
  type CloudflareR2FileItem,
  type CloudflareR2Usage,
  type EndpointCheckResult,
} from '../lib/cloudflare';
import {
  CONTENT_WIDTH_OPTIONS,
  FONT_FAMILY_OPTIONS,
  LINE_HEIGHT_OPTIONS,
  useTypographyPrefs,
  type TypoContentWidth,
  type TypoFontFamily,
  type TypoLineHeight,
} from '../lib/formattingPrefs';
import {
  getDefaultMotivationVerses,
  useMotivationBannerPrefs,
} from '../lib/motivationVerses';
import { useHeroBannerPrefs } from '../lib/heroPrefs';
import {
  ACCENT_SWATCHES,
  applyCustomThemeVars,
  GOLD_SWATCHES,
  loadCustomThemePrefs,
  resetCustomThemePrefs,
  saveCustomThemePrefs,
  type BibleBarStyle,
  type CustomThemePrefs,
} from '../lib/themePrefs';
import {
  exportAllAsJson,
  exportAllAsMarkdown,
  parseAndValidateBackupJson,
  type BackupParseResult,
} from '../lib/exportData';
import { loadLocalWorkspaceExtras } from '../lib/localStore';
import { MarkdownText } from '../components/MarkdownText';
import { AiUsageStatsCard } from '../components/AiUsageStatsCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { BIBLE_DOWNLOAD_FOLDER_URL } from '../lib/mysword';
import type { ReaderFont, ReaderTheme, SyncMode, UserProfile } from '../lib/types';

type SettingsTab = 'appearance' | 'backup' | 'ai' | 'profile';

interface SettingsViewProps {
  onOpenGuide?: () => void;
}

export function SettingsView({ onOpenGuide }: SettingsViewProps) {
  const {
    profile,
    user,
    appTheme,
    setAppTheme,
    syncMode,
    setSyncMode,
    cfLicenseUrl,
    setCfLicenseUrlState,
    cfCloudUrl,
    setCfCloudUrlState,
    cfProductId,
    setCfProductIdState,
    cfLicense,
    cfSyncBusy,
    cfQuota,
    cfConflict,
    lastSyncedAt,
    startCfTrial,
    activateCfLicense,
    verifyCfStatus,
    refreshCfQuota,
    clearCfLicense,
    pushToCloudflare,
    pullFromCloudflare,
    resolveCfConflictUseRemote,
    resolveCfConflictForceLocal,
    dismissCfConflict,
    refreshAll,
    updateProfileSettings,
    signIn,
    signOut,
    goals,
    gratitude,
    dialogues,
    divineInstructions,
    prayers,
    testimonies,
    books,
    bibles,
    bibleNotes,
    sermons,
    sermonNotes,
    meditations,
    affirmations,
    restoreWorkspaceBackup,
    showToast,
  } = useWorkspace();
  const { language, setLanguage, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [fontSizeDraft, setFontSizeDraft] = useState<number>(profile?.readerFontSize || 18);
  const fontSizeTimerRef = useRef<number | null>(null);
  const [notifStatus, setNotifStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Cloudflare AppForge V3 config & license form
  const [licenseUrlDraft, setLicenseUrlDraft] = useState(cfLicenseUrl || DEFAULT_CF_LICENSE_URL);
  const [cloudUrlDraft, setCloudUrlDraft] = useState(cfCloudUrl || DEFAULT_CF_CLOUD_URL);
  const [productIdDraft, setProductIdDraft] = useState(cfProductId || DEFAULT_CF_PRODUCT_ID);
  const [licenseKeyDraft, setLicenseKeyDraft] = useState('');
  const [licenseError, setLicenseError] = useState<string | null>(null);
  const [checkingWorkers, setCheckingWorkers] = useState(false);
  const [showAdvancedCf, setShowAdvancedCf] = useState(false);
  const [probeResult, setProbeResult] = useState<{
    license: EndpointCheckResult;
    cloud: EndpointCheckResult;
  } | null>(null);

  // Manual Cloudflare R2 backup state (strictly opt-in, <= 10 Mo/file)
  const r2FileInputRef = useRef<HTMLInputElement>(null);
  const [r2Files, setR2Files] = useState<CloudflareR2FileItem[]>([]);
  const [r2Usage, setR2Usage] = useState<CloudflareR2Usage | null>(null);
  const [customTheme, setCustomTheme] = useState<CustomThemePrefs>(() => loadCustomThemePrefs());
  const isCurrentThemeDark = appTheme === 'night' || appTheme === 'obsidian';

  const updateCustomTheme = (patch: Partial<CustomThemePrefs>) => {
    setCustomTheme((prev) => {
      const next = { ...prev, ...patch };
      saveCustomThemePrefs(next);
      applyCustomThemeVars(next, isCurrentThemeDark);
      return next;
    });
  };
  const [r2Busy, setR2Busy] = useState(false);
  const [r2Error, setR2Error] = useState<string | null>(null);
  const [r2LoadedOnce, setR2LoadedOnce] = useState(false);

  // Global typography customization for notes, analyses & previews
  const [typoPrefs, updateTypoPrefs] = useTypographyPrefs();

  // Motivation verse banner preferences
  const [versePrefs, updateVersePrefs] = useMotivationBannerPrefs();
  const [newVerseRef, setNewVerseRef] = useState('');
  const [newVerseText, setNewVerseText] = useState('');

  // Custom dashboard hero background image & text (offline IndexedDB / localStorage)
  const [heroPreviewUrl, setHeroPreviewUrl] = useState<string | null>(null);
  const [heroBusy, setHeroBusy] = useState(false);
  const [heroTextPrefs, updateHeroTextPrefs, resetHeroTextPrefs] = useHeroBannerPrefs();
  const heroInputRef = useRef<HTMLInputElement | null>(null);

  // JSON Backup Import state
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupPreview, setBackupPreview] = useState<{
    fileName: string;
    result: BackupParseResult;
  } | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    const refresh = () => {
      loadVisualImage(dashboardHeroImageKey()).then((stored) => {
        if (!active) return;
        if (objUrl) {
          URL.revokeObjectURL(objUrl);
          objUrl = null;
        }
        if (stored) {
          objUrl = URL.createObjectURL(stored.blob);
          setHeroPreviewUrl(objUrl);
        } else {
          setHeroPreviewUrl(null);
        }
      });
    };
    refresh();
    window.addEventListener('ese-hero-bg-updated', refresh);
    return () => {
      active = false;
      window.removeEventListener('ese-hero-bg-updated', refresh);
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, []);

  useEffect(() => {
    if (profile?.displayName) setDisplayName(profile.displayName);
  }, [profile?.displayName]);

  useEffect(() => {
    if (cfLicenseUrl) setLicenseUrlDraft(cfLicenseUrl);
  }, [cfLicenseUrl]);

  useEffect(() => {
    if (cfCloudUrl) setCloudUrlDraft(cfCloudUrl);
  }, [cfCloudUrl]);

  useEffect(() => {
    if (cfProductId) setProductIdDraft(cfProductId);
  }, [cfProductId]);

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

  const handleSaveWorkerUrls = () => {
    setCfLicenseUrlState(licenseUrlDraft);
    setCfCloudUrlState(cloudUrlDraft);
    setCfProductIdState(productIdDraft);
    showToast('Paramètres AppForge V3 enregistrés.');
  };

  const handleTestWorkers = async () => {
    setCheckingWorkers(true);
    setLicenseError(null);
    setCfLicenseUrlState(licenseUrlDraft);
    setCfCloudUrlState(cloudUrlDraft);
    setCfProductIdState(productIdDraft);
    try {
      const res = await checkCloudflareEndpoints(licenseUrlDraft, cloudUrlDraft);
      setProbeResult(res);
    } finally {
      setCheckingWorkers(false);
    }
  };

  const handleStartTrial = async () => {
    setLicenseError(null);
    try {
      await startCfTrial(licenseUrlDraft, productIdDraft);
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Essai indisponible.');
    }
  };

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setLicenseError(null);
    if (!licenseUrlDraft.trim() || !licenseKeyDraft.trim()) {
      setLicenseError('Renseignez l’URL de votre API Licence et votre code d’activation.');
      return;
    }
    try {
      await activateCfLicense(licenseUrlDraft, licenseKeyDraft, productIdDraft);
      setLicenseKeyDraft('');
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Activation impossible.');
    }
  };

  const handleVerifyStatus = async () => {
    setLicenseError(null);
    try {
      await verifyCfStatus();
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Vérification impossible.');
    }
  };

  const handleRefreshQuota = async () => {
    setLicenseError(null);
    try {
      await refreshCfQuota();
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Lecture du quota impossible.');
    }
  };

  const handleCfPush = async () => {
    setLicenseError(null);
    try {
      await pushToCloudflare();
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Échec de l’envoi Cloudflare.');
    }
  };

  const handleCfPull = async () => {
    setLicenseError(null);
    try {
      await pullFromCloudflare();
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Échec de la récupération Cloudflare.');
    }
  };

  const handleLoadR2Files = async () => {
    if (!cfLicense?.active) return;
    setR2Error(null);
    setR2Busy(true);
    try {
      const res = await fetchCloudflareR2Files(licenseUrlDraft, cfLicense);
      setR2Files(res.items);
      if (res.r2) setR2Usage(res.r2);
      setR2LoadedOnce(true);
      showToast(
        res.items.length === 0
          ? 'Aucun fichier enregistré dans R2 pour le moment.'
          : `${res.items.length} fichier(s) listé(s) sur R2.`
      );
    } catch (err) {
      setR2Error(err instanceof Error ? err.message : 'Impossible de lire les fichiers R2.');
    } finally {
      setR2Busy(false);
    }
  };

  const handleUploadR2File = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !cfLicense?.active) return;
    setR2Error(null);
    if (file.size > MAX_R2_FILE_BYTES) {
      setR2Error(
        `Fichier trop volumineux (${(file.size / (1024 * 1024)).toFixed(1)} Mo). Limite R2 : 10 Mo maximum.`
      );
      return;
    }
    const cleanId = sanitizeR2FileId(file.name);
    const existing = r2Files.find((f) => f.fileId === cleanId);
    setR2Busy(true);
    try {
      const uploaded = await uploadCloudflareR2File(
        licenseUrlDraft,
        cfLicense,
        cleanId,
        file,
        existing?.revision ?? 0
      );
      if (uploaded.r2) setR2Usage(uploaded.r2);
      const list = await fetchCloudflareR2Files(licenseUrlDraft, uploaded.license);
      setR2Files(list.items);
      if (list.r2) setR2Usage(list.r2);
      setR2LoadedOnce(true);
      showToast(`Fichier « ${uploaded.fileId} » sauvegardé sur R2 (${formatBytes(uploaded.sizeBytes)}).`);
    } catch (err) {
      setR2Error(err instanceof Error ? err.message : 'Échec de l’envoi sur R2.');
    } finally {
      setR2Busy(false);
    }
  };

  const handleDownloadR2File = async (fileId: string) => {
    if (!cfLicense?.active) return;
    setR2Error(null);
    setR2Busy(true);
    try {
      const res = await downloadCloudflareR2File(licenseUrlDraft, cfLicense, fileId);
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileId;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Fichier « ${fileId} » téléchargé.`);
    } catch (err) {
      setR2Error(err instanceof Error ? err.message : 'Échec du téléchargement R2.');
    } finally {
      setR2Busy(false);
    }
  };

  const activeR2 = r2Usage || cfQuota?.r2 || null;

  const licenseValidOffline = isLicenseCurrentlyValidOffline(cfLicense);

  const buildExportPayload = () => ({
    displayName: profile?.displayName || user?.displayName || 'utilisateur',
    profile,
    goals,
    gratitude,
    dialogues,
    divineInstructions,
    prayers,
    testimonies,
    books,
    bibles,
    bibleNotes,
    sermons,
    sermonNotes,
    meditations,
    affirmations,
    ...loadLocalWorkspaceExtras(),
  });

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setConfirmReplaceOpen(false);
    try {
      const text = await file.text();
      const result = parseAndValidateBackupJson(text);
      setBackupPreview({ fileName: file.name, result });
    } catch {
      setBackupPreview({
        fileName: file.name,
        result: { ok: false, error: 'Impossible de lire ce fichier.' },
      });
    }
  };

  const handleApplyBackupRestore = async (mode: 'merge' | 'replace') => {
    if (!backupPreview || !backupPreview.result.ok) return;
    setRestoringBackup(true);
    try {
      await restoreWorkspaceBackup(backupPreview.result.data, mode);
      setBackupPreview(null);
      setConfirmReplaceOpen(false);
    } finally {
      setRestoringBackup(false);
    }
  };

  const settingsTabs: { id: SettingsTab; label: string; icon: typeof Palette }[] = [
    { id: 'appearance', label: t.settings.tabAppearance, icon: Palette },
    { id: 'backup', label: t.settings.tabBackup, icon: HardDrive },
    { id: 'ai', label: t.settings.tabAi, icon: Shield },
    { id: 'profile', label: t.settings.tabProfile, icon: User },
  ];

  return (
    <div className="mx-auto max-w-4xl min-w-0 space-y-6 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] uppercase text-[var(--app-gold)]">
            Personnalisation & autonomie
          </p>
          <h1 className="mt-1 font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
            {t.sectionTitles.settings}
          </h1>
          <p className="mt-1 text-sm text-[var(--app-ink-muted)]">
            Choisissez votre ambiance visuelle, votre mode de synchronisation et vos rappels quotidiens.
          </p>
        </div>
        {onOpenGuide && (
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            {t.common.guide}
          </button>
        )}
      </div>

      {/* Responsive Settings Tabs */}
      <nav
        aria-label="Catégories de réglages"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1.5 sm:grid-cols-4"
      >
        {settingsTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-[var(--app-surface)] text-[var(--app-accent)] shadow-xs ring-1 ring-[var(--app-border)]'
                  : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Language Selector (FR / MG) */}
      {activeTab === 'appearance' && (
        <section className="app-surface space-y-3 rounded-2xl p-5">
          <div className="flex items-start gap-2.5">
            <Globe className="mt-0.5 h-5 w-5 shrink-0 text-[var(--app-accent)]" />
            <div>
              <h2 className="font-serif text-xl text-[var(--app-ink)]">{t.common.languageTitle}</h2>
              <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">{t.common.languageDesc}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setLanguage('fr');
                showToast('Langue : Français');
              }}
              className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
                language === 'fr'
                  ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)] ring-1 ring-[var(--app-accent)]'
                  : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]/50'
              }`}
            >
              <span>🇫🇷</span>
              <span>{t.common.french}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLanguage('mg');
                showToast('Fiteny : Malagasy');
              }}
              className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
                language === 'mg'
                  ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)] ring-1 ring-[var(--app-accent)]'
                  : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]/50'
              }`}
            >
              <span>🇲🇬</span>
              <span>{t.common.malagasy}</span>
            </button>
          </div>
        </section>
      )}

      {activeTab === 'backup' && (
        <section className="app-surface space-y-3 rounded-2xl p-5">
          <div className="flex items-start gap-2.5">
            <Download className="mt-0.5 h-5 w-5 shrink-0 text-[var(--app-gold)]" />
            <div>
              <h2 className="font-serif text-xl text-[var(--app-ink)]">{t.common.downloadResources}</h2>
              <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
                {t.common.downloadResourcesDesc}
              </p>
            </div>
          </div>
          <a
            href={BIBLE_DOWNLOAD_FOLDER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="app-accent-btn inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t.common.openDrive}
          </a>
        </section>
      )}

      {/* 5 Premium Themes Gallery */}
      {activeTab === 'appearance' && (
        <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <div>
          <h2 className="font-serif text-2xl text-[var(--app-ink)]">Thèmes premium</h2>
          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
            Cinq harmonies typographiques conçues pour la lecture prolongée, de jour comme de nuit.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {APP_THEMES.map((t) => {
            const active = appTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setAppTheme(t.id)}
                className={`group flex min-w-0 cursor-pointer flex-col rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]'
                    : 'border-[var(--app-border)] hover:border-[var(--app-border-strong)]'
                }`}
                style={{ backgroundColor: t.bg }}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-4 w-4 rounded-full border border-black/15"
                      style={{ backgroundColor: t.surface }}
                    />
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: t.accent }}
                    />
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: t.gold }}
                    />
                  </div>
                  {active && (
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: t.accent, color: t.isDark ? '#111316' : '#FFFFFF' }}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <p
                  className="mt-3 font-serif text-lg font-medium leading-tight"
                  style={{ color: t.isDark ? '#F2EFEA' : '#1C1917' }}
                >
                  {t.label}
                </p>
                <p
                  className="mt-0.5 text-xs"
                  style={{ color: t.isDark ? '#A6A29A' : '#57534E' }}
                >
                  {t.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Custom Theme Personalization */}
        <div className="space-y-4 border-t border-[var(--app-border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--app-accent)]" />
              <h3 className="font-serif text-lg font-medium text-[var(--app-ink)]">
                Personnaliser ce thème
              </h3>
            </div>
            {(customTheme.accentColor ||
              customTheme.goldColor ||
              customTheme.bgColor ||
              customTheme.bibleBarStyle !== 'surface') && (
              <button
                type="button"
                onClick={() => {
                  const reset = resetCustomThemePrefs(isCurrentThemeDark);
                  setCustomTheme(reset);
                  showToast('Couleurs d’origine du thème restaurées.');
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
              >
                <RotateCcw className="h-3 w-3" />
                Réinitialiser
              </button>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Accent Color */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--app-ink-muted)]">
                Couleur d’accent principale
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((sw) => {
                  const selected = customTheme.accentColor.toLowerCase() === sw.color.toLowerCase();
                  return (
                    <button
                      key={sw.color}
                      type="button"
                      title={sw.label}
                      onClick={() => updateCustomTheme({ accentColor: sw.color })}
                      className={`h-7 w-7 cursor-pointer rounded-full border transition ${
                        selected ? 'ring-2 ring-[var(--app-ink)] ring-offset-2' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: sw.color }}
                      aria-label={sw.label}
                    />
                  );
                })}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1 text-[11px] text-[var(--app-ink)]">
                  <input
                    type="color"
                    value={customTheme.accentColor || '#1E3A5F'}
                    onChange={(e) => updateCustomTheme({ accentColor: e.target.value })}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span>Libre</span>
                </label>
              </div>
            </div>

            {/* Secondary / Gold Color */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--app-ink-muted)]">
                Couleur secondaire (or & repères)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {GOLD_SWATCHES.map((sw) => {
                  const selected = customTheme.goldColor.toLowerCase() === sw.color.toLowerCase();
                  return (
                    <button
                      key={sw.color}
                      type="button"
                      title={sw.label}
                      onClick={() => updateCustomTheme({ goldColor: sw.color })}
                      className={`h-7 w-7 cursor-pointer rounded-full border transition ${
                        selected ? 'ring-2 ring-[var(--app-ink)] ring-offset-2' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: sw.color }}
                      aria-label={sw.label}
                    />
                  );
                })}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1 text-[11px] text-[var(--app-ink)]">
                  <input
                    type="color"
                    value={customTheme.goldColor || '#8B6D3B'}
                    onChange={(e) => updateCustomTheme({ goldColor: e.target.value })}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span>Libre</span>
                </label>
              </div>
            </div>
          </div>

          {/* Bible Top/Bottom Bar Style */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--app-ink-muted)]">
              Style des bandeaux de la Bible (haut & bas)
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['surface', 'Assorti au thème (recommandé)'],
                  ['accent', 'Couleur d’accent'],
                  ['dark', 'Contraste sombre'],
                ] as [BibleBarStyle, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateCustomTheme({ bibleBarStyle: id })}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    customTheme.bibleBarStyle === id
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Live mini bar preview */}
            <div className="bible-themed-bar mt-2 flex h-10 items-center justify-between rounded-xl px-3 text-xs shadow-xs">
              <span className="bible-bar-btn rounded-md px-2 py-1 text-[10px] font-semibold">
                ‹ Retour · Bible
              </span>
              <div className="flex items-center gap-1.5">
                <span className="bible-bar-arrow inline-flex h-6 w-6 items-center justify-center rounded text-[11px] font-bold">
                  ←
                </span>
                <span className="bible-bar-btn rounded px-2 py-0.5 text-[10px] font-bold">
                  GEN 1:1
                </span>
                <span className="bible-bar-arrow inline-flex h-6 w-6 items-center justify-center rounded text-[11px] font-bold">
                  →
                </span>
              </div>
            </div>
          </div>

          {/* Optional Background Tint */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-[var(--app-ink-muted)]">Fond personnalisé (optionnel) :</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-[11px] text-[var(--app-ink)]">
              <input
                type="color"
                value={customTheme.bgColor || (isCurrentThemeDark ? '#111316' : '#FBF9F5')}
                onChange={(e) => updateCustomTheme({ bgColor: e.target.value })}
                className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
              />
              <span>{customTheme.bgColor || 'Par défaut'}</span>
            </label>
            {customTheme.bgColor && (
              <button
                type="button"
                onClick={() => updateCustomTheme({ bgColor: '' })}
                className="cursor-pointer text-[11px] text-[var(--app-ink-muted)] underline"
              >
                Retirer le fond
              </button>
            )}
          </div>
        </div>
      </section>
      )}

      {/* Parallel Sync Mode & Cloudflare Paid License */}
      {activeTab === 'backup' && (
      <section className="app-surface space-y-5 rounded-2xl p-5 sm:p-6">
        <div>
          <h2 className="font-serif text-2xl text-[var(--app-ink)]">
            Synchronisation & licence (Hors ligne d’abord)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
            L’application fonctionne intégralement hors ligne par défaut. Activez en parallèle Firebase ou votre propre backend Cloudflare Workers / D1 avec licence payante.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {(['local', 'firebase', 'cloudflare'] as SyncMode[]).map((mode) => {
            const info = SYNC_MODE_LABELS[mode];
            const active = syncMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setSyncMode(mode)}
                className={`flex min-w-0 cursor-pointer flex-col rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                    : 'border-[var(--app-border)] bg-[var(--app-bg)] hover:border-[var(--app-border-strong)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {mode === 'local' ? (
                    <HardDrive className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
                  ) : mode === 'firebase' ? (
                    <Cloud className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
                  ) : (
                    <KeyRound className="h-4 w-4 shrink-0 text-[var(--app-gold)]" />
                  )}
                  <span className="truncate text-xs font-semibold text-[var(--app-ink)]">
                    {mode === 'local' ? 'Local seul' : mode === 'firebase' ? 'Firebase' : 'Cloudflare'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--app-ink-muted)]">
                  {info.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Firebase panel */}
        {syncMode === 'firebase' && (
          <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
            {user ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--app-ink)]">Compte Google connecté</p>
                  <p className="break-all text-xs text-[var(--app-ink-muted)]">{user.email}</p>
                  {lastSyncedAt && (
                    <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)] tabular-nums">
                      Dernière sync : {new Date(lastSyncedAt).toLocaleString('fr-FR')}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={refreshAll}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-ink)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Synchroniser
                  </button>
                  <button
                    type="button"
                    onClick={signOut}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-400/40 px-3 text-xs font-medium text-red-600 dark:text-red-400"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Déconnecter
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[var(--app-ink-muted)]">
                  Connectez votre compte Google pour sauvegarder et fusionner vos données locales sur Firebase.
                </p>
                <button
                  type="button"
                  onClick={signIn}
                  className="app-accent-btn inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-xs font-medium"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Continuer avec Google
                </button>
              </div>
            )}
          </div>
        )}

        {/* Cloudflare AppForge V3 panel */}
        {syncMode === 'cloudflare' && (
          <div className="space-y-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
            {/* Cloudflare technical URLs hidden by default for commercial buyers */}
            <div className="border-b border-[var(--app-border)] pb-3">
              <button
                type="button"
                onClick={() => setShowAdvancedCf((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
              >
                <span>Configuration technique (avancée · réservée à l’administrateur)</span>
                {showAdvancedCf ? (
                  <ChevronUp className="h-4 w-4 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0" />
                )}
              </button>

              {showAdvancedCf && (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="min-w-0 sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                        Serveur de licence
                      </label>
                      <input
                        type="url"
                        value={licenseUrlDraft}
                        onChange={(e) => setLicenseUrlDraft(e.target.value)}
                        placeholder={DEFAULT_CF_LICENSE_URL}
                        className="min-h-[40px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                        ID Produit
                      </label>
                      <input
                        type="text"
                        value={productIdDraft}
                        onChange={(e) => setProductIdDraft(e.target.value.toUpperCase())}
                        placeholder={DEFAULT_CF_PRODUCT_ID}
                        className="min-h-[40px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 font-mono text-xs text-[var(--app-ink)]"
                      />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                      Serveur secondaire (optionnel)
                    </label>
                    <input
                      type="url"
                      value={cloudUrlDraft}
                      onChange={(e) => setCloudUrlDraft(e.target.value)}
                      placeholder={DEFAULT_CF_CLOUD_URL}
                      className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveWorkerUrls}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-ink)]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Enregistrer
                    </button>
                    <button
                      type="button"
                      disabled={checkingWorkers}
                      onClick={handleTestWorkers}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-accent)] disabled:opacity-50"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      {checkingWorkers ? 'Test en cours…' : 'Tester la connexion'}
                    </button>
                  </div>

                  {probeResult && (
                    <div className="grid grid-cols-1 gap-2 pt-1 text-[11px] sm:grid-cols-2">
                      {([
                        ['Serveur principal', probeResult.license],
                        ['Serveur secondaire', probeResult.cloud],
                      ] as [string, EndpointCheckResult][]).map(([label, r]) => (
                        <div
                          key={label}
                          className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5"
                        >
                          <p className="font-semibold text-[var(--app-ink)]">
                            {label} ·{' '}
                            <span
                              className={
                                r.reachable
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {r.reachable ? `En ligne (${r.status ?? 'OK'})` : 'Indisponible'}
                            </span>
                          </p>
                          <p className="mt-0.5 break-words text-[var(--app-ink-muted)]">{r.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {cfConflict && (
              <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
                <p className="font-semibold text-[var(--app-ink)]">
                  Conflit de version détecté (HTTP 409)
                </p>
                <p className="text-[var(--app-ink-muted)]">
                  Une version plus récente (révision {cfConflict.remoteRevision}) existe sur votre Cloud Cloudflare. Aucune donnée n’a été écrasée automatiquement.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={resolveCfConflictUseRemote}
                    className="min-h-[36px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 font-medium text-[var(--app-ink)]"
                  >
                    Charger la version Cloud
                  </button>
                  <button
                    type="button"
                    disabled={cfSyncBusy}
                    onClick={resolveCfConflictForceLocal}
                    className="app-accent-btn min-h-[36px] rounded-lg px-3 font-medium disabled:opacity-50"
                  >
                    Écraser avec ma version locale
                  </button>
                  <button
                    type="button"
                    onClick={dismissCfConflict}
                    className="min-h-[36px] px-2 text-[var(--app-ink-muted)] hover:underline"
                  >
                    Plus tard
                  </button>
                </div>
              </div>
            )}

            {cfLicense?.active ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--app-ink)]">
                      {cfLicense.plan || 'Pro'} ·{' '}
                      {licenseValidOffline ? 'Valide hors ligne' : 'Vérification recommandée'}
                    </p>
                    <p className="break-all text-xs text-[var(--app-ink-muted)]">
                      Produit : {cfLicense.productId || cfProductId} · Code : {cfLicense.keyMask || '••••'}
                      {typeof cfLicense.revision === 'number' ? ` · Rév. ${cfLicense.revision}` : ''}
                    </p>
                    {cfLicense.expiresAt && (
                      <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)] tabular-nums">
                        Expiration : {formatFrenchDate(cfLicense.expiresAt.slice(0, 10))}
                      </p>
                    )}
                    {lastSyncedAt && (
                      <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)] tabular-nums">
                        Dernière sync : {new Date(lastSyncedAt).toLocaleString('fr-FR')}
                      </p>
                    )}
                    {cfQuota && (
                      <p className="mt-0.5 text-[11px] text-[var(--app-gold)] tabular-nums">
                        Quota : {cfQuota.summary}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={clearCfLicense}
                    className="cursor-pointer text-xs text-red-600 hover:underline dark:text-red-400"
                  >
                    Retirer
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={cfSyncBusy}
                    onClick={handleCfPush}
                    className="app-accent-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Envoyer Snapshot
                  </button>
                  <button
                    type="button"
                    disabled={cfSyncBusy}
                    onClick={handleCfPull}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 text-xs font-medium text-[var(--app-ink)] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Récupérer Snapshot
                  </button>
                  <button
                    type="button"
                    disabled={cfSyncBusy}
                    onClick={handleVerifyStatus}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-ink)] disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Vérifier statut
                  </button>
                  <button
                    type="button"
                    disabled={cfSyncBusy}
                    onClick={handleRefreshQuota}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-ink-muted)] disabled:opacity-50"
                  >
                    Quota Cloud
                  </button>
                </div>
                <p className="text-[11px] text-[var(--app-ink-muted)]">
                  Règle AppForge V3 : snapshot D1 limité à 450 Ko, renouvellement automatique du jeton Cloud (6h), aucun écrasement silencieux en cas de conflit.
                </p>

                {/* Manual R2 Backup Panel (opt-in, strictly <= 10 Mo/file) */}
                <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--app-ink)]">
                        Sauvegarde manuelle R2 (fichiers ≤ 10 Mo)
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">
                        Les audios, livres PDF/EPUB et images restent locaux par défaut — aucun envoi automatique vers R2.
                      </p>
                    </div>
                    {activeR2 && (
                      <span
                        className={`shrink-0 text-[11px] font-medium ${
                          activeR2.available
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {activeR2.available ? 'R2 actif' : 'R2 indisponible'}
                      </span>
                    )}
                  </div>

                  {activeR2 && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--app-ink-muted)] tabular-nums">
                        <span>
                          {formatBytes(activeR2.usedBytes)} / {formatBytes(activeR2.maxBytes)} utilisés
                          {activeR2.percentUsed ? ` (${activeR2.percentUsed}%)` : ''}
                        </span>
                        <span>
                          {activeR2.fileCount} / {activeR2.maxFiles} fichiers · max{' '}
                          {formatBytes(activeR2.maxFileBytes)}/fichier
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-border)]">
                        <div
                          className="h-full bg-[var(--app-gold)] transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              activeR2.maxBytes > 0
                                ? Math.round((activeR2.usedBytes / activeR2.maxBytes) * 100)
                                : 0
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <input
                    ref={r2FileInputRef}
                    type="file"
                    onChange={handleUploadR2File}
                    className="hidden"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={r2Busy}
                      onClick={() => r2FileInputRef.current?.click()}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-gold)]/50 bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-ink)] disabled:opacity-50"
                    >
                      {r2Busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                      )}
                      Envoyer un fichier (≤ 10 Mo)
                    </button>
                    <button
                      type="button"
                      disabled={r2Busy}
                      onClick={handleLoadR2Files}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)] disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Actualiser la liste R2
                    </button>
                  </div>

                  {r2Error && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{r2Error}</p>
                  )}

                  {r2LoadedOnce && r2Files.length === 0 && !r2Error && (
                    <p className="text-[11px] text-[var(--app-ink-muted)]">
                      Aucun fichier sauvegardé dans votre espace R2 pour le moment.
                    </p>
                  )}

                  {r2Files.length > 0 && (
                    <div className="divide-y divide-[var(--app-border)] rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]">
                      {r2Files.map((f) => (
                        <div
                          key={f.fileId}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-mono text-[11px] font-medium text-[var(--app-ink)]">
                              {f.fileId}
                            </p>
                            <p className="text-[10px] text-[var(--app-ink-muted)] tabular-nums">
                              {formatBytes(f.sizeBytes)} · rév. {f.revision}
                              {f.updatedAt
                                ? ` · ${new Date(f.updatedAt).toLocaleDateString('fr-FR')}`
                                : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={r2Busy}
                            onClick={() => handleDownloadR2File(f.fileId)}
                            className="inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-[11px] font-medium text-[var(--app-accent)] hover:border-[var(--app-accent)] disabled:opacity-50"
                          >
                            <Download className="h-3 w-3" />
                            Télécharger
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleActivateLicense} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Code de licence (sans e-mail requis — règle V3)
                  </label>
                  <input
                    type="text"
                    value={licenseKeyDraft}
                    onChange={(e) => setLicenseKeyDraft(e.target.value)}
                    placeholder="Saisissez votre code d’activation AppForge"
                    className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={cfSyncBusy}
                    className="app-accent-btn inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-medium disabled:opacity-50"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {cfSyncBusy ? 'Activation…' : 'Activer le code'}
                  </button>
                  <button
                    type="button"
                    disabled={cfSyncBusy}
                    onClick={handleStartTrial}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-[var(--app-gold)]/50 bg-[var(--app-surface)] px-4 text-xs font-medium text-[var(--app-ink)] disabled:opacity-50"
                  >
                    Démarrer l’essai 7 jours
                  </button>
                </div>
              </form>
            )}
            {licenseError && (
              <p className="text-xs text-red-600 dark:text-red-400">{licenseError}</p>
            )}
          </div>
        )}
      </section>
      )}

      {/* Profile */}
      {activeTab === 'profile' && (
      <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl text-[var(--app-ink)]">Profil</h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={120}
            className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 text-sm"
          />
          <button
            type="button"
            onClick={handleSaveName}
            className="app-accent-btn min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-5 text-xs font-medium"
          >
            Enregistrer
          </button>
        </div>
      </section>
      )}

      {/* Global Typography, Reader, Hero & Motivation Banner */}
      {activeTab === 'appearance' && (
      <>
      <section className="app-surface space-y-5 rounded-2xl p-5 sm:p-6">
        <div>
          <h2 className="font-serif text-2xl text-[var(--app-ink)]">
            Typographie des notes, analyses & méditations
          </h2>
          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
            Ces réglages s’appliquent instantanément aux notes de sermon, analyses de livres,
            prédications, méditations et dialogues.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
              Police
            </label>
            <select
              value={typoPrefs.fontFamily}
              onChange={(e) =>
                updateTypoPrefs({ fontFamily: e.target.value as TypoFontFamily })
              }
              className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
            >
              {FONT_FAMILY_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)] tabular-nums">
              Taille ({typoPrefs.fontSize}px)
            </label>
            <input
              type="range"
              min={13}
              max={24}
              value={typoPrefs.fontSize}
              onChange={(e) => updateTypoPrefs({ fontSize: Number(e.target.value) })}
              className="mt-2.5 w-full accent-[var(--app-accent)]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
              Interligne
            </label>
            <select
              value={typoPrefs.lineHeight}
              onChange={(e) =>
                updateTypoPrefs({ lineHeight: e.target.value as TypoLineHeight })
              }
              className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
            >
              {LINE_HEIGHT_OPTIONS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
              Largeur & alignement
            </label>
            <div className="flex gap-1.5">
              <select
                value={typoPrefs.contentWidth}
                onChange={(e) =>
                  updateTypoPrefs({ contentWidth: e.target.value as TypoContentWidth })
                }
                aria-label="Largeur de lecture"
                className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 text-xs text-[var(--app-ink)]"
              >
                {CONTENT_WIDTH_OPTIONS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => updateTypoPrefs({ textAlign: 'left' })}
                aria-label="Aligner à gauche"
                className={`flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-lg border ${
                  typoPrefs.textAlign === 'left'
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                }`}
              >
                <AlignLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => updateTypoPrefs({ textAlign: 'justify' })}
                aria-label="Justifier"
                className={`flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-lg border ${
                  typoPrefs.textAlign === 'justify'
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                }`}
              >
                <AlignJustify className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Live preview */}
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4 sm:p-5">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--app-gold)]">
            Aperçu en direct
          </p>
          <MarkdownText
            text={`## Méditation du matin\n\n> Ta parole est une lampe à mes pieds, et une lumière sur mon sentier. *(Psaume 119:105)*\n\nVoici une ==note mise en forme== avec **gras**, *italique* et structure claire :\n- Idée centrale à retenir\n- Application concrète pour la journée`}
          />
        </div>
      </section>

      {/* Reading Preferences */}
      <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl text-[var(--app-ink)]">Confort du lecteur de livres</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
              Papier du lecteur
            </label>
            <select
              value={profile?.readerTheme || 'alabaster'}
              onChange={(e) =>
                safeUpdateProfile({ readerTheme: e.target.value as ReaderTheme })
              }
              className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm"
            >
              <option value="alabaster">Albâtre</option>
              <option value="sepia">Sépia</option>
              <option value="night">Nuit</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
              Police de lecture
            </label>
            <select
              value={profile?.readerFont || 'lora'}
              onChange={(e) => safeUpdateProfile({ readerFont: e.target.value as ReaderFont })}
              className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm"
            >
              <option value="lora">Lora</option>
              <option value="cormorant">Cormorant Garamond</option>
              <option value="manrope">Manrope</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)] tabular-nums">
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
              className="mt-2 w-full accent-[var(--app-accent)]"
            />
          </div>
        </div>
      </section>

      {/* Custom Dashboard Hero Background Image */}
      <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl text-[var(--app-ink)]">
              Image de fond de l’accueil
            </h2>
            <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
              Personnalisez la bannière de bienvenue avec votre propre photo (stockée hors ligne et compressée automatiquement).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={heroInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file || !file.type.startsWith('image/')) return;
                setHeroBusy(true);
                try {
                  const compressed = await compressImageFile(file, 1600, 0.82);
                  await saveVisualImage(dashboardHeroImageKey(), compressed);
                  window.dispatchEvent(new Event('ese-hero-bg-updated'));
                  showToast('Image de fond d’accueil mise à jour.');
                } catch {
                  showToast('Impossible de charger cette image.');
                } finally {
                  setHeroBusy(false);
                }
              }}
            />
            <button
              type="button"
              disabled={heroBusy}
              onClick={() => heroInputRef.current?.click()}
              className="app-accent-btn inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-60"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{heroBusy ? 'Compression…' : 'Choisir une image'}</span>
            </button>
            {heroPreviewUrl && (
              <button
                type="button"
                disabled={heroBusy}
                onClick={async () => {
                  setHeroBusy(true);
                  try {
                    await deleteVisualImage(dashboardHeroImageKey());
                    window.dispatchEvent(new Event('ese-hero-bg-updated'));
                    showToast('Image de fond par défaut restaurée.');
                  } finally {
                    setHeroBusy(false);
                  }
                }}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 text-xs font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Par défaut</span>
              </button>
            )}
          </div>
        </div>
        <div className="relative h-28 w-full overflow-hidden rounded-xl border border-[var(--app-border)] bg-[#1F242A] sm:h-36">
          <img
            src={heroPreviewUrl || ASSETS.heroMorning}
            alt="Aperçu de la bannière d’accueil"
            className="h-full w-full object-cover"
          />
          <div
            className={`absolute inset-0 ${
              heroTextPrefs.showText
                ? 'bg-gradient-to-t from-black/75 via-black/25 to-transparent'
                : 'bg-black/15'
            }`}
          />
          {heroTextPrefs.showText && (
            <div className="absolute inset-x-4 bottom-3 text-white">
              {heroTextPrefs.showGreeting && (
                <p className="truncate font-serif text-lg">
                  {heroTextPrefs.greetingOverride.trim() ||
                    `${t.dashboard.greetingPrefix}, ${profile?.displayName?.split(' ')[0] || 'bienvenue'}.`}
                </p>
              )}
              {heroTextPrefs.showEncouragement && heroTextPrefs.subtitleOverride.trim() && (
                <p className="truncate text-[11px] text-white/85">{heroTextPrefs.subtitleOverride}</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-[var(--app-border)] pt-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-medium text-[var(--app-ink)]">
              {t.heroPrefs.panelTitle}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetHeroTextPrefs();
                showToast('Texte d’accueil réinitialisé.');
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t.heroPrefs.resetText}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--app-ink)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showText}
                onChange={(e) => updateHeroTextPrefs({ showText: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showOverlayText}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--app-ink-muted)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showGreeting}
                onChange={(e) => updateHeroTextPrefs({ showGreeting: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showGreetingToggle}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--app-ink-muted)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showEncouragement}
                onChange={(e) => updateHeroTextPrefs({ showEncouragement: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showEncouragementToggle}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--app-ink-muted)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showVerse}
                onChange={(e) => updateHeroTextPrefs({ showVerse: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showVerseToggle}</span>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.greetingLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.greetingOverride}
                onChange={(e) => updateHeroTextPrefs({ greetingOverride: e.target.value })}
                placeholder={t.heroPrefs.greetingPlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.verseRefLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.verseRefOverride}
                onChange={(e) => updateHeroTextPrefs({ verseRefOverride: e.target.value })}
                placeholder={t.heroPrefs.verseRefPlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.subtitleLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.subtitleOverride}
                onChange={(e) => updateHeroTextPrefs({ subtitleOverride: e.target.value })}
                placeholder={t.heroPrefs.subtitlePlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.verseTextLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.verseTextOverride}
                onChange={(e) => updateHeroTextPrefs({ verseTextOverride: e.target.value })}
                placeholder={t.heroPrefs.verseTextPlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Motivation Verse Scrolling Banner */}
      <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl text-[var(--app-ink)]">
              Versets d’encouragement défilants
            </h2>
            <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
              Bandeau motivant affiché en haut de chaque section (hors lecture biblique). Personnalisez vos versets et le mode de défilement.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--app-ink)]">
            <input
              type="checkbox"
              checked={versePrefs.enabled}
              onChange={(e) => updateVersePrefs({ ...versePrefs, enabled: e.target.checked })}
              className="accent-[var(--app-accent)]"
            />
            <span>Afficher le bandeau</span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-medium text-[var(--app-ink-muted)]">Mode d’animation</p>
            <div className="flex gap-2">
              {([
                ['rotate', 'Rotation douce'],
                ['marquee', 'Défilement continu'],
              ] as const).map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  onClick={() => updateVersePrefs({ ...versePrefs, mode: modeId })}
                  className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    versePrefs.mode === modeId
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)] tabular-nums">
              Intervalle / vitesse ({versePrefs.intervalSec} s)
            </label>
            <input
              type="range"
              min={4}
              max={60}
              value={versePrefs.intervalSec}
              onChange={(e) =>
                updateVersePrefs({ ...versePrefs, intervalSec: Number(e.target.value) })
              }
              className="mt-2 w-full accent-[var(--app-accent)]"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--app-ink-muted)]">
              Mes versets ({versePrefs.verses.length})
            </p>
            <button
              type="button"
              onClick={() => {
                updateVersePrefs({ ...versePrefs, verses: getDefaultMotivationVerses() });
                showToast('Versets par défaut restaurés.');
              }}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
            >
              <RotateCcw className="h-3 w-3" />
              Restaurer
            </button>
          </div>

          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {versePrefs.verses.map((v) => (
              <div
                key={v.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-serif italic text-[var(--app-ink)]">« {v.text} »</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[var(--app-gold)]">{v.reference}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const remaining = versePrefs.verses.filter((item) => item.id !== v.id);
                    if (remaining.length === 0) {
                      showToast('Gardez au moins un verset ou désactivez le bandeau.');
                      return;
                    }
                    updateVersePrefs({ ...versePrefs, verses: remaining });
                  }}
                  aria-label="Retirer ce verset"
                  className="shrink-0 cursor-pointer p-1 text-[var(--app-ink-muted)] hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid gap-2 pt-1 sm:grid-cols-12">
            <input
              type="text"
              value={newVerseRef}
              onChange={(e) => setNewVerseRef(e.target.value)}
              placeholder="Réf. (ex: Psaume 23:1)"
              className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)] sm:col-span-4"
            />
            <input
              type="text"
              value={newVerseText}
              onChange={(e) => setNewVerseText(e.target.value)}
              placeholder="Texte du verset encourageant…"
              className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)] sm:col-span-6"
            />
            <button
              type="button"
              onClick={() => {
                if (!newVerseText.trim()) {
                  showToast('Saisissez le texte du verset.');
                  return;
                }
                const next = [
                  ...versePrefs.verses,
                  {
                    id: `custom-${Date.now()}`,
                    reference: newVerseRef.trim() || 'Parole',
                    text: newVerseText.trim(),
                  },
                ];
                updateVersePrefs({ ...versePrefs, verses: next });
                setNewVerseRef('');
                setNewVerseText('');
                showToast('Verset ajouté au bandeau.');
              }}
              className="app-accent-btn inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-lg px-3 text-xs font-medium sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter
            </button>
          </div>
        </div>
      </section>
      </>
      )}

      {/* Reminders */}
      {activeTab === 'profile' && (
      <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl text-[var(--app-ink)]">Rappels quotidiens</h2>
          {notifStatus !== 'unsupported' && notifStatus !== 'granted' && (
            <button
              type="button"
              onClick={handleRequestNotifications}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 text-xs font-medium"
            >
              <Bell className="h-3.5 w-3.5" />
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
              className="flex items-center justify-between gap-3 border-b border-[var(--app-border)] py-2 last:border-b-0"
            >
              <label className="inline-flex min-w-0 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(profile?.[toggleKey])}
                  onChange={(e) =>
                    safeUpdateProfile({ [toggleKey]: e.target.checked } as Partial<UserProfile>)
                  }
                  className="shrink-0 accent-[var(--app-accent)]"
                />
                <span className="truncate">{label}</span>
              </label>
              <input
                type="time"
                value={(profile?.[timeKey] as string) || '08:00'}
                onChange={(e) =>
                  safeUpdateProfile({ [timeKey]: e.target.value } as Partial<UserProfile>)
                }
                className="shrink-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
          ))}
        </div>
      </section>
      )}

      {/* AI Privacy Controls & Usage Stats */}
      {activeTab === 'ai' && (
      <>
      <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl text-[var(--app-ink)]">Confidentialité & accès de l’IA</h2>
        <p className="text-xs leading-relaxed text-[var(--app-ink-muted)]">
          Par défaut, vos journaux sont strictement exclus de l’assistant IA. Activez uniquement les sources que vous acceptez de partager.
        </p>
        <div className="grid gap-3 pt-1 sm:grid-cols-2">
          {([
            ['aiAccessGoals', 'Objectifs spirituels'],
            ['aiAccessGratitude', 'Journal de gratitude'],
            ['aiAccessDialogues', 'Dialogue à deux voies'],
            ['aiAccessDivineInstructions', 'Instructions & Directives divines'],
            ['aiAccessPrayers', 'Prières & Intercession'],
            ['aiAccessTestimonies', 'Journal de témoignages'],
            ['aiAccessBooks', 'Métadonnées de la bibliothèque'],
          ] as [keyof UserProfile, string][]).map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-[var(--app-border)] p-3 text-sm"
            >
              <input
                type="checkbox"
                checked={Boolean(profile?.[key])}
                onChange={(e) =>
                  safeUpdateProfile({ [key]: e.target.checked } as Partial<UserProfile>)
                }
                className="accent-[var(--app-accent)]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* AI Usage & Cost Statistics */}
      <AiUsageStatsCard />
      </>
      )}

      {/* PWA Install & Complete Export / JSON Restore */}
      {activeTab === 'backup' && (
      <>
      <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl text-[var(--app-ink)]">Application mobile & hors ligne</h2>
        <PWAInstallButton variant="card" />
      </section>

      <section className="app-surface space-y-5 rounded-2xl p-5 sm:p-6">
        <div>
          <h2 className="font-serif text-2xl text-[var(--app-ink)]">
            {t.settings.backupExportTitle}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
            Inclut objectifs, habitudes, plans d’action, études bibliques, articles, journaux, méditations, déclarations et préférences.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              exportAllAsJson(buildExportPayload());
              showToast('Archive JSON complète téléchargée.');
            }}
            className="app-accent-btn inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.settings.exportJson}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportAllAsMarkdown(buildExportPayload());
              showToast('Archive Markdown complète téléchargée.');
            }}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-4 text-xs font-medium text-[var(--app-ink)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.settings.exportMd}</span>
          </button>
        </div>

        <div className="space-y-3 border-t border-[var(--app-border)] pt-4">
          <div>
            <h3 className="font-serif text-lg font-medium text-[var(--app-ink)]">
              {t.settings.importJsonTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
              {t.settings.importJsonDesc}
            </p>
          </div>

          <input
            ref={backupFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleSelectBackupFile}
            className="hidden"
          />

          <button
            type="button"
            disabled={restoringBackup}
            onClick={() => backupFileInputRef.current?.click()}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-4 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-50"
          >
            <FileUp className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            <span>{t.settings.chooseJsonFile}</span>
          </button>

          {backupPreview && !backupPreview.result.ok && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
              <span>
                <strong>{backupPreview.fileName}</strong> : {backupPreview.result.error}
              </span>
              <button
                type="button"
                onClick={() => setBackupPreview(null)}
                className="cursor-pointer font-semibold underline"
              >
                {t.settings.cancelImport}
              </button>
            </div>
          )}

          {backupPreview && backupPreview.result.ok && (
            <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--app-ink)]">
                    {backupPreview.fileName}
                  </p>
                  <p className="text-[11px] text-[var(--app-ink-muted)]">
                    {t.settings.previewDetected}
                    {backupPreview.result.exportedAt
                      ? ` · ${new Date(backupPreview.result.exportedAt).toLocaleString(
                          language === 'mg' ? 'mg-MG' : 'fr-FR'
                        )}`
                      : ''}
                    {backupPreview.result.displayName
                      ? ` · ${backupPreview.result.displayName}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={() => {
                    setBackupPreview(null);
                    setConfirmReplaceOpen(false);
                  }}
                  className="cursor-pointer text-xs text-[var(--app-ink-muted)] hover:underline"
                >
                  {t.settings.cancelImport}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                {(
                  [
                    ['Objectifs', backupPreview.result.summary.goals],
                    ['Habitudes', backupPreview.result.summary.habits],
                    ['Gratitudes', backupPreview.result.summary.gratitude],
                    ['Dialogues', backupPreview.result.summary.dialogues],
                    ['Directives', backupPreview.result.summary.divineInstructions],
                    ['Prières', backupPreview.result.summary.prayers],
                    ['Témoignages', backupPreview.result.summary.testimonies],
                    ['Études bib.', backupPreview.result.summary.bibleStudies],
                    ['Articles', backupPreview.result.summary.articles],
                    ['Prédications', backupPreview.result.summary.sermons],
                    ['Notes sermon', backupPreview.result.summary.sermonNotes],
                    ['Méditations', backupPreview.result.summary.meditations],
                    ['Déclarations', backupPreview.result.summary.affirmations],
                    ['Notes Bible', backupPreview.result.summary.bibleNotes],
                    ['Jours lecture', backupPreview.result.summary.readingDays],
                    ['Livres', backupPreview.result.summary.books],
                  ] as [string, number][]
                )
                  .filter(([, count]) => count > 0)
                  .map(([label, count]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5"
                    >
                      <span className="truncate text-[var(--app-ink-muted)]">{label}</span>
                      <span className="ml-1 font-semibold tabular-nums text-[var(--app-ink)]">
                        {count}
                      </span>
                    </div>
                  ))}
              </div>

              {confirmReplaceOpen && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[var(--app-ink)]">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    Les données locales actuelles seront remplacées par ce fichier. Continuer ?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={restoringBackup}
                      onClick={() => handleApplyBackupRestore('replace')}
                      className="cursor-pointer rounded-md bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                    >
                      Confirmer le remplacement
                    </button>
                    <button
                      type="button"
                      disabled={restoringBackup}
                      onClick={() => setConfirmReplaceOpen(false)}
                      className="cursor-pointer rounded-md border border-[var(--app-border)] px-2.5 py-1.5 text-[11px]"
                    >
                      {t.settings.cancelImport}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={() => handleApplyBackupRestore('merge')}
                  className="app-accent-btn inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-50"
                >
                  {restoringBackup && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{t.settings.mergeRestore}</span>
                </button>
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={() => setConfirmReplaceOpen(true)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/50 bg-[var(--app-surface)] px-3.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
                >
                  <span>{t.settings.replaceRestore}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
      </>
      )}
    </div>
  );
}
