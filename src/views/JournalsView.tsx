import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ASSETS } from '../lib/constants';
import type { JournalTab, PrayerRequest, VerseHandoff } from '../lib/types';
import { GratitudeTab } from './journals/GratitudeTab';
import { DialogueTab } from './journals/DialogueTab';
import { InstructionsTab } from './journals/InstructionsTab';
import { TestimoniesTab } from './journals/TestimoniesTab';

interface JournalsViewProps {
  activeTab: JournalTab;
  onChangeTab: (tab: JournalTab) => void;
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
  linkedPrayer?: PrayerRequest | null;
  onClearLinkedPrayer?: () => void;
}

export function JournalsView({
  activeTab,
  onChangeTab,
  pendingVerse,
  onConsumePendingVerse,
  linkedPrayer,
  onClearLinkedPrayer,
}: JournalsViewProps) {
  const { language } = useLanguage();
  const mg = language === 'mg';
  const [localLinkedPrayer, setLocalLinkedPrayer] = useState<PrayerRequest | null>(null);

  const effectiveLinkedPrayer = linkedPrayer ?? localLinkedPrayer;
  const clearLinkedPrayer = () => {
    setLocalLinkedPrayer(null);
    onClearLinkedPrayer?.();
  };

  const tabs: { id: JournalTab; label: string }[] = [
    { id: 'gratitude', label: mg ? 'Fisaorana' : 'Gratitude' },
    { id: 'dialogue', label: mg ? 'Resaka roa tonta' : 'Dialogue à deux voies' },
    { id: 'instructions', label: mg ? 'Toromarika & Teny azo' : 'Instructions divines' },
    { id: 'testimonies', label: mg ? 'Fijoroana vavolombelona' : 'Témoignages' },
  ];

  return (
    <div className="space-y-6 pb-10">
      {/* Compact editorial header with still life photograph */}
      <div className="grid items-center gap-6 overflow-hidden rounded-xl border border-[#E4DFD6] bg-white md:grid-cols-3 dark:border-[#2A2F38] dark:bg-[#191C21]">
        <div className="p-6 sm:p-8 md:col-span-2">
          <p className="mb-2 text-xs tracking-[0.14em] uppercase text-[#57534E] dark:text-[#A6A29A]">
            {mg ? 'Fiainam-panahy anaty' : 'Vie intérieure'}
          </p>
          <h1 className="mb-2 font-serif text-3xl text-[#1C1917] sm:text-4xl dark:text-[#F2EFEA]">
            {mg ? 'Diarin’ny fanahy' : 'Journaux personnels'}
          </h1>
          <p className="max-w-xl text-sm text-[#57534E] dark:text-[#A6A29A]">
            {mg
              ? 'Tazomina ho tsiambaratelo tanteraka ny diary rehetra (fisaorana, resaka roa tonta, toromarika azo, fijoroana vavolombelona). Ianao no misafidy ao amin’ny fikirakirana izay azo zaraina amin’ny mpanampy IA.'
              : 'Tous vos carnets (gratitude, dialogue à deux voies, instructions divines reçues et témoignages) restent strictement privés. Vous décidez dans les réglages lesquels peuvent être consultés par l’assistant d’étude.'}
          </p>
        </div>
        <div className="relative hidden h-full min-h-[140px] md:block">
          <img
            src={ASSETS.journalStill}
            alt="Carnet ouvert et tasse en céramique près d'une fenêtre"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      </div>

      {/* Tab strip */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-[#E4DFD6] bg-[#F0ECE4] p-1 dark:border-[#2A2F38] dark:bg-[#191C21]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeTab(t.id)}
            className={`shrink-0 cursor-pointer rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === t.id
                ? 'bg-white text-[#1C1917] dark:bg-[#252A33] dark:text-[#F2EFEA]'
                : 'text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'gratitude' && <GratitudeTab />}
      {activeTab === 'dialogue' && (
        <DialogueTab
          pendingVerse={pendingVerse}
          onConsumePendingVerse={onConsumePendingVerse}
        />
      )}
      {activeTab === 'instructions' && (
        <InstructionsTab
          pendingVerse={pendingVerse}
          onConsumePendingVerse={onConsumePendingVerse}
        />
      )}
      {activeTab === 'testimonies' && (
        <TestimoniesTab
          linkedPrayer={effectiveLinkedPrayer}
          onClearLinkedPrayer={clearLinkedPrayer}
        />
      )}
    </div>
  );
}
