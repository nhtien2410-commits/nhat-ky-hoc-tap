# Nâng Cấp Nhật Ký Học Tập & Sổ Từ Vựng (Ưu Tiên 1 → 3 → 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nâng cấp ứng dụng hợp nhất `nhatkyhoctapne.vercel.app` theo đúng 3 giai đoạn ưu tiên do người dùng chọn: **(1) TOEIC chuyên sâu** (IPA + phát âm US/UK, SRS "Thời điểm vàng", chế độ luyện Cloze & Dictation), **(2) Kết nối học tập & làm việc** (Pomodoro gắn với bé mèo & nhiệm vụ, tự động liên kết 3 tab + Dải "Hôm nay", cài App PWA), và **(3) Tăng tốc nhập liệu & thao tác** (Nhập nhiều từ, Bóc từ từ đoạn văn/email, thanh lệnh toàn cục `Ctrl + K`).

**Architecture:** Mở rộng trực tiếp kiến trúc client-first React + Vite + localStorage + Firebase (`nhatky-a602e`) hiện có mà không cần backend riêng. Toàn bộ logic thuần (từ điển, SRS, Cloze/Dictation, Pomodoro, liên kết 3 tab, bulk parser, passage tokenizer, tìm kiếm `Ctrl + K`) được tách thành các module độc lập trong `src/services/` có unit test chạy bằng `node --test`, sau đó gắn vào UI hiện tại theo 3 mốc triển khai độc lập (mỗi giai đoạn hoàn chỉnh build, test, và QA trình duyệt trước khi sang giai đoạn kế tiếp).

**Tech Stack:** React 19, Vite 8, Lucide React, Three.js (đã cài), Firebase RTDB/Firestore (`nhatky-a602e`), Free Dictionary API (`api.dictionaryapi.dev`) + Web Speech API (`speechSynthesis`), Web App Manifest + Service Worker, Node built-in test runner (`node --test`).

**Spec:** Yêu cầu `/plan` của người dùng ("hoàn thành ưu tiên 1 trước rồi đến 3 rồi đến 2") dựa trên 8 hạng mục đề xuất sau khi đối chiếu với Study4, MochiMochi, Quizlet, Anki, LingQ/eJoy, TickTick, Forest và Notion trên nền codebase hiện tại (`Nhật ký`, `Sổ từ vựng`, `Giao việc nhóm`).

## Global Constraints

- **100% giao diện tiếng Việt:** Mọi nhãn nút, thông báo, placeholder, aria-label, tiêu đề modal và câu thoại linh thú đều viết tiếng Việt tự nhiên.
- **Không phá vỡ dữ liệu đang có (218+ từ trên Firebase):** Mọi trường mới trên đối tượng từ vựng (`phonetic`, `audioUs`, `audioUk`, `srsLevel`, `nextReviewAt`, `lastReviewedAt`) phải tương thích ngược với dữ liệu cũ và backup JSON v1/v2; **tuyệt đối không ghi `undefined`** vào object lưu Firebase RTDB (luôn dùng `''`, `0`, hoặc `null`).
- **Không backend, không phụ thuộc nặng mới:** Dùng API công khai miễn phí + Web APIs của trình duyệt; giữ `package.json` gọn nhẹ.
- **Âm thanh có chủ đích (Click-only / Opt-in):** Chỉ phát âm tiếng Anh khi người dùng bấm nút loa hoặc ở chế độ luyện Nghe (Dictation); Pomodoro mặc định im lặng (thông báo bằng toast & bé mèo, bật chuông là tùy chọn tắt mặc định).
- **Bảo toàn toàn bộ tính năng cũ:** Nhật ký thói quen, Sổ từ vựng 3D Part 1–7, tra nghĩa tức thì khác loại từ, Giao việc nhóm, Sáng/Tối, linh thú mèo, tách biệt tài khoản `uid`, và loại trừ `vocab-app/` khỏi build/git.
- **Cổng kiểm tra mỗi task & mỗi giai đoạn:** `node --test src/services/*.test.js` và `npm run build` đều PASS; cuối mỗi giai đoạn kiểm thử trình duyệt (Light & Dark, 0 console error).

## Review Focus

1. **Firebase RTDB từ chối `undefined` & di trú 218+ từ cũ không mất dữ liệu:** Khi đọc từ cũ chưa có `phonetic`/`audioUs`/`audioUk`/`srsLevel`/`nextReviewAt`/`lastReviewedAt`, `sanitizeWord` và `mergeCloudVocabData` phải chuẩn hóa thành giá trị tường minh (`''` / `0` / `null`) và bảo toàn cấp SRS cao hơn khi đồng bộ đám mây — kiểm chứng trong **Task 1**.
2. **Mất mạng, từ không có trong từ điển, cụm từ nhiều chữ hoặc API quá chậm:** `lookupDictionaryEntry` phải hủy request sau 5 giây, không throw lỗi làm vỡ form, không ghi đè nội dung người dùng đã gõ; `speakWord` tự lùi sang `speechSynthesis` (`en-US`/`en-GB`) nếu URL audio lỗi hoặc rỗng — kiểm chứng trong **Task 1**.
3. **Ký tự đặc biệt / biến thể thì trong Cloze & khoảng trắng/hoa-thường trong Dictation:** Câu ví dụ chứa ký tự regex (`non-refundable`, `e.g.`) hoặc dạng chia động từ (`negotiating` cho `negotiate`) không được làm crash RegExp và phải che đúng từ; người dùng gõ dư dấu cách hoặc chữ hoa vẫn được chấm đúng — kiểm chứng trong **Task 3**.
4. **Service Worker (PWA) không được cache nhầm auth Firebase hoặc bundle cũ sau khi deploy Vercel:** `public/sw.js` bỏ qua mọi request cross-origin (Firebase, Google Auth, Dictionary API) và dùng chiến lược network-first cho trang điều hướng HTML để người dùng luôn nhận bản deploy mới — kiểm chứng trong **Task 6**.
5. **Dán dữ liệu hỗn độn vào Nhập nhiều từ & xung đột phím tắt `Ctrl + K` khi đang gõ:** Dòng trống, thiếu nghĩa, tab từ Excel, nhiều dấu `-` trong nghĩa tiếng Việt, hoặc từ trùng với kho cũ phải được tách rõ (không làm hỏng danh sách); phím `↑/↓/Enter` chỉ chặn khi bảng `Ctrl + K` đang mở và `Esc` trả lại trạng thái ban đầu — kiểm chứng trong **Task 7 & Task 8**.

---

## File Structure Overview

### Giai đoạn 1 — Ưu tiên 1 (TOEIC: IPA, Phát âm US/UK, SRS, Cloze & Dictation)
- Create: `src/services/dictionaryService.js` — gọi Free Dictionary API có timeout + bóc tách IPA, audio US/UK, gợi ý loại từ & ví dụ.
- Create: `src/services/speechService.js` — phát audio URL (US/UK) với fallback `window.speechSynthesis` và tốc độ đọc (`0.85x`/`1.0x`).
- Create: `src/services/vocabSrs.js` — thuật toán SRS 5 cấp (`1 → 3 → 7 → 14 → 30` ngày), tính danh sách từ đến hạn ôn hôm nay và nhãn cấp độ.
- Create: `src/services/vocabPhase1.test.js` — unit test cho Task 1 & Task 3.
- Modify: `src/services/vocabStorage.js`, `src/services/vocabUtils.js`, `src/services/vocabQuiz.js`, `src/components/vocab/VocabWordsView.jsx`, `src/components/vocab/VocabSection.jsx`, `src/components/vocab/Vocab3DStage.jsx`, `src/components/vocab/VocabQuizView.jsx`, `src/services/catPetBus.js`, `src/styles/vocab.css`.

