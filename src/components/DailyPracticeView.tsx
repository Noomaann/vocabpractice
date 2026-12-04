import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  Star,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  AppProgressState,
  QuizAnswerRecord,
  QuizAttemptSummary,
  QuizMode,
  QuizQuestion,
  VocabDataset,
  VocabWord,
} from '../types/vocab';
import {
  DAILY_PASS_PERCENT,
  DAILY_QUIZ_LENGTH,
  evaluateQuizPass,
  generateQuizQuestions,
  getRequiredCorrectCount,
} from '../utils/quizEngine';
import { calculateConsistencyStats } from '../utils/streakHeatmap';
import { speakWord } from '../utils/storage';
import { buildDatasetHeadwordSet, getGreSynonyms } from '../utils/greSynonyms';

interface DailyPracticeViewProps {
  dataset: VocabDataset;
  progress: AppProgressState;
  activePool: VocabWord[];
  todayKey: string;
  onCompleteQuiz: (
    summary: QuizAttemptSummary,
    answers: QuizAnswerRecord[],
    countsForDailyGate: boolean
  ) => void;
  onToggleStarWord: (wordId: string) => void;
  onOpenSets: () => void;
  onOpenOverview: () => void;
  onOpenReview: () => void;
}

type PracticeStage = 'lobby' | 'active' | 'results';

const QUIZ_MODES: { id: QuizMode; label: string; desc: string }[] = [
  { id: 'mixed', label: 'Mixed', desc: 'Meanings, GRE synonyms & reverse recall' },
  { id: 'meaning', label: 'Word → Meaning', desc: 'English word to Bangla meaning' },
  { id: 'synonym', label: 'Word → Synonym', desc: 'Match high-frequency GRE synonyms' },
  { id: 'reverse', label: 'Meaning → Word', desc: 'Bangla meaning to English word' },
];

