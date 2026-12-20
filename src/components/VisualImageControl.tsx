import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Palette, Trash2, X } from 'lucide-react';
import { formatBytes } from '../lib/constants';
import {
  compressImageFile,
  type CompressedImageResult,
} from '../lib/visualMedia';

interface VisualImageControlProps {
  /** Preview URL of the currently selected/saved image */
  imageUrl: string | null;
  /** File size of the compressed image (bytes) if known */
  imageSizeBytes?: number;
  /** Optional hint used to pick a fitting serene palette */
  suggestedPrompt?: string;
  /** Aspect ratio for locally created artwork */
  aspectRatio?: '16:9' | '4:3' | '1:1';
  /** Compact layout for modals vs wider layout for studio cards */
  compact?: boolean;
  label?: string;
  onImageReady: (compressed: CompressedImageResult, previewUrl: string) => void;
  onImageRemove: () => void;
  onNotify?: (message: string) => void;
}

interface AmbientPreset {
  id: string;
  label: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  glow: string;
  hillBack: string;
  hillFront: string;
  sunX: number;
  sunY: number;
}

const AMBIENT_PRESETS: AmbientPreset[] = [
  {
    id: 'dawn',
    label: 'Aube dorée',
    skyTop: '#243B55',
    skyMid: '#7B8AA1',
    skyBottom: '#E9C89B',
    glow: 'rgba(255, 232, 184, 0.72)',
    hillBack: 'rgba(56, 73, 96, 0.42)',
    hillFront: 'rgba(28, 39, 55, 0.62)',
    sunX: 0.5,
    sunY: 0.58,
  },
  {
    id: 'peace-lake',
    label: 'Lac paisible',
    skyTop: '#1E3A5F',
    skyMid: '#4F7BA6',
    skyBottom: '#D6E2EC',
    glow: 'rgba(240, 248, 255, 0.7)',
    hillBack: 'rgba(42, 74, 108, 0.35)',
    hillFront: 'rgba(21, 45, 72, 0.55)',
    sunX: 0.62,
    sunY: 0.5,
  },
  {
    id: 'garden',
    label: 'Jardin de silence',
    skyTop: '#2C4238',
    skyMid: '#5E7C6B',
    skyBottom: '#DCE2D2',
    glow: 'rgba(245, 240, 210, 0.65)',
    hillBack: 'rgba(54, 79, 64, 0.4)',
    hillFront: 'rgba(30, 48, 38, 0.6)',
    sunX: 0.38,
    sunY: 0.48,
  },
  {
    id: 'sanctuary',
    label: 'Lumière d’albâtre',
    skyTop: '#D8CFC0',
    skyMid: '#ECE5D8',
    skyBottom: '#FBF8F3',
    glow: 'rgba(196, 165, 110, 0.45)',
    hillBack: 'rgba(139, 109, 59, 0.16)',
    hillFront: 'rgba(139, 109, 59, 0.24)',
    sunX: 0.5,
    sunY: 0.46,
  },
  {
    id: 'night-prayer',
    label: 'Veille nocturne',
    skyTop: '#0E1726',
    skyMid: '#1C2E4A',
    skyBottom: '#394D6B',
    glow: 'rgba(214, 194, 143, 0.5)',
    hillBack: 'rgba(18, 28, 46, 0.5)',
    hillFront: 'rgba(9, 15, 26, 0.72)',
    sunX: 0.52,
    sunY: 0.38,
  },
  {
    id: 'hope',
    label: 'Montagne sereine',
    skyTop: '#4A3F55',
    skyMid: '#8C6B78',
    skyBottom: '#E6C2A3',
    glow: 'rgba(255, 224, 196, 0.66)',
    hillBack: 'rgba(66, 52, 74, 0.42)',
    hillFront: 'rgba(35, 28, 42, 0.65)',
    sunX: 0.46,
    sunY: 0.56,
  },
];

async function renderAmbientArtwork(
  preset: AmbientPreset,
  aspectRatio: '16:9' | '4:3' | '1:1'
): Promise<CompressedImageResult> {
  const width = 1024;
  const height = aspectRatio === '1:1' ? 1024 : aspectRatio === '4:3' ? 768 : 576;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte graphique indisponible.');

  // Layered sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, preset.skyTop);
  sky.addColorStop(0.55, preset.skyMid);
  sky.addColorStop(1, preset.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Soft contemplative halo light
  const cx = width * preset.sunX;
  const cy = height * preset.sunY;
  const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(width, height) * 0.48);
  halo.addColorStop(0, preset.glow);
  halo.addColorStop(0.35, preset.glow.replace(/[\d.]+\)$/, '0.22)'));
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Subtle concentric wave rings
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(width, height) * (0.14 * i), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Back horizon contour
  ctx.fillStyle = preset.hillBack;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.68);
  ctx.bezierCurveTo(
    width * 0.28,
    height * 0.56,
    width * 0.52,
    height * 0.74,
    width,
    height * 0.62
  );
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Foreground gentle contour
  ctx.fillStyle = preset.hillFront;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.78);
  ctx.bezierCurveTo(
    width * 0.36,
    height * 0.85,
    width * 0.68,
    height * 0.67,
    width,
    height * 0.77
  );
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else
          canvas.toBlob(
            (fb) => (fb ? resolve(fb) : reject(new Error('Compression impossible.'))),
            'image/jpeg',
            0.8
          );
      },
      'image/webp',
      0.8
    );
  });

  return {
    blob,
    mimeType: blob.type || 'image/webp',
    sizeBytes: blob.size,
    width,
    height,
  };
}