### Giai đoạn 2 — Ưu tiên 3 (Pomodoro + Liên kết 3 tab + PWA)
- Create: `src/services/pomodoroService.js` — trạng thái phiên tập trung, preset, lưu tổng phút tập trung trong ngày.
- Create: `src/components/PomodoroWidget.jsx`, `src/styles/pomodoro.css` — widget đếm ngược trên Header & popover chọn mục tiêu học/việc nhóm.
- Create: `src/services/dailyBridgeService.js` — theo dõi hoạt động từ vựng trong ngày và luật tự động tick mục "Học Tiếng Anh" ở Nhật ký.
- Create: `src/components/TodaySummaryStrip.jsx` — dải tóm tắt "Hôm nay" đặt đầu tab Nhật ký, liên kết trực tiếp sang SRS, Việc nhóm và Pomodoro.
- Create: `src/services/productivityPhase2.test.js` — unit test cho Task 4 & Task 5.
- Create: `public/manifest.webmanifest`, `public/sw.js`, `public/icon-192.svg`, `public/icon-512.svg` — PWA manifest, icon chuẩn và Service Worker an toàn.
- Modify: `src/components/Header.jsx`, `src/components/CursorCatPet.jsx`, `src/services/catPetBus.js`, `src/styles/cat-pet.css`, `src/App.jsx`, `src/components/vocab/VocabSection.jsx`, `src/styles/app.css`, `index.html`, `src/main.jsx`.

### Giai đoạn 3 — Ưu tiên 2 (Nhập nhanh nhiều từ + Bóc từ đoạn văn + `Ctrl + K`)
- Create: `src/services/vocabBulk.js` — bộ phân tích danh sách nhập hàng loạt và bộ tách câu/từ để bóc từ từ đoạn văn/email.
- Create: `src/components/vocab/VocabBulkImportModal.jsx` — modal dán nhiều từ + xem trước + cảnh báo trùng trước khi lưu.
- Create: `src/components/vocab/VocabTextReaderModal.jsx` — modal dán đoạn đọc Part 7 / email công việc, tô màu từ đã biết & lưu nhanh từ mới kèm câu ví dụ.
- Create: `src/services/commandPaletteSearch.js` — bộ tìm kiếm & xếp hạng kết quả đa nguồn (Từ vựng, Ghi chú, Việc nhóm, Lệnh nhanh).
- Create: `src/components/CommandPalette.jsx`, `src/styles/command-palette.css` — hộp lệnh toàn cục `Ctrl + K` hỗ trợ điều hướng bàn phím & thêm từ nhanh từ mọi tab.
- Create: `src/services/vocabPhase3.test.js` — unit test cho Task 7 & Task 8.
- Modify: `src/components/vocab/VocabWordsView.jsx`, `src/components/vocab/VocabSection.jsx`, `src/components/Header.jsx`, `src/App.jsx`, `src/styles/vocab.css`.

---

# Giai đoạn 1 — Ưu tiên 1: Nâng Cấp Học TOEIC (IPA, Phát Âm, SRS, Cloze & Dictation)

### Task 1: Mở rộng Schema Từ Vựng (IPA/Audio/SRS) + Dịch vụ Từ điển, Phát âm & Thuật toán SRS

**Files:**
- Create: `src/services/vocabSrs.js`
- Create: `src/services/dictionaryService.js`
- Create: `src/services/speechService.js`
- Create: `src/services/vocabPhase1.test.js`
- Modify: `src/services/vocabStorage.js`
- Modify: `src/services/vocabUtils.js`

**Interfaces:**
- Consumes: `VALID_PARTS_OF_SPEECH` từ `src/services/vocabConstants.js`; `normalizeText`, `getWordDedupKey` từ `src/services/vocabUtils.js`.
- Produces:
  - `src/services/vocabSrs.js`:
    - `SRS_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30]`
    - `DAY_MS = 86_400_000`
    - `computeNextSrs(word, isCorrect, now = Date.now()) -> { srsLevel: number, nextReviewAt: number, lastReviewedAt: number }`
    - `isWordDueForReview(word, now = Date.now()) -> boolean`
    - `getDueWords(words, now = Date.now()) -> Word[]` (sắp xếp quá hạn lâu nhất trước, tiếp theo là từ chưa từng ôn)
    - `getSrsBadgeMeta(srsLevel) -> { level: number, label: string, colorClass: string }`
  - `src/services/dictionaryService.js`:
    - `parseDictionaryResponse(payload) -> { phonetic: string, audioUs: string, audioUk: string, suggestedPos: string | null, suggestedExample: string }`
    - `lookupDictionaryEntry(rawWord, { fetchImpl, timeoutMs = 5000 } = {}) -> Promise<{ ok: boolean, phonetic: string, audioUs: string, audioUk: string, suggestedPos: string | null, suggestedExample: string, reason?: 'empty' | 'not_found' | 'network' }>`
  - `src/services/speechService.js`:
    - `speakWord(text, { accent = 'us', audioUrl = '', rate = 1 } = {}) -> Promise<'audio' | 'tts' | 'unsupported'>`
    - `stopSpeech() -> void`
  - `src/services/vocabStorage.js`:
    - `sanitizeWord` bổ sung các trường an toàn cho RTDB (không bao giờ `undefined`): `phonetic: string`, `audioUs: string`, `audioUk: string`, `srsLevel: number` (0..5), `nextReviewAt: number | null`, `lastReviewedAt: number | null`.
    - `mergeCloudVocabData` & `deduplicateWords` bảo toàn `phonetic`/`audioUs`/`audioUk` (ưu tiên chuỗi không rỗng) và lấy `srsLevel`/`lastReviewedAt` mới nhất.

