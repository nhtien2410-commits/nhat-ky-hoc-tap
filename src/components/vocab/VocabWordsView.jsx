import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { create3DTiltHandlers } from '../../hooks/use3DTilt';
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
} from '../../services/vocabUtils';
import VocabConfirmDialog from './VocabConfirmDialog';

export default function VocabWordsView({
  words,
  activeSection,
  onSelectSection,
  partCounts,
  focusSignal,
  onAddWord,
  onUpdateWord,
  onDeleteWord,
}) {
  const wordInputRef = useRef(null);
  const meaningInputRef = useRef(null);
  const cardRefs = useRef(new Map());

  const initialPrefs = useMemo(() => loadVocabFormPrefs(), []);

  const [word, setWord] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState(initialPrefs.partOfSpeech);
  const [formPart, setFormPart] = useState(initialPrefs.part);
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState(null);
  const [duplicateBlocked, setDuplicateBlocked] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [posFilter, setPosFilter] = useState('all');
  const [deletingWord, setDeletingWord] = useState(null);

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

  const filteredWords = useMemo(
    () => filterWords(words, searchQuery, posFilter, activeSection),
    [words, searchQuery, posFilter, activeSection]
  );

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
    setWord('');
    setMeaning('');
    setExample('');
    setFormError(null);
    setDuplicateBlocked(false);
    wordInputRef.current?.focus();
  };

  const exitEditModeAndFocus = () => {
    const savedPrefs = loadVocabFormPrefs();
    setEditingId(null);
    setWord('');
    setMeaning('');
    setExample('');
    setPartOfSpeech(savedPrefs.partOfSpeech);
    setFormPart(isInsideSpecificPart ? activeSection : savedPrefs.part);
    setFormError(null);
    setDuplicateBlocked(false);
    wordInputRef.current?.focus();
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
    setEditingId(item.id);
    setWord(item.word);
    setPartOfSpeech(item.partOfSpeech);
    setFormPart(item.part);
    setMeaning(item.meaning);
    setExample(item.example);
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

        <form onSubmit={handleSubmit} noValidate>
          <div className="vocab-form-grid">
            <div className={showPartDropdownInForm ? 'vocab-col-4' : 'vocab-col-5'}>
              <label htmlFor="vocab-word-input" className="vocab-label">
                Từ tiếng Anh <span className="vocab-required">*</span>
              </label>
              <input
                ref={wordInputRef}
                id="vocab-word-input"
                name="word"
                type="text"
                value={word}
                onChange={(e) => {
                  setWord(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Nhập từ tiếng Anh..."
                autoComplete="off"
                className="vocab-input"
              />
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
            <div className="vocab-form-example">
              <label htmlFor="vocab-example-input" className="vocab-label">
                Câu ví dụ <span style={{ fontWeight: 400, opacity: 0.7 }}>(không bắt buộc)</span>
              </label>
              <input
                id="vocab-example-input"
                name="example"
                type="text"
                value={example}
                onChange={(e) => setExample(e.target.value)}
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
            {searchQuery || posFilter !== 'all' ? (
              <>
                <h3>Không tìm thấy từ vựng phù hợp</h3>
                <p>Thử đổi từ khóa tìm kiếm hoặc chọn lại loại từ.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPosFilter('all');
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
              const totalAttempts = (item.correctCount || 0) + (item.wrongCount || 0);
              const isWeak = (item.wrongCount || 0) > (item.correctCount || 0);
              const isHighlighted = item.id === highlightedId;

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

                      <div style={{ display: 'flex', gap: '0.2rem', flexShrink: 0 }}>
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

                    <p className="vocab-word-meaning">{item.meaning}</p>

                    {item.example && (
                      <p className="vocab-word-example">&ldquo;{item.example}&rdquo;</p>
                    )}
                  </div>

                  {totalAttempts > 0 && (
                    <div className="vocab-word-footer">
                      <span className="vocab-stat-ok">Đúng: {item.correctCount}</span>
                      <span style={{ opacity: 0.4 }}>·</span>
                      <span className="vocab-stat-err">Sai: {item.wrongCount}</span>
                      {isWeak && <span className="vocab-weak-pill">Cần ôn thêm</span>}
                    </div>
                  )}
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
    </div>
  );
}