export function VisualImageControl({
  imageUrl,
  imageSizeBytes,
  aspectRatio = '16:9',
  compact = false,
  label = 'Image de contemplation (compressée, locale)',
  onImageReady,
  onImageRemove,
  onNotify,
}: VisualImageControlProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Veuillez choisir un fichier image (JPG, PNG, WebP).');
      return;
    }
    setErrorMsg(null);
    setImporting(true);
    try {
      const originalSize = file.size;
      const compressed = await compressImageFile(file, 1024, 0.78);
      const previewUrl = URL.createObjectURL(compressed.blob);
      onImageReady(compressed, previewUrl);
      const savedRatio =
        originalSize > 0
          ? Math.max(0, Math.round((1 - compressed.sizeBytes / originalSize) * 100))
          : 0;
      onNotify?.(
        savedRatio > 5
          ? `Image compressée (${formatBytes(compressed.sizeBytes)}, -${savedRatio} %).`
          : `Image enregistrée (${formatBytes(compressed.sizeBytes)}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la compression.');
    } finally {
      setImporting(false);
    }
  };

  const handleCreatePreset = async (preset: AmbientPreset) => {
    setErrorMsg(null);
    setGenerating(true);
    try {
      const compressed = await renderAmbientArtwork(preset, aspectRatio);
      const previewUrl = URL.createObjectURL(compressed.blob);
      onImageReady(compressed, previewUrl);
      setCreatorOpen(false);
      onNotify?.(`Visuel « ${preset.label} » créé hors ligne (${formatBytes(compressed.sizeBytes)}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de créer ce visuel.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className={`space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] ${
        compact ? 'p-3.5' : 'p-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-[var(--app-gold)]">
          {label}
        </span>
        {imageSizeBytes && imageSizeBytes > 0 && imageUrl ? (
          <span className="text-[11px] text-[var(--app-ink-muted)] tabular-nums">
            {formatBytes(imageSizeBytes)} · WebP local
          </span>
        ) : null}
      </div>

      {imageUrl && (
        <div className="relative overflow-hidden rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]">
          <img
            src={imageUrl}
            alt="Aperçu de méditation"
            className={`w-full object-cover ${compact ? 'h-32' : 'h-40 sm:h-44'}`}
          />
          <button
            type="button"
            onClick={onImageRemove}
            aria-label="Retirer l’image"
            className="absolute top-2 right-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition hover:bg-black/80"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImportFile}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={importing || generating}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-ink)] transition hover:border-[var(--app-accent)] disabled:opacity-50"
        >
          {importing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5 text-[var(--app-accent)]" />
          )}
          {imageUrl ? 'Changer l’image' : 'Importer (compressée)'}
        </button>

        <button
          type="button"
          disabled={importing || generating}
          onClick={() => {
            setErrorMsg(null);
            setCreatorOpen((v) => !v);
          }}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-gold)]/40 bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-ink)] transition hover:border-[var(--app-gold)] disabled:opacity-50"
        >
          <Palette className="h-3.5 w-3.5 text-[var(--app-gold)]" />
          Créer un visuel local
        </button>
      </div>

      {creatorOpen && (
        <div className="space-y-2.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--app-ink-muted)]">
              Choisissez une ambiance contemplative (100 % hors ligne, gratuit)
            </span>
            <button
              type="button"
              onClick={() => setCreatorOpen(false)}
              className="text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
              aria-label="Fermer le créateur visuel"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AMBIENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={generating}
                onClick={() => handleCreatePreset(preset)}
                className="group relative flex h-16 cursor-pointer items-end overflow-hidden rounded-lg border border-[var(--app-border)] p-2 text-left transition hover:border-[var(--app-gold)] disabled:opacity-50"
                style={{
                  background: `linear-gradient(180deg, ${preset.skyTop} 0%, ${preset.skyMid} 55%, ${preset.skyBottom} 100%)`,
                }}
              >
                <span className="rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                  {preset.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {errorMsg && <p className="text-[11px] text-rose-600 dark:text-rose-400">{errorMsg}</p>}
    </div>
  );
}
