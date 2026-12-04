import type { DailyPracticeLog } from '../types/vocab';

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatmapCell {
  date: string; // YYYY-MM-DD
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  isFuture: boolean;
  isToday: boolean;
  level: HeatmapLevel;
  log: DailyPracticeLog | null;
}

export interface HeatmapMonthLabel {
  label: string;
  weekIndex: number;
}

export interface HeatmapGridData {
  weeks: HeatmapCell[][];
  monthLabels: HeatmapMonthLabel[];
  totalDays: number;
  startDate: string;
  endDate: string;
}

export interface ConsistencyStats {
  currentStreak: number;
  longestStreak: number;
  totalDaysCleared: number;
  totalPracticeDays: number;
  todayCleared: boolean;
  todayAttempts: number;
  todayBestScore: number;
  todayBestAccuracy: number;
  averageBestAccuracy: number;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

export function formatReadableDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Heatmap intensity semantics (paired with explicit text labels in UI):
 * 0 = No activity
 * 1 = Attempted quiz(zes), below 90% threshold (not cleared)
 * 2 = Daily goal cleared (>= 90%, 1 passing run)
 * 3 = Strong mastery (>= 95% pass or 2 passing runs)
 * 4 = Peak consistency (3+ passing runs or 100% with 2+ passes)
 */
export function getHeatmapLevel(log: DailyPracticeLog | null | undefined): HeatmapLevel {
  if (!log || log.attempts <= 0) return 0;
  if (!log.cleared) return 1;
  if (log.passedAttempts >= 3 || (log.passedAttempts >= 2 && log.bestAccuracy === 100)) {
    return 4;
  }
  if (log.passedAttempts >= 2 || log.bestAccuracy >= 95) {
    return 3;
  }
  return 2;
}

export function getHeatmapLevelLabel(level: HeatmapLevel): string {
  switch (level) {
    case 0:
      return 'No practice';
    case 1:
      return 'Attempted (<90%)';
    case 2:
      return 'Cleared (90%+)';
    case 3:
      return 'Strong (95%+ / 2 passes)';
    case 4:
      return 'Peak (3+ passes)';
  }
}

export function buildHeatmapGrid(
  dailyLogs: Record<string, DailyPracticeLog>,
  todayKey: string,
  weeksCount = 52
): HeatmapGridData {
  const todayDate = parseDateKey(todayKey);
  const todayDow = todayDate.getDay(); // 0..6

  // End grid at Saturday of today's week so columns are complete 7-day vertical strips
  const endDateKey = addDaysToKey(todayKey, 6 - todayDow);
  const totalDays = weeksCount * 7;
  const startDateKey = addDaysToKey(endDateKey, -(totalDays - 1));

  const weeks: HeatmapCell[][] = [];
  const monthLabels: HeatmapMonthLabel[] = [];
  let lastMonthSeen = -1;

  for (let w = 0; w < weeksCount; w++) {
    const column: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const offset = w * 7 + d;
      const cellKey = addDaysToKey(startDateKey, offset);
      const isFuture = cellKey > todayKey;
      const isToday = cellKey === todayKey;
      const log = isFuture ? null : dailyLogs[cellKey] ?? null;
      const level: HeatmapLevel = isFuture ? 0 : getHeatmapLevel(log);

      if (d === 0) {
        const dt = parseDateKey(cellKey);
        const month = dt.getMonth();
        if (month !== lastMonthSeen) {
          // Avoid overlapping labels on week 0 if month switches immediately at week 1
          if (monthLabels.length === 0 || w - monthLabels[monthLabels.length - 1].weekIndex >= 3) {
            monthLabels.push({
              label: MONTH_SHORT[month],
              weekIndex: w,
            });
          }
          lastMonthSeen = month;
        }
      }

      column.push({
        date: cellKey,
        dayOfWeek: d,
        isFuture,
        isToday,
        level,
        log,
      });
    }
    weeks.push(column);
  }

  return {
    weeks,
    monthLabels,
    totalDays,
    startDate: startDateKey,
    endDate: todayKey,
  };
}

export function calculateConsistencyStats(
  dailyLogs: Record<string, DailyPracticeLog>,
  todayKey: string
): ConsistencyStats {
  const entries = Object.values(dailyLogs).filter((log) => log.attempts > 0);
  const clearedDates = entries
    .filter((log) => log.cleared && log.date <= todayKey)
    .map((log) => log.date)
    .sort();

  const clearedSet = new Set(clearedDates);

  // Current streak: counts consecutive cleared days ending today, or ending yesterday if today isn't cleared yet
  let currentStreak = 0;
  let cursor = clearedSet.has(todayKey) ? todayKey : addDaysToKey(todayKey, -1);
  while (clearedSet.has(cursor)) {
    currentStreak++;
    cursor = addDaysToKey(cursor, -1);
  }

  // Longest streak across all history
  let longestStreak = 0;
  let run = 0;
  let prevKey: string | null = null;

  for (const dateKey of clearedDates) {
    if (prevKey && addDaysToKey(prevKey, 1) === dateKey) {
      run++;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevKey = dateKey;
  }

  const todayLog = dailyLogs[todayKey];
  const clearedEntries = entries.filter((e) => e.cleared);
  const averageBestAccuracy =
    clearedEntries.length > 0
      ? Math.round(
          clearedEntries.reduce((sum, item) => sum + item.bestAccuracy, 0) /
            clearedEntries.length
        )
      : 0;

  return {
    currentStreak,
    longestStreak,
    totalDaysCleared: clearedDates.length,
    totalPracticeDays: entries.length,
    todayCleared: Boolean(todayLog?.cleared),
    todayAttempts: todayLog?.attempts ?? 0,
    todayBestScore: todayLog?.bestScore ?? 0,
    todayBestAccuracy: todayLog?.bestAccuracy ?? 0,
    averageBestAccuracy,
  };
}