- [ ] **Step 1: Viết các bài test thất bại cho SRS, Dictionary parser/error handling, và backward-compatible sanitization (bao gồm Review Focus #1 & #2)**

Tạo `src/services/vocabPhase1.test.js` kiểm chứng:
```js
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
import { sanitizeWord, mergeCloudVocabData } from './vocabStorage.js';
import { deduplicateWords } from './vocabUtils.js';

describe('Phase 1: SRS, Dictionary & Schema compatibility', () => {
  it('advances SRS level on correct answer up to 5 and resets to 1 on wrong answer', () => {
    const t0 = 1_700_000_000_000;
    const step1 = computeNextSrs({ srsLevel: 0 }, true, t0);
    assert.equal(step1.srsLevel, 1);
    assert.equal(step1.nextReviewAt, t0 + 1 * DAY_MS);

    const step5 = computeNextSrs({ srsLevel: 4 }, true, t0);
    assert.equal(step5.srsLevel, 5);
    assert.equal(step5.nextReviewAt, t0 + 30 * DAY_MS);

    const capped = computeNextSrs({ srsLevel: 5 }, true, t0);
    assert.equal(capped.srsLevel, 5);

    const dropped = computeNextSrs({ srsLevel: 4 }, false, t0);
    assert.equal(dropped.srsLevel, 1);
    assert.equal(dropped.nextReviewAt, t0 + 1 * DAY_MS);
    assert.deepEqual(SRS_INTERVAL_DAYS, [0, 1, 3, 7, 14, 30]);
    assert.equal(getSrsBadgeMeta(5).label, 'Thành thạo');
  });

  it('identifies due words sorted by most overdue first and excludes future-scheduled words', () => {
    const now = 10_000_000;
    const words = [
      { id: 'future', srsLevel: 2, nextReviewAt: now + DAY_MS, createdAt: 100 },
      { id: 'overdue_old', srsLevel: 2, nextReviewAt: now - 3 * DAY_MS, createdAt: 200 },
      { id: 'overdue_recent', srsLevel: 1, nextReviewAt: now - 1000, createdAt: 300 },
      { id: 'brand_new', srsLevel: 0, nextReviewAt: null, createdAt: 400 },
    ];
    assert.equal(isWordDueForReview(words[0], now), false);
    assert.equal(isWordDueForReview(words[1], now), true);
    assert.equal(isWordDueForReview(words[3], now), true);
    assert.deepEqual(
      getDueWords(words, now).map((w) => w.id),
      ['overdue_old', 'overdue_recent', 'brand_new']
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

    const merged = mergeCloudVocabData(
      [{ ...legacy.word, id: 'l1', phonetic: '/ˈɪn.vɔɪs/', srsLevel: 3, nextReviewAt: 99999, updatedAt: 100 }],
      [],
      [{ ...legacy.word, id: 'r1', audioUs: 'https://a/us.mp3', srsLevel: 1, nextReviewAt: 50000, updatedAt: 200 }],
      []
    );
    assert.equal(merged.words[0].phonetic, '/ˈɪn.vɔɪs/');
    assert.equal(merged.words[0].audioUs, 'https://a/us.mp3');
    assert.equal(merged.words[0].srsLevel, 3);

    const deduped = deduplicateWords([
      { ...legacy.word, id: 'a', createdAt: 100, phonetic: '', srsLevel: 1 },
      { ...legacy.word, id: 'b', createdAt: 200, phonetic: '/ˈɪn.vɔɪs/', srsLevel: 3 },
    ]);
    assert.equal(deduped.words[0].phonetic, '/ˈɪn.vɔɪs/');
    assert.equal(deduped.words[0].srsLevel, 3);
  });

  it('parses Free Dictionary API payload and handles 404/network failure gracefully', async () => {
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
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại trước khi cài đặt**

Run: `node --test src/services/vocabPhase1.test.js`
Expected: FAIL với lỗi không tìm thấy module `vocabSrs.js` / `dictionaryService.js`.

- [ ] **Step 3: Cài đặt `vocabSrs.js`, `dictionaryService.js`, `speechService.js` và cập nhật `vocabStorage.js` + `vocabUtils.js`**

- Trong `src/services/vocabSrs.js`: cài `SRS_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30]`, `DAY_MS = 86_400_000`, `computeNextSrs` (đúng → tăng 1 cấp tối đa 5; sai → đưa về cấp 1 hẹn ôn sau 1 ngày), `isWordDueForReview` (`srsLevel === 0` hoặc `nextReviewAt === null` hoặc `nextReviewAt <= now`), `getDueWords` (từ có `nextReviewAt !== null` quá hạn lâu nhất đứng trước, kế đến từ mới `srsLevel === 0` theo `createdAt` cũ trước), `getSrsBadgeMeta` (0: `"Mới"`, 1: `"Cấp 1"`, 2: `"Cấp 2"`, 3: `"Cấp 3"`, 4: `"Cấp 4"`, 5: `"Thành thạo"`).
- Trong `src/services/dictionaryService.js`: cài `parseDictionaryResponse` (nhận diện audio `-us.mp3` / `-uk.mp3` hoặc dùng audio đầu tiên làm fallback, lọc `partOfSpeech` theo `VALID_PARTS_OF_SPEECH`, lấy câu `example` đầu tiên không rỗng) và `lookupDictionaryEntry` dùng `AbortController` với `timeoutMs = 5000` gọi `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`.
- Trong `src/services/speechService.js`: cài `speakWord(text, { accent = 'us', audioUrl = '', rate = 1 })` ưu tiên phát `new Audio(audioUrl)` (áp `playbackRate = rate`), nếu lỗi hoặc không có `audioUrl` thì lùi sang `window.speechSynthesis` chọn voice `en-US` / `en-GB` với `utterance.rate = rate`; cài `stopSpeech()`.
- Trong `src/services/vocabStorage.js` & `src/services/vocabUtils.js`: mở rộng `sanitizeWord`, `mergeCloudVocabData`, `deduplicateWords` bảo toàn `phonetic`, `audioUs`, `audioUk`, `srsLevel` (0..5), `nextReviewAt` (`number | null`), `lastReviewedAt` (`number | null`), tuyệt đối không sinh giá trị `undefined`.

- [ ] **Step 4: Chạy toàn bộ unit test xác nhận PASS**

Run: `node --test src/services/vocab.test.js src/services/vocabPhase1.test.js`
Expected: PASS (tất cả test cũ và mới đều xanh).

- [ ] **Step 5: Commit**

```bash
git add src/services/vocabSrs.js src/services/dictionaryService.js src/services/speechService.js src/services/vocabStorage.js src/services/vocabUtils.js src/services/vocabPhase1.test.js
git commit -m "Add SRS scheduler, dictionary IPA/audio lookup, and speech service"
```

---

### Task 2: UI Tự Điền IPA/Phát Âm, Nút Loa US/UK trên Thẻ Từ & Banner "Thời Điểm Vàng" SRS

**Files:**
- Modify: `src/components/vocab/VocabWordsView.jsx`
- Modify: `src/components/vocab/VocabSection.jsx`
- Modify: `src/components/vocab/Vocab3DStage.jsx`
- Modify: `src/services/catPetBus.js`
- Modify: `src/styles/vocab.css`

**Interfaces:**
- Consumes: `lookupDictionaryEntry` (`dictionaryService.js`); `speakWord` (`speechService.js`); `computeNextSrs`, `getDueWords`, `getSrsBadgeMeta`, `isWordDueForReview` (`vocabSrs.js`).
- Produces:
  - `VocabSection` truyền prop `dueWordsCount`, `onStartSrsReview` xuống `Vocab3DStage` và prop `srsLaunchSeq` xuống `VocabQuizView` (dùng ở Task 3 để nhảy thẳng vào phiên ôn các từ đến hạn).
  - `VocabWordsView` nhận/trả thêm `phonetic`, `audioUs`, `audioUk` trong `onAddWord` và `onUpdateWord`.
  - `catPetBus.js` hỗ trợ thêm event type `'srs_due'` (`detail: { count }`) hiển thị câu nhắc dễ thương khi người dùng mở Sổ Từ Vựng và có từ đến hạn ôn.

- [ ] **Step 1: Cập nhật `src/services/catPetBus.js` thêm thông điệp `'srs_due'`**

Thêm nhánh `'srs_due'` trong `buildCatMessage`: trả về câu nhắc tiếng Việt có chèn `detail.count` (ví dụ: `"Meow~ Có ${count} từ sắp quên rồi, ôn 2 phút với Meo nha!"`), mood `'wave'`.

- [ ] **Step 2: Cập nhật `VocabSection.jsx` & `Vocab3DStage.jsx` cho SRS và dữ liệu IPA/Audio**

- Trong `VocabSection.jsx`:
  - Tính `dueWords = useMemo(() => getDueWords(words), [words])`.
  - Lưu `phonetic`, `audioUs`, `audioUk`, `srsLevel: 0`, `nextReviewAt: null`, `lastReviewedAt: null` trong `handleAddWord` và cập nhật `phonetic`, `audioUs`, `audioUk` trong `handleUpdateWord`.
  - Cập nhật `handleRecordQuizResult(wordId, isCorrect)` gọi `computeNextSrs(item, isCorrect)` để cập nhật đồng thời `srsLevel`, `nextReviewAt`, `lastReviewedAt` cùng `correctCount`/`wrongCount`.
  - Thêm `srsLaunchSeq` + `handleStartSrsReview`: chuyển `activeSubTab` sang `'quiz'` và tăng `srsLaunchSeq` để mở sẵn chế độ ôn các từ đến hạn.
  - Khi người dùng mới vào `VocabSection` lần đầu trong phiên và `dueWords.length > 0`, gọi `emitCatPet('srs_due', { count: dueWords.length })` một lần (dùng ref tránh lặp lại mỗi lần đổi từ).
- Trong `Vocab3DStage.jsx`:
  - Hiển thị dải banner gọn nổi bật **"Thời điểm vàng: X từ cần ôn hôm nay"** kèm nút `"Ôn ngay"` ngay dưới thanh stat/sub-tab khi `dueWordsCount > 0`, hoặc huy hiệu xanh nhẹ *"Đã ôn xong toàn bộ từ hôm nay"* khi `stats.totalWords > 0 && dueWordsCount === 0`.

- [ ] **Step 3: Cập nhật `VocabWordsView.jsx` & `src/styles/vocab.css` cho nút "Tự điền", trường IPA, nút loa US/UK và huy hiệu SRS**

- Trong biểu mẫu thêm/sửa từ (`VocabWordsView.jsx`):
  - Đặt nút gọn `"Tự điền IPA"` (icon `Wand2` / `Sparkles`, có trạng thái loading) ngay cạnh ô **Từ tiếng Anh**; khi bấm gọi `lookupDictionaryEntry(word)`:
    - Điền `phonetic`, lưu `audioUs`/`audioUk`; chỉ gợi ý điền `example` nếu ô ví dụ đang trống; không bao giờ xóa nghĩa tiếng Việt người dùng đã gõ.
    - Nếu không tìm thấy hoặc mất mạng, hiện thông báo nhỏ màu dịu (không chặn nhập tay).
  - Thêm ô **Phiên âm IPA** (không bắt buộc, font `JetBrains Mono`) cùng 2 nút loa nhỏ `US` / `UK` nghe thử ngay khi có từ.
- Trên mỗi thẻ từ (`vocab-word-card`):
  - Hiện phiên âm IPA dưới hoặc cạnh từ tiếng Anh.
  - Thêm nút loa bấm nghe `US` và nút `UK` (gọi `speakWord(item.word, { accent, audioUrl })`, hoàn toàn click-only).
  - Hiện huy hiệu cấp SRS (`getSrsBadgeMeta(item.srsLevel)`) và chấm/pill `"Đến hạn ôn"` nếu `isWordDueForReview(item)` và `item.srsLevel > 0`.
  - Thêm bộ lọc nhanh chip `"Đến hạn ôn (X)"` cạnh ô tìm kiếm để người dùng lọc riêng các từ sắp quên.
- Trong `src/styles/vocab.css`: style đầy đủ cho Light & Dark mode (độ tương phản >= 4.5:1), nút loa gọn 32×32px, banner SRS hài hòa với thiết kế 3D hiện có.

- [ ] **Step 4: Kiểm tra build & unit test**

Run: `node --test src/services/vocab.test.js src/services/vocabPhase1.test.js ; npm run build`
Expected: Tất cả unit test PASS và `vite build` thành công không lỗi.

- [ ] **Step 5: Commit**

```bash
git add src/services/catPetBus.js src/components/vocab/VocabSection.jsx src/components/vocab/Vocab3DStage.jsx src/components/vocab/VocabWordsView.jsx src/styles/vocab.css
git commit -m "Add IPA auto-fill, US/UK pronunciation buttons, and SRS Golden Time banner"
```

---

### Task 3: Chế Độ Luyện Thực Chiến — Điền Từ Vào Câu (Cloze), Nghe Gõ Chính Tả (Dictation) & Hàng Đợi SRS

**Files:**
- Modify: `src/services/vocabQuiz.js`
- Modify: `src/components/vocab/VocabQuizView.jsx`
- Modify: `src/services/vocabPhase1.test.js`
- Modify: `src/styles/vocab.css`

**Interfaces:**
- Consumes: `getDueWords` (`vocabSrs.js`); `speakWord`, `stopSpeech` (`speechService.js`).
- Produces:
  - `src/services/vocabQuiz.js`:
    - `buildClozePrompt(word, example) -> { maskedSentence: string, matchedToken: string } | null`
    - `checkTypedAnswer(input, expected) -> { isCorrect: boolean, normalizedInput: string, normalizedExpected: string }`
    - `getQuizEligibility(words, mode, selectedParts = [], options = { dueOnly: false, now: Date.now() })` hỗ trợ đủ 5 mode: `'en-vi' | 'vi-en' | 'mixed' | 'cloze' | 'dictation'` (với `cloze` chỉ cần ≥ 1 từ có câu ví dụ khớp từ; với `dictation` chỉ cần ≥ 1 từ).
    - `generateQuizQuestions(allWords, mode, countOption, rng = Math.random, selectedParts = [], options = { dueOnly: false, now: Date.now() })` trả về question có trường `questionType: 'choice' | 'cloze' | 'dictation'`, bổ sung `phonetic`, `audioUs`, `audioUk`, `clozeSentence` (cho Cloze).
    - `generateRetryQuestions(wrongWordIds, allWords, mode, rng = Math.random, selectedParts = [], options = {})` hỗ trợ làm lại câu sai cho cả Cloze & Dictation.

- [ ] **Step 1: Viết test thất bại cho `buildClozePrompt`, `checkTypedAnswer`, chế độ `cloze`/`dictation`, và hàng đợi `dueOnly` (bao gồm Review Focus #3)**

Bổ sung vào `src/services/vocabPhase1.test.js`:
```js
import {
  buildClozePrompt,
  checkTypedAnswer,
  getQuizEligibility,
  generateQuizQuestions,
  generateRetryQuestions,
} from './vocabQuiz.js';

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
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**

