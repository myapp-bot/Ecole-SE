export interface AiModelOption {
  id: string;
  name: string;
  description: string;
}

export const AVAILABLE_AI_MODELS: AiModelOption[] = [
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    description: 'Idéal et économique (quota élevé)',
  },
  {
    id: 'gemini-helium',
    name: 'Gemini Helium',
    description: 'Modèle standard AI Studio',
  },
  {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    description: 'Rapide et équilibré',
  },
  {
    id: 'gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    description: 'Raisonnement et analyse approfondis',
  },
];

const STORAGE_KEY = 'ese_selected_ai_model';

export function getSelectedAiModel(): string {
  if (typeof window === 'undefined') return 'gemini-3.5-flash-lite';
  try {
    return localStorage.getItem(STORAGE_KEY) || 'gemini-3.5-flash-lite';
  } catch {
    return 'gemini-3.5-flash-lite';
  }
}

export function setSelectedAiModel(modelId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, modelId);
  } catch {}
}
