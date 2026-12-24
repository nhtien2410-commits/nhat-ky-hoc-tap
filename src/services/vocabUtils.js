export function normalizeText(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function getWordDedupKey(word, partOfSpeech) {
  return `${normalizeText(word)}::${partOfSpeech}`;
}

export function generateId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function findDuplicateWord(words, word, partOfSpeech, excludeId) {
  const normalizedTarget = normalizeText(word);
  if (!normalizedTarget) return undefined;
  return words.find(
    (item) =>
      item.id !== excludeId &&
      item.partOfSpeech === partOfSpeech &&
      normalizeText(item.word) === normalizedTarget
  );
}

/**
 * Finds ALL existing saved words matching the same trimmed, case-insensitive
 * English spelling across ANY part of speech so the user immediately sees
 * saved meaning(s) without needing to switch the part-of-speech dropdown first.
 */
export function findWordsBySpelling(words, word, excludeId) {
  const normalizedTarget = normalizeText(word);
  if (!normalizedTarget) return [];
  return words.filter(
    (item) => item.id !== excludeId && normalizeText(item.word) === normalizedTarget
  );
}

export function sanitizeSrsLevel(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.min(5, Math.floor(value));
  }
  return 0;
}

export function sanitizeOptionalTimestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  return null;
}

function cleanMediaString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function pickLatestTimestamp(a, b) {
  const ta = sanitizeOptionalTimestamp(a);
  const tb = sanitizeOptionalTimestamp(b);
  if (ta !== null && tb !== null) return Math.max(ta, tb);
  return ta ?? tb;
}

/**
 * Merges IPA/audio and SRS fields from two entries of the same word.
 * Prefers non-empty media from `primary`, keeps the highest `srsLevel`
 * along with its `nextReviewAt` (larger non-null timestamp on tie),
 * and preserves the latest non-null `lastReviewedAt`. Never returns undefined.
 */
export function mergeWordMediaAndSrs(primary, secondary) {
  const pSrs = sanitizeSrsLevel(primary?.srsLevel);
  const sSrs = sanitizeSrsLevel(secondary?.srsLevel);
  const pNext = sanitizeOptionalTimestamp(primary?.nextReviewAt);
  const sNext = sanitizeOptionalTimestamp(secondary?.nextReviewAt);

  let nextReviewAt = pNext;
  if (sSrs > pSrs) {
    nextReviewAt = sNext;
  } else if (sSrs === pSrs) {
    nextReviewAt = pickLatestTimestamp(pNext, sNext);
  }

  return {
    phonetic: cleanMediaString(primary?.phonetic) || cleanMediaString(secondary?.phonetic),
    audioUs: cleanMediaString(primary?.audioUs) || cleanMediaString(secondary?.audioUs),
    audioUk: cleanMediaString(primary?.audioUk) || cleanMediaString(secondary?.audioUk),
    srsLevel: Math.max(pSrs, sSrs),
    nextReviewAt,
    lastReviewedAt: pickLatestTimestamp(primary?.lastReviewedAt, secondary?.lastReviewedAt),
  };
}

/**
 * Merges duplicate words sharing the same (trimmed, case-insensitive word + partOfSpeech).
 * Keeps the earliest entry (lowest createdAt), sums correctCount/wrongCount, fills
 * missing example, unassigned TOEIC part, or IPA/audio from later duplicates, and
 * retains the highest SRS progress without producing undefined fields.
 */
export function deduplicateWords(words) {
  const groups = new Map();
  const groupOrder = [];

  for (const item of words) {
    const key = getWordDedupKey(item.word, item.partOfSpeech);
    const existing = groups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(key, [item]);
      groupOrder.push(key);
    }
  }

  const result = [];
  let mergedCount = 0;

  for (const key of groupOrder) {
    const group = groups.get(key);
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }

    mergedCount += group.length - 1;
    const sortedByCreated = [...group].sort((a, b) => a.createdAt - b.createdAt);
    const earliest = sortedByCreated[0];

    let totalCorrect = 0;
    let totalWrong = 0;
    let latestUpdated = earliest.updatedAt;
    let resolvedExample = earliest.example;
    let resolvedPart = earliest.part;
    let mediaAndSrs = mergeWordMediaAndSrs(earliest, null);

    for (const entry of sortedByCreated) {
      totalCorrect += Math.max(0, entry.correctCount || 0);
      totalWrong += Math.max(0, entry.wrongCount || 0);
      if (entry.updatedAt > latestUpdated) {
        latestUpdated = entry.updatedAt;
      }
      if (!resolvedExample && entry.example) {
        resolvedExample = entry.example;
      }
      if (resolvedPart === 'unassigned' && entry.part && entry.part !== 'unassigned') {
        resolvedPart = entry.part;
      }
      mediaAndSrs = mergeWordMediaAndSrs(mediaAndSrs, entry);
    }

    result.push({
      ...earliest,
      part: resolvedPart,
      example: resolvedExample,
      correctCount: totalCorrect,
      wrongCount: totalWrong,
      updatedAt: latestUpdated,
      ...mediaAndSrs,
    });
  }

  return { words: result, mergedCount };
}

export function filterWords(words, query, posFilter = 'all', partFilter = 'all') {
  const normalizedQuery = normalizeText(query);

  return words
    .filter((item) => {
      if (posFilter !== 'all' && item.partOfSpeech !== posFilter) return false;
      if (partFilter !== 'all' && item.part !== partFilter) return false;
      if (!normalizedQuery) return true;
      return (
        normalizeText(item.word).includes(normalizedQuery) ||
        normalizeText(item.meaning).includes(normalizedQuery) ||
        normalizeText(item.example).includes(normalizedQuery)
      );
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}
