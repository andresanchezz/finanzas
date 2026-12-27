import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from 'react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ToastHost } from '../components/ui/ToastHost';

export type ToastTone = 'default' | 'success' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (accepted: boolean) => void;
}

interface FeedbackContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export const FeedbackProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const timerRef = useRef<number | null>(null);
  const nextIdRef = useRef(1);

  const dismissToast = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, tone: ToastTone = 'default') => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const id = nextIdRef.current++;
    setToast({ id, message, tone });
    timerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, tone === 'error' ? 4000 : 2500);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setPendingConfirm({ ...options, resolve });
    });
  }, []);

  const handleConfirmDecision = useCallback((accepted: boolean) => {
    setPendingConfirm((current) => {
      if (current) current.resolve(accepted);
      return null;
    });
  }, []);

  return (
    <FeedbackContext.Provider value={{ showToast, confirm }}>
      {children}
      <ToastHost toast={toast} onDismiss={dismissToast} />
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        cancelLabel={pendingConfirm?.cancelLabel}
        tone={pendingConfirm?.tone}
        onCancel={() => handleConfirmDecision(false)}
        onConfirm={() => handleConfirmDecision(true)}
      />
    </FeedbackContext.Provider>
  );
};

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback debe usarse dentro de FeedbackProvider');
  return ctx;
}
