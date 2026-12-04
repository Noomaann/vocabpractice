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
import {
  buildDatasetHeadwordSet,
  getGreSynonyms,
  isHighFrequencyGreSynonym,
} from './greSynonyms';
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

test('sanitizes junk synonyms, URLs, Example notes, and broken parenthetical fragments', () => {
  const { synonyms, notes } = sanitizeSynonyms([
    '(empty)',
    'https://www.youtube.com/watch?v=123',
    'Example: Magician',
    'adroit',
    'Adroit',
    'languorous(of a person',
    'manner',
    'or gesture)',
    'or emotion)',
    'dexterous(of a hand)',
  ]);
  assert.deepEqual(synonyms, ['adroit', 'languorous', 'dexterous']);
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

test('filters out slang, casual, obscure, and malformed synonyms from GRE synonym pool', () => {
  const headwords = buildDatasetHeadwordSet(fullDataset.allWords);

  // Slang, casual, ultra-obscure, and malformed fragments must be rejected
  const disallowed = [
    'poop',
    'bigly',
    'bootlicking',
    'knackered',
    'iffy',
    'OK',
    'basket',
    'gabby',
    'barratrous',
    'infract',
    'weak',
    'liquid',
    'earthly',
    'manner',
    'or gesture)',
    'or emotion)',
    'common place',
  ];
  for (const word of disallowed) {
    assert.equal(
      isHighFrequencyGreSynonym(word, headwords),
      false,
      `Expected "${word}" to be rejected as a non-GRE synonym`
    );
  }

  // Genuine high-frequency GRE synonyms must be accepted
  const allowed = [
    'garrulous',
    'prolix',
    'sycophantic',
    'unctuous',
    'mercurial',
    'fickle',
    'vapid',
    'banal',
    'prosaic',
    'assiduous',
    'abstruse',
    'mollify',
    'appease',
    'laconic',
    'reticent',
  ];
  for (const word of allowed) {
    assert.equal(
      isHighFrequencyGreSynonym(word, headwords),
      true,
      `Expected "${word}" to be accepted as a high-frequency GRE synonym`
    );
  }

  // Verify Set 01 "Obsequious" keeps GRE synonyms and drops "bootlicking"
  const obsequious = fullDataset.allWords.find((w) => w.word === 'Obsequious');
  assert.ok(obsequious);
  const obsequiousGreSyns = getGreSynonyms(obsequious, headwords);
  assert.ok(obsequiousGreSyns.includes('sycophantic'));
  assert.ok(obsequiousGreSyns.includes('servile'));
  assert.equal(obsequiousGreSyns.includes('bootlicking'), false);
});

test('synonym quiz mode produces strictly high-frequency GRE answers and distractors', () => {
  const headwords = buildDatasetHeadwordSet(fullDataset.allWords);
  let seed = 1337;
  const deterministicRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Even with only Set 01 completed, a 20-question synonym quiz yields 20 GRE synonym questions
  const set1Pool = getCompletedWordPool(fullDataset, [fullDataset.sets[0].id]);
  const set1Questions = generateQuizQuestions(set1Pool, fullDataset.allWords, {
    count: 20,
    mode: 'synonym',
    rng: deterministicRng,
  });
  assert.equal(set1Questions.length, 20);
  const synQuestionsCount = set1Questions.filter((q) => q.kind === 'word-to-synonym').length;
  assert.equal(synQuestionsCount, 20);

  // Stress test across the entire 900-word dataset
  const allQuestions = generateQuizQuestions(fullDataset.allWords, fullDataset.allWords, {
    count: 200,
    mode: 'synonym',
    rng: deterministicRng,
  });
  assert.equal(allQuestions.length, 200);

  for (const q of allQuestions) {
    assert.equal(q.options.length, 4);
    if (q.kind === 'word-to-synonym') {
      assert.equal(q.promptSubtext, 'Select the closest GRE synonym');
      const labels = new Set<string>();
      for (const opt of q.options) {
        assert.equal(
          isHighFrequencyGreSynonym(opt.label, headwords),
          true,
          `Option "${opt.label}" for "${q.word.word}" is not a high-frequency GRE synonym`
        );
        labels.add(opt.label.toLowerCase());
      }
      assert.equal(labels.size, 4);
    }
  }
});

