import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  deduplicateWords,
  filterWords,
  findDuplicateWord,
  findWordsBySpelling,
  normalizeText,
} from './vocabUtils.js';
import {
  buildQuestion,
  generateQuizQuestions,
  generateRetryQuestions,
  getQuizEligibility,
  getWordWeight,
  selectWeightedWords,
} from './vocabQuiz.js';
import {
  createVocabBackupPayload,
  mergeCloudVocabData,
  mergeVocabBackupData,
  parseVocabBackupJson,
} from './vocabStorage.js';

function makeWord(id, word, partOfSpeech, meaning, extra = {}) {
  return {
    id,
    word,
    partOfSpeech,
    part: extra.part || 'part1',
    meaning,
    example: extra.example ?? `Example with ${word}`,
    correctCount: extra.correctCount ?? 0,
    wrongCount: extra.wrongCount ?? 0,
    createdAt: extra.createdAt ?? 1000,
    updatedAt: extra.updatedAt ?? extra.createdAt ?? 1000,
  };
}

function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('integrated vocab utilities, quiz engine & cloud sync', () => {
  it('merges duplicate words keeping earliest entry and summing stats', () => {
    const words = [
      makeWord('late', '  DELIVER ', 'verb', 'phân phối', {
        part: 'part5',
        correctCount: 2,
        wrongCount: 1,
        createdAt: 2000,
      }),
      makeWord('early', 'deliver', 'verb', 'giao hàng', {
        part: 'part5',
        correctCount: 1,
        wrongCount: 3,
        createdAt: 1000,
      }),
    ];
    const { words: cleaned, mergedCount } = deduplicateWords(words);
    assert.equal(mergedCount, 1);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].id, 'early');
    assert.equal(cleaned[0].correctCount, 3);
    assert.equal(cleaned[0].wrongCount, 4);
  });

  it('filters by query, part of speech, and TOEIC part', () => {
    const words = [
      makeWord('1', 'podium', 'noun', 'bục phát biểu', { part: 'part1' }),
      makeWord('2', 'negotiate', 'verb', 'đàm phán', { part: 'part3' }),
      makeWord('3', 'compulsory', 'adjective', 'bắt buộc', { part: 'part5' }),
    ];
    assert.deepEqual(
      filterWords(words, '', 'all', 'part3').map((w) => w.id),
      ['2']
    );
    assert.equal(findDuplicateWord(words, '  PODIUM ', 'noun')?.id, '1');
    assert.equal(findDuplicateWord(words, 'podium', 'verb'), undefined);

    // Cross-POS spelling lookup returns existing entries regardless of selected POS
    const withMultiPos = [
      ...words,
      makeWord('4', 'Negotiate', 'noun', 'cuộc đàm phán', { part: 'part6' }),
    ];
    assert.deepEqual(
      findWordsBySpelling(withMultiPos, '  negotiate ').map((w) => w.id),
      ['2', '4']
    );
    assert.deepEqual(
      findWordsBySpelling(withMultiPos, 'negotiate', '2').map((w) => w.id),
      ['4']
    );
  });

  it('keeps quiz distractors inside selected Parts and falls back when <4 candidates', () => {
    const words = [
      makeWord('1', 'desk', 'noun', 'cái bàn', { part: 'part1' }),
      makeWord('2', 'chair', 'noun', 'cái ghế', { part: 'part1' }),
      makeWord('3', 'invoice', 'noun', 'hóa đơn', { part: 'part7' }),
      makeWord('4', 'budget', 'noun', 'ngân sách', { part: 'part7' }),
      makeWord('5', 'contract', 'noun', 'hợp đồng', { part: 'part7' }),
    ];

    const elig = getQuizEligibility(words, 'en-vi', ['part1']);
    assert.equal(elig.eligible, true);
    assert.equal(elig.usesFallbackDistractors, true);

    const qs = generateQuizQuestions(words, 'en-vi', 5, createSeededRng(17), ['part1']);
    assert.equal(qs.length, 2);
    for (const q of qs) {
      assert.equal(q.part, 'part1');
      assert.equal(q.options.length, 4);
      const uniqueLabels = new Set(q.options.map((o) => normalizeText(o.label)));
      assert.equal(uniqueLabels.size, 4);
    }

    const retry = generateRetryQuestions(['1'], words, 'en-vi', createSeededRng(3), ['part1']);
    assert.equal(retry.length, 1);
    assert.equal(retry[0].options.length, 4);
  });

  it('dedupes duplicate input words in quiz pool so weak words depend only on own stats', () => {
    const dupes = Array.from({ length: 6 }, (_, i) =>
      makeWord(`d${i}`, 'Easy', 'adjective', 'dễ', {
        correctCount: 5,
        wrongCount: 0,
        createdAt: 1000 + i,
      })
    );
    const weak = makeWord('w', 'hard', 'adjective', 'khó', {
      correctCount: 0,
      wrongCount: 4,
    });
    const rest = [
      makeWord('a', 'tall', 'adjective', 'cao', { correctCount: 5 }),
      makeWord('b', 'short', 'adjective', 'thấp', { correctCount: 5 }),
      makeWord('c', 'wide', 'adjective', 'rộng', { correctCount: 5 }),
    ];
    const pool = [...dupes, weak, ...rest];
    const allQ = generateQuizQuestions(pool, 'en-vi', 'all', createSeededRng(9));
    assert.equal(allQ.length, 5);
    assert.equal(
      allQ.filter((q) => normalizeText(q.word) === 'easy').length,
      1
    );
    assert.ok(getWordWeight(weak) > getWordWeight(dupes[0]) * 10);

    const rng = createSeededRng(42);
    let weakHits = 0;
    let easyHits = 0;
    for (let i = 0; i < 150; i += 1) {
      const picked = selectWeightedWords(pool, 2, rng);
      if (picked.some((w) => w.id === 'w')) weakHits += 1;
      if (picked.some((w) => normalizeText(w.word) === 'easy')) easyHits += 1;
    }
    assert.ok(weakHits > easyHits * 2);

    const singleQ = buildQuestion(weak, pool, 'vi-en', createSeededRng(7));
    assert.ok(singleQ);
    assert.equal(singleQ.options.length, 4);
  });

  it('migrates legacy & unassigned words to part5 on backup parse and merges cloud data safely', () => {
    const legacyJson = JSON.stringify({
      version: 1,
      words: [
        { word: 'efficient', partOfSpeech: 'adjective', meaning: 'hiệu quả' },
        { word: 'old', partOfSpeech: 'noun', part: 'unassigned', meaning: 'cũ' },
        { word: ' EFFICIENT ', partOfSpeech: 'adjective', meaning: 'trùng' },
      ],
      notes: [{ id: 'n1', title: 'Mẹo', content: 'Ôn tối', pinned: true }],
    });

    const parsed = parseVocabBackupJson(legacyJson);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.words.length, 2);
    assert.equal(parsed.data.words[0].part, 'part5');
    assert.equal(parsed.data.words[1].part, 'part5');
    assert.equal(parsed.skippedDuplicateWords, 1);

    const backup = createVocabBackupPayload(parsed.data.words, parsed.data.notes, 'dark');
    const mergedBackup = mergeVocabBackupData(parsed.data.words, [], backup);
    assert.equal(mergedBackup.addedWords, 0);
    assert.equal(mergedBackup.skippedDuplicateWords, 2);

    const cloudMerged = mergeCloudVocabData(
      [makeWord('w1', 'deliver', 'verb', 'giao hàng', { part: 'part5', correctCount: 2, wrongCount: 1, updatedAt: 100 })],
      [],
      [makeWord('w2', 'deliver', 'verb', 'giao tận nơi', { part: 'part3', correctCount: 1, wrongCount: 4, updatedAt: 200 })],
      [{ id: 'n2', title: 'Cloud note', content: 'Sync', pinned: false, createdAt: 100, updatedAt: 200 }]
    );
    assert.equal(cloudMerged.words.length, 1);
    assert.equal(cloudMerged.words[0].meaning, 'giao tận nơi');
    assert.equal(cloudMerged.words[0].correctCount, 2);
    assert.equal(cloudMerged.words[0].wrongCount, 4);
    assert.equal(cloudMerged.notes.length, 1);
  });
});