Run: `node --test src/services/vocabPhase1.test.js`
Expected: FAIL vì chưa export `buildClozePrompt` / `checkTypedAnswer`.

- [ ] **Step 3: Cài đặt Cloze, Dictation & SRS queue trong `src/services/vocabQuiz.js` và giao diện trong `src/components/vocab/VocabQuizView.jsx`**

- Trong `src/services/vocabQuiz.js`:
  - Escape regex trước khi tạo biểu thức khớp; với từ đơn (`!word.includes(' ')`), khớp thêm hậu tố chia thông dụng `(?:s|es|ed|d|ing|er|est)?` (nếu từ kết thúc bằng `e`, cho phép lược `e` trước `ing`/`ed`, ví dụ `negotiate` → `negotiating`).
  - `checkTypedAnswer`: trim, gom khoảng trắng, đổi dấu nháy cong `’` → `'`, so sánh không phân biệt hoa/thường.
  - Mở rộng `getQuizEligibility`, `generateQuizQuestions`, `generateRetryQuestions` nhận `options = { dueOnly: false, now: Date.now() }` và sinh câu hỏi cho `'cloze'` (chỉ lấy từ có `buildClozePrompt !== null`) và `'dictation'` (mọi từ hợp lệ). Khi `dueOnly: true`, chọn câu hỏi từ `getDueWords(pool, now)` theo thứ tự quá hạn ưu tiên.
- Trong `src/components/vocab/VocabQuizView.jsx`:
  - Nhận prop `srsLaunchSeq` từ `VocabSection`: khi tăng, tự bật `dueOnly = true` và chuyển về màn hình setup (hoặc khởi động ngay nếu hợp lệ) với thông báo rõ số từ đến hạn ôn.
  - Thêm 2 thẻ chế độ mới trong Setup: **"Điền vào câu (Cloze)"** và **"Nghe & Gõ (Dictation)"**, kèm chip bật/tắt **"Chỉ ôn từ đến hạn hôm nay (X)"**.
  - Ở màn hình Playing:
    - Chế độ trắc nghiệm thường: thêm nút loa US/UK nhỏ cạnh từ tiếng Anh (sau khi chọn xong đáp án ở chiều Việt → Anh cũng hiện nút loa để nghe luôn).
    - Chế độ **Cloze**: hiển thị câu ví dụ có chỗ trống nổi bật + gợi ý nghĩa tiếng Việt + loại từ + ô gõ đáp án (`Enter` để chấm, `Enter` lần 2 để qua câu kế tiếp).
    - Chế độ **Dictation**: hiển thị nút lớn **Nghe phát âm** (chọn giọng `US`/`UK`, tốc độ `0.85x`/`1.0x`, phím tắt `R` nghe lại) + gợi ý loại từ & nút "Gợi ý nghĩa" tùy chọn + ô gõ chính tả; khi sai hiển thị rõ so sánh chữ bạn gõ và đáp án đúng.
    - Gọi `stopSpeech()` khi qua câu mới hoặc thoát bài.

