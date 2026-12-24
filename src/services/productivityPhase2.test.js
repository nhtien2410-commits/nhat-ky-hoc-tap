import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  POMODORO_PRESETS,
  POMODORO_STORAGE_KEY,
  formatCountdown,
  computeRemainingSeconds,
  loadPomodoroHistory,
  recordPomodoroSession,
} from './pomodoroService.js';
import {
  buildCatMessage,
  emitCatPet,
  subscribeCatPet,
} from './catPetBus.js';
import {
  DAILY_BRIDGE_STORAGE_KEY,
  DAILY_ENGLISH_WORD_THRESHOLD,
  getDailyVocabActivity,
  recordDailyVocabActivity,
  markAutoCheckDismissed,
  shouldAutoCheckEnglishHabit,
} from './dailyBridgeService.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe('Phase 2: Pomodoro service', () => {
  it('defines the 3 study presets and formats countdown safely', () => {
    assert.equal(POMODORO_PRESETS.length, 3);
    assert.deepEqual(
      POMODORO_PRESETS.map((p) => [p.id, p.workMin, p.breakMin]),
      [
        ['classic', 25, 5],
        ['deep', 50, 10],
        ['sprint', 15, 3],
      ]
    );
    assert.equal(formatCountdown(1500), '25:00');
    assert.equal(formatCountdown(65), '01:05');
    assert.equal(formatCountdown(0), '00:00');
    assert.equal(formatCountdown(-5), '00:00');
    assert.equal(formatCountdown(Number.NaN), '00:00');
    assert.equal(formatCountdown(59.9), '00:59');
    assert.equal(formatCountdown(3605), '60:05');
  });

  it('computes drift-free remaining seconds from an end timestamp', () => {
    const now = 1_700_000_000_000;
    assert.equal(computeRemainingSeconds(now + 1500 * 1000, now), 1500);
    assert.equal(computeRemainingSeconds(now + 2300, now), 3);
    assert.equal(computeRemainingSeconds(now + 1, now), 1);
    assert.equal(computeRemainingSeconds(now, now), 0);
    assert.equal(computeRemainingSeconds(now - 5000, now), 0);
    assert.equal(computeRemainingSeconds(null, now), 0);
  });

  it('accumulates daily focus sessions and handles corrupt or invalid storage safely', () => {
    const store = createMemoryStorage();
    assert.deepEqual(loadPomodoroHistory(store), {});

    const s1 = recordPomodoroSession('2026-12-24', 25, 'Ôn TOEIC Part 5', store);
    assert.equal(s1.minutes, 25);
    assert.equal(s1.sessions, 1);
    assert.equal(s1.lastTarget, 'Ôn TOEIC Part 5');

    const s2 = recordPomodoroSession('2026-12-24', 15, 'Làm báo cáo nhóm', store);
    assert.equal(s2.minutes, 40);
    assert.equal(s2.sessions, 2);
    assert.equal(loadPomodoroHistory(store)['2026-12-24'].lastTarget, 'Làm báo cáo nhóm');

    const sOther = recordPomodoroSession('2026-12-25', 50, 'Đọc sách', store);
    assert.equal(sOther.minutes, 50);
    assert.equal(loadPomodoroHistory(store)['2026-12-24'].minutes, 40);

    // Non-positive minutes do not inflate session count
    const unchanged = recordPomodoroSession('2026-12-24', 0, 'Bỏ dở', store);
    assert.equal(unchanged.minutes, 40);
    assert.equal(unchanged.sessions, 2);
    assert.equal(unchanged.lastTarget, 'Làm báo cáo nhóm');

    const corruptStore = createMemoryStorage({ [POMODORO_STORAGE_KEY]: '{broken-json' });
    assert.deepEqual(loadPomodoroHistory(corruptStore), {});
    const recovered = recordPomodoroSession('2026-12-24', 15, 'Học từ vựng', corruptStore);
    assert.equal(recovered.minutes, 15);
    assert.equal(recovered.sessions, 1);
  });

  it('emits Pomodoro cat pet events with focusActive flags and preserves existing events', () => {
    const received = [];
    const unsub = subscribeCatPet((event) => received.push(event));

    try {
      emitCatPet('pomodoro_start', { minutes: 25, targetLabel: 'Ôn TOEIC Part 5' });
      emitCatPet('word_added', { word: 'negotiate' });
      emitCatPet('pomodoro_stop');
      emitCatPet('pomodoro_complete', { minutes: 25, targetLabel: 'Ôn TOEIC Part 5' });
      emitCatPet('srs_due', { count: 4 });
    } finally {
      unsub();
    }

    assert.equal(received.length, 5);
    assert.equal(received[0].type, 'pomodoro_start');
    assert.equal(received[0].focusActive, true);
    assert.equal(received[0].mood, 'focus');
    assert.ok(received[0].message.length > 0);

    // Non-pomodoro events must not clear focusActive state
    assert.equal(received[1].type, 'word_added');
    assert.equal(received[1].focusActive, undefined);
    assert.equal(received[1].mood, 'happy');

    assert.equal(received[2].type, 'pomodoro_stop');
    assert.equal(received[2].focusActive, false);
    assert.ok(received[2].message.length > 0);

    assert.equal(received[3].type, 'pomodoro_complete');
    assert.equal(received[3].focusActive, false);
    assert.equal(received[3].mood, 'happy');
    assert.match(received[3].message, /25/);

    assert.equal(received[4].type, 'srs_due');
    assert.equal(received[4].focusActive, undefined);
    assert.match(received[4].message, /4/);

    assert.match(buildCatMessage('pomodoro_complete', { minutes: 50 }), /50/);
    assert.ok(buildCatMessage('pomodoro_start', { targetLabel: 'Đọc sách' }).length > 0);
    assert.ok(buildCatMessage('pomodoro_stop').length > 0);
    assert.ok(buildCatMessage('quiz_correct').length > 0);
    assert.ok(buildCatMessage('quiz_wrong').length > 0);
    assert.ok(buildCatMessage('day_complete').length > 0);
    assert.ok(buildCatMessage('welcome').length > 0);
  });
});

