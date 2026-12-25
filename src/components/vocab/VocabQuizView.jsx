import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookPlus,
  Brain,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Headphones,
  Info,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  ASSIGNABLE_TOEIC_PARTS,
  PART_OF_SPEECH_MAP,
  TOEIC_PART_MAP,
} from '../../services/vocabConstants';
import {
  checkTypedAnswer,
  filterWordsByParts,
  generateQuizQuestions,
  generateRetryQuestions,
  getQuizEligibility,
  uniqueWordsByKey,
} from '../../services/vocabQuiz';
import { getDueWords } from '../../services/vocabSrs';
import { speakWord, stopSpeech } from '../../services/speechService';
import { celebrationManager } from '../../three/CelebrationEffects';

const MODE_OPTIONS = [
  {
    value: 'en-vi',
    title: 'Anh → Việt',
    desc: 'Xem từ tiếng Anh, chọn nghĩa tiếng Việt đúng',
  },
  {
    value: 'vi-en',
    title: 'Việt → Anh',
    desc: 'Xem nghĩa tiếng Việt, chọn từ tiếng Anh đúng',
  },
  {
    value: 'mixed',
    title: 'Kết hợp',
    desc: 'Trộn ngẫu nhiên cả hai chiều câu hỏi',
  },
  {
    value: 'cloze',
    title: 'Điền vào câu (Cloze)',
    desc: 'Đọc câu ví dụ có chỗ trống và gõ đúng từ TOEIC',
  },
  {
    value: 'dictation',
    title: 'Nghe & Gõ (Dictation)',
    desc: 'Nghe phát âm US/UK rồi gõ lại chính tả chuẩn',
  },
];

