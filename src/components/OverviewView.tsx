import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Lock,
} from 'lucide-react';
import type {
  AppProgressState,
  VocabDataset,
} from '../types/vocab';
import {
  calculateConsistencyStats,
  formatReadableDate,
} from '../utils/streakHeatmap';
import { DAILY_PASS_PERCENT, DAILY_QUIZ_LENGTH } from '../utils/quizEngine';
import { Heatmap } from './Heatmap';

interface OverviewViewProps {
  dataset: VocabDataset;
  progress: AppProgressState;
  todayKey: string;
  activePoolCount: number;
  onStartDailyQuiz: () => void;
  onOpenSets: () => void;
  onOpenSetDetail: (setId: string) => void;
  onToggleSetComplete: (setId: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  dataset,
  progress,
  todayKey,
  activePoolCount,
  onStartDailyQuiz,
  onOpenSets,
  onOpenSetDetail,
  onToggleSetComplete,
}) => {
  const stats = calculateConsistencyStats(progress.dailyLogs, todayKey);
  const completedSetSet = new Set(progress.completedSetIds);
  const completedSetsCount = progress.completedSetIds.length;
  const hasPool = activePoolCount > 0;

  const upcomingSets = dataset.sets
    .filter((s) => !completedSetSet.has(s.id))
    .slice(0, 5);

  const recentAttempts = progress.recentAttempts.slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Primary Focal Anchor: Today's Daily Practice Gate */}
      <section
        aria-labelledby="daily-gate-heading"
        className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">{formatReadableDate(todayKey)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {completedSetsCount} of {dataset.totalSets} sets completed
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{activePoolCount} words in daily pool</span>
            </div>

            <h1
              id="daily-gate-heading"
              className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-50"
            >
              {!hasPool
                ? 'Complete your first vocabulary set to unlock daily practice'
                : stats.todayCleared
                  ? "Today's daily practice is cleared"
                  : `Score ${DAILY_PASS_PERCENT}% on ${DAILY_QUIZ_LENGTH} random words to clear today`}
            </h1>

            <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">
              {!hasPool ? (
                'Study Set 01 with mnemonics and Bangla meanings, check it off when ready, and all 30 words enter your randomized daily mastery quiz.'
              ) : stats.todayCleared ? (
                <>
                  You hit{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                    {stats.todayBestScore}/{DAILY_QUIZ_LENGTH} ({stats.todayBestAccuracy}%)
                  </span>{' '}
                  today across {stats.todayAttempts} attempt
                  {stats.todayAttempts === 1 ? '' : 's'}. Today is logged on your consistency heatmap.
                </>
              ) : stats.todayAttempts > 0 ? (
                <>
                  Best today:{' '}
                  <span className="font-mono font-medium text-amber-700 tabular-nums dark:text-amber-400">
                    {stats.todayBestScore}/{DAILY_QUIZ_LENGTH} ({stats.todayBestAccuracy}%)
                  </span>{' '}
                  after {stats.todayAttempts} attempt
                  {stats.todayAttempts === 1 ? '' : 's'}. Daily practice stays open until you score at least{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                    18/20 (90%)
                  </span>
                  .
                </>
              ) : (
                <>
                  Questions are drawn randomly from your{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                    {activePoolCount}
                  </span>{' '}
                  completed words. Today finishes only when you score{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                    18/20 (90%)
                  </span>{' '}
                  or higher in a single quiz.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end shrink-0">
            {!hasPool ? (
              <button
                type="button"
                onClick={onOpenSets}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Study Set 01
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartDailyQuiz}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                {stats.todayCleared ? 'Take Extra Quiz' : 'Start 20-Word Daily Quiz'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <div className="flex items-center gap-1.5 text-xs font-medium">
              {!hasPool ? (
                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Daily quiz locked until 1 set is completed
                </span>
              ) : stats.todayCleared ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Status: Cleared for today
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  Status: Pending (needs 18/20)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 4-column Tabular Metric Strip separated by clean hairlines */}
        <dl className="mt-7 grid grid-cols-2 gap-6 border-t border-slate-100 pt-6 sm:grid-cols-4 dark:border-slate-800">
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Current Streak
            </dt>
            <dd
              data-testid="metric-current-streak"
              className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50"
            >
              {stats.currentStreak}{' '}
              <span className="font-sans text-sm font-normal text-slate-500 dark:text-slate-400">
                {stats.currentStreak === 1 ? 'day' : 'days'}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Longest Streak
            </dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">
              {stats.longestStreak}{' '}
              <span className="font-sans text-sm font-normal text-slate-500 dark:text-slate-400">
                {stats.longestStreak === 1 ? 'day' : 'days'}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Days Cleared (90%+)
            </dt>
            <dd
              data-testid="metric-days-cleared"
              className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50"
            >
              {stats.totalDaysCleared}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Completed Sets
            </dt>
            <dd
              data-testid="metric-completed-sets"
              className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50"
            >
              {completedSetsCount}
              <span className="text-base font-normal text-slate-400 dark:text-slate-500">
                /{dataset.totalSets}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      {/* Full-Width 52-Week Consistency Heatmap */}
      <Heatmap dailyLogs={progress.dailyLogs} todayKey={todayKey} />

      {/* Bottom 2-Column Balanced Grid: Next Sets + Recent Daily Attempts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Next Sets to Complete */}
        <section
          aria-labelledby="next-sets-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between gap-4">
            <h2
              id="next-sets-heading"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              {upcomingSets.length > 0 ? 'Next Sets to Complete' : 'All 30 Sets Completed'}
            </h2>
            <button
              type="button"
              onClick={onOpenSets}
              className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0 dark:text-emerald-400"
            >
              View all {dataset.totalSets} sets
            </button>
          </div>

          {upcomingSets.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
              Every set ({dataset.allWords.length} words) is active in your Daily Practice pool. Keep your streak alive with daily 20-word drills.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingSets.map((vocabSet) => (
                <li
                  key={vocabSet.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenSetDetail(vocabSet.id)}
                      className="block truncate text-left text-sm font-semibold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                    >
                      {vocabSet.set}
                    </button>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {vocabSet.group} · {vocabSet.wordCount} words ·{' '}
                      {vocabSet.words
                        .slice(0, 3)
                        .map((w) => w.word)
                        .join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenSetDetail(vocabSet.id)}
                      className="min-h-[36px] rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Study
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSetComplete(vocabSet.id)}
                      aria-label={`Mark ${vocabSet.set} complete`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:border-emerald-600 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:text-emerald-400"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Done
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Daily Quiz Attempts */}
        <section
          aria-labelledby="recent-attempts-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between gap-4">
            <h2
              id="recent-attempts-heading"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              Recent Quiz Attempts
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Target: 18/20 (90%)
            </span>
          </div>

          {recentAttempts.length === 0 ? (
            <div className="mt-4 py-6 text-sm text-slate-500 dark:text-slate-400">
              No daily quiz attempts recorded yet. Complete a set and take your first 20-word quiz to track scores here.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="pb-2 pr-3 font-medium">Date</th>
                    <th className="pb-2 pr-3 font-medium">Mode</th>
                    <th className="pb-2 pr-3 text-right font-medium">Score</th>
                    <th className="pb-2 text-right font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentAttempts.map((attempt) => (
                    <tr key={attempt.id} className="h-10">
                      <td className="pr-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                        {attempt.date}
                      </td>
                      <td className="pr-3 text-xs capitalize text-slate-700 whitespace-nowrap dark:text-slate-300">
                        {attempt.mode}
                      </td>
                      <td className="pr-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap dark:text-slate-100">
                        {attempt.correctCount}/{attempt.totalQuestions} ({attempt.accuracyPercent}%)
                      </td>
                      <td className="text-right text-xs font-medium whitespace-nowrap">
                        {attempt.passed ? (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Passed
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">
                            Retry needed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
