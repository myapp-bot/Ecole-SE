import type { AmbientSoundId } from './types';

const AUDIO_DB_NAME = 'ecole_saint_esprit_audio_v1';
const AUDIO_STORE_NAME = 'blobs';

export interface StoredAudioRecord {
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  name?: string;
  updatedAt: number;
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(AUDIO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        db.createObjectStore(AUDIO_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAudioBlob(
  key: string,
  blob: Blob,
  name?: string
): Promise<StoredAudioRecord> {
  const record: StoredAudioRecord = {
    blob,
    mimeType: blob.type || 'audio/webm',
    sizeBytes: blob.size,
    ...(name ? { name } : {}),
    updatedAt: Date.now(),
  };
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
    tx.objectStore(AUDIO_STORE_NAME).put(record, key);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadAudioBlob(key: string): Promise<StoredAudioRecord | null> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
    const req = tx.objectStore(AUDIO_STORE_NAME).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as StoredAudioRecord) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteAudioBlob(key: string): Promise<void> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
    tx.objectStore(AUDIO_STORE_NAME).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/webm',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export function applyNaturalPlayback(el: HTMLMediaElement | null, speed: number): void {
  if (!el) return;
  const extended = el as HTMLMediaElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  if ('preservesPitch' in extended) extended.preservesPitch = true;
  if ('mozPreservesPitch' in extended) extended.mozPreservesPitch = true;
  if ('webkitPreservesPitch' in extended) extended.webkitPreservesPitch = true;
  el.playbackRate = speed;
}

export function dbToLinear(db: number): number {
  const clamped = Math.max(-24, Math.min(24, Number.isFinite(db) ? db : 0));
  return Math.pow(10, clamped / 20);
}

export function formatDb(db: number): string {
  const rounded = Math.round(db);
  if (rounded > 0) return `+${rounded} dB`;
  return `${rounded} dB`;
}

export interface RecordedAudioResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

export class AudioRecorderController {
  private mediaStream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private meterRaf: number | null = null;
  private startMs = 0;
  private accumulatedSec = 0;
  private paused = false;
  private mimeType = '';
  private currentGainDb = 0;
  private onLevel?: (level: number) => void;

  async start(
    bitrateBps = 128000,
    onLevel?: (level: number) => void,
    initialGainDb = 0,
    options?: { noiseClean?: boolean }
  ): Promise<void> {
    this.onLevel = onLevel;
    this.chunks = [];
    this.accumulatedSec = 0;
    this.paused = false;
    this.currentGainDb = initialGainDb;

    const clean = Boolean(options?.noiseClean);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: { ideal: 48000 },
          sampleSize: { ideal: 16 },
          // Disable aggressive browser voice DSP by default so human timbre stays warm and natural
          echoCancellation: clean,
          noiseSuppression: clean,
          autoGainControl: false,
        },
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    this.mediaStream = stream;

    let streamToRecord: MediaStream = stream;

    // Route mic -> GainNode (dB) -> transparent soft limiter -> AnalyserNode -> MediaStreamDestination
    // Only engage gain/limiter processing when needed to avoid unnecessary resampling artifacts.
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: 48000 });
      this.audioCtx = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const gain = ctx.createGain();
      gain.gain.value = dbToLinear(initialGainDb);
      this.gainNode = gain;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -1.5;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.2;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      this.analyser = analyser;

      source.connect(gain);
      gain.connect(compressor);
      compressor.connect(analyser);

      // Keep the raw unprocessed microphone stream when gain is 0 dB for maximum voice naturalness,
      // while still feeding the level meter via Web Audio.
      if (Math.abs(initialGainDb) >= 0.5 && typeof ctx.createMediaStreamDestination === 'function') {
        const dest = ctx.createMediaStreamDestination();
        compressor.connect(dest);
        if (dest.stream && dest.stream.getAudioTracks().length > 0) {
          streamToRecord = dest.stream;
        }
      }

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser) return;
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / Math.max(1, data.length) / 255;
        this.onLevel?.(this.paused ? 0 : Math.min(1, avg * 2.1));
        this.meterRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      streamToRecord = stream;
    }

    this.mimeType = pickSupportedAudioMimeType();
    const safeBitrate = Math.max(64000, Math.min(256000, bitrateBps || 128000));
    const recOptions: MediaRecorderOptions = { audioBitsPerSecond: safeBitrate };
    if (this.mimeType) recOptions.mimeType = this.mimeType;

    const recorder = new MediaRecorder(streamToRecord, recOptions);
    this.recorder = recorder;
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    recorder.start(500);
    this.startMs = Date.now();
  }

  setGainDb(db: number): void {
    this.currentGainDb = db;
    if (this.audioCtx && this.gainNode) {
      this.gainNode.gain.setTargetAtTime(dbToLinear(db), this.audioCtx.currentTime, 0.04);
    }
  }

  getGainDb(): number {
    return this.currentGainDb;
  }

  pause(): void {
    if (!this.recorder || this.paused) return;
    if (this.recorder.state === 'recording') {
      this.recorder.pause();
      this.accumulatedSec += (Date.now() - this.startMs) / 1000;
      this.paused = true;
    }
  }

  resume(): void {
    if (!this.recorder || !this.paused) return;
    if (this.recorder.state === 'paused') {
      this.recorder.resume();
      this.startMs = Date.now();
      this.paused = false;
    }
  }

  getElapsedSec(): number {
    if (!this.recorder) return 0;
    if (this.paused) return this.accumulatedSec;
    return this.accumulatedSec + (Date.now() - this.startMs) / 1000;
  }

  async stop(): Promise<RecordedAudioResult> {
    const durationSec = Math.max(1, Math.round(this.getElapsedSec()));
    const recorder = this.recorder;

    if (!recorder) {
      this.cleanup();
      throw new Error('Aucun enregistrement actif.');
    }

    return new Promise((resolve) => {
      recorder.onstop = () => {
        const mime = this.mimeType || recorder.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type: mime });
        this.cleanup();
        resolve({ blob, mimeType: mime, durationSec });
      };
      if (recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        const mime = this.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type: mime });
        this.cleanup();
        resolve({ blob, mimeType: mime, durationSec });
      }
    });
  }

  cleanup(): void {
    if (this.meterRaf !== null) {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
    this.onLevel?.(0);
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.gainNode = null;
    this.analyser = null;
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    this.recorder = null;
  }
}

