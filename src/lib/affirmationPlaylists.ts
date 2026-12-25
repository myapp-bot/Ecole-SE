import { notifyLocalExtrasMutated } from './extrasEvents';
import type { AmbientSoundId } from './types';

export interface AffirmationPlaylist {
  id: string;
  name: string;
  description?: string;
  affirmationIds: string[];
  pauseSec: number;
  loop: boolean;
  shuffle: boolean;
  ambientTrack: AmbientSoundId;
  updatedAt: string;
}

const PLAYLISTS_KEY = 'ese_affirmation_playlists_v1';

export function affirmationVoiceKey(affirmationId: string): string {
  return `affirmation_voice_${affirmationId}`;
}

export function loadAffirmationPlaylists(): AffirmationPlaylist[] {
  try {
    const raw = localStorage.getItem(PLAYLISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is AffirmationPlaylist =>
        Boolean(p && typeof p === 'object' && typeof (p as AffirmationPlaylist).id === 'string')
    );
  } catch {
    return [];
  }
}

export function saveAffirmationPlaylists(playlists: AffirmationPlaylist[]): void {
  try {
    localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
    notifyLocalExtrasMutated();
  } catch {
    // ignore quota errors
  }
}

export function generatePlaylistId(): string {
  return `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
