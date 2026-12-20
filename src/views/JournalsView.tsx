import { useState } from 'react';
import { ASSETS } from '../lib/constants';
import type { JournalTab, PrayerRequest, VerseHandoff } from '../lib/types';
import { GratitudeTab } from './journals/GratitudeTab';
import { DialogueTab } from './journals/DialogueTab';
import { PrayersTab } from './journals/PrayersTab';
import { TestimoniesTab } from './journals/TestimoniesTab';

interface JournalsViewProps {
  activeTab: JournalTab;
  onChangeTab: (tab: JournalTab) => void;
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
}

const TABS: { id: JournalTab; label: string }[] = [
  { id: 'gratitude', label: 'Gratitude' },
  { id: 'dialogue', label: 'Dialogue à deux voies' },
  { id: 'prayers', label: 'Prières' },
  { id: 'testimonies', label: 'Témoignages' },
];

export function JournalsView({
  activeTab,
  onChangeTab,
  pendingVerse,
  onConsumePendingVerse,
}: JournalsViewProps) {
  const [linkedPrayer, setLinkedPrayer] = useState<PrayerRequest | null>(null);

  const handleCreateTestimony = (prayer: PrayerRequest) => {
    setLinkedPrayer(prayer);
    onChangeTab('testimonies');
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Compact editorial header with still life photograph */}
      <div className="grid md:grid-cols-3 gap-6 items-center bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl overflow-hidden">
        <div className="md:col-span-2 p-6 sm:p-8">
          <p className="text-xs tracking-[0.14em] uppercase text-[#57534E] dark:text-[#A6A29A] mb-2">
            Vie intérieure
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#1C1917] dark:text-[#F2EFEA] mb-2">
            Journaux personnels
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A] max-w-xl">
            Tous vos carnets restent strictement privés. Vous décidez dans les réglages
            lesquels peuvent être consultés par l’assistant d’étude.
          </p>
        </div>
        <div className="hidden md:block h-full min-h-[140px] relative">
          <img
            src={ASSETS.journalStill}
            alt="Carnet ouvert et tasse en céramique près d'une fenêtre"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Tab strip */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F0ECE4] dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeTab(t.id)}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === t.id
                ? 'bg-white dark:bg-[#252A33] text-[#1C1917] dark:text-[#F2EFEA]'
                : 'text-[#57534E] dark:text-[#A6A29A] hover:text-[#1C1917] dark:hover:text-[#F2EFEA]'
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
      {activeTab === 'prayers' && (
        <PrayersTab onCreateTestimonyFromPrayer={handleCreateTestimony} />
      )}
      {activeTab === 'testimonies' && (
        <TestimoniesTab
          linkedPrayer={linkedPrayer}
          onClearLinkedPrayer={() => setLinkedPrayer(null)}
        />
      )}
    </div>
  );
}
