/**
 * Pomodoro Focus Timer Service
 * Pure state/time helpers + safe localStorage persistence for daily focus history.
 */

export const POMODORO_STORAGE_KEY = 'study_tracker_pomodoro_v1';
export const POMODORO_SOUND_KEY = 'study_tracker_pomodoro_sound_v1';

export const POMODORO_PRESETS = [
  { id: 'classic', label: '25 / 5 phút', workMin: 25, breakMin: 5 },
  { id: 'deep', label: '50 / 10 phút', workMin: 50, breakMin: 10 },
  { id: 'sprint', label: '15 / 3 phút', workMin: 15, breakMin: 3 },
];

export function formatCountdown(totalSeconds) {
  const num = Number(totalSeconds);
  const safe = Number.isFinite(num) ? Math.max(0, Math.floor(num)) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Compute remaining whole seconds from an absolute endTimestamp (ms).
 * Immune to browser background-tab setInterval throttling.
 */
export function computeRemainingSeconds(endTimestamp, nowMs = Date.now()) {
  if (!Number.isFinite(endTimestamp) || endTimestamp <= 0) return 0;
  const diffMs = endTimestamp - nowMs;
  return diffMs <= 0 ? 0 : Math.ceil(diffMs / 1000);
}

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

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') {
    return { minutes: 0, sessions: 0, lastTarget: '' };
  }
  const minutes = Number(raw.minutes);
  const sessions = Number(raw.sessions);
  return {
    minutes: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0,
    sessions: Number.isFinite(sessions) && sessions > 0 ? Math.floor(sessions) : 0,
    lastTarget: typeof raw.lastTarget === 'string' ? raw.lastTarget.trim() : '',
  };
}

export function loadPomodoroHistory(storage) {
  const store = getSafeStorage(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(POMODORO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const normalized = {};
    for (const [dateKey, entry] of Object.entries(parsed)) {
      normalized[dateKey] = normalizeEntry(entry);
    }
    return normalized;
  } catch {
    return {};
  }
}

export function recordPomodoroSession(dateKey, minutes, targetLabel = '', storage) {
  const history = loadPomodoroHistory(storage);
  const prev = normalizeEntry(history[dateKey]);
  const safeMinutes = Math.round(Number(minutes) || 0);

  if (!dateKey || typeof dateKey !== 'string' || safeMinutes <= 0) {
    return prev;
  }

  const next = {
    minutes: prev.minutes + safeMinutes,
    sessions: prev.sessions + 1,
    lastTarget: String(targetLabel || '').trim() || prev.lastTarget,
  };

  history[dateKey] = next;

  const store = getSafeStorage(storage);
  if (store) {
    try {
      store.setItem(POMODORO_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota or private-browsing errors
    }
  }

  return next;
}

export function loadPomodoroSoundPreference(storage) {
  const store = getSafeStorage(storage);
  if (!store) return false;
  try {
    return store.getItem(POMODORO_SOUND_KEY) === 'true';
  } catch {
    return false;
  }
}

export function savePomodoroSoundPreference(enabled, storage) {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(POMODORO_SOUND_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Play a gentle opt-in two-note chime via Web Audio API.
 * Never throws in unsupported environments or autoplay-restricted tabs.
 */
export function playPomodoroChime() {
  try {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25]; // C5 -> E5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.48);
    });

    setTimeout(() => {
      ctx.close?.().catch?.(() => {});
    }, 900);
  } catch {
    // Fail silently if audio is blocked or unavailable
  }
}
