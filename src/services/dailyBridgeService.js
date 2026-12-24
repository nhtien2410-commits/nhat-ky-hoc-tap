/**
 * Daily 3-Tab Automation Bridge Service
 * Tracks daily vocabulary & English Pomodoro activity and determines when
 * the Diary "Học Tiếng Anh" habit should be auto-checked (respecting Undo).
 */

export const DAILY_BRIDGE_STORAGE_KEY = 'study_tracker_daily_bridge_v1';
export const DAILY_ENGLISH_WORD_THRESHOLD = 5;
const MAX_RETAINED_DAYS = 14;

const EMPTY_ACTIVITY = Object.freeze({
  wordsAdded: 0,
  quizzesCompleted: 0,
  pomodoroEnglishDone: false,
  autoCheckedDismissed: false,
});

function getSafeStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return storage;
  }
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function normalizeActivity(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_ACTIVITY };
  }
  const wordsAdded = Number(raw.wordsAdded);
  const quizzesCompleted = Number(raw.quizzesCompleted);
  return {
    wordsAdded: Number.isFinite(wordsAdded) && wordsAdded > 0 ? Math.floor(wordsAdded) : 0,
    quizzesCompleted:
      Number.isFinite(quizzesCompleted) && quizzesCompleted > 0
        ? Math.floor(quizzesCompleted)
        : 0,
    pomodoroEnglishDone: Boolean(raw.pomodoroEnglishDone),
    autoCheckedDismissed: Boolean(raw.autoCheckedDismissed),
  };
}

function loadHistory(storage) {
  const store = getSafeStorage(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(DAILY_BRIDGE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const normalized = {};
    for (const [dateKey, entry] of Object.entries(parsed)) {
      if (dateKey && typeof dateKey === 'string') {
        normalized[dateKey] = normalizeActivity(entry);
      }
    }
    return normalized;
  } catch {
    return {};
  }
}

function pruneHistory(history, maxDays = MAX_RETAINED_DAYS) {
  const keys = Object.keys(history)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .slice(0, maxDays);

  const pruned = {};
  for (const key of keys) {
    pruned[key] = history[key];
  }
  return pruned;
}

function saveHistory(history, storage) {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(DAILY_BRIDGE_STORAGE_KEY, JSON.stringify(pruneHistory(history)));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function getDailyVocabActivity(dateKey, storage) {
  if (!dateKey || typeof dateKey !== 'string') return { ...EMPTY_ACTIVITY };
  const history = loadHistory(storage);
  return normalizeActivity(history[dateKey]);
}

export function recordDailyVocabActivity(dateKey, eventType, storage) {
  if (!dateKey || typeof dateKey !== 'string') return { ...EMPTY_ACTIVITY };
  const history = loadHistory(storage);
  const current = normalizeActivity(history[dateKey]);

  let next = current;
  if (eventType === 'word_added') {
    next = { ...current, wordsAdded: current.wordsAdded + 1 };
  } else if (eventType === 'quiz_completed') {
    next = { ...current, quizzesCompleted: current.quizzesCompleted + 1 };
  } else if (eventType === 'pomodoro_english') {
    next = { ...current, pomodoroEnglishDone: true };
  } else {
    return current;
  }

  history[dateKey] = next;
  saveHistory(history, storage);
  return next;
}

export function markAutoCheckDismissed(dateKey, storage) {
  if (!dateKey || typeof dateKey !== 'string') return;
  const history = loadHistory(storage);
  const current = normalizeActivity(history[dateKey]);
  history[dateKey] = { ...current, autoCheckedDismissed: true };
  saveHistory(history, storage);
}

export function shouldAutoCheckEnglishHabit(dayRecord, activity) {
  if (dayRecord?.english) return false;
  if (!activity || activity.autoCheckedDismissed) return false;
  return Boolean(
    activity.wordsAdded >= DAILY_ENGLISH_WORD_THRESHOLD ||
      activity.quizzesCompleted >= 1 ||
      activity.pomodoroEnglishDone
  );
}
