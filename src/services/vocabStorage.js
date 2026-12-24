import {
  VALID_ASSIGNABLE_TOEIC_PARTS,
  VALID_PARTS_OF_SPEECH,
} from './vocabConstants.js';
import {
  deduplicateWords,
  generateId,
  getWordDedupKey,
  mergeWordMediaAndSrs,
  sanitizeOptionalTimestamp,
  sanitizeSrsLevel,
} from './vocabUtils.js';

export const VOCAB_STORAGE_KEYS = {
  WORDS: 'sotuvung_words',
  NOTES: 'sotuvung_notes',
  FORM_PREFS: 'sotuvung_form_prefs',
};

export const BACKUP_SCHEMA_VERSION = 2;

const DEFAULT_FORM_PREFS = {
  partOfSpeech: 'noun',
  part: 'part1',
};

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeNonNegInt(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.floor(value);
  }
  return 0;
}

function sanitizeTimestamp(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  return fallback;
}

/**
 * Normalizes TOEIC part; migrates legacy missing or 'unassigned' values to 'part5'.
 */
export function normalizeToeicPart(raw) {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
    if (VALID_ASSIGNABLE_TOEIC_PARTS.has(cleaned)) {
      return { part: cleaned, migrated: false };
    }
  }
  return { part: 'part5', migrated: true };
}

export function sanitizeWord(raw, now = Date.now()) {
  if (!isRecord(raw)) return null;
  const word = typeof raw.word === 'string' ? raw.word.trim() : '';
  const meaning = typeof raw.meaning === 'string' ? raw.meaning.trim() : '';
  const pos = raw.partOfSpeech;
  if (!word || !meaning || typeof pos !== 'string') return null;
  if (!VALID_PARTS_OF_SPEECH.has(pos)) return null;

  const createdAt = sanitizeTimestamp(raw.createdAt, now);
  const updatedAt = sanitizeTimestamp(raw.updatedAt, createdAt);
  const { part, migrated } = normalizeToeicPart(raw.part);

  return {
    word: {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('word'),
      word,
      partOfSpeech: pos,
      part,
      meaning,
      example: typeof raw.example === 'string' ? raw.example.trim() : '',
      phonetic: typeof raw.phonetic === 'string' ? raw.phonetic.trim() : '',
      audioUs: typeof raw.audioUs === 'string' ? raw.audioUs.trim() : '',
      audioUk: typeof raw.audioUk === 'string' ? raw.audioUk.trim() : '',
      srsLevel: sanitizeSrsLevel(raw.srsLevel),
      nextReviewAt: sanitizeOptionalTimestamp(raw.nextReviewAt),
      lastReviewedAt: sanitizeOptionalTimestamp(raw.lastReviewedAt),
      correctCount: sanitizeNonNegInt(raw.correctCount),
      wrongCount: sanitizeNonNegInt(raw.wrongCount),
      createdAt,
      updatedAt,
    },
    migratedPart: migrated,
  };
}

export function sanitizeNote(raw, now = Date.now()) {
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title : '';
  const content = typeof raw.content === 'string' ? raw.content : '';
  const createdAt = sanitizeTimestamp(raw.createdAt, now);
  const updatedAt = sanitizeTimestamp(raw.updatedAt, createdAt);

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('note'),
    title,
    content,
    pinned: Boolean(raw.pinned),
    createdAt,
    updatedAt,
  };
}

export function sanitizeWordsList(rawArray) {
  if (!Array.isArray(rawArray)) {
    return { words: [], mergedDuplicateCount: 0, migratedPartCount: 0 };
  }
  const now = Date.now();
  const sanitized = [];
  const migratedKeys = new Set();

  for (const item of rawArray) {
    const clean = sanitizeWord(item, now);
    if (!clean) continue;
    sanitized.push(clean.word);
    if (clean.migratedPart) {
      migratedKeys.add(getWordDedupKey(clean.word.word, clean.word.partOfSpeech));
    }
  }

  const { words, mergedCount } = deduplicateWords(sanitized);
  return {
    words,
    mergedDuplicateCount: mergedCount,
    migratedPartCount: migratedKeys.size,
  };
}

