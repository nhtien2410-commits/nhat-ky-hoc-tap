import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
