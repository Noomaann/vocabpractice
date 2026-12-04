import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Search,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type { VocabDataset, VocabSet, VocabWord } from '../types/vocab';
import { speakWord } from '../utils/storage';

interface SetsViewProps {
  dataset: VocabDataset;
  completedSetIds: string[];
  starredWordIds: string[];
  selectedSetId: string | null;
  onSelectSet: (setId: string | null) => void;
  onToggleSetComplete: (setId: string) => void;
  onCompleteAndPractice: (setId: string) => void;
  onToggleStarWord: (wordId: string) => void;
  onGoToDailyPractice: () => void;
}

type SetFilter = 'all' | 'completed' | 'remaining';
type DetailStudyMode = 'list' | 'flashcards';

export const SetsView: React.FC<SetsViewProps> = ({
  dataset,
  completedSetIds,
  starredWordIds,
  selectedSetId,
  onSelectSet,
  onToggleSetComplete,
  onCompleteAndPractice,
  onToggleStarWord,
  onGoToDailyPractice,
}) => {
  const [filter, setFilter] = useState<SetFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailMode, setDetailMode] = useState<DetailStudyMode>('list');
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardRevealed, setFlashcardRevealed] = useState(false);

  const completedSet = useMemo(() => new Set(completedSetIds), [completedSetIds]);
  const starredSet = useMemo(() => new Set(starredWordIds), [starredWordIds]);

  const activeSet: VocabSet | null = useMemo(
    () => dataset.sets.find((s) => s.id === selectedSetId) ?? null,
    [dataset.sets, selectedSetId]
  );

  // Reset flashcard cursor when changing sets
  useEffect(() => {
    setFlashcardIndex(0);
    setFlashcardRevealed(false);
    setDetailMode('list');
  }, [selectedSetId]);

  // Keyboard navigation in Flashcard mode
  useEffect(() => {
    if (!activeSet || detailMode !== 'flashcards') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setFlashcardRevealed((prev) => !prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFlashcardIndex((idx) => Math.min(activeSet.words.length - 1, idx + 1));
        setFlashcardRevealed(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFlashcardIndex((idx) => Math.max(0, idx - 1));
        setFlashcardRevealed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSet, detailMode]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const matchingWords: VocabWord[] = useMemo(() => {
    if (!trimmedQuery || activeSet) return [];
    return dataset.allWords
      .filter(
        (w) =>
          w.word.toLowerCase().includes(trimmedQuery) ||
          w.meaning.toLowerCase().includes(trimmedQuery) ||
          w.mnemonic.toLowerCase().includes(trimmedQuery) ||
          w.synonyms.some((syn) => syn.toLowerCase().includes(trimmedQuery))
      )
      .slice(0, 24);
  }, [dataset.allWords, trimmedQuery, activeSet]);

  const filteredSets = useMemo(() => {
    return dataset.sets.filter((s) => {
      const isDone = completedSet.has(s.id);
      if (filter === 'completed' && !isDone) return false;
      if (filter === 'remaining' && isDone) return false;
      if (!trimmedQuery) return true;
      return (
        s.set.toLowerCase().includes(trimmedQuery) ||
        s.group.toLowerCase().includes(trimmedQuery) ||
        s.words.some(
          (w) =>
            w.word.toLowerCase().includes(trimmedQuery) ||
            w.meaning.toLowerCase().includes(trimmedQuery)
        )
      );
    });
  }, [dataset.sets, completedSet, filter, trimmedQuery]);

  // --- SET DETAIL VIEW ---
  if (activeSet) {
    const isCompleted = completedSet.has(activeSet.id);
    const currentCard = activeSet.words[flashcardIndex] ?? activeSet.words[0];

    return (
      <div className="space-y-6">
        {/* Top bar for Set Detail */}
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <button
              type="button"
              onClick={() => onSelectSet(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to all {dataset.totalSets} sets
            </button>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-50">
                {activeSet.set}
              </h1>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {activeSet.group} · {activeSet.wordCount} words ·{' '}
                {isCompleted ? 'In Daily Practice Pool' : 'Not yet completed'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onToggleSetComplete(activeSet.id)}
              aria-pressed={isCompleted}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                isCompleted
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-600 hover:text-emerald-700 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100'
              }`}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {isCompleted ? 'Completed' : `Mark ${activeSet.set} Complete`}
            </button>

            <button
              type="button"
              onClick={() => onCompleteAndPractice(activeSet.id)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              {isCompleted ? 'Go to Daily Practice' : 'Complete & Practice Now'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Study Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Set study mode"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailMode === 'list'}
              onClick={() => setDetailMode('list')}
              className={`min-h-[34px] rounded-md px-3.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                detailMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Word List ({activeSet.words.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailMode === 'flashcards'}
              onClick={() => setDetailMode('flashcards')}
              className={`min-h-[34px] rounded-md px-3.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                detailMode === 'flashcards'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Flashcard Drill
            </button>
          </div>

          {detailMode === 'flashcards' && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Shortcuts: Space to flip · Left / Right arrows to navigate
            </p>
          )}
        </div>

        {/* Mode A: Flashcard Deck */}
        {detailMode === 'flashcards' && currentCard ? (
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="flex items-center justify-between font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <span>
                Card {flashcardIndex + 1} of {activeSet.words.length}
              </span>
              <span>
                {activeSet.set} · #{String(currentCard.serial).padStart(2, '0')}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-slate-900 sm:text-4xl dark:text-slate-50">
                    {currentCard.word}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => speakWord(currentCard.word)}
                    aria-label={`Pronounce ${currentCard.word}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleStarWord(currentCard.id)}
                    aria-label={
                      starredSet.has(currentCard.id)
                        ? `Remove ${currentCard.word} from starred words`
                        : `Star ${currentCard.word}`
                    }
                    aria-pressed={starredSet.has(currentCard.id)}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                      starredSet.has(currentCard.id)
                        ? 'border-amber-400 bg-amber-50 text-amber-600 dark:border-amber-500/60 dark:bg-amber-950/30 dark:text-amber-400'
                        : 'border-slate-200 text-slate-500 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <Star
                      className="h-4 w-4"
                      fill={starredSet.has(currentCard.id) ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {!flashcardRevealed ? (
                <div className="mt-10 flex flex-col items-center justify-center border-t border-slate-100 py-10 text-center dark:border-slate-800">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Recall the meaning, mnemonic, and synonyms first
                  </p>
                  <button
                    type="button"
                    onClick={() => setFlashcardRevealed(true)}
                    className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-5 py-2 text-sm font-medium text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                    Reveal Meaning &amp; Mnemonic
                  </button>
                </div>
              ) : (
                <div className="mt-6 space-y-4 border-t border-slate-100 pt-6 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Meaning
                    </p>
                    <p className="mt-1 text-xl font-medium text-slate-900 dark:text-slate-50">
                      {currentCard.meaning}
                    </p>
                  </div>

                  {currentCard.mnemonic && (
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Mnemonic
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {currentCard.mnemonic}
                      </p>
                    </div>
                  )}

                  {currentCard.sentence && (
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Example Sentence
                      </p>
                      <p className="mt-1 text-sm italic text-slate-700 dark:text-slate-300">
                        &ldquo;{currentCard.sentence}&rdquo;
                      </p>
                    </div>
                  )}

                  {currentCard.synonyms.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Synonyms
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {currentCard.synonyms.join(' · ')}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={flashcardIndex === 0}
                onClick={() => {
                  setFlashcardIndex((i) => Math.max(0, i - 1));
                  setFlashcardRevealed(false);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </button>

              {flashcardIndex === activeSet.words.length - 1 ? (
                <button
                  type="button"
                  onClick={() => onCompleteAndPractice(activeSet.id)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  {isCompleted ? 'Go to Daily Practice' : 'Finish Set & Start Daily Quiz'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFlashcardIndex((i) => Math.min(activeSet.words.length - 1, i + 1));
                    setFlashcardRevealed(false);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  Next Word
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Mode B: Structured Word List */
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
            {activeSet.words.map((word) => {
              const isStarred = starredSet.has(word.id);
              return (
                <article
                  key={word.id}
                  className="grid grid-cols-1 gap-4 p-5 lg:grid-cols-12 lg:gap-6"
                >
                  <div className="lg:col-span-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-xs text-slate-400 tabular-nums dark:text-slate-500">
                          {String(word.serial).padStart(2, '0')}
                        </span>
                        <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                          {word.word}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => speakWord(word.word)}
                          aria-label={`Pronounce ${word.word}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleStarWord(word.id)}
                          aria-label={
                            isStarred
                              ? `Remove ${word.word} from starred words`
                              : `Star ${word.word}`
                          }
                          aria-pressed={isStarred}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                            isStarred
                              ? 'text-amber-500 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/30'
                              : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200'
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

                    <p className="mt-1.5 pl-6 text-base font-medium text-emerald-800 dark:text-emerald-400">
                      {word.meaning}
                    </p>
                  </div>

                  <div className="space-y-2 pl-6 lg:col-span-8 lg:pl-0">
                    {word.mnemonic && (
                      <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          Mnemonic:{' '}
                        </span>
                        {word.mnemonic}
                      </p>
                    )}

                    {word.sentence && (
                      <p className="text-sm italic text-slate-600 dark:text-slate-400">
                        &ldquo;{word.sentence}&rdquo;
                      </p>
                    )}

                    {word.synonyms.length > 0 && (
                      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          Synonyms:{' '}
                        </span>
                        {word.synonyms.join(' · ')}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // --- ALL 30 SETS DIRECTORY VIEW ---
  const completedCount = completedSetIds.length;
  const remainingCount = dataset.sets.length - completedCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-50">
            Vocabulary Sets
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Study a set and check it off to add its words directly to your Daily Practice quiz pool.
          </p>
        </div>

        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {completedCount}/{dataset.totalSets} completed
          </span>
          {completedCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onGoToDailyPractice}
                className="font-medium text-emerald-700 hover:underline whitespace-nowrap dark:text-emerald-400"
              >
                Open Daily Practice
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="vocab-search-input" className="sr-only">
            Search sets, words, Bangla meanings, or synonyms
          </label>
          <input
            id="vocab-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sets, words, Bangla meaning, or synonym..."
            className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter vocabulary sets"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start dark:bg-slate-800/80"
        >
          {(
            [
              { id: 'all', label: `All (${dataset.sets.length})` },
              { id: 'completed', label: `Completed (${completedCount})` },
              { id: 'remaining', label: `Remaining (${remainingCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                filter === item.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Instant Word Search Results when searching */}
      {trimmedQuery && matchingWords.length > 0 && (
        <section
          aria-label="Matching words"
          className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Matching Words ({matchingWords.length}
              {matchingWords.length === 24 ? '+' : ''})
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Click a set name to study its full deck
            </span>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {matchingWords.map((word) => (
              <li
                key={word.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {word.word}
                  </span>
                  <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-sm text-emerald-800 dark:text-emerald-400">
                    {word.meaning}
                  </span>
                  {word.mnemonic && (
                    <p className="mt-0.5 text-xs text-slate-500 line-clamp-1 dark:text-slate-400">
                      {word.mnemonic}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => speakWord(word.word)}
                    aria-label={`Pronounce ${word.word}`}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSet(word.setId)}
                    className="font-mono text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap dark:text-emerald-400"
                  >
                    {word.setName}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 30 Sets Grid */}
      {filteredSets.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No vocabulary sets match this filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchQuery('');
            }}
            className="mt-3 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Reset search &amp; filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSets.map((vocabSet) => {
            const isCompleted = completedSet.has(vocabSet.id);
            return (
              <div
                key={vocabSet.id}
                data-testid={`set-card-${vocabSet.id}`}
                className={`flex flex-col justify-between rounded-xl border bg-white p-5 transition-colors dark:bg-[#111827] ${
                  isCompleted
                    ? 'border-emerald-300/90 dark:border-emerald-800/80'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                        {vocabSet.set}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {vocabSet.group} · {vocabSet.wordCount} words
                        {isCompleted ? ' · Active in quiz pool' : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleSetComplete(vocabSet.id)}
                      aria-pressed={isCompleted}
                      aria-label={
                        isCompleted
                          ? `Mark ${vocabSet.set} incomplete`
                          : `Mark ${vocabSet.set} complete`
                      }
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                        isCompleted
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-slate-200 text-slate-600 hover:border-emerald-600 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-emerald-500 dark:hover:text-emerald-400'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {isCompleted ? 'Done' : 'Complete'}
                    </button>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-slate-600 line-clamp-2 dark:text-slate-400">
                    {vocabSet.words
                      .slice(0, 6)
                      .map((w) => w.word)
                      .join(', ')}
                    ...
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onSelectSet(vocabSet.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-400"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Study {vocabSet.wordCount} words
                  </button>

                  {isCompleted && (
                    <button
                      type="button"
                      onClick={onGoToDailyPractice}
                      className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      Practice →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