describe('Phase 2: Daily 3-tab automation bridge', () => {
  it('auto-checks English habit after 5 added words or 1 quiz, and respects undo dismissal', () => {
    const store = createMemoryStorage();
    const emptyDay = { knowledge: false, english: false, reading: false };

    for (let i = 0; i < DAILY_ENGLISH_WORD_THRESHOLD - 1; i += 1) {
      const act = recordDailyVocabActivity('2026-12-24', 'word_added', store);
      assert.equal(shouldAutoCheckEnglishHabit(emptyDay, act), false);
    }

    const fifth = recordDailyVocabActivity('2026-12-24', 'word_added', store);
    assert.equal(fifth.wordsAdded, DAILY_ENGLISH_WORD_THRESHOLD);
    assert.equal(shouldAutoCheckEnglishHabit(emptyDay, fifth), true);
    assert.equal(shouldAutoCheckEnglishHabit({ ...emptyDay, english: true }, fifth), false);

    markAutoCheckDismissed('2026-12-24', store);
    const afterQuiz = recordDailyVocabActivity('2026-12-24', 'quiz_completed', store);
    assert.equal(afterQuiz.quizzesCompleted, 1);
    assert.equal(afterQuiz.autoCheckedDismissed, true);
    assert.equal(shouldAutoCheckEnglishHabit(emptyDay, afterQuiz), false);
  });

  it('triggers auto-check on pomodoro_english or quiz_completed and prunes to 14 days safely', () => {
    const store = createMemoryStorage({ [DAILY_BRIDGE_STORAGE_KEY]: '{invalid-json' });
    const emptyDay = { knowledge: false, english: false, reading: false };

    const fromPomo = recordDailyVocabActivity('2026-12-24', 'pomodoro_english', store);
    assert.equal(fromPomo.pomodoroEnglishDone, true);
    assert.equal(shouldAutoCheckEnglishHabit(emptyDay, fromPomo), true);

    const fromQuiz = recordDailyVocabActivity('2026-12-25', 'quiz_completed', store);
    assert.equal(fromQuiz.quizzesCompleted, 1);
    assert.equal(shouldAutoCheckEnglishHabit(emptyDay, fromQuiz), true);

    // Unknown event type does not trigger auto-check
    const ignored = recordDailyVocabActivity('2026-12-26', 'unknown_event', store);
    assert.equal(shouldAutoCheckEnglishHabit(emptyDay, ignored), false);

    // Keep at most 14 most recent days
    for (let d = 1; d <= 20; d += 1) {
      const key = `2026-12-${String(d).padStart(2, '0')}`;
      recordDailyVocabActivity(key, 'word_added', store);
    }
    const saved = JSON.parse(store.getItem(DAILY_BRIDGE_STORAGE_KEY));
    assert.equal(Object.keys(saved).length, 14);
    assert.equal(saved['2026-12-01'], undefined);
    assert.equal(saved['2026-12-26'], undefined);
    assert.equal(getDailyVocabActivity('2026-12-26', store).wordsAdded, 0);
    assert.equal(saved['2026-12-24'].pomodoroEnglishDone, true);
    assert.equal(saved['2026-12-25'].quizzesCompleted, 1);
    assert.equal(getDailyVocabActivity('2026-12-20', store).wordsAdded, 1);
  });
});

describe('Phase 2: PWA manifest and Service Worker safety', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const publicDir = path.resolve(__dirname, '../../public');

  it('provides a valid Vietnamese standalone manifest with existing icon files', () => {
    const manifestPath = path.join(publicDir, 'manifest.webmanifest');
    assert.equal(fs.existsSync(manifestPath), true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.name, 'Nhật Ký Học Tập & Sổ Từ Vựng');
    assert.equal(manifest.short_name, 'Nhật Ký Học');
    assert.equal(manifest.lang, 'vi');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

    for (const icon of manifest.icons) {
      const relPath = String(icon.src || '').replace(/^\/+/, '');
      assert.ok(relPath.length > 0);
      assert.equal(fs.existsSync(path.join(publicDir, relPath)), true, `Missing icon file: ${relPath}`);
    }
  });

  it('enforces same-origin GET-only and network-first HTML guards in public/sw.js', () => {
    const swPath = path.join(publicDir, 'sw.js');
    assert.equal(fs.existsSync(swPath), true);

    const swSource = fs.readFileSync(swPath, 'utf8');
    assert.match(swSource, /request\.method\s*!==\s*'GET'/);
    assert.match(swSource, /url\.origin\s*!==\s*self\.location\.origin/);
    assert.match(swSource, /request\.mode\s*===\s*'navigate'/);
    assert.match(swSource, /res\.ok\s*&&\s*res\.type\s*===\s*'basic'/);
  });
});