export function sanitizeNotesList(rawArray) {
  if (!Array.isArray(rawArray)) return [];
  const now = Date.now();
  return rawArray.map((item) => sanitizeNote(item, now)).filter(Boolean);
}

export function getScopedVocabKeys(uid) {
  if (!uid) {
    return {
      wordsKey: VOCAB_STORAGE_KEYS.WORDS,
      notesKey: VOCAB_STORAGE_KEYS.NOTES,
    };
  }
  return {
    wordsKey: `${VOCAB_STORAGE_KEYS.WORDS}_u_${uid}`,
    notesKey: `${VOCAB_STORAGE_KEYS.NOTES}_u_${uid}`,
  };
}

export function loadWordsWithCleanup(uid = null) {
  try {
    const { wordsKey } = getScopedVocabKeys(uid);
    const raw = localStorage.getItem(wordsKey);
    if (!raw) return { words: [], mergedDuplicateCount: 0, migratedPartCount: 0 };
    const parsed = JSON.parse(raw);
    return sanitizeWordsList(parsed);
  } catch {
    return { words: [], mergedDuplicateCount: 0, migratedPartCount: 0 };
  }
}

export function saveVocabWords(words, uid = null) {
  try {
    const { wordsKey } = getScopedVocabKeys(uid);
    localStorage.setItem(wordsKey, JSON.stringify(words));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function loadVocabNotes(uid = null) {
  try {
    const { notesKey } = getScopedVocabKeys(uid);
    const raw = localStorage.getItem(notesKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeNotesList(parsed);
  } catch {
    return [];
  }
}

export function saveVocabNotes(notes, uid = null) {
  try {
    const { notesKey } = getScopedVocabKeys(uid);
    localStorage.setItem(notesKey, JSON.stringify(notes));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearGuestVocabStorage() {
  try {
    localStorage.removeItem(VOCAB_STORAGE_KEYS.WORDS);
    localStorage.removeItem(VOCAB_STORAGE_KEYS.NOTES);
  } catch {
    // Ignore storage errors
  }
}

export function loadVocabFormPrefs() {
  try {
    const raw = localStorage.getItem(VOCAB_STORAGE_KEYS.FORM_PREFS);
    if (!raw) return { ...DEFAULT_FORM_PREFS };
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...DEFAULT_FORM_PREFS };

    const partOfSpeech =
      typeof parsed.partOfSpeech === 'string' && VALID_PARTS_OF_SPEECH.has(parsed.partOfSpeech)
        ? parsed.partOfSpeech
        : DEFAULT_FORM_PREFS.partOfSpeech;

    const part =
      typeof parsed.part === 'string' && VALID_ASSIGNABLE_TOEIC_PARTS.has(parsed.part)
        ? parsed.part
        : DEFAULT_FORM_PREFS.part;

    return { partOfSpeech, part };
  } catch {
    return { ...DEFAULT_FORM_PREFS };
  }
}

export function saveVocabFormPrefs(prefs) {
  try {
    localStorage.setItem(VOCAB_STORAGE_KEYS.FORM_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function createVocabBackupPayload(words, notes, theme) {
  return {
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    words,
    notes,
    theme,
  };
}

export function parseVocabBackupJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Tệp không đúng định dạng JSON. Vui lòng chọn tệp sao lưu hợp lệ.',
    };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Cấu trúc tệp sao lưu không hợp lệ.' };
  }

  if (!Array.isArray(parsed.words) && !Array.isArray(parsed.notes)) {
    return {
      ok: false,
      error: 'Tệp sao lưu không chứa danh sách từ vựng hoặc ghi chú.',
    };
  }

  const now = Date.now();
  const rawWords = Array.isArray(parsed.words) ? parsed.words : [];
  const rawNotes = Array.isArray(parsed.notes) ? parsed.notes : [];

  const words = [];
  let skippedInvalidWords = 0;
  let skippedDuplicateWords = 0;
  let migratedPartWords = 0;
  const seenWordIds = new Set();
  const seenWordKeys = new Set();

  for (const item of rawWords) {
    const clean = sanitizeWord(item, now);
    if (!clean) {
      skippedInvalidWords += 1;
      continue;
    }
    const dedupKey = getWordDedupKey(clean.word.word, clean.word.partOfSpeech);
    if (seenWordKeys.has(dedupKey)) {
      skippedDuplicateWords += 1;
      continue;
    }
    seenWordKeys.add(dedupKey);
    if (seenWordIds.has(clean.word.id)) {
      clean.word.id = generateId('word');
    }
    seenWordIds.add(clean.word.id);
    if (clean.migratedPart) migratedPartWords += 1;
    words.push(clean.word);
  }

  const notes = [];
  let skippedNotes = 0;
  const seenNoteIds = new Set();
  for (const item of rawNotes) {
    const clean = sanitizeNote(item, now);
    if (!clean) {
      skippedNotes += 1;
      continue;
    }
    if (seenNoteIds.has(clean.id)) {
      clean.id = generateId('note');
    }
    seenNoteIds.add(clean.id);
    notes.push(clean);
  }

  const theme = parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : undefined;

  return {
    ok: true,
    data: {
      version: typeof parsed.version === 'number' ? parsed.version : BACKUP_SCHEMA_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'string'
          ? parsed.exportedAt
          : new Date(now).toISOString(),
      words,
      notes,
      theme,
    },
    skippedInvalidWords,
    skippedDuplicateWords,
    skippedNotes,
    migratedPartWords,
  };
}

export function mergeVocabBackupData(currentWords, currentNotes, incoming) {
  const mergedWords = [...currentWords];
  const existingWordIds = new Set(currentWords.map((w) => w.id));
  const existingWordKeys = new Set(
    currentWords.map((w) => getWordDedupKey(w.word, w.partOfSpeech))
  );

  let addedWords = 0;
  let skippedDuplicateWords = 0;

  for (const word of incoming.words) {
    const key = getWordDedupKey(word.word, word.partOfSpeech);
    if (existingWordKeys.has(key)) {
      skippedDuplicateWords += 1;
      continue;
    }
    const copy = existingWordIds.has(word.id) ? { ...word, id: generateId('word') } : word;
    mergedWords.push(copy);
    existingWordIds.add(copy.id);
    existingWordKeys.add(key);
    addedWords += 1;
  }

  const mergedNotes = [...currentNotes];
  const existingNoteIds = new Set(currentNotes.map((n) => n.id));
  let addedNotes = 0;
  for (const note of incoming.notes) {
    if (existingNoteIds.has(note.id)) continue;
    mergedNotes.push(note);
    existingNoteIds.add(note.id);
    addedNotes += 1;
  }

  return {
    words: mergedWords,
    notes: mergedNotes,
    addedWords,
    skippedDuplicateWords,
    addedNotes,
  };
}

/**
 * Smart cloud merge used on initial login when both local and remote vocab data exist.
 * Deduplicates words by (normalized word + partOfSpeech), keeping the newest edits
 * while preserving the highest practice stats.
 */
export function mergeCloudVocabData(localWords, localNotes, remoteWords, remoteNotes) {
  const cleanRemoteWords = sanitizeWordsList(remoteWords).words;
  const cleanRemoteNotes = sanitizeNotesList(remoteNotes);

  const byKey = new Map();
  for (const w of localWords) {
    byKey.set(getWordDedupKey(w.word, w.partOfSpeech), {
      ...w,
      ...mergeWordMediaAndSrs(w, null),
    });
  }
  for (const rw of cleanRemoteWords) {
    const key = getWordDedupKey(rw.word, rw.partOfSpeech);
    const lw = byKey.get(key);
    if (!lw) {
      byKey.set(key, rw);
    } else {
      const winner = (rw.updatedAt || 0) >= (lw.updatedAt || 0) ? rw : lw;
      const loser = winner === rw ? lw : rw;
      byKey.set(key, {
        ...winner,
        createdAt: Math.min(lw.createdAt || Date.now(), rw.createdAt || Date.now()),
        correctCount: Math.max(lw.correctCount || 0, rw.correctCount || 0),
        wrongCount: Math.max(lw.wrongCount || 0, rw.wrongCount || 0),
        ...mergeWordMediaAndSrs(winner, loser),
      });
    }
  }

  const notesById = new Map();
  for (const n of localNotes) {
    notesById.set(n.id, n);
  }
  for (const rn of cleanRemoteNotes) {
    const ln = notesById.get(rn.id);
    if (!ln || (rn.updatedAt || 0) >= (ln.updatedAt || 0)) {
      notesById.set(rn.id, rn);
    }
  }

  return {
    words: Array.from(byKey.values()).sort((a, b) => b.createdAt - a.createdAt),
    notes: Array.from(notesById.values()).sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

const quickAddSyncQueues = new Map();

function enqueueQuickAddSync(uid, task) {
  const prev = quickAddSyncQueues.get(uid) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  quickAddSyncQueues.set(uid, next);
  next.finally(() => {
    if (quickAddSyncQueues.get(uid) === next) {
      quickAddSyncQueues.delete(uid);
    }
  });
  return next;
}

/**
 * Safely syncs locally quick-added vocabulary to the cloud by serializing writes
 * per user ID, fetching remote words & notes first, and reading the latest local
 * snapshot after the fetch resolves. Never overwrites cloud data when offline or
 * when the remote fetch fails.
 */
export async function syncQuickAddedVocabToCloud(
  uid,
  localWords,
  localNotes,
  {
    fetchRemote,
    saveRemote,
    getLatestLocal,
    onMerged,
    isOnline,
  } = {}
) {
  const safeLocalWords = Array.isArray(localWords) ? localWords : [];
  const safeLocalNotes = Array.isArray(localNotes) ? localNotes : [];

  if (!uid || typeof fetchRemote !== 'function' || typeof saveRemote !== 'function') {
    return {
      synced: false,
      reason: 'unavailable',
      words: safeLocalWords,
      notes: safeLocalNotes,
      merged: false,
    };
  }

  return enqueueQuickAddSync(uid, async () => {
    const online =
      typeof isOnline === 'boolean'
        ? isOnline
        : typeof navigator === 'undefined'
          ? true
          : navigator.onLine;

    if (!online) {
      return {
        synced: false,
        reason: 'offline',
        words: safeLocalWords,
        notes: safeLocalNotes,
        merged: false,
      };
    }

    let remote;
    try {
      remote = await fetchRemote(uid, { throwOnError: true });
    } catch {
      return {
        synced: false,
        reason: 'fetch_error',
        words: safeLocalWords,
        notes: safeLocalNotes,
        merged: false,
      };
    }

    const latest = typeof getLatestLocal === 'function' ? getLatestLocal() : null;
    const currentLocalWords = Array.isArray(latest?.words) ? latest.words : safeLocalWords;
    const currentLocalNotes = Array.isArray(latest?.notes) ? latest.notes : safeLocalNotes;

    const hasRemoteData = Boolean(
      remote &&
        ((Array.isArray(remote.words) && remote.words.length > 0) ||
          (Array.isArray(remote.notes) && remote.notes.length > 0))
    );

    if (hasRemoteData) {
      const merged = mergeCloudVocabData(
        currentLocalWords,
        currentLocalNotes,
        Array.isArray(remote.words) ? remote.words : [],
        Array.isArray(remote.notes) ? remote.notes : []
      );
      const resolved =
        typeof onMerged === 'function' ? onMerged(merged) || merged : merged;

      try {
        await saveRemote(uid, resolved.words, resolved.notes);
      } catch {
        return {
          synced: false,
          reason: 'save_error',
          words: resolved.words,
          notes: resolved.notes,
          merged: true,
        };
      }

      return {
        synced: true,
        reason: 'merged',
        words: resolved.words,
        notes: resolved.notes,
        merged: true,
      };
    }

    try {
      await saveRemote(uid, currentLocalWords, currentLocalNotes);
    } catch {
      return {
        synced: false,
        reason: 'save_error',
        words: currentLocalWords,
        notes: currentLocalNotes,
        merged: false,
      };
    }

    return {
      synced: true,
      reason: 'empty_remote',
      words: currentLocalWords,
      notes: currentLocalNotes,
      merged: false,
    };
  });
}

export function formatVietnameseDateTime(timestamp, now = Date.now()) {
  const diffMs = now - timestamp;
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMs >= 0 && diffMinutes < 1) return 'Vừa xong';
  if (diffMs >= 0 && diffMinutes < 60) return `${diffMinutes} phút trước`;

  const date = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, '0');
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const day = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  return `${time} · ${day}`;
}
