import { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';

interface SpeakButtonProps {
  text: string;
  language?: 'fr' | 'mg' | 'en' | string;
  label?: string;
  stopLabel?: string;
  className?: string;
}

function pickVoice(language?: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  try {
    const savedUri = localStorage.getItem('ese_bible_tts_voice');
    if (savedUri) {
      const exact = voices.find((v) => v.voiceURI === savedUri);
      if (exact) return exact;
    }
  } catch {
    // ignore storage errors
  }

  const code = (language || 'fr').toLowerCase();
  const score = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase();
    let s = 0;
    if (v.localService) s += 10;
    if (n.includes('natural') || n.includes('neural') || n.includes('amelie') || n.includes('thomas') || n.includes('denise')) {
      s += 4;
    }
    return s;
  };

  const matchPrefix = code.startsWith('en') ? 'en' : code.startsWith('mg') ? 'mg' : 'fr';
  const primary = voices.filter((v) => v.lang.toLowerCase().startsWith(matchPrefix));
  if (primary.length > 0) {
    return [...primary].sort((a, b) => score(b) - score(a))[0];
  }
  const frFallback = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
  if (frFallback.length > 0) {
    return [...frFallback].sort((a, b) => score(b) - score(a))[0];
  }
  return voices[0];
}

export function SpeakButton({
  text,
  language = 'fr',
  label = 'Écouter',
  stopLabel = 'Arrêter',
  className = '',
}: SpeakButtonProps) {
  const [speaking, setSpeaking] = useState(false);
  const [supported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (speaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  if (!supported || !text.trim()) return null;

  const toggle = () => {
    try {
      if (speaking) {
        window.speechSynthesis.cancel();
        setSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.trim());
      let rate = 0.95;
      try {
        const saved = Number(localStorage.getItem('ese_bible_tts_rate'));
        if (Number.isFinite(saved) && saved >= 0.7 && saved <= 1.8) rate = saved;
      } catch {
        // ignore
      }
      utter.rate = rate;
      const voice = pickVoice(language);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      } else {
        utter.lang = (language || '').toLowerCase().startsWith('en') ? 'en-US' : 'fr-FR';
      }
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeaking(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={speaking ? stopLabel : label}
      className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${
        speaking
          ? 'border-[#9A4D0D] bg-[#9A4D0D] text-white'
          : 'border-[#DEC49E] bg-white/80 text-[#7A3F0B] hover:border-[#9A4D0D] dark:border-[#6F5434] dark:bg-white/5 dark:text-[#F0C896]'
      } ${className}`}
    >
      {speaking ? (
        <>
          <Square className="h-3 w-3" />
          {stopLabel}
        </>
      ) : (
        <>
          <Volume2 className="h-3 w-3" />
          {label}
        </>
      )}
    </button>
  );
}
