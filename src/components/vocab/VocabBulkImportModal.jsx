import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ListPlus,
  Save,
  X,
} from 'lucide-react';
import {
  ASSIGNABLE_TOEIC_PARTS,
  PART_OF_SPEECH_LIST,
  TOEIC_PART_MAP,
  VALID_ASSIGNABLE_TOEIC_PARTS,
} from '../../services/vocabConstants';
import {
  parseBulkVocabInput,
  recomputeBulkDuplicates,
} from '../../services/vocabBulk';

const SAMPLE_PLACEHOLDER = `invoice - hóa đơn | Please send the invoice today.
budget\tngân sách\tWe approved the budget.
co-worker : đồng nghiệp - bạn cùng phòng | My co-worker helped me.`;

export default function VocabBulkImportModal({
  open,
  defaultPart,
  existingWords,
  onClose,
  onBulkAddWords,
}) {
  const textareaRef = useRef(null);
  const resolvedDefaultPart = VALID_ASSIGNABLE_TOEIC_PARTS.has(defaultPart)
    ? defaultPart
    : 'part5';

  const [rawText, setRawText] = useState('');
  const [targetPart, setTargetPart] = useState(resolvedDefaultPart);
  const [defaultPos, setDefaultPos] = useState('noun');
  const [rowOverrides, setRowOverrides] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);

  useEffect(() => {
    if (!open) {
      setStatusMessage(null);
      return;
    }
    setTargetPart(
      VALID_ASSIGNABLE_TOEIC_PARTS.has(defaultPart) ? defaultPart : 'part5'
    );
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [open, defaultPart]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const parsed = useMemo(
    () =>
      parseBulkVocabInput(rawText, {
        defaultPos,
        defaultPart: targetPart,
        existingWords,
      }),
    [rawText, defaultPos, targetPart, existingWords]
  );

  // Merge per-row POS & selection overrides and recompute duplicate status live
  const previewRows = useMemo(() => {
    const merged = parsed.entries.map((entry) => {
      const override = rowOverrides[entry.lineNumber];
      const partOfSpeech = override?.partOfSpeech || entry.partOfSpeech;
      const selected =
        typeof override?.selected === 'boolean' ? override.selected : true;
      return {
        ...entry,
        partOfSpeech,
        part: targetPart,
        selected,
      };
    });

    const recomputed = recomputeBulkDuplicates(merged, existingWords);
    return recomputed.map((row) => {
      const override = rowOverrides[row.lineNumber];
      const isSelected = row.isDuplicate
        ? false
        : typeof override?.selected === 'boolean'
          ? override.selected
          : true;
      return {
        ...row,
        selected: isSelected,
      };
    });
  }, [parsed.entries, rowOverrides, targetPart, existingWords]);

  const summary = useMemo(() => {
    let newToSaveCount = 0;
    let duplicateCount = 0;
    let uncheckedCount = 0;

    for (const row of previewRows) {
      if (row.isDuplicate) {
        duplicateCount += 1;
      } else if (row.selected) {
        newToSaveCount += 1;
      } else {
        uncheckedCount += 1;
      }
    }

    return {
      newToSaveCount,
      duplicateCount,
      uncheckedCount,
      invalidCount: parsed.invalidLines.length,
    };
  }, [previewRows, parsed.invalidLines.length]);

  if (!open) return null;

  const targetPartLabel = TOEIC_PART_MAP[targetPart]?.label || 'Part 5';

  const handleRawTextChange = (nextText) => {
    setRawText(nextText);
    setRowOverrides({});
    if (statusMessage) setStatusMessage(null);
  };

  const handleDefaultPosChange = (nextPos) => {
    setDefaultPos(nextPos);
    setRowOverrides((prev) => {
      const next = {};
      for (const [lineNum, val] of Object.entries(prev)) {
        if (typeof val.selected === 'boolean') {
          next[lineNum] = { selected: val.selected };
        }
      }
      return next;
    });
  };

  const handleRowPosChange = (lineNumber, nextPos) => {
    setRowOverrides((prev) => ({
      ...prev,
      [lineNumber]: {
        ...prev[lineNumber],
        partOfSpeech: nextPos,
      },
    }));
  };

  const handleRowToggle = (lineNumber, nextChecked) => {
    setRowOverrides((prev) => ({
      ...prev,
      [lineNumber]: {
        ...prev[lineNumber],
        selected: nextChecked,
      },
    }));
  };

  const handleSave = () => {
    const entriesToSave = previewRows
      .filter((row) => !row.isDuplicate && row.selected)
      .map((row) => ({
        word: row.word,
        meaning: row.meaning,
        example: row.example,
        partOfSpeech: row.partOfSpeech,
        part: targetPart,
      }));

    if (entriesToSave.length === 0) return;

    const result = onBulkAddWords?.(entriesToSave) || {
      addedCount: 0,
      skippedCount: 0,
    };
    const totalSkipped = summary.duplicateCount + (result.skippedCount || 0);
    const skipSuffix =
      totalSkipped > 0 ? ` (bỏ qua ${totalSkipped} từ trùng)` : '';

    setStatusMessage(
      `Đã lưu ${result.addedCount} từ mới vào ${targetPartLabel}${skipSuffix}.`
    );
    setRawText('');
    setRowOverrides({});
  };

  return (
    <div
      className="vocab-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vocab-bulk-title"
      onClick={onClose}
    >
      <div
        className="vocab-modal vocab-modal-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="vocab-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              className="vocab-empty-icon"
              style={{ width: 40, height: 40, marginBottom: 0, flexShrink: 0 }}
            >
              <ListPlus size={19} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="vocab-bulk-title"
                style={{ fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-main)' }}
              >
                Nhập nhanh nhiều từ vựng
              </h2>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Hỗ trợ dạng <code>từ - nghĩa | ví dụ</code>, dấu hai chấm <code>:</code> hoặc
                dán 2–3 cột từ Excel / Google Sheets
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ nhập nhiều từ"
            className="vocab-icon-btn"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="vocab-bulk-controls">
          <div>
            <label htmlFor="vocab-bulk-part" className="vocab-label">
              Lưu vào Part TOEIC
            </label>
            <select
              id="vocab-bulk-part"
              value={targetPart}
              onChange={(e) => setTargetPart(e.target.value)}
              className="vocab-select"
            >
              {ASSIGNABLE_TOEIC_PARTS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label} — {p.subtitle}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="vocab-bulk-pos" className="vocab-label">
              Loại từ mặc định
            </label>
            <select
              id="vocab-bulk-pos"
              value={defaultPos}
              onChange={(e) => handleDefaultPosChange(e.target.value)}
              className="vocab-select"
            >
              {PART_OF_SPEECH_LIST.map((pos) => (
                <option key={pos.value} value={pos.value}>
                  {pos.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginTop: '0.85rem' }}>
          <label htmlFor="vocab-bulk-textarea" className="vocab-label">
            Dán danh sách từ vựng (mỗi dòng một từ)
          </label>
          <textarea
            ref={textareaRef}
            id="vocab-bulk-textarea"
            rows={5}
            value={rawText}
            onChange={(e) => handleRawTextChange(e.target.value)}
            placeholder={SAMPLE_PLACEHOLDER}
            className="vocab-input vocab-bulk-textarea"
          />
        </div>

        {(previewRows.length > 0 || summary.invalidCount > 0) && (
          <div className="vocab-bulk-summary" aria-live="polite">
            <span className="vocab-bulk-stat is-new">
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>{summary.newToSaveCount} từ mới sẽ lưu</span>
            </span>
            <span className="vocab-bulk-stat is-dup">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>{summary.duplicateCount} từ trùng — bỏ qua</span>
            </span>
            {summary.invalidCount > 0 && (
              <span className="vocab-bulk-stat is-invalid">
                <AlertCircle size={14} aria-hidden="true" />
                <span>{summary.invalidCount} dòng lỗi định dạng</span>
              </span>
            )}
          </div>
        )}

        {previewRows.length > 0 && (
          <div className="vocab-bulk-preview-wrap">
            <table className="vocab-bulk-table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>Chọn</th>
                  <th>Từ tiếng Anh</th>
                  <th>Loại từ</th>
                  <th>Nghĩa &amp; Ví dụ</th>
                  <th style={{ width: 140 }}>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row) => (
                  <tr
                    key={row.lineNumber}
                    className={
                      row.isDuplicate
                        ? 'is-duplicate'
                        : !row.selected
                          ? 'is-unchecked'
                          : ''
                    }
                  >
                    <td>
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={row.isDuplicate}
                        aria-label={`Chọn dòng ${row.lineNumber}: ${row.word}`}
                        onChange={(e) =>
                          handleRowToggle(row.lineNumber, e.target.checked)
                        }
                        className="vocab-bulk-checkbox"
                      />
                    </td>
                    <td>
                      <strong className="vocab-bulk-word">{row.word}</strong>
                    </td>
                    <td>
                      <select
                        value={row.partOfSpeech}
                        onChange={(e) =>
                          handleRowPosChange(row.lineNumber, e.target.value)
                        }
                        aria-label={`Loại từ của ${row.word}`}
                        className="vocab-select vocab-bulk-row-select"
                      >
                        {PART_OF_SPEECH_LIST.map((pos) => (
                          <option key={pos.value} value={pos.value}>
                            {pos.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="vocab-bulk-meaning">{row.meaning}</div>
                      {row.example && (
                        <div className="vocab-bulk-example">&ldquo;{row.example}&rdquo;</div>
                      )}
                    </td>
                    <td>
                      {row.isDuplicate ? (
                        <span className="vocab-bulk-row-badge is-dup">
                          {row.duplicateReason === 'existing'
                            ? 'Đã có — bỏ qua'
                            : 'Trùng lô — bỏ qua'}
                        </span>
                      ) : row.selected ? (
                        <span className="vocab-bulk-row-badge is-new">Mới</span>
                      ) : (
                        <span className="vocab-bulk-row-badge is-skip">Không chọn</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {parsed.invalidLines.length > 0 && (
          <div className="vocab-bulk-invalid-box" role="alert">
            <p className="vocab-bulk-invalid-title">
              Các dòng chưa đúng định dạng (đã tự bỏ qua):
            </p>
            <ul>
              {parsed.invalidLines.map((item) => (
                <li key={item.lineNumber}>
                  <strong>Dòng {item.lineNumber}:</strong> {item.raw}
                </li>
              ))}
            </ul>
          </div>
        )}

        {statusMessage && (
          <div role="status" className="vocab-bulk-status">
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="vocab-modal-actions">
          <button type="button" onClick={onClose} className="vocab-btn">
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={summary.newToSaveCount === 0}
            className="vocab-btn vocab-btn-primary"
          >
            <Save size={16} aria-hidden="true" />
            <span>
              Lưu {summary.newToSaveCount} từ vào {targetPartLabel}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
