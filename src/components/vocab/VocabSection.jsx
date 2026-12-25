import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import {
  fetchRemoteVocabData,
  saveRemoteVocabData,
  subscribeToRemoteVocabData,
} from '../../services/firebaseService';
import { emitCatPet } from '../../services/catPetBus';
import {
  clearGuestVocabStorage,
  loadVocabFormPrefs,
  loadVocabNotes,
  loadWordsWithCleanup,
  mergeCloudVocabData,
  mergeVocabBackupData,
  sanitizeNotesList,
  sanitizeWordsList,
  saveVocabNotes,
  saveVocabWords,
} from '../../services/vocabStorage';
import { findDuplicateWord, generateId, getWordDedupKey } from '../../services/vocabUtils';
import { computeNextSrs, getDueWords } from '../../services/vocabSrs';
import Vocab3DStage from './Vocab3DStage';
import VocabBackupModal from './VocabBackupModal';
import VocabNotesView from './VocabNotesView';
import VocabQuizView from './VocabQuizView';
import VocabWordsView from './VocabWordsView';
import '../../styles/vocab.css';

export default function VocabSection({
  theme,
  currentUser,
  onWordCountChange,
  onDueCountChange,
  onVocabActivity,
  externalSrsLaunchSeq = 0,
  onConsumeExternalSrsLaunch,
  externalSyncSeq = 0,
  controlledSubTab,
  onSubTabChange,
}) {
  const activeUid = currentUser?.uid || null;
  const isGoogleUser = Boolean(currentUser && !currentUser.isDemo);

  const [initialLoad] = useState(() => loadWordsWithCleanup(activeUid));
  const [words, setWords] = useState(() => initialLoad.words);
  const [notes, setNotes] = useState(() => loadVocabNotes(activeUid));
  const [internalSubTab, setInternalSubTab] = useState(controlledSubTab || 'words');
  const activeSubTab = controlledSubTab || internalSubTab;
  const setActiveSubTab = useCallback(
    (nextTab) => {
      setInternalSubTab(nextTab);
      onSubTabChange?.(nextTab);
    },
    [onSubTabChange]
  );

  useEffect(() => {
    if (controlledSubTab && controlledSubTab !== internalSubTab) {
      setInternalSubTab(controlledSubTab);
    }
  }, [controlledSubTab, internalSubTab]);
  const [activePartSection, setActivePartSection] = useState(
    () => loadVocabFormPrefs().part
  );
  const [backupOpen, setBackupOpen] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  const [cloudSyncStatus, setCloudSyncStatus] = useState('local');
  const [mascotSignal, setMascotSignal] = useState({ type: null, message: '', seq: 0 });
  const [srsLaunchSeq, setSrsLaunchSeq] = useState(0);
  const nextSrsLaunchSeqRef = useRef(0);
  const lastExternalSrsSeqRef = useRef(0);
  const lastExternalSyncSeqRef = useRef(externalSyncSeq);
  const hasAnnouncedDueRef = useRef(false);

  const triggerMascot = useCallback((type, message) => {
    setMascotSignal((prev) => ({ type, message, seq: prev.seq + 1 }));
  }, []);

  const [cleanupNotice, setCleanupNotice] = useState(() => {
    const msgs = [];
    if (initialLoad.migratedPartCount > 0) {
      msgs.push(
        `Đã tự động chuyển ${initialLoad.migratedPartCount} từ chưa phân loại sang Part 5.`
      );
    }
    if (initialLoad.mergedDuplicateCount > 0) {
      msgs.push(
        `Đã tự động gộp ${initialLoad.mergedDuplicateCount} từ vựng trùng lặp trong dữ liệu đã lưu.`
      );
    }
    return msgs.length > 0 ? msgs.join(' ') : null;
  });

  const wordsRef = useRef(words);
  const notesRef = useRef(notes);
  const loadedUidRef = useRef(activeUid);
  const isApplyingRemoteRef = useRef(false);
  const cloudReadyUidRef = useRef(null);

  useEffect(() => {
    wordsRef.current = words;
    if (loadedUidRef.current === activeUid) {
      saveVocabWords(words, activeUid);
    }
    if (onWordCountChange) onWordCountChange(words.length);
  }, [words, activeUid, onWordCountChange]);

  useEffect(() => {
    notesRef.current = notes;
    if (loadedUidRef.current === activeUid) {
      saveVocabNotes(notes, activeUid);
    }
  }, [notes, activeUid]);

  // Isolate localStorage per account & sync privately to Firebase users/{uid}/vocabData
  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};

    const scopedLoad = loadWordsWithCleanup(activeUid);
    let nextWords = scopedLoad.words;
    let nextNotes = loadVocabNotes(activeUid);

    // If a real Google user logs in and has unsaved guest words/notes typed before login,
    // claim and merge them into this user's private storage, then clear guest storage.
    if (isGoogleUser && activeUid) {
      const guestWords = loadWordsWithCleanup(null).words;
      const guestNotes = loadVocabNotes(null);
      if (guestWords.length > 0 || guestNotes.length > 0) {
        const claimed = mergeCloudVocabData(nextWords, nextNotes, guestWords, guestNotes);
        nextWords = claimed.words;
        nextNotes = claimed.notes;
        saveVocabWords(nextWords, activeUid);
        saveVocabNotes(nextNotes, activeUid);
        clearGuestVocabStorage();
      }
    }

    loadedUidRef.current = activeUid;
    isApplyingRemoteRef.current = true;
    setWords(nextWords);
    setNotes(nextNotes);
    wordsRef.current = nextWords;
    notesRef.current = nextNotes;
    window.setTimeout(() => {
      isApplyingRemoteRef.current = false;
    }, 50);

    if (!isGoogleUser || !activeUid) {
      cloudReadyUidRef.current = null;
      setCloudSyncStatus('local');
      return undefined;
    }

    (async () => {
      try {
        const remote = await fetchRemoteVocabData(activeUid);
        if (cancelled) return;

        if (remote && (remote.words.length > 0 || remote.notes.length > 0)) {
          const merged = mergeCloudVocabData(
            nextWords,
            nextNotes,
            remote.words,
            remote.notes
          );
          isApplyingRemoteRef.current = true;
          setWords(merged.words);
          setNotes(merged.notes);
          saveVocabWords(merged.words, activeUid);
          saveVocabNotes(merged.notes, activeUid);
          window.setTimeout(() => {
            isApplyingRemoteRef.current = false;
          }, 50);

          await saveRemoteVocabData(activeUid, merged.words, merged.notes);
        } else if (nextWords.length > 0 || nextNotes.length > 0) {
          await saveRemoteVocabData(activeUid, nextWords, nextNotes);
        }

        if (cancelled) return;
        cloudReadyUidRef.current = activeUid;
        setCloudSyncStatus('synced');

        unsubscribe = subscribeToRemoteVocabData(activeUid, (fresh) => {
          if (cancelled || !fresh) return;
          const cleanWords = sanitizeWordsList(fresh.words).words;
          const cleanNotes = sanitizeNotesList(fresh.notes);
          isApplyingRemoteRef.current = true;
          setWords(cleanWords);
          setNotes(cleanNotes);
          saveVocabWords(cleanWords, activeUid);
          saveVocabNotes(cleanNotes, activeUid);
          window.setTimeout(() => {
            isApplyingRemoteRef.current = false;
          }, 50);
        });
      } catch (err) {
        console.warn('Vocab cloud sync notice:', err);
        if (!cancelled) setCloudSyncStatus('local');
      }
    })();

    return () => {
      cancelled = true;
      cloudReadyUidRef.current = null;
      unsubscribe();
    };
  }, [activeUid, isGoogleUser]);

  // Push local edits to cloud (debounced 400ms) when signed in & initialized
  useEffect(() => {
    if (
      !isGoogleUser ||
      !activeUid ||
      cloudReadyUidRef.current !== activeUid ||
      isApplyingRemoteRef.current
    ) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      saveRemoteVocabData(activeUid, words, notes).catch(console.warn);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [words, notes, activeUid, isGoogleUser]);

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
    for (const w of words) {
      if (counts[w.part] !== undefined) counts[w.part] += 1;
    }
    return counts;
  }, [words]);

  const stats = useMemo(() => {
    let masteredWords = 0;
    let weakWords = 0;
    for (const w of words) {
      const c = w.correctCount || 0;
      const wr = w.wrongCount || 0;
      if (wr > c) weakWords += 1;
      else if (c >= 2 && c > wr) masteredWords += 1;
    }
    return {
      totalWords: words.length,
      masteredWords,
      weakWords,
      totalNotes: notes.length,
    };
  }, [words, notes]);

  const dueWords = useMemo(() => getDueWords(words), [words]);

  useEffect(() => {
    onDueCountChange?.(dueWords.length);
  }, [dueWords.length, onDueCountChange]);

  useEffect(() => {
    if (hasAnnouncedDueRef.current || dueWords.length === 0) return;
    hasAnnouncedDueRef.current = true;
    emitCatPet('srs_due', { count: dueWords.length });
  }, [dueWords.length]);

  const handleAddWord = useCallback(
    (input) => {
      if (findDuplicateWord(wordsRef.current, input.word, input.partOfSpeech)) {
        return false;
      }
      const now = Date.now();
      const newWord = {
        id: generateId('word'),
        word: input.word,
        partOfSpeech: input.partOfSpeech,
        part: input.part,
        meaning: input.meaning,
        example: input.example,
        phonetic: typeof input.phonetic === 'string' ? input.phonetic.trim() : '',
        audioUs: typeof input.audioUs === 'string' ? input.audioUs.trim() : '',
        audioUk: typeof input.audioUk === 'string' ? input.audioUk.trim() : '',
        srsLevel: 0,
        nextReviewAt: null,
        lastReviewedAt: null,
        correctCount: 0,
        wrongCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      setWords((prev) => {
        if (findDuplicateWord(prev, input.word, input.partOfSpeech)) return prev;
        return [newWord, ...prev];
      });
      triggerMascot('celebrate', `Tuyệt vời! Đã lưu "${input.word}"!`);
      emitCatPet('word_added', { word: input.word });
      onVocabActivity?.('word_added');
      return true;
    },
    [triggerMascot, onVocabActivity]
  );

  const handleBulkAddWords = useCallback(
    (entries) => {
      if (!Array.isArray(entries) || entries.length === 0) {
        return { addedCount: 0, skippedCount: 0 };
      }

      const existingKeys = new Set(
        wordsRef.current.map((item) => getWordDedupKey(item.word, item.partOfSpeech))
      );
      const seenBatchKeys = new Set();
      const now = Date.now();
      const newWords = [];
      let skippedCount = 0;

      for (const entry of entries) {
        const cleanWord = String(entry?.word ?? '').trim();
        const cleanMeaning = String(entry?.meaning ?? '').trim();
        const cleanExample = String(entry?.example ?? '').trim();
        const partOfSpeech = entry?.partOfSpeech || 'noun';
        const part = entry?.part || 'part5';

        if (!cleanWord || !cleanMeaning) {
          skippedCount += 1;
          continue;
        }

        const key = getWordDedupKey(cleanWord, partOfSpeech);
        if (existingKeys.has(key) || seenBatchKeys.has(key)) {
          skippedCount += 1;
          continue;
        }

        seenBatchKeys.add(key);
        newWords.push({
          id: generateId('word'),
          word: cleanWord,
          partOfSpeech,
          part,
          meaning: cleanMeaning,
          example: cleanExample,
          phonetic: typeof entry?.phonetic === 'string' ? entry.phonetic.trim() : '',
          audioUs: typeof entry?.audioUs === 'string' ? entry.audioUs.trim() : '',
          audioUk: typeof entry?.audioUk === 'string' ? entry.audioUk.trim() : '',
          srsLevel: 0,
          nextReviewAt: null,
          lastReviewedAt: null,
          correctCount: 0,
          wrongCount: 0,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (newWords.length > 0) {
        setWords((prev) => {
          const prevKeys = new Set(
            prev.map((item) => getWordDedupKey(item.word, item.partOfSpeech))
          );
          const uniqueToAdd = newWords.filter(
            (item) => !prevKeys.has(getWordDedupKey(item.word, item.partOfSpeech))
          );
          if (uniqueToAdd.length === 0) return prev;
          return [...uniqueToAdd, ...prev];
        });

        triggerMascot('celebrate', `Tuyệt vời! Đã nhập nhanh ${newWords.length} từ mới!`);
        emitCatPet('word_added', {
          message: `Meow~ Đỉnh quá! Vừa bỏ túi thêm ${newWords.length} từ mới luôn!`,
        });

        const notifyCount = Math.min(newWords.length, 5);
        for (let i = 0; i < notifyCount; i += 1) {
          onVocabActivity?.('word_added');
        }
      }

      return { addedCount: newWords.length, skippedCount };
    },
    [triggerMascot, onVocabActivity]
  );

  const handleUpdateWord = useCallback((id, input) => {
    if (findDuplicateWord(wordsRef.current, input.word, input.partOfSpeech, id)) {
      return false;
    }
    setWords((prev) => {
      if (findDuplicateWord(prev, input.word, input.partOfSpeech, id)) return prev;
      return prev.map((item) =>
        item.id === id
          ? {
              ...item,
              word: input.word,
              partOfSpeech: input.partOfSpeech,
              part: input.part,
              meaning: input.meaning,
              example: input.example,
              phonetic:
                typeof input.phonetic === 'string'
                  ? input.phonetic.trim()
                  : item.phonetic || '',
              audioUs:
                typeof input.audioUs === 'string'
                  ? input.audioUs.trim()
                  : item.audioUs || '',
              audioUk:
                typeof input.audioUk === 'string'
                  ? input.audioUk.trim()
                  : item.audioUk || '',
              updatedAt: Date.now(),
            }
          : item
      );
    });
    return true;
  }, []);

  const handleDeleteWord = useCallback((id) => {
    setWords((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleRecordQuizResult = useCallback(
    (wordId, isCorrect) => {
      const now = Date.now();
      setWords((prev) =>
        prev.map((item) => {
          if (item.id !== wordId) return item;
          const nextSrs = computeNextSrs(item, isCorrect, now);
          return {
            ...item,
            correctCount: (item.correctCount || 0) + (isCorrect ? 1 : 0),
            wrongCount: (item.wrongCount || 0) + (isCorrect ? 0 : 1),
            srsLevel: nextSrs.srsLevel,
            nextReviewAt: nextSrs.nextReviewAt,
            lastReviewedAt: nextSrs.lastReviewedAt,
            updatedAt: now,
          };
        })
      );
      if (isCorrect) {
        triggerMascot('celebrate', 'Chuẩn xác! Quá đỉnh luôn!');
        emitCatPet('quiz_correct');
      } else {
        triggerMascot('encourage', 'Không sao đâu, nhớ kỹ từ này nhé!');
        emitCatPet('quiz_wrong');
      }
    },
    [triggerMascot]
  );

  const handleStartSrsReview = useCallback(() => {
    nextSrsLaunchSeqRef.current += 1;
    setActiveSubTab('quiz');
    setSrsLaunchSeq(nextSrsLaunchSeqRef.current);
  }, []);

  const handleConsumeSrsLaunch = useCallback((consumedSeq) => {
    setSrsLaunchSeq((prev) => (prev === consumedSeq ? 0 : prev));
  }, []);

  const handleQuizComplete = useCallback(() => {
    onVocabActivity?.('quiz_completed');
  }, [onVocabActivity]);

  // Honor SRS review requests initiated from outside (e.g. Diary Today Strip)
  useEffect(() => {
    if (
      externalSrsLaunchSeq > 0 &&
      externalSrsLaunchSeq !== lastExternalSrsSeqRef.current
    ) {
      lastExternalSrsSeqRef.current = externalSrsLaunchSeq;
      handleStartSrsReview();
      onConsumeExternalSrsLaunch?.(externalSrsLaunchSeq);
    }
  }, [externalSrsLaunchSeq, handleStartSrsReview, onConsumeExternalSrsLaunch]);

  // Reload scoped words & notes when an external quick-add (e.g. Ctrl+K Command Palette) updates localStorage
  useEffect(() => {
    if (externalSyncSeq > lastExternalSyncSeqRef.current) {
      lastExternalSyncSeqRef.current = externalSyncSeq;
      const freshWords = loadWordsWithCleanup(activeUid).words;
      const freshNotes = loadVocabNotes(activeUid);
      isApplyingRemoteRef.current = true;
      wordsRef.current = freshWords;
      notesRef.current = freshNotes;
      setWords(freshWords);
      setNotes(freshNotes);
      window.setTimeout(() => {
        isApplyingRemoteRef.current = false;
      }, 50);
    }
  }, [externalSyncSeq, activeUid]);

  const handleCreateNote = useCallback(() => {
    const now = Date.now();
    const created = {
      id: generateId('note'),
      title: '',
      content: '',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    setNotes((prev) => [created, ...prev]);
    return created;
  }, []);

  const handleUpdateNote = useCallback((id, patch) => {
    setNotes((prev) =>
      prev.map((note) => {
        if (note.id !== id) return note;
        const contentChanged =
          (patch.title !== undefined && patch.title !== note.title) ||
          (patch.content !== undefined && patch.content !== note.content);
        const pinChanged = patch.pinned !== undefined && patch.pinned !== note.pinned;
        if (!contentChanged && !pinChanged) return note;
        return {
          ...note,
          ...patch,
          updatedAt: contentChanged ? Date.now() : note.updatedAt,
        };
      })
    );
  }, []);

  const handleDeleteNote = useCallback((id) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
  }, []);

  const handleImportBackup = useCallback((data, mode) => {
    if (mode === 'replace') {
      setWords(data.words);
      setNotes(data.notes);
      return {
        addedWords: data.words.length,
        skippedDuplicateWords: 0,
        addedNotes: data.notes.length,
      };
    }

    const merged = mergeVocabBackupData(wordsRef.current, notesRef.current, data);
    setWords(merged.words);
    setNotes(merged.notes);
    return {
      addedWords: merged.addedWords,
      skippedDuplicateWords: merged.skippedDuplicateWords,
      addedNotes: merged.addedNotes,
    };
  }, []);

  const handleSelectPartFrom3D = useCallback((partValue) => {
    setActivePartSection(partValue);
    setActiveSubTab('words');
    setFocusSignal((prev) => prev + 1);
  }, []);

  const handleGoToWords = useCallback(() => {
    setActiveSubTab('words');
    setFocusSignal((prev) => prev + 1);
  }, []);

  return (
    <div className="vocab-root">
      {cleanupNotice && (
        <div role="status" className="vocab-notice">
          <div className="vocab-notice-left">
            <Info size={16} style={{ color: 'var(--v-accent-text)', flexShrink: 0 }} aria-hidden="true" />
            <span>{cleanupNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setCleanupNotice(null)}
            aria-label="Đóng thông báo"
            className="vocab-icon-btn"
            style={{ width: 28, height: 28 }}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Interactive Three.js 3D Mascot & TOEIC Stage + Stats + Sub-tabs */}
      <Vocab3DStage
        theme={theme}
        activeSubTab={activeSubTab}
        onSubTabChange={setActiveSubTab}
        activePart={activePartSection}
        onSelectPart={handleSelectPartFrom3D}
        partCounts={partCounts}
        stats={stats}
        dueWordsCount={dueWords.length}
        onStartSrsReview={handleStartSrsReview}
        cloudSyncStatus={cloudSyncStatus}
        onOpenBackup={() => setBackupOpen(true)}
        mascotSignal={mascotSignal}
      />

      {activeSubTab === 'words' && (
        <VocabWordsView
          words={words}
          activeSection={activePartSection}
          onSelectSection={setActivePartSection}
          partCounts={partCounts}
          focusSignal={focusSignal}
          onAddWord={handleAddWord}
          onBulkAddWords={handleBulkAddWords}
          onUpdateWord={handleUpdateWord}
          onDeleteWord={handleDeleteWord}
        />
      )}

      {activeSubTab === 'quiz' && (
        <VocabQuizView
          words={words}
          srsLaunchSeq={srsLaunchSeq}
          onConsumeSrsLaunch={handleConsumeSrsLaunch}
          onQuizComplete={handleQuizComplete}
          onRecordResult={handleRecordQuizResult}
          onGoToWords={handleGoToWords}
        />
      )}

      {activeSubTab === 'notes' && (
        <VocabNotesView
          notes={notes}
          onCreateNote={handleCreateNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
        />
      )}

      <VocabBackupModal
        open={backupOpen}
        words={words}
        notes={notes}
        theme={theme}
        onClose={() => setBackupOpen(false)}
        onImport={handleImportBackup}
      />
    </div>
  );
}