export const DailyPracticeView: React.FC<DailyPracticeViewProps> = ({
  dataset,
  progress,
  activePool,
  todayKey,
  onCompleteQuiz,
  onToggleStarWord,
  onOpenSets,
  onOpenOverview,
  onOpenReview,
}) => {
  const [stage, setStage] = useState<PracticeStage>('lobby');
  const [mode, setMode] = useState<QuizMode>('mixed');
  const [prioritizeWeak, setPrioritizeWeak] = useState(false);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<QuizAnswerRecord[]>([]);
  const [lastSummary, setLastSummary] = useState<QuizAttemptSummary | null>(null);

  const starredSet = useMemo(() => new Set(progress.starredWordIds), [progress.starredWordIds]);
  const datasetHeadwords = useMemo(
    () => buildDatasetHeadwordSet(dataset.allWords),
    [dataset.allWords]
  );
  const stats = useMemo(
    () => calculateConsistencyStats(progress.dailyLogs, todayKey),
    [progress.dailyLogs, todayKey]
  );

  const todayAttempts = useMemo(
    () => progress.recentAttempts.filter((a) => a.date === todayKey),
    [progress.recentAttempts, todayKey]
  );

  const startNewQuiz = useCallback(() => {
    if (activePool.length === 0) return;
    const generated = generateQuizQuestions(activePool, dataset.allWords, {
      count: Math.min(DAILY_QUIZ_LENGTH, activePool.length),
      mode,
      prioritizeWeak,
      wordStats: progress.wordStats,
    });
    setQuestions(generated);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setAnswers([]);
    setLastSummary(null);
    setStage('active');
  }, [activePool, dataset.allWords, mode, prioritizeWeak, progress.wordStats]);

  const currentQuestion = questions[currentIndex] ?? null;
  const isAnswered = selectedOptionId !== null;

  const handleSelectOption = useCallback(
    (optionId: string) => {
      if (!currentQuestion || selectedOptionId !== null) return;
      const isCorrect = optionId === currentQuestion.correctOptionId;
      setSelectedOptionId(optionId);
      setAnswers((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          wordId: currentQuestion.word.id,
          wordText: currentQuestion.word.word,
          selectedOptionId: optionId,
          correctOptionId: currentQuestion.correctOptionId,
          isCorrect,
        },
      ]);
    },
    [currentQuestion, selectedOptionId]
  );

  const handleAdvance = useCallback(() => {
    if (!currentQuestion || selectedOptionId === null) return;

    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOptionId(null);
      return;
    }

    // Finish quiz and evaluate 90% mastery gate
    const totalQuestions = questions.length;
    const correctCount = answers.filter((a) => a.isCorrect).length;
    const { accuracyPercent, passed } = evaluateQuizPass(correctCount, totalQuestions);
    const missedWordIds = answers.filter((a) => !a.isCorrect).map((a) => a.wordId);

    const summary: QuizAttemptSummary = {
      id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: todayKey,
      timestamp: new Date().toISOString(),
      mode,
      totalQuestions,
      correctCount,
      accuracyPercent,
      passed,
      poolSize: activePool.length,
      completedSetsCount: progress.completedSetIds.length,
      missedWordIds,
    };

    onCompleteQuiz(summary, answers, true);
    setLastSummary(summary);
    setStage('results');
  }, [
    currentQuestion,
    selectedOptionId,
    currentIndex,
    questions.length,
    answers,
    todayKey,
    mode,
    activePool.length,
    progress.completedSetIds.length,
    onCompleteQuiz,
  ]);

  // Keyboard shortcuts during active quiz (1-4 to pick option, Enter to continue)
  useEffect(() => {
    if (stage !== 'active' || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (!selectedOptionId && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const opt = currentQuestion.options[idx];
        if (opt) {
          e.preventDefault();
          handleSelectOption(opt.id);
        }
      } else if (selectedOptionId && (e.key === 'Enter' || e.key === 'ArrowRight')) {
        e.preventDefault();
        handleAdvance();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, currentQuestion, selectedOptionId, handleSelectOption, handleAdvance]);

  // --- EMPTY STATE (0 COMPLETED SETS) ---
  if (activePool.length === 0) {
    return (
      <section
        aria-labelledby="locked-practice-heading"
        className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111827]"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1
          id="locked-practice-heading"
          className="mt-4 font-display text-2xl font-semibold text-slate-900 dark:text-slate-50"
        >
          Complete a set to unlock Daily Practice
        </h1>
        <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Your daily 20-word randomized quiz draws exclusively from sets you have marked complete. Finish Set 01 (30 words) and check it off to begin.
        </p>
        <button
          type="button"
          onClick={onOpenSets}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          Open Vocabulary Sets
        </button>
      </section>
    );
  }

  // --- STAGE 1: PRE-QUIZ LOBBY ---
  if (stage === 'lobby') {
    const requiredCorrect = getRequiredCorrectCount(Math.min(DAILY_QUIZ_LENGTH, activePool.length));
    const quizLength = Math.min(DAILY_QUIZ_LENGTH, activePool.length);

    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {progress.completedSetIds.length} completed set
              {progress.completedSetIds.length === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{activePool.length} words in pool</span>
            <span aria-hidden="true">·</span>
            {stats.todayCleared ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Cleared today ({stats.todayBestAccuracy}%)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Pending today — needs {requiredCorrect}/{quizLength} ({DAILY_PASS_PERCENT}%)
              </span>
            )}
          </div>

          <h1 className="mt-2.5 font-display text-3xl font-semibold text-slate-900 dark:text-slate-50">
            Daily Practice Quiz
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Answer <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{quizLength}</span>{' '}
            random words pulled from all your completed sets. Today&apos;s practice completes only when you reach at least{' '}
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
              {requiredCorrect}/{quizLength} ({DAILY_PASS_PERCENT}%)
            </span>{' '}
            in a single run.
          </p>

          {/* Quiz Mode Picker */}
          <div className="mt-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Question Style
            </p>
            <div
              role="radiogroup"
              aria-label="Quiz mode"
              className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            >
              {QUIZ_MODES.map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(item.id)}
                    className={`rounded-lg border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/35'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-700'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Weak-Word Weighting */}
          <div className="mt-5 flex items-center justify-between gap-4 border-t border-slate-100 pt-5 dark:border-slate-800">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={prioritizeWeak}
                onChange={(e) => setPrioritizeWeak(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
              />
              <span>Weight previously missed words higher in the random draw</span>
            </label>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-testid="start-daily-quiz-btn"
              onClick={startNewQuiz}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              Start {quizLength}-Word Quiz
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenSets}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Manage Completed Sets
            </button>
          </div>
        </section>

        {/* Today's Attempt Log */}
        {todayAttempts.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              Today&apos;s Attempts ({todayAttempts.length})
            </h2>
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {todayAttempts.map((attempt, idx) => (
                <li
                  key={attempt.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span className="font-mono text-xs tabular-nums">
                      Attempt #{todayAttempts.length - idx}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{attempt.mode}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {attempt.correctCount}/{attempt.totalQuestions} ({attempt.accuracyPercent}%)
                    </span>
                    {attempt.passed ? (
                      <span className="font-sans font-medium text-emerald-700 dark:text-emerald-400">
                        Cleared
                      </span>
                    ) : (
                      <span className="font-sans font-medium text-amber-700 dark:text-amber-400">
                        Below 90%
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  // --- STAGE 2: ACTIVE 20-QUESTION QUIZ ---
  if (stage === 'active' && currentQuestion) {
    const totalQuestions = questions.length;
    const requiredCorrect = getRequiredCorrectCount(totalQuestions);
    const maxAllowedMisses = totalQuestions - requiredCorrect;
    const correctSoFar = answers.filter((a) => a.isCorrect).length;
    const wrongSoFar = answers.filter((a) => !a.isCorrect).length;
    const thresholdMissed = wrongSoFar > maxAllowedMisses;
    const progressPct = Math.round(((currentIndex + (isAnswered ? 1 : 0)) / totalQuestions) * 100);
    const isStarred = starredSet.has(currentQuestion.word.id);

    return (
      <div className="mx-auto max-w-2xl space-y-5">
        {/* Quiz Progress Header */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Question {currentIndex + 1} / {totalQuestions}
              </span>
              <span aria-hidden="true">·</span>
              <span>Correct: {correctSoFar}</span>
              <span aria-hidden="true">·</span>
              <span>
                Need {requiredCorrect}/{totalQuestions} ({DAILY_PASS_PERCENT}%)
              </span>
            </div>

            <button
              type="button"
              onClick={() => setStage('lobby')}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Exit quiz
            </button>
          </div>

          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Quiz progress: ${currentIndex + (isAnswered ? 1 : 0)} of ${totalQuestions} questions`}
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${totalQuestions}, minmax(0, 1fr))` }}
          >
            {questions.map((q, idx) => {
              const record = answers[idx];
              let segClass = 'bg-slate-200 dark:bg-slate-800';
              if (record) {
                segClass = record.isCorrect
                  ? 'bg-emerald-600 dark:bg-emerald-500'
                  : 'bg-red-500 dark:bg-red-500/90';
              } else if (idx === currentIndex) {
                segClass = 'bg-slate-900 dark:bg-slate-200';
              }
              return (
                <span
                  key={q.id}
                  aria-hidden="true"
                  className={`h-2 rounded-xs transition-colors ${segClass}`}
                />
              );
            })}
          </div>
        </div>

        {/* Gentle Alert when 90% threshold is mathematically out of reach for this run */}
        {thresholdMissed && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {wrongSoFar} misses recorded — max score this run is {totalQuestions - wrongSoFar}/{totalQuestions} (below 90%). Finish to review or restart fresh.
            </span>
            <button
              type="button"
              onClick={startNewQuiz}
              className="font-medium underline whitespace-nowrap hover:text-amber-950 dark:hover:text-amber-100"
            >
              Restart fresh
            </button>
          </div>
        )}

        {/* Active Question Card */}
        <section
          data-testid="active-quiz-card"
          className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {currentQuestion.word.setName} · {currentQuestion.promptSubtext}
              </p>
              <h2
                data-testid="quiz-question-prompt"
                className="mt-2 font-display text-3xl font-semibold text-slate-900 sm:text-4xl dark:text-slate-50"
              >
                {currentQuestion.prompt}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {currentQuestion.kind !== 'meaning-to-word' && (
                <button
                  type="button"
                  onClick={() => speakWord(currentQuestion.word.word)}
                  aria-label={`Pronounce ${currentQuestion.word.word}`}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleStarWord(currentQuestion.word.id)}
                aria-label={
                  isStarred
                    ? `Remove ${currentQuestion.word.word} from starred words`
                    : `Star ${currentQuestion.word.word}`
                }
                aria-pressed={isStarred}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                  isStarred
                    ? 'border-amber-400 bg-amber-50 text-amber-600 dark:border-amber-500/60 dark:bg-amber-950/30 dark:text-amber-400'
                    : 'border-slate-200 text-slate-500 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Star
                  className="h-4 w-4"
                  fill={isStarred ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* 4 Answer Options */}
          <div className="mt-6 space-y-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOptionId === opt.id;
              const isCorrectOption = opt.id === currentQuestion.correctOptionId;

              let optionStyle =
                'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-100 dark:hover:border-slate-500';
              if (isAnswered) {
                if (isCorrectOption) {
                  optionStyle =
                    'border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600/20 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100';
                } else if (isSelected && !isCorrectOption) {
                  optionStyle =
                    'border-red-500 bg-red-50 text-red-950 ring-1 ring-red-500/20 dark:border-red-500/80 dark:bg-red-950/50 dark:text-red-100';
                } else {
                  optionStyle =
                    'border-slate-200/80 bg-white text-slate-500 opacity-75 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-500';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isAnswered}
                  data-testid={`quiz-option-${idx}`}
                  data-correct={opt.isCorrect ? 'true' : 'false'}
                  onClick={() => handleSelectOption(opt.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${optionStyle}`}
                >
                  <span className="flex items-center gap-3">
                    <span className="font-mono text-xs text-slate-400 tabular-nums dark:text-slate-500">
                      {idx + 1}
                    </span>
                    <span className="text-base">{opt.label}</span>
                  </span>

                  {isAnswered && isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Correct
                    </span>
                  )}
                  {isAnswered && isSelected && !isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 shrink-0 dark:text-red-400">
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Incorrect
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Post-Answer Mnemonic & Memory Feedback */}
          {isAnswered && (
            <div className="mt-6 space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                    {currentQuestion.word.word}
                  </span>
                  <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-sm font-medium text-emerald-800 dark:text-emerald-400">
                    {currentQuestion.word.meaning}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => speakWord(currentQuestion.word.word)}
                  aria-label={`Hear pronunciation of ${currentQuestion.word.word}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Listen
                </button>
              </div>

              {currentQuestion.word.mnemonic && (
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    Mnemonic:{' '}
                  </span>
                  {currentQuestion.word.mnemonic}
                </p>
              )}

              {currentQuestion.word.sentence && (
                <p className="text-sm italic text-slate-600 dark:text-slate-400">
                  &ldquo;{currentQuestion.word.sentence}&rdquo;
                </p>
              )}

              {(() => {
                const greSyns = getGreSynonyms(currentQuestion.word, datasetHeadwords);
                const displaySyns =
                  greSyns.length > 0 ? greSyns : currentQuestion.word.synonyms;
                if (displaySyns.length === 0) return null;
                return (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {greSyns.length > 0 ? 'GRE Synonyms: ' : 'Synonyms: '}
                    </span>
                    {displaySyns.slice(0, 8).join(' · ')}
                  </p>
                );
              })()}

              <div className="pt-2">
                <button
                  type="button"
                  data-testid="quiz-next-btn"
                  onClick={handleAdvance}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 sm:w-auto dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  {currentIndex + 1 < totalQuestions ? 'Next Question' : 'View Quiz Results'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Keyboard shortcuts: press 1–4 to answer, Enter to continue
        </p>
      </div>
    );
  }

  // --- STAGE 3: QUIZ RESULTS (90% GATE VERDICT) ---
  if (stage === 'results' && lastSummary) {
    const requiredCorrect = getRequiredCorrectCount(lastSummary.totalQuestions);
    const missedWords = answers
      .filter((a) => !a.isCorrect)
      .map((a) => questions.find((q) => q.id === a.questionId)?.word)
      .filter((w): w is VocabWord => Boolean(w));

    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <section
          data-testid="quiz-results-panel"
          data-passed={lastSummary.passed ? 'true' : 'false'}
          className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-start gap-3">
            {lastSummary.passed ? (
              <CheckCircle2
                className="mt-1 h-7 w-7 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="mt-1 h-7 w-7 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
            )}

            <div>
              <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-50">
                {lastSummary.passed
                  ? "Today's Daily Practice is Cleared"
                  : 'Below 90% — Daily Practice Still Incomplete'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {lastSummary.passed ? (
                  <>
                    You scored{' '}
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {lastSummary.correctCount}/{lastSummary.totalQuestions} (
                      {lastSummary.accuracyPercent}%)
                    </span>
                    . Today is now recorded as completed on your consistency heatmap.
                  </>
                ) : (
                  <>
                    You scored{' '}
                    <span className="font-mono font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                      {lastSummary.correctCount}/{lastSummary.totalQuestions} (
                      {lastSummary.accuracyPercent}%)
                    </span>
                    . You need at least{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {requiredCorrect}/{lastSummary.totalQuestions} ({DAILY_PASS_PERCENT}%)
                    </span>{' '}
                    in one quiz to complete today&apos;s daily practice. Review your missed words below and retake.
                  </>
                )}
              </p>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-slate-100 pt-5 dark:border-slate-800">
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Score</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                {lastSummary.correctCount}/{lastSummary.totalQuestions}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Accuracy</dt>
              <dd
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                  lastSummary.passed
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {lastSummary.accuracyPercent}%
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-slate-400">Daily Gate</dt>
              <dd className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                {lastSummary.passed ? 'Cleared' : 'Retry Required'}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-testid="retake-quiz-btn"
              onClick={startNewQuiz}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {lastSummary.passed ? 'Take Another 20-Word Quiz' : 'Retake 20-Word Quiz'}
            </button>

            <button
              type="button"
              onClick={onOpenOverview}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              View Consistency Heatmap
            </button>

            {missedWords.length > 0 && (
              <button
                type="button"
                onClick={onOpenReview}
                className="inline-flex min-h-[44px] items-center px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                Open Weak Words
              </button>
            )}
          </div>
        </section>

        {/* Missed Words Breakdown */}
        {missedWords.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
              Words Missed This Run ({missedWords.length})
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              These words have been saved to your Weak Words notebook for focused review.
            </p>
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {missedWords.map((word) => (
                <li key={word.id} className="py-4 first:pt-2 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {word.word}
                      </span>
                      <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-sm font-medium text-emerald-800 dark:text-emerald-400">
                        {word.meaning}
                      </span>
                      <span className="ml-2 font-mono text-xs text-slate-400">
                        ({word.setName})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakWord(word.word)}
                      aria-label={`Pronounce ${word.word}`}
                      className="text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {word.mnemonic && (
                    <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Mnemonic:{' '}
                      </span>
                      {word.mnemonic}
                    </p>
                  )}
                  {(() => {
                    const greSyns = getGreSynonyms(word, datasetHeadwords);
                    const displaySyns = greSyns.length > 0 ? greSyns : word.synonyms;
                    if (displaySyns.length === 0) return null;
                    return (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {greSyns.length > 0 ? 'GRE Synonyms: ' : 'Synonyms: '}
                        {displaySyns.slice(0, 7).join(' · ')}
                      </p>
                    );
                  })()}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return null;
};
