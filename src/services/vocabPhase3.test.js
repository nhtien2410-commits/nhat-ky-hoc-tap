import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBulkVocabInput,
  recomputeBulkDuplicates,
  tokenizePassageWithVocab,
} from './vocabBulk.js';

describe('Phase 3: Bulk vocab import & passage text extractor', () => {
  it('parses hyphen, colon, tab (Excel), and optional example lines while flagging duplicates and malformed lines', () => {
    const existing = [
      { id: '1', word: 'invoice', partOfSpeech: 'noun', part: 'part5', meaning: 'hóa đơn' },
    ];
    const raw = [
      '',
      'invoice - hóa đơn mới',
      'budget\tngân sách\tWe approved the budget.',
      'co-worker : đồng nghiệp - bạn cùng phòng | My co-worker helped me.',
      'onlyonewordwithoutmeaning',
      'budget - trùng ngay trong danh sách dán',
    ].join('\n');

    const res = parseBulkVocabInput(raw, {
      defaultPos: 'noun',
      defaultPart: 'part6',
      existingWords: existing,
    });

    assert.equal(res.invalidLines.length, 1);
    assert.equal(res.invalidLines[0].raw, 'onlyonewordwithoutmeaning');
    assert.equal(res.entries.length, 4);

    assert.equal(res.entries[0].isDuplicate, true);
    assert.equal(res.entries[0].duplicateReason, 'existing');
    assert.equal(res.entries[0].partOfSpeech, 'noun');
    assert.equal(res.entries[0].part, 'part6');

    assert.equal(res.entries[1].word, 'budget');
    assert.equal(res.entries[1].meaning, 'ngân sách');
    assert.equal(res.entries[1].example, 'We approved the budget.');
    assert.equal(res.entries[1].isDuplicate, false);
    assert.equal(res.entries[1].duplicateReason, null);

    assert.equal(res.entries[2].word, 'co-worker');
    assert.equal(res.entries[2].meaning, 'đồng nghiệp - bạn cùng phòng');
    assert.equal(res.entries[2].example, 'My co-worker helped me.');
    assert.equal(res.entries[2].isDuplicate, false);

    assert.equal(res.entries[3].isDuplicate, true);
    assert.equal(res.entries[3].duplicateReason, 'in-batch');
  });

  it('handles CRLF newlines, en-dash, compound hyphens, extra spaces, and case-insensitive duplicates', () => {
    const existing = [
      { id: 'e1', word: 'Non-Refundable', partOfSpeech: 'adjective', part: 'part7', meaning: 'không hoàn tiền' },
      { id: 'e2', word: 'contract', partOfSpeech: 'noun', part: 'part5', meaning: 'hợp đồng' },
    ];
    const raw = [
      '  non-refundable – không được hoàn lại  ',
      'contract - ký kết hợp đồng | We will contract a vendor.',
      'well-known - nổi tiếng | She is a well-known architect.',
      'follow up: theo dõi',
      'schedule\tlịch trình\t',
      '   ',
      'badline -   ',
      ' - thiếu từ tiếng Anh',
      '   | chỉ có ví dụ',
    ].join('\r\n');

    const res = parseBulkVocabInput(raw, {
      defaultPos: 'adjective',
      defaultPart: 'part7',
      existingWords: existing,
    });

    assert.equal(res.entries.length, 5);
    assert.equal(res.invalidLines.length, 3);

    // Case-insensitive match against existing same POS
    assert.equal(res.entries[0].word, 'non-refundable');
    assert.equal(res.entries[0].meaning, 'không được hoàn lại');
    assert.equal(res.entries[0].isDuplicate, true);
    assert.equal(res.entries[0].duplicateReason, 'existing');
    assert.equal(res.entries[0].lineNumber, 1);

    // Same spelling "contract" but defaultPos is adjective (existing is noun) -> NOT duplicate
    assert.equal(res.entries[1].word, 'contract');
    assert.equal(res.entries[1].isDuplicate, false);
    assert.equal(res.entries[1].example, 'We will contract a vendor.');

    // Compound hyphen kept intact
    assert.equal(res.entries[2].word, 'well-known');
    assert.equal(res.entries[2].meaning, 'nổi tiếng');
    assert.equal(res.entries[2].example, 'She is a well-known architect.');

    // Colon without leading space
    assert.equal(res.entries[3].word, 'follow up');
    assert.equal(res.entries[3].meaning, 'theo dõi');
    assert.equal(res.entries[3].example, '');

    // 2-column tab with trailing empty tab column
    assert.equal(res.entries[4].word, 'schedule');
    assert.equal(res.entries[4].meaning, 'lịch trình');
    assert.equal(res.entries[4].example, '');
  });

  it('splits passage into sentences and highlights saved words regardless of case or POS', () => {
    const saved = [
      { id: '1', word: 'contract', partOfSpeech: 'noun', part: 'part7', meaning: 'hợp đồng' },
      { id: '2', word: 'negotiate', partOfSpeech: 'verb', part: 'part3', meaning: 'đàm phán' },
    ];
    const sentences = tokenizePassageWithVocab(
      'Please negotiate the CONTRACT today. Thanks!',
      saved
    );
    assert.equal(sentences.length, 2);
    assert.equal(sentences[0].text, 'Please negotiate the CONTRACT today.');
    assert.equal(sentences[1].text, 'Thanks!');
    const matchedWords = sentences[0].tokens
      .filter((t) => t.matches.length > 0)
      .map((t) => t.normalized);
    assert.deepEqual(matchedWords, ['negotiate', 'contract']);
  });

  it('handles hyphenated words, smart apostrophes, multiple POS matches, and newlines in passages', () => {
    const saved = [
      { id: '1', word: 'co-worker', partOfSpeech: 'noun', part: 'part1', meaning: 'đồng nghiệp' },
      { id: '2', word: 'review', partOfSpeech: 'noun', part: 'part5', meaning: 'bài đánh giá' },
      { id: '3', word: 'review', partOfSpeech: 'verb', part: 'part7', meaning: 'xem xét' },
    ];
    const passage = "Dear Team,\r\nMy co-worker can’t review the draft!\nPlease check it?";
    const sentences = tokenizePassageWithVocab(passage, saved);

    assert.equal(sentences.length, 3);
    assert.equal(sentences[0].text, 'Dear Team,');
    assert.equal(sentences[1].text, 'My co-worker can’t review the draft!');
    assert.equal(sentences[2].text, 'Please check it?');

    const s1Words = sentences[1].tokens.filter((t) => t.isWord);
    const coworker = s1Words.find((t) => t.normalized === 'co-worker');
    assert.ok(coworker);
    assert.equal(coworker.matches.length, 1);

    const cant = s1Words.find((t) => t.text === 'can’t');
    assert.ok(cant);
    assert.equal(cant.matches.length, 0);

    const review = s1Words.find((t) => t.normalized === 'review');
    assert.ok(review);
    assert.equal(review.matches.length, 2);

    // Empty passage returns empty array
    assert.deepEqual(tokenizePassageWithVocab('   \n  ', saved), []);
  });

  it('recomputes duplicates when editing row partOfSpeech or unchecking the first duplicate row', () => {
    const existing = [
      { id: '1', word: 'invoice', partOfSpeech: 'noun', part: 'part5', meaning: 'hóa đơn' },
    ];
    const entries = [
      { lineNumber: 1, word: 'invoice', meaning: 'lập hóa đơn', example: '', partOfSpeech: 'noun', part: 'part5', selected: true },
      { lineNumber: 2, word: 'budget', meaning: 'ngân sách', example: '', partOfSpeech: 'noun', part: 'part5', selected: true },
      { lineNumber: 3, word: 'budget', meaning: 'dự trù kinh phí', example: '', partOfSpeech: 'noun', part: 'part5', selected: true },
    ];

    const initial = recomputeBulkDuplicates(entries, existing);
    assert.equal(initial[0].isDuplicate, true);
    assert.equal(initial[0].duplicateReason, 'existing');
    assert.equal(initial[1].isDuplicate, false);
    assert.equal(initial[2].isDuplicate, true);
    assert.equal(initial[2].duplicateReason, 'in-batch');

    // (a) Changing POS resolves both existing and in-batch collisions
    const posEdited = recomputeBulkDuplicates(
      [
        { ...entries[0], partOfSpeech: 'verb' },
        entries[1],
        { ...entries[2], partOfSpeech: 'verb' },
      ],
      existing
    );
    assert.equal(posEdited[0].isDuplicate, false);
    assert.equal(posEdited[0].duplicateReason, null);
    assert.equal(posEdited[2].isDuplicate, false);
    assert.equal(posEdited[2].duplicateReason, null);

    // (b) Unchecking first duplicate row promotes the second row to non-duplicate
    const firstUnchecked = recomputeBulkDuplicates(
      [
        entries[0],
        { ...entries[1], selected: false },
        entries[2],
      ],
      existing
    );
    assert.equal(firstUnchecked[1].isDuplicate, false);
    assert.equal(firstUnchecked[2].isDuplicate, false);
    assert.equal(firstUnchecked[2].duplicateReason, null);
  });

  it('preserves full sentences containing TOEIC abbreviations, decimals, and emails', () => {
    const saved = [
      { id: '1', word: 'contract', partOfSpeech: 'noun', part: 'part7', meaning: 'hợp đồng' },
      { id: '2', word: 'negotiate', partOfSpeech: 'verb', part: 'part3', meaning: 'đàm phán' },
    ];
    const passage =
      'Mr. Smith from Acme Inc. will negotiate the contract, e.g. the $19.99 plan, at 9:00 a.m. sharp. Please email hr@company.com with questions! Is that clear?';
    const sentences = tokenizePassageWithVocab(passage, saved);

    assert.equal(sentences.length, 3);
    assert.equal(
      sentences[0].text,
      'Mr. Smith from Acme Inc. will negotiate the contract, e.g. the $19.99 plan, at 9:00 a.m. sharp.'
    );
    assert.equal(sentences[1].text, 'Please email hr@company.com with questions!');
    assert.equal(sentences[2].text, 'Is that clear?');

    const matched = sentences[0].tokens
      .filter((t) => t.matches.length > 0)
      .map((t) => t.normalized);
    assert.deepEqual(matched, ['negotiate', 'contract']);
  });
});
