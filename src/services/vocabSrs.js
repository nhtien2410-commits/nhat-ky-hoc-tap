export const SRS_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
export const DAY_MS = 86_400_000;

const SRS_BADGE_META = [
  { level: 0, label: 'Mới', colorClass: 'srs-lv-0' },
  { level: 1, label: 'Cấp 1', colorClass: 'srs-lv-1' },
  { level: 2, label: 'Cấp 2', colorClass: 'srs-lv-2' },
  { level: 3, label: 'Cấp 3', colorClass: 'srs-lv-3' },
  { level: 4, label: 'Cấp 4', colorClass: 'srs-lv-4' },
  { level: 5, label: 'Thành thạo', colorClass: 'srs-lv-5' },
];

function clampSrsLevel(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.min(5, Math.floor(value));
  }
  return 0;
}

function hasValidSchedule(word) {
  return (
    clampSrsLevel(word?.srsLevel) > 0 &&
    typeof word?.nextReviewAt === 'number' &&
    Number.isFinite(word.nextReviewAt)
  );
}

/**
 * Computes the next SRS level and review timestamps after an answer.
 * Correct answers advance 1 level (max 5); wrong answers reset to level 1 (1 day).
 */
export function computeNextSrs(word, isCorrect, now = Date.now()) {
  const current = clampSrsLevel(word?.srsLevel);
  const srsLevel = isCorrect ? Math.min(5, current + 1) : 1;
  const days = SRS_INTERVAL_DAYS[srsLevel];
  return {
    srsLevel,
    nextReviewAt: now + days * DAY_MS,
    lastReviewedAt: now,
  };
}

export function isWordDueForReview(word, now = Date.now()) {
  if (!word) return false;
  const level = clampSrsLevel(word.srsLevel);
  if (level === 0 || !hasValidSchedule(word)) {
    return true;
  }
  return word.nextReviewAt <= now;
}

/**
 * Returns words due for review, ordered by most overdue first,
 * followed by unreviewed/new words ordered oldest-created first.
 */
export function getDueWords(words, now = Date.now()) {
  if (!Array.isArray(words)) return [];
  return words
    .filter((word) => isWordDueForReview(word, now))
    .sort((a, b) => {
      const aScheduled = hasValidSchedule(a);
      const bScheduled = hasValidSchedule(b);
      if (aScheduled && bScheduled) {
        return a.nextReviewAt - b.nextReviewAt;
      }
      if (aScheduled !== bScheduled) {
        return aScheduled ? -1 : 1;
      }
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
}

export function getSrsBadgeMeta(srsLevel) {
  const level = clampSrsLevel(srsLevel);
  return SRS_BADGE_META[level];
}
