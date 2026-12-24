import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBulkVocabInput,
  recomputeBulkDuplicates,
  tokenizePassageWithVocab,
} from './vocabBulk.js';
import { searchCommandPalette } from './commandPaletteSearch.js';
import { syncQuickAddedVocabToCloud } from './vocabStorage.js';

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

describe('Phase 3: Global Ctrl+K Command Palette search', () => {
  it('ranks prefix word matches first and filters words, notes, tasks, and quick actions', () => {
    const data = {
      words: [
        { id: 'w1', word: 'subcontract', meaning: 'thầu phụ', example: '', part: 'part7', partOfSpeech: 'noun' },
        { id: 'w2', word: 'contract', meaning: 'hợp đồng', example: '', part: 'part5', partOfSpeech: 'noun' },
      ],
      notes: [
        { id: 'n1', title: 'Mẹo Part 5', content: 'Học cấu trúc contract' },
      ],
      tasks: [
        { id: 't1', title: 'Gửi hợp đồng khách hàng', dueDate: '2026-12-25', status: 'in_progress' },
      ],
      dueCount: 6,
    };

    const emptyRes = searchCommandPalette('', data);
    assert.ok(emptyRes.actions.some((a) => a.id === 'srs_review' && a.label.includes('6')));

    const qRes = searchCommandPalette('contract', data);
    assert.equal(qRes.words[0].id, 'w2');
    assert.equal(qRes.words[1].id, 'w1');
    assert.equal(qRes.notes.length, 1);

    const viRes = searchCommandPalette('hợp đồng', data);
    assert.equal(viRes.words[0].id, 'w2');
    assert.equal(viRes.tasks[0].id, 't1');
  });

  it('caps result lists to 6 words, 4 notes, and 4 tasks while supporting empty and diacritic-free Vietnamese queries', () => {
    const words = Array.from({ length: 10 }, (_, idx) => ({
      id: `w${idx}`,
      word: `meeting${idx}`,
      meaning: `cuộc họp số ${idx}`,
      example: 'Schedule a meeting soon.',
      part: 'part3',
      partOfSpeech: 'noun',
      createdAt: 1000 + idx,
    }));
    const notes = Array.from({ length: 7 }, (_, idx) => ({
      id: `n${idx}`,
      title: `Ghi chú họp ${idx}`,
      content: 'Nội dung meeting quan trọng',
      updatedAt: 2000 + idx,
    }));
    const tasks = Array.from({ length: 7 }, (_, idx) => ({
      id: `t${idx}`,
      title: `Họp nhóm số ${idx}`,
      dueDate: '2026-12-26',
      status: 'pending',
    }));

    const cappedEmpty = searchCommandPalette('   ', { words, notes, tasks, dueCount: 0 });
    assert.ok(cappedEmpty.actions.length >= 6);
    assert.ok(cappedEmpty.actions.some((a) => a.id === 'quick_add_word'));
    assert.ok(cappedEmpty.actions.some((a) => a.id === 'srs_review' && !a.label.includes('0 từ')));
    assert.equal(cappedEmpty.words.length, 6);
    assert.equal(cappedEmpty.notes.length, 4);
    assert.equal(cappedEmpty.tasks.length, 4);

    const cappedQuery = searchCommandPalette('meeting', { words, notes, tasks, dueCount: 2 });
    assert.equal(cappedQuery.words.length, 6);
    assert.equal(cappedQuery.notes.length, 4);
    assert.equal(cappedQuery.tasks.length, 0);

    // Diacritic-free Vietnamese matching
    const unaccented = searchCommandPalette('cuoc hop', { words, notes, tasks, dueCount: 2 });
    assert.equal(unaccented.words.length, 6);

    const taskUnaccented = searchCommandPalette('hop nhom', { words, notes, tasks, dueCount: 2 });
    assert.equal(taskUnaccented.tasks.length, 4);

    // Exact action match
    const themeAction = searchCommandPalette('sang toi', { words: [], notes: [], tasks: [], dueCount: 0 });
    assert.ok(themeAction.actions.some((a) => a.id === 'toggle_theme'));

    // Handles missing / empty dataset safely
    const emptyDataset = searchCommandPalette('xyz');
    assert.deepEqual(emptyDataset.words, []);
    assert.deepEqual(emptyDataset.notes, []);
    assert.deepEqual(emptyDataset.tasks, []);
    assert.deepEqual(emptyDataset.actions, []);
  });
});

