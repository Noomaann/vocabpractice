export interface RawVocabWord {
  serial: number;
  word: string;
  mnemonic: string;
  meaning: string;
  sentence: string;
  synonyms: string[];
}

export interface RawVocabSet {
  set: string;
  group: string;
  word_count: number;
  words: RawVocabWord[];
}

export interface RawVocabDataset {
  dataset: string;
  total_sets: number;
  sets: RawVocabSet[];
}

export interface VocabWord {
  id: string;
  setId: string;
  setName: string;
  groupName: string;
  serial: number;
  word: string;
  mnemonic: string;
  meaning: string;
  sentence: string;
  synonyms: string[];
  notes: string[];
}

export interface VocabSet {
  id: string;
  set: string;
  group: string;
  wordCount: number;
  words: VocabWord[];
}

export interface VocabDataset {
  dataset: string;
  totalSets: number;
  sets: VocabSet[];
  allWords: VocabWord[];
}

export type QuizMode = 'mixed' | 'meaning' | 'synonym' | 'reverse';

export type QuestionKind = 'word-to-meaning' | 'word-to-synonym' | 'meaning-to-word';

export interface QuizOption {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  id: string;
  word: VocabWord;
  kind: QuestionKind;
  prompt: string;
  promptSubtext: string;
  options: QuizOption[];
  correctOptionId: string;
}

export interface QuizAnswerRecord {
  questionId: string;
  wordId: string;
  wordText: string;
  selectedOptionId: string;
  correctOptionId: string;
  isCorrect: boolean;
}

export interface QuizAttemptSummary {
  id: string;
  date: string; // YYYY-MM-DD local date
  timestamp: string; // ISO string
  mode: QuizMode;
  totalQuestions: number;
  correctCount: number;
  accuracyPercent: number;
  passed: boolean;
  poolSize: number;
  completedSetsCount: number;
  missedWordIds: string[];
}

export interface DailyPracticeLog {
  date: string; // YYYY-MM-DD
  cleared: boolean; // true once any attempt on this date reaches >= 90% on a full daily quiz
  attempts: number;
  passedAttempts: number;
  bestAccuracy: number;
  bestScore: number;
  totalQuestionsAnswered: number;
  lastAttemptAt: string;
}

export interface WordPerformance {
  wordId: string;
  seen: number;
  correct: number;
  missed: number;
  lastSeenAt: string;
}

export interface AppProgressState {
  version: number;
  completedSetIds: string[];
  starredWordIds: string[];
  dailyLogs: Record<string, DailyPracticeLog>;
  recentAttempts: QuizAttemptSummary[];
  wordStats: Record<string, WordPerformance>;
  customDataset: RawVocabDataset | null;
}

export type AppTab = 'overview' | 'sets' | 'practice' | 'review';
