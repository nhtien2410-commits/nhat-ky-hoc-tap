import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenText,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Sparkles,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { lookupDictionaryEntry } from '../../services/dictionaryService';
import { speakWord, stopSpeech } from '../../services/speechService';
import { tokenizePassageWithVocab } from '../../services/vocabBulk';
import {
  ASSIGNABLE_TOEIC_PARTS,
  PART_OF_SPEECH_LIST,
  PART_OF_SPEECH_MAP,
  TOEIC_PART_MAP,
  VALID_ASSIGNABLE_TOEIC_PARTS,
} from '../../services/vocabConstants';
import { findDuplicateWord, findWordsBySpelling } from '../../services/vocabUtils';

export default function VocabTextReaderModal({
  open,
  defaultPart,
  words,
  onClose,
  onAddWord,
}) {
  const passageInputRef = useRef(null);
  const meaningInputRef = useRef(null);
  const lookupReqSeqRef = useRef(0);
  const speakReqSeqRef = useRef(0);
  const playingTimerRef = useRef(null);
  const phoneticRef = useRef('');

  const resolvedDefaultPart = VALID_ASSIGNABLE_TOEIC_PARTS.has(defaultPart)
    ? defaultPart
    : 'part7';

  const [draftPassage, setDraftPassage] = useState('');
  const [analyzedPassage, setAnalyzedPassage] = useState('');
  const [targetPart, setTargetPart] = useState(resolvedDefaultPart);

  const [selectedToken, setSelectedToken] = useState(null);
  const [quickMeaning, setQuickMeaning] = useState('');
  const [quickPos, setQuickPos] = useState('noun');
  const [quickExample, setQuickExample] = useState('');
  const [quickPhonetic, setQuickPhonetic] = useState('');
  const [quickAudioUs, setQuickAudioUs] = useState('');
  const [quickAudioUk, setQuickAudioUk] = useState('');

  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupNotice, setLookupNotice] = useState(null);
  const [playingKey, setPlayingKey] = useState(null);
  const [saveNotice, setSaveNotice] = useState(null);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    phoneticRef.current = quickPhonetic;
  }, [quickPhonetic]);

  const cancelAsyncState = () => {
    lookupReqSeqRef.current += 1;
    speakReqSeqRef.current += 1;
    if (playingTimerRef.current) {
      window.clearTimeout(playingTimerRef.current);
      playingTimerRef.current = null;
    }
    setPlayingKey(null);
    setLookupLoading(false);
    stopSpeech();
  };

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;

    if (!open) {
      cancelAsyncState();
      return;
    }
    if (justOpened) {
      setTargetPart(
        VALID_ASSIGNABLE_TOEIC_PARTS.has(defaultPart) ? defaultPart : 'part7'
      );
      window.requestAnimationFrame(() => {
        if (!analyzedPassage) passageInputRef.current?.focus();
      });
    }
  }, [open, defaultPart, analyzedPassage]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        cancelAsyncState();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      cancelAsyncState();
    };
  }, []);

  const sentences = useMemo(
    () => tokenizePassageWithVocab(analyzedPassage, words),
    [analyzedPassage, words]
  );

  const passageStats = useMemo(() => {
    const knownSet = new Set();
    const unknownSet = new Set();
    for (const sentence of sentences) {
      for (const token of sentence.tokens) {
        if (!token.isWord) continue;
        if (token.matches.length > 0) {
          knownSet.add(token.normalized);
        } else {
          unknownSet.add(token.normalized);
        }
      }
    }
    return {
      knownUnique: knownSet.size,
      unknownUnique: unknownSet.size,
    };
  }, [sentences]);

  const liveSavedMatches = useMemo(() => {
    if (!selectedToken) return [];
    return findWordsBySpelling(words, selectedToken.word);
  }, [words, selectedToken]);

  const duplicateInSelectedPos = useMemo(() => {
    if (!selectedToken) return null;
    return findDuplicateWord(words, selectedToken.word, quickPos) || null;
  }, [words, selectedToken, quickPos]);

  if (!open) return null;

  const targetPartLabel = TOEIC_PART_MAP[targetPart]?.label || 'Part 7';

  const handleClose = () => {
    cancelAsyncState();
    onClose();
  };

  const handleAnalyze = () => {
    if (!draftPassage.trim()) return;
    cancelAsyncState();
    setAnalyzedPassage(draftPassage.trim());
    setSelectedToken(null);
    setLookupNotice(null);
    setSaveNotice(null);
    setFormError(null);
  };

  const handleEditPassage = () => {
    cancelAsyncState();
    setDraftPassage(analyzedPassage);
    setAnalyzedPassage('');
    setSelectedToken(null);
    setLookupNotice(null);
    setSaveNotice(null);
    setFormError(null);
    window.requestAnimationFrame(() => {
      passageInputRef.current?.focus();
    });
  };

  const handleTokenClick = (token, sentenceText) => {
    lookupReqSeqRef.current += 1;
    setLookupLoading(false);
    setLookupNotice(null);
    setSaveNotice(null);
    setFormError(null);

    const existingMatches = findWordsBySpelling(words, token.text);
    setSelectedToken({
      word: token.text,
      normalized: token.normalized,
      sentence: sentenceText,
    });
    setQuickMeaning('');
    setQuickPos('noun');
    setQuickExample(sentenceText);
    setQuickPhonetic('');
    phoneticRef.current = '';
    setQuickAudioUs('');
    setQuickAudioUk('');

    if (existingMatches.length === 0) {
      window.requestAnimationFrame(() => {
        meaningInputRef.current?.focus();
      });
    }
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
      setLookupNotice({
        type: 'warn',
        text: 'Trình duyệt này chưa hỗ trợ phát âm tự động.',
      });
    }

    playingTimerRef.current = window.setTimeout(() => {
      if (reqSeq !== speakReqSeqRef.current) return;
      setPlayingKey((prev) => (prev === key ? null : prev));
      playingTimerRef.current = null;
    }, 900);
  };

  const handleAutoFillIpa = async () => {
    if (!selectedToken) return;
    const reqSeq = ++lookupReqSeqRef.current;
    const initialPhonetic = phoneticRef.current;

    setLookupLoading(true);
    setLookupNotice(null);

    const result = await lookupDictionaryEntry(selectedToken.word);
    if (reqSeq !== lookupReqSeqRef.current) return;

    setLookupLoading(false);

    if (!result.ok) {
      setLookupNotice({
        type: 'warn',
        text:
          result.reason === 'not_found'
            ? 'Chưa tìm thấy từ này trong từ điển — bạn vẫn có thể tự nhập nghĩa.'
            : 'Không kết nối được từ điển — bạn vẫn có thể lưu từ bình thường.',
      });
      return;
    }

    const filled = [];
    if (result.phonetic && phoneticRef.current === initialPhonetic) {
      phoneticRef.current = result.phonetic;
      setQuickPhonetic(result.phonetic);
      filled.push('IPA');
    }
    if (result.audioUs) {
      setQuickAudioUs(result.audioUs);
    }
    if (result.audioUk) {
      setQuickAudioUk(result.audioUk);
    }
    if (result.audioUs || result.audioUk) {
      filled.push('phát âm');
    }

    const posHint =
      result.suggestedPos && PART_OF_SPEECH_MAP[result.suggestedPos]
        ? ` (gợi ý loại từ: ${PART_OF_SPEECH_MAP[result.suggestedPos].label})`
        : '';

    setLookupNotice({
      type: filled.length > 0 ? 'success' : 'info',
      text:
        filled.length > 0
          ? `Đã tự điền ${filled.join(', ')}${posHint}.`
          : `Tìm thấy từ nhưng chưa có IPA/audio${posHint} — loa vẫn đọc bằng trình duyệt.`,
    });
  };

  const handleQuickSave = (e) => {
    e.preventDefault();
    if (!selectedToken) return;

    const cleanMeaning = quickMeaning.trim();
    if (!cleanMeaning) {
      setFormError('Vui lòng nhập nghĩa tiếng Việt trước khi lưu.');
      meaningInputRef.current?.focus();
      return;
    }

    if (duplicateInSelectedPos) {
      setFormError(
        `Từ "${selectedToken.word}" (${PART_OF_SPEECH_MAP[quickPos]?.label}) đã có trong sổ.`
      );
      return;
    }

    const ok = onAddWord?.({
      word: selectedToken.word,
      partOfSpeech: quickPos,
      part: targetPart,
      meaning: cleanMeaning,
      example: quickExample.trim(),
      phonetic: quickPhonetic.trim(),
      audioUs: quickAudioUs.trim(),
      audioUk: quickAudioUk.trim(),
    });

    if (!ok) {
      setFormError('Từ này với cùng loại từ đã tồn tại trong sổ.');
      return;
    }

    setFormError(null);
    setQuickMeaning('');
    setSaveNotice(`Đã lưu "${selectedToken.word}" vào ${targetPartLabel}!`);
  };

  return (
    <div
      className="vocab-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vocab-reader-title"
      onClick={handleClose}
    >
      <div
        className="vocab-modal vocab-modal-xl vocab-reader-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="vocab-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              className="vocab-empty-icon"
              style={{ width: 40, height: 40, marginBottom: 0, flexShrink: 0 }}
            >
              <BookOpenText size={19} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="vocab-reader-title"
                style={{ fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)' }}
              >
                Bóc từ từ đoạn văn / email
              </h2>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Dán bài đọc TOEIC Part 7 hoặc email công việc — bấm từng từ để xem nghĩa hoặc
                lưu nhanh kèm câu ví dụ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng cửa sổ bóc từ đoạn văn"
            className="vocab-icon-btn"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="vocab-reader-toolbar">
          <div className="vocab-reader-part-pick">
            <label htmlFor="vocab-reader-part" className="vocab-label" style={{ marginBottom: 0 }}>
              Lưu từ mới vào:
            </label>
            <select
              id="vocab-reader-part"
              value={targetPart}
              onChange={(e) => setTargetPart(e.target.value)}
              className="vocab-select vocab-reader-part-select"
            >
              {ASSIGNABLE_TOEIC_PARTS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label} — {p.subtitle}
                </option>
              ))}
            </select>
          </div>

          {analyzedPassage && (
            <div className="vocab-reader-stats">
              <span className="vocab-bulk-stat is-new">
                {passageStats.knownUnique} từ đã biết
              </span>
              <span className="vocab-bulk-stat is-neutral">
                {passageStats.unknownUnique} từ chưa lưu
              </span>
              <button
                type="button"
                onClick={handleEditPassage}
                className="vocab-btn vocab-btn-sm"
              >
                <Edit3 size={14} aria-hidden="true" />
                <span>Sửa đoạn văn</span>
              </button>
            </div>
          )}
        </div>

        {!analyzedPassage ? (
          <div className="vocab-reader-input-stage">
            <label htmlFor="vocab-reader-textarea" className="vocab-label">
              Dán đoạn đọc tiếng Anh hoặc email công việc
            </label>
            <textarea
              ref={passageInputRef}
              id="vocab-reader-textarea"
              rows={8}
              value={draftPassage}
              onChange={(e) => setDraftPassage(e.target.value)}
              placeholder="Ví dụ: Dear Team, Please negotiate the contract before Friday and submit the revised invoice."
              className="vocab-input vocab-reader-textarea"
            />
            <div className="vocab-modal-actions">
              <button type="button" onClick={handleClose} className="vocab-btn">
                Đóng
              </button>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!draftPassage.trim()}
                className="vocab-btn vocab-btn-primary"
              >
                <Sparkles size={16} aria-hidden="true" />
                <span>Phân tích đoạn văn</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="vocab-reader-workspace">
            <div className="vocab-reader-passage-card">
              <p className="vocab-reader-legend">
                <span className="vocab-reader-legend-dot is-known" aria-hidden="true" />
                <span>Từ màu xanh lá đã có trong sổ — bấm để xem nghĩa &amp; nghe phát âm.</span>
              </p>

              <div className="vocab-reader-passage" aria-label="Đoạn văn đã phân tích">
                {sentences.map((sentence) => (
                  <p key={sentence.id} className="vocab-reader-sentence">
                    {sentence.tokens.map((token, idx) => {
                      if (!token.isWord) {
                        return <React.Fragment key={idx}>{token.text}</React.Fragment>;
                      }
                      const isKnown = token.matches.length > 0;
                      const isSelected =
                        selectedToken?.normalized === token.normalized &&
                        selectedToken?.sentence === sentence.text;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleTokenClick(token, sentence.text)}
                          className={`vocab-reader-token ${isKnown ? 'is-known' : 'is-unknown'} ${isSelected ? 'is-selected' : ''}`}
                          title={
                            isKnown
                              ? `Đã lưu: ${token.matches.map((m) => m.meaning).join(' / ')}`
                              : 'Bấm để lưu nhanh từ này'
                          }
                        >
                          {token.text}
                        </button>
                      );
                    })}
                  </p>
                ))}
              </div>
            </div>

            <aside className="vocab-reader-inspector" aria-label="Chi tiết và lưu nhanh từ vựng">
              {!selectedToken ? (
                <div className="vocab-reader-empty-inspector">
                  <BookOpenText size={26} aria-hidden="true" />
                  <p>
                    Bấm vào một từ bất kỳ trong đoạn văn để xem nghĩa đã lưu hoặc thêm nhanh vào{' '}
                    <strong>{targetPartLabel}</strong>.
                  </p>
                </div>
              ) : (
                <div className="vocab-reader-detail">
                  <div className="vocab-reader-detail-head">
                    <div>
                      <h3 className="vocab-reader-detail-word">{selectedToken.word}</h3>
                      {quickPhonetic && (
                        <p className="vocab-word-ipa">{quickPhonetic}</p>
                      )}
                    </div>

                    <div className="vocab-speaker-group">
                      <button
                        type="button"
                        onClick={() =>
                          handleSpeak(
                            selectedToken.word,
                            'us',
                            quickAudioUs || liveSavedMatches[0]?.audioUs || '',
                            'reader-us'
                          )
                        }
                        aria-label={`Phát âm ${selectedToken.word} giọng Anh-Mỹ`}
                        className={`vocab-speaker-btn ${playingKey === 'reader-us' ? 'is-playing' : ''}`}
                      >
                        <Volume2 size={13} aria-hidden="true" />
                        <span>US</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSpeak(
                            selectedToken.word,
                            'uk',
                            quickAudioUk || liveSavedMatches[0]?.audioUk || '',
                            'reader-uk'
                          )
                        }
                        aria-label={`Phát âm ${selectedToken.word} giọng Anh-Anh`}
                        className={`vocab-speaker-btn ${playingKey === 'reader-uk' ? 'is-playing' : ''}`}
                      >
                        <Volume2 size={13} aria-hidden="true" />
                        <span>UK</span>
                      </button>
                    </div>
                  </div>

                  {saveNotice && (
                    <div role="status" className="vocab-bulk-status" style={{ marginTop: 0 }}>
                      <CheckCircle2 size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span>{saveNotice}</span>
                    </div>
                  )}

                  {liveSavedMatches.length > 0 && (
                    <div className="vocab-reader-saved-box">
                      <p className="vocab-reader-saved-title">Đã có trong sổ từ vựng:</p>
                      <ul className="vocab-reader-saved-list">
                        {liveSavedMatches.map((match) => {
                          const posMeta = PART_OF_SPEECH_MAP[match.partOfSpeech];
                          const partMeta = TOEIC_PART_MAP[match.part];
                          return (
                            <li key={match.id} className="vocab-reader-saved-item">
                              <div className="vocab-reader-saved-badges">
                                {posMeta && (
                                  <span className={`vocab-badge ${posMeta.colorClass}`}>
                                    {posMeta.label}
                                  </span>
                                )}
                                {partMeta && (
                                  <span className={`vocab-badge ${partMeta.colorClass}`}>
                                    {partMeta.label}
                                  </span>
                                )}
                                {match.phonetic && (
                                  <span className="vocab-reader-saved-ipa">
                                    {match.phonetic}
                                  </span>
                                )}
                              </div>
                              <p className="vocab-reader-saved-meaning">{match.meaning}</p>
                              {match.example && (
                                <p className="vocab-reader-saved-example">
                                  &ldquo;{match.example}&rdquo;
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  <form onSubmit={handleQuickSave} className="vocab-reader-save-form" noValidate>
                    <p className="vocab-reader-form-title">
                      {liveSavedMatches.length > 0
                        ? 'Thêm nghĩa ở loại từ khác'
                        : `Lưu nhanh vào ${targetPartLabel}`}
                    </p>

                    <div className="vocab-reader-form-row">
                      <div>
                        <label htmlFor="vocab-reader-pos" className="vocab-label">
                          Loại từ
                        </label>
                        <select
                          id="vocab-reader-pos"
                          value={quickPos}
                          onChange={(e) => {
                            setQuickPos(e.target.value);
                            if (formError) setFormError(null);
                          }}
                          className="vocab-select"
                        >
                          {PART_OF_SPEECH_LIST.map((pos) => (
                            <option key={pos.value} value={pos.value}>
                              {pos.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="vocab-reader-ipa-action">
                        <span className="vocab-label">Từ điển</span>
                        <button
                          type="button"
                          onClick={handleAutoFillIpa}
                          disabled={lookupLoading}
                          className="vocab-btn vocab-btn-sm vocab-autofill-btn"
                          style={{ width: '100%' }}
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

                    <div>
                      <label htmlFor="vocab-reader-ipa" className="vocab-label">
                        Phiên âm IPA (tùy chọn)
                      </label>
                      <input
                        id="vocab-reader-ipa"
                        type="text"
                        value={quickPhonetic}
                        onChange={(e) => {
                          phoneticRef.current = e.target.value;
                          setQuickPhonetic(e.target.value);
                        }}
                        placeholder="/kɒntrækt/"
                        className="vocab-input vocab-ipa-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="vocab-reader-meaning" className="vocab-label">
                        Nghĩa tiếng Việt <span className="vocab-required">*</span>
                      </label>
                      <input
                        ref={meaningInputRef}
                        id="vocab-reader-meaning"
                        type="text"
                        value={quickMeaning}
                        onChange={(e) => {
                          setQuickMeaning(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder="Nhập nghĩa tiếng Việt rồi nhấn Enter..."
                        autoComplete="off"
                        className="vocab-input"
                      />
                    </div>

                    <div>
                      <label htmlFor="vocab-reader-example" className="vocab-label">
                        Câu ví dụ (tự động lấy từ đoạn văn)
                      </label>
                      <textarea
                        id="vocab-reader-example"
                        rows={2}
                        value={quickExample}
                        onChange={(e) => setQuickExample(e.target.value)}
                        className="vocab-input vocab-reader-example-input"
                      />
                    </div>

                    {lookupNotice && (
                      <div
                        role="status"
                        className={`vocab-lookup-notice is-${lookupNotice.type}`}
                        style={{ marginTop: 0 }}
                      >
                        {lookupNotice.text}
                      </div>
                    )}

                    {formError && (
                      <p role="alert" className="vocab-form-error" style={{ marginTop: 0 }}>
                        {formError}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="vocab-btn vocab-btn-primary"
                      style={{ width: '100%' }}
                    >
                      <Plus size={16} aria-hidden="true" />
                      <span>Lưu vào {targetPartLabel}</span>
                    </button>
                  </form>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
