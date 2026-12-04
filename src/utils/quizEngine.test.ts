import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeDataset, sanitizeSynonyms } from './vocabData';
import {
  DAILY_QUIZ_LENGTH,
  applyQuizResultToState,
  evaluateQuizPass,
  generateQuizQuestions,
  getCompletedWordPool,
} from './quizEngine';
import { createInitialProgressState } from './storage';

const rawJson = JSON.parse(
  fs.readFileSync('public/assets/aistudio/Paste_December_04__2026_-_5_01PM_6d0457d6', 'utf8')
);
const fullDataset = normalizeDataset(rawJson);

test('normalizes the full 30-set 900-word vocabulary dataset cleanly', () => {
  assert.equal(fullDataset.sets.length, 30);
  assert.equal(fullDataset.allWords.length, 900);
  assert.equal(fullDataset.sets[0].set, 'Set 01');
  assert.equal(fullDataset.sets[0].words.length, 30);
});

test('sanitizes junk synonyms, URLs, and Example notes', () => {
  const { synonyms, notes } = sanitizeSynonyms([
    '(empty)',
    'https://www.youtube.com/watch?v=123',
    'Example: Magician',
    'adroit',
    'Adroit',
    'dexterous(of a hand',
  ]);
  assert.deepEqual(synonyms, ['adroit', 'dexterous']);
  assert.deepEqual(notes, ['Example: Magician']);
});

test('builds active daily practice pool strictly from completed sets', () => {
  assert.equal(getCompletedWordPool(fullDataset, []).length, 0);

  const oneSetPool = getCompletedWordPool(fullDataset, [fullDataset.sets[0].id]);
  assert.equal(oneSetPool.length, 30);

  const threeSetsPool = getCompletedWordPool(fullDataset, [
    fullDataset.sets[0].id,
    fullDataset.sets[1].id,
    fullDataset.sets[2].id,
  ]);
  assert.equal(threeSetsPool.length, 90);
});

test('enforces the 90% mastery gate strictly (18/20 passes, 17/20 fails)', () => {
  const fail17 = evaluateQuizPass(17, DAILY_QUIZ_LENGTH);
  assert.equal(fail17.passed, false);
  assert.equal(fail17.accuracyPercent, 85);
  assert.equal(fail17.requiredCorrect, 18);

  const pass18 = evaluateQuizPass(18, DAILY_QUIZ_LENGTH);
  assert.equal(pass18.passed, true);
  assert.equal(pass18.accuracyPercent, 90);

  const pass20 = evaluateQuizPass(20, DAILY_QUIZ_LENGTH);
  assert.equal(pass20.passed, true);
  assert.equal(pass20.accuracyPercent, 100);
});

test('generates 20 unique randomized questions with 4 distinct options each', () => {
  const pool = getCompletedWordPool(fullDataset, [fullDataset.sets[0].id]);
  let seed = 42;
  const deterministicRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const questions = generateQuizQuestions(pool, fullDataset.allWords, {
    count: 20,
    mode: 'mixed',
    rng: deterministicRng,
  });

  assert.equal(questions.length, 20);
  const wordIds = new Set(questions.map((q) => q.word.id));
  assert.equal(wordIds.size, 20);

  for (const q of questions) {
    assert.equal(q.options.length, 4);
    const labels = new Set(q.options.map((o) => o.label.toLowerCase()));
    assert.equal(labels.size, 4, `Duplicate option labels in question for ${q.word.word}`);
    const correctCount = q.options.filter((o) => o.isCorrect).length;
    assert.equal(correctCount, 1);
  }
});

test('applyQuizResultToState keeps day incomplete below 90% and clears it at 90%+', () => {
  const initial = createInitialProgressState();
  const sampleWord = fullDataset.sets[0].words[0];

  const failedSummary = {
    id: 'a1',
    date: '2026-12-04',
    timestamp: '2026-12-04T10:00:00.000Z',
    mode: 'mixed' as const,
    totalQuestions: 20,
    correctCount: 16,
    accuracyPercent: 80,
    passed: false,
    poolSize: 30,
    completedSetsCount: 1,
    missedWordIds: [sampleWord.id],
  };

  const afterFail = applyQuizResultToState(
    initial,
    failedSummary,
    [
      {
        questionId: 'q1',
        wordId: sampleWord.id,
        wordText: sampleWord.word,
        selectedOptionId: 'wrong',
        correctOptionId: 'right',
        isCorrect: false,
      },
    ],
    true
  );

  assert.equal(afterFail.dailyLogs['2026-12-04'].cleared, false);
  assert.equal(afterFail.dailyLogs['2026-12-04'].attempts, 1);
  assert.equal(afterFail.dailyLogs['2026-12-04'].bestAccuracy, 80);
  assert.equal(afterFail.wordStats[sampleWord.id].missed, 1);

  const passedSummary = {
    ...failedSummary,
    id: 'a2',
    correctCount: 18,
    accuracyPercent: 90,
    passed: true,
    missedWordIds: [],
  };

  const afterPass = applyQuizResultToState(
    afterFail,
    passedSummary,
    [
      {
        questionId: 'q1',
        wordId: sampleWord.id,
        wordText: sampleWord.word,
        selectedOptionId: 'right',
        correctOptionId: 'right',
        isCorrect: true,
      },
    ],
    true
  );

  assert.equal(afterPass.dailyLogs['2026-12-04'].cleared, true);
  assert.equal(afterPass.dailyLogs['2026-12-04'].attempts, 2);
  assert.equal(afterPass.dailyLogs['2026-12-04'].passedAttempts, 1);
  assert.equal(afterPass.dailyLogs['2026-12-04'].bestAccuracy, 90);
});
