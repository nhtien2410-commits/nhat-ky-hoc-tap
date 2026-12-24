import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  CornerDownLeft,
  FileText,
  Languages,
  Loader2,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  Timer,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { searchCommandPalette } from '../services/commandPaletteSearch';
import { lookupDictionaryEntry } from '../services/dictionaryService';
import { speakWord, stopSpeech } from '../services/speechService';
import {
  ASSIGNABLE_TOEIC_PARTS,
  PART_OF_SPEECH_LIST,
  PART_OF_SPEECH_MAP,
  TOEIC_PART_MAP,
} from '../services/vocabConstants';
import { getDueWords } from '../services/vocabSrs';
import {
  loadVocabFormPrefs,
  loadVocabNotes,
  loadWordsWithCleanup,
} from '../services/vocabStorage';
import { findWordsBySpelling, normalizeText } from '../services/vocabUtils';
import '../styles/command-palette.css';

const TASK_STATUS_LABELS = {
  todo: 'Chưa làm',
  in_progress: 'Đang làm',
  pending: 'Chờ duyệt',
  completed: 'Hoàn thành',
  rework: 'Làm lại',
};

function truncateSnippet(text, maxLength = 72) {
  const cleaned = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength)}…` : cleaned;
}

export default function CommandPalette({
  open,
  currentUser,
  theme,
  dueCount = 0,
  tasks = [],
  onClose,
  onTabChange,
  onToggleTheme,
  onOpenPomodoro,
  onGoSrsReview,
  onSelectTask,
  onQuickAddWord,
}) {
  const activeUid = currentUser?.uid || null;

  const [mode, setMode] = useState('search');
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [paletteWords, setPaletteWords] = useState([]);
  const [paletteNotes, setPaletteNotes] = useState([]);
  const [playingWordId, setPlayingWordId] = useState(null);

  // Quick-add sub-view state
  const [wordInput, setWordInput] = useState('');
  const [posInput, setPosInput] = useState('noun');
  const [partInput, setPartInput] = useState('part5');
  const [meaningInput, setMeaningInput] = useState('');
  const [exampleInput, setExampleInput] = useState('');
  const [phoneticInput, setPhoneticInput] = useState('');
  const [audioUsInput, setAudioUsInput] = useState('');
  const [audioUkInput, setAudioUkInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMessage, setLookupMessage] = useState(null);
  const [quickError, setQuickError] = useState(null);
  const [quickSuccess, setQuickSuccess] = useState(null);

  const dialogRef = useRef(null);
  const searchInputRef = useRef(null);
  const wordInputRef = useRef(null);
  const itemRefs = useRef([]);
  const speakReqSeqRef = useRef(0);
  const lookupReqSeqRef = useRef(0);
  const playingTimerRef = useRef(null);
  const phoneticRef = useRef('');
  const lastAutoPhoneticRef = useRef('');
  const exampleRef = useRef('');
  const phoneticEditSeqRef = useRef(0);
  const exampleEditSeqRef = useRef(0);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    phoneticRef.current = phoneticInput;
  }, [phoneticInput]);

  useEffect(() => {
    exampleRef.current = exampleInput;
  }, [exampleInput]);

  const cancelAsyncWork = useCallback(() => {
    speakReqSeqRef.current += 1;
    lookupReqSeqRef.current += 1;
    if (playingTimerRef.current) {
      window.clearTimeout(playingTimerRef.current);
      playingTimerRef.current = null;
    }
    setPlayingWordId(null);
    setLookupLoading(false);
    stopSpeech();
  }, []);

  const refreshLocalVocab = useCallback(() => {
    setPaletteWords(loadWordsWithCleanup(activeUid).words);
    setPaletteNotes(loadVocabNotes(activeUid));
  }, [activeUid]);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;

    if (!open) {
      cancelAsyncWork();
      return;
    }

    if (justOpened) {
      const prefs = loadVocabFormPrefs();
      refreshLocalVocab();
      setMode('search');
      setQuery('');
      setActiveIndex(0);
      setPosInput(prefs.partOfSpeech);
      setPartInput(prefs.part);
      setWordInput('');
      setMeaningInput('');
      setExampleInput('');
      phoneticRef.current = '';
      lastAutoPhoneticRef.current = '';
      setPhoneticInput('');
      setAudioUsInput('');
      setAudioUkInput('');
      setLookupMessage(null);
      setQuickError(null);
      setQuickSuccess(null);

      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }, [open, refreshLocalVocab, cancelAsyncWork]);

  useEffect(() => {
    return () => {
      cancelAsyncWork();
    };
  }, [cancelAsyncWork]);

  const effectiveDueCount = useMemo(() => {
    if (paletteWords.length > 0) return getDueWords(paletteWords).length;
    return dueCount;
  }, [paletteWords, dueCount]);

  const results = useMemo(
    () =>
      searchCommandPalette(query, {
        words: paletteWords,
        notes: paletteNotes,
        tasks,
        dueCount: effectiveDueCount,
      }),
    [query, paletteWords, paletteNotes, tasks, effectiveDueCount]
  );

  const flatRows = useMemo(() => {
    const rows = [];
    for (const action of results.actions) {
      rows.push({ kind: 'action', key: `action_${action.id}`, item: action });
    }
    for (const word of results.words) {
      rows.push({ kind: 'word', key: `word_${word.id}`, item: word });
    }
    for (const note of results.notes) {
      rows.push({ kind: 'note', key: `note_${note.id}`, item: note });
    }
    for (const task of results.tasks) {
      rows.push({ kind: 'task', key: `task_${task.id}`, item: task });
    }
    return rows;
  }, [results]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, mode]);

  useEffect(() => {
    if (!open || mode !== 'search') return;
    if (activeIndex >= flatRows.length && flatRows.length > 0) {
      setActiveIndex(flatRows.length - 1);
      return;
    }
    const el = itemRefs.current[activeIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, flatRows.length, open, mode]);

  const handleClosePalette = useCallback(
    (options = { restoreFocus: true }) => {
      cancelAsyncWork();
      onClose?.(options);
    },
    [cancelAsyncWork, onClose]
  );

  const openQuickAdd = useCallback(
    (prefillWord = '') => {
      cancelAsyncWork();
      const prefs = loadVocabFormPrefs();
      setMode('quick_add');
      setPosInput(prefs.partOfSpeech);
      setPartInput(prefs.part);
      setWordInput(prefillWord.trim());
      setMeaningInput('');
      setExampleInput('');
      phoneticRef.current = '';
      lastAutoPhoneticRef.current = '';
      setPhoneticInput('');
      setAudioUsInput('');
      setAudioUkInput('');
      setLookupMessage(null);
      setQuickError(null);
      setQuickSuccess(null);
      window.requestAnimationFrame(() => {
        wordInputRef.current?.focus();
      });
    },
    [cancelAsyncWork]
  );

  const returnToSearch = useCallback(() => {
    cancelAsyncWork();
    setMode('search');
    setQuickError(null);
    setLookupMessage(null);
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, [cancelAsyncWork]);

  const executeRow = useCallback(
    (row) => {
      if (!row) return;
      if (row.kind === 'action') {
        switch (row.item.id) {
          case 'quick_add_word':
            openQuickAdd(query);
            return;
          case 'srs_review':
            handleClosePalette({ restoreFocus: false });
            onGoSrsReview?.();
            return;
          case 'open_pomodoro':
            handleClosePalette({ restoreFocus: false });
            onOpenPomodoro?.();
            return;
          case 'tab_diary':
            handleClosePalette({ restoreFocus: false });
            onTabChange?.('diary');
            return;
          case 'tab_vocab':
            handleClosePalette({ restoreFocus: false });
            onTabChange?.('vocab');
            return;
          case 'tab_tasks':
            handleClosePalette({ restoreFocus: false });
            onTabChange?.('tasks');
            return;
          case 'toggle_theme':
            handleClosePalette({ restoreFocus: true });
            onToggleTheme?.();
            return;
          default:
            return;
        }
      }

      if (row.kind === 'word' || row.kind === 'note') {
        handleClosePalette({ restoreFocus: false });
        onTabChange?.('vocab');
        return;
      }

      if (row.kind === 'task') {
        handleClosePalette({ restoreFocus: false });
        onTabChange?.('tasks');
        onSelectTask?.(row.item);
      }
    },
    [
      query,
      openQuickAdd,
      handleClosePalette,
      onGoSrsReview,
      onOpenPomodoro,
      onTabChange,
      onToggleTheme,
      onSelectTask,
    ]
  );

  // Global keyboard handler while palette is open
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (mode === 'quick_add') {
          returnToSearch();
        } else {
          handleClosePalette();
        }
        return;
      }

      if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusable = Array.from(
          dialog.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);

        if (focusable.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (!dialog.contains(active)) {
          e.preventDefault();
          first.focus();
          return;
        }
        if (e.shiftKey) {
          if (active === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }

      if (mode !== 'search') return;
      if (e.isComposing) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (flatRows.length > 0) {
          setActiveIndex((prev) => (prev + 1) % flatRows.length);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (flatRows.length > 0) {
          setActiveIndex((prev) => (prev - 1 + flatRows.length) % flatRows.length);
        }
      } else if (e.key === 'Enter') {
        const targetTag = e.target?.tagName?.toLowerCase();
        if (targetTag === 'button') return;
        e.preventDefault();
        if (flatRows[activeIndex]) {
          executeRow(flatRows[activeIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, mode, flatRows, activeIndex, executeRow, returnToSearch, handleClosePalette]);

  const handlePlayWord = useCallback(async (e, item) => {
    e.stopPropagation();
    const mySeq = ++speakReqSeqRef.current;
    if (playingTimerRef.current) {
      window.clearTimeout(playingTimerRef.current);
      playingTimerRef.current = null;
    }

    const accent = item.audioUs ? 'us' : item.audioUk ? 'uk' : 'us';
    const audioUrl = item.audioUs || item.audioUk || '';
    setPlayingWordId(item.id);

    await speakWord(item.word, { accent, audioUrl });
    if (mySeq !== speakReqSeqRef.current) return;

    playingTimerRef.current = window.setTimeout(() => {
      if (mySeq === speakReqSeqRef.current) {
        setPlayingWordId(null);
      }
    }, 1100);
  }, []);

  const handleLookupIpa = useCallback(async () => {
    const cleanWord = wordInput.trim();
    if (!cleanWord) {
      setLookupMessage({ type: 'error', text: 'Hãy nhập từ tiếng Anh trước khi tra IPA.' });
      return;
    }

    const mySeq = ++lookupReqSeqRef.current;
    const startPhoneticSeq = phoneticEditSeqRef.current;
    const startExampleSeq = exampleEditSeqRef.current;
    setLookupLoading(true);
    setLookupMessage(null);

    const result = await lookupDictionaryEntry(cleanWord);
    if (mySeq !== lookupReqSeqRef.current) return;
    setLookupLoading(false);

    if (!result.ok) {
      setLookupMessage({
        type: 'info',
        text:
          result.reason === 'not_found'
            ? 'Không tìm thấy từ trong từ điển online. Bạn vẫn có thể lưu bình thường.'
            : 'Không thể kết nối từ điển lúc này. Bạn vẫn có thể lưu bình thường.',
      });
      return;
    }

    if (
      result.phonetic &&
      !phoneticRef.current.trim() &&
      phoneticEditSeqRef.current === startPhoneticSeq
    ) {
      phoneticRef.current = result.phonetic;
      lastAutoPhoneticRef.current = result.phonetic;
      setPhoneticInput(result.phonetic);
    }
    if (result.audioUs) setAudioUsInput(result.audioUs);
    if (result.audioUk) setAudioUkInput(result.audioUk);
    if (
      result.suggestedExample &&
      !exampleRef.current.trim() &&
      exampleEditSeqRef.current === startExampleSeq
    ) {
      setExampleInput(result.suggestedExample);
    }

    const posHint =
      result.suggestedPos && PART_OF_SPEECH_MAP[result.suggestedPos]
        ? ` (gợi ý loại từ: ${PART_OF_SPEECH_MAP[result.suggestedPos].label})`
        : '';

    setLookupMessage({
      type: 'success',
      text: result.phonetic
        ? `Đã lấy phiên âm ${result.phonetic}${posHint}.`
        : `Đã lấy thông tin phát âm từ từ điển${posHint}.`,
    });
  }, [wordInput]);

  const matchingSavedWords = useMemo(
    () => findWordsBySpelling(paletteWords, wordInput),
    [paletteWords, wordInput]
  );

  const handleQuickAddSubmit = useCallback(
    (e) => {
      e.preventDefault();
      setQuickError(null);
      setQuickSuccess(null);

      const cleanWord = wordInput.trim();
      const cleanMeaning = meaningInput.trim();

      if (!cleanWord) {
        setQuickError('Vui lòng nhập từ tiếng Anh.');
        wordInputRef.current?.focus();
        return;
      }
      if (!cleanMeaning) {
        setQuickError('Vui lòng nhập nghĩa tiếng Việt.');
        return;
      }

      const res = onQuickAddWord?.({
        word: cleanWord,
        partOfSpeech: posInput,
        part: partInput,
        meaning: cleanMeaning,
        example: exampleInput.trim(),
        phonetic: phoneticInput.trim(),
        audioUs: audioUsInput.trim(),
        audioUk: audioUkInput.trim(),
      });

      if (!res?.ok) {
        const posLabel = PART_OF_SPEECH_MAP[posInput]?.label || posInput;
        const dupMeaning = res?.duplicate?.meaning ? `: "${res.duplicate.meaning}"` : '';
        setQuickError(`Từ "${cleanWord}" (${posLabel}) đã có trong sổ${dupMeaning}.`);
        return;
      }

      refreshLocalVocab();
      setQuickSuccess(`Đã lưu "${cleanWord}" vào Sổ Từ Vựng!`);
      setWordInput('');
      setMeaningInput('');
      setExampleInput('');
      phoneticRef.current = '';
      lastAutoPhoneticRef.current = '';
      setPhoneticInput('');
      setAudioUsInput('');
      setAudioUkInput('');
      setLookupMessage(null);
      window.requestAnimationFrame(() => {
        wordInputRef.current?.focus();
      });
    },
    [
      wordInput,
      meaningInput,
      exampleInput,
      phoneticInput,
      audioUsInput,
      audioUkInput,
      posInput,
      partInput,
      onQuickAddWord,
      refreshLocalVocab,
    ]
  );

  const renderActionIcon = (id) => {
    switch (id) {
      case 'quick_add_word':
        return <Plus size={16} aria-hidden="true" />;
      case 'srs_review':
        return <Sparkles size={16} aria-hidden="true" />;
      case 'open_pomodoro':
        return <Timer size={16} aria-hidden="true" />;
      case 'tab_diary':
        return <BookOpen size={16} aria-hidden="true" />;
      case 'tab_vocab':
        return <Languages size={16} aria-hidden="true" />;
      case 'tab_tasks':
        return <Users size={16} aria-hidden="true" />;
      case 'toggle_theme':
        return theme === 'dark' ? (
          <Sun size={16} aria-hidden="true" />
        ) : (
          <Moon size={16} aria-hidden="true" />
        );
      default:
        return <Search size={16} aria-hidden="true" />;
    }
  };

  if (!open) return null;

  let rowCursor = 0;
  itemRefs.current = [];

  const hasAnyResults = flatRows.length > 0;

  return createPortal(
    <div
      className="cmd-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClosePalette();
      }}
    >
      <div
        ref={dialogRef}
        className="cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={
          mode === 'quick_add'
            ? 'Thêm từ mới nhanh'
            : 'Thanh tìm kiếm và lệnh nhanh'
        }
      >
        {mode === 'search' ? (
          <>
            <div className="cmd-search-header">
              <Search size={18} className="cmd-search-icon" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                className="cmd-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm từ vựng, ghi chú, công việc hoặc lệnh nhanh..."
                aria-label="Tìm kiếm toàn cục"
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="cmd-clear-btn"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="cmd-close-chip"
                onClick={() => handleClosePalette()}
                aria-label="Đóng hộp lệnh"
              >
                Esc
              </button>
            </div>

            <div className="cmd-results" role="listbox" aria-label="Kết quả tìm kiếm">
              {results.actions.length > 0 && (
                <div className="cmd-group">
                  <div className="cmd-group-title">Lệnh nhanh</div>
                  {results.actions.map((action) => {
                    const idx = rowCursor++;
                    const isActive = idx === activeIndex;
                    return (
                      <div
                        key={`action_${action.id}`}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        role="option"
                        aria-selected={isActive}
                        className={`cmd-row ${isActive ? 'is-active' : ''}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeRow({ kind: 'action', item: action })}
                      >
                        <span className={`cmd-row-icon is-action-${action.id}`}>
                          {renderActionIcon(action.id)}
                        </span>
                        <span className="cmd-row-main">
                          <span className="cmd-row-title">{action.label}</span>
                          <span className="cmd-row-sub">{action.subtitle}</span>
                        </span>
                        {isActive && (
                          <CornerDownLeft size={14} className="cmd-enter-icon" aria-hidden="true" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {results.words.length > 0 && (
                <div className="cmd-group">
                  <div className="cmd-group-title">Từ vựng ({results.words.length})</div>
                  {results.words.map((item) => {
                    const idx = rowCursor++;
                    const isActive = idx === activeIndex;
                    const partInfo = TOEIC_PART_MAP[item.part];
                    const posInfo = PART_OF_SPEECH_MAP[item.partOfSpeech];
                    const isPlaying = playingWordId === item.id;
                    return (
                      <div
                        key={`word_${item.id}`}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        role="option"
                        aria-selected={isActive}
                        className={`cmd-row ${isActive ? 'is-active' : ''}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeRow({ kind: 'word', item })}
                      >
                        <span className="cmd-row-icon is-word">
                          <Languages size={16} aria-hidden="true" />
                        </span>
                        <span className="cmd-row-main">
                          <span className="cmd-row-title-line">
                            <span className="cmd-row-title">{item.word}</span>
                            {item.phonetic && (
                              <span className="cmd-phonetic">{item.phonetic}</span>
                            )}
                            {partInfo && (
                              <span className="cmd-badge cmd-badge-part">{partInfo.label}</span>
                            )}
                            {posInfo && (
                              <span className="cmd-badge cmd-badge-pos">{posInfo.label}</span>
                            )}
                          </span>
                          <span className="cmd-row-sub">{item.meaning}</span>
                        </span>
                        <button
                          type="button"
                          className={`cmd-speak-btn ${isPlaying ? 'is-playing' : ''}`}
                          onClick={(e) => handlePlayWord(e, item)}
                          aria-label={`Nghe phát âm ${item.word}`}
                          title={`Nghe phát âm ${item.word}`}
                        >
                          <Volume2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {results.notes.length > 0 && (
                <div className="cmd-group">
                  <div className="cmd-group-title">Ghi chú ({results.notes.length})</div>
                  {results.notes.map((note) => {
                    const idx = rowCursor++;
                    const isActive = idx === activeIndex;
                    return (
                      <div
                        key={`note_${note.id}`}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        role="option"
                        aria-selected={isActive}
                        className={`cmd-row ${isActive ? 'is-active' : ''}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeRow({ kind: 'note', item: note })}
                      >
                        <span className="cmd-row-icon is-note">
                          <FileText size={16} aria-hidden="true" />
                        </span>
                        <span className="cmd-row-main">
                          <span className="cmd-row-title">
                            {note.title?.trim() || 'Ghi chú không tiêu đề'}
                          </span>
                          {note.content?.trim() && (
                            <span className="cmd-row-sub">{truncateSnippet(note.content)}</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {results.tasks.length > 0 && (
                <div className="cmd-group">
                  <div className="cmd-group-title">Công việc nhóm ({results.tasks.length})</div>
                  {results.tasks.map((task) => {
                    const idx = rowCursor++;
                    const isActive = idx === activeIndex;
                    const statusLabel = TASK_STATUS_LABELS[task.status] || '';
                    return (
                      <div
                        key={`task_${task.id}`}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        role="option"
                        aria-selected={isActive}
                        className={`cmd-row ${isActive ? 'is-active' : ''}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => executeRow({ kind: 'task', item: task })}
                      >
                        <span className="cmd-row-icon is-task">
                          <CheckSquare size={16} aria-hidden="true" />
                        </span>
                        <span className="cmd-row-main">
                          <span className="cmd-row-title">{task.title}</span>
                          <span className="cmd-row-sub">
                            {task.dueDate ? `Hạn: ${task.dueDate}` : 'Chưa đặt hạn'}
                            {statusLabel ? ` · ${statusLabel}` : ''}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {!hasAnyResults && (
                <div className="cmd-empty">
                  <p>Không tìm thấy kết quả phù hợp cho &ldquo;{query}&rdquo;.</p>
                  <button
                    type="button"
                    className="cmd-empty-add-btn"
                    onClick={() => openQuickAdd(query)}
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Thêm &ldquo;{query.trim()}&rdquo; vào Sổ Từ Vựng</span>
                  </button>
                </div>
              )}
            </div>

            <div className="cmd-footer">
              <div className="cmd-hints">
                <span>
                  <kbd>↑</kbd> <kbd>↓</kbd> Di chuyển
                </span>
                <span>
                  <kbd>Enter</kbd> Thực thi
                </span>
                <span>
                  <kbd>Esc</kbd> Đóng
                </span>
              </div>
              <button
                type="button"
                className="cmd-footer-action"
                onClick={() => openQuickAdd(query)}
              >
                <Plus size={14} aria-hidden="true" />
                <span>Thêm từ nhanh</span>
              </button>
            </div>
          </>
        ) : (
          <form className="cmd-quick-form" onSubmit={handleQuickAddSubmit}>
            <div className="cmd-quick-header">
              <button
                type="button"
                className="cmd-back-btn"
                onClick={returnToSearch}
                aria-label="Quay lại tìm kiếm"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Quay lại</span>
              </button>
              <div className="cmd-quick-title">Thêm từ mới nhanh</div>
              <button
                type="button"
                className="cmd-close-chip"
                onClick={() => handleClosePalette()}
                aria-label="Đóng hộp lệnh"
              >
                Esc
              </button>
            </div>

            <div className="cmd-quick-body">
              {quickSuccess && (
                <div className="cmd-banner is-success" role="status">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{quickSuccess}</span>
                </div>
              )}
              {quickError && (
                <div className="cmd-banner is-error" role="alert">
                  <span>{quickError}</span>
                </div>
              )}

              <div className="cmd-field">
                <label htmlFor="cmd-word-input">Từ tiếng Anh *</label>
                <div className="cmd-word-row">
                  <input
                    id="cmd-word-input"
                    ref={wordInputRef}
                    type="text"
                    value={wordInput}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      if (normalizeText(nextVal) !== normalizeText(wordInput)) {
                        lookupReqSeqRef.current += 1;
                        setLookupLoading(false);
                        setAudioUsInput('');
                        setAudioUkInput('');
                        if (
                          lastAutoPhoneticRef.current &&
                          phoneticInput === lastAutoPhoneticRef.current
                        ) {
                          phoneticRef.current = '';
                          lastAutoPhoneticRef.current = '';
                          setPhoneticInput('');
                        }
                        setLookupMessage(null);
                      }
                      setWordInput(nextVal);
                      setQuickError(null);
                      setQuickSuccess(null);
                    }}
                    placeholder="Ví dụ: negotiate"
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    className="cmd-lookup-btn"
                    onClick={handleLookupIpa}
                    disabled={lookupLoading}
                    title="Tự động điền IPA và phát âm US/UK"
                  >
                    {lookupLoading ? (
                      <Loader2 size={15} className="cmd-spin" aria-hidden="true" />
                    ) : (
                      <Wand2 size={15} aria-hidden="true" />
                    )}
                    <span>Tra IPA</span>
                  </button>
                </div>
                {lookupMessage && (
                  <p className={`cmd-lookup-msg is-${lookupMessage.type}`}>
                    {lookupMessage.text}
                  </p>
                )}
                {matchingSavedWords.length > 0 && (
                  <p className="cmd-existing-hint">
                    Đã lưu:{' '}
                    {matchingSavedWords
                      .map(
                        (w) =>
                          `${PART_OF_SPEECH_MAP[w.partOfSpeech]?.label || w.partOfSpeech} ("${w.meaning}")`
                      )
                      .join(', ')}
                  </p>
                )}
              </div>

              <div className="cmd-grid-2">
                <div className="cmd-field">
                  <label htmlFor="cmd-pos-select">Loại từ</label>
                  <select
                    id="cmd-pos-select"
                    value={posInput}
                    onChange={(e) => setPosInput(e.target.value)}
                  >
                    {PART_OF_SPEECH_LIST.map((pos) => (
                      <option key={pos.value} value={pos.value}>
                        {pos.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cmd-field">
                  <label htmlFor="cmd-part-select">Phần thi TOEIC</label>
                  <select
                    id="cmd-part-select"
                    value={partInput}
                    onChange={(e) => setPartInput(e.target.value)}
                  >
                    {ASSIGNABLE_TOEIC_PARTS.map((part) => (
                      <option key={part.value} value={part.value}>
                        {part.label} — {part.subtitle}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="cmd-field">
                <label htmlFor="cmd-meaning-input">Nghĩa tiếng Việt *</label>
                <input
                  id="cmd-meaning-input"
                  type="text"
                  value={meaningInput}
                  onChange={(e) => {
                    setMeaningInput(e.target.value);
                    setQuickError(null);
                  }}
                  placeholder="Ví dụ: đàm phán, thương lượng"
                />
              </div>

              <div className="cmd-grid-2">
                <div className="cmd-field">
                  <label htmlFor="cmd-phonetic-input">Phiên âm IPA (tùy chọn)</label>
                  <input
                    id="cmd-phonetic-input"
                    type="text"
                    value={phoneticInput}
                    onChange={(e) => {
                      phoneticEditSeqRef.current += 1;
                      phoneticRef.current = e.target.value;
                      lastAutoPhoneticRef.current = '';
                      setPhoneticInput(e.target.value);
                    }}
                    placeholder="/nɪˈɡoʊ.ʃi.eɪt/"
                  />
                </div>
                <div className="cmd-field">
                  <label htmlFor="cmd-example-input">Câu ví dụ (tùy chọn)</label>
                  <input
                    id="cmd-example-input"
                    type="text"
                    value={exampleInput}
                    onChange={(e) => {
                      exampleEditSeqRef.current += 1;
                      setExampleInput(e.target.value);
                    }}
                    placeholder="We will negotiate the contract."
                  />
                </div>
              </div>
            </div>

            <div className="cmd-footer">
              <span className="cmd-footer-note">
                Nhấn <kbd>Esc</kbd> để quay lại tìm kiếm
              </span>
              <div className="cmd-quick-actions">
                <button
                  type="button"
                  className="cmd-btn-secondary"
                  onClick={returnToSearch}
                >
                  Hủy
                </button>
                <button type="submit" className="cmd-btn-primary">
                  <Plus size={15} aria-hidden="true" />
                  <span>Lưu từ ngay</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
