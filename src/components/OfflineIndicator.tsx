import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 py-2 bg-[#1E3A5F] text-[#FBF9F5] dark:bg-[#2A3B52] text-xs flex items-center justify-center gap-2 border-b border-[#162C49] dark:border-[#394D68]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        Mode hors ligne — vos Bibles locales, audios et pages déjà chargées restent accessibles.
      </span>
    </div>
  );
}
