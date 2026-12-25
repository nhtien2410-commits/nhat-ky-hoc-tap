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
import { buildCatMessage } from './catPetBus.js';
import {
  buildClozePrompt,
  checkTypedAnswer,
  getQuizEligibility,
  generateQuizQuestions,
  generateRetryQuestions,
} from './vocabQuiz.js';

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

    const okRes = await lookupDictionaryEntry('resilient', {
      fetchImpl: async (url) => {
        assert.equal(url, 'https://api.dictionaryapi.dev/api/v2/entries/en/resilient');
        return {
          ok: true,
          status: 200,
          json: async () => sample,
        };
      },
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.phonetic, '/rɪˈzɪl.jənt/');
    assert.equal(okRes.audioUs, 'https://cdn/resilient-us.mp3');
    assert.equal(okRes.audioUk, 'https://cdn/resilient-uk.mp3');
    assert.equal(okRes.suggestedPos, 'adjective');
    assert.equal(okRes.suggestedExample, 'The team stayed resilient.');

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

  it('speechService plays audio with clamped playbackRate, falls back to US/UK TTS, and prevents cancellation races', async () => {
    const origAudio = globalThis.Audio;
    const origSynth = globalThis.speechSynthesis;
    const origUtterance = globalThis.SpeechSynthesisUtterance;

    try {
      const createdAudios = [];
      const spokenUtterances = [];
      let cancelCount = 0;

      const usVoice = { name: 'US Voice', lang: 'en-US' };
      const ukVoice = { name: 'UK Voice', lang: 'en-GB' };

      class MockUtterance {
        constructor(text) {
          this.text = text;
          this.lang = '';
          this.rate = 1;
          this.voice = null;
        }
      }

      globalThis.SpeechSynthesisUtterance = MockUtterance;
      globalThis.speechSynthesis = {
        getVoices: () => [usVoice, ukVoice],
        speak: (u) => spokenUtterances.push(u),
        cancel: () => {
          cancelCount += 1;
        },
      };

      // 1. Audio playback + playbackRate clamping (0.1 -> 0.5, 5 -> 2, 0.85 -> 0.85)
      class SuccessAudio {
        constructor(url) {
          this.url = url;
          this.playbackRate = 1;
          this.paused = false;
          this.currentTime = 1;
          createdAudios.push(this);
        }
        addEventListener() {}
        pause() {
          this.paused = true;
        }
        async play() {}
      }

      globalThis.Audio = SuccessAudio;
      assert.equal(
        await speakWord('invoice', { accent: 'us', audioUrl: 'https://cdn/invoice-us.mp3', rate: 0.1 }),
        'audio'
      );
      assert.equal(createdAudios[0].playbackRate, 0.5);

      assert.equal(
        await speakWord('invoice', { accent: 'us', audioUrl: 'https://cdn/invoice-us.mp3', rate: 5 }),
        'audio'
      );
      assert.equal(createdAudios[1].playbackRate, 2);

      assert.equal(
        await speakWord('invoice', { accent: 'us', audioUrl: 'https://cdn/invoice-us.mp3', rate: 0.85 }),
        'audio'
      );
      assert.equal(createdAudios[2].playbackRate, 0.85);
      assert.equal(spokenUtterances.length, 0);

      // 2. Empty URL & Audio failure fallback to speechSynthesis with US/UK voice selection
      assert.equal(await speakWord('schedule', { accent: 'uk', audioUrl: '', rate: 0.85 }), 'tts');
      assert.equal(spokenUtterances[0].text, 'schedule');
      assert.equal(spokenUtterances[0].lang, 'en-GB');
      assert.equal(spokenUtterances[0].rate, 0.85);
      assert.equal(spokenUtterances[0].voice, ukVoice);

      class FailingAudio extends SuccessAudio {
        async play() {
          throw new Error('media load failed');
        }
      }
      globalThis.Audio = FailingAudio;
      assert.equal(
        await speakWord('contract', { accent: 'us', audioUrl: 'https://cdn/broken.mp3', rate: 1 }),
        'tts'
      );
      assert.equal(spokenUtterances[1].text, 'contract');
      assert.equal(spokenUtterances[1].lang, 'en-US');
      assert.equal(spokenUtterances[1].voice, usVoice);

      // 3. Race condition: rapid second speakWord cancels pending first Audio without clobbering or TTS leak
      const utterancesBeforeRace = spokenUtterances.length;
      let rejectFirstPlay;
      let firstAudioInstance;
      let secondAudioInstance;
      let callIdx = 0;

      class RaceAudio {
        constructor(url) {
          this.url = url;
          this.playbackRate = 1;
          this.paused = false;
          this.currentTime = 1;
          this.idx = ++callIdx;
          if (this.idx === 1) firstAudioInstance = this;
          if (this.idx === 2) secondAudioInstance = this;
        }
        addEventListener() {}
        pause() {
          this.paused = true;
          if (this.idx === 1 && rejectFirstPlay) {
            rejectFirstPlay(Object.assign(new Error('The play() request was interrupted'), { name: 'AbortError' }));
          }
        }
        play() {
          if (this.idx === 1) {
            return new Promise((_resolve, reject) => {
              rejectFirstPlay = reject;
            });
          }
          return Promise.resolve();
        }
      }

      globalThis.Audio = RaceAudio;
      const firstPromise = speakWord('first', { audioUrl: 'https://cdn/first.mp3' });
      const secondPromise = speakWord('second', { audioUrl: 'https://cdn/second.mp3' });

      const [firstRes, secondRes] = await Promise.all([firstPromise, secondPromise]);
      assert.equal(firstRes, 'unsupported');
      assert.equal(secondRes, 'audio');
      assert.equal(firstAudioInstance.paused, true);
      assert.equal(secondAudioInstance.paused, false);
      assert.equal(spokenUtterances.length, utterancesBeforeRace);

      // Second audio must still be tracked as activeAudio so stopSpeech() pauses it
      stopSpeech();
      assert.equal(secondAudioInstance.paused, true);

      // 4. Race condition: stopSpeech() during pending audio.play() must not fall through to TTS
      callIdx = 0;
      rejectFirstPlay = null;
      const stopRacePromise = speakWord('cancelled', { audioUrl: 'https://cdn/cancelled.mp3' });
      stopSpeech();
      const stopRaceRes = await stopRacePromise;
      assert.equal(stopRaceRes, 'unsupported');
      assert.equal(spokenUtterances.length, utterancesBeforeRace);
      assert.ok(cancelCount >= 4);
    } finally {
      stopSpeech();
      globalThis.Audio = origAudio;
      globalThis.speechSynthesis = origSynth;
      globalThis.SpeechSynthesisUtterance = origUtterance;
    }
  });

  it('builds a Vietnamese cat pet reminder message for due SRS words', () => {
    const msg = buildCatMessage('srs_due', { count: 7 });
    assert.equal(typeof msg, 'string');
    assert.ok(msg.includes('7'), `Expected message to contain "7", got: ${msg}`);
    assert.match(msg, /từ/i);
  });
});

