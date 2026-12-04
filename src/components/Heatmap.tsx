import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, MinusCircle } from 'lucide-react';
import type { DailyPracticeLog } from '../types/vocab';
import {
  buildHeatmapGrid,
  formatReadableDate,
  getHeatmapLevelLabel,
  type HeatmapCell,
  type HeatmapLevel,
} from '../utils/streakHeatmap';

interface HeatmapProps {
  dailyLogs: Record<string, DailyPracticeLog>;
  todayKey: string;
}

const DAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

function cellColorClass(level: HeatmapLevel, isFuture: boolean): string {
  if (isFuture) {
    return 'bg-slate-100/50 border-slate-200/40 dark:bg-slate-900/60 dark:border-slate-800/50';
  }
  switch (level) {
    case 0:
      return 'bg-slate-100 border-slate-200 hover:border-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:hover:border-slate-500';
    case 1:
      // Attempted below 90% — distinct warm amber so user can tell it wasn't cleared
      return 'bg-amber-200 border-amber-300 hover:border-amber-500 dark:bg-amber-900/70 dark:border-amber-500/70 dark:hover:border-amber-400';
    case 2:
      return 'bg-emerald-300 border-emerald-400 hover:border-emerald-600 dark:bg-emerald-800 dark:border-emerald-600 dark:hover:border-emerald-400';
    case 3:
      return 'bg-emerald-500 border-emerald-600 hover:border-emerald-800 dark:bg-emerald-600 dark:border-emerald-400 dark:hover:border-emerald-300';
    case 4:
      return 'bg-emerald-700 border-emerald-800 hover:border-emerald-950 dark:bg-emerald-400 dark:border-emerald-300 dark:hover:border-emerald-200';
  }
}

export const Heatmap: React.FC<HeatmapProps> = ({ dailyLogs, todayKey }) => {
  const grid = useMemo(
    () => buildHeatmapGrid(dailyLogs, todayKey, 52),
    [dailyLogs, todayKey]
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const selectedCell: HeatmapCell | null = useMemo(() => {
    for (const week of grid.weeks) {
      for (const cell of week) {
        if (cell.date === selectedDate) return cell;
      }
    }
    return null;
  }, [grid, selectedDate]);

  const activeLog = selectedCell?.log ?? dailyLogs[selectedDate] ?? null;

  return (
    <section
      aria-labelledby="heatmap-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#111827]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="heatmap-heading"
            className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50"
          >
            Daily Consistency Heatmap
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            52-week activity map. Days turn green only after scoring 90% or higher (18/20) on a daily quiz.
          </p>
        </div>

        {/* Explicit non-hue-only Legend */}
        <div
          aria-label="Heatmap intensity legend"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800" />
            <span>None</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-amber-300 bg-amber-200 dark:border-amber-500/60 dark:bg-amber-500/35" />
            <span>Tried (&lt;90%)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-emerald-400/70 bg-emerald-300 dark:border-emerald-600 dark:bg-emerald-700/80" />
            <span>90%+</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-emerald-600/80 bg-emerald-500 dark:border-emerald-400 dark:bg-emerald-500" />
            <span>95%+</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-emerald-800 bg-emerald-700 dark:border-emerald-300 dark:bg-emerald-400" />
            <span>3+ passes</span>
          </span>
        </div>
      </div>

      {/* Scrollable 52-week calendar grid — fills desktop card cleanly */}
      <div className="mt-5 overflow-x-auto pb-2" data-testid="consistency-heatmap">
        <div className="min-w-[740px] w-full px-1 py-1">
          {/* Month labels aligned to the exact 52-column grid */}
          <div className="mb-1.5 flex items-center gap-2">
            <div className="w-7 shrink-0" aria-hidden="true" />
            <div className="grid flex-1 grid-cols-[repeat(52,minmax(0,1fr))] gap-[3px] text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {grid.weeks.map((_, wIdx) => {
                const monthMatch = grid.monthLabels.find((m) => m.weekIndex === wIdx);
                return (
                  <span key={wIdx} className="overflow-visible whitespace-nowrap leading-4">
                    {monthMatch ? monthMatch.label : ''}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex items-stretch gap-2">
            {/* Weekday axis */}
            <div className="grid w-7 shrink-0 grid-rows-7 gap-[3px] text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {DAY_LABELS.map((label, idx) => (
                <span key={idx} className="flex items-center leading-none">
                  {label}
                </span>
              ))}
            </div>

            {/* 52 week columns spanning full width */}
            <div
              className="grid flex-1 grid-cols-[repeat(52,minmax(0,1fr))] gap-[3px]"
              role="grid"
              aria-label="52-week daily practice calendar"
            >
              {grid.weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-[3px]" role="row">
                  {week.map((cell) => {
                    const isSelected = cell.date === selectedDate;
                    const levelLabel = cell.isFuture
                      ? 'Upcoming date'
                      : getHeatmapLevelLabel(cell.level);
                    const scoreDetail = cell.log
                      ? `, best ${cell.log.bestScore}/20 (${cell.log.bestAccuracy}%), ${cell.log.attempts} attempt${cell.log.attempts === 1 ? '' : 's'}`
                      : '';

                    return (
                      <button
                        key={cell.date}
                        type="button"
                        disabled={cell.isFuture}
                        onClick={() => setSelectedDate(cell.date)}
                        onMouseEnter={() => {
                          if (!cell.isFuture) setSelectedDate(cell.date);
                        }}
                        data-date={cell.date}
                        data-level={cell.level}
                        title={`${formatReadableDate(cell.date)} — ${levelLabel}${scoreDetail}`}
                        aria-label={`${formatReadableDate(cell.date)}: ${levelLabel}${scoreDetail}`}
                        className={`aspect-square w-full rounded-[3px] border focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 ${cellColorClass(
                          cell.level,
                          cell.isFuture
                        )} ${
                          isSelected && !cell.isFuture
                            ? 'relative z-10 ring-2 ring-slate-900 ring-offset-1 ring-offset-white dark:ring-slate-100 dark:ring-offset-[#111827]'
                            : cell.isToday
                              ? 'ring-1 ring-slate-600 ring-offset-1 ring-offset-white dark:ring-slate-300 dark:ring-offset-[#111827]'
                              : ''
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Day Inspector */}
      <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
            {formatReadableDate(selectedDate)}
            {selectedDate === todayKey ? ' (Today)' : ''}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          {activeLog ? (
            activeLog.cleared ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Daily Goal Cleared (90%+)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
                Attempted — Below 90% Target
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <MinusCircle className="h-4 w-4" aria-hidden="true" />
              No practice recorded
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
          {activeLog ? (
            <>
              <span>Best: {activeLog.bestScore}/20 ({activeLog.bestAccuracy}%)</span>
              <span aria-hidden="true">·</span>
              <span>
                {activeLog.attempts} attempt{activeLog.attempts === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeLog.totalQuestionsAnswered} questions answered</span>
            </>
          ) : (
            <span>Click or hover any square to inspect daily details</span>
          )}
        </div>
      </div>
    </section>
  );
};
