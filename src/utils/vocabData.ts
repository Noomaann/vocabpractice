import type {
  RawVocabDataset,
  VocabDataset,
  VocabSet,
  VocabWord,
} from '../types/vocab';

const URL_PATTERN = /^https?:\/\//i;
const EXAMPLE_PREFIX = /^example:\s*/i;
const JUNK_SYNONYM_PATTERNS = [
  /^\(empty\)$/i,
  /^empty$/i,
  /^\(\)\s*our$/i,
  /^was fluent with/i,
];

export function sanitizeSynonyms(rawSynonyms: unknown): {
  synonyms: string[];
  notes: string[];
} {
  if (!Array.isArray(rawSynonyms)) {
    return { synonyms: [], notes: [] };
  }

  const synonyms: string[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  let insideBrokenParen = false;

  for (const item of rawSynonyms) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;

    if (insideBrokenParen) {
      if (trimmed.includes(')')) {
        insideBrokenParen = false;
      }
      continue;
    }

    if (URL_PATTERN.test(trimmed)) {
      continue;
    }

    if (JUNK_SYNONYM_PATTERNS.some((pattern) => pattern.test(trimmed))) {
      continue;
    }

    if (EXAMPLE_PREFIX.test(trimmed)) {
      notes.push(trimmed);
      continue;
    }

    // Drop orphan closing fragments from comma-split parentheticals (e.g. "or gesture)")
    const hasOpenParen = trimmed.includes('(');
    const hasCloseParen = trimmed.includes(')');
    if ((hasCloseParen && !hasOpenParen) || /^or\s+/i.test(trimmed)) {
      continue;
    }

    // Track unclosed parentheticals like "languorous(of a person" so following fragments are skipped
    const lastOpen = trimmed.lastIndexOf('(');
    const lastClose = trimmed.lastIndexOf(')');
    if (lastOpen !== -1 && lastOpen > lastClose) {
      insideBrokenParen = true;
    }

    // Strip parenthetical usage hints, keep clean synonym phrase
    const cleaned = trimmed
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s*\([^)]*$/g, '')
      .replace(/\.$/, '')
      .trim();

    if (!cleaned || cleaned.length > 42) continue;

    const dedupeKey = cleaned.toLowerCase();
    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      synonyms.push(cleaned);
    }
  }

  return { synonyms, notes };
}

export function slugifySetId(setName: string, index: number): string {
  const slug = setName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || `set-${index + 1}`;
}

export function normalizeDataset(raw: unknown): VocabDataset {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid vocabulary JSON: expected an object.');
  }

  const candidate = raw as Partial<RawVocabDataset>;
  if (!Array.isArray(candidate.sets) || candidate.sets.length === 0) {
    throw new Error('Invalid vocabulary JSON: "sets" must be a non-empty array.');
  }

  const allWords: VocabWord[] = [];
  const sets: VocabSet[] = [];

  candidate.sets.forEach((rawSet, setIdx) => {
    if (!rawSet || typeof rawSet !== 'object' || !Array.isArray(rawSet.words)) {
      throw new Error(`Invalid set at index ${setIdx}: missing "words" array.`);
    }

    const setName =
      typeof rawSet.set === 'string' && rawSet.set.trim()
        ? rawSet.set.trim()
        : `Set ${String(setIdx + 1).padStart(2, '0')}`;
    const groupName =
      typeof rawSet.group === 'string' && rawSet.group.trim()
        ? rawSet.group.trim()
        : `Group ${String(setIdx + 1).padStart(2, '0')}`;
    const setId = slugifySetId(setName, setIdx);

    const words: VocabWord[] = [];

    rawSet.words.forEach((rawWord, wordIdx) => {
      if (!rawWord || typeof rawWord !== 'object') return;
      const wordText = typeof rawWord.word === 'string' ? rawWord.word.trim() : '';
      const meaningText = typeof rawWord.meaning === 'string' ? rawWord.meaning.trim() : '';
      if (!wordText || !meaningText) return;

      const serial =
        typeof rawWord.serial === 'number' && Number.isFinite(rawWord.serial)
          ? rawWord.serial
          : wordIdx + 1;
      const mnemonicRaw = typeof rawWord.mnemonic === 'string' ? rawWord.mnemonic.trim() : '';
      const mnemonic = URL_PATTERN.test(mnemonicRaw) ? '' : mnemonicRaw;
      const sentence = typeof rawWord.sentence === 'string' ? rawWord.sentence.trim() : '';
      const { synonyms, notes } = sanitizeSynonyms(rawWord.synonyms);

      const wordObj: VocabWord = {
        id: `${setId}::${serial}::${wordText.toLowerCase()}`,
        setId,
        setName,
        groupName,
        serial,
        word: wordText,
        mnemonic,
        meaning: meaningText,
        sentence,
        synonyms,
        notes,
      };

      words.push(wordObj);
      allWords.push(wordObj);
    });

    if (words.length > 0) {
      sets.push({
        id: setId,
        set: setName,
        group: groupName,
        wordCount: words.length,
        words,
      });
    }
  });

  if (sets.length === 0 || allWords.length === 0) {
    throw new Error('Vocabulary JSON contains no valid words.');
  }

  return {
    dataset:
      typeof candidate.dataset === 'string' && candidate.dataset.trim()
        ? candidate.dataset.trim()
        : 'Vocabulary Sets',
    totalSets: sets.length,
    sets,
    allWords,
  };
}
