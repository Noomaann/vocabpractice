import type {
  AppProgressState,
  QuestionKind,
  QuizAnswerRecord,
  QuizAttemptSummary,
  QuizMode,
  QuizOption,
  QuizQuestion,
  VocabDataset,
  VocabWord,
  WordPerformance,
} from '../types/vocab';

export const DAILY_QUIZ_LENGTH = 20;
export const DAILY_PASS_PERCENT = 90;
export const DAILY_PASS_RATIO = 0.9;

export function getRequiredCorrectCount(totalQuestions: number): number {
  return Math.ceil(totalQuestions * DAILY_PASS_RATIO);
}

export function evaluateQuizPass(
  correctCount: number,
  totalQuestions: number
): { accuracyPercent: number; requiredCorrect: number; passed: boolean } {
  if (totalQuestions <= 0) {
    return { accuracyPercent: 0, requiredCorrect: 0, passed: false };
  }
  const requiredCorrect = getRequiredCorrectCount(totalQuestions);
  const accuracyPercent = Math.round((correctCount / totalQuestions) * 100);
  const passed = correctCount >= requiredCorrect;
  return { accuracyPercent, requiredCorrect, passed };
}

export function getCompletedWordPool(
  dataset: VocabDataset,
  completedSetIds: string[]
): VocabWord[] {
  const completedSet = new Set(completedSetIds);
  const pool: VocabWord[] = [];
  for (const vocabSet of dataset.sets) {
    if (completedSet.has(vocabSet.id)) {
      pool.push(...vocabSet.words);
    }
  }
  return pool;
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cleanDisplaySynonym(synonym: string): string {
  // Remove trailing usage notes in parens for clean MCQ option labels, e.g. "appease(someone)" -> "appease"
  const stripped = synonym.replace(/\s*\([^)]*\)/g, '').trim();
  return stripped || synonym.trim();
}

function getUsableSynonyms(word: VocabWord): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  const selfLower = word.word.toLowerCase();

  for (const raw of word.synonyms) {
    const cleaned = cleanDisplaySynonym(raw);
    const lower = cleaned.toLowerCase();
    if (!cleaned || lower === selfLower || cleaned.length > 32) continue;
    if (!seen.has(lower)) {
      seen.add(lower);
      results.push(cleaned);
    }
  }
  return results;
}

function pickQuestionKind(
  word: VocabWord,
  mode: QuizMode,
  index: number,
  usableSynonyms: string[]
): QuestionKind {
  const hasSynonym = usableSynonyms.length > 0;

  if (mode === 'meaning') return 'word-to-meaning';
  if (mode === 'reverse') return 'meaning-to-word';
  if (mode === 'synonym') return hasSynonym ? 'word-to-synonym' : 'word-to-meaning';

  // Mixed mode: balanced rotation across meaning, synonym (when available), and reverse recall
  const cycle = index % 4;
  if (cycle === 1 && hasSynonym) return 'word-to-synonym';
  if (cycle === 2) return 'meaning-to-word';
  return 'word-to-meaning';
}

function selectTargetWords(
  pool: VocabWord[],
  count: number,
  wordStats: Record<string, WordPerformance>,
  prioritizeWeak: boolean,
  rng: () => number
): VocabWord[] {
  const targetCount = Math.min(count, pool.length);
  if (!prioritizeWeak) {
    return shuffleArray(pool, rng).slice(0, targetCount);
  }

  // Weighted selection: words with misses get higher priority while keeping randomness
  const weighted = pool.map((word) => {
    const stat = wordStats[word.id];
    const missWeight = stat ? 1 + stat.missed * 2.5 : 1.25;
    const score = rng() * missWeight;
    return { word, score };
  });

  weighted.sort((a, b) => b.score - a.score);
  return shuffleArray(
    weighted.slice(0, targetCount).map((entry) => entry.word),
    rng
  );
}

