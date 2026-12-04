import test from 'node:test';
import assert from 'node:assert/strict';
import type { DailyPracticeLog } from '../types/vocab';
import {
  addDaysToKey,
  buildHeatmapGrid,
  calculateConsistencyStats,
  getHeatmapLevel,
} from './streakHeatmap';

function makeLog(
  date: string,
  cleared: boolean,
  attempts = 1,
  passedAttempts = cleared ? 1 : 0,
  bestAccuracy = cleared ? 90 : 75
): DailyPracticeLog {
  return {
    date,
    cleared,
    attempts,
    passedAttempts,
    bestAccuracy,
    bestScore: Math.round((bestAccuracy / 100) * 20),
    totalQuestionsAnswered: attempts * 20,
    lastAttemptAt: `${date}T12:00:00.000Z`,
  };
}

test('maps daily practice outcomes to distinct heatmap levels', () => {
  assert.equal(getHeatmapLevel(null), 0);
  assert.equal(getHeatmapLevel(makeLog('2026-12-04', false, 2, 0, 85)), 1);
  assert.equal(getHeatmapLevel(makeLog('2026-12-04', true, 1, 1, 90)), 2);
  assert.equal(getHeatmapLevel(makeLog('2026-12-04', true, 1, 1, 95)), 3);
  assert.equal(getHeatmapLevel(makeLog('2026-12-04', true, 3, 3, 95)), 4);
});

test('calculates current and longest streaks strictly from cleared (>=90%) days', () => {
  const today = '2026-12-04';
  const logs: Record<string, DailyPracticeLog> = {
    '2026-11-20': makeLog('2026-11-20', true),
    '2026-11-21': makeLog('2026-11-21', true),
    '2026-11-22': makeLog('2026-11-22', true),
    '2026-11-23': makeLog('2026-11-23', true),
    // Gap on Nov 24..Dec 1
    '2026-12-02': makeLog('2026-12-02', true),
    '2026-12-03': makeLog('2026-12-03', true),
    // Today attempted but NOT cleared (<90%): streak still alive from yesterday (2 days)
    '2026-12-04': makeLog('2026-12-04', false, 1, 0, 80),
  };

  const statsPendingToday = calculateConsistencyStats(logs, today);
  assert.equal(statsPendingToday.currentStreak, 2);
  assert.equal(statsPendingToday.longestStreak, 4);
  assert.equal(statsPendingToday.todayCleared, false);
  assert.equal(statsPendingToday.totalDaysCleared, 6);

  // Once today is cleared at >=90%, current streak increments to 3
  logs['2026-12-04'] = makeLog('2026-12-04', true, 2, 1, 95);
  const statsClearedToday = calculateConsistencyStats(logs, today);
  assert.equal(statsClearedToday.currentStreak, 3);
  assert.equal(statsClearedToday.todayCleared, true);
  assert.equal(statsClearedToday.totalDaysCleared, 7);
});

test('builds a 52-week aligned heatmap grid ending on today week', () => {
  const today = '2026-12-04';
  const logs: Record<string, DailyPracticeLog> = {
    [today]: makeLog(today, true, 1, 1, 95),
    [addDaysToKey(today, -1)]: makeLog(addDaysToKey(today, -1), false, 1, 0, 75),
  };

  const grid = buildHeatmapGrid(logs, today, 52);
  assert.equal(grid.weeks.length, 52);
  assert.equal(grid.weeks[0].length, 7);

  const flat = grid.weeks.flat();
  const todayCell = flat.find((c) => c.date === today);
  assert.ok(todayCell);
  assert.equal(todayCell.isToday, true);
  assert.equal(todayCell.level, 3);

  const yesterdayCell = flat.find((c) => c.date === addDaysToKey(today, -1));
  assert.ok(yesterdayCell);
  assert.equal(yesterdayCell.level, 1);
});
