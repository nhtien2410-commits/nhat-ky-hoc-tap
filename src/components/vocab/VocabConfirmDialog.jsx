import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function VocabConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  destructive = true,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="vocab-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vocab-confirm-title"
      onClick={onCancel}
    >
      <div className="vocab-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vocab-modal-head">
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
            <div
              className="vocab-empty-icon"
              style={{
                width: 40,
                height: 40,
                marginBottom: 0,
                flexShrink: 0,
                background: destructive ? 'var(--v-danger-soft)' : 'var(--v-accent-soft)',
                color: destructive ? 'var(--v-danger)' : 'var(--v-accent-text)',
              }}
            >
              <AlertTriangle size={20} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="vocab-confirm-title"
                style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}
              >
                {title}
              </h2>
              <p
                style={{
                  marginTop: '0.35rem',
                  fontSize: '0.86rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.55,
                }}
              >
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng hộp thoại"
            className="vocab-icon-btn"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="vocab-modal-actions">
          <button type="button" onClick={onCancel} className="vocab-btn">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`vocab-btn ${destructive ? 'vocab-btn-danger' : 'vocab-btn-primary'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