export interface GenerateQuizOptions {
  count?: number;
  mode?: QuizMode;
  prioritizeWeak?: boolean;
  wordStats?: Record<string, WordPerformance>;
  rng?: () => number;
}

export function generateQuizQuestions(
  pool: VocabWord[],
  distractorSource: VocabWord[],
  options: GenerateQuizOptions = {}
): QuizQuestion[] {
  const {
    count = DAILY_QUIZ_LENGTH,
    mode = 'mixed',
    prioritizeWeak = false,
    wordStats = {},
    rng = Math.random,
  } = options;

  if (pool.length === 0) return [];

  const sourceWords = distractorSource.length >= 4 ? distractorSource : pool;
  const selectedWords = selectTargetWords(pool, count, wordStats, prioritizeWeak, rng);

  return selectedWords.map((word, index) => {
    const usableSynonyms = getUsableSynonyms(word);
    let kind = pickQuestionKind(word, mode, index, usableSynonyms);

    const buildOptionsForKind = (
      activeKind: QuestionKind
    ): { prompt: string; promptSubtext: string; options: QuizOption[] } | null => {
      if (activeKind === 'word-to-meaning') {
        const correctLabel = word.meaning;
        const usedLabels = new Set([correctLabel.toLowerCase()]);
        const distractors: string[] = [];

        for (const candidate of shuffleArray(sourceWords, rng)) {
          if (candidate.id === word.id) continue;
          const label = candidate.meaning.trim();
          const key = label.toLowerCase();
          if (!label || usedLabels.has(key)) continue;
          usedLabels.add(key);
          distractors.push(label);
          if (distractors.length === 3) break;
        }

        if (distractors.length < 3) return null;

        const rawOptions: QuizOption[] = [
          { id: `${word.id}-opt-correct`, label: correctLabel, isCorrect: true },
          ...distractors.map((label, idx) => ({
            id: `${word.id}-opt-d${idx}`,
            label,
            isCorrect: false,
          })),
        ];

        return {
          prompt: word.word,
          promptSubtext: 'Choose the closest meaning',
          options: shuffleArray(rawOptions, rng),
        };
      }

      if (activeKind === 'meaning-to-word') {
        const correctLabel = word.word;
        const usedLabels = new Set([correctLabel.toLowerCase()]);
        const distractors: string[] = [];

        for (const candidate of shuffleArray(sourceWords, rng)) {
          if (candidate.id === word.id) continue;
          if (candidate.meaning.trim().toLowerCase() === word.meaning.trim().toLowerCase()) {
            continue;
          }
          const label = candidate.word.trim();
          const key = label.toLowerCase();
          if (!label || usedLabels.has(key)) continue;
          usedLabels.add(key);
          distractors.push(label);
          if (distractors.length === 3) break;
        }

        if (distractors.length < 3) return null;

        const rawOptions: QuizOption[] = [
          { id: `${word.id}-opt-correct`, label: correctLabel, isCorrect: true },
          ...distractors.map((label, idx) => ({
            id: `${word.id}-opt-d${idx}`,
            label,
            isCorrect: false,
          })),
        ];

        return {
          prompt: word.meaning,
          promptSubtext: 'Which vocabulary word matches this meaning?',
          options: shuffleArray(rawOptions, rng),
        };
      }

      // word-to-synonym
      if (usableSynonyms.length === 0) return null;
      const correctLabel =
        usableSynonyms[Math.floor(rng() * usableSynonyms.length)] || usableSynonyms[0];
      const forbidden = new Set([
        word.word.toLowerCase(),
        ...usableSynonyms.map((s) => s.toLowerCase()),
      ]);
      const distractors: string[] = [];

      for (const candidate of shuffleArray(sourceWords, rng)) {
        if (candidate.id === word.id) continue;
        const candSyns = getUsableSynonyms(candidate);
        if (candSyns.length === 0) continue;
        const pick = candSyns[Math.floor(rng() * candSyns.length)];
        const key = pick.toLowerCase();
        if (forbidden.has(key)) continue;
        // Also ensure candidate doesn't share synonyms with the target word
        const sharesMeaning = candSyns.some((s) => forbidden.has(s.toLowerCase()));
        if (sharesMeaning) continue;

        forbidden.add(key);
        distractors.push(pick);
        if (distractors.length === 3) break;
      }

      if (distractors.length < 3) return null;

      const rawOptions: QuizOption[] = [
        { id: `${word.id}-opt-correct`, label: correctLabel, isCorrect: true },
        ...distractors.map((label, idx) => ({
          id: `${word.id}-opt-d${idx}`,
          label,
          isCorrect: false,
        })),
      ];

      return {
        prompt: word.word,
        promptSubtext: 'Select the closest synonym',
        options: shuffleArray(rawOptions, rng),
      };
    };

    let built = buildOptionsForKind(kind);
    if (!built && kind !== 'word-to-meaning') {
      kind = 'word-to-meaning';
      built = buildOptionsForKind('word-to-meaning');
    }

    if (!built) {
      // Fallback for tiny custom datasets (< 4 words)
      const fallbackOpts: QuizOption[] = [
        { id: `${word.id}-opt-correct`, label: word.meaning, isCorrect: true },
      ];
      built = {
        prompt: word.word,
        promptSubtext: 'Choose the closest meaning',
        options: fallbackOpts,
      };
    }

    const correctOption = built.options.find((opt) => opt.isCorrect) ?? built.options[0];

    return {
      id: `q-${index + 1}-${word.id}`,
      word,
      kind,
      prompt: built.prompt,
      promptSubtext: built.promptSubtext,
      options: built.options,
      correctOptionId: correctOption.id,
    };
  });
}

