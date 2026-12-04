import type { AppProgressState } from '../types/vocab';

const STORAGE_KEY = 'lexigate_vocab_progress_v1';
const THEME_KEY = 'lexigate_theme_v1';

export function createInitialProgressState(): AppProgressState {
  return {
    version: 1,
    completedSetIds: [],
    starredWordIds: [],
    dailyLogs: {},
    recentAttempts: [],
    wordStats: {},
    customDataset: null,
  };
}

export function loadProgressState(): AppProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgressState();
    const parsed = JSON.parse(raw) as Partial<AppProgressState>;
    return {
      version: 1,
      completedSetIds: Array.isArray(parsed.completedSetIds)
        ? parsed.completedSetIds.filter((id): id is string => typeof id === 'string')
        : [],
      starredWordIds: Array.isArray(parsed.starredWordIds)
        ? parsed.starredWordIds.filter((id): id is string => typeof id === 'string')
        : [],
      dailyLogs:
        parsed.dailyLogs && typeof parsed.dailyLogs === 'object' ? parsed.dailyLogs : {},
      recentAttempts: Array.isArray(parsed.recentAttempts) ? parsed.recentAttempts : [],
      wordStats:
        parsed.wordStats && typeof parsed.wordStats === 'object' ? parsed.wordStats : {},
      customDataset: parsed.customDataset ?? null,
    };
  } catch {
    return createInitialProgressState();
  }
}

export function saveProgressState(state: AppProgressState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Fallback to light
  }
  return 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function speakWord(word: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Speech API unavailable
  }
}
