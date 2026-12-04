import { useCallback, useEffect, useMemo, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type {
  AppProgressState,
  AppTab,
  QuizAnswerRecord,
  QuizAttemptSummary,
  RawVocabDataset,
  VocabDataset,
} from './types/vocab';
import { normalizeDataset } from './utils/vocabData';
import { applyQuizResultToState, getCompletedWordPool } from './utils/quizEngine';
import { calculateConsistencyStats, toLocalDateKey } from './utils/streakHeatmap';
import {
  createInitialProgressState,
  loadProgressState,
  loadThemePreference,
  saveProgressState,
  saveThemePreference,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { SetsView } from './components/SetsView';
import { DailyPracticeView } from './components/DailyPracticeView';
import { WeakWordsView } from './components/WeakWordsView';

const DEFAULT_DATASET_URL =
  '/assets/aistudio/Paste_December_04__2026_-_5_01PM_6d0457d6';

export default function App() {
  const [defaultDataset, setDefaultDataset] = useState<VocabDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [progress, setProgress] = useState<AppProgressState>(() => loadProgressState());
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [bannerNotice, setBannerNotice] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const todayKey = toLocalDateKey(new Date());

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveThemePreference(theme);
  }, [theme]);

  // Persist progress state on change
  useEffect(() => {
    saveProgressState(progress);
  }, [progress]);

  // Load default 30-set vocabulary dataset from attached local JSON asset
  useEffect(() => {
    let cancelled = false;
    fetch(DEFAULT_DATASET_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load vocabulary dataset (${res.status})`);
        return res.json();
      })
      .then((json) => {
        if (cancelled) return;
        setDefaultDataset(normalizeDataset(json));
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load vocabulary sets.');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeDataset: VocabDataset | null = useMemo(() => {
    if (progress.customDataset) {
      try {
        return normalizeDataset(progress.customDataset);
      } catch {
        return defaultDataset;
      }
    }
    return defaultDataset;
  }, [progress.customDataset, defaultDataset]);

  const activePool = useMemo(() => {
    if (!activeDataset) return [];
    return getCompletedWordPool(activeDataset, progress.completedSetIds);
  }, [activeDataset, progress.completedSetIds]);

  const consistency = useMemo(
    () => calculateConsistencyStats(progress.dailyLogs, todayKey),
    [progress.dailyLogs, todayKey]
  );

  const handleToggleSetComplete = useCallback(
    (setId: string) => {
      if (!activeDataset) return;
      const targetSet = activeDataset.sets.find((s) => s.id === setId);
      if (!targetSet) return;

      setProgress((prev) => {
        const exists = prev.completedSetIds.includes(setId);
        const nextIds = exists
          ? prev.completedSetIds.filter((id) => id !== setId)
          : [...prev.completedSetIds, setId];

        if (!exists) {
          const nextPoolSize = getCompletedWordPool(activeDataset, nextIds).length;
          setBannerNotice({
            message: `${targetSet.set} marked complete — ${nextPoolSize} words ready in Daily Practice.`,
            actionLabel: 'Go to Daily Practice',
            onAction: () => {
              setBannerNotice(null);
              setActiveTab('practice');
            },
          });
        } else {
          setBannerNotice({
            message: `${targetSet.set} removed from Daily Practice pool.`,
          });
        }

        return {
          ...prev,
          completedSetIds: nextIds,
        };
      });
    },
    [activeDataset]
  );

  const handleCompleteAndPractice = useCallback(
    (setId: string) => {
      setProgress((prev) => {
        if (prev.completedSetIds.includes(setId)) return prev;
        return {
          ...prev,
          completedSetIds: [...prev.completedSetIds, setId],
        };
      });
      setBannerNotice(null);
      setSelectedSetId(null);
      setActiveTab('practice');
    },
    []
  );

  const handleToggleStarWord = useCallback((wordId: string) => {
    setProgress((prev) => {
      const exists = prev.starredWordIds.includes(wordId);
      return {
        ...prev,
        starredWordIds: exists
          ? prev.starredWordIds.filter((id) => id !== wordId)
          : [wordId, ...prev.starredWordIds],
      };
    });
  }, []);

  const handleCompleteQuiz = useCallback(
    (
      summary: QuizAttemptSummary,
      answers: QuizAnswerRecord[],
      countsForDailyGate: boolean
    ) => {
      setProgress((prev) =>
        applyQuizResultToState(prev, summary, answers, countsForDailyGate)
      );
    },
    []
  );

  const handleImportCustomDataset = useCallback((raw: RawVocabDataset) => {
    setProgress((prev) => ({
      ...prev,
      customDataset: raw,
      completedSetIds: [],
    }));
    setSelectedSetId(null);
  }, []);

  const handleRestoreDefaultDataset = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      customDataset: null,
      completedSetIds: [],
    }));
    setSelectedSetId(null);
  }, []);

  const handleImportProgressBackup = useCallback((imported: AppProgressState) => {
    setProgress(imported);
  }, []);

  const handleResetProgress = useCallback(() => {
    setProgress(createInitialProgressState());
    setSelectedSetId(null);
  }, []);

  const primaryActionLabel =
    activePool.length === 0
      ? 'Start Set 01'
      : consistency.todayCleared
        ? 'Extra Practice'
        : 'Daily Quiz';

  const handlePrimaryTopBarAction = () => {
    setBannerNotice(null);
    if (activePool.length === 0 && activeDataset?.sets[0]) {
      setSelectedSetId(activeDataset.sets[0].id);
      setActiveTab('sets');
      return;
    }
    setActiveTab('practice');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'sets') setSelectedSetId(null);
        }}
        onPrimaryAction={handlePrimaryTopBarAction}
        primaryActionLabel={primaryActionLabel}
      />

      {/* Contextual confirmation banner when a set is checked off */}
      {bannerNotice && (
        <div
          role="status"
          className="border-b border-emerald-200 bg-emerald-50/90 dark:border-emerald-900/70 dark:bg-emerald-950/40"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-6">
            <span className="text-emerald-900 dark:text-emerald-100">
              {bannerNotice.message}
            </span>
            <div className="flex items-center gap-4">
              {bannerNotice.actionLabel && bannerNotice.onAction && (
                <button
                  type="button"
                  onClick={bannerNotice.onAction}
                  className="font-semibold text-emerald-800 underline hover:text-emerald-950 whitespace-nowrap dark:text-emerald-300 dark:hover:text-emerald-100"
                >
                  {bannerNotice.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {loadError ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700 dark:border-red-900 dark:bg-[#111827] dark:text-red-300">
            {loadError}
          </div>
        ) : !activeDataset ? (
          <div className="space-y-6" aria-busy="true" aria-label="Loading vocabulary sets">
            <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]" />
            <div className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]" />
          </div>
        ) : activeTab === 'overview' ? (
          <OverviewView
            dataset={activeDataset}
            progress={progress}
            todayKey={todayKey}
            activePoolCount={activePool.length}
            onStartDailyQuiz={() => {
              setBannerNotice(null);
              setActiveTab('practice');
            }}
            onOpenSets={() => {
              setSelectedSetId(null);
              setActiveTab('sets');
            }}
            onOpenSetDetail={(setId) => {
              setSelectedSetId(setId);
              setActiveTab('sets');
            }}
            onToggleSetComplete={handleToggleSetComplete}
          />
        ) : activeTab === 'sets' ? (
          <SetsView
            dataset={activeDataset}
            completedSetIds={progress.completedSetIds}
            starredWordIds={progress.starredWordIds}
            selectedSetId={selectedSetId}
            onSelectSet={setSelectedSetId}
            onToggleSetComplete={handleToggleSetComplete}
            onCompleteAndPractice={handleCompleteAndPractice}
            onToggleStarWord={handleToggleStarWord}
            onGoToDailyPractice={() => {
              setBannerNotice(null);
              setActiveTab('practice');
            }}
          />
        ) : activeTab === 'practice' ? (
          <DailyPracticeView
            dataset={activeDataset}
            progress={progress}
            activePool={activePool}
            todayKey={todayKey}
            onCompleteQuiz={handleCompleteQuiz}
            onToggleStarWord={handleToggleStarWord}
            onOpenSets={() => {
              setSelectedSetId(null);
              setActiveTab('sets');
            }}
            onOpenOverview={() => setActiveTab('overview')}
            onOpenReview={() => setActiveTab('review')}
          />
        ) : (
          <WeakWordsView
            dataset={activeDataset}
            progress={progress}
            isUsingCustomDataset={Boolean(progress.customDataset)}
            onToggleStarWord={handleToggleStarWord}
            onOpenSetDetail={(setId) => {
              setSelectedSetId(setId);
              setActiveTab('sets');
            }}
            onImportCustomDataset={handleImportCustomDataset}
            onRestoreDefaultDataset={handleRestoreDefaultDataset}
            onImportProgressBackup={handleImportProgressBackup}
            onResetProgress={handleResetProgress}
          />
        )}
      </main>

      {/* Quiet Footer with Theme Switcher */}
      <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs text-slate-500 sm:px-6 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display font-semibold text-slate-700 dark:text-slate-200">
              LexiGate
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {activeDataset
                ? `${activeDataset.totalSets} sets · ${activeDataset.allWords.length} words`
                : 'Loading vocabulary'}
            </span>
            <span aria-hidden="true">·</span>
            <span>90% (18/20) daily mastery gate</span>
          </div>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Dark mode
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                Light mode
              </>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