describe('Phase 3: Safe cloud sync for Ctrl+K quick-add', () => {
  it('fetches and merges existing cloud words and notes before saving so remote data is never wiped', async () => {
    const callOrder = [];
    let savedPayload = null;
    const localWords = [
      { id: 'w_new', word: 'negotiate', partOfSpeech: 'verb', part: 'part5', meaning: 'đàm phán', createdAt: 200, updatedAt: 200 },
    ];
    const remoteWords = [
      { id: 'w_old', word: 'contract', partOfSpeech: 'noun', part: 'part7', meaning: 'hợp đồng', createdAt: 100, updatedAt: 100 },
    ];
    const remoteNotes = [
      { id: 'n_old', title: 'Ghi chú cũ', content: '218+ từ vựng quan trọng', createdAt: 50, updatedAt: 50 },
    ];

    const res = await syncQuickAddedVocabToCloud('user-1', localWords, [], {
      isOnline: true,
      fetchRemote: async (uid, opts) => {
        callOrder.push(`fetch:${uid}:${Boolean(opts?.throwOnError)}`);
        return { words: remoteWords, notes: remoteNotes };
      },
      onMerged: (merged) => {
        callOrder.push(`persist:${merged.words.length}:${merged.notes.length}`);
        return merged;
      },
      saveRemote: async (uid, words, notes) => {
        callOrder.push(`save:${uid}:${words.length}:${notes.length}`);
        savedPayload = { words, notes };
      },
    });

    assert.equal(res.synced, true);
    assert.equal(res.merged, true);
    assert.equal(res.reason, 'merged');
    assert.deepEqual(callOrder, [
      'fetch:user-1:true',
      'persist:2:1',
      'save:user-1:2:1',
    ]);
    assert.equal(savedPayload.words.length, 2);
    assert.equal(savedPayload.notes.length, 1);
    assert.ok(savedPayload.words.some((w) => w.id === 'w_old'));
    assert.ok(savedPayload.words.some((w) => w.id === 'w_new'));
  });

  it('does NOT call saveRemote when offline or when remote fetch throws an error', async () => {
    let saveCalls = 0;
    const localWords = [
      { id: 'w_new', word: 'budget', partOfSpeech: 'noun', part: 'part5', meaning: 'ngân sách', createdAt: 200, updatedAt: 200 },
    ];

    const offlineRes = await syncQuickAddedVocabToCloud('user-1', localWords, [], {
      isOnline: false,
      fetchRemote: async () => {
        throw new Error('should not fetch while offline');
      },
      saveRemote: async () => {
        saveCalls += 1;
      },
    });
    assert.equal(offlineRes.synced, false);
    assert.equal(offlineRes.reason, 'offline');
    assert.equal(saveCalls, 0);

    const errRes = await syncQuickAddedVocabToCloud('user-1', localWords, [], {
      isOnline: true,
      fetchRemote: async () => {
        throw new Error('network failed');
      },
      saveRemote: async () => {
        saveCalls += 1;
      },
    });
    assert.equal(errRes.synced, false);
    assert.equal(errRes.reason, 'fetch_error');
    assert.equal(saveCalls, 0);
  });

  it('saves safely when remote fetch confirms the account has no existing vocab data', async () => {
    let saved = null;
    const localWords = [
      { id: 'w_first', word: 'invoice', partOfSpeech: 'noun', part: 'part5', meaning: 'hóa đơn', createdAt: 200, updatedAt: 200 },
    ];

    const res = await syncQuickAddedVocabToCloud('user-empty', localWords, [], {
      isOnline: true,
      fetchRemote: async () => null,
      saveRemote: async (uid, words, notes) => {
        saved = { uid, words, notes };
      },
    });

    assert.equal(res.synced, true);
    assert.equal(res.merged, false);
    assert.equal(res.reason, 'empty_remote');
    assert.equal(saved.uid, 'user-empty');
    assert.equal(saved.words.length, 1);
    assert.equal(saved.notes.length, 0);
  });

  it('returns save_error without rejecting when saveRemote fails after a successful fetch', async () => {
    const localWords = [
      { id: 'w_new', word: 'audit', partOfSpeech: 'noun', part: 'part7', meaning: 'kiểm toán', createdAt: 200, updatedAt: 200 },
    ];
    const res = await syncQuickAddedVocabToCloud('user-1', localWords, [], {
      isOnline: true,
      fetchRemote: async () => null,
      saveRemote: async () => {
        throw new Error('write permission denied');
      },
    });

    assert.equal(res.synced, false);
    assert.equal(res.reason, 'save_error');
  });

  it('serializes concurrent quick-adds on empty_remote and saves latest local state without stale overwrite', async () => {
    const events = [];
    const savedSnapshots = [];
    let currentLocalWords = [];
    let currentLocalNotes = [];

    let releaseFirstFetch;
    const firstFetchGate = new Promise((resolve) => {
      releaseFirstFetch = resolve;
    });
    let fetchCount = 0;

    const w1 = { id: 'w1', word: 'alpha', partOfSpeech: 'noun', part: 'part5', meaning: 'một', createdAt: 100, updatedAt: 100 };
    const w2 = { id: 'w2', word: 'beta', partOfSpeech: 'noun', part: 'part5', meaning: 'hai', createdAt: 200, updatedAt: 200 };
    const n1 = { id: 'n1', title: 'Note', content: 'Fresh note', createdAt: 150, updatedAt: 150 };

    const fetchRemote = async () => {
      fetchCount += 1;
      const myFetch = fetchCount;
      events.push(`fetch_start:${myFetch}`);
      if (myFetch === 1) {
        await firstFetchGate;
      }
      events.push(`fetch_end:${myFetch}`);
      return null;
    };

    const saveRemote = async (_uid, words, notes) => {
      events.push(`save:${words.map((w) => w.id).join(',')}`);
      savedSnapshots.push({
        wordIds: words.map((w) => w.id),
        noteIds: notes.map((n) => n.id),
      });
    };

    const getLatestLocal = () => ({
      words: [...currentLocalWords],
      notes: [...currentLocalNotes],
    });

    // Quick-add #1 starts with only w1 while fetch #1 hangs
    currentLocalWords = [w1];
    const p1 = syncQuickAddedVocabToCloud('user-seq', [w1], [], {
      isOnline: true,
      fetchRemote,
      saveRemote,
      getLatestLocal,
    });

    // While fetch #1 is in flight, user adds w2 and note n1, and triggers quick-add #2
    currentLocalWords = [w2, w1];
    currentLocalNotes = [n1];
    const p2 = syncQuickAddedVocabToCloud('user-seq', [w2, w1], [n1], {
      isOnline: true,
      fetchRemote,
      saveRemote,
      getLatestLocal,
    });

    // Let fetch #1 resolve after w2 and n1 already exist locally
    releaseFirstFetch();
    const [r1, r2] = await Promise.all([p1, p2]);

    assert.equal(r1.synced, true);
    assert.equal(r2.synced, true);
    // Strict per-uid serialization: fetch #2 cannot start until save #1 finishes
    assert.deepEqual(events, [
      'fetch_start:1',
      'fetch_end:1',
      'save:w2,w1',
      'fetch_start:2',
      'fetch_end:2',
      'save:w2,w1',
    ]);
    // Neither write dropped w2 or n1
    for (const snap of savedSnapshots) {
      assert.deepEqual(snap.wordIds, ['w2', 'w1']);
      assert.deepEqual(snap.noteIds, ['n1']);
    }
  });

  it('does NOT resurrect a word deleted locally while fetchRemote is in flight on hasRemoteData', async () => {
    const wDeleted = { id: 'w_del', word: 'ephemeral', partOfSpeech: 'noun', part: 'part5', meaning: 'tạm thời', createdAt: 200, updatedAt: 200 };
    const wRemote = { id: 'w_rem', word: 'contract', partOfSpeech: 'noun', part: 'part7', meaning: 'hợp đồng', createdAt: 100, updatedAt: 100 };
    const remoteNotes = [{ id: 'n_rem', title: 'Remote note', content: 'Keep me', createdAt: 90, updatedAt: 90 }];

    let releaseFetch;
    const fetchGate = new Promise((resolve) => {
      releaseFetch = resolve;
    });

    // At t=0 local has wDeleted; while fetch is in flight, user deletes it locally
    let liveLocalWords = [wDeleted];
    let persisted = null;
    let saved = null;

    const p = syncQuickAddedVocabToCloud('user-del', [wDeleted], [], {
      isOnline: true,
      fetchRemote: async () => {
        await fetchGate;
        return { words: [wRemote], notes: remoteNotes };
      },
      getLatestLocal: () => ({
        words: [...liveLocalWords],
        notes: [],
      }),
      onMerged: (merged) => {
        persisted = merged;
        return merged;
      },
      saveRemote: async (_uid, words, notes) => {
        saved = { words, notes };
      },
    });

    // Simulate local deletion before remote fetch resolves
    liveLocalWords = [];
    releaseFetch();

    const res = await p;
    assert.equal(res.synced, true);
    assert.equal(res.merged, true);
    assert.deepEqual(
      persisted.words.map((w) => w.id),
      ['w_rem']
    );
    assert.deepEqual(
      saved.words.map((w) => w.id),
      ['w_rem']
    );
    assert.deepEqual(
      saved.notes.map((n) => n.id),
      ['n_rem']
    );
  });
});
