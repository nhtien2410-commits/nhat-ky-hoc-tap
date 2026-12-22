import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookPlus,
  Brain,
  CheckCircle2,
  Info,
  Play,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  ASSIGNABLE_TOEIC_PARTS,
  PART_OF_SPEECH_MAP,
  TOEIC_PART_MAP,
} from '../../services/vocabConstants';
import {
  generateQuizQuestions,
  generateRetryQuestions,
  getQuizEligibility,
  uniqueWordsByKey,
} from '../../services/vocabQuiz';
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
];

const COUNT_OPTIONS = [
  { value: 5, label: '5 câu' },
  { value: 10, label: '10 câu' },
  { value: 20, label: '20 câu' },
  { value: 'all', label: 'Tất cả' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export default function VocabQuizView({ words, onRecordResult, onGoToWords }) {
  const [phase, setPhase] = useState('setup');
  const [mode, setMode] = useState('en-vi');
  const [countOption, setCountOption] = useState(5);
  const [selectedParts, setSelectedParts] = useState([]);

  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [records, setRecords] = useState([]);
  const [isRetryRound, setIsRetryRound] = useState(false);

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

  const baseEligibility = useMemo(
    () => getQuizEligibility(uniqueWords, 'en-vi'),
    [uniqueWords]
  );
  const modeEligibility = useMemo(
    () => getQuizEligibility(uniqueWords, mode, selectedParts),
    [uniqueWords, mode, selectedParts]
  );

  const currentQuestion = questions[currentIndex];
  const hasAnswered = selectedOptionId !== null;

  const togglePart = (partVal) => {
    setSelectedParts((prev) =>
      prev.includes(partVal)
        ? prev.filter((item) => item !== partVal)
        : [...prev, partVal]
    );
  };

  const startQuiz = () => {
    const generated = generateQuizQuestions(
      uniqueWords,
      mode,
      countOption,
      Math.random,
      selectedParts
    );
    if (generated.length === 0) return;
    setQuestions(generated);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setRecords([]);
    setIsRetryRound(false);
    setPhase('playing');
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
      setPhase('setup');
      return;
    }
    setQuestions(generated);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setRecords([]);
    setIsRetryRound(true);
    setPhase('playing');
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
    },
    [currentQuestion, selectedOptionId, onRecordResult]
  );

  const handleNext = useCallback(() => {
    if (currentIndex + 1 >= questions.length) {
      const correctNow = records.filter((r) => r.isCorrect).length;
      if (records.length > 0 && correctNow === records.length) {
        celebrationManager.burst(
          window.innerWidth / 2,
          window.innerHeight * 0.35,
          'day_complete'
        );
      }
      setPhase('summary');
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setSelectedOptionId(null);
  }, [currentIndex, questions.length, records]);

  // Keyboard shortcuts during quiz (1-4 to pick, Enter to continue)
  useEffect(() => {
    if (phase !== 'playing' || !currentQuestion) return;

    const handleKeyDown = (e) => {
      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (!hasAnswered) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentQuestion.options.length) {
          e.preventDefault();
          handleSelectOption(currentQuestion.options[idx]);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, currentQuestion, hasAnswered, handleSelectOption, handleNext]);

  // Gate when globally < 4 unique meanings
  if (phase === 'setup' && !baseEligibility.eligible) {
    return (
      <section className="vocab-quiz-wrap">
        <div className="vocab-empty">
          <div className="vocab-empty-icon">
            <Brain size={26} aria-hidden="true" />
          </div>
          <h3>Cần thêm từ vựng để làm trắc nghiệm</h3>
          <p>
            Bạn cần lưu ít nhất <strong>4 từ vựng có nghĩa tiếng Việt khác nhau</strong> để
            tạo câu hỏi trắc nghiệm 4 đáp án.
          </p>

          <div style={{ width: '100%', maxWidth: 280, marginTop: '1.1rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.76rem',
                color: 'var(--text-secondary)',
                marginBottom: '0.35rem',
              }}
            >
              <span>Tiến độ sẵn sàng</span>
              <span>{baseEligibility.uniqueMeaningCount} / 4 nghĩa khác nhau</span>
            </div>
            <div className="vocab-progress-track">
              <div
                className="vocab-progress-fill"
                style={{
                  width: `${Math.min(100, (baseEligibility.uniqueMeaningCount / 4) * 100)}%`,
                }}
              />
            </div>
          </div>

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
              Luyện tập trắc nghiệm TOEIC
            </h3>
            <p style={{ marginTop: '0.25rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Từ bạn hay trả lời sai sẽ tự động xuất hiện thường xuyên hơn để ôn chắc.
            </p>
          </div>

          {/* Part Multi-Select */}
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

    return (
      <section className="vocab-quiz-wrap">
        <div className="vocab-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.92rem', fontWeight: 800 }}>
              Câu {currentIndex + 1} / {questions.length}
            </span>
            {isRetryRound && <span className="vocab-weak-pill">Ôn câu sai</span>}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="vocab-badge pos-verb">Đúng: {correctSoFar}</span>
            <button
              type="button"
              onClick={() => setPhase('setup')}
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
          aria-label="Tiến độ bài trắc nghiệm"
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
              {currentQuestion.direction === 'en-vi'
                ? 'Chọn nghĩa tiếng Việt đúng'
                : 'Chọn từ tiếng Anh đúng'}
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

          <p className="vocab-quiz-prompt">{currentQuestion.prompt}</p>

          <div className="vocab-options-list">
            {currentQuestion.options.map((option, idx) => {
              const isSelected = selectedOptionId === option.id;
              let stateClass = '';
              if (hasAnswered) {
                if (option.isCorrect) stateClass = 'correct';
                else if (isSelected) stateClass = 'wrong';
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
                  {hasAnswered && option.isCorrect && (
                    <CheckCircle2 size={19} aria-hidden="true" />
                  )}
                  {hasAnswered && isSelected && !option.isCorrect && (
                    <XCircle size={19} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {hasAnswered && latestRecord && (
            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div
                role="status"
                className={`vocab-quiz-feedback ${
                  latestRecord.isCorrect ? 'correct' : 'wrong'
                }`}
              >
                <p style={{ fontWeight: 700 }}>
                  {latestRecord.isCorrect
                    ? 'Chính xác! Rất tốt.'
                    : `Chưa đúng. Đáp án đúng là: ${currentQuestion.correctAnswer}`}
                </p>
                {currentQuestion.example && (
                  <p style={{ marginTop: '0.35rem', fontSize: '0.78rem', fontStyle: 'italic' }}>
                    Ví dụ: &ldquo;{currentQuestion.example}&rdquo;
                  </p>
                )}
              </div>

              <button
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
          )}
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
          Hoàn thành bài trắc nghiệm!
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
            onClick={() => setPhase('setup')}
            className={`vocab-btn ${wrongRecords.length === 0 ? 'vocab-btn-primary' : ''}`}
          >
            Làm bài mới
          </button>
        </div>
      </div>

      {wrongRecords.length > 0 && (
        <div className="vocab-card">
          <h4 style={{ fontSize: '0.96rem', fontWeight: 800 }}>
            Danh sách câu trả lời sai ({wrongRecords.length})
          </h4>
          <ul className="vocab-wrong-list">
            {wrongRecords.map((rec) => {
              const posMeta = PART_OF_SPEECH_MAP[rec.question.partOfSpeech];
              const partMeta = TOEIC_PART_MAP[rec.question.part];
              return (
                <li key={rec.question.id} className="vocab-wrong-item">
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                    <strong style={{ fontSize: '0.98rem' }}>{rec.question.word}</strong>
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
                      Bạn chọn: <span style={{ textDecoration: 'line-through' }}>{rec.selectedLabel}</span>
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
        </div>
      )}
    </section>
  );
}
