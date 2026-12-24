import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const hasAction =
          toast.action &&
          toast.action.label &&
          typeof toast.action.onClick === 'function';

        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`toast toast-${toast.type || 'info'}`}
          >
            {toast.type === 'success' && (
              <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0 }} aria-hidden="true" />
            )}
            {toast.type === 'error' && (
              <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} aria-hidden="true" />
            )}
            {(!toast.type || toast.type === 'info') && (
              <Info size={18} color="#3b82f6" style={{ flexShrink: 0 }} aria-hidden="true" />
            )}

            <span className="toast-message">{toast.message}</span>

            {hasAction && (
              <button
                type="button"
                className="toast-action-btn"
                onClick={() => {
                  toast.action.onClick();
                  onDismiss(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            )}

            <button
              type="button"
              className="btn btn-icon toast-close-btn"
              onClick={() => onDismiss(toast.id)}
              aria-label="Đóng thông báo"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