describe('Phase 1: Cloze, Dictation & SRS Due Quiz engine', () => {
  it('masks target words including inflections and regex-special characters safely', () => {
    const inflected = buildClozePrompt('negotiate', 'They are negotiating the new contract.');
    assert.ok(inflected);
    assert.equal(inflected.maskedSentence, 'They are _____ the new contract.');

    const hyphenated = buildClozePrompt('non-refundable', 'This ticket is Non-Refundable.');
    assert.ok(hyphenated);
    assert.equal(hyphenated.maskedSentence, 'This ticket is _____.');

    const regexSpecial = buildClozePrompt('e.g.', 'Use connectors, e.g. however.');
    assert.ok(regexSpecial);
    assert.equal(regexSpecial.maskedSentence, 'Use connectors, _____ however.');

    assert.equal(buildClozePrompt('invoice', ''), null);
    assert.equal(buildClozePrompt('invoice', 'No target term inside.'), null);
  });

  it('normalizes case, extra whitespace, and smart apostrophes in typed answers', () => {
    assert.equal(checkTypedAnswer('  Take  Into Account ', 'take into account').isCorrect, true);
    assert.equal(checkTypedAnswer("don’t", "don't").isCorrect, true);
    assert.equal(checkTypedAnswer('negociate', 'negotiate').isCorrect, false);
  });

  it('generates cloze, dictation, and dueOnly SRS questions with retry support', () => {
    const now = 20_000_000;
    const words = [
      { id: '1', word: 'invoice', partOfSpeech: 'noun', part: 'part5', meaning: 'hóa đơn', example: 'Please check the invoice.', srsLevel: 1, nextReviewAt: now - 5000, createdAt: 1 },
      { id: '2', word: 'budget', partOfSpeech: 'noun', part: 'part5', meaning: 'ngân sách', example: '', srsLevel: 3, nextReviewAt: now + 9999999, createdAt: 2 },
    ];
    const clozeElig = getQuizEligibility(words, 'cloze', []);
    assert.equal(clozeElig.eligible, true);
    assert.equal(clozeElig.selectedPoolCount, 1);

    const clozeQs = generateQuizQuestions(words, 'cloze', 5, () => 0.2, []);
    assert.equal(clozeQs.length, 1);
    assert.equal(clozeQs[0].questionType, 'cloze');
    assert.equal(clozeQs[0].clozeSentence, 'Please check the _____.');

    const dictDue = generateQuizQuestions(words, 'dictation', 5, () => 0.2, [], { dueOnly: true, now });
    assert.equal(dictDue.length, 1);
    assert.equal(dictDue[0].wordId, '1');
    assert.equal(dictDue[0].questionType, 'dictation');

    const retry = generateRetryQuestions(['1'], words, 'dictation', () => 0.2, []);
    assert.equal(retry.length, 1);
    assert.equal(retry[0].questionType, 'dictation');
  });

  it('attaches per-option audioUs/audioUk on vi-en choices so clicked wrong words pronounce accurately', () => {
    const words = [
      { id: '1', word: 'negotiate', partOfSpeech: 'verb', part: 'part6', meaning: 'đàm phán', example: '', audioUs: 'https://cdn/negotiate-us.mp3', audioUk: 'https://cdn/negotiate-uk.mp3', createdAt: 1 },
      { id: '2', word: 'implement', partOfSpeech: 'verb', part: 'part6', meaning: 'triển khai', example: '', audioUs: 'https://cdn/implement-us.mp3', audioUk: 'https://cdn/implement-uk.mp3', createdAt: 2 },
      { id: '3', word: 'postpone', partOfSpeech: 'verb', part: 'part6', meaning: 'trì hoãn', example: '', audioUs: 'https://cdn/postpone-us.mp3', audioUk: '', createdAt: 3 },
      { id: '4', word: 'reimburse', partOfSpeech: 'verb', part: 'part6', meaning: 'hoàn tiền', example: '', audioUs: '', audioUk: 'https://cdn/reimburse-uk.mp3', createdAt: 4 },
    ];
    const qs = generateQuizQuestions(words, 'vi-en', 1, () => 0.1, []);
    assert.equal(qs.length, 1);
    assert.equal(qs[0].options.length, 4);
    const byLabel = new Map(qs[0].options.map((o) => [o.label, o]));
    assert.equal(byLabel.get('negotiate').audioUs, 'https://cdn/negotiate-us.mp3');
    assert.equal(byLabel.get('implement').audioUs, 'https://cdn/implement-us.mp3');
    assert.equal(byLabel.get('implement').audioUk, 'https://cdn/implement-uk.mp3');
    assert.equal(byLabel.get('postpone').audioUk, '');
    assert.equal(byLabel.get('reimburse').audioUs, '');
  });
});