export function applyQuizResultToState(
  state: AppProgressState,
  summary: QuizAttemptSummary,
  answers: QuizAnswerRecord[],
  countsForDailyGate: boolean
): AppProgressState {
  const nextWordStats: Record<string, WordPerformance> = { ...state.wordStats };

  for (const ans of answers) {
    const existing = nextWordStats[ans.wordId] ?? {
      wordId: ans.wordId,
      seen: 0,
      correct: 0,
      missed: 0,
      lastSeenAt: summary.timestamp,
    };
    nextWordStats[ans.wordId] = {
      wordId: ans.wordId,
      seen: existing.seen + 1,
      correct: existing.correct + (ans.isCorrect ? 1 : 0),
      missed: existing.missed + (ans.isCorrect ? 0 : 1),
      lastSeenAt: summary.timestamp,
    };
  }

  const nextDailyLogs = { ...state.dailyLogs };
  if (countsForDailyGate) {
    const existingDay = nextDailyLogs[summary.date] ?? {
      date: summary.date,
      cleared: false,
      attempts: 0,
      passedAttempts: 0,
      bestAccuracy: 0,
      bestScore: 0,
      totalQuestionsAnswered: 0,
      lastAttemptAt: summary.timestamp,
    };

    const qualifiesForClear =
      summary.passed && summary.totalQuestions >= DAILY_QUIZ_LENGTH;

    nextDailyLogs[summary.date] = {
      date: summary.date,
      cleared: existingDay.cleared || qualifiesForClear,
      attempts: existingDay.attempts + 1,
      passedAttempts: existingDay.passedAttempts + (qualifiesForClear ? 1 : 0),
      bestAccuracy: Math.max(existingDay.bestAccuracy, summary.accuracyPercent),
      bestScore: Math.max(existingDay.bestScore, summary.correctCount),
      totalQuestionsAnswered:
        existingDay.totalQuestionsAnswered + summary.totalQuestions,
      lastAttemptAt: summary.timestamp,
    };
  }

  const nextAttempts = countsForDailyGate
    ? [summary, ...state.recentAttempts].slice(0, 60)
    : state.recentAttempts;

  return {
    ...state,
    dailyLogs: nextDailyLogs,
    recentAttempts: nextAttempts,
    wordStats: nextWordStats,
  };
}