- [ ] **Step 4: Chạy test, build & kiểm thử trình duyệt (Mốc kết thúc Giai đoạn 1 — Ưu tiên 1)**

Run: `node --test src/services/vocab.test.js src/services/vocabPhase1.test.js ; npm run build`
Expected: PASS tất cả test, `vite build` thành công. Sau đó chạy dev server và QA trình duyệt (Light + Dark mode): thử nút "Tự điền IPA", bấm loa US/UK, kiểm tra banner "Thời điểm vàng" SRS, hoàn thành 1 bài Cloze và 1 bài Dictation, kiểm tra reload vẫn lưu IPA & cấp SRS, 0 lỗi console.

- [ ] **Step 5: Commit Giai đoạn 1**

```bash
git add src/services/vocabQuiz.js src/components/vocab/VocabQuizView.jsx src/services/vocabPhase1.test.js src/styles/vocab.css
git commit -m "Add Cloze fill-in-the-blank, Dictation spelling, and SRS due-queue quiz modes"
```

---

# Giai đoạn 2 — Ưu tiên 3: Kết Nối Học Tập & Làm Việc (Pomodoro, Liên Kết 3 Tab, PWA)

### Task 4: Đồng Hồ Tập Trung Pomodoro Gắn Với Nhiệm Vụ & Trạng Thái Học Của Bé Mèo

**Files:**
- Create: `src/services/pomodoroService.js`
- Create: `src/components/PomodoroWidget.jsx`
- Create: `src/styles/pomodoro.css`
- Create: `src/services/productivityPhase2.test.js`
- Modify: `src/components/Header.jsx`
- Modify: `src/services/catPetBus.js`
- Modify: `src/components/CursorCatPet.jsx`
- Modify: `src/styles/cat-pet.css`
- Modify: `src/App.jsx`

**Interfaces:**
- Consumes: `emitCatPet`, `subscribeCatPet` (`catPetBus.js`); `formatDateKey` (`dateUtils.js`); `tasks` từ `App.jsx`.
- Produces:
  - `src/services/pomodoroService.js`:
    - `POMODORO_PRESETS = [{ id: 'classic', label: '25 / 5 phút', workMin: 25, breakMin: 5 }, { id: 'deep', label: '50 / 10 phút', workMin: 50, breakMin: 10 }, { id: 'sprint', label: '15 / 3 phút', workMin: 15, breakMin: 3 }]`
    - `formatCountdown(totalSeconds) -> string` (`"MM:SS"`)
    - `loadPomodoroHistory(storage) -> Record<dateKey, { minutes: number, sessions: number, lastTarget: string }>`
    - `recordPomodoroSession(dateKey, minutes, targetLabel, storage) -> { minutes: number, sessions: number, lastTarget: string }`
  - `catPetBus.js`: thêm event `'pomodoro_start'`, `'pomodoro_stop'`, `'pomodoro_complete'` với cờ `focusActive: boolean` để `CursorCatPet` đeo kính học tập trong suốt phiên Pomodoro.
  - `App.jsx` truyền `todayFocusMinutes`, `onPomodoroComplete` (dùng ở Task 5 cho Today Strip & tự động tick Nhật ký).

- [ ] **Step 1: Viết test thất bại cho `pomodoroService.js`**

Tạo `src/services/productivityPhase2.test.js`:
```js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  POMODORO_PRESETS,
  formatCountdown,
  loadPomodoroHistory,
  recordPomodoroSession,
} from './pomodoroService.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe('Phase 2: Pomodoro service', () => {
  it('formats countdown cleanly and accumulates daily focus sessions safely', () => {
    assert.equal(POMODORO_PRESETS.length, 3);
    assert.equal(formatCountdown(1500), '25:00');
    assert.equal(formatCountdown(65), '01:05');
    assert.equal(formatCountdown(-5), '00:00');

    const store = createMemoryStorage();
    const s1 = recordPomodoroSession('2026-12-24', 25, 'Ôn TOEIC Part 5', store);
    assert.equal(s1.minutes, 25);
    assert.equal(s1.sessions, 1);

    const s2 = recordPomodoroSession('2026-12-24', 15, 'Làm báo cáo nhóm', store);
    assert.equal(s2.minutes, 40);
    assert.equal(s2.sessions, 2);
    assert.equal(loadPomodoroHistory(store)['2026-12-24'].lastTarget, 'Làm báo cáo nhóm');
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**

Run: `node --test src/services/productivityPhase2.test.js`
Expected: FAIL vì chưa có `pomodoroService.js`.

- [ ] **Step 3: Cài đặt `pomodoroService.js`, `PomodoroWidget.jsx`, tích hợp Header & Bé mèo đeo kính học tập**

- Trong `src/services/pomodoroService.js`: cài đầy đủ các hàm trên (key `localStorage`: `'study_tracker_pomodoro_v1'`, mặc định dùng `globalThis.localStorage` khi không truyền `storage`).
- Trong `src/components/PomodoroWidget.jsx` & `src/styles/pomodoro.css`:
  - Nút gọn trên Header (icon `Timer`; khi đang chạy hiện `MM:SS` màu nổi bật + vòng tiến độ mảnh).
  - Bấm mở popover 3D kính mờ: chọn preset (`25/5`, `50/10`, `15/3`), chọn mục tiêu (*Học Tiếng Anh / TOEIC*, *Đọc sách*, *Kiến thức mới*, hoặc chọn trực tiếp 1 công việc chưa hoàn thành trong `tasks`), nút Bắt đầu / Tạm dừng / Kết thúc sớm, nút bật/tắt chuông nhẹ (tắt mặc định), thống kê số phiên & số phút tập trung hôm nay.
  - Dùng `endTimestamp` thay vì chỉ trừ 1 giây bằng `setInterval` để đồng hồ không bị lệch khi tab trình duyệt chạy nền.
  - Khi kết thúc 1 phiên học: lưu lịch sử qua `recordPomodoroSession`, gọi `onSessionComplete({ minutes, targetType, targetLabel })`, bắn `emitCatPet('pomodoro_complete', { minutes })`, chuyển sang đếm giờ nghỉ ngắn.
- Trong `src/services/catPetBus.js` & `src/components/CursorCatPet.jsx`:
  - Thêm trạng thái `isFocusing` (bật khi nhận `pomodoro_start`, tắt khi `pomodoro_stop`/`pomodoro_complete`): vẽ cặp kính tròn dễ thương lên SVG bé mèo và hiện bong bóng cổ vũ nhẹ lúc bắt đầu & chúc mừng lúc hoàn thành.
- Gắn `PomodoroWidget` vào `Header.jsx` (cạnh nút Mèo/Theme) và nối state từ `App.jsx`.

- [ ] **Step 4: Chạy test & build**

Run: `node --test src/services/productivityPhase2.test.js ; npm run build`
Expected: PASS & build thành công.

- [ ] **Step 5: Commit**

```bash
git add src/services/pomodoroService.js src/components/PomodoroWidget.jsx src/styles/pomodoro.css src/components/Header.jsx src/services/catPetBus.js src/components/CursorCatPet.jsx src/styles/cat-pet.css src/App.jsx src/services/productivityPhase2.test.js
git commit -m "Add task-linked Pomodoro focus timer with studying cat pet mode"
```

---

### Task 5: Liên Kết Tự Động Giữa 3 Tab & Dải Tổng Quan "Hôm Nay" (Today Strip)

**Files:**
- Create: `src/services/dailyBridgeService.js`
- Create: `src/components/TodaySummaryStrip.jsx`
- Modify: `src/App.jsx`
- Modify: `src/components/vocab/VocabSection.jsx`
- Modify: `src/services/productivityPhase2.test.js`
- Modify: `src/styles/app.css`

**Interfaces:**
- Consumes: `getDueWords` (`vocabSrs.js`), `loadWordsWithCleanup` (`vocabStorage.js`), `storageService` (`storageService.js`), `formatDateKey` (`dateUtils.js`), `TASK_STATUS` (`taskService.js`).
- Produces:
  - `src/services/dailyBridgeService.js`:
    - `DAILY_ENGLISH_WORD_THRESHOLD = 5`
    - `recordDailyVocabActivity(dateKey, eventType: 'word_added' | 'quiz_completed' | 'pomodoro_english', storage) -> { wordsAdded: number, quizzesCompleted: number, pomodoroEnglishDone: boolean, autoCheckedDismissed: boolean }`
    - `markAutoCheckDismissed(dateKey, storage) -> void` (khi người dùng bấm "Hoàn tác" thì không tự động tick lại trong ngày đó)
    - `shouldAutoCheckEnglishHabit(dayRecord, activity) -> boolean`
  - `src/components/TodaySummaryStrip.jsx`: nhận `{ dueVocabCount, todayTasksCount, overdueTasksCount, todayFocusMinutes, todayEnglishDone, onGoSrsReview, onGoTasks, onOpenPomodoro }`.

- [ ] **Step 1: Viết test thất bại cho luật liên kết tự động sang Nhật ký**

Bổ sung vào `src/services/productivityPhase2.test.js`:
```js
import {
  DAILY_ENGLISH_WORD_THRESHOLD,
  recordDailyVocabActivity,
  markAutoCheckDismissed,
  shouldAutoCheckEnglishHabit,
} from './dailyBridgeService.js';

