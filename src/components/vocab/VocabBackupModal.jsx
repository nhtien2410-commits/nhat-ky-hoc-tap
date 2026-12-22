import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Upload,
  X,
} from 'lucide-react';
import {
  createVocabBackupPayload,
  parseVocabBackupJson,
} from '../../services/vocabStorage';
import { getWordDedupKey } from '../../services/vocabUtils';

export default function VocabBackupModal({
  open,
  words,
  notes,
  theme,
  onClose,
  onImport,
}) {
  const fileInputRef = useRef(null);
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [pendingBackup, setPendingBackup] = useState(null);

  useEffect(() => {
    if (!open) {
      setStatusMessage(null);
      setErrorMessage(null);
      setPendingBackup(null);
      return;
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const existingDuplicatePreviewCount = useMemo(() => {
    if (!pendingBackup) return 0;
    const existingKeys = new Set(
      words.map((w) => getWordDedupKey(w.word, w.partOfSpeech))
    );
    return pendingBackup.data.words.filter((w) =>
      existingKeys.has(getWordDedupKey(w.word, w.partOfSpeech))
    ).length;
  }, [pendingBackup, words]);

  if (!open) return null;

  const handleExport = () => {
    const payload = createVocabBackupPayload(words, notes, theme);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `so-tu-vung-sao-luu-${today}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setErrorMessage(null);
    setStatusMessage('Đã tải xuống tệp sao lưu từ vựng JSON thành công.');
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseVocabBackupJson(text);
      if (!parsed.ok) {
        setPendingBackup(null);
        setStatusMessage(null);
        setErrorMessage(parsed.error);
        return;
      }
      setErrorMessage(null);
      setStatusMessage(null);
      setPendingBackup({
        fileName: file.name,
        ...parsed,
      });
    } catch {
      setPendingBackup(null);
      setStatusMessage(null);
      setErrorMessage('Không thể đọc tệp đã chọn. Vui lòng thử lại.');
    }
  };

  const handleConfirmImport = (mode) => {
    if (!pendingBackup) return;
    const result = onImport(pendingBackup.data, mode);
    const totalSkippedDuplicates =
      pendingBackup.skippedDuplicateWords + result.skippedDuplicateWords;

    const duplicateSuffix =
      totalSkippedDuplicates > 0
        ? ` (đã bỏ qua ${totalSkippedDuplicates} từ trùng lặp)`
        : '';

    const label =
      mode === 'merge'
        ? `Đã thêm ${result.addedWords} từ vựng mới${duplicateSuffix} và ${result.addedNotes} ghi chú.`
        : `Đã khôi phục ${result.addedWords} từ vựng${duplicateSuffix} và ${result.addedNotes} ghi chú.`;

    setPendingBackup(null);
    setErrorMessage(null);
    setStatusMessage(label);
  };

  return (
    <div
      className="vocab-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vocab-backup-title"
      onClick={onClose}
    >
      <div className="vocab-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vocab-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              className="vocab-empty-icon"
              style={{ width: 40, height: 40, marginBottom: 0, flexShrink: 0 }}
            >
              <Database size={19} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="vocab-backup-title"
                style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}
              >
                Sao lưu &amp; Khôi phục Sổ Từ Vựng
              </h2>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Hiện tại: {words.length} từ vựng · {notes.length} ghi chú
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ sao lưu"
            className="vocab-icon-btn"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p
          style={{
            marginTop: '0.9rem',
            fontSize: '0.84rem',
            color: 'var(--text-secondary)',
            lineHeight: 1.55,
          }}
        >
          Xuất tệp JSON để sao lưu thủ công hoặc nhập lại tệp đã xuất từ Sổ Từ Vựng trước
          đó (các từ chưa có Part sẽ tự động gắn vào <strong>Part 5</strong>).
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '0.65rem',
            marginTop: '1.1rem',
          }}
        >
          <button
            type="button"
            onClick={handleExport}
            className="vocab-btn vocab-btn-primary"
          >
            <Download size={16} aria-hidden="true" />
            <span>Xuất tệp JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="vocab-btn"
          >
            <Upload size={16} aria-hidden="true" />
            <span>Nhập tệp JSON</span>
          </button>

          <input
            ref={fileInputRef}
            id="vocab-backup-file"
            name="vocabBackupFile"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            style={{ display: 'none' }}
            aria-label="Chọn tệp sao lưu từ vựng JSON"
          />
        </div>

        {pendingBackup && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.9rem',
              borderRadius: '14px',
              border: '1px solid var(--v-accent-border)',
              background: 'var(--v-accent-soft)',
              fontSize: '0.83rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontWeight: 700,
                color: 'var(--text-main)',
              }}
            >
              <FileJson size={16} aria-hidden="true" />
              <span>{pendingBackup.fileName}</span>
            </div>
            <p style={{ marginTop: '0.4rem', color: 'var(--text-secondary)' }}>
              Tìm thấy <strong>{pendingBackup.data.words.length}</strong> từ vựng và{' '}
              <strong>{pendingBackup.data.notes.length}</strong> ghi chú hợp lệ.
            </p>
            {(pendingBackup.skippedDuplicateWords > 0 ||
              existingDuplicatePreviewCount > 0 ||
              pendingBackup.migratedPartWords > 0 ||
              pendingBackup.skippedInvalidWords + pendingBackup.skippedNotes > 0) && (
              <ul
                style={{
                  marginTop: '0.45rem',
                  paddingLeft: '1rem',
                  fontSize: '0.76rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.5,
                }}
              >
                {pendingBackup.skippedDuplicateWords > 0 && (
                  <li>
                    Đã loại {pendingBackup.skippedDuplicateWords} từ trùng lặp trong tệp.
                  </li>
                )}
                {existingDuplicatePreviewCount > 0 && (
                  <li>
                    Có {existingDuplicatePreviewCount} từ trùng với danh sách hiện tại (sẽ bỏ
                    qua nếu chọn Gộp).
                  </li>
                )}
                {pendingBackup.migratedPartWords > 0 && (
                  <li>
                    {pendingBackup.migratedPartWords} từ chưa có Part sẽ được gắn{' '}
                    <strong>Part 5</strong>.
                  </li>
                )}
                {pendingBackup.skippedInvalidWords + pendingBackup.skippedNotes > 0 && (
                  <li>
                    Đã bỏ qua {pendingBackup.skippedInvalidWords + pendingBackup.skippedNotes}{' '}
                    mục không hợp lệ.
                  </li>
                )}
              </ul>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '0.5rem',
                marginTop: '0.8rem',
              }}
            >
              <button
                type="button"
                onClick={() => handleConfirmImport('merge')}
                className="vocab-btn vocab-btn-primary vocab-btn-sm"
              >
                Gộp vào hiện tại
              </button>
              <button
                type="button"
                onClick={() => handleConfirmImport('replace')}
                className="vocab-btn vocab-btn-danger vocab-btn-sm"
              >
                Thay thế toàn bộ
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            style={{
              marginTop: '0.9rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.5rem',
              padding: '0.75rem 0.9rem',
              borderRadius: '12px',
              border: '1px solid var(--v-emerald-border)',
              background: 'var(--v-emerald-soft)',
              color: 'var(--v-emerald-text)',
              fontSize: '0.83rem',
              fontWeight: 600,
            }}
          >
            <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            style={{
              marginTop: '0.9rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.5rem',
              padding: '0.75rem 0.9rem',
              borderRadius: '12px',
              border: '1px solid var(--v-danger-border)',
              background: 'var(--v-danger-soft)',
              color: 'var(--v-danger)',
              fontSize: '0.83rem',
              fontWeight: 600,
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
