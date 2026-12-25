import { generateId, getWordDedupKey, normalizeText } from './vocabUtils.js';
import { getDueWords } from './vocabSrs.js';

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTypedAnswer(value) {
  return String(value ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Masks the target word (including common English single-word inflections)
 * inside an example sentence while escaping regex-special characters safely.
 */
export function buildClozePrompt(word, example) {
  if (typeof word !== 'string' || typeof example !== 'string') return null;
  const cleanWord = word.trim().replace(/\s+/g, ' ');
  const cleanExample = example.trim();
  if (!cleanWord || !cleanExample) return null;

  let patternBody;
  if (cleanWord.includes(' ')) {
    patternBody = cleanWord.split(' ').map(escapeRegExp).join('\\s+');
  } else if (/^[a-z]+$/i.test(cleanWord)) {
    const escaped = escapeRegExp(cleanWord);
    if (cleanWord.length >= 3 && /e$/i.test(cleanWord)) {
      const stem = escapeRegExp(cleanWord.slice(0, -1));
      patternBody = `(?:${escaped}(?:s|es|ed|d|ing|er|est)?|${stem}(?:ing|ed))`;
    } else {
      patternBody = `${escaped}(?:s|es|ed|d|ing|er|est)?`;
    }
  } else {
    patternBody = escapeRegExp(cleanWord);
  }

  const regex = new RegExp(`(?<![A-Za-z0-9-])${patternBody}(?![A-Za-z0-9-])`, 'gi');
  const firstMatch = regex.exec(cleanExample);
  if (!firstMatch) return null;

  regex.lastIndex = 0;
  const maskedSentence = cleanExample.replace(regex, () => '_____');
  return {
    maskedSentence,
    matchedToken: firstMatch[0],
  };
}

/**
 * Compares a typed answer against the expected answer ignoring case,
 * extra whitespace, and curly apostrophes.
 */
export function checkTypedAnswer(input, expected) {
  const normalizedInput = normalizeTypedAnswer(input);
  const normalizedExpected = normalizeTypedAnswer(expected);
  return {
    isCorrect: normalizedExpected.length > 0 && normalizedInput === normalizedExpected,
    normalizedInput,
    normalizedExpected,
  };
}

/**
 * Deduplicates words by (trimmed lowercase word + partOfSpeech), keeping the earliest
 * entry's own stats intact so duplicate occurrences never inflate quiz frequency or weight.
 */
export function uniqueWordsByKey(words) {
  const bestByKey = new Map();
  const order = [];

  for (const w of words) {
    const key = getWordDedupKey(w.word, w.partOfSpeech);
    const existing = bestByKey.get(key);
    if (!existing) {
      bestByKey.set(key, w);
      order.push(key);
    } else if (w.createdAt < existing.createdAt) {
      bestByKey.set(key, w);
    }
  }

  return order.map((key) => bestByKey.get(key));
}

export function filterWordsByParts(words, selectedParts = []) {
  if (!selectedParts || selectedParts.length === 0) return [...words];
  const allowed = new Set(selectedParts);
  return words.filter((w) => allowed.has(w.part));
}

export function countUniqueMeanings(words) {
  const set = new Set();
  for (const w of words) {
    const key = normalizeText(w.meaning);
    if (key) set.add(key);
  }
  return set.size;
}

export function countUniqueEnglishWords(words) {
  const set = new Set();
  for (const w of words) {
    const key = normalizeText(w.word);
    if (key) set.add(key);
  }
  return set.size;
}

export function getQuizEligibility(
  words,
  mode,
  selectedParts = [],
  options = {}
) {
  const { dueOnly = false, now = Date.now() } = options || {};
  const uniqueAll = uniqueWordsByKey(words);
  const partPool = filterWordsByParts(uniqueAll, selectedParts);
  const selectedPool = dueOnly ? getDueWords(partPool, now) : partPool;

  const uniqueMeaningCount = countUniqueMeanings(uniqueAll);
  const uniqueWordCount = countUniqueEnglishWords(uniqueAll);

  if (mode === 'cloze') {
    if (selectedParts.length > 0 && partPool.length === 0) {
      return {
        eligible: false,
        uniqueMeaningCount,
        uniqueWordCount,
        selectedPoolCount: 0,
        usesFallbackDistractors: false,
        reason: 'empty-part-selection',
      };
    }

    if (dueOnly && selectedPool.length === 0) {
      return {
        eligible: false,
        uniqueMeaningCount,
        uniqueWordCount,
        selectedPoolCount: 0,
        usesFallbackDistractors: false,
        reason: 'no-due-words',
      };
    }

    const clozePool = selectedPool.filter(
      (w) => buildClozePrompt(w.word, w.example) !== null
    );
    if (clozePool.length === 0) {
      return {
        eligible: false,
        uniqueMeaningCount,
        uniqueWordCount,
        selectedPoolCount: 0,
        usesFallbackDistractors: false,
        reason: 'no-cloze-examples',
      };
    }

    return {
      eligible: true,
      uniqueMeaningCount,
      uniqueWordCount,
      selectedPoolCount: clozePool.length,
      usesFallbackDistractors: false,
    };
  }

  if (mode === 'dictation') {
    if (selectedParts.length > 0 && partPool.length === 0) {
      return {
        eligible: false,
        uniqueMeaningCount,
        uniqueWordCount,
        selectedPoolCount: 0,
        usesFallbackDistractors: false,
        reason: 'empty-part-selection',
      };
    }

    if (dueOnly && selectedPool.length === 0) {
      return {
        eligible: false,
        uniqueMeaningCount,
        uniqueWordCount,
        selectedPoolCount: 0,
        usesFallbackDistractors: false,
        reason: 'no-due-words',
      };
    }

    if (selectedPool.length === 0) {
      return {
        eligible: false,
        uniqueMeaningCount,
        uniqueWordCount,
        selectedPoolCount: 0,
        usesFallbackDistractors: false,
        reason: 'insufficient-words',
      };
    }

    return {
      eligible: true,
      uniqueMeaningCount,
      uniqueWordCount,
      selectedPoolCount: selectedPool.length,
      usesFallbackDistractors: false,
    };
  }

  const selectedMeanings = countUniqueMeanings(selectedPool);
  const selectedEnglish = countUniqueEnglishWords(selectedPool);
  const usesFallbackDistractors =
    selectedParts.length > 0 &&
    selectedPool.length > 0 &&
    (mode === 'en-vi'
      ? selectedMeanings < 4
      : mode === 'vi-en'
        ? selectedEnglish < 4
        : selectedMeanings < 4 || selectedEnglish < 4);

  if (uniqueMeaningCount < 4) {
    return {
      eligible: false,
      uniqueMeaningCount,
      uniqueWordCount,
      selectedPoolCount: selectedPool.length,
      usesFallbackDistractors: false,
      reason: 'insufficient-meanings',
    };
  }

  if (selectedParts.length > 0 && partPool.length === 0) {
    return {
      eligible: false,
      uniqueMeaningCount,
      uniqueWordCount,
      selectedPoolCount: 0,
      usesFallbackDistractors: false,
      reason: 'empty-part-selection',
    };
  }

  if (dueOnly && selectedPool.length === 0) {
    return {
      eligible: false,
      uniqueMeaningCount,
      uniqueWordCount,
      selectedPoolCount: 0,
      usesFallbackDistractors: false,
      reason: 'no-due-words',
    };
  }

  if (mode === 'vi-en' && uniqueWordCount < 4) {
    return {
      eligible: false,
      uniqueMeaningCount,
      uniqueWordCount,
      selectedPoolCount: selectedPool.length,
      usesFallbackDistractors,
      reason: 'insufficient-english-words',
    };
  }

  return {
    eligible: true,
    uniqueMeaningCount,
    uniqueWordCount,
    selectedPoolCount: selectedPool.length,
    usesFallbackDistractors,
  };
}

export function getWordWeight(word) {
  const correct = Math.max(0, word.correctCount || 0);
  const wrong = Math.max(0, word.wrongCount || 0);
  const total = correct + wrong;

  const accuracy = total === 0 ? 0.5 : correct / total;
  const weaknessBoost = (1 - accuracy) * 6;
  const wrongBonus = Math.min(wrong, 10) * 1.5;
  const masteryDiscount = wrong === 0 ? Math.min(correct * 0.15, 0.5) : 0;

  return Math.max(0.5, 1 + weaknessBoost + wrongBonus - masteryDiscount);
}

export function shuffleArray(items, rng = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

export function selectWeightedWords(pool, count, rng = Math.random) {
  const uniquePool = uniqueWordsByKey(pool);
  const targetCount = Math.min(count, uniquePool.length);
  const remaining = [...uniquePool];
  const selected = [];

  for (let i = 0; i < targetCount; i += 1) {
    const weights = remaining.map((w) => getWordWeight(w));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let threshold = rng() * totalWeight;

    let chosenIndex = remaining.length - 1;
    for (let j = 0; j < remaining.length; j += 1) {
      threshold -= weights[j];
      if (threshold <= 0) {
        chosenIndex = j;
        break;
      }
    }

    selected.push(remaining[chosenIndex]);
    remaining.splice(chosenIndex, 1);
  }

  return selected;
}

function collectDistractors(target, primaryPool, fallbackPool, direction, rng) {
  const getLabel = (w) => (direction === 'en-vi' ? w.meaning : w.word);
  const targetKey = getWordDedupKey(target.word, target.partOfSpeech);
  const targetAnswerKey = normalizeText(getLabel(target));
  const targetMeaningKey = normalizeText(target.meaning);

  const usedKeys = new Set([targetAnswerKey]);
  const distractors = [];

  const tryPickFrom = (candidates) => {
    const shuffled = shuffleArray(candidates, rng);
    for (const candidate of shuffled) {
      if (distractors.length >= 3) break;
      const label = getLabel(candidate).trim();
      const key = normalizeText(label);
      if (!key || usedKeys.has(key)) continue;
      usedKeys.add(key);
      distractors.push({
        label,
        audioUs: direction === 'vi-en' ? candidate.audioUs || '' : '',
        audioUk: direction === 'vi-en' ? candidate.audioUk || '' : '',
      });
    }
  };

  const filterCandidates = (pool, excludeSameMeaning) =>
    pool.filter((w) => {
      if (w.id === target.id) return false;
      if (getWordDedupKey(w.word, w.partOfSpeech) === targetKey) return false;
      if (
        excludeSameMeaning &&
        direction === 'vi-en' &&
        normalizeText(w.meaning) === targetMeaningKey
      ) {
        return false;
      }
      return true;
    });

  // 1. Prefer candidates from selected Parts (same POS first, then other POS)
  const primaryEligible = filterCandidates(primaryPool, true);
  tryPickFrom(primaryEligible.filter((w) => w.partOfSpeech === target.partOfSpeech));
  if (distractors.length < 3) {
    tryPickFrom(primaryEligible.filter((w) => w.partOfSpeech !== target.partOfSpeech));
  }

  // 2. Fallback to all words if selected Parts didn't have enough distractor candidates
  if (distractors.length < 3) {
    const fallbackEligible = filterCandidates(fallbackPool, true);
    tryPickFrom(fallbackEligible.filter((w) => w.partOfSpeech === target.partOfSpeech));
    if (distractors.length < 3) {
      tryPickFrom(fallbackEligible.filter((w) => w.partOfSpeech !== target.partOfSpeech));
    }
  }

  // 3. Relaxed fallback if synonym exclusion left fewer than 3 unique options
  if (distractors.length < 3) {
    const relaxedPrimary = filterCandidates(primaryPool, false);
    tryPickFrom(relaxedPrimary.filter((w) => w.partOfSpeech === target.partOfSpeech));
    if (distractors.length < 3) {
      tryPickFrom(relaxedPrimary.filter((w) => w.partOfSpeech !== target.partOfSpeech));
    }
  }
  if (distractors.length < 3) {
    const relaxedFallback = filterCandidates(fallbackPool, false);
    tryPickFrom(relaxedFallback.filter((w) => w.partOfSpeech === target.partOfSpeech));
    if (distractors.length < 3) {
      tryPickFrom(relaxedFallback.filter((w) => w.partOfSpeech !== target.partOfSpeech));
    }
  }

  return distractors;
}

export function buildQuestion(
  target,
  allWords,
  direction,
  rng = Math.random,
  selectedParts = []
) {
  const uniqueAll = uniqueWordsByKey(allWords);
  const primaryPool = filterWordsByParts(uniqueAll, selectedParts);
  const distractors = collectDistractors(target, primaryPool, uniqueAll, direction, rng);
  if (distractors.length < 3) return null;

  const prompt = direction === 'en-vi' ? target.word : target.meaning;
  const correctAnswer = direction === 'en-vi' ? target.meaning : target.word;

  const rawOptions = [
    {
      id: generateId('opt'),
      label: correctAnswer,
      isCorrect: true,
      audioUs: direction === 'vi-en' ? target.audioUs || '' : '',
      audioUk: direction === 'vi-en' ? target.audioUk || '' : '',
    },
    ...distractors.map((item) => ({
      id: generateId('opt'),
      label: item.label,
      isCorrect: false,
      audioUs: item.audioUs || '',
      audioUk: item.audioUk || '',
    })),
  ];

  return {
    id: generateId('q'),
    wordId: target.id,
    word: target.word,
    meaning: target.meaning,
    partOfSpeech: target.partOfSpeech,
    part: target.part,
    example: target.example,
    phonetic: target.phonetic || '',
    audioUs: target.audioUs || '',
    audioUk: target.audioUk || '',
    questionType: 'choice',
    clozeSentence: '',
    direction,
    prompt,
    correctAnswer,
    options: shuffleArray(rawOptions, rng),
  };
}

function buildClozeQuestion(target) {
  const cloze = buildClozePrompt(target.word, target.example);
  if (!cloze) return null;
  return {
    id: generateId('q'),
    wordId: target.id,
    word: target.word,
    meaning: target.meaning,
    partOfSpeech: target.partOfSpeech,
    part: target.part,
    example: target.example,
    phonetic: target.phonetic || '',
    audioUs: target.audioUs || '',
    audioUk: target.audioUk || '',
    questionType: 'cloze',
    direction: 'cloze',
    clozeSentence: cloze.maskedSentence,
    matchedToken: cloze.matchedToken,
    prompt: cloze.maskedSentence,
    correctAnswer: target.word,
    options: [],
  };
}

function buildDictationQuestion(target) {
  return {
    id: generateId('q'),
    wordId: target.id,
    word: target.word,
    meaning: target.meaning,
    partOfSpeech: target.partOfSpeech,
    part: target.part,
    example: target.example,
    phonetic: target.phonetic || '',
    audioUs: target.audioUs || '',
    audioUk: target.audioUk || '',
    questionType: 'dictation',
    direction: 'dictation',
    clozeSentence: '',
    prompt: '',
    correctAnswer: target.word,
    options: [],
  };
}

function resolveDirection(mode, canUseViEn, rng) {
  if (mode === 'en-vi') return 'en-vi';
  if (mode === 'vi-en') return 'vi-en';
  if (!canUseViEn) return 'en-vi';
  return rng() < 0.5 ? 'en-vi' : 'vi-en';
}

export function generateQuizQuestions(
  allWords,
  mode,
  countOption,
  rng = Math.random,
  selectedParts = [],
  options = {}
) {
  const { dueOnly = false, now = Date.now() } = options || {};
  const uniqueAll = uniqueWordsByKey(allWords);
  const eligibility = getQuizEligibility(uniqueAll, mode, selectedParts, {
    dueOnly,
    now,
  });
  if (!eligibility.eligible) return [];

  let questionPool = filterWordsByParts(uniqueAll, selectedParts);
  if (dueOnly) {
    questionPool = getDueWords(questionPool, now);
  }
  if (mode === 'cloze') {
    questionPool = questionPool.filter(
      (w) => buildClozePrompt(w.word, w.example) !== null
    );
  }

  const desiredCount =
    countOption === 'all' ? questionPool.length : Math.min(countOption, questionPool.length);

  // When practicing the SRS due queue, preserve most-overdue-first ordering
  const chosenWords = dueOnly
    ? questionPool.slice(0, desiredCount)
    : selectWeightedWords(questionPool, desiredCount, rng);

  if (mode === 'cloze') {
    return chosenWords.map(buildClozeQuestion).filter(Boolean);
  }
  if (mode === 'dictation') {
    return chosenWords.map(buildDictationQuestion);
  }

  const canUseViEn = eligibility.uniqueWordCount >= 4;
  const questions = [];

  for (const word of chosenWords) {
    const preferredDirection = resolveDirection(mode, canUseViEn, rng);
    let q = buildQuestion(word, uniqueAll, preferredDirection, rng, selectedParts);
    if (!q && mode === 'mixed') {
      const fallbackDir = preferredDirection === 'en-vi' ? 'vi-en' : 'en-vi';
      q = buildQuestion(word, uniqueAll, fallbackDir, rng, selectedParts);
    }
    if (q) questions.push(q);
  }

  return questions;
}

export function generateRetryQuestions(
  wrongWordIds,
  allWords,
  mode,
  rng = Math.random,
  selectedParts = [],
  options = {}
) {
  void options;
  const uniqueAll = uniqueWordsByKey(allWords);
  const uniqueIds = Array.from(new Set(wrongWordIds));
  const wordMap = new Map(uniqueAll.map((w) => [w.id, w]));
  const targets = uniqueWordsByKey(
    uniqueIds.map((id) => wordMap.get(id)).filter(Boolean)
  );

  if (targets.length === 0) return [];

  const orderedTargets = shuffleArray(targets, rng);
  if (mode === 'cloze') {
    return orderedTargets.map(buildClozeQuestion).filter(Boolean);
  }
  if (mode === 'dictation') {
    return orderedTargets.map(buildDictationQuestion);
  }

  const canUseViEn = countUniqueEnglishWords(uniqueAll) >= 4;
  const questions = [];

  for (const word of orderedTargets) {
    const preferredDirection = resolveDirection(mode, canUseViEn, rng);
    let q = buildQuestion(word, uniqueAll, preferredDirection, rng, selectedParts);
    if (!q && mode === 'mixed') {
      const fallbackDir = preferredDirection === 'en-vi' ? 'vi-en' : 'en-vi';
      q = buildQuestion(word, uniqueAll, fallbackDir, rng, selectedParts);
    }
    if (q) questions.push(q);
  }

  return questions;
}
