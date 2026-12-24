import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SRS_INTERVAL_DAYS,
  DAY_MS,
  computeNextSrs,
  isWordDueForReview,
  getDueWords,
  getSrsBadgeMeta,
} from './vocabSrs.js';
import {
  parseDictionaryResponse,
  lookupDictionaryEntry,
} from './dictionaryService.js';
import { speakWord, stopSpeech } from './speechService.js';
import { sanitizeWord, mergeCloudVocabData } from './vocabStorage.js';
import { deduplicateWords } from './vocabUtils.js';

describe('Phase 1: SRS, Dictionary, Speech & Schema compatibility', () => {
  it('advances SRS level on correct answer up to 5 and resets to 1 on wrong answer', () => {
    const t0 = 1_700_000_000_000;
    const step1 = computeNextSrs({ srsLevel: 0 }, true, t0);
    assert.equal(step1.srsLevel, 1);
    assert.equal(step1.nextReviewAt, t0 + 1 * DAY_MS);
    assert.equal(step1.lastReviewedAt, t0);

    const step5 = computeNextSrs({ srsLevel: 4 }, true, t0);
    assert.equal(step5.srsLevel, 5);
    assert.equal(step5.nextReviewAt, t0 + 30 * DAY_MS);
    assert.equal(step5.lastReviewedAt, t0);

    const capped = computeNextSrs({ srsLevel: 5 }, true, t0);
    assert.equal(capped.srsLevel, 5);
    assert.equal(capped.nextReviewAt, t0 + 30 * DAY_MS);

    const dropped = computeNextSrs({ srsLevel: 4 }, false, t0);
    assert.equal(dropped.srsLevel, 1);
    assert.equal(dropped.nextReviewAt, t0 + 1 * DAY_MS);
    assert.equal(dropped.lastReviewedAt, t0);

    assert.deepEqual(SRS_INTERVAL_DAYS, [0, 1, 3, 7, 14, 30]);
    assert.equal(getSrsBadgeMeta(0).label, 'Mới');
    assert.equal(getSrsBadgeMeta(3).label, 'Cấp 3');
    assert.equal(getSrsBadgeMeta(5).label, 'Thành thạo');
  });

  it('identifies due words sorted by most overdue first and excludes future-scheduled words', () => {
    const now = 10_000_000;
    const words = [
      { id: 'future', srsLevel: 2, nextReviewAt: now + DAY_MS, createdAt: 100 },
      { id: 'overdue_old', srsLevel: 2, nextReviewAt: now - 3 * DAY_MS, createdAt: 200 },
      { id: 'overdue_recent', srsLevel: 1, nextReviewAt: now - 1000, createdAt: 300 },
      { id: 'brand_new_newer', srsLevel: 0, nextReviewAt: null, createdAt: 500 },
      { id: 'brand_new', srsLevel: 0, nextReviewAt: null, createdAt: 400 },
    ];
    assert.equal(isWordDueForReview(words[0], now), false);
    assert.equal(isWordDueForReview(words[1], now), true);
    assert.equal(isWordDueForReview(words[4], now), true);
    assert.deepEqual(
      getDueWords(words, now).map((w) => w.id),
      ['overdue_old', 'overdue_recent', 'brand_new', 'brand_new_newer']
    );
  });

  it('normalizes legacy words without undefined fields (Firebase RTDB safe) and preserves IPA/SRS on merge', () => {
    const legacy = sanitizeWord({ word: 'invoice', partOfSpeech: 'noun', meaning: 'hóa đơn' }, 5000);
    assert.ok(legacy);
    for (const [k, v] of Object.entries(legacy.word)) {
      assert.notEqual(v, undefined, `Field ${k} must never be undefined`);
    }
    assert.equal(legacy.word.phonetic, '');
    assert.equal(legacy.word.audioUs, '');
    assert.equal(legacy.word.audioUk, '');
    assert.equal(legacy.word.srsLevel, 0);
    assert.equal(legacy.word.nextReviewAt, null);
    assert.equal(legacy.word.lastReviewedAt, null);

    // Clamps out-of-range srsLevel and rejects invalid timestamps
    const clamped = sanitizeWord({
      word: 'budget',
      partOfSpeech: 'noun',
      meaning: 'ngân sách',
      srsLevel: 99,
      nextReviewAt: -5,
      lastReviewedAt: 'bad',
    }, 5000);
    assert.equal(clamped.word.srsLevel, 5);
    assert.equal(clamped.word.nextReviewAt, null);
    assert.equal(clamped.word.lastReviewedAt, null);

    // mergeCloudVocabData keeps higher srsLevel, its nextReviewAt, latest lastReviewedAt, and non-empty media
    const merged = mergeCloudVocabData(
      [{
        ...legacy.word,
        id: 'l1',
        phonetic: '/ˈɪn.vɔɪs/',
        srsLevel: 3,
        nextReviewAt: 99999,
        lastReviewedAt: 40000,
        updatedAt: 100,
      }],
      [],
      [{
        ...legacy.word,
        id: 'r1',
        audioUs: 'https://a/us.mp3',
        srsLevel: 1,
        nextReviewAt: 150000,
        lastReviewedAt: 60000,
        updatedAt: 200,
      }],
      []
    );
    assert.equal(merged.words[0].phonetic, '/ˈɪn.vɔɪs/');
    assert.equal(merged.words[0].audioUs, 'https://a/us.mp3');
    assert.equal(merged.words[0].srsLevel, 3);
    assert.equal(merged.words[0].nextReviewAt, 99999);
    assert.equal(merged.words[0].lastReviewedAt, 60000);
    for (const [k, v] of Object.entries(merged.words[0])) {
      assert.notEqual(v, undefined, `Merged field ${k} must never be undefined`);
    }

    // deduplicateWords preserves non-empty media, max srsLevel, corresponding nextReviewAt & latest lastReviewedAt
    const deduped = deduplicateWords([
      {
        ...legacy.word,
        id: 'a',
        createdAt: 100,
        phonetic: '',
        audioUk: 'https://a/uk.mp3',
        srsLevel: 1,
        nextReviewAt: 50000,
        lastReviewedAt: 20000,
      },
      {
        ...legacy.word,
        id: 'b',
        createdAt: 200,
        phonetic: '/ˈɪn.vɔɪs/',
        srsLevel: 3,
        nextReviewAt: 90000,
        lastReviewedAt: 15000,
      },
    ]);
    assert.equal(deduped.words[0].phonetic, '/ˈɪn.vɔɪs/');
    assert.equal(deduped.words[0].audioUk, 'https://a/uk.mp3');
    assert.equal(deduped.words[0].srsLevel, 3);
    assert.equal(deduped.words[0].nextReviewAt, 90000);
    assert.equal(deduped.words[0].lastReviewedAt, 20000);
    for (const [k, v] of Object.entries(deduped.words[0])) {
      assert.notEqual(v, undefined, `Deduped field ${k} must never be undefined`);
    }
  });

  it('parses Free Dictionary API payload and handles empty/404/network/timeout gracefully', async () => {
    const sample = [
      {
        phonetics: [
          { text: '/rɪˈzɪl.jənt/', audio: 'https://cdn/resilient-uk.mp3' },
          { text: '/rɪˈzɪl.jənt/', audio: 'https://cdn/resilient-us.mp3' },
        ],
        meanings: [
          {
            partOfSpeech: 'adjective',
            definitions: [{ definition: 'able to recover', example: 'The team stayed resilient.' }],
          },
        ],
      },
    ];
    const parsed = parseDictionaryResponse(sample);
    assert.equal(parsed.phonetic, '/rɪˈzɪl.jənt/');
    assert.equal(parsed.audioUs, 'https://cdn/resilient-us.mp3');
    assert.equal(parsed.audioUk, 'https://cdn/resilient-uk.mp3');
    assert.equal(parsed.suggestedPos, 'adjective');
    assert.equal(parsed.suggestedExample, 'The team stayed resilient.');

    const empty = await lookupDictionaryEntry('   ');
    assert.equal(empty.ok, false);
    assert.equal(empty.reason, 'empty');

    const notFound = await lookupDictionaryEntry('notarealwordxyz', {
      fetchImpl: async () => ({ ok: false, status: 404 }),
    });
    assert.equal(notFound.ok, false);
    assert.equal(notFound.reason, 'not_found');

    const netErr = await lookupDictionaryEntry('negotiate', {
      fetchImpl: async () => {
        throw new Error('offline');
      },
    });
    assert.equal(netErr.ok, false);
    assert.equal(netErr.reason, 'network');

    const timedOut = await lookupDictionaryEntry('negotiate', {
      timeoutMs: 10,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    });
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.reason, 'network');
  });

  it('speechService returns unsupported safely when browser audio/TTS are unavailable', async () => {
    stopSpeech();
    const res = await speakWord('invoice', { accent: 'us', audioUrl: '' });
    assert.equal(res, 'unsupported');
  });
});
