import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AppProgressState,
  RawVocabDataset,
  VocabDataset,
  VocabWord,
} from '../types/vocab';
import { normalizeDataset } from '../utils/vocabData';
import { speakWord } from '../utils/storage';

interface WeakWordsViewProps {
  dataset: VocabDataset;
  progress: AppProgressState;
  isUsingCustomDataset: boolean;
  onToggleStarWord: (wordId: string) => void;
  onOpenSetDetail: (setId: string) => void;
  onImportCustomDataset: (raw: RawVocabDataset) => void;
  onRestoreDefaultDataset: () => void;
  onImportProgressBackup: (state: AppProgressState) => void;
  onResetProgress: () => void;
}

type ReviewSection = 'weak' | 'starred' | 'data';

export const WeakWordsView: React.FC<WeakWordsViewProps> = ({
  dataset,
  progress,
  isUsingCustomDataset,
  onToggleStarWord,
  onOpenSetDetail,
  onImportCustomDataset,
  onRestoreDefaultDataset,
  onImportProgressBackup,
  onResetProgress,
}) => {
  const [section, setSection] = useState<ReviewSection>('weak');
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const datasetFileRef = useRef<HTMLInputElement | null>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  const wordMap = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of dataset.allWords) {
      map.set(w.id, w);
    }
    return map;
  }, [dataset.allWords]);

  const starredSet = useMemo(() => new Set(progress.starredWordIds), [progress.starredWordIds]);

  const weakWords = useMemo(() => {
    return Object.values(progress.wordStats)
      .filter((stat) => stat.missed > 0 && wordMap.has(stat.wordId))
      .sort((a, b) => {
        if (b.missed !== a.missed) return b.missed - a.missed;
        return a.correct / Math.max(1, a.seen) - b.correct / Math.max(1, b.seen);
      })
      .map((stat) => ({
        word: wordMap.get(stat.wordId)!,
        stat,
      }));
  }, [progress.wordStats, wordMap]);

  const starredWords = useMemo(() => {
    return progress.starredWordIds
      .map((id) => wordMap.get(id))
      .filter((w): w is VocabWord => Boolean(w));
  }, [progress.starredWordIds, wordMap]);

  const handleDatasetFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as RawVocabDataset;
      const validated = normalizeDataset(parsed);
      onImportCustomDataset(parsed);
      setStatusMessage({
        type: 'success',
        text: `Loaded "${validated.dataset}" (${validated.totalSets} sets, ${validated.allWords.length} words).`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to parse vocabulary JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lexigate-progress-backup.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMessage({
      type: 'success',
      text: 'Progress backup downloaded as JSON.',
    });
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<AppProgressState>;
      if (!parsed || !Array.isArray(parsed.completedSetIds) || typeof parsed.dailyLogs !== 'object') {
        throw new Error('Invalid progress backup format.');
      }
      onImportProgressBackup({
        version: 1,
        completedSetIds: parsed.completedSetIds,
        starredWordIds: Array.isArray(parsed.starredWordIds) ? parsed.starredWordIds : [],
        dailyLogs: parsed.dailyLogs ?? {},
        recentAttempts: Array.isArray(parsed.recentAttempts) ? parsed.recentAttempts : [],
        wordStats: parsed.wordStats ?? {},
        customDataset: parsed.customDataset ?? null,
      });
      setStatusMessage({
        type: 'success',
        text: 'Progress and heatmap history restored successfully.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not import backup JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-50">
            Weak Words &amp; Data
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Review words missed during daily quizzes, revisit starred words, or import custom vocabulary JSON.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Review sections"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start dark:bg-slate-800/80"
        >
          {(
            [
              { id: 'weak', label: `Weak Words (${weakWords.length})` },
              { id: 'starred', label: `Starred (${starredWords.length})` },
              { id: 'data', label: 'JSON & Backup' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={section === tab.id}
              onClick={() => {
                setSection(tab.id);
                setStatusMessage(null);
              }}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                section === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: WEAK WORDS */}
      {section === 'weak' && (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          {weakWords.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                No missed words recorded yet
              </p>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Any word you answer incorrectly during Daily Practice automatically collects here with its mnemonic so you can master it before retaking.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {weakWords.map(({ word, stat }) => {
                const isStarred = starredSet.has(word.id);
                const accuracy = Math.round((stat.correct / Math.max(1, stat.seen)) * 100);
                return (
                  <li key={word.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                            {word.word}
                          </h2>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-base font-medium text-emerald-800 dark:text-emerald-400">
                            {word.meaning}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          Missed {stat.missed}x · {accuracy}% accuracy ({stat.correct}/{stat.seen}) ·{' '}
                          <button
                            type="button"
                            onClick={() => onOpenSetDetail(word.setId)}
                            className="font-sans font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            {word.setName}
                          </button>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => speakWord(word.word)}
                          aria-label={`Pronounce ${word.word}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleStarWord(word.id)}
                          aria-label={
                            isStarred ? `Unstar ${word.word}` : `Star ${word.word}`
                          }
                          aria-pressed={isStarred}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-md ${
                            isStarred
                              ? 'text-amber-500 hover:bg-amber-50 dark:text-amber-400'
                              : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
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

                    {word.mnemonic && (
                      <p className="mt-2.5 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Mnemonic:{' '}
                        </span>
                        {word.mnemonic}
                      </p>
                    )}
                    {word.synonyms.length > 0 && (
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        Synonyms: {word.synonyms.join(' · ')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* SECTION 2: STARRED WORDS */}
      {section === 'starred' && (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          {starredWords.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                No starred words yet
              </p>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Click the star icon on any word while studying a set or taking a quiz to bookmark it here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {starredWords.map((word) => (
                <li key={word.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                        {word.word}
                      </span>
                      <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-base font-medium text-emerald-800 dark:text-emerald-400">
                        {word.meaning}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        ({word.setName})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakWord(word.word)}
                        aria-label={`Pronounce ${word.word}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleStarWord(word.id)}
                        aria-label={`Unstar ${word.word}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-amber-500 hover:bg-amber-50 dark:text-amber-400"
                      >
                        <Star className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {word.mnemonic && (
                    <p className="mt-2 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        Mnemonic:{' '}
                      </span>
                      {word.mnemonic}
                    </p>
                  )}
                  {word.synonyms.length > 0 && (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      Synonyms: {word.synonyms.join(' · ')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* SECTION 3: CUSTOM VOCAB JSON & PROGRESS BACKUP */}
      {section === 'data' && (
        <div className="space-y-6">
          {statusMessage && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
                statusMessage.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-200'
                  : 'border-red-200 bg-red-50 text-red-900 dark:border-red-800/60 dark:bg-red-950/35 dark:text-red-200'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Custom Dataset Loader */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Vocabulary Dataset JSON
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Active: <span className="font-medium text-slate-900 dark:text-slate-100">{dataset.dataset}</span> ·{' '}
                <span className="font-mono tabular-nums">
                  {dataset.totalSets} sets · {dataset.allWords.length} words
                </span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Load any JSON file matching the schema (dataset, total_sets, sets[].words[]) to practice with your own vocabulary lists.
              </p>

              <input
                ref={datasetFileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleDatasetFileChange}
                className="hidden"
              />

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => datasetFileRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Import Vocab JSON
                </button>

                {isUsingCustomDataset && (
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreDefaultDataset();
                      setStatusMessage({
                        type: 'success',
                        text: 'Restored default 30-set (900-word) vocabulary dataset.',
                      });
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Restore default 30 sets
                  </button>
                )}
              </div>
            </section>

            {/* Progress & Heatmap Backup */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Progress &amp; Heatmap Backup
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Your completed sets, daily heatmap history, and weak words save automatically in this browser.
              </p>

              <input
                ref={backupFileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleBackupFileChange}
                className="hidden"
              />

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Backup
                </button>
                <button
                  type="button"
                  onClick={() => backupFileRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore Backup
                </button>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset all study progress
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-medium text-red-700 dark:text-red-400">
                      Clear all completed sets &amp; heatmap history?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetProgress();
                        setConfirmReset(false);
                        setStatusMessage({
                          type: 'success',
                          text: 'All progress has been reset.',
                        });
                      }}
                      className="rounded-md bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