const COUNT_OPTIONS = [
  { value: 5, label: '5 câu' },
  { value: 10, label: '10 câu' },
  { value: 20, label: '20 câu' },
  { value: 'all', label: 'Tất cả' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function VocabQuizView({
  words,
  srsLaunchSeq = 0,
  onConsumeSrsLaunch,
  onQuizComplete,
  onRecordResult,
  onGoToWords,
}) {
  const [phase, setPhase] = useState('setup');
  const [mode, setMode] = useState('en-vi');
  const [countOption, setCountOption] = useState(5);
  const [selectedParts, setSelectedParts] = useState([]);
  const [dueOnly, setDueOnly] = useState(false);
  const [srsBannerNotice, setSrsBannerNotice] = useState(null);

  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [typedInput, setTypedInput] = useState('');
  const [typedError, setTypedError] = useState(null);
  const [records, setRecords] = useState([]);
  const [isRetryRound, setIsRetryRound] = useState(false);

  const [dictationAccent, setDictationAccent] = useState(() => {
    try {
      const saved = localStorage.getItem('sotuvung_quiz_accent');
      return saved === 'uk' ? 'uk' : 'us';
    } catch {
      return 'us';
    }
  });
  const [autoSpeakChoice, setAutoSpeakChoice] = useState(() => {
    try {
      const saved = localStorage.getItem('sotuvung_quiz_autospeak');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [dictationRate, setDictationRate] = useState(1);
  const [showDictationMeaning, setShowDictationMeaning] = useState(false);
  const [showWrongAnswersList, setShowWrongAnswersList] = useState(false);
  const [playingKey, setPlayingKey] = useState(null);
  const [audioNotice, setAudioNotice] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem('sotuvung_quiz_accent', dictationAccent);
    } catch {
      // Ignore storage errors
    }
  }, [dictationAccent]);

  useEffect(() => {
    try {
      localStorage.setItem('sotuvung_quiz_autospeak', String(autoSpeakChoice));
    } catch {
      // Ignore storage errors
    }
  }, [autoSpeakChoice]);

  const speakReqSeqRef = useRef(0);
  const playingTimerRef = useRef(null);
  const typedInputRef = useRef(null);
  const nextBtnRef = useRef(null);
  const lastSrsLaunchSeqRef = useRef(0);

  const uniqueWords = useMemo(() => uniqueWordsByKey(words), [words]);

  const partCounts = useMemo(() => {
    const counts = {
      part1: 0,
      part2: 0,
      part3: 0,
      part4: 0,
      part5: 0,
      part6: 0,
      part7: 0,
    };
    for (const w of uniqueWords) {
      if (counts[w.part] !== undefined) counts[w.part] += 1;
    }
    return counts;
  }, [uniqueWords]);

  const dueWordsAll = useMemo(() => getDueWords(uniqueWords), [uniqueWords]);
  const dueWordsInParts = useMemo(
    () => getDueWords(filterWordsByParts(uniqueWords, selectedParts)),
    [uniqueWords, selectedParts]
  );

  const modeEligibility = useMemo(
    () => getQuizEligibility(uniqueWords, mode, selectedParts, { dueOnly }),
    [uniqueWords, mode, selectedParts, dueOnly]
  );

  const currentQuestion = questions[currentIndex];
  const hasAnswered = selectedOptionId !== null;

  const stopActiveSpeech = useCallback(() => {
    speakReqSeqRef.current += 1;
    if (playingTimerRef.current) {
      window.clearTimeout(playingTimerRef.current);
      playingTimerRef.current = null;
    }
    setPlayingKey(null);
    setAudioNotice(null);
    stopSpeech();
  }, []);

  useEffect(() => {
    return () => {
      speakReqSeqRef.current += 1;
      if (playingTimerRef.current) {
        window.clearTimeout(playingTimerRef.current);
        playingTimerRef.current = null;
      }
      stopSpeech();
    };
  }, []);

  const handleSpeak = useCallback(async (text, accent, audioUrl, key, rate = 1) => {
    const cleanText = String(text ?? '').trim();
    if (!cleanText) return;
    const reqSeq = ++speakReqSeqRef.current;
    if (playingTimerRef.current) {
      window.clearTimeout(playingTimerRef.current);
      playingTimerRef.current = null;
    }
    setAudioNotice(null);
    setPlayingKey(key);
    const result = await speakWord(cleanText, { accent, audioUrl, rate });
    if (reqSeq !== speakReqSeqRef.current) return;
    if (result === 'unsupported') {
      setAudioNotice('Trình duyệt này chưa hỗ trợ phát âm tự động.');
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
  }, []);

  const playQuestionAudio = useCallback(
    (question, accent, rate = 1, keyPrefix = 'dict') => {
      if (!question) return;
      const audioUrl = accent === 'uk' ? question.audioUk : question.audioUs;
      handleSpeak(question.word, accent, audioUrl, `${keyPrefix}-${accent}`, rate);
    },
    [handleSpeak]
  );

  // Sync when user clicks "Ôn ngay" on the SRS Golden Time banner or Today Strip
  useEffect(() => {
    if (srsLaunchSeq > 0 && srsLaunchSeq !== lastSrsLaunchSeqRef.current) {
      lastSrsLaunchSeqRef.current = srsLaunchSeq;
      stopActiveSpeech();
      setSelectedParts([]);
      setPhase('setup');
      setIsRetryRound(false);
      if (dueWordsAll.length > 0) {
        setDueOnly(true);
        setSrsBannerNotice(
          `Đã bật hàng đợi ôn ${dueWordsAll.length} từ đến hạn hôm nay (ưu tiên từ quá hạn lâu nhất). Chọn chế độ rồi nhấn Bắt đầu làm bài!`
        );
      } else {
        setDueOnly(false);
        setSrsBannerNotice('Tuyệt vời! Bạn đã ôn xong tất cả từ đến hạn hôm nay.');
      }
      onConsumeSrsLaunch?.(srsLaunchSeq);
    }
  }, [srsLaunchSeq, dueWordsAll.length, stopActiveSpeech, onConsumeSrsLaunch]);

  // Focus input automatically when a Cloze or Dictation question opens
  useEffect(() => {
    if (
      phase === 'playing' &&
      currentQuestion &&
      currentQuestion.questionType !== 'choice' &&
      !hasAnswered
    ) {
      window.requestAnimationFrame(() => {
        typedInputRef.current?.focus();
      });
    }
  }, [phase, currentIndex, currentQuestion, hasAnswered]);

  const togglePart = (partVal) => {
    setSelectedParts((prev) =>
      prev.includes(partVal)
        ? prev.filter((item) => item !== partVal)
        : [...prev, partVal]
    );
  };

  const handleExitToSetup = useCallback(() => {
    stopActiveSpeech();
    setPhase('setup');
    setTypedInput('');
    setTypedError(null);
    setShowDictationMeaning(false);
  }, [stopActiveSpeech]);

  const startQuiz = () => {
    const generated = generateQuizQuestions(
      uniqueWords,
      mode,
      countOption,
      Math.random,
      selectedParts,
      { dueOnly }
    );
    if (generated.length === 0) return;
    stopActiveSpeech();
    setQuestions(generated);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setTypedInput('');
    setTypedError(null);
    setShowDictationMeaning(false);
    setRecords([]);
    setIsRetryRound(false);
    setShowWrongAnswersList(false);
    setPhase('playing');

    if (generated[0].questionType === 'dictation') {
      playQuestionAudio(generated[0], dictationAccent, dictationRate, 'dict-main');
    } else if (
      generated[0].questionType === 'choice' &&
      generated[0].direction === 'en-vi' &&
      autoSpeakChoice
    ) {
      playQuestionAudio(generated[0], dictationAccent, 1, 'prompt');
    }
  };

  const startRetryWrong = () => {
    const wrongIds = records.filter((r) => !r.isCorrect).map((r) => r.question.wordId);
    const generated = generateRetryQuestions(
      wrongIds,
      uniqueWords,
      mode,
      Math.random,
      selectedParts
    );
    if (generated.length === 0) {
      handleExitToSetup();
      return;
    }
    stopActiveSpeech();
    setQuestions(generated);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setTypedInput('');
    setTypedError(null);
    setShowDictationMeaning(false);
    setRecords([]);
    setIsRetryRound(true);
    setShowWrongAnswersList(false);
    setPhase('playing');

    if (generated[0].questionType === 'dictation') {
      playQuestionAudio(generated[0], dictationAccent, dictationRate, 'dict-main');
    } else if (
      generated[0].questionType === 'choice' &&
      generated[0].direction === 'en-vi' &&
      autoSpeakChoice
    ) {
      playQuestionAudio(generated[0], dictationAccent, 1, 'prompt');
    }
  };

  const handleSelectOption = useCallback(
    (option) => {
      if (!currentQuestion || selectedOptionId !== null) return;
      setSelectedOptionId(option.id);
      onRecordResult(currentQuestion.wordId, option.isCorrect);
      setRecords((prev) => [
        ...prev,
        {
          question: currentQuestion,
          selectedOptionId: option.id,
          selectedLabel: option.label,
          isCorrect: option.isCorrect,
        },
      ]);

      // Vietnamese -> English: speak the clicked English word (right word if right; clicked wrong word if wrong)
      if (
        currentQuestion.questionType === 'choice' &&
        currentQuestion.direction === 'vi-en' &&
        autoSpeakChoice
      ) {
        const audioUrl = dictationAccent === 'uk' ? option.audioUk : option.audioUs;
        handleSpeak(option.label, dictationAccent, audioUrl, `option-${option.id}`, 1);
      }
    },
    [
      currentQuestion,
      selectedOptionId,
      onRecordResult,
      autoSpeakChoice,
      dictationAccent,
      handleSpeak,
    ]
  );

  const handleSubmitTyped = useCallback(
    (e) => {
      e.preventDefault();
      if (!currentQuestion || selectedOptionId !== null) return;
      const trimmed = typedInput.trim();
      if (!trimmed) {
        setTypedError('Hãy nhập đáp án trước khi kiểm tra.');
        typedInputRef.current?.focus();
        return;
      }

      const baseCheck = checkTypedAnswer(trimmed, currentQuestion.correctAnswer);
      const tokenCheck =
        currentQuestion.questionType === 'cloze' && currentQuestion.matchedToken
          ? checkTypedAnswer(trimmed, currentQuestion.matchedToken)
          : { isCorrect: false };
      const isCorrect = baseCheck.isCorrect || tokenCheck.isCorrect;

      setTypedError(null);
      setSelectedOptionId('typed');
      onRecordResult(currentQuestion.wordId, isCorrect);
      setRecords((prev) => [
        ...prev,
        {
          question: currentQuestion,
          selectedOptionId: 'typed',
          selectedLabel: trimmed,
          isCorrect,
        },
      ]);
      window.requestAnimationFrame(() => {
        nextBtnRef.current?.focus();
      });
    },
    [currentQuestion, selectedOptionId, typedInput, onRecordResult]
  );

  const handleNext = useCallback(() => {
    if (phase !== 'playing') return;
    stopActiveSpeech();
    if (currentIndex + 1 >= questions.length) {
      const correctNow = records.filter((r) => r.isCorrect).length;
      if (records.length > 0) {
        onQuizComplete?.({
          totalCount: records.length,
          correctCount: correctNow,
        });
      }
      if (records.length > 0 && correctNow === records.length) {
        celebrationManager.burst(
          window.innerWidth / 2,
          window.innerHeight * 0.35,
          'day_complete'
        );
      }
      setShowWrongAnswersList(false);
      setPhase('summary');
      return;
    }
    const nextIdx = currentIndex + 1;
    const nextQuestion = questions[nextIdx];
    setCurrentIndex(nextIdx);
    setSelectedOptionId(null);
    setTypedInput('');
    setTypedError(null);
    setShowDictationMeaning(false);

    if (nextQuestion && nextQuestion.questionType === 'dictation') {
      playQuestionAudio(nextQuestion, dictationAccent, dictationRate, 'dict-main');
    } else if (
      nextQuestion &&
      nextQuestion.questionType === 'choice' &&
      nextQuestion.direction === 'en-vi' &&
      autoSpeakChoice
    ) {
      playQuestionAudio(nextQuestion, dictationAccent, 1, 'prompt');
    }
  }, [
    phase,
    stopActiveSpeech,
    currentIndex,
    questions,
    records,
    onQuizComplete,
    playQuestionAudio,
    dictationAccent,
    dictationRate,
    autoSpeakChoice,
  ]);

  // Keyboard shortcuts during quiz (1-4 for choices, R/Alt+R to replay dictation, Enter to continue)
  useEffect(() => {
    if (phase !== 'playing' || !currentQuestion) return;

    const handleKeyDown = (e) => {
      const target = e.target;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if (
        currentQuestion.questionType === 'dictation' &&
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.key.toLowerCase() === 'r'
      ) {
        e.preventDefault();
        playQuestionAudio(currentQuestion, dictationAccent, dictationRate, 'dict-main');
        return;
      }

      if (isEditable) return;

      if (
        currentQuestion.questionType === 'dictation' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'r'
      ) {
        e.preventDefault();
        playQuestionAudio(currentQuestion, dictationAccent, dictationRate, 'dict-main');
        return;
      }

      if (
        !hasAnswered &&
        currentQuestion.questionType === 'choice' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentQuestion.options.length) {
          e.preventDefault();
          handleSelectOption(currentQuestion.options[idx]);
        }
      } else if (
        hasAnswered &&
        e.key === 'Enter' &&
        target?.tagName !== 'BUTTON' &&
        target?.tagName !== 'A'
      ) {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    phase,
    currentQuestion,
    hasAnswered,
    handleSelectOption,
    handleNext,
    playQuestionAudio,
    dictationAccent,
    dictationRate,
  ]);

  const renderSpeakerButtons = (question, keyPrefix = 'q') => (
    <div className="vocab-quiz-speakers">
      <button
        type="button"
        onClick={() =>
          handleSpeak(question.word, 'us', question.audioUs, `${keyPrefix}-us`)
        }
        aria-label={`Phát âm ${question.word} giọng Anh-Mỹ`}
        title="Nghe phát âm Anh-Mỹ (US)"
        className={`vocab-speaker-btn ${playingKey === `${keyPrefix}-us` ? 'is-playing' : ''}`}
      >
        <Volume2 size={13} aria-hidden="true" />
        <span>US</span>
      </button>
      <button
        type="button"
        onClick={() =>
          handleSpeak(question.word, 'uk', question.audioUk, `${keyPrefix}-uk`)
        }
        aria-label={`Phát âm ${question.word} giọng Anh-Anh`}
        title="Nghe phát âm Anh-Anh (UK)"
        className={`vocab-speaker-btn ${playingKey === `${keyPrefix}-uk` ? 'is-playing' : ''}`}
      >
        <Volume2 size={13} aria-hidden="true" />
        <span>UK</span>
      </button>
    </div>
  );

  // Empty gate when user has 0 words at all
  if (phase === 'setup' && uniqueWords.length === 0) {
    return (
      <section className="vocab-quiz-wrap">
        <div className="vocab-empty">
          <div className="vocab-empty-icon">
            <Brain size={26} aria-hidden="true" />
          </div>
          <h3>Cần thêm từ vựng để bắt đầu luyện tập</h3>
          <p>
            Hãy thêm ít nhất <strong>1 từ vựng</strong> để luyện Điền vào câu / Nghe &amp; Gõ,
            hoặc <strong>4 từ có nghĩa khác nhau</strong> để làm trắc nghiệm 4 đáp án.
          </p>

          <button
            type="button"
            onClick={onGoToWords}
            className="vocab-btn vocab-btn-primary"
            style={{ marginTop: '1.35rem' }}
          >
            <BookPlus size={16} aria-hidden="true" />
            <span>Thêm từ vựng ngay</span>
          </button>
        </div>
      </section>
    );
  }

  // SETUP SCREEN
  if (phase === 'setup') {
    const poolCount = modeEligibility.selectedPoolCount;
    const effectiveCount =
      countOption === 'all' ? poolCount : Math.min(countOption, poolCount);

    return (
      <section className="vocab-quiz-wrap">
        <div className="vocab-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
          <div>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Luyện tập TOEIC thực chiến
            </h3>
            <p style={{ marginTop: '0.25rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Hỗ trợ trắc nghiệm, điền từ vào câu (Cloze), nghe gõ chính tả (Dictation) và ôn tập
              theo thời điểm vàng SRS.
            </p>
          </div>

          {srsBannerNotice && (
            <div role="status" className="vocab-srs-setup-notice">
              <Clock size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{srsBannerNotice}</span>
            </div>
          )}

          {/* Part Multi-Select + SRS Due Queue Toggle */}
          <div>
            <div className="vocab-section-header">
              <span className="vocab-label" style={{ marginBottom: 0 }}>
                Chọn Part ôn tập
              </span>
              <span className="vocab-section-sub">Có thể chọn nhiều Part cùng lúc</span>
            </div>

            <div className="vocab-chip-group">
              <button
                type="button"
                onClick={() => setSelectedParts([])}
                aria-pressed={selectedParts.length === 0}
                className={`vocab-chip ${selectedParts.length === 0 ? 'active' : ''}`}
              >
                Tất cả ({uniqueWords.length})
              </button>

              {ASSIGNABLE_TOEIC_PARTS.map((p) => {
                const count = partCounts[p.value] || 0;
                const active = selectedParts.includes(p.value);
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => togglePart(p.value)}
                    aria-pressed={active}
                    className={`vocab-chip ${active ? 'active' : ''} ${
                      !active && count === 0 ? 'dimmed' : ''
                    }`}
                  >
                    {p.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="vocab-srs-setup-row">
              <button
                type="button"
                onClick={() => {
                  setDueOnly((prev) => !prev);
                  setSrsBannerNotice(null);
                }}
                aria-pressed={dueOnly}
                className={`vocab-chip vocab-due-filter-chip ${dueOnly ? 'active' : ''}`}
              >
                <Clock size={14} aria-hidden="true" />
                <span>Chỉ ôn từ đến hạn hôm nay ({dueWordsInParts.length})</span>
              </button>
              {dueOnly && (
                <span className="vocab-section-sub">
                  Ưu tiên các từ quá hạn lâu nhất trước.
                </span>
              )}
            </div>

            {modeEligibility.usesFallbackDistractors && (
              <p
                style={{
                  marginTop: '0.6rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.4rem',
                  fontSize: '0.76rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <Info
                  size={14}
                  style={{ flexShrink: 0, marginTop: 2, color: 'var(--v-accent-text)' }}
                  aria-hidden="true"
                />
                <span>
                  Part đã chọn có ít hơn 4 ứng viên — câu hỏi vẫn chỉ lấy trong Part đã chọn,
                  còn đáp án nhiễu sẽ bổ sung từ toàn bộ danh sách từ vựng.
                </span>
              </p>
            )}
          </div>

          {/* Mode */}
          <div>
            <span className="vocab-label" style={{ marginBottom: 0 }}>
              Chọn chế độ
            </span>
            <div className="vocab-mode-grid">
              {MODE_OPTIONS.map((item) => {
                const active = mode === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setMode(item.value)}
                    aria-pressed={active}
                    className={`vocab-mode-card ${active ? 'active' : ''}`}
                  >
                    <p className="vocab-mode-title">{item.title}</p>
                    <p className="vocab-mode-desc">{item.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Count */}
          <div>
            <span className="vocab-label" style={{ marginBottom: 0 }}>
              Số lượng câu hỏi
            </span>
            <div className="vocab-count-grid">
              {COUNT_OPTIONS.map((item) => {
                const active = countOption === item.value;
                return (
                  <button
                    key={String(item.value)}
                    type="button"
                    onClick={() => setCountOption(item.value)}
                    aria-pressed={active}
                    className={`vocab-btn ${active ? 'vocab-btn-primary' : ''}`}
                  >
                    {item.value === 'all' ? `Tất cả (${poolCount})` : item.label}
                  </button>
                );
              })}
            </div>
            {countOption !== 'all' && poolCount > 0 && countOption > poolCount && (
              <p style={{ marginTop: '0.45rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Phạm vi đã chọn hiện có {poolCount} từ — bài kiểm tra sẽ gồm {effectiveCount}{' '}
                câu hỏi.
              </p>
            )}
          </div>

          {!modeEligibility.eligible &&
            modeEligibility.reason === 'insufficient-meanings' && (
              <div role="alert" className="vocab-alert" style={{ marginTop: 0 }}>
                <div className="vocab-alert-body">
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>
                    Chế độ trắc nghiệm 4 đáp án cần ít nhất 4 nghĩa tiếng Việt khác nhau (hiện có{' '}
                    <strong>{modeEligibility.uniqueMeaningCount}/4</strong>). Bạn có thể thêm từ
                    mới hoặc chuyển sang <strong>Điền vào câu (Cloze)</strong> /{' '}
                    <strong>Nghe &amp; Gõ (Dictation)</strong>.
                  </span>
                </div>
                <div className="vocab-alert-actions">
                  <button
                    type="button"
                    onClick={onGoToWords}
                    className="vocab-btn vocab-btn-sm"
                  >
                    <BookPlus size={14} aria-hidden="true" />
                    <span>Thêm từ vựng</span>
                  </button>
                </div>
              </div>
            )}

          {!modeEligibility.eligible &&
            modeEligibility.reason === 'empty-part-selection' && (
              <div role="alert" className="vocab-alert" style={{ marginTop: 0 }}>
                <div className="vocab-alert-body">
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>
                    Chưa có từ vựng nào thuộc Part đã chọn. Hãy chọn Part khác, chọn{' '}
                    <strong>Tất cả</strong>, hoặc thêm từ mới.
                  </span>
                </div>
              </div>
            )}

          {!modeEligibility.eligible &&
            modeEligibility.reason === 'no-due-words' && (
              <div role="alert" className="vocab-alert" style={{ marginTop: 0 }}>
                <div className="vocab-alert-body">
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>
                    Không có từ nào đến hạn ôn trong phạm vi đã chọn. Hãy tắt chip{' '}
                    <strong>Chỉ ôn từ đến hạn hôm nay</strong> hoặc chọn thêm Part khác.
                  </span>
                </div>
              </div>
            )}

          {!modeEligibility.eligible &&
            modeEligibility.reason === 'no-cloze-examples' && (
              <div role="alert" className="vocab-alert" style={{ marginTop: 0 }}>
                <div className="vocab-alert-body">
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>
                    Chưa có từ nào trong phạm vi này có câu ví dụ chứa chính từ cần học. Hãy bổ
                    sung câu ví dụ ở tab Từ vựng hoặc thử chế độ <strong>Nghe &amp; Gõ</strong>.
                  </span>
                </div>
                <div className="vocab-alert-actions">
                  <button
                    type="button"
                    onClick={onGoToWords}
                    className="vocab-btn vocab-btn-sm"
                  >
                    <BookPlus size={14} aria-hidden="true" />
                    <span>Bổ sung câu ví dụ</span>
                  </button>
                </div>
              </div>
            )}

          {!modeEligibility.eligible &&
            modeEligibility.reason === 'insufficient-english-words' && (
              <div role="alert" className="vocab-alert" style={{ marginTop: 0 }}>
                <div className="vocab-alert-body">
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>
                    Chế độ <strong>Việt → Anh</strong> cần ít nhất 4 từ tiếng Anh khác nhau
                    (hiện có {modeEligibility.uniqueWordCount}). Hãy thêm từ mới hoặc chọn{' '}
                    <strong>Anh → Việt</strong>.
                  </span>
                </div>
              </div>
            )}

          <button
            type="button"
            onClick={startQuiz}
            disabled={!modeEligibility.eligible}
            className="vocab-btn vocab-btn-primary"
            style={{ width: '100%', minHeight: 48 }}
          >
            <Play size={16} aria-hidden="true" />
            <span>Bắt đầu làm bài ({effectiveCount} câu)</span>
          </button>
        </div>
      </section>
    );
  }

  // PLAYING SCREEN
  if (phase === 'playing' && currentQuestion) {
    const posMeta = PART_OF_SPEECH_MAP[currentQuestion.partOfSpeech];
    const partMeta = TOEIC_PART_MAP[currentQuestion.part];
    const correctSoFar = records.filter((r) => r.isCorrect).length;
    const progressPercent =
      ((currentIndex + (hasAnswered ? 1 : 0)) / questions.length) * 100;
    const latestRecord = hasAnswered ? records[records.length - 1] : null;
    const isCloze = currentQuestion.questionType === 'cloze';
    const isDictation = currentQuestion.questionType === 'dictation';
    const isChoice = currentQuestion.questionType === 'choice';

    let headerLabel = 'Chọn nghĩa tiếng Việt đúng';
    if (isChoice && currentQuestion.direction === 'vi-en') {
      headerLabel = 'Chọn từ tiếng Anh đúng';
    } else if (isCloze) {
      headerLabel = 'Điền từ tiếng Anh thích hợp vào chỗ trống';
    } else if (isDictation) {
      headerLabel = 'Nghe phát âm và gõ lại đúng chính tả';
    }

    const clozeParts = isCloze ? currentQuestion.clozeSentence.split('_____') : [];

    return (
      <section className="vocab-quiz-wrap">
        <div className="vocab-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.92rem', fontWeight: 800 }}>
              Câu {currentIndex + 1} / {questions.length}
            </span>
            {isRetryRound && <span className="vocab-weak-pill">Ôn câu sai</span>}
            {dueOnly && !isRetryRound && (
              <span className="vocab-due-pill">
                <Clock size={11} aria-hidden="true" />
                <span>SRS</span>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isChoice && (
              <>
                <button
                  type="button"
                  onClick={() => setAutoSpeakChoice((prev) => !prev)}
                  aria-pressed={autoSpeakChoice}
                  className={`vocab-btn vocab-btn-sm vocab-autospeak-btn ${autoSpeakChoice ? 'is-on' : ''}`}
                  title={
                    autoSpeakChoice
                      ? 'Đang bật tự động đọc tiếng Anh'
                      : 'Đang tắt tự động đọc tiếng Anh'
                  }
                >
                  {autoSpeakChoice ? (
                    <Volume2 size={14} aria-hidden="true" />
                  ) : (
                    <VolumeX size={14} aria-hidden="true" />
                  )}
                  <span>Tự đọc: {autoSpeakChoice ? 'Bật' : 'Tắt'}</span>
                </button>
                <div className="vocab-segmented vocab-segmented-sm" role="group" aria-label="Chọn giọng đọc">
                  <button
                    type="button"
                    aria-pressed={dictationAccent === 'us'}
                    onClick={() => setDictationAccent('us')}
                    className={`vocab-segmented-btn ${dictationAccent === 'us' ? 'active' : ''}`}
                  >
                    US
                  </button>
                  <button
                    type="button"
                    aria-pressed={dictationAccent === 'uk'}
                    onClick={() => setDictationAccent('uk')}
                    className={`vocab-segmented-btn ${dictationAccent === 'uk' ? 'active' : ''}`}
                  >
                    UK
                  </button>
                </div>
              </>
            )}
            <span className="vocab-badge pos-verb tabular-nums">Đúng: {correctSoFar}</span>
            <button
              type="button"
              onClick={handleExitToSetup}
              className="vocab-btn vocab-btn-sm"
            >
              Thoát
            </button>
          </div>
        </div>

        <div
          className="vocab-progress-track"
          role="progressbar"
          aria-valuenow={Math.round(progressPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Tiến độ bài luyện tập"
        >
          <div className="vocab-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>

        <div className="vocab-card">
          <div className="vocab-section-header">
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: 'var(--text-secondary)',
              }}
            >
              {headerLabel}
            </span>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {posMeta && (
                <span className={`vocab-badge ${posMeta.colorClass}`}>{posMeta.label}</span>
              )}
              {partMeta && (
                <span className={`vocab-badge ${partMeta.colorClass}`}>{partMeta.label}</span>
              )}
            </div>
          </div>

          {audioNotice && (
            <div role="status" className="vocab-quiz-audio-notice">
              <span>{audioNotice}</span>
            </div>
          )}

          {/* CHOICE MODE */}
          {isChoice && (
            <>
              <div className="vocab-quiz-prompt-row">
                <p className="vocab-quiz-prompt">{currentQuestion.prompt}</p>
                {currentQuestion.direction === 'en-vi' &&
                  renderSpeakerButtons(currentQuestion, 'prompt')}
              </div>

              <div className="vocab-options-list">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedOptionId === option.id;
                  const hideViEnCorrect =
                    currentQuestion.direction === 'vi-en' &&
                    hasAnswered &&
                    !latestRecord?.isCorrect;

                  let stateClass = '';
                  if (hasAnswered) {
                    if (isSelected && option.isCorrect) stateClass = 'correct is-pop';
                    else if (isSelected && !option.isCorrect) stateClass = 'wrong is-shake';
                    else if (option.isCorrect && !hideViEnCorrect) stateClass = 'correct';
                    else stateClass = 'muted';
                  }

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={hasAnswered}
                      onClick={() => handleSelectOption(option)}
                      className={`vocab-option-btn ${stateClass}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <span className="vocab-option-key">{OPTION_LETTERS[idx]}</span>
                        <span>{option.label}</span>
                      </div>
                      {hasAnswered && option.isCorrect && !hideViEnCorrect && (
                        <CheckCircle2 size={19} aria-hidden="true" />
                      )}
                      {hasAnswered && isSelected && !option.isCorrect && (
                        <XCircle size={19} aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* CLOZE MODE */}
          {isCloze && (
            <div className="vocab-cloze-panel">
              <p className="vocab-cloze-sentence">
                {clozeParts.map((part, idx) => (
                  <React.Fragment key={idx}>
                    {part}
                    {idx < clozeParts.length - 1 && (
                      <span
                        className={`vocab-cloze-blank ${
                          hasAnswered
                            ? latestRecord?.isCorrect
                              ? 'is-correct'
                              : 'is-wrong'
                            : ''
                        }`}
                      >
                        {hasAnswered
                          ? currentQuestion.matchedToken || currentQuestion.correctAnswer
                          : '_____'}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </p>

              <p className="vocab-cloze-hint">
                <span>Gợi ý nghĩa:</span> <strong>{currentQuestion.meaning}</strong>
              </p>

              <form onSubmit={handleSubmitTyped} className="vocab-typed-form" noValidate>
                <label htmlFor="vocab-typed-answer" className="sr-only">
                  Nhập từ tiếng Anh cần điền
                </label>
                <div className="vocab-typed-row">
                  <input
                    ref={typedInputRef}
                    id="vocab-typed-answer"
                    type="text"
                    value={typedInput}
                    disabled={hasAnswered}
                    onChange={(e) => {
                      setTypedInput(e.target.value);
                      if (typedError) setTypedError(null);
                    }}
                    placeholder="Gõ từ tiếng Anh và nhấn Enter..."
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="vocab-input vocab-typed-input"
                  />
                  {!hasAnswered && (
                    <button type="submit" className="vocab-btn vocab-btn-primary">
                      Kiểm tra
                    </button>
                  )}
                </div>
                {typedError && (
                  <p role="alert" className="vocab-form-error" style={{ marginTop: 0 }}>
                    {typedError}
                  </p>
                )}
              </form>
            </div>
          )}

          {/* DICTATION MODE */}
          {isDictation && (
            <div className="vocab-dictation-panel">
              <div className="vocab-dictation-main">
                <button
                  type="button"
                  onClick={() =>
                    playQuestionAudio(
                      currentQuestion,
                      dictationAccent,
                      dictationRate,
                      'dict-main'
                    )
                  }
                  className={`vocab-btn vocab-btn-primary vocab-dictation-play-btn ${
                    playingKey === `dict-main-${dictationAccent}` ? 'is-playing' : ''
                  }`}
                >
                  <Headphones size={20} aria-hidden="true" />
                  <span>Nghe phát âm</span>
                  <kbd className="vocab-dictation-kbd">R</kbd>
                </button>

                <div className="vocab-dictation-controls">
                  <div className="vocab-segmented" role="group" aria-label="Chọn giọng phát âm">
                    <button
                      type="button"
                      aria-pressed={dictationAccent === 'us'}
                      onClick={() => {
                        setDictationAccent('us');
                        playQuestionAudio(currentQuestion, 'us', dictationRate, 'dict-main');
                      }}
                      className={`vocab-segmented-btn ${dictationAccent === 'us' ? 'active' : ''}`}
                    >
                      US
                    </button>
                    <button
                      type="button"
                      aria-pressed={dictationAccent === 'uk'}
                      onClick={() => {
                        setDictationAccent('uk');
                        playQuestionAudio(currentQuestion, 'uk', dictationRate, 'dict-main');
                      }}
                      className={`vocab-segmented-btn ${dictationAccent === 'uk' ? 'active' : ''}`}
                    >
                      UK
                    </button>
                  </div>

                  <div className="vocab-segmented" role="group" aria-label="Chọn tốc độ đọc">
                    <button
                      type="button"
                      aria-pressed={dictationRate === 0.85}
                      onClick={() => {
                        setDictationRate(0.85);
                        playQuestionAudio(currentQuestion, dictationAccent, 0.85, 'dict-main');
                      }}
                      className={`vocab-segmented-btn ${dictationRate === 0.85 ? 'active' : ''}`}
                    >
                      0.85x
                    </button>
                    <button
                      type="button"
                      aria-pressed={dictationRate === 1}
                      onClick={() => {
                        setDictationRate(1);
                        playQuestionAudio(currentQuestion, dictationAccent, 1, 'dict-main');
                      }}
                      className={`vocab-segmented-btn ${dictationRate === 1 ? 'active' : ''}`}
                    >
                      1.0x
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-pressed={showDictationMeaning}
                    onClick={() => setShowDictationMeaning((prev) => !prev)}
                    className="vocab-btn vocab-btn-sm"
                  >
                    <Eye size={14} aria-hidden="true" />
                    <span>{showDictationMeaning ? 'Ẩn gợi ý' : 'Gợi ý nghĩa'}</span>
                  </button>
                </div>

                {showDictationMeaning && (
                  <p className="vocab-hint-box">
                    Nghĩa tiếng Việt: <strong>{currentQuestion.meaning}</strong>
                  </p>
                )}

                <p className="vocab-section-sub">
                  Nhấn <kbd className="vocab-kbd">Alt + R</kbd> khi đang gõ (hoặc{' '}
                  <kbd className="vocab-kbd">R</kbd>) để nghe lại nhanh.
                </p>
              </div>

              <form onSubmit={handleSubmitTyped} className="vocab-typed-form" noValidate>
                <label htmlFor="vocab-typed-answer" className="sr-only">
                  Gõ lại từ tiếng Anh bạn vừa nghe
                </label>
                <div className="vocab-typed-row">
                  <input
                    ref={typedInputRef}
                    id="vocab-typed-answer"
                    type="text"
                    value={typedInput}
                    disabled={hasAnswered}
                    onChange={(e) => {
                      setTypedInput(e.target.value);
                      if (typedError) setTypedError(null);
                    }}
                    placeholder="Gõ từ bạn vừa nghe và nhấn Enter..."
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="vocab-input vocab-typed-input"
                  />
                  {!hasAnswered && (
                    <button type="submit" className="vocab-btn vocab-btn-primary">
                      Kiểm tra
                    </button>
                  )}
                </div>
                {typedError && (
                  <p role="alert" className="vocab-form-error" style={{ marginTop: 0 }}>
                    {typedError}
                  </p>
                )}
              </form>
            </div>
          )}

          {/* FEEDBACK PANEL */}
          {hasAnswered && latestRecord && (() => {
            const isHiddenViEnWrong =
              isChoice && currentQuestion.direction === 'vi-en' && !latestRecord.isCorrect;

            return (
              <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div
                  role="status"
                  className={`vocab-quiz-feedback ${
                    latestRecord.isCorrect ? 'correct' : 'wrong'
                  }`}
                >
                  <div className="vocab-feedback-head">
                    <div>
                      <p style={{ fontWeight: 700 }}>
                        {latestRecord.isCorrect
                          ? 'Chính xác! Rất tốt.'
                          : isHiddenViEnWrong
                            ? `Chưa đúng! Bạn vừa chọn "${latestRecord.selectedLabel}". Câu này đã lưu để ôn lại ở phần Làm lại câu sai.`
                            : isChoice
                              ? `Chưa đúng. Đáp án đúng là: ${currentQuestion.correctAnswer}`
                              : isCloze
                                ? 'Chưa đúng. Cùng so sánh nhé:'
                                : 'Chưa đúng chính tả. Cùng so sánh nhé:'}
                      </p>
                      {!isHiddenViEnWrong &&
                        (isDictation || (isChoice && currentQuestion.direction === 'vi-en')) && (
                          <p className="vocab-feedback-word-meta">
                            <strong>{currentQuestion.word}</strong>
                            {currentQuestion.phonetic && (
                              <span className="vocab-feedback-ipa"> {currentQuestion.phonetic}</span>
                            )}
                            <span> — {currentQuestion.meaning}</span>
                          </p>
                        )}
                      {isCloze && currentQuestion.phonetic && (
                        <p className="vocab-feedback-word-meta">
                          <strong>{currentQuestion.word}</strong>
                          <span className="vocab-feedback-ipa"> {currentQuestion.phonetic}</span>
                          {currentQuestion.matchedToken &&
                            currentQuestion.matchedToken.toLowerCase() !==
                              currentQuestion.correctAnswer.toLowerCase() && (
                              <span> (trong câu: {currentQuestion.matchedToken})</span>
                            )}
                        </p>
                      )}
                    </div>

                    {!isHiddenViEnWrong && renderSpeakerButtons(currentQuestion, 'feedback')}
                  </div>

                  {!latestRecord.isCorrect && !isChoice && (
                    <div className="vocab-typed-compare">
                      <div className="vocab-compare-row is-wrong">
                        <span>Bạn gõ:</span>
                        <strong>{latestRecord.selectedLabel}</strong>
                      </div>
                      <div className="vocab-compare-row is-correct">
                        <span>Đáp án đúng:</span>
                        <strong>
                          {currentQuestion.correctAnswer}
                          {isCloze &&
                          currentQuestion.matchedToken &&
                          currentQuestion.matchedToken.toLowerCase() !==
                            currentQuestion.correctAnswer.toLowerCase()
                            ? ` (${currentQuestion.matchedToken})`
                            : ''}
                        </strong>
                      </div>
                    </div>
                  )}

                  {!isHiddenViEnWrong && currentQuestion.example && (
                    <p style={{ marginTop: '0.45rem', fontSize: '0.78rem', fontStyle: 'italic' }}>
                      Ví dụ: &ldquo;{currentQuestion.example}&rdquo;
                    </p>
                  )}
                </div>

                <button
                  ref={nextBtnRef}
                  type="button"
                  onClick={handleNext}
                  className="vocab-btn vocab-btn-primary"
                  style={{ width: '100%', minHeight: 46 }}
                >
                  <span>
                    {currentIndex + 1 >= questions.length ? 'Xem kết quả' : 'Câu tiếp theo'}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })()}
        </div>
      </section>
    );
  }

  // SUMMARY SCREEN
  const totalCount = records.length;
  const correctCount = records.filter((r) => r.isCorrect).length;
  const wrongRecords = records.filter((r) => !r.isCorrect);
  const percent = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  let summaryMessage = 'Cố lên nhé! Hãy ôn lại các câu sai để nhớ sâu hơn.';
  if (percent === 100) {
    summaryMessage = 'Xuất sắc! Bạn đã trả lời đúng tất cả các câu hỏi.';
  } else if (percent >= 70) {
    summaryMessage = 'Làm tốt lắm! Bạn đang ghi nhớ từ vựng rất chắc.';
  }

  return (
    <section className="vocab-quiz-wrap">
      <div className="vocab-card" style={{ textAlign: 'center', padding: '1.75rem 1.5rem' }}>
        <div className="vocab-empty-icon" style={{ margin: '0 auto 0.85rem' }}>
          <Trophy size={26} aria-hidden="true" />
        </div>
        <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
          Hoàn thành bài luyện tập!
        </h3>
        <p style={{ marginTop: '0.35rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          {summaryMessage}
        </p>

        <div className="vocab-summary-score">
          <span className="vocab-summary-big">
            {correctCount}/{totalCount}
          </span>
          <span className="vocab-badge pos-verb" style={{ fontSize: '0.84rem' }}>
            {percent}%
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.65rem' }}>
          {wrongRecords.length > 0 && (
            <button
              type="button"
              onClick={startRetryWrong}
              className="vocab-btn vocab-btn-primary"
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Làm lại câu sai ({wrongRecords.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExitToSetup}
            className={`vocab-btn ${wrongRecords.length === 0 ? 'vocab-btn-primary' : ''}`}
          >
            Làm bài mới
          </button>
        </div>
      </div>

      {wrongRecords.length > 0 && (
        <div className="vocab-card">
          <div className="vocab-section-header" style={{ marginBottom: showWrongAnswersList ? '0.85rem' : 0 }}>
            <div>
              <h4 style={{ fontSize: '0.96rem', fontWeight: 800 }}>
                Câu trả lời sai ({wrongRecords.length})
              </h4>
              <p className="vocab-section-sub" style={{ marginTop: '0.15rem' }}>
                {showWrongAnswersList
                  ? 'Đang hiển thị đáp án đúng để bạn đối chiếu.'
                  : 'Đáp án đúng đang tạm ẩn để bạn bấm "Làm lại câu sai" tự nhớ lại.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWrongAnswersList((prev) => !prev)}
              aria-expanded={showWrongAnswersList}
              className="vocab-btn vocab-btn-sm"
            >
              {showWrongAnswersList ? (
                <>
                  <EyeOff size={14} aria-hidden="true" />
                  <span>Ẩn đáp án</span>
                </>
              ) : (
                <>
                  <Eye size={14} aria-hidden="true" />
                  <span>Xem đáp án câu sai</span>
                </>
              )}
            </button>
          </div>
          {showWrongAnswersList && (
            <ul className="vocab-wrong-list">
              {wrongRecords.map((rec) => {
                const posMeta = PART_OF_SPEECH_MAP[rec.question.partOfSpeech];
                const partMeta = TOEIC_PART_MAP[rec.question.part];
                const isChoiceItem = rec.question.questionType === 'choice';
                return (
                  <li key={rec.question.id} className="vocab-wrong-item">
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                      <strong style={{ fontSize: '0.98rem' }}>{rec.question.word}</strong>
                      {rec.question.phonetic && (
                        <span className="vocab-word-ipa" style={{ marginTop: 0 }}>
                          {rec.question.phonetic}
                        </span>
                      )}
                      <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                        — {rec.question.meaning}
                      </span>
                      {posMeta && (
                        <span className={`vocab-badge ${posMeta.colorClass}`}>{posMeta.label}</span>
                      )}
                      {partMeta && (
                        <span className={`vocab-badge ${partMeta.colorClass}`}>{partMeta.label}</span>
                      )}
                    </div>
                    <div style={{ marginTop: '0.4rem', fontSize: '0.84rem', lineHeight: 1.55 }}>
                      <p className="vocab-stat-err">
                        {isChoiceItem ? 'Bạn chọn: ' : 'Bạn gõ: '}
                        <span style={{ textDecoration: 'line-through' }}>{rec.selectedLabel}</span>
                      </p>
                      <p className="vocab-stat-ok">Đáp án đúng: {rec.question.correctAnswer}</p>
                      {rec.question.example && (
                        <p style={{ fontSize: '0.78rem', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                          Ví dụ: &ldquo;{rec.question.example}&rdquo;
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
