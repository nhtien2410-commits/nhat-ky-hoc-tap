import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Clock,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { formatVietnameseDateTime } from '../../services/vocabStorage';
import { normalizeText } from '../../services/vocabUtils';
import VocabConfirmDialog from './VocabConfirmDialog';

export default function VocabNotesView({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(() => notes[0]?.id || null);
  const [mobileView, setMobileView] = useState('list');
  const [deletingNote, setDeletingNote] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [recentlySaved, setRecentlySaved] = useState(false);

  const titleInputRef = useRef(null);
  const savedTimerRef = useRef(null);

  const sortedNotes = useMemo(() => {
    const q = normalizeText(searchQuery);
    return [...notes]
      .filter((note) => {
        if (!q) return true;
        return (
          normalizeText(note.title).includes(q) ||
          normalizeText(note.content).includes(q)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, searchQuery]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedId) || null,
    [notes, selectedId]
  );

  useEffect(() => {
    if (selectedId && notes.some((n) => n.id === selectedId)) return;
    setSelectedId(sortedNotes[0]?.id || notes[0]?.id || null);
  }, [notes, selectedId, sortedNotes]);

  useEffect(() => {
    const interval = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => {
      window.clearInterval(interval);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const triggerSavedIndicator = () => {
    setRecentlySaved(true);
    setNowTick(Date.now());
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => {
      setRecentlySaved(false);
      savedTimerRef.current = null;
    }, 1800);
  };

  const handleSelectNote = (id) => {
    setSelectedId(id);
    setMobileView('editor');
  };

  const handleCreate = () => {
    const created = onCreateNote();
    setSearchQuery('');
    setSelectedId(created.id);
    setMobileView('editor');
    setNowTick(Date.now());
    window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  const handleFieldChange = (noteId, patch) => {
    onUpdateNote(noteId, patch);
    triggerSavedIndicator();
  };

  const handleConfirmDelete = () => {
    if (!deletingNote) return;
    const targetId = deletingNote.id;
    onDeleteNote(targetId);
    setDeletingNote(null);
    if (targetId === selectedId) setMobileView('list');
  };

  if (notes.length === 0) {
    return (
      <section className="vocab-quiz-wrap">
        <div className="vocab-empty">
          <div className="vocab-empty-icon">
            <StickyNote size={26} aria-hidden="true" />
          </div>
          <h3>Chưa có ghi chú nào</h3>
          <p>
            Lưu lại quy tắc ngữ pháp, cụm từ hay hoặc mẹo ghi nhớ TOEIC của bạn. Mọi thay
            đổi sẽ tự động lưu ngay khi bạn gõ.
          </p>
          <button
            type="button"
            onClick={handleCreate}
            className="vocab-btn vocab-btn-primary"
            style={{ marginTop: '1.25rem' }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Tạo ghi chú đầu tiên</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="vocab-notes-layout">
      {/* Sidebar */}
      <aside
        aria-label="Danh sách ghi chú"
        className={`vocab-notes-sidebar ${
          mobileView === 'editor' ? 'vocab-notes-hide-mobile' : ''
        }`}
      >
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <div className="vocab-search-wrap" style={{ flex: 1, width: 'auto' }}>
            <Search size={15} className="vocab-search-icon" aria-hidden="true" />
            <input
              id="vocab-notes-search"
              name="vocabNotesSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm ghi chú..."
              aria-label="Tìm kiếm ghi chú"
              className="vocab-input vocab-search-input"
            />
          </div>

          <button
            type="button"
            onClick={handleCreate}
            className="vocab-btn vocab-btn-primary vocab-btn-sm"
            style={{ minHeight: 40 }}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Mới</span>
          </button>
        </div>

        {sortedNotes.length === 0 ? (
          <div className="vocab-empty" style={{ padding: '1.5rem 1rem' }}>
            <p style={{ marginTop: 0 }}>Không tìm thấy ghi chú nào</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="vocab-btn vocab-btn-sm"
              style={{ marginTop: '0.75rem' }}
            >
              Xóa tìm kiếm
            </button>
          </div>
        ) : (
          <ul className="vocab-notes-list">
            {sortedNotes.map((note) => {
              const active = note.id === selectedId;
              const titleText = note.title.trim();
              const contentText = note.content.trim();
              return (
                <li
                  key={note.id}
                  className={`vocab-note-item ${active ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectNote(note.id)}
                    className="vocab-note-select"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      {note.pinned && (
                        <Pin
                          size={13}
                          style={{ color: 'var(--v-accent-text)', flexShrink: 0 }}
                          aria-label="Đã ghim"
                        />
                      )}
                      <p
                        className="vocab-note-title"
                        style={!titleText ? { fontStyle: 'italic', opacity: 0.55 } : undefined}
                      >
                        {titleText || 'Ghi chú chưa có tiêu đề'}
                      </p>
                    </div>
                    <p className="vocab-note-preview">
                      {contentText || 'Chưa có nội dung...'}
                    </p>
                    <span className="vocab-note-time">
                      <Clock size={11} aria-hidden="true" />
                      {formatVietnameseDateTime(note.updatedAt, nowTick)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateNote(note.id, { pinned: !note.pinned })}
                    aria-label={note.pinned ? 'Bỏ ghim ghi chú' : 'Ghim ghi chú'}
                    title={note.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                    className="vocab-icon-btn"
                    style={
                      note.pinned
                        ? { background: 'var(--v-accent-soft)', color: 'var(--v-accent-text)' }
                        : undefined
                    }
                  >
                    {note.pinned ? (
                      <PinOff size={14} aria-hidden="true" />
                    ) : (
                      <Pin size={14} aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      {/* Editor */}
      <section
        aria-label="Trình soạn thảo ghi chú"
        className={mobileView === 'list' ? 'vocab-notes-hide-mobile' : ''}
      >
        {selectedNote ? (
          <div className="vocab-card vocab-note-editor">
            <div className="vocab-note-toolbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setMobileView('list')}
                  className="vocab-btn vocab-btn-sm vocab-mobile-only"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                  <span>Danh sách</span>
                </button>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.76rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Check size={14} style={{ color: 'var(--v-emerald-text)' }} aria-hidden="true" />
                  <span>
                    {recentlySaved
                      ? 'Đã tự động lưu'
                      : `Cập nhật: ${formatVietnameseDateTime(selectedNote.updatedAt, nowTick)}`}
                  </span>
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateNote(selectedNote.id, { pinned: !selectedNote.pinned })
                  }
                  className={`vocab-btn vocab-btn-sm ${
                    selectedNote.pinned ? 'vocab-btn-primary' : ''
                  }`}
                >
                  {selectedNote.pinned ? (
                    <>
                      <PinOff size={13} aria-hidden="true" />
                      <span>Bỏ ghim</span>
                    </>
                  ) : (
                    <>
                      <Pin size={13} aria-hidden="true" />
                      <span>Ghim</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingNote(selectedNote)}
                  className="vocab-btn vocab-btn-sm"
                  style={{ color: 'var(--v-danger)' }}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  <span>Xóa</span>
                </button>
              </div>
            </div>

            <div className="vocab-note-body">
              <label htmlFor="vocab-note-title" className="sr-only">
                Tiêu đề ghi chú
              </label>
              <input
                ref={titleInputRef}
                id="vocab-note-title"
                name="noteTitle"
                type="text"
                value={selectedNote.title}
                onChange={(e) =>
                  handleFieldChange(selectedNote.id, { title: e.target.value })
                }
                placeholder="Tiêu đề ghi chú..."
                className="vocab-note-title-input"
              />

              <label htmlFor="vocab-note-content" className="sr-only">
                Nội dung ghi chú
              </label>
              <textarea
                id="vocab-note-content"
                name="noteContent"
                value={selectedNote.content}
                onChange={(e) =>
                  handleFieldChange(selectedNote.id, { content: e.target.value })
                }
                placeholder="Viết ghi chú học tập, cấu trúc ngữ pháp, mẹo ghi nhớ..."
                className="vocab-note-content-input"
              />
            </div>
          </div>
        ) : (
          <div className="vocab-empty">
            <p>Chọn một ghi chú ở bên trái để xem hoặc chỉnh sửa.</p>
          </div>
        )}
      </section>

      <VocabConfirmDialog
        open={Boolean(deletingNote)}
        title="Xóa ghi chú?"
        description={
          deletingNote
            ? `Bạn có chắc muốn xóa ghi chú "${deletingNote.title.trim() || 'Ghi chú chưa có tiêu đề'}"? Thao tác này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa ghi chú"
        cancelLabel="Hủy"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingNote(null)}
      />
    </div>
  );
}
