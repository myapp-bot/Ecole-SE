import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const {
    isInstalled,
    canShowInstall,
    canInstallNative,
    isIOS,
    showIOSInstructions,
    setShowIOSInstructions,
    promptInstall,
  } = usePWAInstall();

  const iosModal = showIOSInstructions ? (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={() => setShowIOSInstructions(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
        className="w-full max-w-sm bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            id="ios-install-title"
            className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA]"
          >
            Installer sur iPhone / iPad
          </h3>
          <button
            type="button"
            onClick={() => setShowIOSInstructions(false)}
            aria-label="Fermer"
            className="p-1 rounded-lg text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-[#57534E] dark:text-[#A6A29A] leading-relaxed list-decimal list-inside">
          <li>
            Ouvrez cette page dans <strong className="text-[#1C1917] dark:text-[#F2EFEA]">Safari</strong>.
          </li>
          <li>
            Touchez le bouton <Share className="inline w-3.5 h-3.5 mx-0.5 text-[#1E3A5F] dark:text-[#7EA6D8]" />{' '}
            <strong className="text-[#1C1917] dark:text-[#F2EFEA]">Partager</strong>.
          </li>
          <li>
            Sélectionnez{' '}
            <strong className="text-[#1C1917] dark:text-[#F2EFEA]">Sur l’écran d’accueil</strong> puis
            confirmez avec <strong className="text-[#1C1917] dark:text-[#F2EFEA]">Ajouter</strong>.
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSInstructions(false)}
          className="w-full py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] cursor-pointer"
        >
          Compris
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'header') {
    if (!canShowInstall) return null;
    return (
      <>
        <button
          type="button"
          onClick={() => void promptInstall()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1E3A5F]/25 dark:border-[#7EA6D8]/30 bg-[#1E3A5F]/8 dark:bg-[#7EA6D8]/12 text-xs font-medium text-[#1E3A5F] dark:text-[#7EA6D8] hover:bg-[#1E3A5F]/14 dark:hover:bg-[#7EA6D8]/20 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Installer</span>
        </button>
        {iosModal}
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div className="space-y-1">
          <p className="text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA] flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#1E3A5F] dark:text-[#7EA6D8]" />
            <span>
              {isInstalled
                ? 'Application installée sur cet appareil'
                : 'Installer École du Saint-Esprit'}
            </span>
          </p>
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] leading-relaxed">
            {isInstalled
              ? 'Vous utilisez déjà l’application en mode autonome depuis votre écran d’accueil.'
              : canInstallNative
                ? 'Ajoutez l’application à votre écran d’accueil pour un accès rapide en plein écran et hors ligne.'
                : isIOS
                  ? 'Sur iPhone ou iPad, ajoutez l’application depuis le menu Partager de Safari.'
                  : 'Ouvrez le menu de votre navigateur (Chrome, Edge, Brave…) puis choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ». La version APK Android locale est documentée dans ANDROID_APK_GUIDE.md.'}
          </p>
        </div>

        {canShowInstall && (
          <button
            type="button"
            onClick={() => void promptInstall()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Installer l’application</span>
          </button>
        )}
      </div>
      {iosModal}
    </>
  );
}
