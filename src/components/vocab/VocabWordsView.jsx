import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BookOpenText,
  Check,
  Clock,
  Layers,
  ListPlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { create3DTiltHandlers } from '../../hooks/use3DTilt';
import { lookupDictionaryEntry } from '../../services/dictionaryService';
import { speakWord, stopSpeech } from '../../services/speechService';
import { getSrsBadgeMeta, isWordDueForReview } from '../../services/vocabSrs';
import {
  ASSIGNABLE_TOEIC_PARTS,
  PART_OF_SPEECH_LIST,
  PART_OF_SPEECH_MAP,
  TOEIC_PART_MAP,
  VALID_ASSIGNABLE_TOEIC_PARTS,
} from '../../services/vocabConstants';
import { loadVocabFormPrefs, saveVocabFormPrefs } from '../../services/vocabStorage';
import {
  filterWords,
  findDuplicateWord,
  findWordsBySpelling,
  normalizeText,
} from '../../services/vocabUtils';
import VocabBulkImportModal from './VocabBulkImportModal';
import VocabConfirmDialog from './VocabConfirmDialog';
import VocabTextReaderModal from './VocabTextReaderModal';

export default function VocabWordsView({
  words,
  activeSection,
  onSelectSection,
  partCounts,
  focusSignal,
  onAddWord,
  onBulkAddWords,
  onUpdateWord,
  onDeleteWord,
}) {
  const wordInputRef = useRef(null);
  const meaningInputRef = useRef(null);
  const cardRefs = useRef(new Map());
  const lookupReqSeqRef = useRef(0);
  const speakReqSeqRef = useRef(0);
  const playingTimerRef = useRef(null);
  const exampleRef = useRef('');
  const phoneticRef = useRef('');
  const lastAutoPhoneticRef = useRef('');

  const initialPrefs = useMemo(() => loadVocabFormPrefs(), []);

  const [word, setWord] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState(initialPrefs.partOfSpeech);
  const [formPart, setFormPart] = useState(initialPrefs.part);
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');
  const [phonetic, setPhonetic] = useState('');
  const [audioUs, setAudioUs] = useState('');
  const [audioUk, setAudioUk] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupNotice, setLookupNotice] = useState(null);
  const [playingKey, setPlayingKey] = useState(null);

  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState(null);
  const [duplicateBlocked, setDuplicateBlocked] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [posFilter, setPosFilter] = useState('all');
  const [dueOnlyFilter, setDueOnlyFilter] = useState(false);
  const [deletingWord, setDeletingWord] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);

  useEffect(() => {
    exampleRef.current = example;
  }, [example]);

  useEffect(() => {
    phoneticRef.current = phonetic;
  }, [phonetic]);

  useEffect(() => {
    return () => {
      lookupReqSeqRef.current += 1;
      speakReqSeqRef.current += 1;
      if (playingTimerRef.current) {
        window.clearTimeout(playingTimerRef.current);
        playingTimerRef.current = null;
      }
      stopSpeech();
    };
  }, []);

  // Sync formPart when activeSection changes from top tiles or 3D crystal click
  useEffect(() => {
    if (!editingId && VALID_ASSIGNABLE_TOEIC_PARTS.has(activeSection)) {
      setFormPart(activeSection);
      saveVocabFormPrefs({ partOfSpeech, part: activeSection });
    }
  }, [activeSection, editingId, partOfSpeech]);

  useEffect(() => {
    if (focusSignal > 0) {
      wordInputRef.current?.focus();
    }
  }, [focusSignal]);

  useEffect(() => {
    if (!feedbackBanner) return;
    const timer = window.setTimeout(() => setFeedbackBanner(null), 2600);
    return () => window.clearTimeout(timer);
  }, [feedbackBanner]);

  const tileTiltHandlers = useMemo(() => create3DTiltHandlers(8), []);
  const cardTiltHandlers = useMemo(() => create3DTiltHandlers(5), []);

  const duplicateMatch = useMemo(
    () => findDuplicateWord(words, word, partOfSpeech, editingId || undefined),
    [words, word, partOfSpeech, editingId]
  );

  // Instant lookup: find ALL existing entries matching the typed English spelling (any POS!)
  const sameSpellingMatches = useMemo(
    () => findWordsBySpelling(words, word, editingId || undefined),
    [words, word, editingId]
  );

  const otherPosMatches = useMemo(() => {
    if (!duplicateMatch) return sameSpellingMatches;
    return sameSpellingMatches.filter((item) => item.id !== duplicateMatch.id);
  }, [sameSpellingMatches, duplicateMatch]);

  useEffect(() => {
    if (!duplicateMatch) setDuplicateBlocked(false);
  }, [duplicateMatch]);

  const sectionWords = useMemo(
    () => filterWords(words, '', 'all', activeSection),
    [words, activeSection]
  );

  const dueCountInScope = useMemo(
    () => sectionWords.filter((item) => isWordDueForReview(item)).length,
    [sectionWords]
  );

  const filteredWords = useMemo(() => {
    const base = filterWords(words, searchQuery, posFilter, activeSection);
    return dueOnlyFilter ? base.filter((item) => isWordDueForReview(item)) : base;
  }, [words, searchQuery, posFilter, activeSection, dueOnlyFilter]);

  const isInsideSpecificPart = VALID_ASSIGNABLE_TOEIC_PARTS.has(activeSection);
  const effectiveAddPart = isInsideSpecificPart
    ? activeSection
    : VALID_ASSIGNABLE_TOEIC_PARTS.has(formPart)
      ? formPart
      : 'part1';

  const showPartDropdownInForm = Boolean(editingId) || !isInsideSpecificPart;

  const handleTileSelect = (nextSection) => {
    onSelectSection(nextSection);
    setDuplicateBlocked(false);
    if (VALID_ASSIGNABLE_TOEIC_PARTS.has(nextSection) && !editingId) {
      setFormPart(nextSection);
      saveVocabFormPrefs({ partOfSpeech, part: nextSection });
      window.requestAnimationFrame(() => {
        wordInputRef.current?.focus();
      });
    }
  };

  const handlePosChange = (nextPos) => {
    setPartOfSpeech(nextPos);
    if (!editingId) {
      saveVocabFormPrefs({ partOfSpeech: nextPos, part: effectiveAddPart });
    }
  };

  const handleFormPartChange = (nextPart) => {
    setFormPart(nextPart);
    if (!editingId && VALID_ASSIGNABLE_TOEIC_PARTS.has(nextPart)) {
      saveVocabFormPrefs({ partOfSpeech, part: nextPart });
    }
  };

  const clearTextFieldsAndFocus = () => {
    lookupReqSeqRef.current += 1;
    setLookupLoading(false);
    setLookupNotice(null);
    setWord('');
    setMeaning('');
    setExample('');
    phoneticRef.current = '';
    lastAutoPhoneticRef.current = '';
    setPhonetic('');
    setAudioUs('');
    setAudioUk('');
    setFormError(null);
    setDuplicateBlocked(false);
    wordInputRef.current?.focus();
  };

  const exitEditModeAndFocus = () => {
    lookupReqSeqRef.current += 1;
    setLookupLoading(false);
    setLookupNotice(null);
    const savedPrefs = loadVocabFormPrefs();
    setEditingId(null);
    setWord('');
    setMeaning('');
    setExample('');
    phoneticRef.current = '';
    lastAutoPhoneticRef.current = '';
    setPhonetic('');
    setAudioUs('');
    setAudioUk('');
    setPartOfSpeech(savedPrefs.partOfSpeech);
    setFormPart(isInsideSpecificPart ? activeSection : savedPrefs.part);
    setFormError(null);
    setDuplicateBlocked(false);
    wordInputRef.current?.focus();
  };

  const handleSpeak = async (text, accent, audioUrl, key) => {
    const cleanText = String(text ?? '').trim();
    if (!cleanText) return;
    const reqSeq = ++speakReqSeqRef.current;
    if (playingTimerRef.current) {
      window.clearTimeout(playingTimerRef.current);
      playingTimerRef.current = null;
    }
    setPlayingKey(key);
    const result = await speakWord(cleanText, { accent, audioUrl });
    if (reqSeq !== speakReqSeqRef.current) return;
    if (result === 'unsupported') {
      setFeedbackBanner('Trình duyệt này chưa hỗ trợ phát âm tự động.');
    }
    if (playingTimerRef.current) {
      window.clearTimeout(playingTimerRef.current);
      playingTimerRef.current = null;
    }
    playingTimerRef.current = window.setTimeout(() => {
      if (reqSeq !== speakReqSeqRef.current) return;
      setPlayingKey((prev) => (prev === key ? null : prev));
      playingTimerRef.current = null;
    }, 900);
  };

  const handleAutoFillIpa = async () => {
    const cleanWord = word.trim();
    if (!cleanWord) {
      setLookupNotice({
        type: 'warn',
        text: 'Hãy nhập từ tiếng Anh trước khi tự điền IPA.',
      });
      wordInputRef.current?.focus();
      return;
    }

    const reqSeq = ++lookupReqSeqRef.current;
    const initialPhonetic = phoneticRef.current;
    setLookupLoading(true);
    setLookupNotice(null);

    const result = await lookupDictionaryEntry(cleanWord);
    if (reqSeq !== lookupReqSeqRef.current) return;
    setLookupLoading(false);

    if (!result.ok) {
      setLookupNotice({
        type: 'warn',
        text:
          result.reason === 'not_found'
            ? 'Chưa tìm thấy từ này trong từ điển — bạn vẫn có thể nhập tay bình thường.'
            : 'Không kết nối được từ điển (hoặc quá thời gian) — bạn vẫn có thể nhập tay bình thường.',
      });
      return;
    }

    const filledParts = [];
    if (result.phonetic && phoneticRef.current === initialPhonetic) {
      phoneticRef.current = result.phonetic;
      lastAutoPhoneticRef.current = result.phonetic;
      setPhonetic(result.phonetic);
      filledParts.push('IPA');
    }
    if (result.audioUs) {
      setAudioUs(result.audioUs);
    }
    if (result.audioUk) {
      setAudioUk(result.audioUk);
    }
    if (result.audioUs || result.audioUk) {
      filledParts.push('phát âm');
    }
    // Only fill example if still empty; never overwrite user-entered text or remembered POS dropdown
    if (!exampleRef.current.trim() && result.suggestedExample) {
      setExample((prev) => (!prev.trim() ? result.suggestedExample : prev));
      filledParts.push('ví dụ');
    }

    const posHint =
      result.suggestedPos && PART_OF_SPEECH_MAP[result.suggestedPos]
        ? ` (gợi ý loại từ: ${PART_OF_SPEECH_MAP[result.suggestedPos].label})`
        : '';

    if (filledParts.length > 0) {
      setLookupNotice({
        type: 'success',
        text: `Đã tự điền ${filledParts.join(', ')}${posHint}.`,
      });
    } else {
      setLookupNotice({
        type: 'info',
        text: `Tìm thấy từ nhưng chưa có IPA/audio${posHint} — nút loa vẫn đọc bằng giọng trình duyệt.`,
      });
    }
  };

  const handleCancelDuplicate = () => {
    if (editingId) {
      exitEditModeAndFocus();
    } else {
      clearTextFieldsAndFocus();
    }
  };

  const scrollToWordCard = (id) => {
    window.requestAnimationFrame(() => {
      const el = cardRefs.current.get(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError(null);

    const cleanWord = word.trim();
    const cleanMeaning = meaning.trim();
    const cleanExample = example.trim();

    if (!cleanWord) {
      setFormError('Vui lòng nhập từ tiếng Anh.');
      wordInputRef.current?.focus();
      return;
    }
    if (!cleanMeaning) {
      setFormError('Vui lòng nhập nghĩa tiếng Việt.');
      meaningInputRef.current?.focus();
      return;
    }

    if (duplicateMatch) {
      setDuplicateBlocked(true);
      const isVisible = filteredWords.some((item) => item.id === duplicateMatch.id);
      if (!isVisible) {
        setSearchQuery('');
        setPosFilter('all');
        setDueOnlyFilter(false);
        if (activeSection !== 'all' && activeSection !== duplicateMatch.part) {
          onSelectSection(duplicateMatch.part);
        }
      }
      scrollToWordCard(duplicateMatch.id);
      return;
    }

    if (editingId) {
      const updated = onUpdateWord(editingId, {
        word: cleanWord,
        partOfSpeech,
        part: formPart,
        meaning: cleanMeaning,
        example: cleanExample,
        phonetic: phonetic.trim(),
        audioUs: audioUs.trim(),
        audioUk: audioUk.trim(),
      });
      if (!updated) {
        setDuplicateBlocked(true);
        return;
      }
      setFeedbackBanner(`Đã cập nhật từ "${cleanWord}".`);
      exitEditModeAndFocus();
      return;
    }

    const added = onAddWord({
      word: cleanWord,
      partOfSpeech,
      part: effectiveAddPart,
      meaning: cleanMeaning,
      example: cleanExample,
      phonetic: phonetic.trim(),
      audioUs: audioUs.trim(),
      audioUk: audioUk.trim(),
    });

    if (!added) {
      setDuplicateBlocked(true);
      return;
    }

    saveVocabFormPrefs({ partOfSpeech, part: effectiveAddPart });
    setFeedbackBanner(
      `Đã lưu từ "${cleanWord}" vào ${TOEIC_PART_MAP[effectiveAddPart].label}.`
    );
    clearTextFieldsAndFocus();
  };

  const startEdit = (item) => {
    lookupReqSeqRef.current += 1;
    setLookupLoading(false);
    setLookupNotice(null);
    setEditingId(item.id);
    setWord(item.word);
    setPartOfSpeech(item.partOfSpeech);
    setFormPart(item.part);
    setMeaning(item.meaning);
    setExample(item.example);
    phoneticRef.current = item.phonetic || '';
    lastAutoPhoneticRef.current = '';
    setPhonetic(item.phonetic || '');
    setAudioUs(item.audioUs || '');
    setAudioUk(item.audioUk || '');
    setFormError(null);
    setDuplicateBlocked(false);
    window.requestAnimationFrame(() => {
      wordInputRef.current?.focus();
    });
  };

  const handleConfirmDelete = () => {
    if (!deletingWord) return;
    const removed = deletingWord.word;
    onDeleteWord(deletingWord.id);
    if (editingId === deletingWord.id) {
      exitEditModeAndFocus();
    }
    setDeletingWord(null);
    setFeedbackBanner(`Đã xóa từ "${removed}".`);
  };

  const highlightedId = duplicateMatch?.id || null;
  const activePartMeta = isInsideSpecificPart ? TOEIC_PART_MAP[activeSection] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top-Level TOEIC Part Workspace Selector (8 symmetric tiles) */}
      <section aria-labelledby="vocab-parts-heading" className="vocab-part-section">
        <div className="vocab-section-header">
          <h3 id="vocab-parts-heading" className="vocab-section-title">
            <Layers size={16} aria-hidden="true" />
            <span>Chọn Part TOEIC</span>
          </h3>
          <span className="vocab-section-sub">
            Chọn Part để nhập và xem từ vựng trực tiếp — không cần chọn lại Part
          </span>
        </div>

        <div className="vocab-part-grid">
          {ASSIGNABLE_TOEIC_PARTS.map((p) => {
            const active = activeSection === p.value;
            const count = partCounts[p.value] || 0;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => handleTileSelect(p.value)}
                aria-pressed={active}
                className={`vocab-part-tile tilt-3d ${active ? 'active' : ''}`}
                {...tileTiltHandlers}
              >
                <div className="vocab-part-tile-top">
                  <span className="vocab-part-tile-name">{p.label}</span>
                  <span className="vocab-part-tile-count">{count}</span>
                </div>
                <span className="vocab-part-tile-sub">{p.subtitle}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => handleTileSelect('all')}
            aria-pressed={activeSection === 'all'}
            className={`vocab-part-tile tilt-3d ${activeSection === 'all' ? 'active' : ''}`}
            {...tileTiltHandlers}
          >
            <div className="vocab-part-tile-top">
              <span className="vocab-part-tile-name">Tất cả</span>
              <span className="vocab-part-tile-count">{words.length}</span>
            </div>
            <span className="vocab-part-tile-sub">Mọi Part</span>
          </button>
        </div>
      </section>

      {/* Add / Edit Vocabulary Form */}
      <section
        aria-labelledby="vocab-form-title"
        className={`vocab-card ${editingId ? 'vocab-card-editing' : ''}`}
      >
        <div className="vocab-form-head">
          <div>
            <div className="vocab-form-title-row">
              <h3 id="vocab-form-title" className="vocab-form-title">
                {editingId
                  ? 'Chỉnh sửa từ vựng'
                  : activePartMeta
                    ? `Thêm từ vựng vào ${activePartMeta.label}`
                    : 'Thêm từ vựng mới'}
              </h3>
              {!editingId && activePartMeta && (
                <span className={`vocab-badge ${activePartMeta.colorClass}`}>
                  {activePartMeta.label} · {activePartMeta.subtitle}
                </span>
              )}
            </div>
            <p className="vocab-form-hint">
              Nhấn <kbd className="vocab-kbd">Enter</kbd> để lưu nhanh.{' '}
              {activePartMeta && !editingId
                ? `Mọi từ mới tự động lưu vào ${activePartMeta.label} và giữ nguyên loại từ.`
                : 'Loại từ và Part đã chọn sẽ được giữ nguyên cho lần nhập tiếp theo.'}
            </p>
          </div>

          <div className="vocab-form-head-actions">
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="vocab-btn vocab-btn-sm"
            >
              <ListPlus size={14} aria-hidden="true" />
              <span>Nhập nhiều từ</span>
            </button>
            <button
              type="button"
              onClick={() => setReaderOpen(true)}
              className="vocab-btn vocab-btn-sm"
            >
              <BookOpenText size={14} aria-hidden="true" />
              <span>Bóc từ đoạn văn</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={exitEditModeAndFocus}
                className="vocab-btn vocab-btn-sm"
              >
                <X size={14} aria-hidden="true" />
                <span>Hủy chỉnh sửa</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="vocab-form-grid">
            <div className={showPartDropdownInForm ? 'vocab-col-4' : 'vocab-col-5'}>
              <label htmlFor="vocab-word-input" className="vocab-label">
                Từ tiếng Anh <span className="vocab-required">*</span>
              </label>
              <div className="vocab-input-with-action">
                <input
                  ref={wordInputRef}
                  id="vocab-word-input"
                  name="word"
                  type="text"
                  value={word}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (normalizeText(nextVal) !== normalizeText(word)) {
                      lookupReqSeqRef.current += 1;
                      setLookupLoading(false);
                      setAudioUs('');
                      setAudioUk('');
                      if (
                        lastAutoPhoneticRef.current &&
                        phonetic === lastAutoPhoneticRef.current
                      ) {
                        phoneticRef.current = '';
                        lastAutoPhoneticRef.current = '';
                        setPhonetic('');
                      }
                      if (lookupNotice) setLookupNotice(null);
                    }
                    setWord(nextVal);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Nhập từ tiếng Anh..."
                  autoComplete="off"
                  className="vocab-input"
                />
                <button
                  type="button"
                  onClick={handleAutoFillIpa}
                  disabled={lookupLoading}
                  className="vocab-btn vocab-btn-sm vocab-autofill-btn"
                  title="Tự động tra phiên âm IPA và phát âm US/UK"
                  aria-label="Tự điền IPA và phát âm từ từ điển"
                >
                  {lookupLoading ? (
                    <Loader2 size={14} className="vocab-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 size={14} aria-hidden="true" />
                  )}
                  <span>{lookupLoading ? 'Đang tra...' : 'Tự điền IPA'}</span>
                </button>
              </div>
            </div>

            <div className={showPartDropdownInForm ? 'vocab-col-2' : 'vocab-col-3'}>
              <label htmlFor="vocab-pos-select" className="vocab-label">
                Loại từ <span className="vocab-required">*</span>
              </label>
              <select
                id="vocab-pos-select"
                name="partOfSpeech"
                value={partOfSpeech}
                onChange={(e) => handlePosChange(e.target.value)}
                className="vocab-select"
              >
                {PART_OF_SPEECH_LIST.map((pos) => (
                  <option key={pos.value} value={pos.value}>
                    {pos.label}
                  </option>
                ))}
              </select>
            </div>

            {showPartDropdownInForm && (
              <div className="vocab-col-2">
                <label htmlFor="vocab-part-select" className="vocab-label">
                  Part <span className="vocab-required">*</span>
                </label>
                <select
                  id="vocab-part-select"
                  name="part"
                  value={editingId ? formPart : effectiveAddPart}
                  onChange={(e) => handleFormPartChange(e.target.value)}
                  className="vocab-select"
                >
                  {ASSIGNABLE_TOEIC_PARTS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="vocab-col-4">
              <label htmlFor="vocab-meaning-input" className="vocab-label">
                Nghĩa tiếng Việt <span className="vocab-required">*</span>
              </label>
              <input
                ref={meaningInputRef}
                id="vocab-meaning-input"
                name="meaning"
                type="text"
                value={meaning}
                onChange={(e) => {
                  setMeaning(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Nhập nghĩa tiếng Việt..."
                autoComplete="off"
                className="vocab-input"
              />
            </div>
          </div>

          <div className="vocab-form-bottom">
            <div className="vocab-form-ipa">
              <label htmlFor="vocab-ipa-input" className="vocab-label">
                Phiên âm IPA <span style={{ fontWeight: 400, opacity: 0.7 }}>(tùy chọn)</span>
              </label>
              <div className="vocab-ipa-row">
                <input
                  id="vocab-ipa-input"
                  name="phonetic"
                  type="text"
                  value={phonetic}
                  onChange={(e) => {
                    phoneticRef.current = e.target.value;
                    lastAutoPhoneticRef.current = '';
                    setPhonetic(e.target.value);
                  }}
                  placeholder="/ɪn.vɔɪs/"
                  autoComplete="off"
                  className="vocab-input vocab-ipa-input"
                />
                <div className="vocab-speaker-group">
                  <button
                    type="button"
                    disabled={!word.trim()}
                    onClick={() => handleSpeak(word, 'us', audioUs, 'form-us')}
                    className={`vocab-speaker-btn ${playingKey === 'form-us' ? 'is-playing' : ''}`}
                    title="Nghe thử giọng Anh-Mỹ (US)"
                    aria-label="Nghe thử phát âm Anh-Mỹ"
                  >
                    <Volume2 size={13} aria-hidden="true" />
                    <span>US</span>
                  </button>
                  <button
                    type="button"
                    disabled={!word.trim()}
                    onClick={() => handleSpeak(word, 'uk', audioUk, 'form-uk')}
                    className={`vocab-speaker-btn ${playingKey === 'form-uk' ? 'is-playing' : ''}`}
                    title="Nghe thử giọng Anh-Anh (UK)"
                    aria-label="Nghe thử phát âm Anh-Anh"
                  >
                    <Volume2 size={13} aria-hidden="true" />
                    <span>UK</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="vocab-form-example">
              <label htmlFor="vocab-example-input" className="vocab-label">
                Câu ví dụ <span style={{ fontWeight: 400, opacity: 0.7 }}>(không bắt buộc)</span>
              </label>
              <input
                id="vocab-example-input"
                name="example"
                type="text"
                value={example}
                onChange={(e) => {
                  exampleRef.current = e.target.value;
                  setExample(e.target.value);
                }}
                placeholder="Nhập câu ví dụ minh họa..."
                autoComplete="off"
                className="vocab-input"
              />
            </div>

            <button type="submit" className="vocab-btn vocab-btn-primary">
              {editingId ? (
                <>
                  <Check size={16} aria-hidden="true" />
                  <span>Lưu thay đổi</span>
                </>
              ) : (
                <>
                  <Plus size={16} aria-hidden="true" />
                  <span>{activePartMeta ? `Thêm vào ${activePartMeta.label}` : 'Thêm từ'}</span>
                </>
              )}
            </button>
          </div>

          {lookupNotice && (
            <div
              role="status"
              className={`vocab-lookup-notice is-${lookupNotice.type}`}
            >
              <span>{lookupNotice.text}</span>
            </div>
          )}

          {duplicateMatch && (
            <div
              role="alert"
              className={`vocab-alert ${duplicateBlocked ? 'blocked' : ''}`}
            >
              <div className="vocab-alert-body">
                <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <div>
                  <p style={{ fontWeight: 700 }}>Từ này đã có trong danh sách</p>
                  <p style={{ fontSize: '0.82rem', opacity: 0.96, marginTop: 3 }}>
                    &ldquo;{duplicateMatch.word}&rdquo; (
                    {PART_OF_SPEECH_MAP[duplicateMatch.partOfSpeech]?.label} ·{' '}
                    {TOEIC_PART_MAP[duplicateMatch.part]?.label}) — Nghĩa:{' '}
                    <strong>{duplicateMatch.meaning}</strong>
                  </p>
                  {duplicateMatch.example && (
                    <p style={{ fontSize: '0.76rem', fontStyle: 'italic', opacity: 0.88, marginTop: 2 }}>
                      Ví dụ: &ldquo;{duplicateMatch.example}&rdquo;
                    </p>
                  )}
                  {otherPosMatches.length > 0 && (
                    <p style={{ fontSize: '0.76rem', marginTop: 4, opacity: 0.9 }}>
                      Nghĩa ở loại từ khác:{' '}
                      {otherPosMatches
                        .map(
                          (m) =>
                            `${PART_OF_SPEECH_MAP[m.partOfSpeech]?.label} (${TOEIC_PART_MAP[m.part]?.label}): ${m.meaning}`
                        )
                        .join(' · ')}
                    </p>
                  )}
                </div>
              </div>
              <div className="vocab-alert-actions">
                <button
                  type="button"
                  onClick={() => startEdit(duplicateMatch)}
                  className="vocab-btn vocab-btn-amber vocab-btn-sm"
                >
                  Sửa từ đã có
                </button>
                <button
                  type="button"
                  onClick={handleCancelDuplicate}
                  className="vocab-btn vocab-btn-sm"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {/* Instant Meaning Box when typed word exists under OTHER part(s) of speech */}
          {!duplicateMatch && sameSpellingMatches.length > 0 && (
            <div role="status" className="vocab-instant-lookup">
              <div className="vocab-instant-lookup-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Sparkles size={15} style={{ color: 'var(--v-accent-text)', flexShrink: 0 }} aria-hidden="true" />
                  <strong style={{ color: 'var(--text-main)' }}>
                    Từ &ldquo;{sameSpellingMatches[0].word}&rdquo; đã có trong sổ từ vựng của bạn:
                  </strong>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Bạn vẫn có thể lưu thêm dạng{' '}
                  <strong>{PART_OF_SPEECH_MAP[partOfSpeech]?.label}</strong>
                </span>
              </div>

              <ul className="vocab-instant-lookup-list">
                {sameSpellingMatches.map((match) => {
                  const mPos = PART_OF_SPEECH_MAP[match.partOfSpeech];
                  const mPart = TOEIC_PART_MAP[match.part];
                  return (
                    <li key={match.id} className="vocab-instant-lookup-item">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                          {mPos && (
                            <span className={`vocab-badge ${mPos.colorClass}`}>{mPos.label}</span>
                          )}
                          {mPart && (
                            <span className={`vocab-badge ${mPart.colorClass}`}>{mPart.label}</span>
                          )}
                          <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>
                            {match.meaning}
                          </strong>
                        </div>
                        {match.example && (
                          <span style={{ fontSize: '0.76rem', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                            Ví dụ: &ldquo;{match.example}&rdquo;
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => startEdit(match)}
                        className="vocab-btn vocab-btn-sm"
                      >
                        Sửa từ này
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {formError && (
            <p role="alert" className="vocab-form-error">
              {formError}
            </p>
          )}

          {feedbackBanner && (
            <div role="status" className="vocab-status-pill">
              <Check size={14} aria-hidden="true" />
              <span>{feedbackBanner}</span>
            </div>
          )}
        </form>
      </section>

      {/* Saved Words List */}
      <section aria-labelledby="vocab-list-heading" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div className="vocab-list-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h3 id="vocab-list-heading" className="vocab-section-title">
              {activeSection === 'all'
                ? 'Tất cả từ vựng'
                : `Từ vựng ${TOEIC_PART_MAP[activeSection]?.label || ''}`}
            </h3>
            <span className="vocab-part-tile-count">
              {filteredWords.length}
              {activeSection === 'all' && filteredWords.length !== words.length
                ? ` / ${words.length}`
                : ''}
            </span>
          </div>

          {words.length > 0 && (
            <div className="vocab-list-controls">
              <div className="vocab-search-wrap">
                <Search size={15} className="vocab-search-icon" aria-hidden="true" />
                <input
                  id="vocab-search-input"
                  name="vocabSearch"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm từ, nghĩa hoặc ví dụ..."
                  aria-label="Tìm kiếm từ vựng"
                  className="vocab-input vocab-search-input"
                />
              </div>

              <button
                type="button"
                aria-pressed={dueOnlyFilter}
                onClick={() => setDueOnlyFilter((prev) => !prev)}
                className={`vocab-chip vocab-due-filter-chip ${dueOnlyFilter ? 'active' : ''}`}
              >
                <Clock size={13} aria-hidden="true" />
                <span>Đến hạn ôn ({dueCountInScope})</span>
              </button>

              <select
                id="vocab-pos-filter"
                name="vocabPosFilter"
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value)}
                aria-label="Lọc theo loại từ"
                className="vocab-select vocab-filter-select"
              >
                <option value="all">Tất cả loại từ</option>
                {PART_OF_SPEECH_LIST.map((pos) => (
                  <option key={pos.value} value={pos.value}>
                    {pos.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {words.length === 0 ? (
          <div className="vocab-empty">
            <div className="vocab-empty-icon">
              <BookOpen size={24} aria-hidden="true" />
            </div>
            <h3>Chưa có từ vựng nào</h3>
            <p>
              Hãy chọn một Part ở trên và thêm những từ tiếng Anh đầu tiên. Khi có từ 4 từ
              với nghĩa khác nhau, bạn có thể luyện trắc nghiệm ngay!
            </p>
          </div>
        ) : filteredWords.length === 0 ? (
          <div className="vocab-empty">
            {searchQuery || posFilter !== 'all' || dueOnlyFilter ? (
              <>
                <h3>Không tìm thấy từ vựng phù hợp</h3>
                <p>
                  {dueOnlyFilter
                    ? 'Không có từ đến hạn ôn khớp với bộ lọc hiện tại.'
                    : 'Thử đổi từ khóa tìm kiếm hoặc chọn lại loại từ.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPosFilter('all');
                    setDueOnlyFilter(false);
                  }}
                  className="vocab-btn vocab-btn-sm"
                  style={{ marginTop: '0.9rem' }}
                >
                  Xóa bộ lọc
                </button>
              </>
            ) : (
              <>
                <h3>
                  Chưa có từ vựng nào trong{' '}
                  {activePartMeta ? activePartMeta.label : 'mục này'}
                </h3>
                <p>
                  Nhập từ mới vào biểu mẫu phía trên — từ sẽ tự động lưu vào{' '}
                  {activePartMeta ? activePartMeta.label : 'Part bạn chọn'}.
                </p>
              </>
            )}
          </div>
        ) : (
          <ul className="vocab-words-grid">
            {filteredWords.map((item) => {
              const posMeta = PART_OF_SPEECH_MAP[item.partOfSpeech] || PART_OF_SPEECH_LIST[0];
              const partMeta = TOEIC_PART_MAP[item.part] || TOEIC_PART_MAP.part5;
              const srsMeta = getSrsBadgeMeta(item.srsLevel);
              const showDuePill = isWordDueForReview(item) && (item.srsLevel || 0) > 0;
              const totalAttempts = (item.correctCount || 0) + (item.wrongCount || 0);
              const isWeak = (item.wrongCount || 0) > (item.correctCount || 0);
              const isHighlighted = item.id === highlightedId;
              const usKey = `${item.id}-us`;
              const ukKey = `${item.id}-uk`;

              return (
                <li
                  key={item.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(item.id, el);
                    else cardRefs.current.delete(item.id);
                  }}
                  data-highlighted={isHighlighted ? 'true' : undefined}
                  className={`vocab-word-card tilt-3d ${isHighlighted ? 'highlighted' : ''}`}
                  {...cardTiltHandlers}
                >
                  <div>
                    <div className="vocab-word-head">
                      <div className="vocab-word-title-wrap">
                        <h4 className="vocab-word-text">{item.word}</h4>
                        <span className={`vocab-badge ${posMeta.colorClass}`}>
                          {posMeta.label}
                        </span>
                        <span className={`vocab-badge ${partMeta.colorClass}`}>
                          {partMeta.label}
                        </span>
                      </div>

                      <div className="vocab-card-actions">
                        <button
                          type="button"
                          onClick={() => handleSpeak(item.word, 'us', item.audioUs, usKey)}
                          aria-label={`Phát âm ${item.word} giọng Anh-Mỹ`}
                          title="Nghe phát âm Anh-Mỹ (US)"
                          className={`vocab-speaker-btn ${playingKey === usKey ? 'is-playing' : ''}`}
                        >
                          <Volume2 size={13} aria-hidden="true" />
                          <span>US</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSpeak(item.word, 'uk', item.audioUk, ukKey)}
                          aria-label={`Phát âm ${item.word} giọng Anh-Anh`}
                          title="Nghe phát âm Anh-Anh (UK)"
                          className={`vocab-speaker-btn ${playingKey === ukKey ? 'is-playing' : ''}`}
                        >
                          <Volume2 size={13} aria-hidden="true" />
                          <span>UK</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Chỉnh sửa từ ${item.word}`}
                          title="Chỉnh sửa"
                          className="vocab-icon-btn"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingWord(item)}
                          aria-label={`Xóa từ ${item.word}`}
                          title="Xóa"
                          className="vocab-icon-btn danger"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {item.phonetic && (
                      <p className="vocab-word-ipa">{item.phonetic}</p>
                    )}

                    <p className="vocab-word-meaning">{item.meaning}</p>

                    {item.example && (
                      <p className="vocab-word-example">&ldquo;{item.example}&rdquo;</p>
                    )}
                  </div>

                  <div className="vocab-word-footer">
                    <span className={`vocab-badge vocab-srs-badge ${srsMeta.colorClass}`}>
                      {srsMeta.label}
                    </span>
                    {showDuePill && (
                      <span className="vocab-due-pill">
                        <Clock size={11} aria-hidden="true" />
                        <span>Đến hạn ôn</span>
                      </span>
                    )}
                    {totalAttempts > 0 && (
                      <span className="vocab-word-attempts">
                        <span className="vocab-stat-ok">Đúng: {item.correctCount}</span>
                        <span style={{ opacity: 0.4 }} aria-hidden="true"> · </span>
                        <span className="vocab-stat-err">Sai: {item.wrongCount}</span>
                      </span>
                    )}
                    {isWeak && <span className="vocab-weak-pill">Cần ôn thêm</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <VocabConfirmDialog
        open={Boolean(deletingWord)}
        title="Xóa từ vựng?"
        description={
          deletingWord
            ? `Bạn có chắc muốn xóa từ "${deletingWord.word}" (${deletingWord.meaning})? Thao tác này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa từ"
        cancelLabel="Hủy"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingWord(null)}
      />

      <VocabBulkImportModal
        open={bulkOpen}
        defaultPart={effectiveAddPart}
        existingWords={words}
        onClose={() => setBulkOpen(false)}
        onBulkAddWords={onBulkAddWords}
      />

      <VocabTextReaderModal
        open={readerOpen}
        defaultPart={effectiveAddPart}
        words={words}
        onClose={() => setReaderOpen(false)}
        onAddWord={onAddWord}
      />
    </div>
  );
}