describe('Phase 2: Daily 3-tab automation bridge', () => {
  it('auto-checks English habit after 5 added words or 1 quiz, and respects undo dismissal', () => {
    const store = createMemoryStorage();
    const emptyDay = { knowledge: false, english: false, reading: false };

    for (let i = 0; i < DAILY_ENGLISH_WORD_THRESHOLD - 1; i += 1) {
      const act = recordDailyVocabActivity('2026-12-24', 'word_added', store);
      assert.equal(shouldAutoCheckEnglishHabit(emptyDay, act), false);
    }

    const fifth = recordDailyVocabActivity('2026-12-24', 'word_added', store);
    assert.equal(shouldAutoCheckEnglishHabit(emptyDay, fifth), true);
    assert.equal(shouldAutoCheckEnglishHabit({ ...emptyDay, english: true }, fifth), false);

    markAutoCheckDismissed('2026-12-24', store);
    const afterQuiz = recordDailyVocabActivity('2026-12-24', 'quiz_completed', store);
    assert.equal(shouldAutoCheckEnglishHabit(emptyDay, afterQuiz), false);
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**

Run: `node --test src/services/productivityPhase2.test.js`
Expected: FAIL vì chưa có `dailyBridgeService.js`.

- [ ] **Step 3: Cài đặt `dailyBridgeService.js`, `TodaySummaryStrip.jsx`, và đấu nối vào `App.jsx` & `VocabSection.jsx`**

- Trong `src/services/dailyBridgeService.js`: lưu theo key `'study_tracker_daily_bridge_v1'`, giữ gọn tối đa 14 ngày gần nhất.
- Trong `VocabSection.jsx`: thêm prop callback `onVocabActivity(eventType)` và `onDueCountChange(count)`, gọi `onVocabActivity('word_added')` khi lưu từ thành công và `onVocabActivity('quiz_completed')` khi hoàn thành bài trắc nghiệm (ở `VocabQuizView` gọi `onQuizComplete`). Nhận thêm prop `externalSrsLaunchSeq` để khi người dùng bấm từ Today Strip trên tab Nhật ký sẽ nhảy sang tab Sổ từ vựng và mở thẳng ôn SRS.
- Trong `App.jsx`:
  - Khi nhận `onVocabActivity` hoặc `onPomodoroComplete` (mục tiêu Tiếng Anh), gọi `recordDailyVocabActivity`; nếu `shouldAutoCheckEnglishHabit` trả về `true`, gọi `storageService.updateDayData(todayKey, { english: true })` và hiện Toast thông báo kèm nút **"Hoàn tác"** (nếu bấm hoàn tác: bỏ tick `english` và gọi `markAutoCheckDismissed`).
  - Render `<TodaySummaryStrip />` ở đầu tab `diary` (ngay trên `<StatsOverview />`): 3 thẻ gọn đồng bộ giao diện kính mờ + 3D tilt:
    1. **Từ sắp quên hôm nay** (`dueVocabCount` từ) → bấm nhảy thẳng sang ôn SRS.
    2. **Việc nhóm cần xử lý** (`todayTasksCount` hôm nay / `overdueTasksCount` quá hạn) → bấm sang tab Giao việc nhóm.
    3. **Tập trung hôm nay** (`todayFocusMinutes` phút Pomodoro) → bấm mở nhanh widget Pomodoro.

- [ ] **Step 4: Chạy test & build**

Run: `node --test src/services/productivityPhase2.test.js ; npm run build`
Expected: PASS & build thành công.

- [ ] **Step 5: Commit**

```bash
git add src/services/dailyBridgeService.js src/components/TodaySummaryStrip.jsx src/App.jsx src/components/vocab/VocabSection.jsx src/components/vocab/VocabQuizView.jsx src/styles/app.css src/services/productivityPhase2.test.js
git commit -m "Link Vocab, Pomodoro, and Tasks with Diary Today Strip and auto habit check"
```

---

### Task 6: Cấu Hình PWA (Cài Như App Trên Điện Thoại & Máy Tính) + Service Worker An Toàn

**Files:**
- Create: `public/manifest.webmanifest`
- Create: `public/sw.js`
- Create: `public/icon-192.svg`
- Create: `public/icon-512.svg`
- Modify: `index.html`
- Modify: `src/main.jsx`
- Modify: `src/components/Header.jsx`
- Modify: `src/App.jsx`

**Interfaces:**
- Consumes: `public/favicon.svg`, `beforeinstallprompt` browser event.
- Produces:
  - PWA manifest hợp lệ tại `/manifest.webmanifest`.
  - Service Worker tại `/sw.js` đăng ký trong `src/main.jsx` (chỉ trong production build `import.meta.env.PROD` để không làm phiền HMR khi dev).
  - Nút `"Cài App"` xuất hiện gọn trong `Header.jsx` khi trình duyệt phát `beforeinstallprompt` và ẩn đi sau khi đã cài (`appinstalled`).

- [ ] **Step 1: Tạo `public/icon-192.svg`, `public/icon-512.svg` và `public/manifest.webmanifest`**

- Tạo biểu tượng ứng dụng SVG sắc nét theo bảng màu Emerald-Teal-Violet của app (`#0f766e` → `#7c3aed`).
- Trong `public/manifest.webmanifest`:
  - `"name": "Nhật Ký Học Tập & Sổ Từ Vựng"`
  - `"short_name": "Nhật Ký Học"`
  - `"lang": "vi"`, `"start_url": "/"`, `"scope": "/"`, `"display": "standalone"`, `"background_color": "#0b1120"`, `"theme_color": "#0f766e"`
  - Khai báo `icons` với `icon-192.svg` (`192x192`, `image/svg+xml`, `any maskable`) và `icon-512.svg` (`512x512`, `image/svg+xml`, `any maskable`).

- [ ] **Step 2: Viết `public/sw.js` an toàn (xử lý Review Focus #4)**

- Đặt `CACHE_NAME = 'nhatkyhoctap-shell-v1'`.
- `install`: pre-cache `'/'`, `'/manifest.webmanifest'`, `'/favicon.svg'`, gọi `self.skipWaiting()`.
- `activate`: xóa mọi cache cũ khác `CACHE_NAME`, gọi `self.clients.claim()`.
- `fetch`:
  - **Bỏ qua hoàn toàn** nếu `request.method !== 'GET'` hoặc `url.origin !== self.location.origin` (đảm bảo không bao giờ can thiệp Firebase Auth/RTDB/Firestore, Google Fonts, hay Dictionary API).
  - **Network-first** cho `request.mode === 'navigate'` (HTML) để mọi lần deploy Vercel mới hiển thị ngay lập tức; chỉ dùng bản cache khi ngoại tuyến.
  - **Stale-while-revalidate** cho tài nguyên tĩnh cùng origin (`/assets/*`, `.svg`, `.webmanifest`).

- [ ] **Step 3: Cập nhật `index.html`, `src/main.jsx`, `App.jsx` & `Header.jsx`**

- Trong `index.html`: thêm `<link rel="manifest" href="/manifest.webmanifest" />`, `<link rel="apple-touch-icon" href="/icon-192.svg" />`, `<meta name="apple-mobile-web-app-capable" content="yes" />`, `<meta name="apple-mobile-web-app-title" content="Nhật Ký Học" />`.
- Trong `src/main.jsx`: đăng ký `navigator.serviceWorker.register('/sw.js')` bên trong `if (import.meta.env.PROD && 'serviceWorker' in navigator)` sau sự kiện `window.load`.
- Trong `src/App.jsx` & `src/components/Header.jsx`: lắng nghe `beforeinstallprompt` (gọi `e.preventDefault()`, lưu vào state `deferredInstallPrompt`) và `appinstalled`; hiển thị nút nhỏ `"Cài App"` (icon `Smartphone`) chỉ khi `deferredInstallPrompt` sẵn sàng.

- [ ] **Step 4: Chạy toàn bộ test, build & kiểm thử trình duyệt (Mốc kết thúc Giai đoạn 2 — Ưu tiên 3)**

Run: `node --test src/services/vocab.test.js src/services/vocabPhase1.test.js src/services/productivityPhase2.test.js ; npm run build`
Expected: Tất cả unit test PASS, `dist/manifest.webmanifest` và `dist/sw.js` tồn tại sau build. Chạy `vite preview` QA trình duyệt: kiểm tra Pomodoro đếm giờ + bé mèo đeo kính, hoàn thành bài quiz/5 từ tự động tick "Học Tiếng Anh" + thử nút "Hoàn tác", kiểm tra Today Strip nhảy đúng tab, kiểm tra Manifest hợp lệ & Service Worker active không lỗi console.

- [ ] **Step 5: Commit Giai đoạn 2**

```bash
git add public/manifest.webmanifest public/sw.js public/icon-192.svg public/icon-512.svg index.html src/main.jsx src/App.jsx src/components/Header.jsx
git commit -m "Add PWA manifest, network-first service worker, and install app prompt"
```

---

# Giai đoạn 3 — Ưu tiên 2: Tăng Tốc Nhập Liệu & Thanh Lệnh Toàn Cục `Ctrl + K`

### Task 7: Nhập Nhanh Nhiều Từ (Bulk Import) & Bóc Từ Từ Đoạn Văn / Email (Text Extractor)

**Files:**
- Create: `src/services/vocabBulk.js`
- Create: `src/components/vocab/VocabBulkImportModal.jsx`
- Create: `src/components/vocab/VocabTextReaderModal.jsx`
- Create: `src/services/vocabPhase3.test.js`
- Modify: `src/components/vocab/VocabWordsView.jsx`
- Modify: `src/components/vocab/VocabSection.jsx`
- Modify: `src/styles/vocab.css`

**Interfaces:**
- Consumes: `normalizeText`, `getWordDedupKey`, `findWordsBySpelling` (`vocabUtils.js`); `lookupDictionaryEntry` (`dictionaryService.js`); `ASSIGNABLE_TOEIC_PARTS`, `PART_OF_SPEECH_LIST` (`vocabConstants.js`).
- Produces:
  - `src/services/vocabBulk.js`:
    - `parseBulkVocabInput(rawText, { defaultPos = 'noun', defaultPart = 'part5', existingWords = [] } = {}) -> { entries: Array<{ lineNumber, word, meaning, example, partOfSpeech, part, isDuplicate, duplicateReason }>, invalidLines: Array<{ lineNumber, raw }> }`
    - `tokenizePassageWithVocab(passageText, savedWords) -> Array<{ id: string, text: string, tokens: Array<{ text: string, isWord: boolean, normalized: string, matches: Word[] }> }>` (chia đoạn văn thành từng câu; trong mỗi câu tách từ tiếng Anh và gắn mảng `matches` từ kho người dùng).
  - `VocabSection` cung cấp `onBulkAddWords(entries) -> { addedCount, skippedCount }` cho `VocabWordsView` để thêm nguyên lô chỉ trong 1 lần cập nhật state/cloud + kích hoạt bé mèo chúc mừng 1 lần.

- [ ] **Step 1: Viết test thất bại cho `parseBulkVocabInput` và `tokenizePassageWithVocab` (bao gồm Review Focus #5)**

Tạo `src/services/vocabPhase3.test.js`:
```js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBulkVocabInput,
  tokenizePassageWithVocab,
} from './vocabBulk.js';

describe('Phase 3: Bulk vocab import & passage text extractor', () => {
  it('parses hyphen, colon, tab (Excel), and optional example lines while flagging duplicates and malformed lines', () => {
    const existing = [{ id: '1', word: 'invoice', partOfSpeech: 'noun', part: 'part5', meaning: 'hóa đơn' }];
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

    assert.equal(res.entries[1].word, 'budget');
    assert.equal(res.entries[1].meaning, 'ngân sách');
    assert.equal(res.entries[1].example, 'We approved the budget.');
    assert.equal(res.entries[1].isDuplicate, false);

    assert.equal(res.entries[2].word, 'co-worker');
    assert.equal(res.entries[2].meaning, 'đồng nghiệp - bạn cùng phòng');
    assert.equal(res.entries[2].example, 'My co-worker helped me.');

    assert.equal(res.entries[3].isDuplicate, true);
    assert.equal(res.entries[3].duplicateReason, 'in-batch');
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
    const matchedWords = sentences[0].tokens
      .filter((t) => t.matches.length > 0)
      .map((t) => t.normalized);
    assert.deepEqual(matchedWords, ['negotiate', 'contract']);
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**

Run: `node --test src/services/vocabPhase3.test.js`
Expected: FAIL vì chưa có `vocabBulk.js`.

- [ ] **Step 3: Cài đặt `vocabBulk.js`, `VocabBulkImportModal.jsx`, `VocabTextReaderModal.jsx` và gắn vào `VocabWordsView.jsx` + `VocabSection.jsx`**

- Trong `src/services/vocabBulk.js`:
  - `parseBulkVocabInput`: tách từng dòng, bỏ qua dòng trắng; ưu tiên tách bằng `\t` (Excel/Sheets: 2 hoặc 3 cột `word`, `meaning`, `example`), nếu không có tab thì tách phần `| example` ở cuối rồi tách `word` và `meaning` bằng dấu phân tách đầu tiên (` - `, ` – `, `: `, hoặc ` -`/`- ` không cắt từ ghép như `co-worker`). Kiểm tra trùng theo `getWordDedupKey` với cả `existingWords` lẫn các dòng trước trong cùng lô.
  - `tokenizePassageWithVocab`: chia câu theo `.`, `!`, `?`, xuống dòng; trong từng câu tách token bằng regex giữ nguyên dấu câu (`/[A-Za-z]+(?:['’-][A-Za-z]+)*/g`), tra theo `normalizeText` qua Map từ kho `savedWords`.
- Trong `VocabBulkImportModal.jsx`:
  - Khung dán văn bản có hướng dẫn ngắn ví dụ (`word - nghĩa`, copy trực tiếp 2–3 cột từ Excel), bộ chọn Loại từ & Part mặc định (mặc định là Part đang mở), bảng xem trước trực tiếp (hiển thị nhãn xanh *"Mới"*, nhãn vàng *"Đã trùng — sẽ bỏ qua"*, và dòng lỗi định dạng), cho phép sửa loại từ từng dòng hoặc bỏ chọn dòng rồi bấm **"Lưu X từ vào Part Y"**.
- Trong `VocabTextReaderModal.jsx`:
  - Khung dán đoạn đọc TOEIC Part 7 hoặc email công việc + nút **"Phân tích đoạn văn"**.
  - Hiển thị đoạn văn đã tô màu: từ **đã có trong sổ** tô xanh nổi bật (bấm/hover hiện thẻ nghĩa tiếng Việt + Part + nút loa phát âm); từ **chưa lưu** bấm 1 chạm là mở ngay khung lưu nhanh bên cạnh điền sẵn **Từ tiếng Anh**, **Câu chứa từ đó làm Câu ví dụ**, nút **"Tự điền IPA"** và ô nhập **Nghĩa tiếng Việt** → nhấn `Enter` lưu thẳng vào Part đang chọn và từ trong đoạn văn lập tức chuyển màu xanh đã lưu!
- Trong `VocabWordsView.jsx`: thêm 2 nút gọn trên tiêu đề khung thêm từ: **"Nhập nhiều từ"** và **"Bóc từ đoạn văn"**.

- [ ] **Step 4: Chạy test & build**

Run: `node --test src/services/vocabPhase3.test.js ; npm run build`
Expected: PASS & build thành công.

- [ ] **Step 5: Commit**

```bash
git add src/services/vocabBulk.js src/components/vocab/VocabBulkImportModal.jsx src/components/vocab/VocabTextReaderModal.jsx src/components/vocab/VocabWordsView.jsx src/components/vocab/VocabSection.jsx src/styles/vocab.css src/services/vocabPhase3.test.js
git commit -m "Add bulk vocabulary import and passage/email word extractor modals"
```

---

### Task 8: Thanh Tìm Kiếm & Thao Tác Nhanh Toàn Cục `Ctrl + K` (Command Palette)

**Files:**
- Create: `src/services/commandPaletteSearch.js`
- Create: `src/components/CommandPalette.jsx`
- Create: `src/styles/command-palette.css`
- Modify: `src/App.jsx`
- Modify: `src/components/Header.jsx`
- Modify: `src/components/vocab/VocabSection.jsx`
- Modify: `src/services/vocabPhase3.test.js`

**Interfaces:**
- Consumes: `normalizeText` (`vocabUtils.js`), `speakWord` (`speechService.js`), `loadWordsWithCleanup` & `loadVocabNotes` (`vocabStorage.js`), `PART_OF_SPEECH_MAP`, `TOEIC_PART_MAP` (`vocabConstants.js`).
- Produces:
  - `src/services/commandPaletteSearch.js`:
    - `searchCommandPalette(query, { words = [], notes = [], tasks = [], dueCount = 0 } = {}) -> { actions: ActionItem[], words: Word[], notes: Note[], tasks: Task[] }`
  - `src/components/CommandPalette.jsx`: modal toàn cục mở bằng `Ctrl + K` / `Cmd + K` hoặc nút kính lúp trên `Header.jsx`, cho phép:
    - Tra ngay kho từ vựng (hiện nghĩa, IPA, badge Part, nút loa nghe ngay trong hộp lệnh).
    - Tìm nhanh ghi chú & công việc nhóm.
    - Chạy lệnh nhanh: **Thêm từ mới nhanh ngay trong hộp lệnh** (lưu trực tiếp không cần rời tab Giao việc/Nhật ký), **Ôn SRS hôm nay**, **Mở Pomodoro**, **Chuyển tab**, **Đổi Sáng/Tối**.

- [ ] **Step 1: Viết test thất bại cho `searchCommandPalette`**

Bổ sung vào `src/services/vocabPhase3.test.js`:
```js
import { searchCommandPalette } from './commandPaletteSearch.js';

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
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**

Run: `node --test src/services/vocabPhase3.test.js`
Expected: FAIL vì chưa có `commandPaletteSearch.js`.

- [ ] **Step 3: Cài đặt `commandPaletteSearch.js`, `CommandPalette.jsx`, `command-palette.css` và tích hợp vào `App.jsx` + `Header.jsx` + `VocabSection.jsx`**

- Trong `src/services/commandPaletteSearch.js`: chuẩn hóa tìm kiếm không phân biệt hoa thường, xếp hạng từ bắt đầu đúng tiền tố (`startsWith`) lên trước chứa bên trong (`includes`), giới hạn tối đa 6 từ / 4 ghi chú / 4 công việc mỗi truy vấn để danh sách luôn gọn và phản hồi tức thì.
- Trong `src/components/CommandPalette.jsx`:
  - Lắng nghe phím `↑`/`↓` di chuyển con trỏ chọn, `Enter` thực thi mục đang chọn, `Esc` đóng hộp lệnh và trả focus về phần tử trước đó.
  - Chế độ con **Thêm từ nhanh** ngay trong hộp lệnh: nhập Từ tiếng Anh + Loại từ + Part + Nghĩa tiếng Việt → lưu vào `localStorage` theo `currentUser?.uid`, cập nhật `vocabCount` & đồng bộ cloud qua event/callback về `VocabSection` (hoặc lưu thẳng qua `saveRemoteVocabData` khi đang ở tab khác), kích hoạt bé mèo khen ngay tại chỗ!
- Trong `src/App.jsx` & `src/components/Header.jsx`:
  - Đăng ký phím tắt toàn cục `(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'` (gọi `e.preventDefault()`, bật/tắt `CommandPalette`).
  - Thêm nút tìm kiếm nhỏ có huy hiệu `Ctrl K` trên `Header.jsx` (chỉ hiện chữ `Ctrl K` trên desktop, hiện icon kính lúp gọn trên mobile).

- [ ] **Step 4: Chạy toàn bộ test, build, QA trình duyệt toàn diện & Deploy Production**

Run: `node --test src/services/vocab.test.js src/services/vocabPhase1.test.js src/services/productivityPhase2.test.js src/services/vocabPhase3.test.js ; npm run build`
Expected: 100% unit test PASS, `vite build` sạch sẽ.
QA trình duyệt end-to-end (Light + Dark mode, 0 lỗi console):
1. Kiểm tra Nhập nhiều từ (Excel/hyphen + cảnh báo trùng) và Bóc từ từ đoạn văn (tô xanh từ đã biết, click lưu từ mới kèm câu ví dụ).
2. Nhấn `Ctrl + K` từ tab Nhật ký & Giao việc nhóm → tra từ vừa thêm + nghe phát âm + thêm nhanh 1 từ mới ngay trong hộp lệnh + xác nhận từ xuất hiện bên Sổ Từ Vựng.
3. Kiểm tra lại toàn bộ 3 giai đoạn không ảnh hưởng tính năng cũ.
4. Push GitHub `origin main` và deploy lên `https://nhatkyhoctapne.vercel.app/` kiểm tra trạng thái `READY`.

- [ ] **Step 5: Commit Giai đoạn 3**

```bash
git add src/services/commandPaletteSearch.js src/components/CommandPalette.jsx src/styles/command-palette.css src/App.jsx src/components/Header.jsx src/components/vocab/VocabSection.jsx src/services/vocabPhase3.test.js
git commit -m "Add global Ctrl+K command palette with instant vocab lookup and quick add"
```
