import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ToastItem } from '../../context/FeedbackContext';

interface ToastHostProps {
  toast: ToastItem | null;
  onDismiss: () => void;
}

export const ToastHost: React.FC<ToastHostProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  const toneClass =
    toast.tone === 'error'
      ? 'is-error'
      : toast.tone === 'success'
        ? 'is-success'
        : '';

  return (
    <button
      key={toast.id}
      type="button"
      className={`toast ${toneClass}`}
      role="status"
      aria-live="polite"
      onClick={onDismiss}
    >
      {toast.tone === 'error' ? (
        <AlertCircle size={15} />
      ) : toast.tone === 'success' ? (
        <CheckCircle2 size={15} />
      ) : (
        <Info size={15} />
      )}
      <span>{toast.message}</span>
    </button>
  );
};