// --- Safe Playback Gain Booster (dB) for <audio> elements ---
const elementNodesMap = new WeakMap<
  HTMLMediaElement,
  { ctx: AudioContext; gain: GainNode }
>();

export class AudioGainBooster {
  static setElementGainDb(el: HTMLMediaElement | null, db: number): void {
    if (!el) return;
    const clampedDb = Math.max(-12, Math.min(12, Number.isFinite(db) ? db : 0));
    const existing = elementNodesMap.get(el);
    if (existing) {
      if (existing.ctx.state === 'suspended') {
        existing.ctx.resume().catch(() => {});
      }
      existing.gain.gain.setTargetAtTime(
        dbToLinear(clampedDb),
        existing.ctx.currentTime,
        0.05
      );
      return;
    }
    // Avoid attaching a Web Audio graph until gain is actually non-zero to keep native controls snappy
    if (Math.abs(clampedDb) < 0.1) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -2;
      compressor.knee.value = 6;
      compressor.ratio.value = 10;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      gain.gain.value = dbToLinear(clampedDb);
      source.connect(gain);
      gain.connect(compressor);
      compressor.connect(ctx.destination);
      elementNodesMap.set(el, { ctx, gain });
    } catch {
      // Fallback: if element cannot be connected, leave native volume intact
    }
  }
}

// --- Offline Web Audio Ambient Soundscapes ---
export class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private currentTrack: AmbientSoundId = 'none';
  private volume = 0.35;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private makeNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown'): AudioBuffer {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    if (type === 'brown') {
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        out[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = out[i];
        out[i] *= 3.2;
      }
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  start(track: AmbientSoundId, volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (track === 'none' || track === 'custom') {
      this.stop();
      return;
    }
    if (this.currentTrack === track && this.activeNodes.length > 0) {
      this.setVolume(this.volume);
      return;
    }
    this.stop();
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(this.volume, ctx.currentTime, 0.25);
    this.currentTrack = track;

    if (track === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 'pink');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 260;
      src.connect(filter);
      filter.connect(hp);
      hp.connect(this.masterGain);
      src.start();
      this.activeNodes.push(src, filter, hp);
    } else if (track === 'forest') {
      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 'pink');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 1.4;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      src.connect(filter);
      filter.connect(this.masterGain);
      src.start();
      lfo.start();
      this.activeNodes.push(src, filter, lfo, lfoGain);
    } else if (track === 'ocean') {
      const src = ctx.createBufferSource();
      src.buffer = this.makeNoiseBuffer(ctx, 'brown');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.55;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.38;
      lfo.connect(lfoGain);
      lfoGain.connect(waveGain.gain);
      src.connect(filter);
      filter.connect(waveGain);
      waveGain.connect(this.masterGain);
      src.start();
      lfo.start();
      this.activeNodes.push(src, filter, waveGain, lfo, lfoGain);
    } else if (track === 'pad') {
      // Warm calm fifth + major ninth ambient drone (C3, G3, D4, E4)
      const freqs = [130.81, 196.0, 293.66, 329.63];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      const padGain = ctx.createGain();
      padGain.gain.value = 0.22;
      filter.connect(padGain);
      padGain.connect(this.masterGain);

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.06;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.activeNodes.push(filter, padGain, lfo, lfoGain);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx < 2 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        osc.detune.value = idx % 2 === 0 ? -4 : 4;
        const g = ctx.createGain();
        g.gain.value = idx < 2 ? 0.35 : 0.12;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.activeNodes.push(osc, g);
      });
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.12);
    }
  }

  stop(): void {
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped
      }
    });
    this.activeNodes = [];
    this.currentTrack = 'none';
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
  }
}
